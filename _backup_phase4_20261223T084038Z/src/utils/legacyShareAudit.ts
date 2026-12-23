import { isEncryptedSurprisePayload } from './surpriseCrypto';

export interface RawAuditDoc {
  id: string;
  data: Record<string, any>;
}

export interface LegacyAuditFinding {
  collection: 'publicShares' | 'surpriseProjects' | 'orders' | 'payments' | 'users';
  docId: string;
  isActive: boolean;
  isPublic: boolean;
  siteLockEnabled?: boolean;
  issues: string[];
  categories: Array<'A' | 'B' | 'C' | 'D' | 'E' | 'COMPAT'>;
  needsMigration: boolean;
}

export type LegacyAuditCompletionStatus = 'COMPLETE' | 'INCOMPLETE';
export type LegacyAuditClassification = 'VERIFIED_EMPTY' | 'LEGACY_DATA_FOUND' | 'INCOMPLETE';

export interface SanitizedRecordSummary {
  collection: 'publicShares' | 'surpriseProjects' | 'orders' | 'payments' | 'users';
  docId: string;
  status: string;
  flags: string[];
}

export interface LegacyShareAuditReport {
  ranAt: string;
  completionStatus: LegacyAuditCompletionStatus;
  classification: LegacyAuditClassification;
  incompleteReason?: string;
  totalDocumentsInspected: number;
  totalCleanDocuments: number;
  totalProblematicDocuments: number;
  totalPublicShares: number;
  totalProjects: number;
  totalOrders: number;
  totalPayments: number;
  totalUsers: number;
  approvedOrdersCount: number;
  ordersWithProjectRefCount: number;
  ordersWithShareRefCount: number;
  ordersMissingProjectOrShareCount: number;
  orderUserMismatchCount: number;
  paymentsWithProjectOrShareRefCount: number;
  paymentsWithProofRefCount: number;
  paymentsWithLegacyProofCount: number;
  paymentOrderMismatchCount: number;
  paymentUserMismatchCount: number;
  usersWithProjectOrShareRefCount: number;
  usersWithOrdersCount: number;
  usersWithNonCustomerRoleCount: number;
  ordersByStatus: Record<string, number>;
  paymentsByStatus: Record<string, number>;
  usersByStatus: Record<string, number>;
  activeProjectsCount: number;
  unlockedSharesCount: number;
  lockedSharesCount: number;
  legacyHashCount: number;
  lockedMissingPayloadCount: number;
  lockedInvalidPayloadCount: number;
  unlockedStaleFieldsCount: number;
  sensitiveFieldsCount: number;
  brokenReferenceCount: number;
  compatibilityIssueCount: number;
  migrationNeededCount: number;
  truncatedPublicShares: boolean;
  truncatedProjects: boolean;
  truncatedOrders: boolean;
  truncatedPayments: boolean;
  truncatedUsers: boolean;
  pagesScannedPublicShares: number;
  pagesScannedProjects: number;
  pagesScannedOrders: number;
  pagesScannedPayments: number;
  pagesScannedUsers: number;
  recordSummaries: SanitizedRecordSummary[];
  findings: LegacyAuditFinding[];
}

export const AUDIT_SENSITIVE_KEYS = [
  'siteLockPassword',
  'siteLockPasswordHash',
  'customizationPassword',
  'customizationPasswordHash',
  'mediaLibrary',
  'ownerUid',
  'customerEmail',
  'customerMobile',
] as const;

export const AUDIT_MINIMAL_TEASER_KEYS = new Set([
  'recipientName',
  'occasionTitle',
  'occasionCategory',
  'occasionHeadlinePrefix',
  'theme',
  'siteLockEnabled',
]);

/**
 * Pure, side-effect-free evaluator for publicShares, surpriseProjects, orders, payments, and users metadata.
 * NEVER copies or returns passwords, hashes, ciphertexts, letterContent, emails, phones, addresses, UTRs, or private field values.
 */
export function evaluateLegacyShareAudit(params: {
  publicShares: RawAuditDoc[];
  projects: RawAuditDoc[];
  orders?: RawAuditDoc[];
  payments?: RawAuditDoc[];
  users?: RawAuditDoc[];
  truncatedPublicShares: boolean;
  truncatedProjects: boolean;
  truncatedOrders?: boolean;
  truncatedPayments?: boolean;
  truncatedUsers?: boolean;
  pagesScannedPublicShares: number;
  pagesScannedProjects: number;
  pagesScannedOrders?: number;
  pagesScannedPayments?: number;
  pagesScannedUsers?: number;
  ranAt?: string;
}): LegacyShareAuditReport {
  const {
    publicShares,
    projects,
    orders = [],
    payments = [],
    users = [],
    truncatedPublicShares,
    truncatedProjects,
    truncatedOrders = false,
    truncatedPayments = false,
    truncatedUsers = false,
    pagesScannedPublicShares,
    pagesScannedProjects,
    pagesScannedOrders = 0,
    pagesScannedPayments = 0,
    pagesScannedUsers = 0,
  } = params;

  const shareById = new Map<string, Record<string, any>>();
  for (const s of publicShares) shareById.set(s.id, s.data || {});

  const projectById = new Map<string, Record<string, any>>();
  for (const p of projects) projectById.set(p.id, p.data || {});

  const orderById = new Map<string, Record<string, any>>();
  for (const o of orders) orderById.set(o.id, o.data || {});

  const userById = new Map<string, Record<string, any>>();
  for (const u of users) userById.set(u.id, u.data || {});

  const bumpStatus = (map: Record<string, number>, raw: unknown) => {
    const key =
      typeof raw === 'string' && /^[a-z0-9_]{1,40}$/i.test(raw.trim())
        ? raw.trim().toLowerCase()
        : 'unknown';
    map[key] = (map[key] || 0) + 1;
    return key;
  };

  const recordSummaries: SanitizedRecordSummary[] = [];

  const findings: LegacyAuditFinding[] = [];
  let unlockedSharesCount = 0;
  let lockedSharesCount = 0;
  let legacyHashCount = 0;
  let lockedMissingPayloadCount = 0;
  let lockedInvalidPayloadCount = 0;
  let unlockedStaleFieldsCount = 0;
  let sensitiveFieldsCount = 0;
  let brokenReferenceCount = 0;
  let compatibilityIssueCount = 0;
  let activeProjectsCount = 0;

  for (const { id: shareId, data: raw } of publicShares) {
    const data = raw || {};
    const issues: string[] = [];
    const categories = new Set<'A' | 'B' | 'C' | 'D' | 'E' | 'COMPAT'>();
    let needsMigration = false;
    let hasSensitiveIssue = false;
    let hasBrokenRef = false;
    const isLocked = data.siteLockEnabled === true;
    const cfg = data.config && typeof data.config === 'object' ? (data.config as Record<string, any>) : null;

    if (isLocked) lockedSharesCount += 1;
    else unlockedSharesCount += 1;

    // A. Legacy siteLockPasswordHash present
    const hasLegacyHash = 'siteLockPasswordHash' in data;
    if (hasLegacyHash) {
      issues.push(
        data.siteLockPasswordHash
          ? 'A: Legacy non-empty siteLockPasswordHash present'
          : 'A: Legacy empty siteLockPasswordHash key present'
      );
      categories.add('A');
      legacyHashCount += 1;
      needsMigration = true;
    }

    // B & C. Locked share payload checks
    if (isLocked) {
      if (!('lockedPayload' in data) || data.lockedPayload == null) {
        issues.push('B: siteLockEnabled=true but lockedPayload missing/null');
        categories.add('B');
        lockedMissingPayloadCount += 1;
        needsMigration = true;
      } else if (!isEncryptedSurprisePayload(data.lockedPayload)) {
        issues.push('C: siteLockEnabled=true but lockedPayload invalid/incomplete schema');
        categories.add('C');
        lockedInvalidPayloadCount += 1;
        needsMigration = true;
      }

      if (cfg) {
        const extraTeaserKeys = Object.keys(cfg).filter((k) => !AUDIT_MINIMAL_TEASER_KEYS.has(k));
        if (extraTeaserKeys.length > 0) {
          issues.push(`E: Locked share config contains ${extraTeaserKeys.length} non-teaser field(s)`);
          categories.add('E');
          hasSensitiveIssue = true;
          needsMigration = true;
        }
      }
    } else {
      // D. Unlocked share stale lock/password fields
      const hasStalePayload = 'lockedPayload' in data && data.lockedPayload != null;
      const hasStaleTopPwd = 'siteLockPassword' in data || hasLegacyHash;
      const hasStaleCfgLockPwd = Boolean(
        cfg && ('siteLockPassword' in cfg || 'siteLockPasswordHash' in cfg)
      );
      if (hasStalePayload || hasStaleTopPwd || hasStaleCfgLockPwd) {
        issues.push('D: siteLockEnabled=false but stale lock/password field(s) present');
        categories.add('D');
        unlockedStaleFieldsCount += 1;
        needsMigration = true;
      }
    }

    // E. Sensitive plaintext keys at top-level or inside config
    const foundTopSensitive = AUDIT_SENSITIVE_KEYS.filter(
      (k) => k !== 'siteLockPasswordHash' && k in data
    );
    const foundCfgSensitive = cfg ? AUDIT_SENSITIVE_KEYS.filter((k) => k in cfg) : [];
    if (foundTopSensitive.length > 0 || foundCfgSensitive.length > 0) {
      const uniqueCount = new Set([...foundTopSensitive, ...foundCfgSensitive]).size;
      issues.push(`E: Sensitive field key(s) detected (${uniqueCount} key(s))`);
      categories.add('E');
      hasSensitiveIssue = true;
      needsMigration = true;
    }
    if (hasSensitiveIssue) sensitiveFieldsCount += 1;

    // Document ID / shareId field consistency
    if (typeof data.id === 'string' && data.id !== shareId) {
      issues.push('COMPAT: publicShare data.id does not match document ID');
      categories.add('COMPAT');
      hasBrokenRef = true;
    }
    if (typeof data.shareId !== 'string' || data.shareId !== shareId) {
      issues.push('COMPAT: publicShare data.shareId missing or mismatched with document ID');
      categories.add('COMPAT');
      hasBrokenRef = true;
    }

    // Compatibility: publicShares -> surpriseProjects reference check
    const linkedProjectId = typeof data.projectId === 'string' ? data.projectId : '';
    if (!linkedProjectId) {
      issues.push('COMPAT: Missing projectId reference on publicShare');
      categories.add('COMPAT');
      hasBrokenRef = true;
    } else if (!projectById.has(linkedProjectId)) {
      if (!truncatedProjects) {
        issues.push('COMPAT: Orphaned publicShare (referenced projectId not found)');
        categories.add('COMPAT');
        hasBrokenRef = true;
      }
    } else {
      const linkedProject = projectById.get(linkedProjectId)!;
      if (linkedProject.shareId !== shareId) {
        issues.push('COMPAT: Linked project.shareId does not match this publicShare ID');
        categories.add('COMPAT');
        hasBrokenRef = true;
      }
    }

    if (hasBrokenRef) {
      brokenReferenceCount += 1;
      compatibilityIssueCount += 1;
    }

    if (issues.length > 0) {
      findings.push({
        collection: 'publicShares',
        docId: shareId,
        isActive: Boolean(data.isActive),
        isPublic: Boolean(data.isPublic),
        siteLockEnabled: isLocked,
        issues,
        categories: Array.from(categories),
        needsMigration,
      });
    }
  }

  for (const { id: projectId, data: raw } of projects) {
    const data = raw || {};
    const issues: string[] = [];
    const categories = new Set<'A' | 'B' | 'C' | 'D' | 'E' | 'COMPAT'>();
    let needsMigration = false;
    let hasCompatIssue = false;
    let hasBrokenRef = false;
    if (data.isActive === true) activeProjectsCount += 1;

    // Owner UID and projectId consistency
    if (typeof data.ownerUid !== 'string' || data.ownerUid.trim().length === 0) {
      issues.push('COMPAT: Missing or empty ownerUid on surpriseProject');
      categories.add('COMPAT');
      hasCompatIssue = true;
      needsMigration = true;
    }
    if (typeof data.id !== 'string' || data.id !== projectId) {
      issues.push('COMPAT: surpriseProject data.id missing or mismatched with document ID');
      categories.add('COMPAT');
      hasCompatIssue = true;
      needsMigration = true;
    }

    const cfg = data.config && typeof data.config === 'object' ? (data.config as Record<string, any>) : null;
    if (cfg) {
      const foundCfgSensitive = AUDIT_SENSITIVE_KEYS.filter((k) => k in cfg);
      if (foundCfgSensitive.length > 0) {
        issues.push(`E: surpriseProject config contains sensitive key(s) (${foundCfgSensitive.length})`);
        categories.add('E');
        sensitiveFieldsCount += 1;
        needsMigration = true;
      }
    }

    // Compatibility: surpriseProjects -> publicShares reference check
    const linkedShareId = typeof data.shareId === 'string' ? data.shareId : '';
    if (!linkedShareId) {
      issues.push('COMPAT: Missing shareId on surpriseProject');
      categories.add('COMPAT');
      hasCompatIssue = true;
      hasBrokenRef = true;
    } else if (!shareById.has(linkedShareId)) {
      if (!truncatedPublicShares) {
        issues.push(
          data.isActive === true
            ? 'COMPAT: Active project shareId has no matching publicShares document'
            : 'COMPAT: Inactive project shareId has no matching publicShares document'
        );
        categories.add('COMPAT');
        hasCompatIssue = true;
        hasBrokenRef = true;
      }
    } else {
      const linkedShare = shareById.get(linkedShareId)!;
      if (linkedShare.projectId !== projectId) {
        issues.push('COMPAT: Matching publicShare.projectId points to a different project');
        categories.add('COMPAT');
        hasCompatIssue = true;
        hasBrokenRef = true;
      }
      if (data.isActive === true && linkedShare.isActive !== true) {
        issues.push('COMPAT: Active project points to an inactive publicShare');
        categories.add('COMPAT');
        hasCompatIssue = true;
      }
    }

    if (hasBrokenRef) brokenReferenceCount += 1;
    if (hasCompatIssue) compatibilityIssueCount += 1;

    if (issues.length > 0) {
      findings.push({
        collection: 'surpriseProjects',
        docId: projectId,
        isActive: Boolean(data.isActive),
        isPublic: Boolean(data.isPublic),
        issues,
        categories: Array.from(categories),
        needsMigration,
      });
    }
  }

  // Correlate orders, payments, and users for projectId/shareId references, order-payment consistency, and user ownership (counts & IDs only, zero private values)
  let approvedOrdersCount = 0;
  let ordersWithProjectRefCount = 0;
  let ordersWithShareRefCount = 0;
  let ordersMissingProjectOrShareCount = 0;
  let orderUserMismatchCount = 0;
  let paymentsWithProjectOrShareRefCount = 0;
  let paymentsWithProofRefCount = 0;
  let paymentsWithLegacyProofCount = 0;
  let paymentOrderMismatchCount = 0;
  let paymentUserMismatchCount = 0;
  let usersWithProjectOrShareRefCount = 0;
  let usersWithNonCustomerRoleCount = 0;
  const ordersByStatus: Record<string, number> = {};
  const paymentsByStatus: Record<string, number> = {};
  const usersByStatus: Record<string, number> = {};
  const userIdsWithOrders = new Set<string>();

  for (const { id: orderId, data: raw } of orders) {
    const data = raw || {};
    const statusKey = bumpStatus(ordersByStatus, data.status);
    const issues: string[] = [];
    const flags: string[] = [];
    let hasBrokenRef = false;
    let hasCompatIssue = false;

    const isApproved = statusKey === 'approved';
    if (isApproved) approvedOrdersCount += 1;

    const customerUid = typeof data.customerUid === 'string' ? data.customerUid.trim() : '';
    if (customerUid) {
      userIdsWithOrders.add(customerUid);
      if (!userById.has(customerUid) && !truncatedUsers) {
        orderUserMismatchCount += 1;
        hasBrokenRef = true;
        hasCompatIssue = true;
        issues.push('COMPAT: Order customerUid has no matching user doc');
        flags.push('missing_user');
      } else {
        flags.push('owner_ok');
      }
    } else {
      orderUserMismatchCount += 1;
      hasCompatIssue = true;
      issues.push('COMPAT: Order missing customerUid');
      flags.push('no_customer_uid');
    }

    const hasProjRef = typeof data.projectId === 'string' && data.projectId.trim().length > 0;
    const hasShareRef = typeof data.shareId === 'string' && data.shareId.trim().length > 0;
    if (hasProjRef) {
      ordersWithProjectRefCount += 1;
      flags.push('has_project_ref');
      if (!projectById.has(data.projectId.trim()) && !truncatedProjects) {
        hasBrokenRef = true;
        hasCompatIssue = true;
        issues.push('COMPAT: Order references a projectId not found in surpriseProjects');
        flags.push('orphan_project_ref');
      }
    }
    if (hasShareRef) {
      ordersWithShareRefCount += 1;
      flags.push('has_share_ref');
      if (!shareById.has(data.shareId.trim()) && !truncatedPublicShares) {
        hasBrokenRef = true;
        hasCompatIssue = true;
        issues.push('COMPAT: Order references a shareId not found in publicShares');
        flags.push('orphan_share_ref');
      }
    }
    if (!hasProjRef && !hasShareRef && isApproved) {
      ordersMissingProjectOrShareCount += 1;
      hasCompatIssue = true;
      issues.push('COMPAT: Approved order has no projectId/shareId reference');
      flags.push('approved_missing_project');
    }

    recordSummaries.push({
      collection: 'orders',
      docId: orderId,
      status: statusKey,
      flags,
    });

    if (hasBrokenRef) brokenReferenceCount += 1;
    if (hasCompatIssue) compatibilityIssueCount += 1;
    if (issues.length > 0) {
      findings.push({
        collection: 'orders',
        docId: orderId,
        isActive: isApproved,
        isPublic: false,
        issues,
        categories: ['COMPAT'],
        needsMigration: false,
      });
    }
  }

  for (const { id: paymentId, data: raw } of payments) {
    const data = raw || {};
    const statusKey = bumpStatus(paymentsByStatus, data.status);
    const issues: string[] = [];
    const flags: string[] = [];
    let hasBrokenRef = false;
    let hasCompatIssue = false;

    const hasProjOrShare =
      (typeof data.projectId === 'string' && data.projectId.trim().length > 0) ||
      (typeof data.shareId === 'string' && data.shareId.trim().length > 0);
    if (hasProjOrShare) {
      paymentsWithProjectOrShareRefCount += 1;
      hasCompatIssue = true;
      issues.push('COMPAT: Unexpected projectId/shareId field present on payment doc');
      flags.push('unexpected_project_or_share_ref');
    }

    const orderIdRef = typeof data.orderId === 'string' ? data.orderId.trim() : '';
    const customerUid = typeof data.customerUid === 'string' ? data.customerUid.trim() : '';
    if (!orderIdRef) {
      paymentOrderMismatchCount += 1;
      hasBrokenRef = true;
      hasCompatIssue = true;
      issues.push('COMPAT: Payment missing orderId reference');
      flags.push('missing_order_ref');
    } else if (!orderById.has(orderIdRef)) {
      if (!truncatedOrders) {
        paymentOrderMismatchCount += 1;
        hasBrokenRef = true;
        hasCompatIssue = true;
        issues.push('COMPAT: Payment orderId not found in orders collection');
        flags.push('orphan_order_ref');
      }
    } else {
      const linkedOrder = orderById.get(orderIdRef)!;
      const orderUid = typeof linkedOrder.customerUid === 'string' ? linkedOrder.customerUid.trim() : '';
      if (customerUid && orderUid && customerUid !== orderUid) {
        paymentOrderMismatchCount += 1;
        hasCompatIssue = true;
        issues.push('COMPAT: Payment customerUid does not match linked order customerUid');
        flags.push('order_uid_mismatch');
      }
      if (
        typeof data.amount === 'number' &&
        typeof linkedOrder.amount === 'number' &&
        Number.isFinite(data.amount) &&
        Number.isFinite(linkedOrder.amount) &&
        data.amount !== linkedOrder.amount
      ) {
        paymentOrderMismatchCount += 1;
        hasCompatIssue = true;
        issues.push('COMPAT: Payment amount differs from linked order amount');
        flags.push('amount_mismatch');
      }
      flags.push('order_linked');
    }

    if (customerUid) {
      if (!userById.has(customerUid) && !truncatedUsers) {
        paymentUserMismatchCount += 1;
        hasBrokenRef = true;
        hasCompatIssue = true;
        issues.push('COMPAT: Payment customerUid has no matching user doc');
        flags.push('missing_user');
      }
    } else {
      paymentUserMismatchCount += 1;
      hasCompatIssue = true;
      issues.push('COMPAT: Payment missing customerUid');
      flags.push('no_customer_uid');
    }

    if (typeof data.screenshotUrl === 'string' && data.screenshotUrl.trim().length > 0) {
      if (data.screenshotUrl.trim().startsWith('firestore:payments/')) {
        paymentsWithProofRefCount += 1;
        flags.push('proof_marker');
      } else {
        paymentsWithLegacyProofCount += 1;
        flags.push('legacy_proof_format');
      }
    }

    recordSummaries.push({
      collection: 'payments',
      docId: paymentId,
      status: statusKey,
      flags,
    });

    if (hasBrokenRef) brokenReferenceCount += 1;
    if (hasCompatIssue) compatibilityIssueCount += 1;
    if (issues.length > 0) {
      findings.push({
        collection: 'payments',
        docId: paymentId,
        isActive: statusKey === 'verified',
        isPublic: false,
        issues,
        categories: ['COMPAT'],
        needsMigration: false,
      });
    }
  }

  let usersWithOrdersCount = 0;
  for (const { id: userId, data: raw } of users) {
    const data = raw || {};
    const statusKey = bumpStatus(usersByStatus, data.status);
    const issues: string[] = [];
    const flags: string[] = [];
    let hasCompatIssue = false;

    const hasProjOrShare =
      (typeof data.projectId === 'string' && data.projectId.trim().length > 0) ||
      (typeof data.shareId === 'string' && data.shareId.trim().length > 0);
    if (hasProjOrShare) {
      usersWithProjectOrShareRefCount += 1;
      hasCompatIssue = true;
      issues.push('COMPAT: Unexpected projectId/shareId field present on user doc');
      flags.push('unexpected_project_or_share_ref');
    }

    const role = typeof data.role === 'string' ? data.role.trim().toLowerCase() : 'unknown';
    if (role !== 'customer') {
      usersWithNonCustomerRoleCount += 1;
      flags.push('non_customer_role');
    } else {
      flags.push('role_customer');
    }

    if (userIdsWithOrders.has(userId)) {
      usersWithOrdersCount += 1;
      flags.push('has_orders');
    }

    recordSummaries.push({
      collection: 'users',
      docId: userId,
      status: statusKey,
      flags,
    });

    if (hasCompatIssue) compatibilityIssueCount += 1;
    if (issues.length > 0) {
      findings.push({
        collection: 'users',
        docId: userId,
        isActive: statusKey === 'active',
        isPublic: false,
        issues,
        categories: ['COMPAT'],
        needsMigration: false,
      });
    }
  }

  const totalDocumentsInspected =
    publicShares.length + projects.length + orders.length + payments.length + users.length;
  const totalProblematicDocuments = findings.length;
  const totalCleanDocuments = Math.max(0, totalDocumentsInspected - totalProblematicDocuments);
  const isIncomplete =
    truncatedPublicShares ||
    truncatedProjects ||
    truncatedOrders ||
    truncatedPayments ||
    truncatedUsers;
  const incompleteReasons: string[] = [];
  if (truncatedPublicShares) incompleteReasons.push('publicShares reached scan page cap');
  if (truncatedProjects) incompleteReasons.push('surpriseProjects reached scan page cap');
  if (truncatedOrders) incompleteReasons.push('orders reached scan page cap');
  if (truncatedPayments) incompleteReasons.push('payments reached scan page cap');
  if (truncatedUsers) incompleteReasons.push('users reached scan page cap');

  const classification: LegacyAuditClassification = isIncomplete
    ? 'INCOMPLETE'
    : totalDocumentsInspected === 0
    ? 'VERIFIED_EMPTY'
    : 'LEGACY_DATA_FOUND';

  return {
    ranAt: params.ranAt || new Date().toISOString(),
    completionStatus: isIncomplete ? 'INCOMPLETE' : 'COMPLETE',
    classification,
    incompleteReason: isIncomplete
      ? `${incompleteReasons.join('; ')} — cross-collection missing-reference checks for truncated collections were deferred.`
      : undefined,
    totalDocumentsInspected,
    totalCleanDocuments,
    totalProblematicDocuments,
    totalPublicShares: publicShares.length,
    totalProjects: projects.length,
    totalOrders: orders.length,
    totalPayments: payments.length,
    totalUsers: users.length,
    approvedOrdersCount,
    ordersWithProjectRefCount,
    ordersWithShareRefCount,
    ordersMissingProjectOrShareCount,
    orderUserMismatchCount,
    paymentsWithProjectOrShareRefCount,
    paymentsWithProofRefCount,
    paymentsWithLegacyProofCount,
    paymentOrderMismatchCount,
    paymentUserMismatchCount,
    usersWithProjectOrShareRefCount,
    usersWithOrdersCount,
    usersWithNonCustomerRoleCount,
    ordersByStatus,
    paymentsByStatus,
    usersByStatus,
    activeProjectsCount,
    unlockedSharesCount,
    lockedSharesCount,
    legacyHashCount,
    lockedMissingPayloadCount,
    lockedInvalidPayloadCount,
    unlockedStaleFieldsCount,
    sensitiveFieldsCount,
    brokenReferenceCount,
    compatibilityIssueCount,
    migrationNeededCount: findings.filter((f) => f.needsMigration).length,
    truncatedPublicShares,
    truncatedProjects,
    truncatedOrders,
    truncatedPayments,
    truncatedUsers,
    pagesScannedPublicShares,
    pagesScannedProjects,
    pagesScannedOrders,
    pagesScannedPayments,
    pagesScannedUsers,
    recordSummaries,
    findings,
  };
}

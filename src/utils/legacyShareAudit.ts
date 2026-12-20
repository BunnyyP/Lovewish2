import { isEncryptedSurprisePayload } from './surpriseCrypto';

export interface RawAuditDoc {
  id: string;
  data: Record<string, any>;
}

export interface LegacyAuditFinding {
  collection: 'publicShares' | 'surpriseProjects';
  docId: string;
  isActive: boolean;
  isPublic: boolean;
  siteLockEnabled?: boolean;
  issues: string[];
  categories: Array<'A' | 'B' | 'C' | 'D' | 'E' | 'COMPAT'>;
  needsMigration: boolean;
}

export type LegacyAuditCompletionStatus = 'COMPLETE' | 'INCOMPLETE';

export interface LegacyShareAuditReport {
  ranAt: string;
  completionStatus: LegacyAuditCompletionStatus;
  incompleteReason?: string;
  totalDocumentsInspected: number;
  totalCleanDocuments: number;
  totalProblematicDocuments: number;
  totalPublicShares: number;
  totalProjects: number;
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
  pagesScannedPublicShares: number;
  pagesScannedProjects: number;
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
 * Pure, side-effect-free evaluator for publicShares and surpriseProjects metadata.
 * NEVER copies or returns passwords, hashes, ciphertexts, letterContent, emails, phones, or private field values.
 */
export function evaluateLegacyShareAudit(params: {
  publicShares: RawAuditDoc[];
  projects: RawAuditDoc[];
  truncatedPublicShares: boolean;
  truncatedProjects: boolean;
  pagesScannedPublicShares: number;
  pagesScannedProjects: number;
  ranAt?: string;
}): LegacyShareAuditReport {
  const {
    publicShares,
    projects,
    truncatedPublicShares,
    truncatedProjects,
    pagesScannedPublicShares,
    pagesScannedProjects,
  } = params;

  const shareById = new Map<string, Record<string, any>>();
  for (const s of publicShares) shareById.set(s.id, s.data || {});

  const projectById = new Map<string, Record<string, any>>();
  for (const p of projects) projectById.set(p.id, p.data || {});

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

  const totalDocumentsInspected = publicShares.length + projects.length;
  const totalProblematicDocuments = findings.length;
  const totalCleanDocuments = Math.max(0, totalDocumentsInspected - totalProblematicDocuments);
  const isIncomplete = truncatedPublicShares || truncatedProjects;
  const incompleteReasons: string[] = [];
  if (truncatedPublicShares) incompleteReasons.push('publicShares reached scan page cap');
  if (truncatedProjects) incompleteReasons.push('surpriseProjects reached scan page cap');

  return {
    ranAt: params.ranAt || new Date().toISOString(),
    completionStatus: isIncomplete ? 'INCOMPLETE' : 'COMPLETE',
    incompleteReason: isIncomplete
      ? `${incompleteReasons.join('; ')} — cross-collection missing-reference checks for truncated collections were deferred.`
      : undefined,
    totalDocumentsInspected,
    totalCleanDocuments,
    totalProblematicDocuments,
    totalPublicShares: publicShares.length,
    totalProjects: projects.length,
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
    pagesScannedPublicShares,
    pagesScannedProjects,
    findings,
  };
}

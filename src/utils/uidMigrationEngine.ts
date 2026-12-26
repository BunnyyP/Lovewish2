export interface MigrationDocRecord {
  id: string;
  data: Record<string, unknown>;
}

export interface MigrationWriteOp {
  collection: 'users' | 'orders' | 'payments' | 'paymentProofs' | 'surpriseProjects' | 'activityLogs';
  docPath: string;
  kind: 'set' | 'update';
  payload: Record<string, unknown>;
}

export interface MigrationBatchChunkResult {
  batchesCommitted: number;
  failedBatchIndex?: number;
  error?: string;
}

export interface MigrationAdapter {
  actorUid: string;
  actorEmail: string;
  getUserDoc(uid: string): Promise<MigrationDocRecord | null>;
  queryOrdersByOwner(oldUid: string): Promise<{ docs: MigrationDocRecord[]; truncated: boolean }>;
  queryPaymentsByOwner(oldUid: string): Promise<{ docs: MigrationDocRecord[]; truncated: boolean }>;
  queryProjectsByOwner(oldUid: string): Promise<{ docs: MigrationDocRecord[]; truncated: boolean }>;
  getPaymentProof(paymentId: string): Promise<MigrationDocRecord | null>;
  isTimestampValue(val: unknown): boolean;
  serverTimestampSentinel(): unknown;
  commitBatch(ops: MigrationWriteOp[], batchIndex: number): Promise<void>;
  countRemainingByOwner(oldUid: string): Promise<{
    remainingOrders: number;
    remainingPayments: number;
    remainingProjects: number;
  }>;
}

export interface UidMigrationEngineResult {
  oldUid: string;
  newUid: string;
  migratedOrders: number;
  migratedPayments: number;
  migratedProofs: number;
  migratedProjects: number;
  targetUserCreated: boolean;
  targetUserUpdated: boolean;
  oldUserPreserved: boolean;
  batchesCommitted: number;
  totalBatchesPlanned: number;
  skippedDocs: string[];
  incompleteRecords: string[];
  warnings: string[];
  remainingOrders: number;
  remainingPayments: number;
  remainingProjects: number;
  isNoOp: boolean;
  activityLogWritten: boolean;
  verifiedComplete: boolean;
  error?: string;
}

export const SAFE_MIGRATION_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export const ALLOWED_MIGRATION_USER_FIELDS = new Set([
  'uid',
  'email',
  'fullName',
  'mobile',
  'role',
  'status',
  'createdAt',
  'updatedAt',
]);

export const ALLOWED_MIGRATION_ORDER_FIELDS = new Set([
  'id',
  'orderCode',
  'customerUid',
  'customerName',
  'customerMobile',
  'customerEmail',
  'partnerName',
  'categoryId',
  'categorySlug',
  'categoryName',
  'packageId',
  'packageName',
  'occasionDate',
  'relationshipNote',
  'amount',
  'currency',
  'status',
  'paymentStatus',
  'projectId',
  'isGuestOrder',
  'orderAccessTokenHash',
  'orderAccessTokenExpiresAt',
  'linkedFromUid',
  'createdAt',
  'updatedAt',
]);

export const ALLOWED_MIGRATION_PAYMENT_FIELDS = new Set([
  'id',
  'orderId',
  'orderCode',
  'customerUid',
  'customerName',
  'customerMobile',
  'amount',
  'method',
  'upiId',
  'utrNumber',
  'screenshotUrl',
  'status',
  'adminNote',
  'verifiedBy',
  'verifiedAt',
  'createdAt',
  'updatedAt',
]);

export const ALLOWED_MIGRATION_PROOF_FIELDS = new Set([
  'paymentId',
  'customerUid',
  'fileName',
  'mimeType',
  'dataUrl',
  'createdAt',
  'updatedAt',
]);

export const ALLOWED_MIGRATION_PROJECT_FIELDS = new Set([
  'id',
  'shareId',
  'ownerUid',
  'orderId',
  'categoryId',
  'categorySlug',
  'title',
  'isPublic',
  'isActive',
  'config',
  'viewCount',
  'createdAt',
  'updatedAt',
]);

function hasUnexpectedKeys(data: Record<string, unknown>, allowed: Set<string>): boolean {
  return Object.keys(data).some((k) => !allowed.has(k));
}

function isSyntheticCustomerEmail(email: string): boolean {
  return email.trim().toLowerCase().endsWith('@customer.lovewish.local');
}

/**
 * Packs indivisible operation groups into chunks never exceeding maxOpsPerBatch.
 * Guarantees related docs (e.g., payment + payments/{id}/proof/latest) NEVER split
 * across batch boundaries.
 */
export function packOperationGroupsIntoBatches(
  groups: MigrationWriteOp[][],
  maxOpsPerBatch = 350
): MigrationWriteOp[][] {
  const safeMax = Math.max(2, Math.min(Math.floor(maxOpsPerBatch), 450));
  const chunks: MigrationWriteOp[][] = [];
  let current: MigrationWriteOp[] = [];

  for (const group of groups) {
    if (group.length === 0) continue;
    if (group.length > safeMax) {
      throw new Error(
        `Atomic migration group (${group.length} ops) exceeds max batch size (${safeMax}).`
      );
    }
    if (current.length > 0 && current.length + group.length > safeMax) {
      chunks.push(current);
      current = [];
    }
    current.push(...group);
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks;
}

/**
 * Pure, testable UID migration engine used by migrateCustomerUidInFirestoreAdmin.
 * - Never touches publicShares/{shareId}.
 * - Keeps payments/{id} and payments/{id}/proof/latest in the exact same batch chunk.
 * - Fails closed on any proof read failure, truncation, schema mismatch, or remaining oldUid doc.
 * - Skips writing duplicate activityLogs on no-op retries.
 */
export async function runUidMigrationWithAdapter(
  adapter: MigrationAdapter,
  params: {
    oldUid: string;
    newUid: string;
    verifiedEmail?: string;
    targetProfile?: {
      email?: string;
      fullName?: string;
      mobile?: string;
      status?: 'pending' | 'active' | 'suspended' | 'deactivated';
    };
    maxOpsPerBatch?: number;
  }
): Promise<UidMigrationEngineResult> {
  const oldUid = String(params.oldUid || '').trim();
  const newUid = String(params.newUid || '').trim();
  if (
    !SAFE_MIGRATION_ID_RE.test(oldUid) ||
    !SAFE_MIGRATION_ID_RE.test(newUid) ||
    oldUid === newUid
  ) {
    throw new Error('Valid distinct oldUid and newUid are required for Firestore UID migration.');
  }

  const maxOpsPerBatch = params.maxOpsPerBatch ?? 350;
  const skippedDocs: string[] = [];
  const incompleteRecords: string[] = [];
  const warnings: string[] = [];
  const groups: MigrationWriteOp[][] = [];
  const ts = () => adapter.serverTimestampSentinel();

  const [oldUserSnap, newUserSnap, ordersRes, paymentsRes, projectsRes] = await Promise.all([
    adapter.getUserDoc(oldUid),
    adapter.getUserDoc(newUid),
    adapter.queryOrdersByOwner(oldUid),
    adapter.queryPaymentsByOwner(oldUid),
    adapter.queryProjectsByOwner(oldUid),
  ]);

  if (ordersRes.truncated) {
    warnings.push('Orders query reached pagination ceiling; re-run migration to complete remaining records.');
    incompleteRecords.push(`orders:truncated:${oldUid}`);
  }
  if (paymentsRes.truncated) {
    warnings.push('Payments query reached pagination ceiling; re-run migration to complete remaining records.');
    incompleteRecords.push(`payments:truncated:${oldUid}`);
  }
  if (projectsRes.truncated) {
    warnings.push('Projects query reached pagination ceiling; re-run migration to complete remaining records.');
    incompleteRecords.push(`surpriseProjects:truncated:${oldUid}`);
  }

  const oldUserData = oldUserSnap?.data || null;
  const newUserData = newUserSnap?.data || null;
  const safeEmail = String(
    params.verifiedEmail ||
      params.targetProfile?.email ||
      (newUserData?.email as string | undefined) ||
      (oldUserData?.email as string | undefined) ||
      ''
  )
    .trim()
    .toLowerCase();

  let targetUserCreated = false;
  let targetUserUpdated = false;

  if (!newUserData) {
    if (safeEmail.length >= 3) {
      const fullName = String(
        params.targetProfile?.fullName ||
          (oldUserData?.fullName as string | undefined) ||
          safeEmail.split('@')[0] ||
          'Customer'
      )
        .trim()
        .slice(0, 120);
      const mobile = String(
        params.targetProfile?.mobile || (oldUserData?.mobile as string | undefined) || ''
      )
        .trim()
        .slice(0, 30);
      const targetStatus =
        params.targetProfile?.status === 'active' || oldUserData?.status === 'active'
          ? 'active'
          : 'pending';
      const payload: Record<string, unknown> = {
        uid: newUid,
        email: safeEmail.slice(0, 200),
        fullName: fullName || 'Customer',
        role: 'customer',
        status: targetStatus,
        createdAt: ts(),
        updatedAt: ts(),
      };
      if (mobile) payload.mobile = mobile;
      groups.push([
        {
          collection: 'users',
          docPath: `users/${newUid}`,
          kind: 'set',
          payload,
        },
      ]);
      targetUserCreated = true;
    } else {
      warnings.push(
        `users/${newUid} does not exist and no valid email was supplied; target profile was not created.`
      );
      incompleteRecords.push(`users/${newUid}`);
    }
  } else {
    if (
      hasUnexpectedKeys(newUserData, ALLOWED_MIGRATION_USER_FIELDS) ||
      !adapter.isTimestampValue(newUserData.createdAt)
    ) {
      skippedDocs.push(`users/${newUid}`);
      incompleteRecords.push(`users/${newUid}`);
      warnings.push(
        `users/${newUid} has unexpected fields or non-Timestamp createdAt; skipped profile update.`
      );
    } else {
      const desiredStatus =
        newUserData.status === 'pending' &&
        (oldUserData?.status === 'active' || params.targetProfile?.status === 'active')
          ? 'active'
          : newUserData.status;
      const desiredFullName =
        (typeof newUserData.fullName === 'string' && newUserData.fullName.trim()) ||
        (typeof params.targetProfile?.fullName === 'string' &&
          params.targetProfile.fullName.trim()) ||
        (typeof oldUserData?.fullName === 'string' && oldUserData.fullName.trim()) ||
        'Customer';
      const desiredMobile =
        (typeof newUserData.mobile === 'string' && newUserData.mobile.trim()) ||
        (typeof params.targetProfile?.mobile === 'string' && params.targetProfile.mobile.trim()) ||
        (typeof oldUserData?.mobile === 'string' && oldUserData.mobile.trim()) ||
        '';
      const shouldUpdateUser =
        desiredStatus !== newUserData.status ||
        (Boolean(desiredMobile) && desiredMobile !== (newUserData.mobile || '')) ||
        desiredFullName !== newUserData.fullName;
      if (shouldUpdateUser) {
        const updatePayload: Record<string, unknown> = {
          fullName: String(desiredFullName).slice(0, 120),
          status: desiredStatus,
          updatedAt: ts(),
        };
        if (desiredMobile) updatePayload.mobile = String(desiredMobile).slice(0, 30);
        groups.push([
          {
            collection: 'users',
            docPath: `users/${newUid}`,
            kind: 'update',
            payload: updatePayload,
          },
        ]);
        targetUserUpdated = true;
      }
    }
  }

  let migratedOrders = 0;
  for (const orderDoc of ordersRes.docs) {
    const data = orderDoc.data;
    if (data.customerUid !== oldUid) continue;
    if (
      hasUnexpectedKeys(data, ALLOWED_MIGRATION_ORDER_FIELDS) ||
      !adapter.isTimestampValue(data.createdAt)
    ) {
      skippedDocs.push(`orders/${orderDoc.id}`);
      incompleteRecords.push(`orders/${orderDoc.id}`);
      warnings.push(
        `orders/${orderDoc.id} skipped due to schema mismatch or missing Timestamp createdAt.`
      );
      continue;
    }
    const updatePayload: Record<string, unknown> = {
      customerUid: newUid,
      // Preserve earliest linkedFromUid lineage
      linkedFromUid:
        typeof data.linkedFromUid === 'string' && SAFE_MIGRATION_ID_RE.test(data.linkedFromUid)
          ? data.linkedFromUid
          : oldUid,
      updatedAt: ts(),
    };
    if (
      safeEmail &&
      (!data.customerEmail || isSyntheticCustomerEmail(String(data.customerEmail)))
    ) {
      updatePayload.customerEmail = safeEmail.slice(0, 200);
    }
    groups.push([
      {
        collection: 'orders',
        docPath: `orders/${orderDoc.id}`,
        kind: 'update',
        payload: updatePayload,
      },
    ]);
    migratedOrders += 1;
  }

  let migratedPayments = 0;
  let migratedProofs = 0;
  for (const payDoc of paymentsRes.docs) {
    const data = payDoc.data;
    if (data.customerUid !== oldUid) continue;
    if (
      hasUnexpectedKeys(data, ALLOWED_MIGRATION_PAYMENT_FIELDS) ||
      !adapter.isTimestampValue(data.createdAt)
    ) {
      skippedDocs.push(`payments/${payDoc.id}`);
      incompleteRecords.push(`payments/${payDoc.id}`);
      warnings.push(
        `payments/${payDoc.id} skipped due to schema mismatch or missing Timestamp createdAt.`
      );
      continue;
    }

    // Read proof/latest BEFORE queueing payment so failure skips BOTH atomically
    let proofDoc: MigrationDocRecord | null = null;
    let proofReadFailed = false;
    try {
      proofDoc = await adapter.getPaymentProof(payDoc.id);
    } catch (err) {
      proofReadFailed = true;
      const msg = err instanceof Error ? err.message : String(err);
      skippedDocs.push(`payments/${payDoc.id}`);
      incompleteRecords.push(`payments/${payDoc.id}/proof/latest`);
      warnings.push(
        `Unable to read payments/${payDoc.id}/proof/latest (${msg}); skipped payment to prevent splitting ownership.`
      );
    }
    if (proofReadFailed) {
      continue;
    }

    const paymentGroup: MigrationWriteOp[] = [
      {
        collection: 'payments',
        docPath: `payments/${payDoc.id}`,
        kind: 'update',
        payload: {
          customerUid: newUid,
          updatedAt: ts(),
        },
      },
    ];

    let includeProof = false;
    if (proofDoc) {
      const pData = proofDoc.data;
      if (pData.customerUid === oldUid) {
        if (
          hasUnexpectedKeys(pData, ALLOWED_MIGRATION_PROOF_FIELDS) ||
          !adapter.isTimestampValue(pData.createdAt)
        ) {
          skippedDocs.push(`payments/${payDoc.id}/proof/latest`);
          incompleteRecords.push(`payments/${payDoc.id}/proof/latest`);
          warnings.push(
            `payments/${payDoc.id}/proof/latest skipped due to schema mismatch; skipped parent payment to avoid splitting ownership.`
          );
          continue;
        }
        paymentGroup.push({
          collection: 'paymentProofs',
          docPath: `payments/${payDoc.id}/proof/latest`,
          kind: 'update',
          payload: {
            customerUid: newUid,
            updatedAt: ts(),
          },
        });
        includeProof = true;
      }
    }

    groups.push(paymentGroup);
    migratedPayments += 1;
    if (includeProof) migratedProofs += 1;
  }

  let migratedProjects = 0;
  for (const projDoc of projectsRes.docs) {
    const data = projDoc.data;
    if (data.ownerUid !== oldUid) continue;
    if (
      hasUnexpectedKeys(data, ALLOWED_MIGRATION_PROJECT_FIELDS) ||
      !adapter.isTimestampValue(data.createdAt)
    ) {
      skippedDocs.push(`surpriseProjects/${projDoc.id}`);
      incompleteRecords.push(`surpriseProjects/${projDoc.id}`);
      warnings.push(
        `surpriseProjects/${projDoc.id} skipped due to schema mismatch or missing Timestamp createdAt.`
      );
      continue;
    }
    groups.push([
      {
        collection: 'surpriseProjects',
        docPath: `surpriseProjects/${projDoc.id}`,
        kind: 'update',
        payload: {
          ownerUid: newUid,
          updatedAt: ts(),
        },
      },
    ]);
    migratedProjects += 1;
  }

  const dataMutationCount =
    (targetUserCreated ? 1 : 0) +
    (targetUserUpdated ? 1 : 0) +
    migratedOrders +
    migratedPayments +
    migratedProofs +
    migratedProjects;

  let activityLogWritten = false;
  if (dataMutationCount > 0) {
    const logId = `log_uidmig_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    groups.push([
      {
        collection: 'activityLogs',
        docPath: `activityLogs/${logId}`,
        kind: 'set',
        payload: {
          id: logId,
          actorUid: adapter.actorUid,
          actorEmail: String(adapter.actorEmail || '').slice(0, 200),
          actorRole: 'super_admin',
          action: 'UID_MIGRATION_FIRESTORE_ADMIN',
          targetType: 'user',
          targetId: newUid,
          details: `Migrated ${oldUid} -> ${newUid} (${migratedOrders} orders, ${migratedPayments} payments, ${migratedProofs} proofs, ${migratedProjects} projects, ${skippedDocs.length} skipped).`.slice(
            0,
            1000
          ),
          createdAt: ts(),
        },
      },
    ]);
    activityLogWritten = true;
  }

  const batches = packOperationGroupsIntoBatches(groups, maxOpsPerBatch);
  let batchesCommitted = 0;

  for (let i = 0; i < batches.length; i += 1) {
    try {
      await adapter.commitBatch(batches[i], i);
      batchesCommitted += 1;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      // Record every doc in this batch and all uncommitted later batches
      const remainingPaths = batches
        .slice(i)
        .flatMap((chunk) => chunk.filter((op) => op.collection !== 'activityLogs').map((op) => op.docPath));
      const mergedIncomplete = Array.from(new Set([...incompleteRecords, ...remainingPaths]));
      return {
        oldUid,
        newUid,
        migratedOrders: 0,
        migratedPayments: 0,
        migratedProofs: 0,
        migratedProjects: 0,
        targetUserCreated: false,
        targetUserUpdated: false,
        oldUserPreserved: Boolean(oldUserSnap),
        batchesCommitted,
        totalBatchesPlanned: batches.length,
        skippedDocs,
        incompleteRecords: mergedIncomplete,
        warnings: [
          ...warnings,
          `Batch ${i + 1} of ${batches.length} failed (${msg}). ${remainingPaths.length} record(s) still require retry.`,
        ],
        remainingOrders: -1,
        remainingPayments: -1,
        remainingProjects: -1,
        isNoOp: false,
        activityLogWritten: false,
        verifiedComplete: false,
        error: `Batch ${i + 1}/${batches.length} failed: ${msg}`,
      };
    }
  }

  // Independent post-migration verification scan
  let remainingOrders = -1;
  let remainingPayments = -1;
  let remainingProjects = -1;
  try {
    const remaining = await adapter.countRemainingByOwner(oldUid);
    remainingOrders = remaining.remainingOrders;
    remainingPayments = remaining.remainingPayments;
    remainingProjects = remaining.remainingProjects;
    if (remainingOrders > 0) {
      incompleteRecords.push(`orders:remaining:${remainingOrders}`);
      warnings.push(`${remainingOrders} order(s) still belong to ${oldUid} after migration.`);
    }
    if (remainingPayments > 0) {
      incompleteRecords.push(`payments:remaining:${remainingPayments}`);
      warnings.push(`${remainingPayments} payment(s) still belong to ${oldUid} after migration.`);
    }
    if (remainingProjects > 0) {
      incompleteRecords.push(`surpriseProjects:remaining:${remainingProjects}`);
      warnings.push(`${remainingProjects} project(s) still belong to ${oldUid} after migration.`);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    incompleteRecords.push(`verify:failed:${oldUid}`);
    warnings.push(`Post-migration verification failed (${msg}); migration remains pending.`);
  }

  const isNoOp = dataMutationCount === 0;
  const verifiedComplete =
    skippedDocs.length === 0 &&
    warnings.length === 0 &&
    incompleteRecords.length === 0 &&
    remainingOrders === 0 &&
    remainingPayments === 0 &&
    remainingProjects === 0;

  return {
    oldUid,
    newUid,
    migratedOrders,
    migratedPayments,
    migratedProofs,
    migratedProjects,
    targetUserCreated,
    targetUserUpdated,
    oldUserPreserved: Boolean(oldUserSnap),
    batchesCommitted,
    totalBatchesPlanned: batches.length,
    skippedDocs,
    incompleteRecords: Array.from(new Set(incompleteRecords)),
    warnings,
    remainingOrders,
    remainingPayments,
    remainingProjects,
    isNoOp,
    activityLogWritten,
    verifiedComplete,
  };
}

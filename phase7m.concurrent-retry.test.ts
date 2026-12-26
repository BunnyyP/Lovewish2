/**
 * Phase 7M — Concurrent Payment Verification Retry Protection Regression Tests
 *
 * Pure local tests exercising the exact exported helpers used by
 * `reviewPaymentAtomicInFirestore` plus static invariants on `firestoreService.ts`.
 * Zero network calls, zero production Firestore writes.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  deriveDeterministicProjectId,
  resolveExistingProjectLinkDecision,
  sanitizeValidProjectId,
  validateExistingProjectConflicts,
} from './src/services/firestoreService';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS [${passed}] ${name}`);
}

interface MockDocStore {
  orders: Map<string, Record<string, unknown>>;
  payments: Map<string, Record<string, unknown>>;
  surpriseProjects: Map<string, Record<string, unknown>>;
  publicShares: Map<string, Record<string, unknown>>;
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v));
}

function runSimulatedVerifyAttempt(
  store: MockDocStore,
  params: {
    orderId: string;
    paymentId: string;
    customerUid: string;
    starterTitle: string;
    starterShareId: string;
    starterLetter: string;
    starterSiteLockEnabled: boolean;
  }
): {
  projectId: string;
  shareId: string;
  wroteProject: boolean;
  wroteShare: boolean;
  projectLinkPatch: Record<string, unknown> | null;
} {
  const existingOrder = store.orders.get(params.orderId) ?? null;
  const existingOrderProjectId = sanitizeValidProjectId(existingOrder?.projectId);
  const queriedExistingProject = [...store.surpriseProjects.values()].find(
    (p) => p.orderId === params.orderId
  );
  const effectiveProjectId =
    existingOrderProjectId ??
    sanitizeValidProjectId(queriedExistingProject?.id) ??
    deriveDeterministicProjectId(params.orderId);
  assert.ok(effectiveProjectId, 'effectiveProjectId must resolve');

  const existingProjData = store.surpriseProjects.get(effectiveProjectId) ?? null;
  const expectedOwnerUid =
    typeof existingOrder?.customerUid === 'string' && existingOrder.customerUid.trim() !== ''
      ? existingOrder.customerUid.trim()
      : params.customerUid.trim();

  if (existingProjData) {
    validateExistingProjectConflicts({
      projectId: effectiveProjectId,
      orderId: params.orderId,
      expectedOwnerUid,
      existingProjData,
    });
  }

  const effectiveShareId =
    sanitizeValidProjectId(existingProjData?.shareId) ??
    sanitizeValidProjectId(queriedExistingProject?.shareId) ??
    sanitizeValidProjectId(params.starterShareId);
  assert.ok(effectiveShareId, 'effectiveShareId must resolve');

  const existingShareData = store.publicShares.get(effectiveShareId) ?? null;
  if (existingShareData && existingShareData.projectId && existingShareData.projectId !== effectiveProjectId) {
    throw new Error(
      `Public share publicShares/${effectiveShareId} is already bound to a different project (${existingShareData.projectId}).`
    );
  }

  const decision = resolveExistingProjectLinkDecision({
    existingProjData,
    effectiveShareId,
    expectedOwnerUid,
  });

  let wroteProject = false;
  let wroteShare = false;
  let projectLinkPatch: Record<string, unknown> | null = null;

  if (decision.mode === 'reuse_existing') {
    if (decision.linkPatch) {
      wroteProject = true;
      projectLinkPatch = decision.linkPatch;
      store.surpriseProjects.set(effectiveProjectId, {
        ...existingProjData,
        ...decision.linkPatch,
      });
    }
  } else {
    wroteProject = true;
    store.surpriseProjects.set(effectiveProjectId, {
      id: effectiveProjectId,
      shareId: effectiveShareId,
      ownerUid: expectedOwnerUid,
      orderId: params.orderId,
      title: params.starterTitle,
      isPublic: true,
      isActive: true,
      config: {
        letterContent: params.starterLetter,
        siteLockEnabled: params.starterSiteLockEnabled,
        galleryPhotos: [{ url: 'https://example.com/starter.jpg' }],
      },
    });
    wroteShare = true;
    store.publicShares.set(effectiveShareId, {
      id: effectiveShareId,
      shareId: effectiveShareId,
      projectId: effectiveProjectId,
      title: params.starterTitle,
      isPublic: true,
      isActive: true,
      siteLockEnabled: params.starterSiteLockEnabled,
      config: {
        letterContent: params.starterLetter,
        siteLockEnabled: params.starterSiteLockEnabled,
      },
    });
  }

  store.payments.set(params.paymentId, {
    ...(store.payments.get(params.paymentId) ?? {}),
    id: params.paymentId,
    orderId: params.orderId,
    customerUid: expectedOwnerUid,
    status: 'verified',
  });
  store.orders.set(params.orderId, {
    ...(existingOrder ?? { id: params.orderId, customerUid: expectedOwnerUid }),
    status: 'approved',
    paymentStatus: 'paid',
    projectId: effectiveProjectId,
  });

  return {
    projectId: effectiveProjectId,
    shareId: effectiveShareId,
    wroteProject,
    wroteShare,
    projectLinkPatch,
  };
}

function makeBaseStore(): MockDocStore {
  return {
    orders: new Map([
      [
        'ord_7m_001',
        {
          id: 'ord_7m_001',
          customerUid: 'cust_uid_alpha',
          status: 'payment_submitted',
          paymentStatus: 'submitted',
        },
      ],
    ]),
    payments: new Map([
      [
        'pay_7m_001',
        {
          id: 'pay_7m_001',
          orderId: 'ord_7m_001',
          customerUid: 'cust_uid_alpha',
          status: 'submitted',
        },
      ],
    ]),
    surpriseProjects: new Map(),
    publicShares: new Map(),
  };
}

test('Concurrent Tab A creates project/share; customized project + Tab B retry preserves all content and shareId', () => {
  const store = makeBaseStore();

  // Tab A commits first with deterministic project ID `proj_ord_7m_001`.
  const tabA = runSimulatedVerifyAttempt(store, {
    orderId: 'ord_7m_001',
    paymentId: 'pay_7m_001',
    customerUid: 'cust_uid_alpha',
    starterTitle: 'Tab A Starter',
    starterShareId: 'lw_taba_winner',
    starterLetter: 'Starter letter A',
    starterSiteLockEnabled: false,
  });
  assert.equal(tabA.projectId, 'proj_ord_7m_001');
  assert.equal(tabA.shareId, 'lw_taba_winner');
  assert.equal(tabA.wroteProject, true);
  assert.equal(tabA.wroteShare, true);

  // Customer customizes the project with title, letter, media, siteLockEnabled, and lockedPayload before Tab B retries.
  const lockedPayload = {
    v: 1,
    alg: 'AES-GCM',
    kdf: 'PBKDF2',
    salt: 'salt_b64',
    iv: 'iv_b64',
    ciphertext: 'cipher_b64',
  };
  store.surpriseProjects.set(tabA.projectId, {
    ...store.surpriseProjects.get(tabA.projectId)!,
    title: 'Ananya Custom Anniversary',
    config: {
      letterContent: 'Private customized love letter',
      siteLockEnabled: true,
      galleryPhotos: [{ url: 'data:image/jpeg;base64,CUSTOM_MEDIA' }],
    },
    siteLockEnabled: true,
    lockedPayload,
  });
  store.publicShares.set(tabA.shareId, {
    ...store.publicShares.get(tabA.shareId)!,
    title: 'Locked Surprise',
    siteLockEnabled: true,
    lockedPayload,
    config: { siteLockEnabled: true, recipientName: 'Ananya' },
  });

  const projBeforeRetry = clone(store.surpriseProjects.get(tabA.projectId));
  const shareBeforeRetry = clone(store.publicShares.get(tabA.shareId));

  // Tab B retries with SAME deterministic project ID, stale starter template, and siteLockEnabled: false.
  const tabB = runSimulatedVerifyAttempt(store, {
    orderId: 'ord_7m_001',
    paymentId: 'pay_7m_001',
    customerUid: 'cust_uid_alpha',
    starterTitle: 'Tab B STALE STARTER',
    starterShareId: 'lw_tabb_stale',
    starterLetter: 'STALE STARTER LETTER',
    starterSiteLockEnabled: false,
  });

  assert.equal(tabB.projectId, 'proj_ord_7m_001');
  assert.equal(tabB.shareId, 'lw_taba_winner');
  assert.equal(tabB.wroteProject, false, 'Retry must not write surpriseProjects when links are intact');
  assert.equal(tabB.wroteShare, false, 'Retry must not write publicShares on existing project reuse');
  assert.equal(tabB.projectLinkPatch, null);
  assert.equal(store.surpriseProjects.size, 1);
  assert.equal(store.publicShares.size, 1);
  assert.deepEqual(store.surpriseProjects.get(tabA.projectId), projBeforeRetry);
  assert.deepEqual(store.publicShares.get(tabA.shareId), shareBeforeRetry);
  assert.equal(store.orders.get('ord_7m_001')?.status, 'approved');
  assert.equal(store.orders.get('ord_7m_001')?.paymentStatus, 'paid');
  assert.equal(store.orders.get('ord_7m_001')?.projectId, 'proj_ord_7m_001');
  assert.equal(store.payments.get('pay_7m_001')?.status, 'verified');
});

test('Existing project with missing shareId or ownerUid applies minimal link patch only (no starter overwrite)', () => {
  const store = makeBaseStore();
  store.surpriseProjects.set('proj_ord_7m_001', {
    id: 'proj_ord_7m_001',
    orderId: 'ord_7m_001',
    title: 'Real Customer Title',
    config: { letterContent: 'Real letter', siteLockEnabled: true },
    lockedPayload: { ciphertext: 'keep_me' },
  });
  const res = runSimulatedVerifyAttempt(store, {
    orderId: 'ord_7m_001',
    paymentId: 'pay_7m_001',
    customerUid: 'cust_uid_alpha',
    starterTitle: 'SHOULD NOT APPLY',
    starterShareId: 'lw_repaired_link',
    starterLetter: 'SHOULD NOT APPLY',
    starterSiteLockEnabled: false,
  });
  assert.equal(res.wroteProject, true);
  assert.equal(res.wroteShare, false, 'Must not fabricate publicShare from starter template on existing project');
  assert.deepEqual(res.projectLinkPatch, {
    ownerUid: 'cust_uid_alpha',
    shareId: 'lw_repaired_link',
  });
  const updated = store.surpriseProjects.get('proj_ord_7m_001')!;
  assert.equal(updated.title, 'Real Customer Title');
  assert.deepEqual(updated.config, { letterContent: 'Real letter', siteLockEnabled: true });
  assert.deepEqual(updated.lockedPayload, { ciphertext: 'keep_me' });
  assert.equal(updated.ownerUid, 'cust_uid_alpha');
  assert.equal(updated.shareId, 'lw_repaired_link');
  assert.equal(store.publicShares.size, 0);
});

test('Existing project with intact shareId but missing publicShares doc never publishes starter template', () => {
  const store = makeBaseStore();
  store.surpriseProjects.set('proj_ord_7m_001', {
    id: 'proj_ord_7m_001',
    orderId: 'ord_7m_001',
    ownerUid: 'cust_uid_alpha',
    shareId: 'lw_existing_share',
    title: 'Existing Title',
    config: { letterContent: 'Real content', siteLockEnabled: true },
  });
  const res = runSimulatedVerifyAttempt(store, {
    orderId: 'ord_7m_001',
    paymentId: 'pay_7m_001',
    customerUid: 'cust_uid_alpha',
    starterTitle: 'Starter Title',
    starterShareId: 'lw_other_share',
    starterLetter: 'Starter Letter',
    starterSiteLockEnabled: false,
  });
  assert.equal(res.shareId, 'lw_existing_share');
  assert.equal(res.wroteProject, false);
  assert.equal(res.wroteShare, false);
  assert.equal(store.publicShares.size, 0);
});

test('Cross-order conflict throws before any write', () => {
  assert.throws(
    () =>
      validateExistingProjectConflicts({
        projectId: 'proj_ord_7m_001',
        orderId: 'ord_7m_001',
        expectedOwnerUid: 'cust_uid_alpha',
        existingProjData: { orderId: 'ord_OTHER_ORDER', ownerUid: 'cust_uid_alpha' },
      }),
    /different order/
  );
});

test('Cross-owner conflict throws before any write', () => {
  assert.throws(
    () =>
      validateExistingProjectConflicts({
        projectId: 'proj_ord_7m_001',
        orderId: 'ord_7m_001',
        expectedOwnerUid: 'cust_uid_alpha',
        existingProjData: { orderId: 'ord_7m_001', ownerUid: 'cust_OTHER_OWNER' },
      }),
    /different customer/
  );
});

test('Cross-project public share conflict throws before any write', () => {
  const store = makeBaseStore();
  store.publicShares.set('lw_collision', {
    id: 'lw_collision',
    shareId: 'lw_collision',
    projectId: 'proj_DIFFERENT',
  });
  assert.throws(
    () =>
      runSimulatedVerifyAttempt(store, {
        orderId: 'ord_7m_001',
        paymentId: 'pay_7m_001',
        customerUid: 'cust_uid_alpha',
        starterTitle: 'Tab A',
        starterShareId: 'lw_collision',
        starterLetter: 'Hello',
        starterSiteLockEnabled: false,
      }),
    /different project/
  );
  assert.equal(store.surpriseProjects.size, 0);
});

test('Brand new order returns create_new mode cleanly', () => {
  const decision = resolveExistingProjectLinkDecision({
    existingProjData: null,
    effectiveShareId: 'lw_new',
    expectedOwnerUid: 'cust_uid_alpha',
  });
  assert.deepEqual(decision, { mode: 'create_new' });
});

test('Static invariants confirm reviewPaymentAtomicInFirestore wires Phase 7M helpers and guards all writes', () => {
  const src = fs.readFileSync(path.join(process.cwd(), 'src/services/firestoreService.ts'), 'utf-8');
  const start = src.indexOf('export async function reviewPaymentAtomicInFirestore(');
  const end = src.indexOf('export async function fetchCustomerOrdersFromFirestore(', start);
  assert.ok(start >= 0 && end > start, 'Could not locate reviewPaymentAtomicInFirestore boundaries');
  const fnSrc = src.slice(start, end);

  assert.equal(
    fnSrc.includes('reusingDifferentExistingProject'),
    false,
    'Old project.id !== effectiveProjectId check must be removed'
  );
  assert.equal(
    fnSrc.includes('validateExistingProjectConflicts('),
    true,
    'Must enforce validateExistingProjectConflicts inside transaction'
  );
  assert.equal(
    fnSrc.includes('resolveExistingProjectLinkDecision('),
    true,
    'Must use resolveExistingProjectLinkDecision before writing surpriseProjects/publicShares'
  );
  assert.equal(
    fnSrc.includes("if (projectDecision.mode === 'reuse_existing')"),
    true,
    'Must explicitly branch reuse_existing before create_new'
  );
  assert.equal(
    fnSrc.includes('batchTargets.push(`publicShares/${effectiveShareId}`)'),
    true,
    'Must still create publicShares for brand-new projects'
  );
  const reuseIdx = fnSrc.indexOf("if (projectDecision.mode === 'reuse_existing')");
  const shareWriteIdx = fnSrc.indexOf('batchTargets.push(`publicShares/${effectiveShareId}`)');
  assert.ok(reuseIdx > 0 && shareWriteIdx > reuseIdx, 'publicShares write must only be reachable in create_new branch');

  // Verify no tx.get occurs after the Phase 2 write marker
  const phase2Idx = fnSrc.indexOf('// Phase 2: ALL transaction writes.');
  assert.ok(phase2Idx > 0, 'Phase 2 marker missing');
  assert.equal(
    fnSrc.slice(phase2Idx).includes('tx.get('),
    false,
    'All tx.get() calls must stay before Phase 2 writes'
  );
});

console.log(`ALL ${passed}/${passed} PHASE 7M CONCURRENT RETRY PROTECTION TESTS PASSED (0 network/Firestore writes).`);

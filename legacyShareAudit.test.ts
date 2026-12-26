import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  doc,
  documentId,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  DocumentSnapshot,
  Query,
  QuerySnapshot,
} from 'firebase/firestore';
import { evaluateLegacyShareAudit, RawAuditDoc } from './src/utils/legacyShareAudit';
import {
  buildMinimalLockedTeaserConfig,
  DEFAULT_PBKDF2_ITERATIONS,
  encryptSurpriseConfig,
} from './src/utils/surpriseCrypto';
import type { SurpriseConfig } from './src/types';

function makeConfig(overrides: Partial<SurpriseConfig> = {}): SurpriseConfig {
  return {
    recipientName: 'Ananya',
    senderName: 'Rohan',
    occasionCategory: 'birthday',
    occasionTitle: 'Happy Birthday',
    occasionHeadlinePrefix: 'Happy Birthday,',
    theme: 'rose',
    letterContent: 'SUPER_SECRET_PRIVATE_LETTER_DO_NOT_LEAK',
    siteLockEnabled: false,
    photos: [],
    reasons: [],
    coupons: [],
    ...overrides,
  } as unknown as SurpriseConfig;
}

async function runUnitTests() {
  let passed = 0;
  const pass = (label: string) => {
    passed += 1;
    console.log(`PASS_UNIT [${passed}]: ${label}`);
  };

  const lockedCfg = makeConfig({ siteLockEnabled: true });
  const validPayload = await encryptSurpriseConfig(
    lockedCfg,
    'Udaipur-Forever-2026!',
    DEFAULT_PBKDF2_ITERATIONS
  );
  const minimalTeaser = buildMinimalLockedTeaserConfig(lockedCfg);

  const secretHash = 'scrypt:SECRET_HASH_999999';
  const secretPass = 'SECRET_PLAINTEXT_PASS_999999';
  const secretEmail = 'SECRET_PRIVATE_EMAIL@example.com';

  const publicShares: RawAuditDoc[] = [
    // Clean unlocked
    {
      id: 'share_clean_unlocked',
      data: {
        id: 'share_clean_unlocked',
        shareId: 'share_clean_unlocked',
        projectId: 'proj_clean_unlocked',
        isActive: true,
        isPublic: true,
        siteLockEnabled: false,
        config: makeConfig({ siteLockEnabled: false }),
      },
    },
    // Clean locked
    {
      id: 'share_clean_locked',
      data: {
        id: 'share_clean_locked',
        shareId: 'share_clean_locked',
        projectId: 'proj_clean_locked',
        isActive: true,
        isPublic: true,
        siteLockEnabled: true,
        lockedPayload: validPayload,
        config: minimalTeaser,
      },
    },
    // A: legacy hash + B: missing payload
    {
      id: 'share_issue_a_b',
      data: {
        id: 'share_issue_a_b',
        shareId: 'share_issue_a_b',
        projectId: 'proj_ab',
        isActive: true,
        isPublic: true,
        siteLockEnabled: true,
        siteLockPasswordHash: secretHash,
        config: minimalTeaser,
      },
    },
    // C: invalid payload
    {
      id: 'share_issue_c',
      data: {
        id: 'share_issue_c',
        shareId: 'share_issue_c',
        projectId: 'proj_c',
        isActive: true,
        isPublic: true,
        siteLockEnabled: true,
        lockedPayload: { version: 1, alg: 'AES-256-GCM', iterations: 1000 },
        config: minimalTeaser,
      },
    },
    // D: unlocked stale payload + E: sensitive plaintext fields
    {
      id: 'share_issue_d_e',
      data: {
        id: 'share_issue_d_e',
        shareId: 'share_issue_d_e',
        projectId: 'proj_de',
        isActive: true,
        isPublic: true,
        siteLockEnabled: false,
        lockedPayload: validPayload,
        siteLockPassword: secretPass,
        config: {
          customerEmail: secretEmail,
          letterContent: 'SUPER_SECRET_PRIVATE_LETTER_DO_NOT_LEAK',
        },
      },
    },
    // Orphaned share (project missing)
    {
      id: 'share_orphan',
      data: {
        id: 'share_orphan',
        shareId: 'share_orphan',
        projectId: 'proj_nonexistent',
        isActive: true,
        isPublic: true,
        siteLockEnabled: false,
        config: makeConfig(),
      },
    },
  ];

  const projects: RawAuditDoc[] = [
    { id: 'proj_clean_unlocked', data: { id: 'proj_clean_unlocked', ownerUid: 'u1', shareId: 'share_clean_unlocked', isActive: true, isPublic: true, config: makeConfig() } },
    { id: 'proj_clean_locked', data: { id: 'proj_clean_locked', ownerUid: 'u1', shareId: 'share_clean_locked', isActive: true, isPublic: true, config: minimalTeaser } },
    { id: 'proj_ab', data: { id: 'proj_ab', ownerUid: 'u1', shareId: 'share_issue_a_b', isActive: true, isPublic: true, config: minimalTeaser } },
    { id: 'proj_c', data: { id: 'proj_c', ownerUid: 'u1', shareId: 'share_issue_c', isActive: true, isPublic: true, config: minimalTeaser } },
    { id: 'proj_de', data: { id: 'proj_de', ownerUid: 'u1', shareId: 'share_issue_d_e', isActive: true, isPublic: true, config: makeConfig() } },
    // Missing ownerUid + mismatched id + missing publicShare
    { id: 'proj_bad_owner', data: { id: 'proj_wrong_id', ownerUid: '', shareId: 'share_missing', isActive: true, isPublic: true, config: {} } },
  ];

  const report = evaluateLegacyShareAudit({
    publicShares,
    projects,
    truncatedPublicShares: false,
    truncatedProjects: false,
    pagesScannedPublicShares: 1,
    pagesScannedProjects: 1,
  });

  assert.equal(report.completionStatus, 'COMPLETE');
  assert.equal(report.totalDocumentsInspected, 12);
  assert.equal(report.totalPublicShares, 6);
  assert.equal(report.totalProjects, 6);
  assert.equal(report.legacyHashCount, 1);
  assert.equal(report.lockedMissingPayloadCount, 1);
  assert.equal(report.lockedInvalidPayloadCount, 1);
  assert.equal(report.unlockedStaleFieldsCount, 1);
  assert.equal(report.sensitiveFieldsCount, 1);
  assert.equal(report.brokenReferenceCount, 2); // share_orphan + proj_bad_owner
  assert.equal(report.totalProblematicDocuments, 5); // 4 bad shares + 1 bad project
  assert.equal(report.totalCleanDocuments, 7); // 2 clean shares + 5 clean projects
  pass('Exact counts for A, B, C, D, E, broken refs, clean docs, and problematic docs verified');

  // Verify ZERO sensitive values appear anywhere in report JSON
  const serialized = JSON.stringify(report);
  assert.equal(serialized.includes(secretHash), false);
  assert.equal(serialized.includes(secretPass), false);
  assert.equal(serialized.includes(secretEmail), false);
  assert.equal(serialized.includes(validPayload.ciphertext), false);
  assert.equal(serialized.includes('SUPER_SECRET_PRIVATE_LETTER_DO_NOT_LEAK'), false);
  pass('Audit report exposes zero passwords, hashes, ciphertexts, emails, or letterContent');

  // Verify truncation produces INCOMPLETE and suppresses false-positive missing refs
  const truncatedReport = evaluateLegacyShareAudit({
    publicShares: [publicShares[5]], // share_orphan
    projects: [],
    truncatedPublicShares: false,
    truncatedProjects: true,
    pagesScannedPublicShares: 1,
    pagesScannedProjects: 5,
  });
  assert.equal(truncatedReport.completionStatus, 'INCOMPLETE');
  assert.equal(truncatedReport.brokenReferenceCount, 0);
  assert.ok(truncatedReport.incompleteReason?.includes('surpriseProjects'));
  pass('Truncated pagination reports INCOMPLETE and defers cross-collection missing-ref errors');

  // Verify orders, payments, and users correlation + exact math + zero private value leakage
  const secretName = 'SECRET_CUSTOMER_NAME_XYZ';
  const secretMobile = '9876501234';
  const secretUtr = 'UTR_SECRET_4455667788';
  const secretProofUrl = 'https://evil.example/SECRET_PROOF_IMG.png';

  const corrReport = evaluateLegacyShareAudit({
    publicShares: [],
    projects: [],
    orders: [
      {
        id: 'ord_pending',
        data: {
          status: 'pending_payment',
          customerUid: 'user_clean',
          amount: 499,
          customerName: secretName,
          customerEmail: secretEmail,
          customerMobile: secretMobile,
        },
      },
      {
        id: 'ord_approved_no_proj',
        data: {
          status: 'approved',
          customerUid: 'user_clean',
          amount: 499,
          customerName: secretName,
          customerEmail: secretEmail,
        },
      },
      {
        id: 'ord_broken_proj',
        data: {
          status: 'approved',
          customerUid: 'user_missing_uid',
          projectId: 'proj_missing_123',
          shareId: 'share_missing_123',
          amount: 999,
          customerName: secretName,
        },
      },
    ],
    payments: [
      {
        id: 'pay_with_proof',
        data: {
          orderId: 'ord_pending',
          customerUid: 'user_clean',
          amount: 499,
          status: 'submitted',
          utrNumber: secretUtr,
          screenshotUrl: 'firestore:payments/pay_with_proof/proof/latest',
        },
      },
      {
        id: 'pay_unexpected_ref',
        data: {
          orderId: 'ord_missing_999',
          customerUid: 'user_unexpected_ref',
          amount: 499,
          status: 'verified',
          projectId: 'proj_should_not_be_here',
          screenshotUrl: secretProofUrl,
        },
      },
    ],
    users: [
      {
        id: 'user_clean',
        data: { role: 'customer', email: secretEmail, fullName: secretName, status: 'pending' },
      },
      {
        id: 'user_unexpected_ref',
        data: { role: 'customer', shareId: 'share_should_not_be_here', status: 'active' },
      },
    ],
    truncatedPublicShares: false,
    truncatedProjects: false,
    truncatedOrders: false,
    truncatedPayments: false,
    truncatedUsers: false,
    pagesScannedPublicShares: 1,
    pagesScannedProjects: 1,
    pagesScannedOrders: 1,
    pagesScannedPayments: 1,
    pagesScannedUsers: 1,
  });
  assert.equal(corrReport.completionStatus, 'COMPLETE');
  assert.equal(corrReport.classification, 'LEGACY_DATA_FOUND');
  assert.equal(corrReport.totalDocumentsInspected, 7);
  assert.equal(corrReport.totalCleanDocuments + corrReport.totalProblematicDocuments, corrReport.totalDocumentsInspected);
  assert.equal(corrReport.totalOrders, 3);
  assert.equal(corrReport.approvedOrdersCount, 2);
  assert.equal(corrReport.ordersWithProjectRefCount, 1);
  assert.equal(corrReport.ordersWithShareRefCount, 1);
  assert.equal(corrReport.ordersMissingProjectOrShareCount, 1);
  assert.equal(corrReport.orderUserMismatchCount, 1); // ord_broken_proj -> user_missing_uid
  assert.equal(corrReport.totalPayments, 2);
  assert.equal(corrReport.paymentsWithProofRefCount, 1);
  assert.equal(corrReport.paymentsWithLegacyProofCount, 1);
  assert.equal(corrReport.paymentsWithProjectOrShareRefCount, 1);
  assert.equal(corrReport.paymentOrderMismatchCount, 1); // pay_unexpected_ref -> ord_missing_999
  assert.equal(corrReport.paymentUserMismatchCount, 0);
  assert.equal(corrReport.totalUsers, 2);
  assert.equal(corrReport.usersWithOrdersCount, 1);
  assert.equal(corrReport.usersWithProjectOrShareRefCount, 1);
  assert.equal(corrReport.brokenReferenceCount, 2); // ord_broken_proj + pay_unexpected_ref
  assert.equal(corrReport.totalProblematicDocuments, 4); // ord_approved_no_proj, ord_broken_proj, pay_unexpected_ref, user_unexpected_ref
  assert.equal(corrReport.totalCleanDocuments, 3); // ord_pending, pay_with_proof, user_clean
  const corrSerialized = JSON.stringify(corrReport);
  for (const leak of [secretName, secretMobile, secretEmail, secretUtr, secretProofUrl, 'proj_missing_123', 'share_missing_123', 'proj_should_not_be_here', 'share_should_not_be_here']) {
    assert.equal(corrSerialized.includes(leak), false, `Leaked private value: ${leak}`);
  }
  const emptyReport = evaluateLegacyShareAudit({
    publicShares: [],
    projects: [],
    orders: [],
    payments: [],
    users: [],
    truncatedPublicShares: false,
    truncatedProjects: false,
    truncatedOrders: false,
    truncatedPayments: false,
    truncatedUsers: false,
    pagesScannedPublicShares: 1,
    pagesScannedProjects: 1,
    pagesScannedOrders: 1,
    pagesScannedPayments: 1,
    pagesScannedUsers: 1,
  });
  assert.equal(emptyReport.classification, 'VERIFIED_EMPTY');
  pass('orders/payments/users consistency, proof counts, classifications, math invariant, and zero-leakage verified');

  // Verify zero write calls exist in audit evaluator or audit runner
  const evalSrc = fs.readFileSync(path.join(process.cwd(), 'src/utils/legacyShareAudit.ts'), 'utf-8');
  const svcSrc = fs.readFileSync(path.join(process.cwd(), 'src/services/firestoreService.ts'), 'utf-8');
  const auditStart = svcSrc.indexOf('async function fetchPaginatedDocsReadOnly(');
  const auditEnd = svcSrc.indexOf('export type AdminUidMigrationResult', auditStart);
  assert.ok(auditStart >= 0 && auditEnd > auditStart, 'Could not locate read-only audit runner boundaries');
  const runnerSlice = svcSrc.slice(auditStart, auditEnd);
  for (const writeOp of ['setDoc(', 'updateDoc(', 'deleteDoc(', 'writeBatch(', 'addDoc(']) {
    assert.equal(evalSrc.includes(writeOp), false, `Found write op ${writeOp} in legacyShareAudit.ts`);
    assert.equal(runnerSlice.includes(writeOp), false, `Found write op ${writeOp} in audit runner`);
  }
  pass('Static check confirms zero Firestore write calls in audit evaluator and paginated runner');

  return passed;
}

async function runEmulatorAccessTests() {
  const prodRules = fs.readFileSync(path.join(process.cwd(), 'firestore.rules'), 'utf-8');
  const testEnv = await initializeTestEnvironment({
    projectId: 'demo-lovewish-audit-test',
    firestore: {
      rules: prodRules,
      host: '127.0.0.1',
      port: 8080,
    },
  });

  let passed = 0;
  const pass = (label: string) => {
    passed += 1;
    console.log(`PASS_EMU [${passed}]: ${label}`);
  };

  try {
    await testEnv.clearFirestore();

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      const now = serverTimestamp();
      for (let i = 1; i <= 5; i += 1) {
        await setDoc(doc(db, 'surpriseProjects', `proj_${i}`), {
          id: `proj_${i}`,
          shareId: `share_${i}`,
          ownerUid: 'cust_1',
          orderId: `ord_${i}`,
          categorySlug: 'birthday',
          isPublic: true,
          isActive: true,
          config: { recipientName: `User ${i}` },
          createdAt: now,
          updatedAt: now,
        });
        await setDoc(doc(db, 'publicShares', `share_${i}`), {
          id: `share_${i}`,
          shareId: `share_${i}`,
          projectId: `proj_${i}`,
          categorySlug: 'birthday',
          isPublic: true,
          isActive: true,
          config: { recipientName: `User ${i}` },
          updatedAt: now,
        });
      }
      await setDoc(doc(db, 'orders', 'ord_1'), {
        id: 'ord_1',
        customerUid: 'cust_1',
        status: 'pending_payment',
        createdAt: now,
        updatedAt: now,
      });
      await setDoc(doc(db, 'payments', 'pay_1'), {
        id: 'pay_1',
        orderId: 'ord_1',
        customerUid: 'cust_1',
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      });
      await setDoc(doc(db, 'users', 'cust_1'), {
        uid: 'cust_1',
        role: 'customer',
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      });
    });

    const admin1Db = testEnv.authenticatedContext('admin_1', { email: 'cboydehradun@gmail.com', email_verified: true }).firestore();
    const admin2Db = testEnv.authenticatedContext('admin_2', { email: 'technochilde@gmail.com', email_verified: true }).firestore();
    const unverifiedAdminDb = testEnv.authenticatedContext('spoof', { email: 'cboydehradun@gmail.com', email_verified: false }).firestore();
    const custDb = testEnv.authenticatedContext('cust_1', { email: 'cust1@example.com', email_verified: true }).firestore();
    const anonDb = testEnv.unauthenticatedContext().firestore();

    // 1. Both authorized Super Admins can paginate all 5 audit collections (pageSize=2 over 5 docs = 3 pages)
    const paginateAll = async (dbRef: any, col: string) => {
      const out: RawAuditDoc[] = [];
      let cursor: DocumentSnapshot | null = null;
      let pages = 0;
      while (true) {
        const q: Query = cursor
          ? query(collection(dbRef, col), orderBy(documentId()), startAfter(cursor), limit(2))
          : query(collection(dbRef, col), orderBy(documentId()), limit(2));
        const snap: QuerySnapshot = await assertSucceeds(getDocs(q));
        pages += 1;
        for (const d of snap.docs) out.push({ id: d.id, data: d.data() });
        if (snap.docs.length < 2) break;
        cursor = snap.docs[snap.docs.length - 1];
      }
      return { out, pages };
    };

    const a1Shares = await paginateAll(admin1Db, 'publicShares');
    const a1Projs = await paginateAll(admin1Db, 'surpriseProjects');
    const a1Orders = await paginateAll(admin1Db, 'orders');
    const a1Payments = await paginateAll(admin1Db, 'payments');
    const a1Users = await paginateAll(admin1Db, 'users');
    assert.equal(a1Shares.out.length, 5);
    assert.equal(a1Shares.pages, 3);
    assert.equal(a1Projs.out.length, 5);
    assert.equal(a1Projs.pages, 3);
    assert.equal(a1Orders.out.length, 1);
    assert.equal(a1Payments.out.length, 1);
    assert.equal(a1Users.out.length, 1);
    const a1Report = evaluateLegacyShareAudit({
      publicShares: a1Shares.out,
      projects: a1Projs.out,
      orders: a1Orders.out,
      payments: a1Payments.out,
      users: a1Users.out,
      truncatedPublicShares: false,
      truncatedProjects: false,
      truncatedOrders: false,
      truncatedPayments: false,
      truncatedUsers: false,
      pagesScannedPublicShares: a1Shares.pages,
      pagesScannedProjects: a1Projs.pages,
      pagesScannedOrders: a1Orders.pages,
      pagesScannedPayments: a1Payments.pages,
      pagesScannedUsers: a1Users.pages,
    });
    assert.equal(a1Report.completionStatus, 'COMPLETE');
    assert.equal(a1Report.totalDocumentsInspected, 13);
    assert.equal(a1Report.totalCleanDocuments, 13);
    assert.equal(a1Report.totalProblematicDocuments, 0);
    pass('Super Admin cboydehradun@gmail.com paginated audit succeeded across all 5 collections (13 clean docs)');

    const a2Shares = await assertSucceeds(getDocs(query(collection(admin2Db, 'publicShares'), limit(10))));
    const a2Projs = await assertSucceeds(getDocs(query(collection(admin2Db, 'surpriseProjects'), limit(10))));
    const a2Orders = await assertSucceeds(getDocs(query(collection(admin2Db, 'orders'), limit(10))));
    const a2Payments = await assertSucceeds(getDocs(query(collection(admin2Db, 'payments'), limit(10))));
    const a2Users = await assertSucceeds(getDocs(query(collection(admin2Db, 'users'), limit(10))));
    assert.equal(a2Shares.size, 5);
    assert.equal(a2Projs.size, 5);
    assert.equal(a2Orders.size, 1);
    assert.equal(a2Payments.size, 1);
    assert.equal(a2Users.size, 1);
    pass('Super Admin technochilde@gmail.com read-only list access succeeded on all 5 collections');

    // 2. Unauthorized customer denied listing all 5 collections
    await assertFails(getDocs(query(collection(custDb, 'publicShares'), limit(10))));
    await assertFails(getDocs(query(collection(custDb, 'surpriseProjects'), limit(10))));
    await assertFails(getDocs(query(collection(custDb, 'orders'), limit(10))));
    await assertFails(getDocs(query(collection(custDb, 'payments'), limit(10))));
    await assertFails(getDocs(query(collection(custDb, 'users'), limit(10))));
    pass('Verified non-admin customer denied listing all 5 collections');

    // 3. Unverified email spoof denied
    await assertFails(getDocs(query(collection(unverifiedAdminDb, 'publicShares'), limit(10))));
    await assertFails(getDocs(query(collection(unverifiedAdminDb, 'surpriseProjects'), limit(10))));
    await assertFails(getDocs(query(collection(unverifiedAdminDb, 'orders'), limit(10))));
    await assertFails(getDocs(query(collection(unverifiedAdminDb, 'payments'), limit(10))));
    await assertFails(getDocs(query(collection(unverifiedAdminDb, 'users'), limit(10))));
    pass('Unverified admin email spoof denied listing all 5 collections');

    // 4. Unauthenticated user denied
    await assertFails(getDocs(query(collection(anonDb, 'publicShares'), limit(10))));
    await assertFails(getDocs(query(collection(anonDb, 'surpriseProjects'), limit(10))));
    await assertFails(getDocs(query(collection(anonDb, 'orders'), limit(10))));
    await assertFails(getDocs(query(collection(anonDb, 'payments'), limit(10))));
    await assertFails(getDocs(query(collection(anonDb, 'users'), limit(10))));
    pass('Unauthenticated caller denied listing all 5 collections');

    // 5. Confirm zero documents were added/removed/mutated
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const sCount = (await getDocs(collection(ctx.firestore(), 'publicShares'))).size;
      const pCount = (await getDocs(collection(ctx.firestore(), 'surpriseProjects'))).size;
      const oCount = (await getDocs(collection(ctx.firestore(), 'orders'))).size;
      const payCount = (await getDocs(collection(ctx.firestore(), 'payments'))).size;
      const uCount = (await getDocs(collection(ctx.firestore(), 'users'))).size;
      assert.equal(sCount, 5);
      assert.equal(pCount, 5);
      assert.equal(oCount, 1);
      assert.equal(payCount, 1);
      assert.equal(uCount, 1);
    });
    pass('Zero Firestore mutations confirmed across all 5 collections');
  } finally {
    await testEnv.cleanup();
  }

  return passed;
}

async function main() {
  const unitPassed = await runUnitTests();
  const emuPassed = await runEmulatorAccessTests();
  console.log(`\nALL ${unitPassed} UNIT + ${emuPassed} EMULATOR AUDIT TESTS PASSED.`);
}

main().catch((err) => {
  console.error('AUDIT TEST FAILURE:', err);
  process.exit(1);
});

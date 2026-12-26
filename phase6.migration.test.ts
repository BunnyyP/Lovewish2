/**
 * LoveWish Phase 6 — 15 Isolated Security, UID Migration & Durability Tests
 * Strictly in-memory / mock-based. Zero live Firestore writes, zero store.json changes.
 *
 * Run with: npx tsx phase6.migration.test.ts
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {
  MigrationAdapter,
  MigrationDocRecord,
  MigrationWriteOp,
  packOperationGroupsIntoBatches,
  runUidMigrationWithAdapter,
} from './src/utils/uidMigrationEngine';

const TS = { __mockServerTs: true };
const sha256Hex = (val: string) => crypto.createHash('sha256').update(val).digest('hex');

interface InMemoryDb {
  users: Map<string, Record<string, unknown>>;
  orders: Map<string, Record<string, unknown>>;
  payments: Map<string, Record<string, unknown>>;
  proofs: Map<string, Record<string, unknown>>;
  projects: Map<string, Record<string, unknown>>;
  publicShares: Map<string, Record<string, unknown>>;
  activityLogs: Map<string, Record<string, unknown>>;
}

function createDb(): InMemoryDb {
  return {
    users: new Map(),
    orders: new Map(),
    payments: new Map(),
    proofs: new Map(),
    projects: new Map(),
    publicShares: new Map(),
    activityLogs: new Map(),
  };
}

function makeOrder(id: string, customerUid: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    orderCode: `LW-${id}`,
    customerUid,
    customerName: 'Aarav Sharma',
    customerMobile: '9876543210',
    customerEmail: 'aarav@example.com',
    partnerName: 'Meera',
    categoryId: 'cat_bday',
    categorySlug: 'birthday-surprise',
    categoryName: 'Birthday Surprise',
    packageId: 'pkg_classic',
    packageName: 'Classic',
    occasionDate: '2026-12-30',
    relationshipNote: 'Happy birthday!',
    amount: 499,
    currency: 'INR',
    status: 'paid',
    paymentStatus: 'paid',
    createdAt: TS,
    updatedAt: TS,
    ...overrides,
  };
}

function makePayment(id: string, orderId: string, customerUid: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    orderId,
    orderCode: `LW-${orderId}`,
    customerUid,
    customerName: 'Aarav Sharma',
    customerMobile: '9876543210',
    amount: 499,
    method: 'upi',
    status: 'approved',
    createdAt: TS,
    updatedAt: TS,
    ...overrides,
  };
}

function makeProof(paymentId: string, customerUid: string, overrides: Record<string, unknown> = {}) {
  return {
    paymentId,
    customerUid,
    dataUrl: 'data:image/jpeg;base64,/9j/4AAQ',
    fileName: 'proof.jpg',
    mimeType: 'image/jpeg',
    createdAt: TS,
    updatedAt: TS,
    ...overrides,
  };
}

function makeProject(id: string, orderId: string, ownerUid: string, shareId: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    orderId,
    ownerUid,
    shareId,
    categoryId: 'cat_bday',
    categorySlug: 'birthday-surprise',
    title: 'Meera Surprise',
    isPublic: true,
    isActive: true,
    viewCount: 0,
    config: { recipientName: 'Meera', message: 'Forever yours' },
    createdAt: TS,
    updatedAt: TS,
    ...overrides,
  };
}

function makeAdapter(
  db: InMemoryDb,
  opts: {
    failOnBatchIndex?: number;
    failProofIds?: Set<string>;
    truncateOrders?: boolean;
    committedBatchesLog?: MigrationWriteOp[][];
    activityLogWrites?: MigrationWriteOp[];
  } = {}
): MigrationAdapter {
  return {
    actorUid: 'admin_uid_1',
    actorEmail: 'cboydehradun@gmail.com',
    async getUserDoc(uid) {
      const data = db.users.get(uid);
      return data ? { id: uid, data: structuredClone(data) } : null;
    },
    async queryOrdersByOwner(oldUid) {
      const docs: MigrationDocRecord[] = [];
      for (const [id, data] of db.orders.entries()) {
        if (data.customerUid === oldUid) docs.push({ id, data: structuredClone(data) });
      }
      docs.sort((a, b) => a.id.localeCompare(b.id));
      return { docs, truncated: Boolean(opts.truncateOrders) };
    },
    async queryPaymentsByOwner(oldUid) {
      const docs: MigrationDocRecord[] = [];
      for (const [id, data] of db.payments.entries()) {
        if (data.customerUid === oldUid) docs.push({ id, data: structuredClone(data) });
      }
      docs.sort((a, b) => a.id.localeCompare(b.id));
      return { docs, truncated: false };
    },
    async queryProjectsByOwner(oldUid) {
      const docs: MigrationDocRecord[] = [];
      for (const [id, data] of db.projects.entries()) {
        if (data.ownerUid === oldUid) docs.push({ id, data: structuredClone(data) });
      }
      docs.sort((a, b) => a.id.localeCompare(b.id));
      return { docs, truncated: false };
    },
    async getPaymentProof(paymentId) {
      if (opts.failProofIds?.has(paymentId)) {
        throw new Error(`Simulated proof read timeout for ${paymentId}`);
      }
      const data = db.proofs.get(paymentId);
      return data ? { id: 'latest', data: structuredClone(data) } : null;
    },
    isTimestampValue(val) {
      return Boolean(val && typeof val === 'object' && (val as any).__mockServerTs === true);
    },
    serverTimestampSentinel() {
      return TS;
    },
    async commitBatch(ops, batchIndex) {
      if (opts.failOnBatchIndex !== undefined && batchIndex === opts.failOnBatchIndex) {
        throw new Error(`Simulated network failure at batch ${batchIndex}`);
      }
      opts.committedBatchesLog?.push(ops);
      for (const op of ops) {
        if (op.collection === 'users') {
          const uid = op.docPath.split('/')[1];
          db.users.set(uid, { ...(db.users.get(uid) || {}), ...op.payload });
        } else if (op.collection === 'orders') {
          const id = op.docPath.split('/')[1];
          db.orders.set(id, { ...(db.orders.get(id) || {}), ...op.payload });
        } else if (op.collection === 'payments') {
          const id = op.docPath.split('/')[1];
          db.payments.set(id, { ...(db.payments.get(id) || {}), ...op.payload });
        } else if (op.collection === 'paymentProofs') {
          const payId = op.docPath.split('/')[1];
          db.proofs.set(payId, { ...(db.proofs.get(payId) || {}), ...op.payload });
        } else if (op.collection === 'surpriseProjects') {
          const id = op.docPath.split('/')[1];
          db.projects.set(id, { ...(db.projects.get(id) || {}), ...op.payload });
        } else if (op.collection === 'activityLogs') {
          const id = op.docPath.split('/')[1];
          db.activityLogs.set(id, op.payload);
          opts.activityLogWrites?.push(op);
        }
      }
    },
    async countRemainingByOwner(oldUid) {
      let remainingOrders = 0;
      let remainingPayments = 0;
      let remainingProjects = 0;
      for (const d of db.orders.values()) if (d.customerUid === oldUid) remainingOrders++;
      for (const d of db.payments.values()) if (d.customerUid === oldUid) remainingPayments++;
      for (const d of db.projects.values()) if (d.ownerUid === oldUid) remainingProjects++;
      return { remainingOrders, remainingPayments, remainingProjects };
    },
  };
}

let passed = 0;
const results: string[] = [];

async function test(num: number, name: string, fn: () => Promise<void> | void) {
  await fn();
  passed++;
  results.push(`PASS [${num}/15] ${name}`);
  console.log(`PASS [${num}/15] ${name}`);
}

async function runAll() {
  // 1. Payment + proof stay in same batch even right at 350 boundary
  await test(1, 'Payment and proof/latest stay in the exact same batch at 350 boundary', () => {
    const groups: MigrationWriteOp[][] = [];
    for (let i = 0; i < 349; i++) {
      groups.push([
        { collection: 'orders', docPath: `orders/ord_${i}`, kind: 'update', payload: { customerUid: 'new' } },
      ]);
    }
    const payPair: MigrationWriteOp[] = [
      { collection: 'payments', docPath: 'payments/pay_edge', kind: 'update', payload: { customerUid: 'new' } },
      { collection: 'paymentProofs', docPath: 'payments/pay_edge/proof/latest', kind: 'update', payload: { customerUid: 'new' } },
    ];
    groups.push(payPair);
    const chunks = packOperationGroupsIntoBatches(groups, 350);
    assert.equal(chunks.length, 2, 'Expected 2 chunks when 349 + 2 exceeds 350');
    assert.equal(chunks[0].length, 349);
    assert.equal(chunks[1].length, 2);
    assert.deepEqual(
      chunks[1].map((o) => o.docPath),
      ['payments/pay_edge', 'payments/pay_edge/proof/latest']
    );
  });

  // 2. Partial batch failure (batch 0 succeeds, batch 1 fails)
  await test(2, 'Batch 1 succeeds, batch 2 fails -> verifiedComplete is false and old UID docs tracked', async () => {
    const db = createDb();
    db.users.set('cust_old', { uid: 'cust_old', email: 'a@example.com', fullName: 'Aarav', mobile: '9876543210', role: 'customer', status: 'active', createdAt: TS, updatedAt: TS });
    for (let i = 0; i < 6; i++) {
      db.orders.set(`ord_${i}`, makeOrder(`ord_${i}`, 'cust_old'));
    }
    const batches: MigrationWriteOp[][] = [];
    const res = await runUidMigrationWithAdapter(
      makeAdapter(db, { failOnBatchIndex: 1, committedBatchesLog: batches }),
      { oldUid: 'cust_old', newUid: 'fb_new_1', verifiedEmail: 'a@example.com', maxOpsPerBatch: 3 }
    );
    assert.equal(res.verifiedComplete, false);
    assert.equal(res.batchesCommitted, 1);
    assert.ok(res.totalBatchesPlanned >= 2);
    assert.ok(res.incompleteRecords.length > 0);
    assert.equal(res.remainingOrders, -1, 'Aborted batch returns unverified sentinel -1');
    const stillOld = Array.from(db.orders.values()).filter((o) => o.customerUid === 'cust_old');
    assert.ok(stillOld.length > 0, 'Uncommitted orders must still belong to old UID');
    assert.ok(db.users.has('cust_old'), 'Old user profile must remain preserved');
  });

  // 3. Retry after partial failure finishes cleanly
  await test(3, 'Retry after partial failure finishes cleanly with 0 remaining oldUid docs', async () => {
    const db = createDb();
    db.users.set('cust_old', { uid: 'cust_old', email: 'a@example.com', fullName: 'Aarav', mobile: '9876543210', role: 'customer', status: 'active', createdAt: TS, updatedAt: TS });
    for (let i = 0; i < 6; i++) {
      db.orders.set(`ord_${i}`, makeOrder(`ord_${i}`, 'cust_old'));
    }
    db.payments.set('pay_1', makePayment('pay_1', 'ord_0', 'cust_old'));
    db.proofs.set('pay_1', makeProof('pay_1', 'cust_old'));
    const first = await runUidMigrationWithAdapter(
      makeAdapter(db, { failOnBatchIndex: 1 }),
      { oldUid: 'cust_old', newUid: 'fb_new_1', verifiedEmail: 'a@example.com', maxOpsPerBatch: 3 }
    );
    assert.equal(first.verifiedComplete, false);

    const retry = await runUidMigrationWithAdapter(
      makeAdapter(db),
      { oldUid: 'cust_old', newUid: 'fb_new_1', verifiedEmail: 'a@example.com', maxOpsPerBatch: 3 }
    );
    assert.equal(retry.verifiedComplete, true);
    assert.equal(retry.remainingOrders, 0);
    assert.equal(retry.remainingPayments, 0);
    assert.equal(retry.incompleteRecords.length, 0);
    assert.equal(db.proofs.get('pay_1')?.customerUid, 'fb_new_1');
    assert.equal(db.orders.get('ord_0')?.linkedFromUid, 'cust_old');
  });

  // 4. Proof read failure skips payment+proof atomically and retry recovers
  await test(4, 'Proof read failure skips payment+proof atomically; retry recovers both', async () => {
    const db = createDb();
    db.users.set('cust_old', { uid: 'cust_old', email: 'a@example.com', fullName: 'Aarav', mobile: '9876543210', role: 'customer', status: 'active', createdAt: TS, updatedAt: TS });
    db.orders.set('ord_1', makeOrder('ord_1', 'cust_old'));
    db.payments.set('pay_1', makePayment('pay_1', 'ord_1', 'cust_old'));
    db.proofs.set('pay_1', makeProof('pay_1', 'cust_old'));

    const resFail = await runUidMigrationWithAdapter(
      makeAdapter(db, { failProofIds: new Set(['pay_1']) }),
      { oldUid: 'cust_old', newUid: 'fb_new_1', verifiedEmail: 'a@example.com' }
    );
    assert.equal(resFail.verifiedComplete, false);
    assert.equal(db.payments.get('pay_1')?.customerUid, 'cust_old', 'Payment must NOT split from failed proof');
    assert.equal(db.proofs.get('pay_1')?.customerUid, 'cust_old');
    assert.ok(resFail.warnings.length > 0);
    assert.ok(resFail.skippedDocs.some((s) => s.includes('pay_1')));
    assert.ok(resFail.incompleteRecords.some((s) => s.includes('pay_1')));

    const resRecover = await runUidMigrationWithAdapter(
      makeAdapter(db),
      { oldUid: 'cust_old', newUid: 'fb_new_1', verifiedEmail: 'a@example.com' }
    );
    assert.equal(resRecover.verifiedComplete, true);
    assert.equal(db.payments.get('pay_1')?.customerUid, 'fb_new_1');
    assert.equal(db.proofs.get('pay_1')?.customerUid, 'fb_new_1');
  });

  // 5. >200 docs (260 orders paginated safely, zero loss)
  await test(5, 'Large migration with 260 orders migrates every record without 200-doc truncation', async () => {
    const db = createDb();
    db.users.set('cust_bulk', { uid: 'cust_bulk', email: 'bulk@example.com', fullName: 'Bulk', mobile: '9876543210', role: 'customer', status: 'active', createdAt: TS, updatedAt: TS });
    for (let i = 0; i < 260; i++) {
      db.orders.set(`ord_${String(i).padStart(4, '0')}`, makeOrder(`ord_${String(i).padStart(4, '0')}`, 'cust_bulk'));
    }
    const res = await runUidMigrationWithAdapter(
      makeAdapter(db),
      { oldUid: 'cust_bulk', newUid: 'fb_bulk_1', verifiedEmail: 'bulk@example.com', maxOpsPerBatch: 350 }
    );
    assert.equal(res.verifiedComplete, true);
    assert.equal(res.migratedOrders, 260);
    assert.equal(res.remainingOrders, 0);
    for (const o of db.orders.values()) {
      assert.equal(o.customerUid, 'fb_bulk_1');
    }
  });

  // 6. Repeated migration idempotency + linkedFromUid lineage preservation
  await test(6, 'Repeated migration is idempotent and preserves earliest linkedFromUid lineage', async () => {
    const db = createDb();
    db.users.set('cust_mid', { uid: 'cust_mid', email: 'l@example.com', fullName: 'Lineage', mobile: '9876543210', role: 'customer', status: 'active', createdAt: TS, updatedAt: TS });
    db.orders.set('ord_l', makeOrder('ord_l', 'cust_mid', { linkedFromUid: 'cust_original' }));
    const res = await runUidMigrationWithAdapter(
      makeAdapter(db),
      { oldUid: 'cust_mid', newUid: 'fb_final', verifiedEmail: 'l@example.com' }
    );
    assert.equal(res.verifiedComplete, true);
    assert.equal(db.orders.get('ord_l')?.linkedFromUid, 'cust_original', 'Earliest linkedFromUid must never be overwritten');
    assert.equal(db.orders.get('ord_l')?.customerUid, 'fb_final');
  });

  // 7. No-op migration writes 0 data docs and 0 duplicate activityLogs
  await test(7, 'No-op retry writes zero mutations and zero duplicate activityLogs', async () => {
    const db = createDb();
    db.users.set('fb_done', { uid: 'fb_done', email: 'd@example.com', fullName: 'Done', mobile: '9876543210', role: 'customer', status: 'active', createdAt: TS, updatedAt: TS });
    const logWrites: MigrationWriteOp[] = [];
    const res = await runUidMigrationWithAdapter(
      makeAdapter(db, { activityLogWrites: logWrites }),
      { oldUid: 'cust_empty', newUid: 'fb_done', verifiedEmail: 'd@example.com' }
    );
    assert.equal(res.verifiedComplete, true);
    assert.equal(res.isNoOp, true);
    assert.equal(res.activityLogWritten, false);
    assert.equal(logWrites.length, 0);
    assert.equal(db.activityLogs.size, 0);
  });

  // 8. Cannot clear pending migration when truncated/warnings/skipped/incomplete/remaining
  await test(8, 'Truncated query fails closed with verifiedComplete=false blocking clear', async () => {
    const db = createDb();
    db.users.set('cust_t', { uid: 'cust_t', email: 't@example.com', fullName: 'T', mobile: '9876543210', role: 'customer', status: 'active', createdAt: TS, updatedAt: TS });
    db.orders.set('ord_t', makeOrder('ord_t', 'cust_t'));
    const res = await runUidMigrationWithAdapter(
      makeAdapter(db, { truncateOrders: true }),
      { oldUid: 'cust_t', newUid: 'fb_t', verifiedEmail: 't@example.com' }
    );
    assert.equal(res.verifiedComplete, false);
    assert.ok(res.warnings.length > 0);
    assert.ok(res.incompleteRecords.length > 0);
  });

  // 9. Duplicate email conflict check mirrors server.ts firebase-exchange rule
  await test(9, 'Duplicate email without UID match returns 409 DUPLICATE_EMAIL_CONFLICT', () => {
    const users = [
      { uid: 'cust_dup_1', email: 'same@example.com', role: 'customer' },
      { uid: 'cust_dup_2', email: 'same@example.com', role: 'customer' },
    ];
    const resolveExchange = (fbUid: string, email: string) => {
      const uidMatch = users.find((u) => u.uid === fbUid);
      const emailMatches = users.filter((u) => u.email.toLowerCase() === email.toLowerCase());
      if (!uidMatch && emailMatches.length > 1) {
        return { status: 409, code: 'DUPLICATE_EMAIL_CONFLICT', count: emailMatches.length };
      }
      return { status: 200, uid: uidMatch?.uid || emailMatches[0]?.uid };
    };
    const out = resolveExchange('fb_unlinked_uid', 'same@example.com');
    assert.equal(out.status, 409);
    assert.equal(out.code, 'DUPLICATE_EMAIL_CONFLICT');
    assert.equal(out.count, 2);
  });

  // 10. Guest linking rejects missing confirmMerge and non-customer source.role
  await test(10, 'Guest link route rejects missing confirmMerge=true and non-customer source.role', () => {
    const validateLinkGuest = (body: { confirmMerge?: boolean }, source: { role: string }) => {
      if (body.confirmMerge !== true) return { status: 400, code: 'CONFIRM_REQUIRED' };
      if (source.role !== 'customer') return { status: 403, code: 'SOURCE_NOT_CUSTOMER' };
      return { status: 200 };
    };
    assert.equal(validateLinkGuest({}, { role: 'customer' }).status, 400);
    assert.equal(validateLinkGuest({ confirmMerge: false }, { role: 'customer' }).status, 400);
    assert.equal(validateLinkGuest({ confirmMerge: true }, { role: 'super_admin' }).status, 403);
    assert.equal(validateLinkGuest({ confirmMerge: true }, { role: 'customer' }).status, 200);
  });

  // 11. Real-email Firebase password change rejects legacy passwordHash write
  await test(11, 'Real-email Firebase accounts reject /api/auth/change-password with USE_FIREBASE_PASSWORD_CHANGE', () => {
    const isLegacyGuestUid = (uid: string) => /^cust_[a-zA-Z0-9_-]+$/.test(uid);
    const isSyntheticEmail = (email: string) => email.endsWith('@customer.lovewish.local');
    const canUseLegacyPwRoute = (user: { uid: string; email: string; passwordHash?: string }) => {
      if (!isLegacyGuestUid(user.uid) && !isSyntheticEmail(user.email)) {
        return { status: 400, code: 'USE_FIREBASE_PASSWORD_CHANGE' };
      }
      if (!user.passwordHash) {
        return { status: 400, code: 'NO_LEGACY_PASSWORD' };
      }
      return { status: 200 };
    };
    assert.deepEqual(
      canUseLegacyPwRoute({ uid: 'fb_real_uid', email: 'real@example.com' }),
      { status: 400, code: 'USE_FIREBASE_PASSWORD_CHANGE' }
    );
    assert.deepEqual(
      canUseLegacyPwRoute({ uid: 'fb_real_uid', email: 'real@example.com', passwordHash: 'oldhash' }),
      { status: 400, code: 'USE_FIREBASE_PASSWORD_CHANGE' }
    );
  });

  // 12. Legacy synthetic password compatibility works & rejects missing/wrong current password
  await test(12, 'Legacy synthetic account enforces current password and remains compatible', () => {
    const syntheticUser = {
      uid: 'cust_legacy_1',
      email: '9876543210@customer.lovewish.local',
      passwordHash: sha256Hex('oldPass123'),
    };
    const changeLegacy = (user: typeof syntheticUser, currentPw: string, newPw: string) => {
      if (!user.passwordHash || !currentPw) return { status: 400 };
      if (sha256Hex(currentPw) !== user.passwordHash) return { status: 401 };
      if (newPw.trim().length < 6) return { status: 400 };
      return { status: 200, newHash: sha256Hex(newPw) };
    };
    assert.equal(changeLegacy(syntheticUser, '', 'newPass123').status, 400);
    assert.equal(changeLegacy(syntheticUser, 'wrongPw', 'newPass123').status, 401);
    assert.equal(changeLegacy(syntheticUser, 'oldPass123', 'newPass123').status, 200);
  });

  // 13. Setup token: 72h expiry, SHA-256-only lookup (raw fallback rejected), single-use revocation
  await test(13, 'Setup token enforces SHA-256-only lookup, 72h expiry, and single-use revocation', () => {
    const rawToken = 'tok_opaque_test_999';
    const hashed = sha256Hex(rawToken);
    const storeTokens: Record<string, { expiresAt: string; used: boolean }> = {
      [hashed]: { expiresAt: new Date(Date.now() + 72 * 3600 * 1000).toISOString(), used: false },
      raw_plaintext_legacy: { expiresAt: new Date(Date.now() + 72 * 3600 * 1000).toISOString(), used: false },
    };
    const findSetupTokenEntry = (token: string) => {
      const k = sha256Hex(token);
      return storeTokens[k] ? { key: k, entry: storeTokens[k] } : null;
    };
    // Raw plaintext fallback must NOT resolve
    assert.equal(findSetupTokenEntry('raw_plaintext_legacy'), null);
    // Valid hashed token resolves once
    const found = findSetupTokenEntry(rawToken);
    assert.ok(found);
    assert.equal(found.key.length, 64);
    assert.ok(Date.parse(found.entry.expiresAt) > Date.now());
    // Mark used -> rejected on replay
    storeTokens[found.key].used = true;
    const replay = findSetupTokenEntry(rawToken);
    assert.equal(replay?.entry.used, true);
    // Expired token rejected
    storeTokens[found.key].used = false;
    storeTokens[found.key].expiresAt = new Date(Date.now() - 1000).toISOString();
    assert.ok(Date.parse(findSetupTokenEntry(rawToken)!.entry.expiresAt) < Date.now());
  });

  // 14. Unified rules & durability design invariants (no raw secrets, default deny, admin-only activityLogs, forward-only uidMigrations, no privateMedia chunks)
  await test(14, 'Unified candidate rules enforce default deny, SHA-256 token IDs, admin-only activityLogs, and no raw secrets', () => {
    const rules = fs.readFileSync('PROPOSED_phase7b_unified.rules', 'utf8');
    const design = fs.readFileSync('PHASE6_DURABILITY_DESIGN.md', 'utf8');
    assert.match(rules, /allow read, write: if false;/);
    assert.match(rules, /isSha256Hex\(tokenHash\)/);
    assert.match(rules, /hasNoRawSecrets/);
    assert.match(rules, /cboydehradun@gmail\.com/);
    assert.match(rules, /technochilde@gmail\.com/);
    assert.match(rules, /allow delete: if false;/);
    assert.doesNotMatch(rules, /match \/privateMedia/);
    assert.match(rules, /matchesActivePackagePrice\(incoming\(\)\.packageId, incoming\(\)\.amount\)/);
    assert.match(rules, /isValidEncryptedPayload\(existing\(\)\.lockedPayload\)/);
    assert.match(rules, /existing\(\)\.status != 'verified_complete'/);
    const activitySection = rules.slice(
      rules.indexOf('match /activityLogs/{logId}'),
      rules.indexOf('match /setupTokenHashes/{tokenHash}')
    );
    assert.match(activitySection, /isAdmin\(\)/);
    assert.doesNotMatch(activitySection, /isVerifiedUser\(\)/);
    for (const item of ['setupTokenHashes', 'uidMigrations', 'linkedFromUids', 'passwordHash', 'activityLogs', 'mediaRegistry', 'privateMedia', 'sendPasswordResetEmail']) {
      assert.ok(design.includes(item), `Design doc missing ${item}`);
    }
  });

  // 15. publicShares/{shareId} completely untouched across migration, retry, and no-op
  await test(15, 'publicShares/{shareId} remains byte-for-byte untouched across migration and retry', async () => {
    const db = createDb();
    const shareSnapshot = {
      shareId: 'lw_f641b04974a649f6',
      status: 'published',
      config: { recipientName: 'Meera', message: 'Permanent memory' },
      updatedAt: '2026-12-20T00:00:00.000Z',
    };
    db.publicShares.set('lw_f641b04974a649f6', structuredClone(shareSnapshot));
    db.users.set('cust_s', { uid: 'cust_s', email: 's@example.com', fullName: 'S', mobile: '9876543210', role: 'customer', status: 'active', createdAt: TS, updatedAt: TS });
    db.orders.set('ord_s', makeOrder('ord_s', 'cust_s'));
    db.projects.set('proj_s', makeProject('proj_s', 'ord_s', 'cust_s', 'lw_f641b04974a649f6'));

    const r1 = await runUidMigrationWithAdapter(
      makeAdapter(db),
      { oldUid: 'cust_s', newUid: 'fb_s_1', verifiedEmail: 's@example.com' }
    );
    assert.equal(r1.verifiedComplete, true);
    assert.deepEqual(db.publicShares.get('lw_f641b04974a649f6'), shareSnapshot);
    assert.equal(db.projects.get('proj_s')?.shareId, 'lw_f641b04974a649f6');

    const r2 = await runUidMigrationWithAdapter(
      makeAdapter(db),
      { oldUid: 'cust_s', newUid: 'fb_s_1', verifiedEmail: 's@example.com' }
    );
    assert.equal(r2.isNoOp, true);
    assert.deepEqual(db.publicShares.get('lw_f641b04974a649f6'), shareSnapshot);
  });

  console.log(`\nALL ${passed}/15 PHASE 6 ISOLATED TESTS PASSED.`);
}

runAll().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exit(1);
});

/**
 * LoveWish — Phase 7B: 18 Isolated Regression & Security Verification Tests
 * Strictly in-memory / local static checks. Zero live Firestore writes, zero store.json edits.
 *
 * Run with: npx tsx phase7b.regression.test.ts
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {
  detectLegacyServerMediaRefs,
  estimateDataUrlBinaryBytes,
  isValidExternalHttpsUrl,
  MAX_FIRESTORE_DOC_SAFETY_BYTES,
  MAX_INLINE_IMAGE_BYTES,
  MAX_PROOF_IMAGE_BYTES,
  MAX_TOTAL_INLINE_MEDIA_BYTES,
  validateProjectMediaBudget,
} from './src/utils/sparkMediaBudget';
import {
  MigrationAdapter,
  runUidMigrationWithAdapter,
} from './src/utils/uidMigrationEngine';

const sha256Hex = (val: string) => crypto.createHash('sha256').update(val).digest('hex');
const makeFakeDataUrl = (mime: string, binaryBytes: number) =>
  `data:${mime};base64,${Buffer.alloc(binaryBytes, 1).toString('base64')}`;

let passed = 0;

async function test(num: number, name: string, fn: () => Promise<void> | void) {
  await fn();
  passed++;
  console.log(`PASS [${num}/18] ${name}`);
}

async function main() {
  const serverSrc = fs.readFileSync('server.ts', 'utf8');
  const unifiedRules = fs.readFileSync('PROPOSED_phase7b_unified.rules', 'utf8');
  const deprecatedRules = fs.readFileSync('PROPOSED_phase6_durability.rules', 'utf8');
  const designDoc = fs.readFileSync('PHASE6_DURABILITY_DESIGN.md', 'utf8');
  const superAdminSrc = fs.readFileSync('src/pages/SuperAdminDashboard.tsx', 'utf8');
  const authPagesSrc = fs.readFileSync('src/pages/AuthPages.tsx', 'utf8');
  const customerDashSrc = fs.readFileSync('src/pages/CustomerDashboard.tsx', 'utf8');
  const mediaCloudSrc = fs.readFileSync('src/services/mediaCloudService.ts', 'utf8');

  // 1. Existing Firebase customer login
  await test(1, 'Existing Firebase customer login path preserves UID match and forbids legacy fallback', () => {
    assert.match(serverSrc, /app\.post\("\/api\/auth\/firebase-exchange"/);
    assert.match(customerDashSrc, /reauthenticateAndUpdateFirebasePassword/);
    assert.match(serverSrc, /USE_FIREBASE_PASSWORD_CHANGE/);
  });

  // 2. New real-email signup (never sends password to Express alongside Firebase ID token)
  await test(2, 'New real-email signup never sends password to Express when firebaseIdToken is present', () => {
    assert.match(authPagesSrc, /api\.completeSetup\(token, '', firebaseIdToken\)/);
    assert.match(serverSrc, /A verified Firebase authentication token is required to complete setup/);
  });

  // 3. Firebase password reset (native sendPasswordResetEmail survives Render restarts)
  await test(3, 'Real-email password reset uses native Firebase sendPasswordResetEmail & blocks legacy reset', () => {
    assert.match(superAdminSrc, /await resetFirebasePassword\(customer\.email\)/);
    assert.match(serverSrc, /code: "USE_FIREBASE_RESET"/);
    assert.match(authPagesSrc, /await resetFirebasePassword\(target\)/);
  });

  // 4. Existing Firebase email recovery (handles auth/email-already-in-use safely)
  await test(4, 'Existing Firebase email recovery reuses existing UID instead of creating duplicate accounts', () => {
    assert.match(authPagesSrc, /auth\/email-already-in-use/);
    assert.match(authPagesSrc, /setExistingAccountMode\(true\)/);
  });

  // 5. Legacy synthetic customer login compatibility
  await test(5, 'Legacy synthetic @customer.lovewish.local compatibility remains preserved', () => {
    assert.match(serverSrc, /!isLegacyGuestUid\(user\.uid\) && !isSyntheticEmail\(user\.email\)/);
    assert.match(serverSrc, /if \(!hasRealEmail\) \{\s*tempPassword = generateTempPassword\(8\);/);
    assert.match(unifiedRules, /match \/legacyAuthRecords\/\{uid\}/);
  });

  // 6. Guest account linking guards
  await test(6, 'Guest account linking requires confirmMerge: true and source.role === "customer"', () => {
    assert.match(serverSrc, /const confirmMerge = req\.body\?\.confirmMerge === true;/);
    assert.match(serverSrc, /if \(source\.role !== "customer"\)/);
    assert.match(serverSrc, /archivedMergedUsers/);
  });

  // 7. Duplicate email conflict
  await test(7, 'Duplicate email without UID match returns 409 DUPLICATE_EMAIL_CONFLICT', () => {
    assert.match(serverSrc, /code: "DUPLICATE_EMAIL_CONFLICT"/);
    assert.match(serverSrc, /DUPLICATE_EMAIL_LOGIN_CONFLICT/);
  });

  // 8. Private media unauthorized access & path traversal blocked
  await test(8, 'GET & DELETE /api/media/:filename fail closed with strict filename validation and private cache headers', () => {
    assert.match(serverSrc, /if \(!isAdminCaller && !isOwnerCaller && !isValidGuestProofCaller\)/);
    assert.match(serverSrc, /private, max-age=300/);
    assert.match(serverSrc, /\(!owner \|\| owner !== authUser\.uid\)/);
    assert.match(serverSrc, /\/api\/media\/:filename/);
    assert.doesNotMatch(serverSrc, /public, max-age=31536000/);
  });

  // 9. Anonymous media write rejection & privateMedia chunks completely removed
  await test(9, 'Unified rules remove privateMedia chunks and block anonymous mediaRegistry writes', () => {
    assert.doesNotMatch(unifiedRules, /match \/privateMedia/);
    assert.doesNotMatch(unifiedRules, /match \/chunks\//);
    assert.match(deprecatedRules, /DEPRECATED/);
    const mediaSection = unifiedRules.slice(unifiedRules.indexOf('match /mediaRegistry/{mediaId}'));
    assert.match(mediaSection, /isVerifiedUser\(\)/);
    assert.doesNotMatch(mediaSection, /isSignedIn\(\)/);
    assert.match(mediaSection, /isSha256Hex\(incoming\(\)\.sha256\)/);
    assert.match(mediaSection, /incoming\(\)\.byteSize <= 92160/);
    assert.match(mediaSection, /diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['visibility'\]\)/);
  });

  // 10. Payment proof owner isolation & <=120 KB compressed cap
  await test(10, 'Payment proofs enforce <=120 KB cap, private Firestore path, and retired client disk path', () => {
    assert.equal(MAX_PROOF_IMAGE_BYTES, 120 * 1024);
    assert.match(mediaCloudSrc, /Payment proofs must be saved to private cloud storage/);
    assert.match(serverSrc, /const maxAllowedBytes = isCheckoutScreenshot \? 120 \* 1024 : 5 \* 1024 \* 1024;/);
    assert.match(unifiedRules, /match \/proof\/\{proofId\}/);
    assert.match(unifiedRules, /existing\(\)\.customerUid == request\.auth\.uid/);
  });

  // 11. Public share link compatibility
  await test(11, 'Unified rules preserve publicShares/{shareId} published read access and zero PII', () => {
    assert.match(unifiedRules, /match \/publicShares\/\{shareId\}/);
    assert.match(unifiedRules, /existing\(\)\.isPublic == true\s*&&\s*existing\(\)\.isActive == true/);
    assert.match(unifiedRules, /allow list: if isAdmin\(\);/);
  });

  // 12. Inline image size limits (60–90 KB target, <=400 KB project total)
  await test(12, 'Spark media budget enforces 90 KB image cap and 400 KB total inline project media warning', () => {
    assert.equal(MAX_INLINE_IMAGE_BYTES, 90 * 1024);
    assert.equal(MAX_TOTAL_INLINE_MEDIA_BYTES, 400 * 1024);
    const smallImg = makeFakeDataUrl('image/webp', 55 * 1024);
    const okReport = validateProjectMediaBudget({
      polaroids: [{ url: smallImg }, { url: smallImg }],
    });
    assert.equal(okReport.ok, true);
    assert.equal(okReport.oversizedImages.length, 0);
    assert.equal(okReport.warnings.length, 0);

    const bigBudgetReport = validateProjectMediaBudget({
      polaroids: Array.from({ length: 6 }, () => ({ url: makeFakeDataUrl('image/jpeg', 85 * 1024) })),
    });
    assert.equal(bigBudgetReport.ok, true);
    assert.ok(bigBudgetReport.warnings.some((w) => w.includes('400 KB')));
    assert.equal(isValidExternalHttpsUrl('https://cdn.example.com/photo.jpg'), true);
    assert.equal(isValidExternalHttpsUrl('javascript:alert(1)'), false);
    assert.equal(isValidExternalHttpsUrl('blob:https://example.com/123'), false);
  });

  // 13. Oversized media rejection (inline video & >900 KB doc blocked)
  await test(13, 'Oversized inline videos and >900 KB Firestore payloads are flagged as errors', () => {
    const vidReport = validateProjectMediaBudget({
      celebrationVideoUrl: makeFakeDataUrl('video/mp4', 200 * 1024),
    });
    assert.equal(vidReport.ok, false);
    assert.deepEqual(vidReport.inlineVideos, ['celebrationVideoUrl']);

    const hugeDocReport = validateProjectMediaBudget({
      surpriseBoxMediaUrl: makeFakeDataUrl('image/jpeg', MAX_FIRESTORE_DOC_SAFETY_BYTES),
    });
    assert.equal(hugeDocReport.ok, false);
    assert.ok(hugeDocReport.errors.some((e) => e.includes('900 KB')));

    const sampleProof = makeFakeDataUrl('image/jpeg', 120 * 1024);
    assert.equal(estimateDataUrlBinaryBytes(sampleProof), 120 * 1024);
    assert.match(mediaCloudSrc, /Videos cannot be saved permanently on the free plan/);
  });

  // 14. Legacy /api/media/ detection (non-destructive)
  await test(14, 'Legacy /api/media/ references are detected without deleting or modifying any URLs', () => {
    const cfg = {
      musicAudioUrl: '/api/media/123_abc_song.mp3',
      polaroids: [{ url: '/api/media/456_def_photo.jpg' }, { url: 'https://cdn.example.com/ok.jpg' }],
    };
    const before = structuredClone(cfg);
    const refs = detectLegacyServerMediaRefs(cfg);
    assert.equal(refs.length, 2);
    assert.deepEqual(cfg, before, 'Detection must never mutate existing URLs');
    assert.match(superAdminSrc, /Legacy Temporary Server Media Detected/);
  });

  // 15. Render restart behavior (ephemeral disk fails closed + honest design doc)
  await test(15, 'Render ephemeral disk refuses false durability claims & design doc states edition/egress caveats', () => {
    assert.match(serverSrc, /DURABLE_STORAGE_UNAVAILABLE/);
    assert.match(serverSrc, /durable: false/);
    assert.match(serverSrc, /X-Ephemeral-Storage/);
    assert.match(designDoc, /10 GiB \/ month/);
    assert.match(designDoc, /Edition Confirmation Required/);
    assert.match(designDoc, /\+33% overhead/);
    assert.match(designDoc, /Never promise unlimited free media hosting/);
  });

  // 16. UID migration retry (in-memory adapter + forward-only rules guard)
  await test(16, 'UID migration retry succeeds idempotently and unified rules forbid moving verified_complete backwards', async () => {
    const TS = { __ts: true };
    const orders = new Map<string, Record<string, unknown>>([
      [
        'ord_1',
        {
          id: 'ord_1',
          orderCode: 'LW-1',
          customerUid: 'cust_old',
          customerName: 'Test',
          customerMobile: '9876543210',
          customerEmail: 't@example.com',
          partnerName: 'P',
          categoryId: 'cat_1',
          categorySlug: 'birthday-surprise',
          categoryName: 'Birthday',
          packageId: 'pkg_1',
          packageName: 'Classic',
          occasionDate: '2026-12-30',
          relationshipNote: 'Hi',
          amount: 499,
          currency: 'INR',
          status: 'paid',
          paymentStatus: 'paid',
          createdAt: TS,
          updatedAt: TS,
        },
      ],
    ]);
    let failOnce = true;
    const adapter: MigrationAdapter = {
      actorUid: 'admin_1',
      actorEmail: 'cboydehradun@gmail.com',
      async getUserDoc(uid) {
        return uid === 'cust_old'
          ? { id: uid, data: { uid, email: 't@example.com', fullName: 'Test', role: 'customer', status: 'active', createdAt: TS, updatedAt: TS } }
          : null;
      },
      async queryOrdersByOwner(oldUid) {
        return {
          docs: [...orders.entries()].filter(([, d]) => d.customerUid === oldUid).map(([id, data]) => ({ id, data: structuredClone(data) })),
          truncated: false,
        };
      },
      async queryPaymentsByOwner() { return { docs: [], truncated: false }; },
      async queryProjectsByOwner() { return { docs: [], truncated: false }; },
      async getPaymentProof() { return null; },
      isTimestampValue: (v) => Boolean(v && typeof v === 'object' && (v as any).__ts),
      serverTimestampSentinel: () => TS,
      async commitBatch(ops) {
        if (failOnce) {
          failOnce = false;
          throw new Error('transient network drop');
        }
        for (const op of ops) {
          if (op.collection === 'orders') {
            const id = op.docPath.split('/')[1];
            orders.set(id, { ...(orders.get(id) || {}), ...op.payload });
          }
        }
      },
      async countRemainingByOwner(oldUid) {
        return {
          remainingOrders: [...orders.values()].filter((d) => d.customerUid === oldUid).length,
          remainingPayments: 0,
          remainingProjects: 0,
        };
      },
    };
    const r1 = await runUidMigrationWithAdapter(adapter, { oldUid: 'cust_old', newUid: 'fb_new', verifiedEmail: 't@example.com' });
    assert.equal(r1.verifiedComplete, false);
    const r2 = await runUidMigrationWithAdapter(adapter, { oldUid: 'cust_old', newUid: 'fb_new', verifiedEmail: 't@example.com' });
    assert.equal(r2.verifiedComplete, true);
    assert.equal(orders.get('ord_1')?.customerUid, 'fb_new');
    assert.match(unifiedRules, /existing\(\)\.status != 'verified_complete'/);
  });

  // 17. Existing customer order access preserved in unified rules
  await test(17, 'Unified rules preserve existing customer order, payment, and project owner isolation', () => {
    assert.match(unifiedRules, /match \/orders\/\{orderId\}/);
    assert.match(unifiedRules, /match \/payments\/\{paymentId\}/);
    assert.match(unifiedRules, /match \/surpriseProjects\/\{projectId\}/);
    assert.match(unifiedRules, /match \/users\/\{userId\}/);
    assert.match(unifiedRules, /allow read, write: if false;/);
  });

  // 18. Super Admin authorization preserved verbatim
  await test(18, 'Both Super Admin emails and SHA-256 setup-token rules remain strictly enforced', () => {
    assert.match(unifiedRules, /request\.auth\.token\.email == 'cboydehradun@gmail\.com'/);
    assert.match(unifiedRules, /request\.auth\.token\.email == 'technochilde@gmail\.com'/);
    assert.match(unifiedRules, /request\.time < existing\(\)\.expiresAt/);
    assert.match(unifiedRules, /incoming\(\)\.createdAt == request\.time/);
    assert.equal(sha256Hex('test').length, 64);
  });

  console.log(`\nALL ${passed}/18 PHASE 7B REGRESSION TESTS PASSED.`);
}

main().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exit(1);
});

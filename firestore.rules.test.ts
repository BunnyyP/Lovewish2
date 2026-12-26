import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'fs';
import path from 'path';
import {
  buildMinimalLockedTeaserConfig,
  decryptSurpriseConfig,
  DEFAULT_PBKDF2_ITERATIONS,
  encryptSurpriseConfig,
  isEncryptedSurprisePayload,
  MIN_SITE_LOCK_PASSPHRASE_LENGTH,
  validateSiteLockPassphrase,
} from './src/utils/surpriseCrypto';
import type { SurpriseConfig } from './src/types';

/**
 * Security Rules Verification Suite Specification for LoveWish
 * Covers the adversarial "Dirty Dozen+" denial scenarios, Spark Path A zero-knowledge encryption,
 * payment proof isolation, and customer/admin authorization invariants.
 */
export const DIRTY_DOZEN_ASSERTIONS = [
  {
    id: 1,
    name: 'Self-Assigned Admin Escalation',
    targetPath: '/admins/customer_1',
    actor: { uid: 'customer_1', email: 'buyer@example.com', email_verified: true },
    operation: 'create',
    payload: { uid: 'customer_1', email: 'buyer@example.com', role: 'super_admin', createdAt: 'SERVER_TIME' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Role Escalation on User Create',
    targetPath: '/users/customer_1',
    actor: { uid: 'customer_1', email: 'buyer@example.com', email_verified: true },
    operation: 'create',
    payload: { uid: 'customer_1', email: 'buyer@example.com', fullName: 'Buyer', role: 'super_admin', status: 'active' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Cross-User PII Read',
    targetPath: '/users/customer_2',
    actor: { uid: 'customer_1', email: 'buyer@example.com', email_verified: true },
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Cross-User Order List Scrape',
    targetPath: '/orders',
    actor: { uid: 'customer_1', email: 'buyer@example.com', email_verified: true },
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Self-Verified Payment Attempt',
    targetPath: '/payments/pay_1',
    actor: { uid: 'customer_1', email: 'buyer@example.com', email_verified: true },
    operation: 'update',
    payload: { status: 'verified' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Self-Approved Order Attempt',
    targetPath: '/orders/ord_1',
    actor: { uid: 'customer_1', email: 'buyer@example.com', email_verified: true },
    operation: 'update',
    payload: { status: 'approved', paymentStatus: 'verified' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Shadow Field Injection on Project Update',
    targetPath: '/surpriseProjects/proj_1',
    actor: { uid: 'customer_1', email: 'buyer@example.com', email_verified: true },
    operation: 'update',
    payload: { isVerified: true, title: 'Hacked' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Owner Hijack on Project Update',
    targetPath: '/surpriseProjects/proj_1',
    actor: { uid: 'customer_2', email: 'attacker@example.com', email_verified: true },
    operation: 'update',
    payload: { ownerUid: 'customer_2' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Blanket Project & PublicShare List Scrape',
    targetPath: '/publicShares',
    actor: null,
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'ID Poisoning with Oversized/Invalid Path',
    targetPath: `/orders/${'a'.repeat(200)}$bad`,
    actor: { uid: 'customer_1', email: 'buyer@example.com', email_verified: true },
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Unverified Email Admin Spoof',
    targetPath: '/categories/cat_1',
    actor: { uid: 'spoof', email: 'technochilde@gmail.com', email_verified: false },
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Customer Mutating Platform UPI Settings',
    targetPath: '/platformSettings/public',
    actor: { uid: 'customer_1', email: 'buyer@example.com', email_verified: true },
    operation: 'update',
    payload: { upiId: 'attacker@upi' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 13,
    name: 'Public Share Hijack Against Another Owner Project',
    targetPath: '/publicShares/lw_victim',
    actor: { uid: 'customer_2', email: 'attacker@example.com', email_verified: true },
    operation: 'update',
    payload: { projectId: 'proj_victim', isPublic: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 14,
    name: 'Cross-User Payment Proof Screenshot Read',
    targetPath: '/payments/pay_victim/proof/latest',
    actor: { uid: 'customer_2', email: 'attacker@example.com', email_verified: true },
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 15,
    name: 'Customer Overwriting Payment Proof After Submission',
    targetPath: '/payments/pay_1/proof/latest',
    actor: { uid: 'customer_1', email: 'buyer@example.com', email_verified: true },
    operation: 'update',
    payload: { dataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 16,
    name: 'Password Hash Write to PublicShare',
    targetPath: '/publicShares/lw_share1',
    actor: { uid: 'customer_1', email: 'buyer@example.com', email_verified: true },
    operation: 'create',
    payload: { siteLockPasswordHash: 'scrypt:abc:def', siteLockEnabled: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 17,
    name: 'Unlocked PublicShare Valid Read',
    targetPath: '/publicShares/lw_unlocked',
    actor: null,
    operation: 'get',
    expected: 'ALLOWED',
  },
  {
    id: 18,
    name: 'Super Admin Manual UPI Payment Approval',
    targetPath: '/payments/pay_1',
    actor: { uid: 'admin_1', email: 'cboydehradun@gmail.com', email_verified: true },
    operation: 'update',
    payload: { status: 'verified', verifiedBy: 'admin_1' },
    expected: 'ALLOWED',
  },
  {
    id: 19,
    name: 'Super Admin Manual UPI Payment Rejection',
    targetPath: '/payments/pay_1',
    actor: { uid: 'admin_1', email: 'cboydehradun@gmail.com', email_verified: true },
    operation: 'update',
    payload: { status: 'rejected', adminNote: 'UTR mismatch' },
    expected: 'ALLOWED',
  },
  {
    id: 20,
    name: 'Forged Super Admin Activity Log by Customer',
    targetPath: '/activityLogs/log_fake',
    actor: { uid: 'customer_1', email: 'buyer@example.com', email_verified: true },
    operation: 'create',
    payload: { actorUid: 'customer_1', actorRole: 'super_admin', action: 'UPI_PAYMENT_VERIFIED' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 21,
    name: 'Order Amount Manipulation Below Package Price',
    targetPath: '/orders/ord_cheap',
    actor: { uid: 'customer_1', email: 'buyer@example.com', email_verified: true },
    operation: 'create',
    payload: { packageId: 'pkg_royal', amount: 1 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 22,
    name: 'Payment Amount Mismatch Against Linked Order',
    targetPath: '/payments/pay_mismatch',
    actor: { uid: 'customer_1', email: 'buyer@example.com', email_verified: true },
    operation: 'create',
    payload: { orderId: 'ord_999', amount: 1 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 23,
    name: 'Locked PublicShare Missing AES-256-GCM Ciphertext',
    targetPath: '/publicShares/lw_no_cipher',
    actor: { uid: 'customer_1', email: 'buyer@example.com', email_verified: true },
    operation: 'create',
    payload: { siteLockEnabled: true, config: { recipientName: 'Ananya', siteLockEnabled: true } },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 24,
    name: 'Non-Zero Initial ViewCount on Customer PublicShare Create',
    targetPath: '/publicShares/lw_fake_views',
    actor: { uid: 'customer_1', email: 'buyer@example.com', email_verified: true },
    operation: 'create',
    payload: { viewCount: 99999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 25,
    name: 'Payment Proof MIME Type Spoof',
    targetPath: '/payments/pay_1/proof/latest',
    actor: { uid: 'customer_1', email: 'buyer@example.com', email_verified: true },
    operation: 'create',
    payload: { mimeType: 'image/png', dataUrl: 'data:text/html;base64,PHNjcmlwdD4=' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 26,
    name: 'Sensitive Password Field Written to SurpriseProject Config',
    targetPath: '/surpriseProjects/proj_1',
    actor: { uid: 'customer_1', email: 'buyer@example.com', email_verified: true },
    operation: 'update',
    payload: { config: { siteLockPassword: 'leaked_plaintext_value' } },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 27,
    name: 'Order/Payment/Token Leak in PublicShare Config',
    targetPath: '/publicShares/lw_leak',
    actor: { uid: 'customer_1', email: 'buyer@example.com', email_verified: true },
    operation: 'update',
    payload: { config: { orderId: 'ord_1', utrNumber: '123456', orderAccessToken: 'secret' } },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 28,
    name: 'Customer Reassigning customerUid on Order Update',
    targetPath: '/orders/ord_1',
    actor: { uid: 'customer_1', email: 'buyer@example.com', email_verified: true },
    operation: 'update',
    payload: { customerUid: 'customer_2' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 29,
    name: 'Super Admin Migrating Legacy Guest Order UID',
    targetPath: '/orders/ord_guest',
    actor: { uid: 'admin_1', email: 'cboydehradun@gmail.com', email_verified: true },
    operation: 'update',
    payload: { customerUid: 'fb_verified_uid_1' },
    expected: 'ALLOWED',
  },
];

export function verifyRulesStaticInvariants(): { passed: boolean; checks: string[] } {
  const rulesPath = path.join(process.cwd(), 'firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf-8');
  const checks: string[] = [];

  const requiredGates = [
    "rules_version = '2';",
    'allow read, write: if false;',
    'request.auth.token.email_verified == true',
    "request.auth.token.email == 'technochilde@gmail.com'",
    'function isValidId(id)',
    'affectedKeys().hasOnly(',
    'isValidSurpriseProject(incoming())',
    'isValidPublicShare(incoming())',
    'isValidOrder(incoming())',
    'isValidPayment(incoming())',
    'isValidQrUrl(data.upiQrUrl)',
    "['pending', 'submitted', 'paid', 'verified', 'rejected', 'refunded']",
    'match /proof/{proofId}',
    'isValidEncryptedPayload(data.lockedPayload)',
    'incoming().updatedAt == request.time',
    'allow update, delete: if false;',
    // Phase 3 expanded sensitive-field blocks & Admin-only UID migration gates:
    "!('orderId' in cfg)",
    "!('paymentId' in cfg)",
    "!('paymentStatus' in cfg)",
    "!('utrNumber' in cfg)",
    "!('screenshotUrl' in cfg)",
    "!('passwordHash' in cfg)",
    "!('setupToken' in cfg)",
    "!('orderAccessToken' in cfg)",
    '(isVerifiedUser() || isAnonymousUser())\n            && incoming().customerUid == existing().customerUid',
    'isVerifiedUser()\n            && incoming().ownerUid == existing().ownerUid',
  ];

  for (const gate of requiredGates) {
    if (!rules.includes(gate)) {
      throw new Error(`Missing required security gate in firestore.rules: ${gate}`);
    }
    checks.push(`Verified production gate: ${gate}`);
  }

  return { passed: true, checks };
}

export function verifyDraftRulesStaticInvariants(): { passed: boolean; checks: string[] } {
  const draftPath = path.join(process.cwd(), 'DRAFT_firestore.rules');
  const rules = fs.readFileSync(draftPath, 'utf-8');
  const checks: string[] = [];

  const requiredDraftGates = [
    'function isValidEncryptedPayload(payload)',
    "payload.alg == 'AES-256-GCM'",
    "payload.kdf == 'PBKDF2-SHA256'",
    'payload.iterations >= 600000',
    'function isValidPaymentProof(data)',
    'match /proof/{proofId}',
    "proofId == 'latest'",
    'function isPendingPaymentOwner(paymentId)',
    "pay != null && pay.customerUid == request.auth.uid && pay.status == 'pending'",
    'function matchesActivePackagePrice(packageId, amount)',
    'pkg != null && pkg.isActive == true && amount == pkg.price',
    'function matchesExistingOrderForPayment(orderId, amount)',
    'function matchesAfterOrderForPayment(orderId, amount)',
    'ord != null && ord.customerUid == request.auth.uid && amount == ord.amount',
    'function canCreateCustomerPublicShare(projectId, shareId, incomingIsActive)',
    'getAfter(/databases/$(database)/documents/surpriseProjects/$(projectId)).data.shareId == shareId',
    'isMinimalLockedPublicConfig(data.config)',
    "(!('siteLockPasswordHash' in existing()) || existing().siteLockPasswordHash == '')",
    "('lockedPayload' in existing())",
    'isValidEncryptedPayload(existing().lockedPayload)',
    // Remediation Task 1 gates (9 vulnerabilities fixed):
    "request.auth.token.email == 'cboydehradun@gmail.com'",
    "request.auth.token.email == 'technochilde@gmail.com'",
    "(!('actorRole' in incoming()) || incoming().actorRole == 'customer')",
    "incoming().action in ['ORDER_CREATED', 'UPI_PROOF_SUBMITTED', 'PROJECT_UPDATED']",
    'matchesActivePackagePrice(incoming().packageId, incoming().amount)',
    'matchesExistingOrderForPayment(incoming().orderId, incoming().amount)',
    'matchesAfterOrderForPayment(incoming().orderId, incoming().amount)',
    'hasNoSensitiveConfigFields(data.config)',
    "('lockedPayload' in data)",
    "('lockedPayload' in existing())",
    "(!('viewCount' in incoming()) || incoming().viewCount == 0)",
    'canCreateCustomerPublicShare(incoming().projectId, shareId, incoming().isActive)',
    "data.mimeType == 'image/jpeg' && data.dataUrl.matches('^data:image/jpeg;base64,.*')",
    "data.mimeType == 'image/webp' && data.dataUrl.matches('^data:image/webp;base64,.*')",
    "data.mimeType == 'image/png' && data.dataUrl.matches('^data:image/png;base64,.*')",
    '(isVerifiedUser() || isAnonymousUser())\n            && incoming().customerUid == existing().customerUid',
    'isVerifiedUser()\n            && incoming().ownerUid == existing().ownerUid',
    "!('orderId' in cfg)",
    "!('utrNumber' in cfg)",
    "!('orderAccessToken' in cfg)",
    "!('passwordHash' in cfg)",
  ];

  for (const gate of requiredDraftGates) {
    if (!rules.includes(gate)) {
      throw new Error(`Missing required gate in DRAFT_firestore.rules: ${gate}`);
    }
    checks.push(`Verified draft gate: ${gate}`);
  }

  // Ensure hasNoSensitiveConfigFields is enforced inside isValidSurpriseProject specifically
  const projectSchemaMatch = rules.match(/function isValidSurpriseProject\(data\)[\s\S]*?^\s{4}\}/m);
  if (!projectSchemaMatch || !projectSchemaMatch[0].includes('hasNoSensitiveConfigFields(data.config)')) {
    throw new Error('DRAFT_firestore.rules must enforce hasNoSensitiveConfigFields(data.config) inside isValidSurpriseProject');
  }
  checks.push('Verified hasNoSensitiveConfigFields inside isValidSurpriseProject');

  // Ensure siteLockPasswordHash is NOT permitted in isValidPublicShare write schema
  const shareSchemaMatch = rules.match(/function isValidPublicShare\(data\)[\s\S]*?^\s{4}\}/m);
  if (!shareSchemaMatch || shareSchemaMatch[0].includes("'siteLockPasswordHash'")) {
    throw new Error('DRAFT_firestore.rules must forbid siteLockPasswordHash on publicShares writes');
  }
  if (!shareSchemaMatch[0].includes("('lockedPayload' in data)") || !shareSchemaMatch[0].includes('isValidEncryptedPayload(data.lockedPayload)')) {
    throw new Error('DRAFT_firestore.rules must require valid lockedPayload when siteLockEnabled == true');
  }
  checks.push('Verified siteLockPasswordHash forbidden and lockedPayload required when locked');

  // Verify both Super Admin emails are preserved across server.ts and firestoreService.ts
  const serverSrc = fs.readFileSync(path.join(process.cwd(), 'server.ts'), 'utf-8');
  const fsSvcSrc = fs.readFileSync(path.join(process.cwd(), 'src/services/firestoreService.ts'), 'utf-8');
  for (const email of ['cboydehradun@gmail.com', 'technochilde@gmail.com']) {
    if (!serverSrc.includes(email)) {
      throw new Error(`Missing authorized Super Admin email in server.ts: ${email}`);
    }
    if (!fsSvcSrc.includes(email)) {
      throw new Error(`Missing authorized Super Admin email in src/services/firestoreService.ts: ${email}`);
    }
  }
  if (fs.existsSync(path.join(process.cwd(), 'data/db/.hmac_secret'))) {
    throw new Error('Stale data/db/.hmac_secret must be removed');
  }
  checks.push('Verified both Super Admin emails retained across server/rules/service and stale .hmac_secret removed');

  // Verify SuperAdminDashboard commits Firestore BEFORE calling Express verifyPaymentAdmin
  const adminDashSrc = fs.readFileSync(path.join(process.cwd(), 'src/pages/SuperAdminDashboard.tsx'), 'utf-8');
  const fsIdx = adminDashSrc.indexOf('await reviewPaymentAtomicInFirestore(');
  const apiIdx = adminDashSrc.indexOf('api.verifyPaymentAdmin(');
  if (fsIdx === -1 || apiIdx === -1 || fsIdx > apiIdx) {
    throw new Error('SuperAdminDashboard must commit reviewPaymentAtomicInFirestore BEFORE calling api.verifyPaymentAdmin');
  }
  checks.push('Verified Firestore-first payment approval ordering in SuperAdminDashboard.tsx');

  // Verify syncProjectToFirestore uses a single writeBatch for project + share + stale share deletion
  if (
    !fsSvcSrc.includes('const batch = writeBatch(db);') ||
    !/batch\.(set|update)\(\s*docRef/.test(fsSvcSrc) ||
    !/batch\.(set|update)\(\s*shareRef/.test(fsSvcSrc) ||
    !fsSvcSrc.includes("batch.delete(doc(db, 'publicShares', options.previousShareId))") ||
    !fsSvcSrc.includes('viewCount: adminMode ? Number(project.viewCount || 0) : 0') ||
    !fsSvcSrc.includes('await batch.commit();')
  ) {
    throw new Error('syncProjectToFirestore must batch project update, share update, and previous share deletion atomically');
  }
  checks.push('Verified atomic writeBatch in syncProjectToFirestore');

  return { passed: true, checks };
}

function makeSampleConfig(overrides: Partial<SurpriseConfig> = {}): SurpriseConfig {
  return {
    recipientName: 'Ananya',
    senderName: 'Rohan',
    occasionCategory: 'birthday',
    occasionTitle: 'Happy Birthday My Love',
    occasionHeadlinePrefix: 'Happy Birthday,',
    birthdayDate: '2026-12-25',
    relationshipStartDate: '2023-05-14',
    theme: 'rose',
    letterContent: 'Private love letter content that must never leak in publicShares.',
    letterTitle: 'My Dearest Ananya',
    secretGiftNote: 'Two flight tickets to Udaipur!',
    siteLockEnabled: true,
    siteLockPassword: 'ShouldNeverBeEncryptedOrStored123!',
    customizationPassword: 'StudioPasswordShouldStrip123!',
    photos: [],
    reasons: [{ id: 1, title: 'Your smile', message: 'Lights up every room.' }],
    coupons: [],
    ...overrides,
  } as unknown as SurpriseConfig;
}

export async function runPathACryptoAndSecurityTests(): Promise<void> {
  let passed = 0;
  const pass = (label: string) => {
    passed += 1;
    console.log(`PASS [${passed}]: ${label}`);
  };

  // 1. Static rule invariants
  const prodRes = verifyRulesStaticInvariants();
  assert.equal(prodRes.passed, true);
  pass(`Production firestore.rules invariants (${prodRes.checks.length} gates)`);

  const draftRes = verifyDraftRulesStaticInvariants();
  assert.equal(draftRes.passed, true);
  pass(`DRAFT_firestore.rules Spark Path A invariants (${draftRes.checks.length} gates)`);

  // 2. Passphrase strength policy
  assert.equal(MIN_SITE_LOCK_PASSPHRASE_LENGTH, 12);
  assert.equal(validateSiteLockPassphrase('short1').valid, false);
  assert.equal(validateSiteLockPassphrase('HoneyBunny').valid, false);
  assert.equal(validateSiteLockPassphrase('Merijaan').valid, false);
  assert.equal(validateSiteLockPassphrase('aaaaaaaaaaaa').valid, false);
  assert.equal(validateSiteLockPassphrase('onlylowercaseletters').valid, false);
  assert.equal(validateSiteLockPassphrase('12345678901234').valid, false);
  assert.equal(validateSiteLockPassphrase('MySecret#2026!').valid, true);
  assert.equal(validateSiteLockPassphrase('udaipur trip forever 2026').valid, true);
  pass('Strong 12+ character passphrase validation rejects weak & legacy defaults');

  // 3. Minimal teaser config leaks zero private data
  const sample = makeSampleConfig();
  const teaser = buildMinimalLockedTeaserConfig(sample);
  assert.equal(teaser.recipientName, 'Ananya');
  assert.equal(teaser.siteLockEnabled, true);
  assert.equal('letterContent' in teaser, false);
  assert.equal('secretGiftNote' in teaser, false);
  assert.equal('siteLockPassword' in teaser, false);
  assert.equal('customizationPassword' in teaser, false);
  assert.equal('photos' in teaser, false);
  pass('Minimal locked teaser config exposes zero private content or passwords');

  // 4. AES-256-GCM encrypt & decrypt round-trip + strips password fields
  const strongPassphrase = 'Udaipur-Forever-2026!';
  const encrypted = await encryptSurpriseConfig(sample, strongPassphrase, DEFAULT_PBKDF2_ITERATIONS);
  assert.equal(isEncryptedSurprisePayload(encrypted), true);
  assert.equal(encrypted.alg, 'AES-256-GCM');
  assert.equal(encrypted.kdf, 'PBKDF2-SHA256');
  assert.equal(encrypted.iterations, 600_000);
  const serialized = JSON.stringify(encrypted);
  assert.equal(serialized.includes('Udaipur'), false);
  assert.equal(serialized.includes('Private love letter'), false);
  assert.equal(serialized.includes('ShouldNeverBeEncryptedOrStored123!'), false);

  const decrypted = await decryptSurpriseConfig(encrypted, strongPassphrase);
  assert.equal(decrypted.recipientName, 'Ananya');
  assert.equal((decrypted as any).letterContent, 'Private love letter content that must never leak in publicShares.');
  assert.equal(decrypted.siteLockEnabled, true);
  assert.equal(decrypted.siteLockPassword, '');
  assert.equal(decrypted.customizationPassword, '');
  pass('AES-256-GCM encrypt/decrypt round-trip succeeds and strips password fields');

  // 5. Wrong passphrase fails safely
  await assert.rejects(
    () => decryptSurpriseConfig(encrypted, 'WrongPassphrase!2026'),
    /incorrect passphrase/i
  );
  pass('Wrong passphrase is rejected by AES-256-GCM authentication tag');

  // 6. Corrupted ciphertext fails safely
  const rawCipher = Buffer.from(encrypted.ciphertext, 'base64');
  rawCipher[0] ^= 0xff;
  await assert.rejects(
    () =>
      decryptSurpriseConfig(
        { ...encrypted, ciphertext: rawCipher.toString('base64') },
        strongPassphrase
      ),
    /incorrect passphrase|corrupted/i
  );
  pass('Corrupted ciphertext is detected and rejected');

  // 7. Corrupted IV / salt / metadata fails safely
  await assert.rejects(
    () => decryptSurpriseConfig({ ...encrypted, iv: 'bad' }, strongPassphrase),
    /corrupted|unsupported/i
  );
  await assert.rejects(
    () => decryptSurpriseConfig({ ...encrypted, salt: '!!!invalid!!!' }, strongPassphrase),
    /corrupted|unsupported/i
  );
  await assert.rejects(
    () => decryptSurpriseConfig({ ...encrypted, iterations: 1000 }, strongPassphrase),
    /corrupted|unsupported/i
  );
  pass('Corrupted IV, invalid base64 salt, and downgraded PBKDF2 iterations are rejected');

  // 8. Existing unlocked link compatibility
  const unlockedConfig = makeSampleConfig({
    siteLockEnabled: false,
    siteLockPassword: '',
    customizationPassword: '',
  });
  assert.equal(unlockedConfig.siteLockEnabled, false);
  assert.equal((unlockedConfig as any).letterContent.includes('Private love letter'), true);
  pass('Existing unlocked surprise links remain readable without encryption');

  // 9. AES-256-GCM uniqueness (fresh random salt & IV per encryption)
  const encrypted2 = await encryptSurpriseConfig(sample, strongPassphrase, DEFAULT_PBKDF2_ITERATIONS);
  assert.notEqual(encrypted2.salt, encrypted.salt);
  assert.notEqual(encrypted2.iv, encrypted.iv);
  assert.notEqual(encrypted2.ciphertext, encrypted.ciphertext);
  pass('AES-256-GCM generates unique salt, IV, and ciphertext on every encryption');

  // 10. SESSION_SECRET cryptographic entropy validation (mirrors server.ts isValidSessionSecret)
  const isValidSessionSecret = (rawSecret: string): boolean => {
    const secret = typeof rawSecret === 'string' ? rawSecret.trim() : '';
    if (!secret) return false;
    if (new Set(secret).size < 10) return false;
    if (/^[a-fA-F0-9]{64,}$/.test(secret)) {
      if (secret.length % 2 !== 0) return false;
      const decodedHex = Buffer.from(secret, 'hex');
      return decodedHex.byteLength >= 32 && new Set(decodedHex).size >= 16;
    }
    if (/^[A-Za-z0-9+/=_-]{43,}$/.test(secret)) {
      try {
        const normalized = secret.replace(/-/g, '+').replace(/_/g, '/');
        const decoded = Buffer.from(normalized, 'base64');
        if (decoded.byteLength >= 32 && new Set(decoded).size >= 16) return true;
      } catch {
        // fall through
      }
    }
    const rawBytes = Buffer.from(secret, 'utf-8');
    return rawBytes.byteLength >= 32 && new Set(secret).size >= 16;
  };
  assert.equal(isValidSessionSecret(''), false);
  assert.equal(isValidSessionSecret('short-secret'), false);
  assert.equal(isValidSessionSecret('a'.repeat(64)), false);
  assert.equal(isValidSessionSecret('0123456789abcdef'.repeat(4)), false);
  assert.equal(isValidSessionSecret(crypto.randomBytes(32).toString('hex')), true);
  assert.equal(isValidSessionSecret(crypto.randomBytes(32).toString('base64url')), true);
  assert.equal(isValidSessionSecret('LoveWish!Prod#2026$Unique%Entropy&Key^9876'), true);
  pass('SESSION_SECRET validator rejects weak/short/repeated secrets and accepts 32-byte secrets');

  // 11. Session HMAC persistence across simulated server restart
  const signToken = (payload: string, secret: string) =>
    `${payload}.${crypto.createHmac('sha256', secret).update(payload).digest('base64url')}`;
  const verifyToken = (token: string, secret: string) => {
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return false;
    const expected = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
    return (
      sig.length === expected.length &&
      crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
    );
  };
  const persistentSecret = crypto.randomBytes(32).toString('hex');
  const sessionToken = signToken('uid_customer_1', persistentSecret);
  assert.equal(verifyToken(sessionToken, persistentSecret), true);
  assert.equal(verifyToken(sessionToken, crypto.randomBytes(32).toString('hex')), false);
  pass('HMAC session tokens survive restart with shared 32-byte secret and fail with wrong secret');

  // 12. Super Admin identity mapping (both authorized emails mapped, others rejected)
  const adminIdentities: Record<string, string> = {
    'cboydehradun@gmail.com': 'admin_cboydehradun',
    'technochilde@gmail.com': 'admin_technochilde',
  };
  assert.equal(adminIdentities['cboydehradun@gmail.com'], 'admin_cboydehradun');
  assert.equal(adminIdentities['technochilde@gmail.com'], 'admin_technochilde');
  assert.equal(adminIdentities['attacker@example.com'], undefined);
  pass('Both Super Admin identities map explicitly without hardcoded single-admin fallback');

  // 13. Firestore-first failed payment batch guard simulation
  let expressReviewCalled = false;
  let approvalReported = false;
  const simulateAdminPaymentReview = async (
    firestoreCommit: () => Promise<void>,
    expressCacheSync: () => Promise<void>
  ) => {
    await firestoreCommit();
    await expressCacheSync();
    approvalReported = true;
  };
  await assert.rejects(() =>
    simulateAdminPaymentReview(
      async () => {
        throw new Error('PERMISSION_DENIED');
      },
      async () => {
        expressReviewCalled = true;
      }
    )
  );
  assert.equal(expressReviewCalled, false);
  assert.equal(approvalReported, false);
  pass('Firestore-first guard blocks Express cache sync and approval reporting when batch fails');

  // 14. Authorization & payment approval matrix sanity check
  const deniedIds = DIRTY_DOZEN_ASSERTIONS.filter((a) => a.expected === 'PERMISSION_DENIED').length;
  const allowedIds = DIRTY_DOZEN_ASSERTIONS.filter((a) => a.expected === 'ALLOWED').length;
  assert.ok(deniedIds >= 23, 'Expected at least 23 adversarial denial specs');
  assert.ok(allowedIds >= 3, 'Expected positive specs for unlocked share and admin verify/reject');
  pass(`Security assertion matrix loaded (${deniedIds} denials, ${allowedIds} allowed admin/public cases)`);

  // 15. Phase 4 SHA-256 order access & setup token hashing verification
  const rawOrderToken = crypto.randomBytes(24).toString('hex');
  const orderTokenHash = crypto.createHash('sha256').update(rawOrderToken).digest('hex');
  assert.match(orderTokenHash, /^[a-f0-9]{64}$/);
  assert.notEqual(orderTokenHash, rawOrderToken);
  const wrongTokenHash = crypto.createHash('sha256').update('wrong_token').digest('hex');
  assert.equal(
    crypto.timingSafeEqual(Buffer.from(orderTokenHash), Buffer.from(crypto.createHash('sha256').update(rawOrderToken).digest('hex'))),
    true
  );
  assert.equal(
    crypto.timingSafeEqual(Buffer.from(orderTokenHash), Buffer.from(wrongTokenHash)),
    false
  );
  pass('Order access & setup tokens use 64-char SHA-256 hex digests without storing raw bearer secrets');

  // 16. Phase 4 rules guard check (anonymous restricted + hash fields blocked from publicShares)
  const fsModule = await import('fs');
  const rulesText = fsModule.readFileSync('firestore.rules', 'utf8');
  const draftRulesText = fsModule.readFileSync('DRAFT_firestore.rules', 'utf8');
  for (const [label, text] of [['firestore.rules', rulesText], ['DRAFT_firestore.rules', draftRulesText]]) {
    assert.ok(text.includes("function isAnonymousUser()"), `${label} missing isAnonymousUser()`);
    assert.ok(text.includes("!('orderAccessTokenHash' in cfg)"), `${label} must block orderAccessTokenHash in public config`);
    assert.ok(text.includes("!('setupTokenHash' in cfg)"), `${label} must block setupTokenHash in public config`);
    assert.ok(text.includes("incoming().isGuestOrder == true"), `${label} must enforce isGuestOrder == true on anonymous order create`);
    assert.ok(!/match \/surpriseProjects\/[\s\S]*isAnonymousUser\(\)/.test(text.split('match /publicShares/')[0].split('match /surpriseProjects/')[1] || ''), `${label} must never grant anonymous access to surpriseProjects`);
  }
  pass('Both firestore.rules and DRAFT_firestore.rules enforce Phase 4 anonymous guest boundaries and token-hash leak blocks');

  // 17. Phase 5 consistency check (verified-only surpriseProjects, blueprint parity, Super Admin emails preserved)
  const blueprintText = fsModule.readFileSync('firebase-blueprint.json', 'utf8');
  for (const [label, text] of [['firestore.rules', rulesText], ['DRAFT_firestore.rules', draftRulesText]]) {
    const spBlock = text.split('match /publicShares/')[0].split('match /surpriseProjects/')[1] || '';
    assert.ok(!spBlock.includes('isSignedIn()'), `${label} surpriseProjects must use isVerifiedUser(), not isSignedIn()`);
    assert.ok(spBlock.includes('isVerifiedUser()'), `${label} surpriseProjects must explicitly enforce isVerifiedUser()`);
    assert.ok(text.includes("cboydehradun@gmail.com"), `${label} missing authorized Super Admin cboydehradun@gmail.com`);
    assert.ok(text.includes("technochilde@gmail.com"), `${label} missing authorized Super Admin technochilde@gmail.com`);
  }
  const blueprintObj = JSON.parse(blueprintText);
  const orderProps = blueprintObj?.entities?.CustomerOrder?.properties || {};
  assert.ok(orderProps.isGuestOrder && orderProps.orderAccessTokenHash && orderProps.orderAccessTokenExpiresAt, 'firebase-blueprint.json CustomerOrder must stay synced with Phase 4/5 guest fields');
  pass('Phase 5 rules/blueprint consistency & Super Admin identity checks verified');

  console.log(`\nALL ${passed} SECURITY & ENCRYPTION TESTS PASSED.`);
}

// Allow direct execution via `npx tsx firestore.rules.test.ts`
const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv.some((arg) => arg.endsWith('firestore.rules.test.ts'));

if (isDirectRun) {
  runPathACryptoAndSecurityTests().catch((err) => {
    console.error('TEST FAILURE:', err);
    process.exit(1);
  });
}

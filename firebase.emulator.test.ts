import fs from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  buildMinimalLockedTeaserConfig,
  DEFAULT_PBKDF2_ITERATIONS,
  encryptSurpriseConfig,
} from './src/utils/surpriseCrypto';
import type { SurpriseConfig } from './src/types';

type TestOutcome = {
  id: number;
  section: string;
  name: string;
  expected: 'ALLOW' | 'DENY';
  actual: 'ALLOW' | 'DENY';
  passed: boolean;
  rule: string;
  errorCode?: string;
};

const RESULTS: TestOutcome[] = [];
let nextId = 1;

async function runCase(
  section: string,
  name: string,
  expected: 'ALLOW' | 'DENY',
  rule: string,
  fn: () => Promise<unknown>
): Promise<void> {
  const id = nextId++;
  try {
    if (expected === 'ALLOW') {
      await assertSucceeds(fn());
      RESULTS.push({ id, section, name, expected, actual: 'ALLOW', passed: true, rule });
      console.log(`PASS [${id}] (${section}) ALLOW: ${name}`);
    } else {
      await assertFails(fn());
      RESULTS.push({ id, section, name, expected, actual: 'DENY', passed: true, rule });
      console.log(`PASS [${id}] (${section}) DENY:  ${name}`);
    }
  } catch (err: any) {
    const actual: 'ALLOW' | 'DENY' = expected === 'ALLOW' ? 'DENY' : 'ALLOW';
    const errorCode = err?.code || String(err?.message || err).slice(0, 120);
    RESULTS.push({ id, section, name, expected, actual, passed: false, rule, errorCode });
    console.error(`FAIL [${id}] (${section}) expected=${expected} actual=${actual}: ${name} -> ${errorCode}`);
  }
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
    letterContent: 'Private encrypted love letter content.',
    letterTitle: 'My Dearest Ananya',
    secretGiftNote: 'Private Udaipur tickets.',
    siteLockEnabled: false,
    photos: [],
    reasons: [],
    coupons: [],
    ...overrides,
  } as unknown as SurpriseConfig;
}

const VALID_JPEG_DATA_URL = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA==';
const VALID_PNG_DATA_URL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ';

async function main() {
  const rulesPath = path.join(process.cwd(), 'DRAFT_firestore.rules');
  const rulesContent = fs.readFileSync(rulesPath, 'utf-8');

  // Strict isolated demo project ID — NEVER connects to production Firebase!
  const testEnv: RulesTestEnvironment = await initializeTestEnvironment({
    projectId: 'demo-lovewish-security-test',
    firestore: {
      rules: rulesContent,
      host: '127.0.0.1',
      port: 8080,
    },
  });

  try {
    await testEnv.clearFirestore();

    const sampleSecret = makeSampleConfig({ siteLockEnabled: true });
    const validEncryptedPayload = await encryptSurpriseConfig(
      sampleSecret,
      'Udaipur-Forever-2026!',
      DEFAULT_PBKDF2_ITERATIONS
    );
    const minimalTeaser = buildMinimalLockedTeaserConfig(sampleSecret);
    const unlockedConfig = makeSampleConfig({ siteLockEnabled: false });

    // Seed baseline fixtures with security rules disabled (local emulator only)
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      const now = serverTimestamp();

      await setDoc(doc(db, 'categories', 'cat_bday'), {
        id: 'cat_bday',
        slug: 'birthday',
        name: 'Birthday Surprise',
        basePrice: 499,
        isActive: true,
        updatedAt: now,
      });

      await setDoc(doc(db, 'packages', 'pkg_active'), {
        id: 'pkg_active',
        categoryId: 'cat_bday',
        name: 'Royal Package',
        price: 999,
        isActive: true,
        updatedAt: now,
      });

      await setDoc(doc(db, 'packages', 'pkg_inactive'), {
        id: 'pkg_inactive',
        categoryId: 'cat_bday',
        name: 'Legacy Inactive',
        price: 499,
        isActive: false,
        updatedAt: now,
      });

      await setDoc(doc(db, 'users', 'cust_1'), {
        uid: 'cust_1',
        email: 'cust1@example.com',
        fullName: 'Customer One',
        mobile: '9876543210',
        role: 'customer',
        status: 'active',
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'users', 'cust_2'), {
        uid: 'cust_2',
        email: 'cust2@example.com',
        fullName: 'Customer Two',
        mobile: '9123456789',
        role: 'customer',
        status: 'active',
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'orders', 'ord_c1_pending'), {
        id: 'ord_c1_pending',
        orderCode: 'LW1001',
        customerUid: 'cust_1',
        customerName: 'Customer One',
        customerMobile: '9876543210',
        customerEmail: 'cust1@example.com',
        partnerName: 'Ananya',
        categoryId: 'cat_bday',
        categorySlug: 'birthday',
        categoryName: 'Birthday Surprise',
        packageId: 'pkg_active',
        packageName: 'Royal Package',
        amount: 999,
        currency: 'INR',
        status: 'pending_payment',
        paymentStatus: 'pending',
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'orders', 'ord_c1_submitted'), {
        id: 'ord_c1_submitted',
        orderCode: 'LW1002',
        customerUid: 'cust_1',
        customerName: 'Customer One',
        customerMobile: '9876543210',
        customerEmail: 'cust1@example.com',
        partnerName: 'Ananya',
        categoryId: 'cat_bday',
        categorySlug: 'birthday',
        categoryName: 'Birthday Surprise',
        packageId: 'pkg_active',
        packageName: 'Royal Package',
        amount: 999,
        currency: 'INR',
        status: 'payment_submitted',
        paymentStatus: 'submitted',
        projectId: 'proj_c1_locked',
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'orders', 'ord_c2_pending'), {
        id: 'ord_c2_pending',
        orderCode: 'LW2001',
        customerUid: 'cust_2',
        customerName: 'Customer Two',
        customerMobile: '9123456789',
        customerEmail: 'cust2@example.com',
        partnerName: 'Kabir',
        categoryId: 'cat_bday',
        categorySlug: 'birthday',
        categoryName: 'Birthday Surprise',
        packageId: 'pkg_active',
        packageName: 'Royal Package',
        amount: 999,
        currency: 'INR',
        status: 'pending_payment',
        paymentStatus: 'pending',
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'payments', 'pay_c1_pending'), {
        id: 'pay_c1_pending',
        orderId: 'ord_c1_pending',
        orderCode: 'LW1001',
        customerUid: 'cust_1',
        customerName: 'Customer One',
        customerMobile: '9876543210',
        amount: 999,
        method: 'upi',
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'payments', 'pay_c1_submitted'), {
        id: 'pay_c1_submitted',
        orderId: 'ord_c1_submitted',
        orderCode: 'LW1002',
        customerUid: 'cust_1',
        customerName: 'Customer One',
        customerMobile: '9876543210',
        amount: 999,
        method: 'upi',
        utrNumber: 'UTR1234567890',
        status: 'submitted',
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'payments', 'pay_c1_submitted', 'proof', 'latest'), {
        paymentId: 'pay_c1_submitted',
        customerUid: 'cust_1',
        fileName: 'receipt.jpg',
        mimeType: 'image/jpeg',
        dataUrl: VALID_JPEG_DATA_URL,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'payments', 'pay_c2_pending'), {
        id: 'pay_c2_pending',
        orderId: 'ord_c2_pending',
        orderCode: 'LW2001',
        customerUid: 'cust_2',
        customerName: 'Customer Two',
        customerMobile: '9123456789',
        amount: 999,
        method: 'upi',
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'surpriseProjects', 'proj_c1_unlocked'), {
        id: 'proj_c1_unlocked',
        shareId: 'lw_unlocked_1',
        ownerUid: 'cust_1',
        orderId: 'ord_c1_pending',
        categoryId: 'cat_bday',
        categorySlug: 'birthday',
        title: 'Ananya Unlocked Surprise',
        isPublic: true,
        isActive: true,
        config: unlockedConfig,
        viewCount: 12,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'surpriseProjects', 'proj_c1_locked'), {
        id: 'proj_c1_locked',
        shareId: 'lw_locked_1',
        ownerUid: 'cust_1',
        orderId: 'ord_c1_submitted',
        categoryId: 'cat_bday',
        categorySlug: 'birthday',
        title: 'Ananya Locked Surprise',
        isPublic: true,
        isActive: true,
        config: minimalTeaser,
        viewCount: 0,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'publicShares', 'lw_unlocked_1'), {
        id: 'lw_unlocked_1',
        shareId: 'lw_unlocked_1',
        projectId: 'proj_c1_unlocked',
        categoryId: 'cat_bday',
        categorySlug: 'birthday',
        title: 'Ananya Unlocked Surprise',
        isPublic: true,
        isActive: true,
        siteLockEnabled: false,
        config: unlockedConfig,
        viewCount: 12,
        updatedAt: now,
      });

      await setDoc(doc(db, 'publicShares', 'lw_locked_1'), {
        id: 'lw_locked_1',
        shareId: 'lw_locked_1',
        projectId: 'proj_c1_locked',
        categoryId: 'cat_bday',
        categorySlug: 'birthday',
        title: 'Ananya Locked Surprise',
        isPublic: true,
        isActive: true,
        siteLockEnabled: true,
        lockedPayload: validEncryptedPayload,
        config: minimalTeaser,
        viewCount: 0,
        updatedAt: now,
      });

      await setDoc(doc(db, 'publicShares', 'lw_legacy_hash'), {
        id: 'lw_legacy_hash',
        shareId: 'lw_legacy_hash',
        projectId: 'proj_c1_locked',
        categorySlug: 'birthday',
        isPublic: true,
        isActive: true,
        siteLockEnabled: true,
        siteLockPasswordHash: 'scrypt:legacy:hash',
        config: minimalTeaser,
        updatedAt: now,
      });

      await setDoc(doc(db, 'publicShares', 'lw_legacy_no_payload'), {
        id: 'lw_legacy_no_payload',
        shareId: 'lw_legacy_no_payload',
        projectId: 'proj_c1_locked',
        categorySlug: 'birthday',
        isPublic: true,
        isActive: true,
        siteLockEnabled: true,
        config: minimalTeaser,
        updatedAt: now,
      });
    });

    // Auth contexts
    const admin1Db = testEnv
      .authenticatedContext('admin_cboydehradun', {
        email: 'cboydehradun@gmail.com',
        email_verified: true,
      })
      .firestore();

    const admin2Db = testEnv
      .authenticatedContext('admin_technochilde', {
        email: 'technochilde@gmail.com',
        email_verified: true,
      })
      .firestore();

    const unverifiedAdminSpoofDb = testEnv
      .authenticatedContext('spoof_admin', {
        email: 'cboydehradun@gmail.com',
        email_verified: false,
      })
      .firestore();

    const unverifiedAdminSpoof2Db = testEnv
      .authenticatedContext('spoof_admin2', {
        email: 'technochilde@gmail.com',
        email_verified: false,
      })
      .firestore();

    const cust1Db = testEnv
      .authenticatedContext('cust_1', {
        email: 'cust1@example.com',
        email_verified: true,
      })
      .firestore();

    const cust1UnverifiedDb = testEnv
      .authenticatedContext('cust_1', {
        email: 'cust1@example.com',
        email_verified: false,
      })
      .firestore();

    const cust2Db = testEnv
      .authenticatedContext('cust_2', {
        email: 'cust2@example.com',
        email_verified: true,
      })
      .firestore();

    const anonDb = testEnv.unauthenticatedContext().firestore();

    // =========================================================
    // SECTION A: ADMIN AUTHORIZATION
    // =========================================================
    await runCase(
      'A',
      'Super Admin cboydehradun@gmail.com can read orders & update platform settings',
      'ALLOW',
      'isBootstrappedAdmin() / platformSettings allow update',
      async () => {
        await getDoc(doc(admin1Db, 'orders', 'ord_c1_pending'));
        await setDoc(doc(admin1Db, 'platformSettings', 'public'), {
          brandName: 'LoveWish',
          upiId: 'lovewish@upi',
          updatedAt: serverTimestamp(),
        });
      }
    );

    await runCase(
      'A',
      'Super Admin technochilde@gmail.com can read orders & write categories',
      'ALLOW',
      'isBootstrappedAdmin() / categories allow create',
      async () => {
        await getDoc(doc(admin2Db, 'orders', 'ord_c2_pending'));
        await setDoc(doc(admin2Db, 'categories', 'cat_anniv'), {
          id: 'cat_anniv',
          slug: 'anniversary',
          name: 'Anniversary Surprise',
          basePrice: 599,
          isActive: true,
          updatedAt: serverTimestamp(),
        });
      }
    );

    await runCase(
      'A',
      'Unverified email claiming cboydehradun@gmail.com denied admin access',
      'DENY',
      'isVerifiedUser() in isBootstrappedAdmin()',
      () => getDoc(doc(unverifiedAdminSpoofDb, 'orders', 'ord_c1_pending'))
    );

    await runCase(
      'A',
      'Unverified email claiming technochilde@gmail.com denied admin write',
      'DENY',
      'isVerifiedUser() in isBootstrappedAdmin()',
      () =>
        setDoc(doc(unverifiedAdminSpoof2Db, 'categories', 'cat_spoof'), {
          id: 'cat_spoof',
          slug: 'spoof',
          name: 'Spoof',
          basePrice: 0,
          isActive: true,
          updatedAt: serverTimestamp(),
        })
    );

    await runCase(
      'A',
      'Unauthorized customer denied updating platform UPI settings',
      'DENY',
      'platformSettings allow create, update: isAdmin()',
      () =>
        setDoc(doc(cust1Db, 'platformSettings', 'public'), {
          brandName: 'LoveWish',
          upiId: 'attacker@upi',
          updatedAt: serverTimestamp(),
        })
    );

    await runCase(
      'A',
      'Customer denied self-creating /admins/{uid} document',
      'DENY',
      'admins allow create: isAdmin()',
      () =>
        setDoc(doc(cust1Db, 'admins', 'cust_1'), {
          uid: 'cust_1',
          email: 'cust1@example.com',
          role: 'super_admin',
          createdAt: serverTimestamp(),
        })
    );

    await runCase(
      'A',
      'Customer denied forging role=super_admin on /users/{uid} create',
      'DENY',
      'users allow create: incoming().role == customer',
      () =>
        setDoc(doc(testEnv.authenticatedContext('cust_new', { email: 'new@example.com', email_verified: true }).firestore(), 'users', 'cust_new'), {
          uid: 'cust_new',
          email: 'new@example.com',
          fullName: 'Attacker',
          role: 'super_admin',
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
    );

    await runCase(
      'A',
      'Customer denied escalating own role on /users/{uid} update',
      'DENY',
      'users allow update: incoming().role == existing().role',
      () =>
        updateDoc(doc(cust1Db, 'users', 'cust_1'), {
          role: 'super_admin',
          updatedAt: serverTimestamp(),
        })
    );

    // =========================================================
    // SECTION B: ACTIVITY LOGS
    // =========================================================
    await runCase(
      'B',
      'Customer can log ORDER_CREATED with actorRole=customer',
      'ALLOW',
      'activityLogs allow create (customer allowlist)',
      () =>
        setDoc(doc(cust1Db, 'activityLogs', 'log_c1_order'), {
          id: 'log_c1_order',
          actorUid: 'cust_1',
          actorEmail: 'cust1@example.com',
          actorRole: 'customer',
          action: 'ORDER_CREATED',
          targetType: 'order',
          targetId: 'ord_c1_pending',
          details: 'Created order',
          createdAt: serverTimestamp(),
        })
    );

    await runCase(
      'B',
      'Customer can log UPI_PROOF_SUBMITTED with actorRole=customer',
      'ALLOW',
      'activityLogs allow create (customer allowlist)',
      () =>
        setDoc(doc(cust1Db, 'activityLogs', 'log_c1_upi'), {
          id: 'log_c1_upi',
          actorUid: 'cust_1',
          actorEmail: 'cust1@example.com',
          actorRole: 'customer',
          action: 'UPI_PROOF_SUBMITTED',
          targetType: 'payment',
          targetId: 'pay_c1_pending',
          createdAt: serverTimestamp(),
        })
    );

    await runCase(
      'B',
      'Customer can log PROJECT_UPDATED with actorRole=customer',
      'ALLOW',
      'activityLogs allow create (customer allowlist)',
      () =>
        setDoc(doc(cust1Db, 'activityLogs', 'log_c1_proj'), {
          id: 'log_c1_proj',
          actorUid: 'cust_1',
          actorEmail: 'cust1@example.com',
          actorRole: 'customer',
          action: 'PROJECT_UPDATED',
          targetType: 'project',
          targetId: 'proj_c1_unlocked',
          createdAt: serverTimestamp(),
        })
    );

    await runCase(
      'B',
      'Customer denied logging UPI_PAYMENT_VERIFIED',
      'DENY',
      'activityLogs allow create (action allowlist)',
      () =>
        setDoc(doc(cust1Db, 'activityLogs', 'log_forged_verify'), {
          id: 'log_forged_verify',
          actorUid: 'cust_1',
          actorRole: 'customer',
          action: 'UPI_PAYMENT_VERIFIED',
          createdAt: serverTimestamp(),
        })
    );

    await runCase(
      'B',
      'Customer denied logging actorRole=super_admin',
      'DENY',
      'activityLogs allow create (actorRole check)',
      () =>
        setDoc(doc(cust1Db, 'activityLogs', 'log_forged_role'), {
          id: 'log_forged_role',
          actorUid: 'cust_1',
          actorRole: 'super_admin',
          action: 'ORDER_CREATED',
          createdAt: serverTimestamp(),
        })
    );

    await runCase(
      'B',
      'Customer denied spoofing another actorUid in activityLogs',
      'DENY',
      'activityLogs allow create: incoming().actorUid == request.auth.uid',
      () =>
        setDoc(doc(cust1Db, 'activityLogs', 'log_spoof_uid'), {
          id: 'log_spoof_uid',
          actorUid: 'cust_2',
          actorRole: 'customer',
          action: 'ORDER_CREATED',
          createdAt: serverTimestamp(),
        })
    );

    await runCase(
      'B',
      'Customer denied reading activityLogs',
      'DENY',
      'activityLogs allow get, list: isAdmin()',
      () => getDoc(doc(cust1Db, 'activityLogs', 'log_c1_order'))
    );

    await runCase(
      'B',
      'Even Super Admin denied mutating existing activityLogs (immutable audit trail)',
      'DENY',
      'activityLogs allow update, delete: if false',
      () => updateDoc(doc(admin1Db, 'activityLogs', 'log_c1_order'), { details: 'tampered' })
    );

    // =========================================================
    // SECTION C: ORDERS & PAYMENTS
    // =========================================================
    await runCase(
      'C',
      'Order create with exact active package price (999) allowed',
      'ALLOW',
      'orders allow create (price == package.price)',
      () =>
        setDoc(doc(cust1Db, 'orders', 'ord_valid_1'), {
          id: 'ord_valid_1',
          orderCode: 'LW3001',
          customerUid: 'cust_1',
          customerName: 'Customer One',
          customerMobile: '9876543210',
          partnerName: 'Ananya',
          categoryId: 'cat_bday',
          packageId: 'pkg_active',
          amount: 999,
          status: 'pending_payment',
          paymentStatus: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
    );

    await runCase(
      'C',
      'Order create with tampered lower amount (1 != 999) denied',
      'DENY',
      'orders allow create: incoming().amount == package.price',
      () =>
        setDoc(doc(cust1Db, 'orders', 'ord_tampered'), {
          id: 'ord_tampered',
          orderCode: 'LW3002',
          customerUid: 'cust_1',
          customerName: 'Customer One',
          customerMobile: '9876543210',
          partnerName: 'Ananya',
          categoryId: 'cat_bday',
          packageId: 'pkg_active',
          amount: 1,
          status: 'pending_payment',
          paymentStatus: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
    );

    await runCase(
      'C',
      'Order create with inactive package denied',
      'DENY',
      'orders allow create: package.isActive == true',
      () =>
        setDoc(doc(cust1Db, 'orders', 'ord_inactive_pkg'), {
          id: 'ord_inactive_pkg',
          orderCode: 'LW3003',
          customerUid: 'cust_1',
          customerName: 'Customer One',
          customerMobile: '9876543210',
          partnerName: 'Ananya',
          categoryId: 'cat_bday',
          packageId: 'pkg_inactive',
          amount: 499,
          status: 'pending_payment',
          paymentStatus: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
    );

    await runCase(
      'C',
      'Order create with status=approved denied',
      'DENY',
      'orders allow create: status == pending_payment',
      () =>
        setDoc(doc(cust1Db, 'orders', 'ord_preapproved'), {
          id: 'ord_preapproved',
          orderCode: 'LW3004',
          customerUid: 'cust_1',
          customerName: 'Customer One',
          customerMobile: '9876543210',
          partnerName: 'Ananya',
          categoryId: 'cat_bday',
          packageId: 'pkg_active',
          amount: 999,
          status: 'approved',
          paymentStatus: 'verified',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
    );

    await runCase(
      'C',
      'Payment create with mismatched amount (1 != order.amount 999) denied',
      'DENY',
      'payments allow create: incoming().amount == order.amount',
      () =>
        setDoc(doc(cust1Db, 'payments', 'pay_mismatch'), {
          id: 'pay_mismatch',
          orderId: 'ord_valid_1',
          customerUid: 'cust_1',
          amount: 1,
          method: 'upi',
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
    );

    await runCase(
      'C',
      'Batched order + payment create with matching package/order/payment amounts allowed',
      'ALLOW',
      'orders + payments allow create (getAfter)',
      async () => {
        const batch = writeBatch(cust1Db);
        batch.set(doc(cust1Db, 'orders', 'ord_batch_ok'), {
          id: 'ord_batch_ok',
          orderCode: 'LW3005',
          customerUid: 'cust_1',
          customerName: 'Customer One',
          customerMobile: '9876543210',
          partnerName: 'Ananya',
          categoryId: 'cat_bday',
          packageId: 'pkg_active',
          amount: 999,
          status: 'pending_payment',
          paymentStatus: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(cust1Db, 'payments', 'pay_batch_ok'), {
          id: 'pay_batch_ok',
          orderId: 'ord_batch_ok',
          customerUid: 'cust_1',
          amount: 999,
          method: 'upi',
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      }
    );

    await runCase(
      'C',
      'Batched order + payment create with mismatched payment amount denied',
      'DENY',
      'payments allow create (getAfter amount check)',
      async () => {
        const batch = writeBatch(cust1Db);
        batch.set(doc(cust1Db, 'orders', 'ord_batch_bad'), {
          id: 'ord_batch_bad',
          orderCode: 'LW3006',
          customerUid: 'cust_1',
          customerName: 'Customer One',
          customerMobile: '9876543210',
          partnerName: 'Ananya',
          categoryId: 'cat_bday',
          packageId: 'pkg_active',
          amount: 999,
          status: 'pending_payment',
          paymentStatus: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(cust1Db, 'payments', 'pay_batch_bad'), {
          id: 'pay_batch_bad',
          orderId: 'ord_batch_bad',
          customerUid: 'cust_1',
          amount: 50,
          method: 'upi',
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      }
    );

    await runCase(
      'C',
      'Customer 2 denied reading Customer 1 order',
      'DENY',
      'orders allow get: existing().customerUid == request.auth.uid',
      () => getDoc(doc(cust2Db, 'orders', 'ord_c1_pending'))
    );

    await runCase(
      'C',
      'Customer 2 denied reading Customer 1 payment',
      'DENY',
      'payments allow get: existing().customerUid == request.auth.uid',
      () => getDoc(doc(cust2Db, 'payments', 'pay_c1_pending'))
    );

    await runCase(
      'C',
      'Unverified Customer 1 denied reading own order',
      'DENY',
      'orders allow get: isVerifiedUser()',
      () => getDoc(doc(cust1UnverifiedDb, 'orders', 'ord_c1_pending'))
    );

    // =========================================================
    // SECTION D: SITE LOCK
    // =========================================================
    await runCase(
      'D',
      'Unauthenticated recipient can read valid locked publicShare with AES-256-GCM payload',
      'ALLOW',
      'publicShares allow get (lockedPayload required)',
      () => getDoc(doc(anonDb, 'publicShares', 'lw_locked_1'))
    );

    await runCase(
      'D',
      'Unauthenticated recipient can read existing unlocked publicShare',
      'ALLOW',
      'publicShares allow get (unlocked compatibility)',
      () => getDoc(doc(anonDb, 'publicShares', 'lw_unlocked_1'))
    );

    await runCase(
      'D',
      'Locked publicShare update with valid AES-256-GCM payload and minimal teaser allowed',
      'ALLOW',
      'publicShares allow update (isValidEncryptedPayload)',
      () =>
        updateDoc(doc(cust1Db, 'publicShares', 'lw_locked_1'), {
          siteLockEnabled: true,
          lockedPayload: validEncryptedPayload,
          config: minimalTeaser,
          updatedAt: serverTimestamp(),
        })
    );

    await runCase(
      'D',
      'Customer creating a brand-new locked publicShare with valid AES-256-GCM payload allowed (atomic share rotation)',
      'ALLOW',
      'publicShares allow create (isValidPublicShare + canCreateCustomerPublicShare)',
      async () => {
        const batch = writeBatch(cust1Db);
        batch.update(doc(cust1Db, 'surpriseProjects', 'proj_c1_locked'), {
          shareId: 'lw_locked_new',
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(cust1Db, 'publicShares', 'lw_locked_new'), {
          id: 'lw_locked_new',
          shareId: 'lw_locked_new',
          projectId: 'proj_c1_locked',
          categoryId: 'cat_bday',
          categorySlug: 'birthday',
          title: 'Ananya Locked Surprise',
          isPublic: true,
          isActive: true,
          siteLockEnabled: true,
          lockedPayload: validEncryptedPayload,
          config: minimalTeaser,
          viewCount: 0,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      }
    );

    await runCase(
      'D',
      'Locked publicShare create missing lockedPayload denied',
      'DENY',
      'isValidPublicShare (lockedPayload required when locked)',
      () =>
        setDoc(doc(cust1Db, 'publicShares', 'lw_no_cipher'), {
          id: 'lw_no_cipher',
          shareId: 'lw_no_cipher',
          projectId: 'proj_c1_locked',
          categorySlug: 'birthday',
          isPublic: true,
          isActive: true,
          siteLockEnabled: true,
          config: minimalTeaser,
          viewCount: 0,
          updatedAt: serverTimestamp(),
        })
    );

    await runCase(
      'D',
      'Locked publicShare create with downgraded PBKDF2 iterations (1000) denied',
      'DENY',
      'isValidEncryptedPayload (iterations >= 600000)',
      () =>
        setDoc(doc(cust1Db, 'publicShares', 'lw_weak_iter'), {
          id: 'lw_weak_iter',
          shareId: 'lw_weak_iter',
          projectId: 'proj_c1_locked',
          categorySlug: 'birthday',
          isPublic: true,
          isActive: true,
          siteLockEnabled: true,
          lockedPayload: { ...validEncryptedPayload, iterations: 1000 },
          config: minimalTeaser,
          viewCount: 0,
          updatedAt: serverTimestamp(),
        })
    );

    await runCase(
      'D',
      'Locked publicShare leaking private letterContent in config denied',
      'DENY',
      'isMinimalLockedPublicConfig(data.config)',
      () =>
        updateDoc(doc(cust1Db, 'publicShares', 'lw_locked_1'), {
          siteLockEnabled: true,
          lockedPayload: validEncryptedPayload,
          config: { ...minimalTeaser, letterContent: 'LEAKED' },
          updatedAt: serverTimestamp(),
        })
    );

    await runCase(
      'D',
      'Plaintext siteLockPasswordHash write to publicShares denied',
      'DENY',
      'isValidPublicShare (hasOnly / forbids hash)',
      () =>
        updateDoc(doc(cust1Db, 'publicShares', 'lw_unlocked_1'), {
          siteLockPasswordHash: 'scrypt:abc:def',
          updatedAt: serverTimestamp(),
        })
    );

    await runCase(
      'D',
      'Legacy publicShare containing siteLockPasswordHash blocked from public read',
      'DENY',
      'publicShares allow get (!siteLockPasswordHash)',
      () => getDoc(doc(anonDb, 'publicShares', 'lw_legacy_hash'))
    );

    await runCase(
      'D',
      'Legacy locked publicShare missing lockedPayload blocked from public read',
      'DENY',
      'publicShares allow get (lockedPayload required)',
      () => getDoc(doc(anonDb, 'publicShares', 'lw_legacy_no_payload'))
    );

    await runCase(
      'D',
      'Unauthenticated collection list scrape of publicShares denied',
      'DENY',
      'publicShares allow list: isAdmin()',
      () => getDocs(collection(anonDb, 'publicShares'))
    );

    // =========================================================
    // SECTION E: PROJECT SECURITY & ATOMIC SHARE BATCHES
    // =========================================================
    await runCase(
      'E',
      'Verified owner can read own surpriseProject',
      'ALLOW',
      'surpriseProjects allow get: isVerifiedUser() && ownerUid',
      () => getDoc(doc(cust1Db, 'surpriseProjects', 'proj_c1_unlocked'))
    );

    await runCase(
      'E',
      'Customer 2 denied reading Customer 1 surpriseProject',
      'DENY',
      'surpriseProjects allow get: ownerUid isolation',
      () => getDoc(doc(cust2Db, 'surpriseProjects', 'proj_c1_unlocked'))
    );

    await runCase(
      'E',
      'Customer 2 denied updating Customer 1 surpriseProject',
      'DENY',
      'surpriseProjects allow update: ownerUid isolation',
      () =>
        updateDoc(doc(cust2Db, 'surpriseProjects', 'proj_c1_unlocked'), {
          title: 'Hijacked',
          updatedAt: serverTimestamp(),
        })
    );

    await runCase(
      'E',
      'Sensitive siteLockPassword field in surpriseProjects config denied',
      'DENY',
      'isValidSurpriseProject: hasNoSensitiveConfigFields',
      () =>
        updateDoc(doc(cust1Db, 'surpriseProjects', 'proj_c1_unlocked'), {
          config: { ...unlockedConfig, siteLockPassword: 'PlaintextPassword123!' },
          updatedAt: serverTimestamp(),
        })
    );

    await runCase(
      'E',
      'Non-admin publicShare create with non-zero viewCount denied',
      'DENY',
      'publicShares allow create: viewCount == 0',
      async () => {
        const batch = writeBatch(cust1Db);
        batch.update(doc(cust1Db, 'surpriseProjects', 'proj_c1_unlocked'), {
          shareId: 'lw_fake_views',
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(cust1Db, 'publicShares', 'lw_fake_views'), {
          id: 'lw_fake_views',
          shareId: 'lw_fake_views',
          projectId: 'proj_c1_unlocked',
          categorySlug: 'birthday',
          isPublic: true,
          isActive: true,
          siteLockEnabled: false,
          config: unlockedConfig,
          viewCount: 999,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      }
    );

    await runCase(
      'E',
      'Atomic project update + old shareId delete + new shareId create (viewCount=0) allowed',
      'ALLOW',
      'publicShares allow create (getAfter shareId) + delete + project update',
      async () => {
        const batch = writeBatch(cust1Db);
        batch.update(doc(cust1Db, 'surpriseProjects', 'proj_c1_unlocked'), {
          shareId: 'lw_rotated_2',
          title: 'Rotated Share Title',
          updatedAt: serverTimestamp(),
        });
        batch.delete(doc(cust1Db, 'publicShares', 'lw_unlocked_1'));
        batch.set(doc(cust1Db, 'publicShares', 'lw_rotated_2'), {
          id: 'lw_rotated_2',
          shareId: 'lw_rotated_2',
          projectId: 'proj_c1_unlocked',
          categoryId: 'cat_bday',
          categorySlug: 'birthday',
          title: 'Rotated Share Title',
          isPublic: true,
          isActive: true,
          siteLockEnabled: false,
          config: unlockedConfig,
          viewCount: 0,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      }
    );

    // =========================================================
    // SECTION F: PAYMENT WORKFLOW & PROOF SECURITY
    // =========================================================
    await runCase(
      'F',
      'Customer can upload valid image/jpeg payment proof while payment is pending',
      'ALLOW',
      'payments/{id}/proof/latest allow create (isValidPaymentProof)',
      () =>
        setDoc(doc(cust1Db, 'payments', 'pay_c1_pending', 'proof', 'latest'), {
          paymentId: 'pay_c1_pending',
          customerUid: 'cust_1',
          fileName: 'upi.jpg',
          mimeType: 'image/jpeg',
          dataUrl: VALID_JPEG_DATA_URL,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
    );

    await runCase(
      'F',
      'Customer denied uploading proof with mismatched MIME prefix (image/png vs jpeg dataUrl)',
      'DENY',
      'isValidPaymentProof (MIME prefix match)',
      () =>
        setDoc(doc(cust1Db, 'payments', 'pay_c1_pending', 'proof', 'latest'), {
          paymentId: 'pay_c1_pending',
          customerUid: 'cust_1',
          mimeType: 'image/png',
          dataUrl: VALID_JPEG_DATA_URL,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
    );

    await runCase(
      'F',
      'Customer denied uploading HTML payload disguised as image/png',
      'DENY',
      'isValidPaymentProof (MIME prefix match)',
      () =>
        setDoc(doc(cust1Db, 'payments', 'pay_c1_pending', 'proof', 'latest'), {
          paymentId: 'pay_c1_pending',
          customerUid: 'cust_1',
          mimeType: 'image/png',
          dataUrl: 'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
    );

    await runCase(
      'F',
      'Customer 2 denied reading Customer 1 private payment proof',
      'DENY',
      'proof allow get: ownerUid isolation',
      () => getDoc(doc(cust2Db, 'payments', 'pay_c1_pending', 'proof', 'latest'))
    );

    await runCase(
      'F',
      'Customer denied overwriting payment proof after payment status is submitted',
      'DENY',
      'proof allow update: parent payment.status == pending',
      () =>
        updateDoc(doc(cust1Db, 'payments', 'pay_c1_submitted', 'proof', 'latest'), {
          mimeType: 'image/png',
          dataUrl: VALID_PNG_DATA_URL,
          updatedAt: serverTimestamp(),
        })
    );

    await runCase(
      'F',
      'Customer denied self-approving own payment (status=verified)',
      'DENY',
      'payments allow update: status == submitted only for customer',
      () =>
        updateDoc(doc(cust1Db, 'payments', 'pay_c1_pending'), {
          status: 'verified',
          updatedAt: serverTimestamp(),
        })
    );

    await runCase(
      'F',
      'Customer denied self-approving own order (status=approved)',
      'DENY',
      'orders allow update: payment_submitted only for customer',
      () =>
        updateDoc(doc(cust1Db, 'orders', 'ord_c1_pending'), {
          status: 'approved',
          paymentStatus: 'verified',
          updatedAt: serverTimestamp(),
        })
    );

    await runCase(
      'F',
      'Super Admin cboydehradun@gmail.com atomic payment approval preserves existing lockedPayload',
      'ALLOW',
      'isAdmin() atomic batch (payment + order + share + activityLog)',
      async () => {
        const batch = writeBatch(admin1Db);
        batch.update(doc(admin1Db, 'payments', 'pay_c1_submitted'), {
          status: 'verified',
          verifiedBy: 'admin_cboydehradun',
          verifiedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(admin1Db, 'orders', 'ord_c1_submitted'), {
          status: 'approved',
          paymentStatus: 'verified',
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(admin1Db, 'publicShares', 'lw_locked_1'), {
          siteLockEnabled: true,
          lockedPayload: validEncryptedPayload,
          config: minimalTeaser,
          isActive: true,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(admin1Db, 'activityLogs', 'log_admin_verify_1'), {
          id: 'log_admin_verify_1',
          actorUid: 'admin_cboydehradun',
          actorEmail: 'cboydehradun@gmail.com',
          actorRole: 'super_admin',
          action: 'UPI_PAYMENT_VERIFIED',
          targetType: 'payment',
          targetId: 'pay_c1_submitted',
          createdAt: serverTimestamp(),
        });
        await batch.commit();

        const snap = await getDoc(doc(anonDb, 'publicShares', 'lw_locked_1'));
        if (!snap.exists() || snap.data().lockedPayload?.ciphertext !== validEncryptedPayload.ciphertext) {
          throw new Error('Existing lockedPayload ciphertext was not preserved during approval');
        }
      }
    );

    await runCase(
      'F',
      'Super Admin technochilde@gmail.com can atomically reject a payment',
      'ALLOW',
      'isAdmin() atomic batch reject',
      async () => {
        const batch = writeBatch(admin2Db);
        batch.update(doc(admin2Db, 'payments', 'pay_c2_pending'), {
          status: 'rejected',
          adminNote: 'UTR mismatch',
          verifiedBy: 'admin_technochilde',
          verifiedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(admin2Db, 'orders', 'ord_c2_pending'), {
          status: 'rejected',
          paymentStatus: 'rejected',
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(admin2Db, 'activityLogs', 'log_admin_reject_2'), {
          id: 'log_admin_reject_2',
          actorUid: 'admin_technochilde',
          actorEmail: 'technochilde@gmail.com',
          actorRole: 'super_admin',
          action: 'UPI_PAYMENT_REJECTED',
          targetType: 'payment',
          targetId: 'pay_c2_pending',
          createdAt: serverTimestamp(),
        });
        await batch.commit();
      }
    );

    await runCase(
      'F',
      'Failed atomic batch leaves payment unapproved (atomicity rollback check)',
      'DENY',
      'Firestore writeBatch atomicity + activityLogs immutability',
      async () => {
        // Attempt approval batch where second write fails (updating an immutable activityLog)
        const batch = writeBatch(admin1Db);
        batch.update(doc(admin1Db, 'payments', 'pay_c1_pending'), {
          status: 'verified',
          verifiedBy: 'admin_cboydehradun',
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(admin1Db, 'activityLogs', 'log_admin_verify_1'), {
          details: 'cannot update immutable log',
        });
        await batch.commit();
      }
    );

    // Confirm pay_c1_pending is STILL pending after failed batch
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const snap = await getDoc(doc(ctx.firestore(), 'payments', 'pay_c1_pending'));
      const status = snap.data()?.status;
      if (status !== 'pending') {
        throw new Error(`Atomicity violated! pay_c1_pending status became ${status}`);
      }
      RESULTS.push({
        id: nextId++,
        section: 'F',
        name: 'Post-failed-batch check confirms pay_c1_pending stayed pending',
        expected: 'ALLOW',
        actual: 'ALLOW',
        passed: true,
        rule: 'writeBatch all-or-nothing rollback',
      });
      console.log(`PASS [${nextId - 1}] (F) ALLOW: Post-failed-batch check confirms pay_c1_pending stayed pending`);
    });

    // Ensure non-admin cannot delete another customer's share
    await runCase(
      'E',
      'Customer 2 denied deleting Customer 1 publicShare',
      'DENY',
      'publicShares allow delete: ownerUid check',
      () => deleteDoc(doc(cust2Db, 'publicShares', 'lw_rotated_2'))
    );
  } finally {
    await testEnv.cleanup();
  }

  const total = RESULTS.length;
  const passed = RESULTS.filter((r) => r.passed).length;
  const failed = RESULTS.filter((r) => !r.passed).length;
  const pos = RESULTS.filter((r) => r.expected === 'ALLOW');
  const neg = RESULTS.filter((r) => r.expected === 'DENY');

  console.log('\n====================================================');
  console.log(`EMULATOR RESULTS: ${passed}/${total} PASSED, ${failed} FAILED`);
  console.log(`POSITIVE (ALLOW): ${pos.filter((r) => r.passed).length}/${pos.length} PASSED`);
  console.log(`NEGATIVE (DENY):  ${neg.filter((r) => r.passed).length}/${neg.length} PASSED`);
  console.log('====================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('EMULATOR SUITE ERROR:', err);
  process.exit(1);
});

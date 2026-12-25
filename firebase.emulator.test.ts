
/**
 * LoveWish Phase 7E — Isolated Firestore Security Rules Emulator Test Suite
 *
 * Targets ONLY `PROPOSED_phase7b_unified.rules` against a demo project ID
 * (`demo-lovewish-phase7e`). NEVER connects to production Firestore.
 *
 * Run in a Java-enabled isolated environment with:
 *   npx firebase emulators:exec --only firestore --project demo-lovewish-phase7e "npx tsx firestore.emulator.test.ts"
 *
 * (If FIRESTORE_EMULATOR_HOST is not set, exits cleanly with code 0 after reporting NO_JAVA / NO_EMULATOR.)
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';

const DEMO_PROJECT_ID = 'demo-lovewish-phase7e';
const RULES_PATH = 'PROPOSED_phase7b_unified.rules';
const sha256Hex = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

function hasJava(): boolean {
  try {
    execSync('java -version', { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function makeBase64DataUrl(mime: string, byteLength: number): string {
  return `data:${mime};base64,${Buffer.alloc(byteLength, 0x33).toString('base64')}`;
}

function makeValidEncryptedPayload() {
  return {
    version: 1,
    alg: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: 600_000,
    salt: Buffer.alloc(16, 1).toString('base64'),
    iv: Buffer.alloc(12, 2).toString('base64'),
    ciphertext: Buffer.alloc(48, 3).toString('base64'),
  };
}

async function main() {
  if (!hasJava()) {
    console.log('STATUS: NO_JAVA — Java runtime is unavailable in this environment.');
    console.log('Runtime Firestore Emulator tests were NOT executed (zero production connections made).');
    console.log('To run in a Java-enabled isolated environment:');
    console.log(
      '  npx firebase emulators:exec --only firestore --project demo-lovewish-phase7e "npx tsx firestore.emulator.test.ts"'
    );
    return;
  }

  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    console.log('STATUS: NO_EMULATOR_HOST — Start via firebase emulators:exec so tests stay isolated.');
    console.log(
      '  npx firebase emulators:exec --only firestore --project demo-lovewish-phase7e "npx tsx firestore.emulator.test.ts"'
    );
    return;
  }

  const rules = fs.readFileSync(RULES_PATH, 'utf8');
  const testEnv: RulesTestEnvironment = await initializeTestEnvironment({
    projectId: DEMO_PROJECT_ID,
    firestore: {
      rules,
      host: '127.0.0.1',
      port: 8080,
    },
  });

  const nowTs = Timestamp.now();
  const futureTs = Timestamp.fromMillis(Date.now() + 3600 * 1000);
  const pastTs = Timestamp.fromMillis(Date.now() - 3600 * 1000);
  const tokenHashActive = sha256Hex('tok_phase7e_active');
  const tokenHashExpired = sha256Hex('tok_phase7e_expired');

  const alice = testEnv.authenticatedContext('alice_uid', {
    email: 'alice@example.com',
    email_verified: true,
    firebase: { sign_in_provider: 'password' },
  });
  const bob = testEnv.authenticatedContext('bob_uid', {
    email: 'bob@example.com',
    email_verified: true,
    firebase: { sign_in_provider: 'password' },
  });
  const anon = testEnv.authenticatedContext('anon_uid', {
    firebase: { sign_in_provider: 'anonymous' },
  });
  const admin = testEnv.authenticatedContext('admin_cboydehradun', {
    email: 'cboydehradun@gmail.com',
    email_verified: true,
    firebase: { sign_in_provider: 'google.com' },
  });
  const unauth = testEnv.unauthenticatedContext();

  let passed = 0;
  const runCase = async (name: string, fn: () => Promise<void>) => {
    await fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  };

  try {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'packages', 'pkg_classic'), {
        id: 'pkg_classic',
        name: 'Classic',
        price: 499,
        isActive: true,
        updatedAt: nowTs,
      });
      await setDoc(doc(db, 'orders', 'ord_alice'), {
        id: 'ord_alice',
        orderCode: 'LW-ORD1',
        customerUid: 'alice_uid',
        customerName: 'Alice',
        customerMobile: '9876543210',
        partnerName: 'Bob',
        categoryId: 'cat_bday',
        packageId: 'pkg_classic',
        amount: 499,
        status: 'pending_payment',
        paymentStatus: 'pending',
        createdAt: nowTs,
        updatedAt: nowTs,
      });
      await setDoc(doc(db, 'payments', 'pay_alice'), {
        id: 'pay_alice',
        orderId: 'ord_alice',
        customerUid: 'alice_uid',
        amount: 499,
        method: 'upi',
        status: 'pending',
        createdAt: nowTs,
        updatedAt: nowTs,
      });
      await setDoc(doc(db, 'payments', 'pay_alice', 'proof', 'latest'), {
        paymentId: 'pay_alice',
        customerUid: 'alice_uid',
        mimeType: 'image/jpeg',
        dataUrl: makeBase64DataUrl('image/jpeg', 2048),
        createdAt: nowTs,
        updatedAt: nowTs,
      });
      await setDoc(doc(db, 'surpriseProjects', 'proj_alice'), {
        id: 'proj_alice',
        shareId: 'lw_alice_public',
        ownerUid: 'alice_uid',
        orderId: 'ord_alice',
        categorySlug: 'birthday-surprise',
        isPublic: true,
        isActive: true,
        config: { recipientName: 'Meera' },
        createdAt: nowTs,
        updatedAt: nowTs,
      });
      await setDoc(doc(db, 'mediaRegistry', 'media_alice'), {
        id: 'media_alice',
        ownerUid: 'alice_uid',
        projectId: 'proj_alice',
        visibility: 'private',
        mimeType: 'image/png',
        byteSize: 4096,
        sha256: sha256Hex('alice-photo'),
        storageBackend: 'firestore_inline',
        createdAt: nowTs,
      });
      await setDoc(doc(db, 'publicShares', 'lw_alice_public'), {
        id: 'lw_alice_public',
        shareId: 'lw_alice_public',
        projectId: 'proj_alice',
        categorySlug: 'birthday-surprise',
        isPublic: true,
        isActive: true,
        siteLockEnabled: false,
        config: { recipientName: 'Meera', occasionTitle: 'Happy Birthday' },
        updatedAt: nowTs,
      });
      await setDoc(doc(db, 'setupTokenHashes', tokenHashActive), {
        uid: 'alice_uid',
        email: 'alice@example.com',
        orderId: 'ord_alice',
        orderCode: 'LW-ORD1',
        purpose: 'setup',
        status: 'active',
        createdAt: nowTs,
        expiresAt: futureTs,
        createdByUid: 'admin_cboydehradun',
      });
      await setDoc(doc(db, 'setupTokenHashes', tokenHashExpired), {
        uid: 'alice_uid',
        email: 'alice@example.com',
        orderId: 'ord_alice',
        orderCode: 'LW-ORD1',
        purpose: 'setup',
        status: 'active',
        createdAt: pastTs,
        expiresAt: pastTs,
        createdByUid: 'admin_cboydehradun',
      });
      await setDoc(doc(db, 'uidMigrations', 'mig_done'), {
        id: 'mig_done',
        oldUid: 'cust_old_1',
        newUid: 'alice_uid',
        verifiedEmail: 'alice@example.com',
        status: 'verified_complete',
        reason: 'verified',
        batchesCommitted: 1,
        totalBatchesPlanned: 1,
        remainingOrders: 0,
        remainingPayments: 0,
        remainingProjects: 0,
        warnings: [],
        incompleteRecords: [],
        createdAt: nowTs,
        updatedAt: nowTs,
        verifiedAt: nowTs,
        initiatedByUid: 'admin_cboydehradun',
      });
      await setDoc(doc(db, 'platformSettings', 'public'), {
        brandName: 'LoveWish',
        upiId: 'lovewish.pay@upi',
        upiQrUrl: '/api/media/1797943057018_868d20c05060_14499_png.png',
        updatedAt: nowTs,
      });
    });

    await runCase('1. Anonymous mediaRegistry write denied', async () => {
      await assertFails(
        setDoc(doc(anon.firestore(), 'mediaRegistry', 'media_anon'), {
          id: 'media_anon',
          ownerUid: 'anon_uid',
          projectId: 'proj_alice',
          visibility: 'private',
          mimeType: 'image/png',
          byteSize: 1024,
          sha256: sha256Hex('anon'),
          storageBackend: 'firestore_inline',
          createdAt: serverTimestamp(),
        })
      );
    });

    await runCase('2. Cross-user mediaRegistry access & ownership injection denied', async () => {
      await assertFails(getDoc(doc(bob.firestore(), 'mediaRegistry', 'media_alice')));
      await assertFails(
        setDoc(doc(bob.firestore(), 'mediaRegistry', 'media_inject'), {
          id: 'media_inject',
          ownerUid: 'alice_uid',
          projectId: 'proj_alice',
          visibility: 'private',
          mimeType: 'image/png',
          byteSize: 1024,
          sha256: sha256Hex('inject'),
          storageBackend: 'firestore_inline',
          createdAt: serverTimestamp(),
        })
      );
      await assertFails(
        setDoc(doc(bob.firestore(), 'mediaRegistry', 'media_cross_proj'), {
          id: 'media_cross_proj',
          ownerUid: 'bob_uid',
          projectId: 'proj_alice',
          visibility: 'private',
          mimeType: 'image/png',
          byteSize: 1024,
          sha256: sha256Hex('cross-proj'),
          storageBackend: 'firestore_inline',
          createdAt: serverTimestamp(),
        })
      );
    });

    await runCase('3. Customer cannot access another customer payment proof', async () => {
      await assertFails(getDoc(doc(bob.firestore(), 'payments', 'pay_alice', 'proof', 'latest')));
      await assertSucceeds(getDoc(doc(alice.firestore(), 'payments', 'pay_alice', 'proof', 'latest')));
    });

    await runCase('4. Customer cannot access another customer private project', async () => {
      await assertFails(getDoc(doc(bob.firestore(), 'surpriseProjects', 'proj_alice')));
      await assertSucceeds(getDoc(doc(alice.firestore(), 'surpriseProjects', 'proj_alice')));
    });

    await runCase('5. Public lw_* share can be read publicly', async () => {
      await assertSucceeds(getDoc(doc(unauth.firestore(), 'publicShares', 'lw_alice_public')));
    });

    await runCase('6. Public share cannot expose private customer records', async () => {
      await assertFails(getDoc(doc(unauth.firestore(), 'orders', 'ord_alice')));
      await assertFails(getDoc(doc(unauth.firestore(), 'payments', 'pay_alice')));
      await assertFails(getDoc(doc(unauth.firestore(), 'users', 'alice_uid')));
      await assertFails(
        setDoc(doc(alice.firestore(), 'publicShares', 'lw_alice_public'), {
          id: 'lw_alice_public',
          shareId: 'lw_alice_public',
          projectId: 'proj_alice',
          categorySlug: 'birthday-surprise',
          isPublic: true,
          isActive: true,
          config: { recipientName: 'Meera', customerEmail: 'leak@example.com' },
          updatedAt: serverTimestamp(),
        })
      );
    });

    await runCase('7. setupTokenHashes cannot be publicly read', async () => {
      await assertFails(getDoc(doc(unauth.firestore(), 'setupTokenHashes', tokenHashActive)));
      await assertFails(getDoc(doc(alice.firestore(), 'setupTokenHashes', tokenHashActive)));
    });

    await runCase('8. Expired setup token redemption denied', async () => {
      await assertFails(
        updateDoc(doc(admin.firestore(), 'setupTokenHashes', tokenHashExpired), {
          status: 'used',
          usedAt: serverTimestamp(),
        })
      );
    });

    await runCase('9. uidMigrations cannot move backward from verified_complete', async () => {
      await assertFails(
        updateDoc(doc(admin.firestore(), 'uidMigrations', 'mig_done'), {
          status: 'pending',
          updatedAt: serverTimestamp(),
        })
      );
    });

    await runCase('10. Non-admin activityLogs creation denied', async () => {
      await assertFails(
        setDoc(doc(alice.firestore(), 'activityLogs', 'log_spoof'), {
          id: 'log_spoof',
          actorUid: 'alice_uid',
          actorRole: 'super_admin',
          action: 'UPI_PAYMENT_VERIFIED',
          createdAt: serverTimestamp(),
        })
      );
    });

    await runCase('11. Admin activityLogs creation allowed', async () => {
      await assertSucceeds(
        setDoc(doc(admin.firestore(), 'activityLogs', 'log_admin_ok'), {
          id: 'log_admin_ok',
          actorUid: 'admin_cboydehradun',
          actorEmail: 'cboydehradun@gmail.com',
          actorRole: 'super_admin',
          action: 'PLATFORM_SETTINGS_UPDATED',
          createdAt: serverTimestamp(),
        })
      );
    });

    await runCase('12. Invalid lockedPayload rejected', async () => {
      await assertFails(
        updateDoc(doc(alice.firestore(), 'publicShares', 'lw_alice_public'), {
          siteLockEnabled: true,
          lockedPayload: { version: 1, alg: 'AES-256-GCM', badKey: true },
          config: { recipientName: 'Meera', siteLockEnabled: true },
          updatedAt: serverTimestamp(),
        })
      );
    });

    await runCase('13. Valid encrypted lockedPayload accepted', async () => {
      await assertSucceeds(
        updateDoc(doc(alice.firestore(), 'publicShares', 'lw_alice_public'), {
          siteLockEnabled: true,
          lockedPayload: makeValidEncryptedPayload(),
          config: {
            recipientName: 'Meera',
            occasionTitle: 'Private Surprise',
            siteLockEnabled: true,
          },
          updatedAt: serverTimestamp(),
        })
      );
    });

    await runCase('14. Package price & payment amount tampering denied', async () => {
      await assertFails(
        setDoc(doc(alice.firestore(), 'orders', 'ord_tampered'), {
          id: 'ord_tampered',
          orderCode: 'LW-BAD',
          customerUid: 'alice_uid',
          customerName: 'Alice',
          customerMobile: '9876543210',
          partnerName: 'Bob',
          categoryId: 'cat_bday',
          packageId: 'pkg_classic',
          amount: 1, // tampered from 499
          status: 'pending_payment',
          paymentStatus: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        setDoc(doc(alice.firestore(), 'payments', 'pay_tampered'), {
          id: 'pay_tampered',
          orderId: 'ord_alice',
          customerUid: 'alice_uid',
          amount: 1, // tampered from ord_alice.amount (499)
          method: 'upi',
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    await runCase('15. Valid package price accepted', async () => {
      await assertSucceeds(
        setDoc(doc(alice.firestore(), 'orders', 'ord_valid_price'), {
          id: 'ord_valid_price',
          orderCode: 'LW-OK1',
          customerUid: 'alice_uid',
          customerName: 'Alice',
          customerMobile: '9876543210',
          partnerName: 'Bob',
          categoryId: 'cat_bday',
          packageId: 'pkg_classic',
          amount: 499,
          status: 'pending_payment',
          paymentStatus: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    await runCase('16. Valid compressed UPI QR (<= 90 KB PNG) accepted by Admin', async () => {
      await assertSucceeds(
        updateDoc(doc(admin.firestore(), 'platformSettings', 'public'), {
          upiQrUrl: makeBase64DataUrl('image/png', 18 * 1024),
          updatedAt: serverTimestamp(),
        })
      );
    });

    await runCase('17. Oversized UPI QR (> 90 KB) & new /api/media/ QR rejected', async () => {
      await assertFails(
        updateDoc(doc(admin.firestore(), 'platformSettings', 'public'), {
          upiQrUrl: makeBase64DataUrl('image/jpeg', 91 * 1024),
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        updateDoc(doc(admin.firestore(), 'platformSettings', 'public'), {
          upiQrUrl: '/api/media/new_qr.png',
          updatedAt: serverTimestamp(),
        })
      );
    });

    await runCase('18. Customer cannot modify Super Admin settings', async () => {
      await assertFails(
        updateDoc(doc(alice.firestore(), 'platformSettings', 'public'), {
          brandName: 'HackedWish',
          upiId: 'attacker@upi',
          updatedAt: serverTimestamp(),
        })
      );
    });

    console.log(`\nALL ${passed}/18 FIRESTORE EMULATOR TESTS PASSED (demo project: ${DEMO_PROJECT_ID}).`);
  } finally {
    await testEnv.cleanup();
  }
}

main().catch((err) => {
  console.error('EMULATOR TEST FAILURE:', err);
  process.exit(1);
});

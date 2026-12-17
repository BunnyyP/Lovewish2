import fs from 'fs';
import path from 'path';

/**
 * Security Rules Verification Suite Specification for LoveWish
 * Covers the adversarial "Dirty Dozen+" denial scenarios and positive invariants
 * defined in security_spec.md against firestore.rules.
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
    'incoming().updatedAt == request.time',
    'allow update, delete: if false;',
  ];

  for (const gate of requiredGates) {
    if (!rules.includes(gate)) {
      throw new Error(`Missing required security gate in firestore.rules: ${gate}`);
    }
    checks.push(`Verified gate: ${gate}`);
  }

  return { passed: true, checks };
}

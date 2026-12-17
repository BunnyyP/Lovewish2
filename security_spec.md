# LoveWish Firestore Security Specification

## 1. Data Invariants
1. **Default Deny**: No collection outside explicitly defined rules may be read or written.
2. **Role Isolation**: `admins` documents can only be created/updated/deleted by an existing verified Super Admin (`technochilde@gmail.com` or existing `admins` entry). A customer can never set `role: 'super_admin'` on their own `users` document or create an `admins` doc.
3. **PII Isolation**: `users/{userId}` contains private PII (`email`, `mobile`) and can only be read by `isOwner(userId)` or `isAdmin()`. Blanket `allow list` on `users` is strictly restricted to `isAdmin()`.
4. **Payment Integrity**: Customers can create an order only in `pending_payment` state and submit payment proof only in `submitted` state. Customers can NEVER transition `paymentStatus` to `verified` or `order.status` to `approved`. Only `isAdmin()` can verify payments and approve/reject orders.
5. **Multi-Tenant Project Isolation**: `surpriseProjects/{projectId}` is strictly isolated to its `ownerUid` (with `ownerUid` / `orderId` immutable after creation) and `isAdmin()`. No public reads or list scrapes are permitted on `surpriseProjects`.
6. **Sanitized Public Shares**: Public recipients may only `get` a single active, public document at `publicShares/{shareId}` (`isPublic == true && isActive == true`), never `list` all shares. `publicShares` strips all PII, `ownerUid`, `mediaLibrary`, `customizationPassword`, and plaintext `siteLockPassword` (storing only an optional SHA-256 `siteLockPasswordHash`).
7. **Immutable Audit Logs**: `activityLogs` cannot be updated or deleted by anyone.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Self-Assigned Admin**: Customer writes `/admins/{uid}` with `{ role: 'super_admin' }`.
2. **Role Escalation on User Create**: Customer creates `/users/{uid}` with `role: 'super_admin'` or `status: 'active'`.
3. **Cross-User PII Read**: Customer A attempts `get(/users/{customerB_uid})`.
4. **Cross-User Order List Scrape**: Customer A attempts `list(/orders)` without `where('customerUid', '==', auth.uid)`.
5. **Self-Verified Payment**: Customer creates/updates `/payments/{id}` setting `status: 'verified'`.
6. **Self-Approved Order**: Customer updates `/orders/{id}` setting `status: 'approved'` or `paymentStatus: 'verified'`.
7. **Shadow Field Injection on Project Update**: Customer updates `/surpriseProjects/{id}` with extra ghost field `isVerified: true`.
8. **Owner Hijack on Project Update**: Customer B updates `/surpriseProjects/{id}` trying to change `ownerUid` to Customer B.
9. **Blanket Project/Share List Scrape**: Unauthenticated or non-admin user runs `list(/surpriseProjects)` or `list(/publicShares)`.
10. **ID Poisoning**: Attacker writes document with 500-char invalid ID containing slashes or symbols.
11. **Unverified Email Admin Spoof**: User with unverified email token attempts admin operation.
12. **Customer Mutating Platform UPI Settings**: Customer attempts to overwrite `/platformSettings/public` `upiId`.
13. **Public Share Hijack**: Customer B attempts to create/update/delete `/publicShares/{shareId}` pointing to Customer A's `projectId`.

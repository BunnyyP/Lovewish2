# LoveWish — Phase 6 Spark-Compatible Render Free Durability Design

> **Status:** DESIGN DOCUMENT ONLY (not deployed, no production Firestore writes, `firestore.rules` and `DRAFT_firestore.rules` unchanged).  
> **Companion Proposed Rules:** `PROPOSED_phase6_durability.rules` (standalone blueprint; review and test in Firebase Emulator before any future promotion).  
> **Firebase Plan Constraint:** Spark Free Plan (zero Blaze, zero Cloud Functions, zero `firebase-admin`, zero paid storage APIs).  
> **Authorized Super Admins:** `cboydehradun@gmail.com`, `technochilde@gmail.com`

---

## 1. Problem Statement

On **Render Free**, the container filesystem is ephemeral. Any restart, spin-down, or redeploy wipes:
- `data/db/store.json`
- `data/uploads/`

Today, core business records (`categories`, `packages`, `platformSettings`, `users`, `orders`, `payments`, `paymentProofs`, `surpriseProjects`, `publicShares`) already have Firestore backing. However, the following operational, migration, security, and media records currently live only (or partially) in ephemeral disk storage and risk loss across restarts.

---

## 2. Inventory & Spark-Compatible Durability Mapping

| Ephemeral Asset | Current Risk on Render Free Restart | Proposed Durable Store (Spark-Free) | Access Model | Public Visibility |
| --- | --- | --- | --- | --- |
| `setupTokens` | Single-use 72h setup/reset links stop working after restart; replay window resets if regenerated | Firestore collection `setupTokenHashes/{sha256Hex}` — **hash only**, never raw token | Admin-only read/create/revoke via verified Super Admin ID token; one-time redemption verified server-side or via explicit future Cloud-free redemption protocol | **Never public** (`allow read, write: if false` to unauthenticated/customers) |
| `pendingUidMigration` | Pending migration banner disappears on restart, leaving partial Firestore migrations orphaned | Firestore collection `uidMigrations/{migrationId}` + mirrored summary inside `users/{targetUid}` (admin-managed) | Admin read/write only (`isAdmin()`); immutable `oldUid` & `newUid` after create; `status` transitions only `pending -> in_progress -> verified_complete` | **Never public** |
| `linkedFromUids` & `linkedFromUid` | Lineage metadata lost when `store.json` resets | Stored durably directly on Firestore `orders/{orderId}.linkedFromUid`, `payments/{paymentId}.linkedFromUid`, `surpriseProjects/{projectId}.linkedFromUid`, and `users/{targetUid}.linkedFromUids` (immutable earliest lineage) | Owner read (non-sensitive), Admin read/write | **Never exposed in `publicShares/{shareId}`** |
| `archivedMergedUsers` | Pre-merge snapshot lost if Render restarts before Firestore verification completes | Firestore collection `archivedMergedUsers/{oldUid}` (redacted: **zero plaintext passwords**, **zero passwordHash**, **zero setup tokens**) | Admin read/create/verify-update only; **no delete** | **Never public** |
| Legacy `passwordHash` | Legacy synthetic-email (`@customer.lovewish.local`) accounts lose ability to sign in after restart | Short-term: Firestore `legacyAuthRecords/{uid}` holding scrypt/PBKDF2 hash + salt + `mustMigrateToFirebase: true` (**admin-only, never client-readable**). Long-term: eliminate by migrating remaining synthetic users to Firebase Email/Password | Strictly `isAdmin()` only (never readable by customer client or public). Prefer retiring once legacy cohort reaches 0 | **Never public** |
| `activityLogs` | Local audit trail resets on restart | Firestore collection `adminAuditLogs/{logId}` (append-only, server-timestamped, bounded fields, no secrets) | Admin read/create only; **no update, no delete** | **Never public** |
| `mediaOwners` | Ownership map for uploaded media lost, breaking access checks | Firestore collection `mediaRegistry/{mediaId}` storing `ownerUid`, `projectId`, `visibility` (`'private' | 'public_share'`), `mimeType`, `byteSize`, `sha256`, `storageBackend` | Owner read/create own metadata; Admin read/manage | **Never public** (except public share renderer only serves approved share assets) |
| `privateMedia` & `data/uploads/` | Raw image files (payment proofs, customer uploads) vanish on Render Free disk wipe | **Payment proofs:** continue storing compressed data URLs / chunked docs strictly in `payments/{paymentId}/proof/latest` (Spark-compatible, already private). **Project images:** store client-compressed WebP/JPEG (`<= 250 KB` each) either as external HTTPS CDN URLs or bounded chunked Firestore docs under `privateMedia/{mediaId}/chunks/{index}` (`<= 700 KB` per chunk) with `mediaRegistry` ownership checks; keep `publicShares/{shareId}` referencing only intentionally published assets | Proof: Owner + Admin only. Private media: Owner + Admin only. Published share media: served only when published | **Private by default**; payment proofs **never** public |

---

## 3. Strict Secret & Public/Private Isolation Rules

1. **Zero Raw Secrets in Firestore or Disk:**
   - Setup tokens are hashed with **SHA-256** (`setupTokenHashes/{sha256Hex}`). Raw tokens are returned once at link generation time and never persisted.
   - Real-email Firebase users **never** have a `passwordHash` created or stored in Express or Firestore.
   - `archivedMergedUsers/{oldUid}` explicitly strips `passwordHash`, `setupToken`, `setupTokenHash`, `sessionToken`, and any proof payloads.
2. **Public Shares Remain Strictly Isolated:**
   - `publicShares/{shareId}` is read-only to anonymous visitors, contains zero private customer fields (`email`, `mobile`, `ownerUid`, `orderId`, `paymentId`, `utrNumber`, `passwordHash`, `setupTokenHash`, `linkedFromUid`), and is **never mutated** by UID migration or account merges.
3. **Fail-Closed Verification on Render Restart:**
   - On startup, Express MUST treat `store.json` as a rebuildable cache, NOT the authoritative source of truth for `uidMigrations`, `setupTokenHashes`, `archivedMergedUsers`, or `adminAuditLogs`.
   - Before clearing any `pendingUidMigration`, the server already requires a fresh verified Super Admin Firebase ID token and independently verifies `0` remaining `oldUid` documents in Firestore REST (`orders`, `payments`, `surpriseProjects`).
4. **No `firebase-admin` / No Blaze Requirement:**
   - Express verifies ID tokens via Google Identity Toolkit / public certs (`verifyFirebaseIdTokenWithGoogle`) and performs privileged Firestore reads/writes using the authenticated Super Admin's short-lived ID token over Firestore REST (identical to Phase 6's `clear-pending-migration` verification).

---

## 4. Restart Recovery Flow (Render Free Cold Start)

1. Server boots with an empty or stale `data/db/store.json`.
2. **Public catalog hydration (already implemented):** hydrates `categories`, `packages`, `platformSettings/public` from Firestore REST.
3. **Admin hydration (on first verified Super Admin login):**
   - Admin authenticates via Google (verified email in `cboydehradun@gmail.com` / `technochilde@gmail.com`).
   - Using the Admin's short-lived ID token, pull active `uidMigrations` (`status != 'verified_complete'`), unredeemed/unexpired `setupTokenHashes`, `archivedMergedUsers` (`awaitingFirestoreVerification == true`), and recent `adminAuditLogs`.
   - Reconcile into in-memory state cleanly (never deleting Firestore records during hydration).
4. **Customer login (after restart):**
   - Primary path: Firebase Email/Password ID token verified by Express → profile/orders/payments/projects fetched directly from Firestore using the customer's own ID token.
   - Legacy synthetic-email accounts (only until migrated): look up `legacyAuthRecords/{uid}` if not in local cache (via server-side migration path when Admin approves/hydrates), and prompt upgrade to Firebase Email/Password.

---

## 5. Why `data/uploads/` Cannot Be Relied Upon on Render Free

Render Free provides **zero persistent local disk** across container restarts/redeploys. Mitigation options staying strictly on **$0 free tier**:
- **Tier 1 (Immediate, already active for proofs):** Compressed image data stored in private Firestore subcollection `payments/{paymentId}/proof/latest` (`<= 700 KB` compressed JPEG/WebP).
- **Tier 2 (Customer project photos):** Strict client-side compression (`max 1280px`, WebP/JPEG quality `0.72–0.78`, target `80–200 KB`/photo) stored in bounded chunked Firestore docs or customer-provided HTTPS URLs. Enforce per-project cap (`<= 12` photos) so total Firestore storage remains well below Spark limits.
- **Tier 3 (Optional future zero-cost object storage):** External free-tier object storage with signed upload URLs if photo volume ever approaches Spark's 1 GiB limit — requires no Blaze plan and keeps `mediaRegistry` in Firestore as the authoritative ownership index.

---

## 6. Firebase Spark Free-Tier Quota Analysis

Official Spark Free limits:
- **Document Reads:** 50,000 / day
- **Document Writes:** 20,000 / day
- **Document Deletes:** 20,000 / day
- **Stored Data:** 1 GiB total
- **Single Document Max Size:** 1 MiB (enforce app cap of `<= 750 KiB` for safety margin)

Projected usage per 100 customer orders/month (~3–4 orders/day):

| Operation | Estimated Daily Ops | % of Spark Limit |
| --- | --- | --- |
| `setupTokenHashes` create/redeem | ~10 writes, ~20 reads | < 0.1% |
| `uidMigrations` create/update/verify | ~5 writes, ~25 reads | < 0.1% |
| `archivedMergedUsers` snapshots | ~1 write, ~3 reads | < 0.02% |
| `adminAuditLogs` append-only | ~30 writes, ~100 reads (admin dashboard) | < 0.2% |
| `mediaRegistry` metadata | ~20 writes, ~80 reads | < 0.2% |
| Payment proofs (`~120 KB` avg compressed) | ~4 writes/day, ~14 MB/month | ~1.4% of 1 GiB / month |
| Project photos (8 photos × `120 KB` = `~960 KB`/order) | ~32 writes/day, ~96 MB/month | ~9.6% of 1 GiB / month |

### Quota Guardrails
- Always paginate queries (`limit(100)`, `startAfter(cursor)`) — never unbounded collection scans on customer routes.
- Cache public catalog (`categories`, `packages`, `platformSettings/public`) for 20s+ in memory on Express.
- Monitor Spark storage closely once total active orders cross ~500 (if storing full photos in Firestore); archive/prune rejected proof images after retention policy with Admin approval (without touching completed orders or `publicShares/{shareId}`).
- **Do NOT** store raw `activityLogs` diffs or large image blobs in `uidMigrations` or `archivedMergedUsers` documents.

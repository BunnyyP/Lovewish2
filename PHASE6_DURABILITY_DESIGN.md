# LoveWish — Phase 7B Spark-Compatible Durability & Quota Architecture

> **Status:** DESIGN & UNIFIED CANDIDATE ONLY — **NOT deployed**. No production Firestore writes, no Firebase billing changes, no `firebase-admin`.  
> **Unified Candidate Rules:** `PROPOSED_phase7b_unified.rules` (extends a verbatim copy of `firestore.rules` — **never deploy `PROPOSED_phase6_durability.rules`**, which is now deprecated).  
> **Authorized Super Admins:** `cboydehradun@gmail.com`, `technochilde@gmail.com`  
> **Firebase Database:** `ai-studio-392c9197-dd66-4d0a-9ed4-491bb37cc97d` (Project: `teak-evening-vw2pc`)

---

## 1. Key Corrections From Phase 7A Audit

1. **Removed `privateMedia/{mediaId}/chunks/{chunkId}` completely.** Firestore is a NoSQL document database, **not** an object-storage bucket. Storing chunked base64 files in Firestore violates cost/quota discipline and introduced cross-user chunk injection risk.
2. **Firebase Cloud Storage is NOT available on Spark Free (Dec 2026).** New `*.firebasestorage.app` buckets require the Blaze plan (legacy `*.appspot.com` Spark access deprecated late 2025/early 2026). `VITE_ENABLE_FIREBASE_STORAGE` remains disabled (`false`).
3. **Native Firebase Auth email flows replace custom setup-token dependency for real-email customers.** `sendPasswordResetEmail` and Firebase Email/Password linking/creation survive every Render restart natively without custom server-side token storage or `firebase-admin`.
4. **Honest Cold-Start Limitation for Legacy Synthetic Accounts (`@customer.lovewish.local`).** Because Express has no `firebase-admin` and no Admin ID token after a Render Free cold start, Express **cannot** read admin-only Firestore collections (`legacyAuthRecords`, `setupTokenHashes`) for unauthenticated customers until an Admin signs in. We do **not** open public Firestore read permissions to work around this. Existing synthetic accounts keep local compatibility until gradually upgraded to real Firebase Email/Password accounts.
5. **Hardened Media API (`server.ts`).** `GET /api/media/:filename` and `DELETE /api/media/:filename` now fail closed on missing ownership metadata, validate filenames strictly against path traversal, set `Cache-Control: private`, and refuse new non-proof disk uploads on Render (`RENDER === "true"`) with `503 DURABLE_STORAGE_UNAVAILABLE`.

---

## 2. Final Storage Matrix (Spark Free + Render Free)

| Asset / Record | Storage Provider | Survives Render Restart? | Access Isolation |
| --- | --- | --- | --- |
| `users`, `orders`, `payments`, `surpriseProjects`, `publicShares`, `categories`, `packages`, `platformSettings`, `activityLogs` | Cloud Firestore | **Yes** | Owner/Admin isolated; `publicShares` sanitized read-only |
| Payment proof screenshots (`<= 120 KB` compressed JPEG/WebP) | Cloud Firestore private subcollection `payments/{paymentId}/proof/latest` | **Yes** | Owner + Admin only (never public, never in `publicShares`) |
| Small customer photos (`<= 90 KB` binary, target `60 KB`, total `<= 400 KB`/project) | Compact inline WebP/JPEG data URL inside project/share doc | **Yes** (within doc & egress budget) | Follows owning project / intentionally published share |
| Videos & large audio (`> 150 KB`) | **External HTTPS URLs only** (YouTube unlisted, Google Drive, external CDN) | **Yes** | Never stored in Firestore or ephemeral Render disk |
| Legacy `/api/media/` files | Render Free ephemeral disk (read-only warning shown to Admin) | **NO** (clears on restart) | Fail-closed owner/admin only; **zero URLs silently deleted** |
| Real-email password setup/reset | Firebase Authentication (`sendPasswordResetEmail` / Email-Password SDK) | **Yes** | Managed directly by Firebase Auth; zero Express `passwordHash` |
| `uidMigrations`, `archivedMergedUsers`, `adminAuditLogs`, `linkedFromUids` | Cloud Firestore (in `PROPOSED_phase7b_unified.rules`) | **Yes** (Admin holds verified Google ID token) | Admin-only (`cboydehradun@gmail.com`, `technochilde@gmail.com`) |
| `mediaRegistry` (metadata only — **no file chunks**) | Cloud Firestore (in `PROPOSED_phase7b_unified.rules`) | **Yes** (metadata only) | Verified owner + Admin only (**anonymous writes blocked**) |
| `setupTokenHashes` & `legacyAuthRecords` | Temporary Admin-only bridge (shrinking synthetic cohort only) | **Partial** (requires Admin hydration after cold start) | Admin-only (`allow read, write: if isAdmin()`), zero plaintext secrets |

---

## 3. Verified Firebase Spark Free Quotas & Edition Caveat

> **IMPORTANT — Edition Confirmation Required:**  
> AI Studio-provisioned databases default to **Firestore Enterprise Edition** free tier, while manually created Firebase databases often use **Firestore Standard Edition**. **Confirm the exact edition of `ai-studio-392c9197-dd66-4d0a-9ed4-491bb37cc97d` in Firebase Console → Firestore → Usage/Settings before relying on write-unit numbers.**

| Quota Metric | Standard Edition (Spark Free) | Enterprise Edition (Spark Free) | Notes |
| --- | --- | --- | --- |
| **Free Databases / Project** | 1 | 1 | Additional databases require Blaze |
| **Stored Data** | 1 GiB total | 1 GiB total | Includes data + metadata + index overhead (NOT a media bucket) |
| **Reads** | 50,000 doc reads / day | 50,000 read units / day (4 KiB tranches) | Resets midnight Pacific |
| **Writes** | 20,000 doc writes / day | 40,000 write units / day (1 KiB tranches) | Updates bill full doc size `max(old, new)` |
| **Deletes** | 20,000 doc deletes / day | Included in Write Units | No TTL deletes on Spark |
| **Real-Time Updates** | Included in Reads | 50,000 update units / day (4 KiB) | One listener push per tranche |
| **Outbound Network Egress** | **10 GiB / month** | **10 GiB / month** | **First real bottleneck for media-heavy share links** |
| **Max Single Document Size** | 1 MiB (app safety cap: **900 KB**) | 1 MiB (app safety cap: **900 KB**) | Base64 adds **+33% overhead** (+ header/JSON bytes) |
| **PITR / Backups / TTL** | Unavailable (Blaze only) | Unavailable (Blaze only) | Export backups periodically via Admin UI |

*(Any quota detail for your specific project region/edition must be confirmed in Firebase Console; requests stop until reset when Spark limits are hit.)*

---

## 4. Realistic Operation Cost Estimates (Including +33% Base64 Overhead)

Assumptions: compact proof = `90 KB` binary (`~123 KB` base64); max proof = `120 KB` binary (`~164 KB` base64); max inline photo budget per project = `400 KB` binary (`~546 KB` base64).

| Workflow | Doc Ops (Standard) | Est. Units (Enterprise: 4 KiB R / 1 KiB W) | Est. Egress |
| --- | --- | --- | --- |
| **1 New Customer Signup** (`users/{uid}`) | 0–1 R, 1 W | ~1 RU, ~1 WU | < 1 KB |
| **1 Customer Order** (`orders` + `payments` + `proof/latest` @ 120 KB bin ≈ 164 KB b64) | 3–4 R, 3 W | ~4 RU, **~168 WU** | ~2 KB |
| **1 Payment Approval** (`payment` + `order` + `project` + `publicShare` + `activityLog`) | 4–6 R (incl. proof), 5 W | ~45 RU, **~15–45 WU** | ~165 KB |
| **1 Native Firebase Password Reset** (`sendPasswordResetEmail`) | **0 Firestore R/W** | **0 RU, 0 WU** | Managed by Firebase Auth |
| **1 Dashboard Load** (text/CDN vs 400 KB inline budget) | 4–10 R | ~10 RU (CDN) / **~140 RU (400 KB b64)** | ~10 KB / **~550 KB** |
| **1 UID Migration** (2 orders, 2 payments, 2 proofs @ 164 KB, 1 project, user, log) | 12–20 R, 9 W | ~105 RU, **~360–460 WU** | ~350 KB |
| **1 Public Share-Link Visit** (`GET publicShares/{shareId}` — CDN vs 400 KB inline budget) | 1 R, 0 W | **~2 RU (CDN)** / **~140 RU (400 KB b64)** | **~5 KB (CDN)** / **~550 KB** |

### Scaling Ceiling Under Spark Free
- **With external HTTPS media (`~5 KB` share doc):** ~25,000 share visits/day (50k RU) and **~2,000,000 visits/month** (10 GiB egress).
- **With full `400 KB` inline base64 budget (`~550 KB` share doc):** **~357 share visits/day** (50k RU) and **~19,000 visits/month** (10 GiB egress).
- **Never promise unlimited free media hosting.** For viral traffic or videos/galleries, customers should use external HTTPS links (or a future optional non-Blaze object host).

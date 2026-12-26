import express from "express";
import http from "http";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import {
  buildJsonLdForRoute,
  getRouteSeoMeta,
  normalizeSeoPathname,
  OG_IMAGE_PATH,
  SITEMAP_PUBLIC_PATHS,
} from "./src/utils/seo";
import {
  isRenderableCheckoutQrUrl,
  validateQrUrlForSave,
} from "./src/utils/upiQrValidation";

// Load Firebase client config (non-secret public config used for Identity Toolkit & public Firestore REST reads)
const FIREBASE_CONFIG_PATH = path.join(process.cwd(), "firebase-applet-config.json");
let FIREBASE_API_KEY = "";
let FIREBASE_PROJECT_ID = "";
let FIREBASE_DATABASE_ID = "(default)";
if (fs.existsSync(FIREBASE_CONFIG_PATH)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_PATH, "utf-8"));
    FIREBASE_API_KEY = parsed.apiKey || "";
    FIREBASE_PROJECT_ID = parsed.projectId || "";
    FIREBASE_DATABASE_ID = parsed.firestoreDatabaseId || "(default)";
  } catch {
    // Ignore parse error
  }
}

const ADMIN_OWNER_EMAIL = "cboydehradun@gmail.com";
const ADMIN_IDENTITIES: Record<string, { uid: string; email: string }> = {
  "cboydehradun@gmail.com": { uid: "admin_cboydehradun", email: "cboydehradun@gmail.com" },
  "technochilde@gmail.com": { uid: "admin_technochilde", email: "technochilde@gmail.com" },
};
const ADMIN_OWNER_EMAILS = Object.keys(ADMIN_IDENTITIES);

function resolveAdminIdentity(rawEmail?: string): { uid: string; email: string } | null {
  const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";
  if (!email) return null;
  return ADMIN_IDENTITIES[email] || null;
}

const SEED_BASELINE_ISO = "2025-01-01T00:00:00.000Z";

function toEpochMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

// =========================================================================
// CRYPTOGRAPHY & SESSION HELPERS (Zero hardcoded secrets, scrypt + HMAC)
// =========================================================================

let inMemoryHmacSecret: string | null = null;

function isValidSessionSecret(rawSecret: string): boolean {
  const secret = typeof rawSecret === "string" ? rawSecret.trim() : "";
  if (!secret) return false;
  // Reject trivial repeated characters / low-variety strings
  if (new Set(secret).size < 10) return false;
  // 64+ hex chars = >= 32 bytes
  if (/^[a-fA-F0-9]{64,}$/.test(secret)) {
    if (secret.length % 2 !== 0) return false;
    const decodedHex = Buffer.from(secret, "hex");
    return decodedHex.byteLength >= 32 && new Set(decodedHex).size >= 16;
  }
  // Base64 / base64url decoding to >= 32 bytes (43+ chars)
  if (/^[A-Za-z0-9+/=_-]{43,}$/.test(secret)) {
    try {
      const normalized = secret.replace(/-/g, "+").replace(/_/g, "/");
      const decoded = Buffer.from(normalized, "base64");
      if (decoded.byteLength >= 32 && new Set(decoded).size >= 16) return true;
    } catch {
      // fall through
    }
  }
  // High-variety raw UTF-8 secret >= 32 bytes
  const rawBytes = Buffer.from(secret, "utf-8");
  return rawBytes.byteLength >= 32 && new Set(secret).size >= 16;
}

function getOrCreateHmacSecret(_dbDir: string): string {
  const isProd = process.env.NODE_ENV === "production";
  const envSecret = typeof process.env.SESSION_SECRET === "string" ? process.env.SESSION_SECRET.trim() : "";

  if (envSecret) {
    if (isValidSessionSecret(envSecret)) {
      return envSecret;
    }
    console.error(
      "[LoveWish SECURITY] SESSION_SECRET does not meet the 32-byte cryptographic entropy requirement (e.g., 64 hex chars). Generating a fresh CSPRNG in-memory signing secret for this instance. Configure a valid 32-byte SESSION_SECRET in environment secrets for persistent sessions across restarts."
    );
  } else if (isProd) {
    console.error(
      "[LoveWish SECURITY] Production SESSION_SECRET is not set. Generating a fresh CSPRNG in-memory signing secret so the container can start safely; sessions will reset on container restarts until a 32-byte SESSION_SECRET is configured in environment secrets."
    );
  }

  if (!inMemoryHmacSecret) {
    inMemoryHmacSecret = crypto.randomBytes(32).toString("hex");
    if (!isProd && !envSecret) {
      console.warn(
        "[LoveWish] SESSION_SECRET is not set. Using an ephemeral in-memory signing secret (development only). Configure a 32-byte SESSION_SECRET for persistent sessions across restarts."
      );
    }
  }
  return inMemoryHmacSecret;
}

function validateStrongSiteLockPassphrase(raw: string): { valid: boolean; error?: string } {
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  if (trimmed.length < 12) {
    return {
      valid: false,
      error: "Site lock passphrase must be at least 12 characters long.",
    };
  }
  if (trimmed.length > 200) {
    return {
      valid: false,
      error: "Site lock passphrase must be 200 characters or fewer.",
    };
  }
  if (new Set(trimmed.toLowerCase()).size < 4) {
    return {
      valid: false,
      error: "Please choose a stronger passphrase with more varied characters.",
    };
  }
  const classes = [
    /[a-z]/.test(trimmed),
    /[A-Z]/.test(trimmed),
    /[0-9]/.test(trimmed),
    /[^a-zA-Z0-9]/.test(trimmed),
  ].filter(Boolean).length;
  if (classes < 2) {
    return {
      valid: false,
      error:
        "Please include at least two character types (for example, letters and numbers, or multiple words with spaces/symbols).",
    };
  }
  return { valid: true };
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, expectedHex] = storedHash.split(":");
  if (!salt || !expectedHex) return false;
  try {
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, "hex");
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

function generateTempPassword(length = 10): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = crypto.randomBytes(length);
  let out = "LW-";
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf-8");
  const bufB = Buffer.from(b, "utf-8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

interface TokenPayload {
  uid: string;
  email: string;
  role: "customer" | "super_admin";
  exp: number;
}

function signSessionToken(payload: Omit<TokenPayload, "exp">, secret: string, ttlSeconds = 7 * 24 * 3600): string {
  const fullPayload: TokenPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string, secret: string): TokenPayload | null {
  if (!token || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
  if (!timingSafeStringEqual(sig, expectedSig)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(encoded, "base64url").toString("utf-8")) as TokenPayload;
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
}

let cachedGoogleCerts: Record<string, string> | null = null;
let cachedGoogleCertsExpiresAt = 0;

async function getGoogleSecureTokenCerts(forceRefresh = false): Promise<Record<string, string> | null> {
  const nowMs = Date.now();
  if (!forceRefresh && cachedGoogleCerts && nowMs < cachedGoogleCertsExpiresAt) {
    return cachedGoogleCerts;
  }
  try {
    const resp = await fetch(
      "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com",
      { cache: "no-store", signal: AbortSignal.timeout(4000) }
    );
    if (!resp.ok) return null;
    const certs = (await resp.json()) as Record<string, string>;
    if (!certs || typeof certs !== "object") return null;
    const cc = resp.headers.get("cache-control") || "";
    const maxAgeMatch = cc.match(/max-age=(\d+)/i);
    const maxAgeSec = maxAgeMatch ? Math.min(Math.max(Number(maxAgeMatch[1]), 60), 21600) : 3600;
    cachedGoogleCerts = certs;
    cachedGoogleCertsExpiresAt = nowMs + maxAgeSec * 1000;
    return certs;
  } catch {
    return null;
  }
}

export function verifyFirebaseJwtClaimsAndSignature(
  idToken: string,
  certs: Record<string, string>,
  expectedProjectId: string,
  nowSec: number = Math.floor(Date.now() / 1000)
): {
  uid: string;
  email?: string;
  emailVerified: boolean;
  isAnonymous: boolean;
  aud: string;
  iss: string;
  exp: number;
  iat: number;
  authTime?: number;
} | null {
  if (typeof idToken !== "string" || idToken.length < 32 || idToken.length > 8192) return null;
  if (!expectedProjectId) return null;
  const parts = idToken.split(".");
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) return null;

  let header: any;
  let payload: any;
  try {
    header = JSON.parse(Buffer.from(headerB64, "base64url").toString("utf-8"));
    payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf-8"));
  } catch {
    return null;
  }

  if (!header || header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) {
    return null;
  }
  const certPem = certs[header.kid];
  if (!certPem || typeof certPem !== "string") return null;

  try {
    const verifier = crypto.createVerify("RSA-SHA256");
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const signatureValid = verifier.verify(certPem, Buffer.from(sigB64, "base64url"));
    if (!signatureValid) return null;
  } catch {
    return null;
  }

  const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`;
  if (!payload || typeof payload !== "object") return null;
  if (payload.aud !== expectedProjectId) return null;
  if (payload.iss !== expectedIssuer) return null;
  if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp) || payload.exp <= nowSec) return null;
  if (typeof payload.iat !== "number" || !Number.isFinite(payload.iat) || payload.iat > nowSec + 60) return null;
  if (
    payload.auth_time !== undefined &&
    (typeof payload.auth_time !== "number" || !Number.isFinite(payload.auth_time) || payload.auth_time > nowSec + 60)
  ) {
    return null;
  }
  if (typeof payload.sub !== "string" || payload.sub.length < 1 || payload.sub.length > 128) return null;

  return {
    uid: payload.sub,
    email: typeof payload.email === "string" ? payload.email.toLowerCase() : undefined,
    emailVerified: payload.email_verified === true,
    isAnonymous: payload?.firebase?.sign_in_provider === "anonymous",
    aud: payload.aud,
    iss: payload.iss,
    exp: payload.exp,
    iat: payload.iat,
    authTime: typeof payload.auth_time === "number" ? payload.auth_time : undefined,
  };
}

async function verifyFirebaseIdTokenWithGoogle(idToken: string): Promise<{
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName?: string;
} | null> {
  if (typeof idToken !== "string" || !idToken || !FIREBASE_API_KEY || !FIREBASE_PROJECT_ID) return null;
  try {
    // 1. Cryptographically verify JWT RS256 signature, aud, iss, exp, iat, auth_time, and sub locally
    let certs = await getGoogleSecureTokenCerts(false);
    let jwtClaims = certs ? verifyFirebaseJwtClaimsAndSignature(idToken, certs, FIREBASE_PROJECT_ID) : null;
    if (!jwtClaims && certs) {
      // Retry once in case Google rotated signing keys
      certs = await getGoogleSecureTokenCerts(true);
      jwtClaims = certs ? verifyFirebaseJwtClaimsAndSignature(idToken, certs, FIREBASE_PROJECT_ID) : null;
    }
    if (!jwtClaims) return null;

    // 2. Confirm token is not revoked/disabled via Identity Toolkit lookup
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_API_KEY)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(4000),
      }
    );
    if (!resp.ok) return null;
    const json = (await resp.json()) as any;
    const user = json?.users?.[0];
    if (!user || !user.localId || !user.email) return null;
    if (user.disabled === true) return null;
    // Cross-match UID and email between signed JWT and Google account lookup
    if (user.localId !== jwtClaims.uid) return null;
    const lookupEmail = String(user.email).toLowerCase();
    if (jwtClaims.email && jwtClaims.email !== lookupEmail) return null;

    return {
      uid: user.localId,
      email: lookupEmail,
      emailVerified: Boolean(user.emailVerified) && jwtClaims.emailVerified,
      displayName: user.displayName,
    };
  } catch {
    return null;
  }
}

/**
 * Verifies a Firebase ID token allowing anonymous sessions strictly for guest-order checkout,
 * status lookup, and pending payment-proof submission.
 * NEVER use this helper to authorize verified customer dashboards, customization, or admin routes.
 */
async function verifyFirebaseIdTokenAllowAnonymous(idToken: string): Promise<{
  uid: string;
  isAnonymous: boolean;
  email?: string;
  emailVerified: boolean;
  displayName?: string;
} | null> {
  if (typeof idToken !== "string" || !idToken || !FIREBASE_API_KEY || !FIREBASE_PROJECT_ID) return null;
  try {
    let certs = await getGoogleSecureTokenCerts(false);
    let jwtClaims = certs ? verifyFirebaseJwtClaimsAndSignature(idToken, certs, FIREBASE_PROJECT_ID) : null;
    if (!jwtClaims && certs) {
      certs = await getGoogleSecureTokenCerts(true);
      jwtClaims = certs ? verifyFirebaseJwtClaimsAndSignature(idToken, certs, FIREBASE_PROJECT_ID) : null;
    }
    if (!jwtClaims) return null;

    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_API_KEY)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(4000),
      }
    );
    if (!resp.ok) return null;
    const json = (await resp.json()) as any;
    const user = json?.users?.[0];
    if (!user || !user.localId || user.disabled === true || user.localId !== jwtClaims.uid) return null;
    const lookupEmail = typeof user.email === "string" && user.email ? user.email.toLowerCase() : undefined;
    if (!lookupEmail && !jwtClaims.isAnonymous) return null;
    if (jwtClaims.email && lookupEmail && jwtClaims.email !== lookupEmail) return null;

    return {
      uid: user.localId,
      isAnonymous: jwtClaims.isAnonymous,
      email: lookupEmail,
      emailVerified: Boolean(user.emailVerified) && jwtClaims.emailVerified,
      displayName: user.displayName,
    };
  } catch {
    return null;
  }
}

function parseFirestoreValue(val: any): any {
  if (!val || typeof val !== "object") return undefined;
  if ("nullValue" in val) return null;
  if ("booleanValue" in val) return Boolean(val.booleanValue);
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return Number(val.doubleValue);
  if ("timestampValue" in val) return String(val.timestampValue);
  if ("stringValue" in val) return String(val.stringValue);
  if ("arrayValue" in val) {
    const values = Array.isArray(val.arrayValue?.values) ? val.arrayValue.values : [];
    return values.map(parseFirestoreValue).filter((item: any) => item !== undefined);
  }
  if ("mapValue" in val) {
    const fields = val.mapValue?.fields || {};
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(fields)) {
      const parsed = parseFirestoreValue(v);
      if (parsed !== undefined) out[k] = parsed;
    }
    return out;
  }
  return undefined;
}

function parseFirestoreDocument(docJson: any): Record<string, any> | null {
  if (!docJson || typeof docJson !== "object" || !docJson.fields) return null;
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(docJson.fields)) {
    const parsed = parseFirestoreValue(v);
    if (parsed !== undefined) out[k] = parsed;
  }
  if (!out.updatedAt && docJson.updateTime) {
    out.updatedAt = String(docJson.updateTime);
  }
  if (!out.createdAt && docJson.createTime) {
    out.createdAt = String(docJson.createTime);
  }
  return out;
}

async function fetchPublicFirestoreDoc(
  collectionPath: string,
  docId: string
): Promise<{ status: number; data: Record<string, any> | null }> {
  if (!FIREBASE_PROJECT_ID || !FIREBASE_API_KEY) {
    return { status: 0, data: null };
  }
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      FIREBASE_PROJECT_ID
    )}/databases/${encodeURIComponent(FIREBASE_DATABASE_ID)}/documents/${collectionPath}/${encodeURIComponent(
      docId
    )}?key=${encodeURIComponent(FIREBASE_API_KEY)}`;
    const resp = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!resp.ok) {
      return { status: resp.status, data: null };
    }
    const json = await resp.json();
    return { status: 200, data: parseFirestoreDocument(json) };
  } catch {
    return { status: 0, data: null };
  }
}

async function fetchPublicFirestoreCollection(
  collectionPath: string
): Promise<Record<string, any>[] | null> {
  if (!FIREBASE_PROJECT_ID || !FIREBASE_API_KEY) return null;
  try {
    // Use structured runQuery so Firestore rules evaluate list access reliably
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      FIREBASE_PROJECT_ID
    )}/databases/${encodeURIComponent(
      FIREBASE_DATABASE_ID
    )}/documents:runQuery?key=${encodeURIComponent(FIREBASE_API_KEY)}`;
    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: collectionPath }],
          limit: 50,
        },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!resp.ok) return null;
    const rows = (await resp.json()) as any[];
    if (!Array.isArray(rows)) return [];
    return rows
      .map((row) => (row?.document ? parseFirestoreDocument(row.document) : null))
      .filter((d: Record<string, any> | null): d is Record<string, any> => Boolean(d));
  } catch {
    return null;
  }
}

async function fetchAuthenticatedFirestoreDoc(
  collectionPath: string,
  docId: string,
  idToken: string
): Promise<{ status: number; data: Record<string, any> | null }> {
  if (!FIREBASE_PROJECT_ID || !FIREBASE_API_KEY || !idToken) {
    return { status: 0, data: null };
  }
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      FIREBASE_PROJECT_ID
    )}/databases/${encodeURIComponent(FIREBASE_DATABASE_ID)}/documents/${collectionPath}/${encodeURIComponent(
      docId
    )}?key=${encodeURIComponent(FIREBASE_API_KEY)}`;
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!resp.ok) {
      return { status: resp.status, data: null };
    }
    const json = await resp.json();
    return { status: 200, data: parseFirestoreDocument(json) };
  } catch {
    return { status: 0, data: null };
  }
}

async function fetchCustomerScopedDocsFromFirestore(
  collectionPath: string,
  ownerField: string,
  uid: string,
  idToken: string
): Promise<Record<string, any>[] | null> {
  if (!FIREBASE_PROJECT_ID || !FIREBASE_API_KEY || !idToken || !uid) return null;
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      FIREBASE_PROJECT_ID
    )}/databases/${encodeURIComponent(
      FIREBASE_DATABASE_ID
    )}/documents:runQuery?key=${encodeURIComponent(FIREBASE_API_KEY)}`;
    const resp = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: collectionPath }],
          where: {
            fieldFilter: {
              field: { fieldPath: ownerField },
              op: "EQUAL",
              value: { stringValue: uid },
            },
          },
          limit: 50,
        },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) return null;
    const rows = (await resp.json()) as any[];
    if (!Array.isArray(rows)) return [];
    return rows
      .map((row) => (row?.document ? parseFirestoreDocument(row.document) : null))
      .filter((d: Record<string, any> | null): d is Record<string, any> => Boolean(d));
  } catch {
    return null;
  }
}

const CUSTOMER_COOKIE_NAME = "lw_customer_session";
const ADMIN_COOKIE_NAME = "lw_admin_session";
const CUSTOMIZER_COOKIE_NAME = "lw_customizer_session";
const SURPRISE_UNLOCK_COOKIE_NAME = "lw_surprise_unlock";

interface CustomizerGrantPayload {
  uid: string;
  projectId: string;
  exp: number;
}

interface SurpriseUnlockPayload {
  shareId: string;
  projectId: string;
  exp: number;
}

function signCustomizerToken(uid: string, projectId: string, secret: string, ttlSeconds = 2 * 3600): string {
  const payload: CustomizerGrantPayload = {
    uid,
    projectId,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(`cust:${encoded}`).digest("base64url");
  return `${encoded}.${sig}`;
}

function verifyCustomizerToken(
  token: string,
  expectedUid: string,
  expectedProjectId: string,
  secret: string
): boolean {
  if (!token || !token.includes(".")) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", secret).update(`cust:${encoded}`).digest("base64url");
  if (!timingSafeStringEqual(sig, expectedSig)) return false;
  try {
    const decoded = JSON.parse(Buffer.from(encoded, "base64url").toString("utf-8")) as CustomizerGrantPayload;
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) return false;
    return decoded.uid === expectedUid && decoded.projectId === expectedProjectId;
  } catch {
    return false;
  }
}

function signSurpriseUnlockToken(
  shareId: string,
  projectId: string,
  secret: string,
  ttlSeconds = 12 * 3600
): string {
  const payload: SurpriseUnlockPayload = {
    shareId,
    projectId,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(`unlock:${encoded}`).digest("base64url");
  return `${encoded}.${sig}`;
}

function verifySurpriseUnlockToken(
  token: string,
  expectedShareId: string,
  expectedProjectId: string,
  secret: string
): boolean {
  if (!token || !token.includes(".")) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", secret).update(`unlock:${encoded}`).digest("base64url");
  if (!timingSafeStringEqual(sig, expectedSig)) return false;
  try {
    const decoded = JSON.parse(Buffer.from(encoded, "base64url").toString("utf-8")) as SurpriseUnlockPayload;
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) return false;
    return decoded.shareId === expectedShareId && decoded.projectId === expectedProjectId;
  } catch {
    return false;
  }
}

function setSurpriseUnlockCookie(res: express.Response, token: string) {
  res.append(
    "Set-Cookie",
    `${SURPRISE_UNLOCK_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${12 * 3600}`
  );
}

function isProjectSiteLocked(project: any): boolean {
  return Boolean(project?.config?.siteLockEnabled === true);
}

function hasSiteLockPasswordConfigured(project: any): boolean {
  if (!project) return false;
  if (typeof project.siteLockPasswordHash === "string" && project.siteLockPasswordHash.trim().length > 0) {
    return true;
  }
  const legacy = project.config?.siteLockPassword;
  return typeof legacy === "string" && legacy.trim().length > 0;
}

function isProjectCustomizationLocked(project: any): boolean {
  if (!project) return false;
  if (typeof project.customizationPasswordHash === "string" && project.customizationPasswordHash.includes(":")) {
    return true;
  }
  const legacy = project.config?.customizationPassword;
  return typeof legacy === "string" && legacy.trim().length > 0;
}

function sanitizeLockedProjectConfig(config: any) {
  const safe = config && typeof config === "object" ? config : {};
  return {
    recipientName: typeof safe.recipientName === "string" ? safe.recipientName : "",
    senderName: "",
    occasionTitle: typeof safe.occasionTitle === "string" ? safe.occasionTitle : "Private Surprise",
    occasionCategory: typeof safe.occasionCategory === "string" ? safe.occasionCategory : "birthday",
    occasionHeadlinePrefix:
      typeof safe.occasionHeadlinePrefix === "string" ? safe.occasionHeadlinePrefix : "",
    theme: typeof safe.theme === "string" ? safe.theme : "rose",
    birthdayDate: "",
    relationshipStartDate: "",
    siteLockEnabled: true,
    siteLockPassword: "",
    customizationPassword: "",
    showCakeSection: false,
    heroSubheadline: "",
    heroQuote: "",
    loveLetterTitle: "",
    loveLetterSalutation: "",
    loveLetterParagraphs: [],
    loveLetterSignoff: "",
    polaroids: [],
    reasons: [],
    coupons: [],
    timeline: [],
    promises: [],
    mediaLibrary: [],
    savedWishesHistory: [],
    sealedWishesHistory: [],
    sealedWish: "",
    sealedWishDate: "",
    celebrationVideoUrl: "",
    surpriseBoxMediaUrl: "",
    musicAudioUrl: "",
    introMusicAudioUrl: "",
  };
}

function sanitizeProjectForOwner(project: any) {
  if (!project || typeof project !== "object") return project;
  const hasCustomizationPassword = isProjectCustomizationLocked(project);
  const hasSiteLockPassword = hasSiteLockPasswordConfigured(project);
  const {
    customizationPasswordHash: _custHash,
    siteLockPasswordHash: _lockHash,
    ...rest
  } = project;
  const config =
    project.config && typeof project.config === "object"
      ? {
          ...project.config,
          siteLockPassword: "",
          customizationPassword: "",
        }
      : project.config;
  return {
    ...rest,
    hasCustomizationPassword,
    hasSiteLockPassword,
    config,
  };
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) {
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

function setSessionCookie(res: express.Response, name: string, token: string) {
  const maxAge = 7 * 24 * 3600;
  res.append(
    "Set-Cookie",
    `${name}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAge}`
  );
}

function clearSessionCookie(res: express.Response, name: string) {
  res.append(
    "Set-Cookie",
    `${name}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`
  );
}

function sanitizeProjectConfigForRecipient(config: any) {
  if (!config || typeof config !== "object") return config;
  const { siteLockPassword: _lockPw, customizationPassword: _custPw, mediaLibrary: _ml, ...rest } = config;
  return {
    ...rest,
    siteLockPassword: "",
    customizationPassword: "",
    mediaLibrary: [],
  };
}

function sanitizeSafeUrl(url: unknown): string {
  if (typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("vbscript:") ||
    lower.startsWith("data:text/html") ||
    lower.startsWith("data:image/svg+xml")
  ) {
    return "";
  }
  if (
    trimmed.startsWith("/api/media/") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    lower.startsWith("data:image/") ||
    lower.startsWith("data:audio/") ||
    lower.startsWith("data:video/") ||
    trimmed.startsWith("default:")
  ) {
    return trimmed;
  }
  return "";
}

function isPaidStatus(status?: string | null): boolean {
  const s = String(status || "").trim().toLowerCase();
  return s === "paid" || s === "verified";
}

function isSafeQrImageUrlServer(url: unknown): string {
  if (typeof url !== "string") return "";
  const trimmed = url.trim();
  return isRenderableCheckoutQrUrl(trimmed) ? trimmed : "";
}

function sanitizeConfigUrlsDeep(value: any, keyName = ""): any {
  if (typeof value === "string") {
    if (/(url|src|href|link)$/i.test(keyName)) {
      return value.trim() ? sanitizeSafeUrl(value) : "";
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeConfigUrlsDeep(item, keyName));
  }
  if (value && typeof value === "object") {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = sanitizeConfigUrlsDeep(v, k);
    }
    return out;
  }
  return value;
}

function sanitizeText(val: unknown, maxLen = 200): string {
  if (typeof val !== "string") return "";
  return val.trim().slice(0, maxLen);
}

// =========================================================================
// CANONICAL 4-CATEGORY & 4-EXCLUSIVE-THEME LOCK (Server-Safe, zero .jpg imports)
// =========================================================================

const CANONICAL_SLUGS = ["birthday", "valentine", "marriage-anniversary", "proposal"] as const;
type CanonicalSlug = (typeof CANONICAL_SLUGS)[number];

const CANONICAL_THEME_BY_SLUG: Record<CanonicalSlug, string> = {
  birthday: "celebration-experience",
  valentine: "eternal-love-letter",
  "marriage-anniversary": "our-forever-story",
  proposal: "the-big-question",
};

const EXCLUSIVE_THEME_IDS = [
  "celebration-experience",
  "eternal-love-letter",
  "our-forever-story",
  "the-big-question",
];

function buildServerExperienceDefaults(
  categorySlug: string,
  recipient: string,
  sender: string,
  occasionDate: string
) {
  if (categorySlug === "birthday") {
    return {
      cakeFlavor: "strawberry-cream",
      candleCount: 5,
      birthdayCountdownIso: new Date(Date.now() + 86400000).toISOString().slice(0, 16),
      birthdayAgeOrMilestone: "Another Radiant Year",
      giftBoxSurpriseNote: `Happy Birthday ${recipient}! Inside this box lives all the wishes I made for your brightest year yet. With love, ${sender}.`,
      wishBalloonMessages: [
        "Endless laughter that echoes all year",
        "Every dream you quietly hold comes true",
        "Slow cozy mornings & spontaneous adventures",
        "A lifetime of feeling deeply celebrated",
        "Health, radiance, and pure magic every day",
      ],
      fireworksColorScheme: "pastel-party",
    };
  }
  if (categorySlug === "valentine") {
    return {
      loveLetterSubtitle: `Sealed in deep burgundy velvet & delivered with endless love from ${sender}`,
      letterHeading: `My Dearest ${recipient},`,
      letterPaperTone: "ivory-cotton",
      reasonsDisplayStyle: "rose-bouquet",
      loveLetterEffectMode: "rose-petals",
      loveLetterGalleryStyle: "polaroid-grid",
      songTitle: "Our Favorite Love Song",
      songArtist: `${sender} & ${recipient}`,
      songArtworkUrl: "default:roses",
      storyPages: [
        {
          id: "sp1",
          chapterLabel: "Chapter I",
          title: "The Spark That Started Everything",
          body: "I still remember the quiet nervous butterflies before our very first long conversation—and how effortless it felt minutes later.",
          imageUrl: "default:cafe",
        },
        {
          id: "sp2",
          chapterLabel: "Chapter II",
          title: "Starlit Talks & Shared Secrets",
          body: "Somewhere between midnight playlists and whispered laughter, you became the person my heart reaches for first.",
          imageUrl: "default:stargazing",
        },
        {
          id: "sp3",
          chapterLabel: "Chapter III",
          title: "Today & Every Tomorrow",
          body: "Every ordinary afternoon feels sacred simply because I get to walk through life beside you.",
          imageUrl: "default:roadtrip",
        },
      ],
      places: [
        {
          id: "pl1",
          name: "Where We First Met",
          countryOrArea: "Our Favorite Corner",
          date: "Chapter One",
          description: "The exact spot time slowed down and my heart recognized you.",
          imageUrl: "default:cafe",
          lat: 19.076,
          lng: 72.877,
        },
        {
          id: "pl2",
          name: "Our Midnight Sky Overlook",
          countryOrArea: "Under the Stars",
          date: "Endless Talks",
          description: "Hours felt like seconds watching city lights blur beside you.",
          imageUrl: "default:stargazing",
          lat: 12.9716,
          lng: 77.5946,
        },
      ],
      dreams: [
        {
          id: "dr1",
          title: "Watch Sunrise Over Quiet Mountains",
          destination: "Himalayan Ridge",
          timeframe: "This Year",
          category: "travel",
          description: "Wrapped in one warm shawl with steaming coffee for two.",
          imageUrl: "default:roadtrip",
          achieved: false,
        },
        {
          id: "dr2",
          title: "Build Our Cozy Sunday Rituals",
          destination: "Home Together",
          timeframe: "Forever",
          category: "home",
          description: "Slow playlists, handwritten notes on the fridge, and endless hugs.",
          imageUrl: "default:roses",
          achieved: true,
        },
      ],
      loveLetterEnabledSections: {
        letter: true,
        reasons: true,
        story: true,
        photos: true,
        dateCounter: true,
        places: true,
        dreams: true,
        song: true,
        finale: true,
      },
    };
  }
  if (categorySlug === "marriage-anniversary") {
    const monograms = `${(sender[0] || "M").toUpperCase()} & ${(recipient[0] || "A").toUpperCase()}`;
    return {
      weddingDate: occasionDate,
      anniversaryNumber: "Happy Anniversary",
      coupleMonogram: monograms,
      firstMeetingDate: "Where It All Started",
      firstMeetingLocation: "A Serendipitous Afternoon",
      firstMeetingStory:
        "Before wedding bands and shared homes, there was one quiet moment when our eyes met and everything quietly shifted into place.",
      journeyTimeline: [
        {
          id: "jt1",
          date: "Chapter 01",
          milestoneStage: "First Meeting",
          title: "The Day Our Paths Crossed",
          location: "Corner Cafe",
          description: "Neither of us knew that a simple hello was the first line of our forever story.",
          imageUrl: "default:cafe",
        },
        {
          id: "jt2",
          date: "Chapter 02",
          milestoneStage: "Falling In Love",
          title: "Late Night Talks Under The Stars",
          location: "Under Open Skies",
          description: "We realized home was never an address—it was sitting beside one another.",
          imageUrl: "default:stargazing",
        },
        {
          id: "jt3",
          date: occasionDate,
          milestoneStage: "Our Wedding Day",
          title: 'The Day We Said "I Do"',
          location: "Surrounded By Love",
          description: "Two families, timeless vows, and the beginning of our marriage.",
          imageUrl: "default:roses",
        },
        {
          id: "jt4",
          date: "Present Day",
          milestoneStage: "Growing Deeper",
          title: "Still Choosing You Every Single Day",
          location: "Our Home",
          description: "Every season together has made our love steadier, warmer, and richer.",
          imageUrl: "default:roadtrip",
        },
      ],
      futureTogetherTitle: "Our Next Chapters Ahead",
      futureTogetherVision:
        "More quiet Sunday mornings, silver anniversaries, golden road trips, and growing gentler and prouder together with every passing decade.",
      anniversarySongTitle: "Our Wedding Waltz",
      anniversarySongArtist: `${sender} & ${recipient}`,
      eternityClosingQuote: `Today, tomorrow, and through every anniversary yet to come — forever yours, ${sender}.`,
    };
  }
  if (categorySlug === "proposal") {
    return {
      mysteryHints: [
        `Step close, ${recipient}… I built a quiet corner of the night sky just for the two of us.`,
        "Every photograph, every late-night call, and every heartbeat brought me right here.",
        "Take a deep breath and unlock what my heart has waited so long to ask you.",
      ],
      ringBoxStyle: "velvet-burgundy",
      proposalQuestion: `Will You Marry Me, ${recipient}?`,
      yesCelebrationTitle: "You Said YES! 💍✨",
      yesCelebrationMessage: `Every star in tonight’s sky belongs to us, ${recipient}. Thank you for choosing forever with me—our greatest adventure begins right now.`,
      noGentleResponses: [
        "Take all the time you need—would you like to re-read our memories together first?",
        "My heart is patient for you. Whenever you’re ready, look at the stars beside me.",
        "I will always treasure you and honor your pace, today and always.",
      ],
      proposalCountdownIso: new Date(Date.now() + 3600000).toISOString(),
      proposalAnswered: null,
      proposalSongTitle: "Under The Stars For Two",
      proposalSongArtist: `${sender} for ${recipient}`,
    };
  }
  return {};
}

function buildInitialServerConfig(params: {
  categorySlug: string;
  recipientName: string;
  senderName: string;
  occasionDate?: string;
  relationshipNote?: string;
}) {
  const recipient = params.recipientName || "My Sweetheart";
  const sender = params.senderName || "Your Favorite Person";
  const occasionDate = params.occasionDate || new Date().toISOString().split("T")[0];

  const presets: Record<string, any> = {
    birthday: {
      occasionTitle: "Birthday Surprise",
      occasionBadge: "A Little Something, For You",
      occasionHeadlinePrefix: "Happy Birthday,",
      occasionSubheadline: "Today the world celebrates the light, warmth, and joy you bring into every room.",
      occasionButtonLabel: "Draw & Open Card",
      occasionCeremonyTitle: "make a wish…",
      occasionCeremonySubtitle: "Draw back the Cupid bow to bloom the heart tree, then blow out the candles and celebrate.",
      occasionBannerText: "HAPPY♥BIRTHDAY",
      occasionVoucherLabel: "Birthday Treat Vouchers",
      occasionVowLabel: "My Birthday Wish For You:",
      occasionFooterQuote: "Here’s to a year that blooms.",
      theme: CANONICAL_THEME_BY_SLUG.birthday,
      showCakeSection: true,
      loveLetterTitle: "To the one who makes every year brighter,",
      loveLetterBody: params.relationshipNote?.trim()
        ? `Happy Birthday, ${recipient}!\n\n${params.relationshipNote.trim()}\n\nMay this new year bring you gentle mornings, wild laughter, unforgettable adventures, and everything your heart has quietly wished for.\n\nFrom ${sender}.`
        : `Happy Birthday, ${recipient}!\n\nToday is all about celebrating the wonderful, radiant soul you are and every unforgettable memory we share together.\n\nMake the biggest wish as you blow out your candles—because this next chapter is going to shine brighter than ever.\n\nWith endless love,\n${sender}`,
      finaleMessageTitle: "Happy Birthday",
      finaleMessageBody: "Here’s to a year that blooms with joy, soft mornings, and every dream worth celebrating.",
      finalePromise: "Wishing you a year filled with warmth, light, and unforgettable moments.",
    },
    valentine: {
      occasionTitle: "Valentine's Day Surprise",
      occasionBadge: "Eternal Love Letter",
      occasionHeadlinePrefix: "Happy Valentine's Day,",
      occasionSubheadline: "Every heartbeat, every whispered wish, and every dream belongs to you.",
      occasionButtonLabel: "Send Valentine Kisses",
      occasionCeremonyTitle: "Make Our Valentine Wish",
      occasionCeremonySubtitle: "Break the wax seal, read the letter from my heart, and wander through our story.",
      occasionBannerText: "BE♥MY♥VALENTINE",
      occasionVoucherLabel: "Romantic Date Coupons",
      occasionVowLabel: "My Valentine's Promise:",
      occasionFooterQuote: "You are my favorite love story, today and every Valentine to come.",
      theme: CANONICAL_THEME_BY_SLUG.valentine,
      showCakeSection: true,
      loveLetterTitle: "My Dearest Valentine,",
      loveLetterBody: `Loving you is the sweetest thing my heart has ever known, ${recipient}. Out of all the souls in the universe, my heart chose you. ❤️🌹`,
      finaleMessageTitle: "You Are My Forever Valentine",
      finaleMessageBody: "No bouquet of roses could ever measure up to the joy you bring into my life.",
      finalePromise: "I promise to keep wooing you, holding you close under the stars, and loving you endlessly. ❤️",
    },
    "marriage-anniversary": {
      occasionTitle: "Marriage Anniversary Surprise",
      occasionBadge: "Our Forever Story",
      occasionHeadlinePrefix: "Happy Anniversary,",
      occasionSubheadline: "Another year of marriage, shared laughter, and growing deeper in love.",
      occasionButtonLabel: "Celebrate Our Journey",
      occasionCeremonyTitle: "Our Forever Story",
      occasionCeremonySubtitle: "Walk through every milestone from the day we met to the vows we keep choosing.",
      occasionBannerText: "HAPPY♥ANNIVERSARY",
      occasionVoucherLabel: "Marriage Love Vouchers",
      occasionVowLabel: "My Anniversary Vow:",
      occasionFooterQuote: "Growing older beside you is the greatest blessing of my life.",
      theme: CANONICAL_THEME_BY_SLUG["marriage-anniversary"],
      showCakeSection: false,
      loveLetterTitle: "To My Beloved Spouse & Forever Partner,",
      loveLetterBody: `Looking back at the day we said "I do," ${recipient}, thank you for every shared laugh and quiet smile. Happy Marriage Anniversary! 💍✨`,
      finaleMessageTitle: "Still Choosing You Every Morning",
      finaleMessageBody: "Through every season, our bond has grown stronger, kinder, and more radiant.",
      finalePromise: "I promise to keep honoring our vows and loving you endlessly through every anniversary to come. 🥂❤️",
    },
    proposal: {
      occasionTitle: "Proposal Surprise",
      occasionBadge: "The Big Question",
      occasionHeadlinePrefix: "My Heart Has A Question,",
      occasionSubheadline: "Take a journey through everything you mean to me before opening the velvet ring box.",
      occasionButtonLabel: "Open Next Chapter",
      occasionCeremonyTitle: "Will You Marry Me?",
      occasionCeremonySubtitle: "Unlock the velvet engagement box beneath our stars.",
      occasionBannerText: "WILL♥YOU♥MARRY♥ME",
      occasionVoucherLabel: "Forever Promises",
      occasionVowLabel: "My Forever Question & Vow:",
      occasionFooterQuote: "My heart knew it was you from the very beginning.",
      theme: CANONICAL_THEME_BY_SLUG.proposal,
      showCakeSection: false,
      loveLetterTitle: "Read This Slowly With All My Heart,",
      loveLetterBody: `${recipient}, when I picture my future—every sunrise and quiet Sunday—I only ever see you standing beside me. Scroll to the end when you are ready... 💍✨`,
      finaleMessageTitle: "Will You Marry Me?",
      finaleMessageBody: "Every path I walked led me straight to you. I want to build a lifetime of laughter and love beside you.",
      finalePromise: "I promise to love you fiercely, stand beside you always, and cherish you forever. 💍❤️",
    },
  };

  const normalizedSlug = (CANONICAL_SLUGS as readonly string[]).includes(params.categorySlug)
    ? params.categorySlug
    : "birthday";
  const p = presets[normalizedSlug] || presets.birthday;
  const noteSuffix = params.relationshipNote ? `\n\n${params.relationshipNote}` : "";

  return {
    occasionCategory: normalizedSlug,
    occasionTitle: p.occasionTitle,
    occasionBadge: p.occasionBadge,
    occasionHeadlinePrefix: p.occasionHeadlinePrefix,
    occasionSubheadline: p.occasionSubheadline,
    occasionButtonLabel: p.occasionButtonLabel,
    occasionCeremonyTitle: p.occasionCeremonyTitle,
    occasionCeremonySubtitle: p.occasionCeremonySubtitle,
    occasionBannerText: p.occasionBannerText,
    occasionVoucherLabel: p.occasionVoucherLabel,
    occasionVowLabel: p.occasionVowLabel,
    occasionFooterQuote: p.occasionFooterQuote,
    showCakeSection: p.showCakeSection,
    siteLockEnabled: false,
    siteLockPassword: "",
    recipientName: recipient,
    recipientNickname: "My Favorite Soul ✨",
    senderName: sender,
    birthdayDate: occasionDate,
    relationshipStartDate: "2022-06-14",
    customizationPassword: "",
    theme: p.theme,
    viewMode: normalizedSlug === "birthday" ? "storybook" : "scroll",
    loveLetterTitle: p.loveLetterTitle,
    loveLetterBody: `${p.loveLetterBody}${noteSuffix}`,
    secretWishPrompt: "Close your eyes, make a heartfelt wish, and seal it here...",
    finaleMessageTitle: p.finaleMessageTitle,
    finaleMessageBody: p.finaleMessageBody,
    finalePromise: p.finalePromise,
    polaroids: [
      {
        id: "p1",
        url: "default:cafe",
        caption: "Where our favorite memories began ☕💫",
        date: "Sweet Beginning",
        location: "Little Corner Cafe",
        noteOnBack: "The second you smiled, I felt like I had found my favorite place in the world.",
      },
      {
        id: "p2",
        url: "default:stargazing",
        caption: "Stargazing & late night talks 🌌",
        date: "Starlit Night",
        location: "Under the open sky",
        noteOnBack: "We talked for hours about everything and nothing, and I never wanted the night to end.",
      },
      {
        id: "p3",
        url: "default:roadtrip",
        caption: "Golden hour drive together 🌅",
        date: "Golden Memories",
        location: "Open road",
        noteOnBack: "Singing our favorite songs with the windows down—pure magic in one frame.",
      },
      {
        id: "p4",
        url: "default:roses",
        caption: "Always worth celebrating 🌹❤️",
        date: occasionDate,
        location: "In my heart",
        noteOnBack: "Every single moment beside you is a treasure I hold close.",
      },
    ],
    reasons: [
      { id: "r1", title: "Your Contagious Smile", message: "The effortless way your whole face lights up whenever you get excited.", icon: "Heart" },
      { id: "r2", title: "How Safe You Make Me Feel", message: "Just hearing your voice melts away all the noise in the world.", icon: "ShieldHeart" },
      { id: "r3", title: "Your Kind & Gentle Heart", message: "The warmth you show every day inspires me more than words can express.", icon: "Sparkles" },
      { id: "r4", title: "Our Inside Jokes", message: "We can exchange one look across a room and immediately burst out laughing.", icon: "Smile" },
      { id: "r5", title: "Your Warmest Hugs", message: "The kind of hugs where you squeeze a little tighter before letting go.", icon: "Flame" },
      { id: "r6", title: "The Way You Love Me", message: "Patiently, genuinely, and with all your heart. I never take it for granted.", icon: "Crown" },
    ],
    coupons: [
      { id: "c1", title: "Unlimited Free Hugs & Cuddles", description: "Redeemable anytime for endless warm hugs and cozy comfort.", icon: "Heart", redeemed: false, code: "LOVE-CUDDLE-99" },
      { id: "c2", title: "Midnight Sweet Treat Run", description: "Your choice of dessert or snack delivered with love.", icon: "IceCream", redeemed: false, code: "SWEET-TREAT-01" },
      { id: "c3", title: "Movie Night — Your Pick", description: "You choose the movie, grab the blanket, and snacks are on me.", icon: "Film", redeemed: false, code: "CINEMA-PASS-22" },
      { id: "c4", title: "1-Hour Relaxation & Massage", description: "A calm pampering session with soothing music.", icon: "Sparkles", redeemed: false, code: "VIP-RELAX-77" },
      { id: "c5", title: "Candlelight Dinner Date", description: "Our table for two is yours to schedule anytime.", icon: "Award", redeemed: false, code: "DINNER-VIP-08" },
      { id: "c6", title: "Breakfast in Bed Deluxe", description: "Warm coffee or tea and your favorite breakfast served right to you.", icon: "Coffee", redeemed: false, code: "MORNING-LOVE-10" },
    ],
    bgMusicEnabled: true,
    bgMusicAutoPlay: true,
    musicType: "synth",
    musicYoutubeUrl: "",
    musicAudioUrl: "",
    musicAudioName: "",
    bgMusicStartTime: 0,
    bgMusicEndTime: 0,
    bgMusicDuration: 0,
    bgMusicLoop: true,
    introMusicEnabled: true,
    introMusicType: "happy_birthday_chime",
    introMusicStartTime: 0,
    introMusicEndTime: 6,
    introMusicDuration: 6,
    introMusicAutoPlayDelay: 0,
    introMusicAutoMute: true,
    introMusicAudioUrl: "",
    introMusicAudioName: "",
    introMusicYoutubeUrl: "",
    celebrationVideoType: "default",
    celebrationVideoUrl: "",
    celebrationVideoName: "",
    celebrationVideoAutoplay: true,
    celebrationVideoDuration: 15,
    surpriseBoxMediaType: "image",
    surpriseBoxMediaUrl: "default:roses",
    surpriseBoxMediaName: "Romantic Keepsake",
    surpriseBoxMediaCaption: `You are the greatest treasure in my life, ${recipient}. ❤️✨`,
    surpriseBoxYoutubeUrl: "",
    surpriseBoxAutoplayVideo: true,
    sealedWish: "",
    sealedWishDate: "",
    sealedWishesHistory: [],
    mediaLibrary: [],
    experience: buildServerExperienceDefaults(normalizedSlug, recipient, sender, occasionDate),
    customizationVersion: 1,
  };
}

function getConfigCustomizationVersion(cfg: any): number {
  const v = Number(cfg?.customizationVersion);
  return Number.isFinite(v) && v >= 1 ? Math.floor(v) : 1;
}

function isIncomingProjectNewer(existing: any, incoming: any): boolean {
  const existingVer = getConfigCustomizationVersion(existing?.config);
  const incomingVer = getConfigCustomizationVersion(incoming?.config);
  if (incomingVer !== existingVer) {
    return incomingVer > existingVer;
  }
  return toEpochMs(incoming?.updatedAt) > toEpochMs(existing?.updatedAt);
}

// =========================================================================
// PERSISTENT DATABASE STORE (data/db/store.json)
// =========================================================================

interface StoreData {
  adminPasscodeHash: string | null;
  admins: Array<{ uid: string; email: string; name: string; role: "super_admin"; createdAt: string }>;
  users: Array<{
    uid: string;
    email: string;
    fullName: string;
    mobile?: string;
    role: "customer" | "super_admin";
    status: "pending" | "active" | "suspended" | "deactivated";
    passwordHash?: string;
    linkedFromUids?: string[];
    linkedAt?: string;
    pendingUidMigration?: {
      oldUid: string;
      newUid: string;
      verifiedEmail: string;
      requestedAt: string;
      source: "setup" | "exchange" | "link" | "admin_merge";
      firestoreVerified?: boolean;
      lastError?: string;
    };
    createdAt: string;
    updatedAt: string;
  }>;
  categories: any[];
  packages: any[];
  orders: any[];
  payments: any[];
  surpriseProjects: any[];
  platformSettings: any;
  activityLogs: any[];
  setupTokens: Record<
    string,
    { uid: string; orderCode?: string; purpose?: "setup" | "reset"; expiresAt: number }
  >;
  mediaOwners: Record<string, string>; // filename -> ownerUid
  privateMedia: Record<string, { ownerUid: string; orderId?: string }>; // payment proof screenshots gated by auth/order token
  archivedMergedUsers?: Record<
    string,
    {
      snapshot: StoreData["users"][number];
      mergedIntoUid: string;
      mergedAt: string;
      awaitingFirestoreVerification: boolean;
      firestoreVerifiedAt?: string;
      source: "link_guest" | "duplicate_merge";
    }
  >;
}

function createInitialSeedStore(): StoreData {
  const baseline = SEED_BASELINE_ISO;
  return {
    adminPasscodeHash: null,
    admins: [
      {
        uid: "admin_cboydehradun",
        email: "cboydehradun@gmail.com",
        name: "Platform Owner",
        role: "super_admin",
        createdAt: baseline,
      },
      {
        uid: "admin_technochilde",
        email: "technochilde@gmail.com",
        name: "Platform Owner",
        role: "super_admin",
        createdAt: baseline,
      },
    ],
    users: [],
    categories: [
      {
        id: "cat_birthday",
        slug: "birthday",
        name: "Birthday Surprise",
        tagline: "4-act Cupid bow & blossom tree film + full interactive birthday party",
        description: "Blossom & Celebration Experience — draw the Cupid bow to bloom a golden heart-shaped blossom tree, then celebrate with an interactive blow-out candle cake, wish balloons, gift box, heartfelt letter, photo booth & vouchers.",
        icon: "Cake",
        basePrice: 499,
        defaultTheme: "celebration-experience",
        isActive: true,
        sortOrder: 1,
        features: [
          "4-Act Cupid Bow, Rose Flood & Heart Blossom Tree Film",
          "Interactive 4-Flavor Cake & Microphone Candle Blowing",
          "Poppable Wish Balloons, Gift Box & Personal Birthday Letter",
          "Photo Gallery, Photo Booth Strips, Voice Note & Vouchers",
        ],
        updatedAt: baseline,
      },
      {
        id: "cat_valentine",
        slug: "valentine",
        name: "Valentine's Day Surprise",
        tagline: "Deep burgundy stationery, wax seal ritual & luxury love letter",
        description: "Eternal Love Letter — 3D wax-sealed envelope, handwritten love letter, interactive flower bouquet, Our Story memory book, Polaroids, Our Places, Dreams & music.",
        icon: "Heart",
        basePrice: 599,
        defaultTheme: "eternal-love-letter",
        isActive: true,
        sortOrder: 2,
        features: [
          "3D Wax-Sealed Envelope Opening",
          "Interactive Flower Bouquet & Love Notes",
          "Our Story Memory Book & Polaroid Gallery",
          "Our Places, Dreams & Vinyl Music Player",
        ],
        updatedAt: baseline,
      },
      {
        id: "cat_marriage_anniv",
        slug: "marriage-anniversary",
        name: "Marriage Anniversary Surprise",
        tagline: "Champagne gold memory book, rings reveal & visual timeline",
        description: "Our Forever Story — animated interlocking wedding rings, years-together counter, visual Our Journey timeline, heirloom wedding album, vows letter & future vision.",
        icon: "Gem",
        basePrice: 699,
        defaultTheme: "our-forever-story",
        isActive: true,
        sortOrder: 3,
        features: [
          "Animated Wedding Rings & Date Reveal",
          "Visual Our Journey Timeline & Milestones",
          "Heirloom Wedding Album & First Meeting Story",
          "Anniversary Letter, Music & Future Vision",
        ],
        updatedAt: baseline,
      },
      {
        id: "cat_proposal",
        slug: "proposal",
        name: "Proposal Surprise",
        tagline: "Midnight rose-gold cinema, ring reveal & interactive proposal",
        description: "The Big Question — atmospheric night-sky storytelling, mystery whispers, velvet gift box engagement ring reveal, heartfelt letter & interactive Will You Marry Me climax.",
        icon: "Crown",
        basePrice: 799,
        defaultTheme: "the-big-question",
        isActive: true,
        sortOrder: 4,
        features: [
          "Cinematic Intro & Mystery Message Reveal",
          "Velvet Box Engagement Ring Animation",
          "Special Memories & Romantic Countdown",
          'Interactive "Will You Marry Me?" Finale',
        ],
        updatedAt: baseline,
      },
    ],
    packages: [
      {
        id: "pkg_silver",
        name: "Sweet Keepsake",
        description: "Everything you need for a memorable personalized surprise link.",
        price: 499,
        maxPhotos: 8,
        maxVideos: 1,
        customAudio: true,
        validityDays: 180,
        isActive: true,
        isPopular: false,
        allowedThemes: [...EXCLUSIVE_THEME_IDS],
        features: [
          "1 Custom Surprise Project & Unique URL",
          "Up to 8 Memory Photos",
          "Custom Intro & Background Music",
          "Tailored Exclusive Category Experience",
          "6 Months Active Cloud Hosting",
        ],
        updatedAt: baseline,
      },
      {
        id: "pkg_gold",
        name: "Romantic Signature",
        description: "Our most loved package with celebration video & unlimited love notes.",
        price: 799,
        maxPhotos: 20,
        maxVideos: 3,
        customAudio: true,
        validityDays: 365,
        isActive: true,
        isPopular: true,
        allowedThemes: [...EXCLUSIVE_THEME_IDS],
        features: [
          "1 Custom Surprise Project & Regeneratable URL",
          "Up to 20 Memory Photos + Photo Booth",
          "Voice Notes + Celebration Video Reveal",
          "Media Folder Vault (MP3, MP4, Photos)",
          "1 Year Active Cloud Hosting + Priority Support",
        ],
        updatedAt: baseline,
      },
      {
        id: "pkg_royal",
        name: "Forever Royal Edition",
        description: "Maximum media capacity and lifetime keepsake hosting.",
        price: 1299,
        maxPhotos: 50,
        maxVideos: 10,
        customAudio: true,
        validityDays: 3650,
        isActive: true,
        isPopular: false,
        allowedThemes: [...EXCLUSIVE_THEME_IDS],
        features: [
          "Extended Multi-Media Vault Capacity",
          "Up to 50 Memory Photos + Photo Booth",
          "Multiple HD Videos & Voice Messages",
          "Optional Partner Passcode Lock",
          "Lifetime Cloud Keepsake Preservation",
        ],
        updatedAt: baseline,
      },
    ],
    orders: [],
    payments: [],
    surpriseProjects: [],
    platformSettings: {
      brandName: "LoveWish",
      tagline: "Personalized Digital Surprises Crafted With Love",
      upiId: "lovewish.pay@upi",
      upiQrUrl: "",
      upiMerchantName: "LoveWish Surprises",
      paymentInstructions:
        "1. Open Google Pay, PhonePe, Paytm, BHIM, or any UPI app and scan the QR code or tap Pay via UPI App.\n2. Verify the account holder name and exact payable amount before confirming.\n3. Enter your 12-digit UTR / UPI Reference Number and upload your payment screenshot.\n4. Your dashboard login credentials are activated only after Super Admin manually verifies your payment.",
      supportEmail: "support@lovewish.in",
      supportPhone: "+91 98765 43210",
      whatsappNumber: "917753908364",
      heroBannerTitle: "Turn Your Favorite Memories Into A Living Love Story",
      heroBannerSubtitle:
        "Design an interactive, music-filled digital surprise for Birthdays, Valentine's Day, Anniversaries, and Proposals — delivered in one private sharing link.",
      updatedAt: baseline,
    },
    activityLogs: [],
    setupTokens: {},
    mediaOwners: {},
    privateMedia: {},
    archivedMergedUsers: {},
  };
}

async function startServer() {
  const app = express();
  const parsedPort = Number(process.env.PORT);
  const PORT = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3000;

  app.set("trust proxy", true);

  function getPublicOrigin(req: express.Request): string {
    const envUrl = (process.env.APP_URL || "").trim();
    if (envUrl && envUrl !== "MY_APP_URL") {
      try {
        const parsed = new URL(envUrl);
        if (parsed.protocol === "https:" || parsed.protocol === "http:") {
          return parsed.origin;
        }
      } catch {
        // Fallback to request headers
      }
    }
    const rawProto = String(req.headers["x-forwarded-proto"] || req.protocol || "https")
      .split(",")[0]
      .trim()
      .toLowerCase();
    const proto = rawProto === "http" ? "http" : "https";
    const rawHost = String(req.headers["x-forwarded-host"] || req.get("host") || "localhost:3000")
      .split(",")[0]
      .trim();
    const safeHost = /^[a-zA-Z0-9.:-]+$/.test(rawHost) ? rawHost : "localhost:3000";
    return `${proto}://${safeHost}`;
  }

  function isPrivateSeoPath(reqPath: string): boolean {
    const p = normalizeSeoPathname(reqPath).toLowerCase();
    return (
      p === "/admin" ||
      p.startsWith("/admin/") ||
      p === "/dashboard" ||
      p.startsWith("/dashboard/") ||
      p === "/customize" ||
      p.startsWith("/customize/") ||
      p === "/pay" ||
      p.startsWith("/pay/") ||
      p === "/login" ||
      p.startsWith("/login/") ||
      p === "/setup-password" ||
      p.startsWith("/setup-password/") ||
      p === "/s" ||
      p.startsWith("/s/") ||
      p === "/api" ||
      p.startsWith("/api/")
    );
  }

  function escapeHtmlAttr(value: string): string {
    return value
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function injectRouteSeoIntoHtml(rawHtml: string, reqPath: string, origin: string): {
    html: string;
    status: number;
    robots: string;
  } {
    const meta = getRouteSeoMeta(reqPath);
    const canonicalUrl = meta.canonicalPath ? `${origin}${meta.canonicalPath}` : null;
    const shareUrl = canonicalUrl || `${origin}${normalizeSeoPathname(reqPath)}`;
    const ogImageUrl = `${origin}${OG_IMAGE_PATH}`;
    const jsonLdObj = buildJsonLdForRoute(meta, origin);

    let html = rawHtml;
    const safeTitle = escapeHtmlAttr(meta.title);
    const safeDesc = escapeHtmlAttr(meta.description);
    const safeRobots = escapeHtmlAttr(meta.robots);
    const safeShareUrl = escapeHtmlAttr(shareUrl);
    const safeOgImage = escapeHtmlAttr(ogImageUrl);

    html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
    html = html.replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${safeDesc}" />`
    );
    html = html.replace(
      /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="robots" content="${safeRobots}" />`
    );
    html = html.replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${safeTitle}" />`
    );
    html = html.replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${safeDesc}" />`
    );
    html = html.replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image" content="${safeOgImage}" />`
    );
    html = html.replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${safeTitle}" />`
    );
    html = html.replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:description" content="${safeDesc}" />`
    );
    html = html.replace(
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:image" content="${safeOgImage}" />`
    );

    // Strip any existing canonical / og:url before inserting single authoritative tags
    html = html.replace(/\s*<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/gi, "");
    html = html.replace(/\s*<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/gi, "");
    const headExtras: string[] = [];
    if (canonicalUrl) {
      headExtras.push(`    <link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`);
    }
    headExtras.push(`    <meta property="og:url" content="${safeShareUrl}" />`);
    html = html.replace(/<\/head>/i, `${headExtras.join("\n")}\n  </head>`);

    // Replace or strip structured data JSON-LD script
    html = html.replace(
      /\s*<script(?:\s+id="lw-jsonld")?\s+type="application\/ld\+json">[\s\S]*?<\/script>/gi,
      ""
    );
    if (jsonLdObj) {
      const safeJson = JSON.stringify(jsonLdObj).replace(/<\/script/gi, "<\\/script");
      html = html.replace(
        /<\/head>/i,
        `    <script id="lw-jsonld" type="application/ld+json">${safeJson}</script>\n  </head>`
      );
    }

    return {
      html,
      status: meta.isNotFound ? 404 : 200,
      robots: meta.robots,
    };
  }

  // Baseline browser security headers (no X-Frame-Options so preview iframe continues working)
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(self), microphone=(self), geolocation=()");
    next();
  });

  // Prevent search engines from indexing private, customer, admin, or recipient routes
  app.use((req, res, next) => {
    if (isPrivateSeoPath(req.path)) {
      res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
    }
    next();
  });

  // Dynamic robots.txt with absolute Sitemap URL matching the live domain
  app.get("/robots.txt", (req, res) => {
    const origin = getPublicOrigin(req);
    const body = [
      "User-agent: *",
      "Allow: /",
      "Allow: /order",
      "Allow: /demo/",
      "Disallow: /admin",
      "Disallow: /admin/",
      "Disallow: /dashboard",
      "Disallow: /customize/",
      "Disallow: /pay/",
      "Disallow: /login",
      "Disallow: /setup-password",
      "Disallow: /s/",
      "Disallow: /api/",
      "",
      `Sitemap: ${origin}/sitemap.xml`,
      "",
    ].join("\n");
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.status(200).send(body);
  });

  // Dynamic sitemap.xml containing strictly canonical, indexable public URLs
  app.get("/sitemap.xml", (req, res) => {
    const origin = getPublicOrigin(req);
    const lastmod = new Date().toISOString().split("T")[0];
    const entries = SITEMAP_PUBLIC_PATHS.map((publicPath) => {
      const priority = publicPath === "/" ? "1.0" : publicPath === "/order" ? "0.9" : "0.8";
      const changefreq = publicPath === "/" ? "weekly" : "monthly";
      return [
        "  <url>",
        `    <loc>${escapeHtmlAttr(`${origin}${publicPath}`)}</loc>`,
        `    <lastmod>${lastmod}</lastmod>`,
        `    <changefreq>${changefreq}</changefreq>`,
        `    <priority>${priority}</priority>`,
        "  </url>",
      ].join("\n");
    }).join("\n");

    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      entries,
      "</urlset>",
      "",
    ].join("\n");

    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.status(200).send(xml);
  });

  app.use(express.json({ limit: "55mb" }));
  app.use(express.urlencoded({ extended: true, limit: "55mb" }));

  let DATA_DIR = path.join(process.cwd(), "data");
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.accessSync(DATA_DIR, fs.constants.W_OK);
  } catch {
    DATA_DIR = path.join("/tmp", "lovewish-data");
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    console.warn(`[LoveWish] Primary data directory is not writable; using ${DATA_DIR} instead.`);
  }
  const DB_DIR = path.join(DATA_DIR, "db");
  const STORE_FILE = path.join(DB_DIR, "store.json");
  const UPLOADS_DIR = path.join(DATA_DIR, "uploads");

  if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

  const HMAC_SECRET = getOrCreateHmacSecret(DB_DIR);

  let store: StoreData;
  if (fs.existsSync(STORE_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(STORE_FILE, "utf-8"));
      const defaults = createInitialSeedStore();
      store = {
        ...defaults,
        ...parsed,
        platformSettings: { ...defaults.platformSettings, ...(parsed.platformSettings || {}) },
        setupTokens: parsed.setupTokens || {},
        mediaOwners: parsed.mediaOwners || {},
        privateMedia: parsed.privateMedia || {},
        archivedMergedUsers: parsed.archivedMergedUsers || {},
      };
    } catch {
      store = createInitialSeedStore();
    }
  } else {
    store = createInitialSeedStore();
    fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), "utf-8");
  }

  function persistStore() {
    const tmp = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2), "utf-8");
    fs.renameSync(tmp, STORE_FILE);
  }

  // Idempotently reconcile store.json to the strict 4-category & 4-exclusive-theme catalog
  (function reconcileCanonicalCatalog() {
    const defaults = createInitialSeedStore();
    let changed = false;

    const existingCats = Array.isArray(store.categories) ? store.categories : [];
    const nextCats = existingCats.map((cat: any) => {
      if ((CANONICAL_SLUGS as readonly string[]).includes(cat.slug)) {
        const lockedTheme = CANONICAL_THEME_BY_SLUG[cat.slug as CanonicalSlug];
        const seedMatch = defaults.categories.find((d) => d.slug === cat.slug);
        if (cat.defaultTheme !== lockedTheme) {
          changed = true;
          return {
            ...cat,
            defaultTheme: lockedTheme,
            features: seedMatch?.features || cat.features,
            updatedAt: new Date().toISOString(),
          };
        }
        return cat;
      }
      if (cat.isActive !== false) {
        changed = true;
        return { ...cat, isActive: false, updatedAt: new Date().toISOString() };
      }
      return cat;
    });

    for (const seedCat of defaults.categories) {
      if (!nextCats.some((c: any) => c.slug === seedCat.slug)) {
        nextCats.push(seedCat);
        changed = true;
      }
    }
    store.categories = nextCats;

    if (Array.isArray(store.packages)) {
      store.packages = store.packages.map((pkg: any) => {
        const currentAllowed = Array.isArray(pkg.allowedThemes) ? pkg.allowedThemes : [];
        const missingExclusive = EXCLUSIVE_THEME_IDS.some((t) => !currentAllowed.includes(t));
        const hasLegacyAllowed = currentAllowed.some((t: string) => !EXCLUSIVE_THEME_IDS.includes(t));
        if (missingExclusive || hasLegacyAllowed) {
          changed = true;
          return {
            ...pkg,
            allowedThemes: [...EXCLUSIVE_THEME_IDS],
          };
        }
        return pkg;
      });
    }

    if (changed) {
      persistStore();
    }
  })();

  let lastPublicCloudHydrateMs = 0;
  let publicCloudHydrateInFlight: Promise<void> | null = null;

  async function syncPublicCatalogFromFirestoreIfStale(force = false) {
    const nowMs = Date.now();
    if (!force && nowMs - lastPublicCloudHydrateMs < 20_000) return;
    if (publicCloudHydrateInFlight) {
      return publicCloudHydrateInFlight;
    }

    publicCloudHydrateInFlight = (async () => {
      try {
        lastPublicCloudHydrateMs = Date.now();
        const [fsCats, fsPkgs, fsSettingsRes] = await Promise.all([
          fetchPublicFirestoreCollection("categories"),
          fetchPublicFirestoreCollection("packages"),
          fetchPublicFirestoreDoc("platformSettings", "public"),
        ]);

        let changed = false;

        if (Array.isArray(fsCats)) {
          for (const fsCat of fsCats) {
            if (!fsCat?.slug || !(CANONICAL_SLUGS as readonly string[]).includes(fsCat.slug)) continue;
            const idx = store.categories.findIndex(
              (c) => c.id === fsCat.id || c.slug === fsCat.slug
            );
            const lockedTheme = CANONICAL_THEME_BY_SLUG[fsCat.slug as CanonicalSlug];
            if (idx >= 0) {
              if (toEpochMs(fsCat.updatedAt) > toEpochMs(store.categories[idx].updatedAt)) {
                store.categories[idx] = {
                  ...store.categories[idx],
                  ...fsCat,
                  defaultTheme: lockedTheme,
                };
                changed = true;
              }
            }
          }
        }

        if (Array.isArray(fsPkgs)) {
          for (const fsPkg of fsPkgs) {
            if (!fsPkg?.id || !fsPkg.name) continue;
            const idx = store.packages.findIndex((p) => p.id === fsPkg.id);
            if (idx >= 0) {
              if (toEpochMs(fsPkg.updatedAt) > toEpochMs(store.packages[idx].updatedAt)) {
                store.packages[idx] = {
                  ...store.packages[idx],
                  ...fsPkg,
                };
                changed = true;
              }
            } else if (fsPkg.isActive) {
              store.packages.push(fsPkg);
              changed = true;
            }
          }
        }

        if (fsSettingsRes.status === 200 && fsSettingsRes.data) {
          const fsSet = fsSettingsRes.data;
          if (toEpochMs(fsSet.updatedAt) > toEpochMs(store.platformSettings?.updatedAt)) {
            const incomingQr =
              typeof fsSet.upiQrUrl === "string" ? isSafeQrImageUrlServer(fsSet.upiQrUrl) : "";
            const existingQr = isSafeQrImageUrlServer(store.platformSettings?.upiQrUrl);
            store.platformSettings = {
              ...store.platformSettings,
              ...fsSet,
              upiQrUrl: incomingQr || existingQr || "",
            };
            changed = true;
          }
        }

        if (changed) {
          persistStore();
        }
      } catch {
        // Non-fatal: keep local store cleanly
      } finally {
        publicCloudHydrateInFlight = null;
      }
    })();

    return publicCloudHydrateInFlight;
  }

  // Hydrate latest public catalog & settings from Firestore on boot (non-blocking)
  syncPublicCatalogFromFirestoreIfStale(true).catch(() => {});

  function logActivity(params: {
    actorUid: string;
    actorEmail?: string;
    actorRole: string;
    action: string;
    targetType?: string;
    targetId?: string;
    details?: string;
  }) {
    store.activityLogs.unshift({
      id: `log_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      actorRole: params.actorRole,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId,
      details: params.details,
      createdAt: new Date().toISOString(),
    });
    if (store.activityLogs.length > 500) {
      store.activityLogs = store.activityLogs.slice(0, 500);
    }
  }

  function extractBearerToken(req: express.Request): string | null {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
    return authHeader.slice(7).trim();
  }

  function authenticateRequest(
    req: express.Request,
    preferredRole?: "customer" | "super_admin"
  ): TokenPayload | null {
    const bearer = extractBearerToken(req);
    if (bearer) {
      const decoded = verifySessionToken(bearer, HMAC_SECRET);
      if (decoded && (!preferredRole || decoded.role === preferredRole)) {
        return decoded;
      }
    }
    const cookies = parseCookies(req.headers.cookie);
    const cookieOrder =
      preferredRole === "super_admin"
        ? [ADMIN_COOKIE_NAME, CUSTOMER_COOKIE_NAME]
        : [CUSTOMER_COOKIE_NAME, ADMIN_COOKIE_NAME];

    for (const cname of cookieOrder) {
      const raw = cookies[cname];
      if (!raw) continue;
      const decoded = verifySessionToken(raw, HMAC_SECRET);
      if (decoded && (!preferredRole || decoded.role === preferredRole)) {
        return decoded;
      }
    }
    return null;
  }

  const ORDER_ACCESS_TOKEN_TTL_MS = 30 * 24 * 3600 * 1000;

  function normalizePhoneDigits(raw?: string): string {
    return String(raw || "").replace(/\D+/g, "");
  }

  function phonesMatch(a?: string, b?: string): boolean {
    const dA = normalizePhoneDigits(a);
    const dB = normalizePhoneDigits(b);
    if (!dA || !dB || dA.length < 8 || dB.length < 8) return false;
    if (dA === dB) return true;
    return dA.length >= 10 && dB.length >= 10 && dA.slice(-10) === dB.slice(-10);
  }

  function isSyntheticEmail(email?: string): boolean {
    return String(email || "").toLowerCase().endsWith("@customer.lovewish.local");
  }

  function isGuestOrderAccessTokenValid(order: any, providedToken?: string): boolean {
    if (!providedToken || !order) return false;
    if (order.orderAccessTokenExpiresAt) {
      const expMs = toEpochMs(order.orderAccessTokenExpiresAt);
      if (expMs > 0 && Date.now() > expMs) return false;
    }
    const tokenStr = String(providedToken).trim();
    if (!tokenStr) return false;
    if (typeof order.orderAccessTokenHash === "string" && /^[a-f0-9]{64}$/.test(order.orderAccessTokenHash)) {
      return timingSafeStringEqual(sha256Hex(tokenStr), order.orderAccessTokenHash);
    }
    // Backward compatibility for pre-Phase-4 local records that stored raw orderAccessToken
    if (typeof order.orderAccessToken === "string" && order.orderAccessToken) {
      return timingSafeStringEqual(tokenStr, order.orderAccessToken);
    }
    return false;
  }

  function stripSensitiveOrderFields(order: any) {
    if (!order || typeof order !== "object") return order;
    const { orderAccessToken: _raw, orderAccessTokenHash: _hash, ...safe } = order;
    return safe;
  }

  function stripSensitivePaymentFields(payment: any) {
    if (!payment || typeof payment !== "object") return payment;
    const { setupToken: _st, setupTokenHash: _sth, ...safe } = payment;
    return safe;
  }

  function findSetupTokenEntry(rawToken: string): { key: string; entry: StoreData["setupTokens"][string] } | null {
    if (!rawToken || typeof rawToken !== "string") return null;
    const hashedKey = sha256Hex(rawToken);
    if (store.setupTokens[hashedKey]) {
      return { key: hashedKey, entry: store.setupTokens[hashedKey] };
    }
    // Raw plaintext setup-token fallback removed (Phase 6); all valid tokens use 64-char SHA-256 hex keys.
    return null;
  }

  function isLegacyGuestUid(uid?: string): boolean {
    return /^cust_[a-zA-Z0-9_-]+$/.test(String(uid || ""));
  }

  async function resolveGuestOrderFirebaseAuth(req: express.Request): Promise<{
    uid: string;
    isAnonymous: boolean;
    email?: string;
    emailVerified: boolean;
  } | null> {
    const rawHeader = req.headers["x-firebase-id-token"];
    const fbToken = typeof rawHeader === "string" ? rawHeader.trim() : "";
    if (!fbToken) return null;
    return verifyFirebaseIdTokenAllowAnonymous(fbToken);
  }

  async function recoverGuestOrderFromFirestoreIfNeeded(
    orderIdOrCode: string,
    req: express.Request
  ): Promise<boolean> {
    const rawHeader = req.headers["x-firebase-id-token"];
    const fbToken = typeof rawHeader === "string" ? rawHeader.trim() : "";
    if (!fbToken) return false;

    const verified = await verifyFirebaseIdTokenAllowAnonymous(fbToken);
    if (!verified) return false;

    const existingLocal = store.orders.find((o) => o.id === orderIdOrCode || o.orderCode === orderIdOrCode);
    if (existingLocal) return false;

    let recoveredOrder: any = null;
    const directRes = await fetchAuthenticatedFirestoreDoc("orders", orderIdOrCode, fbToken);
    if (directRes.status === 200 && directRes.data?.customerUid === verified.uid) {
      recoveredOrder = directRes.data;
    } else {
      const scopedOrders = await fetchCustomerScopedDocsFromFirestore(
        "orders",
        "customerUid",
        verified.uid,
        fbToken
      );
      if (Array.isArray(scopedOrders)) {
        recoveredOrder =
          scopedOrders.find((o) => o?.id === orderIdOrCode || o?.orderCode === orderIdOrCode) || null;
      }
    }

    if (!recoveredOrder || !recoveredOrder.id || recoveredOrder.customerUid !== verified.uid) {
      return false;
    }

    const { orderAccessToken: _rawTok, ...safeCloudOrder } = recoveredOrder;
    const orderIdx = store.orders.findIndex((o) => o.id === safeCloudOrder.id);
    if (orderIdx < 0) {
      store.orders.push({
        ...safeCloudOrder,
        orderAccessTokenHash:
          typeof safeCloudOrder.orderAccessTokenHash === "string" &&
          /^[a-f0-9]{64}$/.test(safeCloudOrder.orderAccessTokenHash)
            ? safeCloudOrder.orderAccessTokenHash
            : undefined,
      });
    }

    const scopedPayments = await fetchCustomerScopedDocsFromFirestore(
      "payments",
      "customerUid",
      verified.uid,
      fbToken
    );
    if (Array.isArray(scopedPayments)) {
      for (const pay of scopedPayments) {
        if (!pay?.id || pay.customerUid !== verified.uid) continue;
        if (store.payments.some((p) => p.id === pay.id)) continue;
        store.payments.push(stripSensitivePaymentFields(pay));
      }
    }

    persistStore();
    return true;
  }

  function migrateCustomerUid(
    oldUid: string,
    newUid: string,
    verifiedEmail?: string
  ): {
    changed: boolean;
    mergedOrders: number;
    mergedPayments: number;
    mergedProjects: number;
    targetUser: StoreData["users"][number] | null;
  } {
    if (!oldUid || !newUid || oldUid === newUid) {
      const existing = store.users.find((u) => u.uid === newUid) || null;
      return {
        changed: false,
        mergedOrders: 0,
        mergedPayments: 0,
        mergedProjects: 0,
        targetUser: existing,
      };
    }

    const sourceUser = store.users.find((u) => u.uid === oldUid);
    const existingTarget = store.users.find((u) => u.uid === newUid);
    if (!sourceUser) {
      return {
        changed: false,
        mergedOrders: 0,
        mergedPayments: 0,
        mergedProjects: 0,
        targetUser: existingTarget || null,
      };
    }

    const nowIso = new Date().toISOString();
    const safeVerifiedEmail = verifiedEmail ? verifiedEmail.toLowerCase() : undefined;
    let targetUser: StoreData["users"][number];

    if (existingTarget) {
      // Collision-safe merge: move all records to existingTarget and remove duplicate source record
      targetUser = existingTarget;
      const lineage = new Set(targetUser.linkedFromUids || []);
      lineage.add(oldUid);
      (sourceUser.linkedFromUids || []).forEach((prev) => lineage.add(prev));
      targetUser.linkedFromUids = Array.from(lineage);
      targetUser.linkedAt = nowIso;
      if (!targetUser.mobile && sourceUser.mobile) targetUser.mobile = sourceUser.mobile;
      if (!targetUser.fullName && sourceUser.fullName) targetUser.fullName = sourceUser.fullName;
      if (!targetUser.passwordHash && sourceUser.passwordHash) {
        targetUser.passwordHash = sourceUser.passwordHash;
      }
      if (isSyntheticEmail(targetUser.email) && safeVerifiedEmail) {
        targetUser.email = safeVerifiedEmail;
      } else if (isSyntheticEmail(targetUser.email) && !isSyntheticEmail(sourceUser.email)) {
        targetUser.email = sourceUser.email.toLowerCase();
      }
      if (sourceUser.status === "active" && targetUser.status === "pending") {
        targetUser.status = "active";
      }
      targetUser.updatedAt = nowIso;
      const srcIdx = store.users.findIndex((u) => u.uid === oldUid);
      if (srcIdx >= 0) {
        store.users.splice(srcIdx, 1);
      }
    } else {
      // Safe in-place UID upgrade with lineage preserved
      sourceUser.linkedFromUids = Array.from(
        new Set([...(sourceUser.linkedFromUids || []), oldUid])
      );
      sourceUser.linkedAt = nowIso;
      sourceUser.uid = newUid;
      if (safeVerifiedEmail && isSyntheticEmail(sourceUser.email)) {
        sourceUser.email = safeVerifiedEmail;
      }
      sourceUser.updatedAt = nowIso;
      targetUser = sourceUser;
    }

    let mergedOrders = 0;
    store.orders.forEach((o) => {
      if (o.customerUid === oldUid) {
        o.linkedFromUid = o.linkedFromUid || oldUid;
        o.customerUid = newUid;
        if (safeVerifiedEmail && (!o.customerEmail || isSyntheticEmail(o.customerEmail))) {
          o.customerEmail = safeVerifiedEmail;
        }
        o.updatedAt = o.updatedAt || nowIso;
        mergedOrders += 1;
      }
    });

    let mergedPayments = 0;
    store.payments.forEach((p) => {
      if (p.customerUid === oldUid) {
        p.customerUid = newUid;
        p.updatedAt = p.updatedAt || nowIso;
        mergedPayments += 1;
      }
    });

    let mergedProjects = 0;
    store.surpriseProjects.forEach((p) => {
      if (p.ownerUid === oldUid) {
        p.ownerUid = newUid;
        p.updatedAt = p.updatedAt || nowIso;
        mergedProjects += 1;
      }
    });

    Object.keys(store.mediaOwners).forEach((fn) => {
      if (store.mediaOwners[fn] === oldUid) store.mediaOwners[fn] = newUid;
    });
    Object.keys(store.privateMedia).forEach((fn) => {
      if (store.privateMedia[fn]?.ownerUid === oldUid) {
        store.privateMedia[fn].ownerUid = newUid;
      }
    });
    Object.keys(store.setupTokens).forEach((tk) => {
      if (store.setupTokens[tk]?.uid === oldUid) store.setupTokens[tk].uid = newUid;
    });

    return {
      changed: true,
      mergedOrders,
      mergedPayments,
      mergedProjects,
      targetUser,
    };
  }

  function formatSessionUserPayload(user: StoreData["users"][number]) {
    return {
      uid: user.uid,
      email: user.email,
      fullName: user.fullName,
      mobile: user.mobile,
      role: user.role,
      status: user.status,
      hasSyntheticEmail: isSyntheticEmail(user.email),
      firebaseLinked: !isLegacyGuestUid(user.uid),
    };
  }

  function revokeUserSetupTokens(uid: string) {
    Object.keys(store.setupTokens).forEach((tk) => {
      if (store.setupTokens[tk]?.uid === uid) {
        delete store.setupTokens[tk];
      }
    });
  }

  function linkMatchingPendingGuestOrdersByVerifiedEmail(targetUid: string, verifiedEmail: string): number {
    const emailLower = verifiedEmail.toLowerCase();
    if (!emailLower || isSyntheticEmail(emailLower)) return 0;
    const candidates = store.users.filter(
      (u) =>
        u.uid !== targetUid &&
        isLegacyGuestUid(u.uid) &&
        u.role === "customer" &&
        u.email.toLowerCase() === emailLower
    );
    let totalOrdersLinked = 0;
    for (const guest of candidates) {
      const result = migrateCustomerUid(guest.uid, targetUid, emailLower);
      if (result.changed) {
        totalOrdersLinked += result.mergedOrders;
      }
    }
    return totalOrdersLinked;
  }

  async function recoverCustomerFromFirestoreIfNeeded(
    authUser: TokenPayload,
    req: express.Request
  ): Promise<boolean> {
    if (authUser.role !== "customer") return false;
    const rawFbHeader = req.headers["x-firebase-id-token"];
    const fbToken = typeof rawFbHeader === "string" ? rawFbHeader.trim() : "";
    if (!fbToken) return false;

    const verified = await verifyFirebaseIdTokenWithGoogle(fbToken);
    if (!verified || !verified.emailVerified || verified.uid !== authUser.uid) {
      return false;
    }

    const [fsUserRes, fsOrders, fsPayments, fsProjects] = await Promise.all([
      fetchAuthenticatedFirestoreDoc("users", verified.uid, fbToken),
      fetchCustomerScopedDocsFromFirestore("orders", "customerUid", verified.uid, fbToken),
      fetchCustomerScopedDocsFromFirestore("payments", "customerUid", verified.uid, fbToken),
      fetchCustomerScopedDocsFromFirestore("surpriseProjects", "ownerUid", verified.uid, fbToken),
    ]);

    let changed = false;
    if (fsUserRes.status === 200 && fsUserRes.data && fsUserRes.data.uid === verified.uid) {
      const u = fsUserRes.data;
      const existingUser = store.users.find((x) => x.uid === verified.uid);
      const safeStatus = (["pending", "active", "suspended", "deactivated"].includes(u.status)
        ? u.status
        : "pending") as StoreData["users"][number]["status"];
      if (!existingUser) {
        store.users.push({
          uid: verified.uid,
          email: String(u.email || verified.email).toLowerCase(),
          fullName: sanitizeText(u.fullName || verified.displayName || "Customer", 120),
          mobile: sanitizeText(u.mobile || "", 30),
          role: "customer",
          status: safeStatus,
          createdAt: String(u.createdAt || new Date().toISOString()),
          updatedAt: String(u.updatedAt || new Date().toISOString()),
        });
        changed = true;
      } else if (toEpochMs(u.updatedAt) > toEpochMs(existingUser.updatedAt)) {
        existingUser.fullName = sanitizeText(u.fullName, 120) || existingUser.fullName;
        existingUser.mobile = sanitizeText(u.mobile, 30) || existingUser.mobile;
        existingUser.status = safeStatus;
        existingUser.updatedAt = String(u.updatedAt || existingUser.updatedAt);
        changed = true;
      }
    }

    if (Array.isArray(fsOrders)) {
      for (const ord of fsOrders) {
        if (!ord?.id || ord.customerUid !== verified.uid) continue;
        const idx = store.orders.findIndex((o) => o.id === ord.id);
        if (idx < 0) {
          // Do NOT fabricate a new guest orderAccessToken for cloud-hydrated orders;
          // preserve any existing orderAccessTokenHash and enforce ownership via verified Firebase UID.
          const { orderAccessToken: _rawTok, ...safeOrd } = ord;
          store.orders.push(safeOrd);
          changed = true;
        } else if (toEpochMs(ord.updatedAt) > toEpochMs(store.orders[idx].updatedAt)) {
          const { orderAccessToken: _rawOrdTok, ...safeOrd } = ord;
          store.orders[idx] = {
            ...store.orders[idx],
            ...safeOrd,
            orderAccessTokenHash:
              store.orders[idx].orderAccessTokenHash || safeOrd.orderAccessTokenHash,
            orderAccessTokenExpiresAt:
              store.orders[idx].orderAccessTokenExpiresAt || safeOrd.orderAccessTokenExpiresAt,
          };
          changed = true;
        }
      }
    }

    if (Array.isArray(fsPayments)) {
      for (const pay of fsPayments) {
        if (!pay?.id || pay.customerUid !== verified.uid) continue;
        const cleanPay = stripSensitivePaymentFields(pay);
        const idx = store.payments.findIndex((p) => p.id === cleanPay.id);
        if (idx < 0) {
          store.payments.push(cleanPay);
          changed = true;
        } else if (toEpochMs(cleanPay.updatedAt) > toEpochMs(store.payments[idx].updatedAt)) {
          store.payments[idx] = {
            ...store.payments[idx],
            ...cleanPay,
          };
          changed = true;
        }
      }
    }

    if (Array.isArray(fsProjects)) {
      for (const proj of fsProjects) {
        if (!proj?.id || proj.ownerUid !== verified.uid) continue;
        const idx = store.surpriseProjects.findIndex((p) => p.id === proj.id);
        if (idx < 0) {
          store.surpriseProjects.push(proj);
          changed = true;
        } else if (isIncomingProjectNewer(store.surpriseProjects[idx], proj)) {
          store.surpriseProjects[idx] = {
            ...store.surpriseProjects[idx],
            ...proj,
          };
          changed = true;
        }
      }
    }

    if (changed) {
      persistStore();
    }
    return changed;
  }

  // Never cache dynamic JSON / API responses across mobile/desktop browsers or CDNs
  app.use("/api", (req, res, next) => {
    if (!req.path.startsWith("/media/")) {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");
      res.setHeader("Surrogate-Control", "no-store");
    }
    next();
  });

  // CSRF check for cookie-authenticated mutating API calls
  app.use("/api", (req, res, next) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
    if (extractBearerToken(req)) return next();
    const cookies = parseCookies(req.headers.cookie);
    if (!cookies[CUSTOMER_COOKIE_NAME] && !cookies[ADMIN_COOKIE_NAME]) {
      return next();
    }
    const requestedWith = req.headers["x-requested-with"];
    const originHeader = req.headers.origin;
    const expectedHost = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
    let originHostMatches = false;
    if (typeof originHeader === "string" && expectedHost) {
      try {
        originHostMatches = new URL(originHeader).host === expectedHost;
      } catch {
        originHostMatches = false;
      }
    }
    if (requestedWith === "LoveWish-SPA" || originHostMatches) {
      return next();
    }
    return res.status(403).json({ success: false, error: "Blocked cross-origin mutation without CSRF verification." });
  });

  // Lightweight in-memory sliding-window rate limiter to protect auth, unlock, and checkout routes
  const rateBuckets = new Map<string, number[]>();
  function createRateLimiter(bucketName: string, maxRequests: number, windowMs: number): express.RequestHandler {
    return (req, res, next) => {
      const now = Date.now();
      const ip = String(req.ip || req.socket?.remoteAddress || "unknown").slice(0, 64);
      const key = `${bucketName}:${ip}`;
      const hits = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
      if (hits.length >= maxRequests) {
        const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - hits[0])) / 1000));
        res.setHeader("Retry-After", String(retryAfterSec));
        return res.status(429).json({
          success: false,
          error: "Too many attempts. Please wait a moment and try again.",
        });
      }
      hits.push(now);
      rateBuckets.set(key, hits);
      if (rateBuckets.size > 2000) {
        for (const [k, v] of rateBuckets.entries()) {
          if (v.length === 0 || now - v[v.length - 1] > windowMs) rateBuckets.delete(k);
        }
      }
      next();
    };
  }
  const authRateLimiter = createRateLimiter("auth", 15, 10 * 60 * 1000);
  const unlockRateLimiter = createRateLimiter("unlock", 20, 10 * 60 * 1000);
  const unlockPerLinkRateLimiter: express.RequestHandler = (req, res, next) => {
    const now = Date.now();
    const windowMs = 10 * 60 * 1000;
    const maxRequests = 10;
    const ip = String(req.ip || req.socket?.remoteAddress || "unknown").slice(0, 64);
    const shareId = sanitizeText(req.params.shareId, 128).toLowerCase() || "unknown";
    const key = `unlock_link:${ip}:${shareId}`;
    const hits = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (hits.length >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - hits[0])) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      return res.status(429).json({
        success: false,
        error: "Too many password attempts for this surprise. Please wait a few minutes and try again.",
      });
    }
    hits.push(now);
    rateBuckets.set(key, hits);
    next();
  };
  const orderRateLimiter = createRateLimiter("order", 12, 15 * 60 * 1000);
  const interactRateLimiter = createRateLimiter("interact", 40, 5 * 60 * 1000);

  function hasValidSurpriseUnlockGrant(
    req: express.Request,
    shareId: string,
    projectId: string
  ): boolean {
    const headerToken = req.headers["x-surprise-unlock-token"];
    if (
      typeof headerToken === "string" &&
      verifySurpriseUnlockToken(headerToken.trim(), shareId, projectId, HMAC_SECRET)
    ) {
      return true;
    }
    const cookies = parseCookies(req.headers.cookie);
    const cookieToken = cookies[SURPRISE_UNLOCK_COOKIE_NAME];
    if (
      cookieToken &&
      verifySurpriseUnlockToken(cookieToken, shareId, projectId, HMAC_SECRET)
    ) {
      return true;
    }
    return false;
  }

  const requireCustomerOrAdmin: express.RequestHandler = (req, res, next) => {
    const payload = authenticateRequest(req, "customer") || authenticateRequest(req, "super_admin");
    if (!payload) {
      return res.status(401).json({ success: false, error: "Authentication required" });
    }
    if (payload.role === "customer") {
      const user = store.users.find((u) => u.uid === payload.uid);
      if (!user) return res.status(401).json({ success: false, error: "Account not found" });
      if (user.status !== "active" && user.status !== "pending") {
        return res.status(403).json({
          success: false,
          error: `Your account is currently ${user.status}. Please contact support.`,
        });
      }
    }
    (req as any).authUser = payload;
    next();
  };

  const requireAdmin: express.RequestHandler = (req, res, next) => {
    const payload = authenticateRequest(req, "super_admin");
    if (!payload || payload.role !== "super_admin") {
      return res.status(403).json({ success: false, error: "Super Admin access required" });
    }
    (req as any).authUser = payload;
    next();
  };

  // =========================================================================
  // HEALTH
  // =========================================================================
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", service: "LoveWish SaaS", timestamp: new Date().toISOString() });
  });

  // =========================================================================
  // MEDIA UPLOAD & STREAMING (Auth/Order gated writes, public read streaming)
  // =========================================================================
  const ALLOWED_MIME_EXT: Record<string, { ext: string; type: "audio" | "video" | "image" }> = {
    "audio/mpeg": { ext: ".mp3", type: "audio" },
    "audio/mp3": { ext: ".mp3", type: "audio" },
    "audio/wav": { ext: ".wav", type: "audio" },
    "audio/ogg": { ext: ".ogg", type: "audio" },
    "audio/mp4": { ext: ".m4a", type: "audio" },
    "audio/x-m4a": { ext: ".m4a", type: "audio" },
    "audio/aac": { ext: ".aac", type: "audio" },
    "video/mp4": { ext: ".mp4", type: "video" },
    "video/webm": { ext: ".webm", type: "video" },
    "video/quicktime": { ext: ".mov", type: "video" },
    "image/jpeg": { ext: ".jpg", type: "image" },
    "image/jpg": { ext: ".jpg", type: "image" },
    "image/png": { ext: ".png", type: "image" },
    "image/webp": { ext: ".webp", type: "image" },
    "image/gif": { ext: ".gif", type: "image" },
  };

  const ALLOWED_EXT_FALLBACK: Record<string, "audio" | "video" | "image"> = {
    ".mp3": "audio",
    ".wav": "audio",
    ".ogg": "audio",
    ".m4a": "audio",
    ".aac": "audio",
    ".mp4": "video",
    ".webm": "video",
    ".mov": "video",
    ".m4v": "video",
    ".jpg": "image",
    ".jpeg": "image",
    ".png": "image",
    ".webp": "image",
    ".gif": "image",
  };

  app.post("/api/upload-media", (req, res) => {
    try {
      const { name, data, type, orderId, orderAccessToken, purpose } = req.body;
      const authPayload = authenticateRequest(req);
      const rawOrderKey = sanitizeText(orderId, 128);
      const linkedOrder = rawOrderKey
        ? store.orders.find((o) => o.id === rawOrderKey || o.orderCode === rawOrderKey)
        : undefined;

      // Fail closed on ephemeral Render disk unless explicitly opted in for legacy admin testing
      const isEphemeralHost =
        process.env.RENDER === "true" && process.env.ALLOW_EPHEMERAL_DISK_UPLOADS !== "true";
      if (isEphemeralHost && purpose !== "payment_proof") {
        return res.status(503).json({
          success: false,
          code: "DURABLE_STORAGE_UNAVAILABLE",
          durable: false,
          error:
            "Durable file storage is not enabled on this free-tier server (local disk clears on restart). Use compact inline images (<= 90 KB) or external HTTPS links for videos and large audio.",
        });
      }

      // Authorize either verified non-anonymous user/admin OR valid order checkout proof upload (image only)
      let ownerUid = authPayload?.uid || "";
      let isCheckoutScreenshot = false;
      let isPrivateMedia = purpose === "private" || purpose === "payment_proof";
      let privateOrderId = "";
      if (!authPayload) {
        if (linkedOrder && isGuestOrderAccessTokenValid(linkedOrder, orderAccessToken)) {
          ownerUid = linkedOrder.customerUid;
          isCheckoutScreenshot = true;
          isPrivateMedia = true;
          privateOrderId = linkedOrder.id;
        } else {
          return res.status(401).json({ success: false, error: "Please log in to upload media files" });
        }
      } else if (purpose === "payment_proof" && linkedOrder) {
        const isOrderOwnerOrAdmin =
          authPayload.role === "super_admin" || authPayload.uid === linkedOrder.customerUid;
        if (!isOrderOwnerOrAdmin) {
          return res.status(403).json({ success: false, error: "Not authorized to upload proof for this order" });
        }
        ownerUid = linkedOrder.customerUid;
        isCheckoutScreenshot = true;
        isPrivateMedia = true;
        privateOrderId = linkedOrder.id;
      }

      if (!data || !name || typeof data !== "string" || typeof name !== "string") {
        return res.status(400).json({ success: false, error: "Missing file data or name" });
      }
      if (name.includes("..") || name.includes("/") || name.includes("\\") || name.includes("\0")) {
        return res.status(400).json({ success: false, error: "Invalid filename." });
      }

      const rawExt = path.extname(name).toLowerCase();
      const mimeLower = typeof type === "string" ? type.toLowerCase().split(";")[0] : "";
      const mappedMime = ALLOWED_MIME_EXT[mimeLower];
      const extCategory = ALLOWED_EXT_FALLBACK[rawExt];

      if (!mappedMime && !extCategory) {
        return res.status(400).json({ success: false, error: "Unsupported media format. Allowed: MP3, WAV, M4A, MP4, WebM, MOV, JPG, PNG, WebP." });
      }

      const finalExt = rawExt && ALLOWED_EXT_FALLBACK[rawExt] ? rawExt : mappedMime?.ext || ".bin";
      const mediaKind = extCategory || mappedMime?.type || "image";

      if (isCheckoutScreenshot && mediaKind !== "image") {
        return res.status(400).json({ success: false, error: "Only image screenshots are accepted for payment proof." });
      }

      const base64Data = data.includes(",") ? data.split(",")[1] : data;
      const buffer = Buffer.from(base64Data, "base64");
      const maxAllowedBytes = isCheckoutScreenshot ? 120 * 1024 : 5 * 1024 * 1024;
      if (buffer.length === 0 || buffer.length > maxAllowedBytes) {
        return res.status(400).json({
          success: false,
          error: isCheckoutScreenshot
            ? "Payment proof screenshot must be under 120 KB compressed. Use the private cloud proof uploader instead."
            : "File size exceeds the 5 MB temporary upload cap. Use external HTTPS links for videos and large audio.",
        });
      }

      // Reject active markup/script payloads disguised as media files
      const headSample = buffer.subarray(0, 256).toString("utf-8").trim().toLowerCase();
      if (
        headSample.startsWith("<svg") ||
        headSample.startsWith("<!doctype html") ||
        headSample.startsWith("<html") ||
        headSample.startsWith("<script") ||
        (mediaKind === "image" && headSample.startsWith("<?xml") && headSample.includes("<svg"))
      ) {
        return res.status(400).json({ success: false, error: "Unsafe or unsupported file content." });
      }

      const rand = crypto.randomBytes(6).toString("hex");
      const safeBase = name.replace(/[^a-zA-Z0-9_-]/g, "_").substring(0, 20);
      const safeFilename = `${Date.now()}_${rand}_${safeBase}${finalExt}`;
      const uploadsRoot = path.resolve(UPLOADS_DIR);
      const filePath = path.resolve(uploadsRoot, safeFilename);
      if (!filePath.startsWith(uploadsRoot + path.sep)) {
        return res.status(400).json({ success: false, error: "Invalid file path." });
      }

      fs.writeFileSync(filePath, buffer);
      store.mediaOwners[safeFilename] = ownerUid;
      if (isPrivateMedia) {
        store.privateMedia[safeFilename] = { ownerUid, orderId: privateOrderId || sanitizeText(orderId, 128) };
      }
      persistStore();

      const accessSuffix =
        isCheckoutScreenshot && privateOrderId && orderAccessToken
          ? `?orderId=${encodeURIComponent(privateOrderId)}&token=${encodeURIComponent(orderAccessToken)}`
          : "";

      res.setHeader("X-Ephemeral-Storage", "true");
      return res.json({
        success: true,
        durable: false,
        warning:
          "Saved to temporary server disk only. Files on Render Free clear on restart; use inline compressed images (<= 90 KB) or external HTTPS URLs for permanent media.",
        url: `/api/media/${safeFilename}${accessSuffix}`,
        filename: safeFilename,
        name: path.basename(name),
        type: mediaKind,
        size: buffer.length,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || "Failed to save media upload" });
    }
  });

  // HTTP 206 Byte-Range streaming preserved verbatim for mobile/desktop audio & video reliability
  app.get("/api/media/:filename", (req, res) => {
    try {
      const rawParam = String(req.params.filename || "");
      if (
        !rawParam ||
        rawParam.includes("..") ||
        rawParam.includes("/") ||
        rawParam.includes("\\") ||
        rawParam.includes("\0") ||
        !/^[a-zA-Z0-9._-]{1,180}$/.test(rawParam)
      ) {
        return res.status(400).send("Invalid media path");
      }
      const filename = path.basename(rawParam);
      const uploadsRoot = path.resolve(UPLOADS_DIR);
      const filePath = path.resolve(uploadsRoot, filename);
      if (!filePath.startsWith(uploadsRoot + path.sep)) {
        return res.status(400).send("Invalid media path");
      }

      // Gate ALL customer/private media strictly (fail-closed: never serve files publicly without ownership verification)
      const privateMeta = store.privateMedia[filename];
      const ownerUid = store.mediaOwners[filename] || privateMeta?.ownerUid || "";
      const authUser = authenticateRequest(req, "super_admin") || authenticateRequest(req, "customer");
      const qOrderId = sanitizeText(req.query.orderId, 128);
      const qToken = sanitizeText(req.query.token, 128);
      const linkedOrder =
        (privateMeta?.orderId && store.orders.find((o) => o.id === privateMeta.orderId)) ||
        (qOrderId ? store.orders.find((o) => o.id === qOrderId) : undefined);

      const isAdminCaller = Boolean(authUser && authUser.role === "super_admin");
      const isOwnerCaller = Boolean(authUser && ownerUid && authUser.uid === ownerUid);
      const isValidGuestProofCaller = Boolean(
        privateMeta && linkedOrder && isGuestOrderAccessTokenValid(linkedOrder, qToken)
      );

      if (!isAdminCaller && !isOwnerCaller && !isValidGuestProofCaller) {
        return res.status(403).send("Authentication and ownership required to view this media file");
      }

      if (!fs.existsSync(filePath)) {
        return res.status(404).send("Media file not found");
      }

      const stat = fs.statSync(filePath);
      const fileSize = stat.size;
      const range = req.headers.range;

      const ext = path.extname(filename).toLowerCase();
      const mimeTypes: Record<string, string> = {
        ".mp3": "audio/mpeg",
        ".wav": "audio/wav",
        ".ogg": "audio/ogg",
        ".m4a": "audio/mp4",
        ".aac": "audio/aac",
        ".mp4": "video/mp4",
        ".webm": "video/webm",
        ".mov": "video/quicktime",
        ".m4v": "video/mp4",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
        ".gif": "image/gif",
      };

      const contentType = mimeTypes[ext] || "application/octet-stream";
      const cacheHeader = privateMeta ? "private, no-store" : "private, max-age=300";

      if (range) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
        if (!match) {
          res.writeHead(416, { "Content-Range": `bytes */${fileSize}` });
          return res.end();
        }
        let start = match[1] ? parseInt(match[1], 10) : 0;
        let end = match[2] ? parseInt(match[2], 10) : fileSize - 1;
        if (!match[1] && match[2]) {
          // Suffix byte range: bytes=-500
          const suffix = parseInt(match[2], 10);
          start = Math.max(0, fileSize - suffix);
          end = fileSize - 1;
        }
        if (
          Number.isNaN(start) ||
          Number.isNaN(end) ||
          start < 0 ||
          end >= fileSize ||
          start > end
        ) {
          res.writeHead(416, { "Content-Range": `bytes */${fileSize}` });
          return res.end();
        }
        const chunkSize = end - start + 1;
        const fileStream = fs.createReadStream(filePath, { start, end });

        res.writeHead(206, {
          "Content-Range": `bytes ${start}-${end}/${fileSize}`,
          "Accept-Ranges": "bytes",
          "Content-Length": chunkSize,
          "Content-Type": contentType,
          "Cache-Control": cacheHeader,
        });

        fileStream.pipe(res);
      } else {
        res.writeHead(200, {
          "Content-Length": fileSize,
          "Content-Type": contentType,
          "Accept-Ranges": "bytes",
          "Cache-Control": cacheHeader,
        });

        fs.createReadStream(filePath).pipe(res);
      }
    } catch {
      res.status(500).send("Error streaming media");
    }
  });

  app.get("/api/media-list", requireCustomerOrAdmin, (req, res) => {
    try {
      const authUser = (req as any).authUser as TokenPayload;
      if (!fs.existsSync(UPLOADS_DIR)) {
        return res.json({ success: true, files: [] });
      }

      const fileNames = fs.readdirSync(UPLOADS_DIR);
      const files = fileNames
        .filter((fn) => !fn.startsWith("."))
        .filter((fn) => {
          if (authUser.role === "super_admin") return true;
          return store.mediaOwners[fn] === authUser.uid;
        })
        .map((fn) => {
          const filePath = path.join(UPLOADS_DIR, fn);
          const stat = fs.statSync(filePath);
          const ext = path.extname(fn).toLowerCase();
          const type = ALLOWED_EXT_FALLBACK[ext] || "image";
          const cleanName = fn.replace(/^\d+_[a-f0-9]+_/, "").replace(/^\d+_/, "");

          return {
            id: fn,
            filename: fn,
            name: cleanName || fn,
            type,
            url: `/api/media/${fn}`,
            size: stat.size,
            uploadedAt: stat.mtime.toISOString(),
          };
        })
        .sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());

      return res.json({ success: true, files });
    } catch {
      return res.status(500).json({ success: false, error: "Failed to list media files" });
    }
  });

  app.delete("/api/media/:filename", requireCustomerOrAdmin, (req, res) => {
    try {
      const authUser = (req as any).authUser as TokenPayload;
      const rawParam = String(req.params.filename || "");
      if (
        !rawParam ||
        rawParam.includes("..") ||
        rawParam.includes("/") ||
        rawParam.includes("\\") ||
        rawParam.includes("\0") ||
        !/^[a-zA-Z0-9._-]{1,180}$/.test(rawParam)
      ) {
        return res.status(400).json({ success: false, error: "Invalid file path" });
      }
      const filename = path.basename(rawParam);
      const owner = store.mediaOwners[filename];
      if (authUser.role !== "super_admin" && (!owner || owner !== authUser.uid)) {
        return res.status(403).json({ success: false, error: "Not authorized to delete this media file" });
      }
      const uploadsRoot = path.resolve(UPLOADS_DIR);
      const filePath = path.resolve(uploadsRoot, filename);
      if (!filePath.startsWith(uploadsRoot + path.sep)) {
        return res.status(400).json({ success: false, error: "Invalid file path" });
      }
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      delete store.mediaOwners[filename];
      delete store.privateMedia[filename];
      persistStore();
      return res.json({ success: true, message: "File deleted successfully" });
    } catch {
      return res.status(500).json({ success: false, error: "Failed to delete file" });
    }
  });

  // =========================================================================
  // PUBLIC CATALOG, ORDERING & UPI PAYMENT ROUTES
  // =========================================================================
  app.get("/api/public/bootstrap", async (_req, res) => {
    await syncPublicCatalogFromFirestoreIfStale();
    const activeCategories = store.categories
      .filter((c) => c.isActive && (CANONICAL_SLUGS as readonly string[]).includes(c.slug))
      .map((c) => ({
        ...c,
        defaultTheme: CANONICAL_THEME_BY_SLUG[c.slug as CanonicalSlug],
      }))
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    const categoryMeta = store.categories
      .filter((c) => (CANONICAL_SLUGS as readonly string[]).includes(c.slug))
      .map((c) => ({
        slug: c.slug,
        isActive: Boolean(c.isActive),
        updatedAt: c.updatedAt || SEED_BASELINE_ISO,
      }));
    const activePackages = store.packages
      .filter((p) => p.isActive)
      .sort((a, b) => a.price - b.price);

    return res.json({
      success: true,
      categories: activeCategories,
      categoryMeta,
      packages: activePackages,
      settings: store.platformSettings,
    });
  });

  app.post("/api/public/orders", orderRateLimiter, async (req, res) => {
    // Allow verified Google Sign-In, logged-in Express customer, or direct guest checkout (no Gmail signup required).
    const authHeader = String(req.headers.authorization || "");
    const bearerIdToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const bodyIdToken = typeof req.body.firebaseIdToken === "string" ? req.body.firebaseIdToken.trim() : "";
    const idTokenToVerify = bodyIdToken || bearerIdToken;
    const verifiedGoogleUser = idTokenToVerify
      ? await verifyFirebaseIdTokenWithGoogle(idTokenToVerify)
      : null;
    const anonGuestUser =
      !verifiedGoogleUser && idTokenToVerify
        ? await verifyFirebaseIdTokenAllowAnonymous(idTokenToVerify)
        : null;
    const expressCustomer =
      !verifiedGoogleUser && !anonGuestUser ? authenticateRequest(req, "customer") : null;

    await syncPublicCatalogFromFirestoreIfStale();
    const customerName = sanitizeText(req.body.customerName, 120);
    const customerMobile = sanitizeText(req.body.customerMobile, 30);
    const rawEmailInput = sanitizeText(
      verifiedGoogleUser?.email || req.body.customerEmail,
      200
    ).toLowerCase();
    const partnerName = sanitizeText(req.body.partnerName, 120);
    const categoryId = sanitizeText(req.body.categoryId, 128);
    const packageId = sanitizeText(req.body.packageId, 128);
    const occasionDate = sanitizeText(req.body.occasionDate, 40);
    const relationshipNote = sanitizeText(req.body.relationshipNote, 1000);

    const normalizedMobileDigits = customerMobile.replace(/\D+/g, "");
    if (customerName.length < 2) {
      return res.status(400).json({
        success: false,
        error: "Please enter your full name (at least 2 characters).",
      });
    }
    if (normalizedMobileDigits.length < 8 || normalizedMobileDigits.length > 15) {
      return res.status(400).json({
        success: false,
        error: "Please enter a valid 8–15 digit mobile number.",
      });
    }
    if (!partnerName) {
      return res.status(400).json({
        success: false,
        error: "Please enter your partner's name.",
      });
    }
    if (rawEmailInput && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(rawEmailInput)) {
      return res.status(400).json({
        success: false,
        error: "Please enter a valid email address.",
      });
    }
    if (!categoryId || !packageId) {
      return res.status(400).json({
        success: false,
        error: "Please select an occasion category and package.",
      });
    }

    const category = store.categories.find(
      (c) =>
        c.id === categoryId &&
        c.isActive &&
        (CANONICAL_SLUGS as readonly string[]).includes(c.slug)
    );
    const pkg = store.packages.find((p) => p.id === packageId && p.isActive);
    if (!category || !pkg) {
      return res.status(400).json({ success: false, error: "Selected category or package is unavailable." });
    }

    const customerEmail =
      rawEmailInput || `${normalizedMobileDigits}@customer.lovewish.local`;

    // Authoritative server-calculated amount
    const authoritativeAmount = Number(pkg.price);
    const now = new Date().toISOString();

    // Bind to verified Google UID or active Express session when present.
    // For unauthenticated repeat guest orders, reuse an EXISTING pending unactivated guest record ONLY
    // when BOTH real email and mobile match exactly (never touch or expose active accounts).
    let customer = verifiedGoogleUser?.emailVerified
      ? store.users.find((u) => u.uid === verifiedGoogleUser.uid)
      : expressCustomer
        ? store.users.find((u) => u.uid === expressCustomer.uid)
        : anonGuestUser
          ? store.users.find((u) => u.uid === anonGuestUser.uid)
          : undefined;

    const isGuestCheckout = !verifiedGoogleUser?.emailVerified && !expressCustomer;

    if (!customer && !anonGuestUser && rawEmailInput && !isSyntheticEmail(rawEmailInput)) {
      customer = store.users.find(
        (u) =>
          u.role === "customer" &&
          u.status === "pending" &&
          !u.passwordHash &&
          isLegacyGuestUid(u.uid) &&
          u.email.toLowerCase() === rawEmailInput &&
          phonesMatch(u.mobile, customerMobile)
      );
    }

    if (!customer) {
      const assignedUid = verifiedGoogleUser?.emailVerified
        ? verifiedGoogleUser.uid
        : anonGuestUser
          ? anonGuestUser.uid
          : `cust_${crypto.randomBytes(6).toString("hex")}`;
      customer = {
        uid: assignedUid,
        email: customerEmail,
        fullName: customerName,
        mobile: customerMobile,
        role: "customer",
        status: "pending",
        createdAt: now,
        updatedAt: now,
      };
      store.users.push(customer);
    } else {
      customer.fullName = customerName || customer.fullName;
      customer.mobile = customerMobile || customer.mobile;
      if (rawEmailInput && isSyntheticEmail(customer.email)) {
        customer.email = rawEmailInput;
      }
      customer.updatedAt = now;
    }

    const orderId = `ord_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
    const orderCode = `LW-${new Date().getFullYear()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const orderAccessToken = crypto.randomBytes(24).toString("hex");
    const orderAccessTokenHash = sha256Hex(orderAccessToken);
    const orderAccessTokenExpiresAt = new Date(Date.now() + ORDER_ACCESS_TOKEN_TTL_MS).toISOString();
    const paymentId = `pay_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;

    const order = {
      id: orderId,
      orderCode,
      customerUid: customer.uid,
      customerName,
      customerMobile,
      customerEmail: customer.email,
      partnerName,
      categoryId: category.id,
      categorySlug: category.slug,
      categoryName: category.name,
      packageId: pkg.id,
      packageName: pkg.name,
      occasionDate,
      relationshipNote,
      amount: authoritativeAmount,
      currency: "INR",
      status: "pending_payment",
      paymentStatus: "pending",
      isGuestOrder: isGuestCheckout,
      orderAccessTokenHash,
      orderAccessTokenExpiresAt,
      createdAt: now,
      updatedAt: now,
    };

    const payment = {
      id: paymentId,
      orderId,
      orderCode,
      customerUid: customer.uid,
      customerName,
      customerMobile,
      amount: authoritativeAmount,
      method: "upi",
      upiId: store.platformSettings.upiId,
      utrNumber: "",
      screenshotUrl: "",
      status: "pending",
      createdAt: now,
      updatedAt: now,
    };

    store.orders.unshift(order);
    store.payments.unshift(payment);
    logActivity({
      actorUid: customer.uid,
      actorEmail: customer.email,
      actorRole: "customer",
      action: "ORDER_CREATED",
      targetType: "order",
      targetId: orderId,
      details: `${orderCode} for ${category.name} (${pkg.name}) — ₹${authoritativeAmount}`,
    });
    persistStore();

    return res.json({
      success: true,
      order: stripSensitiveOrderFields(order),
      payment: stripSensitivePaymentFields(payment),
      orderAccessToken,
    });
  });

  app.get("/api/public/orders/:orderId", async (req, res) => {
    const orderId = sanitizeText(req.params.orderId, 128);
    const tokenParam = sanitizeText(req.query.token, 128);
    const authUser = authenticateRequest(req);
    const guestFbUser = await resolveGuestOrderFirebaseAuth(req);

    if (!store.orders.some((o) => o.id === orderId || o.orderCode === orderId)) {
      await recoverGuestOrderFromFirestoreIfNeeded(orderId, req);
    }

    const order = store.orders.find((o) => o.id === orderId || o.orderCode === orderId);
    if (!order) {
      return res.status(404).json({ success: false, error: "Order not found" });
    }

    const isOwnerOrAdmin =
      (authUser && (authUser.role === "super_admin" || authUser.uid === order.customerUid)) ||
      (guestFbUser && guestFbUser.uid === order.customerUid) ||
      isGuestOrderAccessTokenValid(order, tokenParam);

    if (!isOwnerOrAdmin) {
      return res.status(403).json({ success: false, error: "Invalid or expired order access token" });
    }

    const payment = store.payments.find((p) => p.orderId === order.id);
    return res.json({
      success: true,
      order: stripSensitiveOrderFields(order),
      payment: stripSensitivePaymentFields(payment),
      settings: store.platformSettings,
    });
  });

  app.post("/api/public/orders/:orderId/payment-proof", async (req, res) => {
    const orderId = sanitizeText(req.params.orderId, 128);
    const accessToken = sanitizeText(req.body.accessToken, 128);
    const utrNumber = sanitizeText(req.body.utrNumber, 100);
    const rawScreenshotUrl =
      typeof req.body.screenshotUrl === "string" ? req.body.screenshotUrl.trim() : "";
    const isPrivateFirestoreProof = /^firestore:payments\/[a-zA-Z0-9_-]{1,128}\/proof\/latest$/.test(
      rawScreenshotUrl
    );
    const screenshotUrl = isPrivateFirestoreProof
      ? rawScreenshotUrl
      : sanitizeSafeUrl(rawScreenshotUrl);
    const authUser = authenticateRequest(req);
    const guestFbUser = await resolveGuestOrderFirebaseAuth(req);

    if (!store.orders.some((o) => o.id === orderId || o.orderCode === orderId)) {
      await recoverGuestOrderFromFirestoreIfNeeded(orderId, req);
    }

    const order = store.orders.find((o) => o.id === orderId || o.orderCode === orderId);
    if (!order) {
      return res.status(404).json({ success: false, error: "Order not found" });
    }

    const isAuthorized =
      (authUser && (authUser.role === "super_admin" || authUser.uid === order.customerUid)) ||
      (guestFbUser && guestFbUser.uid === order.customerUid) ||
      isGuestOrderAccessTokenValid(order, accessToken);

    if (!isAuthorized) {
      return res.status(403).json({ success: false, error: "Not authorized to submit proof for this order" });
    }

    if (!utrNumber && !screenshotUrl) {
      return res.status(400).json({
        success: false,
        error: "Please enter a UPI transaction / UTR reference number or upload a payment screenshot.",
      });
    }
    if (utrNumber && !/^[a-zA-Z0-9_-]{6,40}$/.test(utrNumber)) {
      return res.status(400).json({
        success: false,
        error: "Please enter a valid UPI UTR / Transaction Reference Number (at least 6 alphanumeric characters).",
      });
    }

    const payment = store.payments.find((p) => p.orderId === order.id);
    if (!payment) {
      return res.status(404).json({ success: false, error: "Payment record not found" });
    }

    if (isPaidStatus(payment.status) || order.status === "approved" || order.status === "cancelled") {
      return res.status(409).json({ success: false, error: "This order is already finalized and cannot accept new payment proofs." });
    }

    const now = new Date().toISOString();
    payment.utrNumber = utrNumber || payment.utrNumber;
    if (screenshotUrl) payment.screenshotUrl = screenshotUrl;
    payment.status = "submitted";
    payment.updatedAt = now;

    // CRITICAL: Keep customer account pending until Super Admin verifies payment!
    order.status = "payment_submitted";
    order.paymentStatus = "submitted";
    order.updatedAt = now;

    logActivity({
      actorUid: order.customerUid,
      actorEmail: order.customerEmail,
      actorRole: "customer",
      action: "UPI_PROOF_SUBMITTED",
      targetType: "payment",
      targetId: payment.id,
      details: `UTR: ${utrNumber || "Screenshot only"} for ${order.orderCode}`,
    });
    persistStore();

    return res.json({
      success: true,
      order: stripSensitiveOrderFields(order),
      payment: stripSensitivePaymentFields(payment),
    });
  });

  // =========================================================================
  // PUBLIC UNIQUE SURPRISE SHARING ROUTE (/s/:shareId) — ZERO PII, NO LOGIN
  // =========================================================================
  app.get("/api/public/surprises/:shareId", async (req, res) => {
    const shareId = sanitizeText(req.params.shareId, 128);
    let project = store.surpriseProjects.find((p) => p.shareId === shareId || p.id === shareId);

    // Check public Firestore share to serve newest edits or recover after server restart
    const fsShare = await fetchPublicFirestoreDoc("publicShares", shareId);
    if (fsShare.status === 200 && fsShare.data) {
      const cloudDoc = fsShare.data;
      if (!project) {
        if (!cloudDoc.isActive || !cloudDoc.isPublic) {
          return res.status(403).json({
            success: false,
            error: "This surprise link is currently deactivated or awaiting activation.",
          });
        }
        const hydratedProject = {
          id: cloudDoc.projectId || cloudDoc.id || shareId,
          shareId: cloudDoc.shareId || shareId,
          ownerUid: "",
          orderId: "",
          categoryId: cloudDoc.categoryId || "",
          categorySlug: cloudDoc.categorySlug,
          title: cloudDoc.title || "LoveWish Surprise",
          isPublic: Boolean(cloudDoc.isPublic),
          isActive: Boolean(cloudDoc.isActive),
          siteLockPasswordHash: cloudDoc.siteLockPasswordHash || "",
          config: cloudDoc.config,
          viewCount: Number(cloudDoc.viewCount || 0),
          createdAt: cloudDoc.updatedAt || new Date().toISOString(),
          updatedAt: cloudDoc.updatedAt || new Date().toISOString(),
        };
        store.surpriseProjects.unshift(hydratedProject);
        project = hydratedProject;
      } else if (isIncomingProjectNewer(project, cloudDoc)) {
        project.title = cloudDoc.title || project.title;
        project.isPublic = Boolean(cloudDoc.isPublic);
        project.isActive = Boolean(cloudDoc.isActive);
        project.siteLockPasswordHash =
          cloudDoc.siteLockPasswordHash || project.siteLockPasswordHash || "";
        project.config = {
          ...(project.config || {}),
          ...(cloudDoc.config || {}),
          experience: {
            ...(project.config?.experience || {}),
            ...(cloudDoc.config?.experience || {}),
          },
        };
        project.updatedAt = cloudDoc.updatedAt || project.updatedAt;
      }
    }

    if (!project) {
      return res.status(404).json({ success: false, error: "Surprise link not found" });
    }

    const owner = project.ownerUid
      ? store.users.find((u) => u.uid === project!.ownerUid)
      : undefined;
    if (!project.isActive || !project.isPublic || (owner && owner.status !== "active")) {
      return res.status(403).json({
        success: false,
        error: "This surprise link is currently deactivated or awaiting activation.",
      });
    }

    project.viewCount = (project.viewCount || 0) + 1;
    persistStore();

    // Strip siteLockPassword, customizationPassword & mediaLibrary metadata before sending to recipient.
    // Never expose password hashes in public API responses and never return private content while locked.
    const siteLockRequired = isProjectSiteLocked(project);
    const hasSiteLockPassword = hasSiteLockPasswordConfigured(project);
    const isUnlocked = !siteLockRequired || hasValidSurpriseUnlockGrant(req, project.shareId, project.id);
    const responseConfig = isUnlocked
      ? {
          ...sanitizeProjectConfigForRecipient(project.config),
          siteLockEnabled: siteLockRequired,
        }
      : sanitizeLockedProjectConfig(project.config);

    return res.json({
      success: true,
      locked: !isUnlocked,
      siteLockRequired,
      hasSiteLockPassword,
      project: {
        id: project.id,
        shareId: project.shareId,
        categoryId: project.categoryId,
        categorySlug: project.categorySlug,
        title: project.title,
        isPublic: project.isPublic,
        isActive: project.isActive,
        viewCount: project.viewCount,
        updatedAt: project.updatedAt,
        config: responseConfig,
      },
    });
  });

  app.post(
    "/api/public/surprises/:shareId/unlock",
    unlockRateLimiter,
    unlockPerLinkRateLimiter,
    async (req, res) => {
      const shareId = sanitizeText(req.params.shareId, 128);
      const entered = typeof req.body?.password === "string" ? req.body.password.trim() : "";
      let project = store.surpriseProjects.find((p) => p.shareId === shareId || p.id === shareId);

      if (!project) {
        const fsShare = await fetchPublicFirestoreDoc("publicShares", shareId);
        if (fsShare.status === 200 && fsShare.data) {
          const cloudDoc = fsShare.data;
          if (cloudDoc.isActive && cloudDoc.isPublic) {
            project = {
              id: cloudDoc.projectId || cloudDoc.id || shareId,
              shareId: cloudDoc.shareId || shareId,
              ownerUid: "",
              orderId: "",
              categoryId: cloudDoc.categoryId || "",
              categorySlug: cloudDoc.categorySlug,
              title: cloudDoc.title || "LoveWish Surprise",
              isPublic: Boolean(cloudDoc.isPublic),
              isActive: Boolean(cloudDoc.isActive),
              siteLockPasswordHash: cloudDoc.siteLockPasswordHash || "",
              config: cloudDoc.config,
              viewCount: Number(cloudDoc.viewCount || 0),
              createdAt: cloudDoc.updatedAt || new Date().toISOString(),
              updatedAt: cloudDoc.updatedAt || new Date().toISOString(),
            };
            store.surpriseProjects.unshift(project);
          }
        }
      }

      const owner = project?.ownerUid
        ? store.users.find((u) => u.uid === project!.ownerUid)
        : undefined;
      if (!project || !project.isActive || !project.isPublic || (owner && owner.status !== "active")) {
        return res.status(404).json({ success: false, error: "Surprise link is inactive or not found." });
      }

      const siteLockRequired = isProjectSiteLocked(project);
      if (!siteLockRequired) {
        return res.json({
          success: true,
          locked: false,
          siteLockRequired: false,
          hasSiteLockPassword: false,
          project: {
            id: project.id,
            shareId: project.shareId,
            categoryId: project.categoryId,
            categorySlug: project.categorySlug,
            title: project.title,
            isPublic: project.isPublic,
            isActive: project.isActive,
            viewCount: project.viewCount,
            updatedAt: project.updatedAt,
            config: {
              ...sanitizeProjectConfigForRecipient(project.config),
              siteLockEnabled: false,
            },
          },
        });
      }

      if (!hasSiteLockPasswordConfigured(project)) {
        return res.status(403).json({
          success: false,
          error:
            "This surprise is locked, but its access password has not been configured yet. Please contact the creator.",
        });
      }

      if (!entered) {
        return res.status(400).json({
          success: false,
          error: "Please enter the password to unlock this surprise.",
        });
      }

      const expectedHash = String(project.siteLockPasswordHash || "").trim();
      const legacyPlaintext =
        typeof project.config?.siteLockPassword === "string"
          ? project.config.siteLockPassword.trim()
          : "";
      let valid = false;

      if (expectedHash.includes(":")) {
        valid = verifyPassword(entered, expectedHash);
      } else if (/^[a-f0-9]{64}$/i.test(expectedHash)) {
        // Legacy unsalted lowercase SHA-256 hash compatibility for existing customer projects
        valid = timingSafeStringEqual(sha256Hex(entered.toLowerCase()), expectedHash.toLowerCase());
      } else if (legacyPlaintext) {
        valid =
          timingSafeStringEqual(entered, legacyPlaintext) ||
          timingSafeStringEqual(entered.toLowerCase(), legacyPlaintext.toLowerCase());
        if (valid) {
          // Immediately migrate legacy plaintext password to salted scrypt hash
          project.siteLockPasswordHash = hashPassword(legacyPlaintext);
          project.config.siteLockPassword = "";
          persistStore();
        }
      }

      if (!valid) {
        return res.status(401).json({
          success: false,
          error: "Incorrect password. Please try again.",
        });
      }

      const unlockToken = signSurpriseUnlockToken(project.shareId, project.id, HMAC_SECRET);
      setSurpriseUnlockCookie(res, unlockToken);

      return res.json({
        success: true,
        locked: false,
        siteLockRequired: true,
        hasSiteLockPassword: true,
        unlockToken,
        project: {
          id: project.id,
          shareId: project.shareId,
          categoryId: project.categoryId,
          categorySlug: project.categorySlug,
          title: project.title,
          isPublic: project.isPublic,
          isActive: project.isActive,
          viewCount: project.viewCount,
          updatedAt: project.updatedAt,
          config: {
            ...sanitizeProjectConfigForRecipient(project.config),
            siteLockEnabled: true,
          },
        },
      });
    }
  );

  app.post("/api/public/surprises/:shareId/interact", interactRateLimiter, async (req, res) => {
    const shareId = sanitizeText(req.params.shareId, 128);
    let project = store.surpriseProjects.find((p) => p.shareId === shareId || p.id === shareId);

    if (!project) {
      const fsShare = await fetchPublicFirestoreDoc("publicShares", shareId);
      if (fsShare.status === 200 && fsShare.data) {
        const cloudDoc = fsShare.data;
        if (cloudDoc.isActive && cloudDoc.isPublic) {
          project = {
            id: cloudDoc.projectId || cloudDoc.id || shareId,
            shareId: cloudDoc.shareId || shareId,
            ownerUid: "",
            orderId: "",
            categoryId: cloudDoc.categoryId || "",
            categorySlug: cloudDoc.categorySlug,
            title: cloudDoc.title || "LoveWish Surprise",
            isPublic: Boolean(cloudDoc.isPublic),
            isActive: Boolean(cloudDoc.isActive),
            siteLockPasswordHash: cloudDoc.siteLockPasswordHash || "",
            config: cloudDoc.config,
            viewCount: Number(cloudDoc.viewCount || 0),
            createdAt: cloudDoc.updatedAt || new Date().toISOString(),
            updatedAt: cloudDoc.updatedAt || new Date().toISOString(),
          };
          store.surpriseProjects.unshift(project);
        }
      }
    }

    const owner = project?.ownerUid
      ? store.users.find((u) => u.uid === project!.ownerUid)
      : undefined;
    if (!project || !project.isActive || !project.isPublic || (owner && owner.status !== "active")) {
      return res.status(404).json({ success: false, error: "Surprise link is inactive or not found" });
    }
    if (
      isProjectSiteLocked(project) &&
      !hasValidSurpriseUnlockGrant(req, project.shareId, project.id)
    ) {
      return res.status(403).json({
        success: false,
        error: "Please unlock this surprise before interacting.",
      });
    }

    const { coupons, redeemedCouponIds, sealedWish, sealedWishDate, proposalAnswered } = req.body;
    const requestedRedeemIds = new Set<string>();
    if (Array.isArray(redeemedCouponIds)) {
      redeemedCouponIds.slice(0, 30).forEach((id) => {
        if (typeof id === "string" && id.trim()) requestedRedeemIds.add(id.trim());
      });
    } else if (Array.isArray(coupons)) {
      coupons.slice(0, 30).forEach((c: any) => {
        if (c && typeof c.id === "string" && c.redeemed === true) {
          requestedRedeemIds.add(c.id);
        }
      });
    }

    if (requestedRedeemIds.size > 0 && Array.isArray(project.config.coupons)) {
      const todayLabel = new Date().toLocaleDateString();
      project.config.coupons = project.config.coupons.map((existingCoupon: any) => {
        if (!existingCoupon.redeemed && requestedRedeemIds.has(existingCoupon.id)) {
          return {
            ...existingCoupon,
            redeemed: true,
            redeemedDate: existingCoupon.redeemedDate || todayLabel,
          };
        }
        return existingCoupon;
      });
    }

    if (typeof sealedWish === "string" && sealedWish.trim()) {
      const cleanWish = sealedWish.trim().slice(0, 500);
      const dateStr = sanitizeText(sealedWishDate, 60) || new Date().toLocaleDateString();
      project.config.sealedWish = cleanWish;
      project.config.sealedWishDate = dateStr;
      const history = Array.isArray(project.config.sealedWishesHistory)
        ? project.config.sealedWishesHistory
        : [];
      project.config.sealedWishesHistory = [{ id: `${Date.now()}`, wish: cleanWish, date: dateStr }, ...history.slice(0, 20)];
    }

    if (proposalAnswered === "yes" || proposalAnswered === "thinking") {
      project.config.experience = {
        ...(project.config.experience || {}),
        proposalAnswered,
        proposalAnsweredAt: new Date().toISOString(),
      };
    }

    project.config.customizationVersion = getConfigCustomizationVersion(project.config) + 1;
    project.updatedAt = new Date().toISOString();
    persistStore();

    return res.json({
      success: true,
      config: sanitizeProjectConfigForRecipient(project.config),
    });
  });

  // =========================================================================
  // AUTHENTICATION ROUTES (Customer + Verified Firebase Exchange + Setup)
  // =========================================================================
  app.post("/api/auth/login", authRateLimiter, (req, res) => {
    const identifier = sanitizeText(req.body.identifier, 200).toLowerCase();
    const password = typeof req.body.password === "string" ? req.body.password : "";

    if (!identifier || !password) {
      return res.status(400).json({ success: false, error: "Email/mobile and password are required." });
    }

    const identifierDigits = identifier.replace(/\D+/g, "");
    const identifierIsPhone = !identifier.includes("@") && identifierDigits.length >= 8;
    const candidates = store.users.filter((u) => {
      if (u.email.toLowerCase() === identifier) return true;
      if (!u.mobile) return false;
      const userDigits = u.mobile.replace(/\D+/g, "");
      if (u.mobile.replace(/\s+/g, "") === identifier.replace(/\s+/g, "")) return true;
      if (identifierIsPhone && userDigits) {
        return (
          userDigits === identifierDigits ||
          (userDigits.length >= 10 &&
            identifierDigits.length >= 10 &&
            userDigits.slice(-10) === identifierDigits.slice(-10))
        );
      }
      return false;
    });

    // Prefer matching active account with valid password when multiple records share a mobile/email
    const matchingPasswordUsers = candidates.filter(
      (u) => u.passwordHash && verifyPassword(password, u.passwordHash)
    );
    const user =
      matchingPasswordUsers.find((u) => u.status === "active") ||
      matchingPasswordUsers[0] ||
      candidates.find((u) => u.status === "active") ||
      candidates[0];

    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ success: false, error: "Invalid login credentials." });
    }

    if (user.status === "pending") {
      return res.status(403).json({
        success: false,
        error: "Your payment is still pending Super Admin verification. Access unlocks once approved.",
      });
    }

    if (user.status !== "active") {
      return res.status(403).json({
        success: false,
        error: `Your account is ${user.status}. Please contact LoveWish support.`,
      });
    }

    const token = signSessionToken({ uid: user.uid, email: user.email, role: "customer" }, HMAC_SECRET);
    setSessionCookie(res, CUSTOMER_COOKIE_NAME, token);
    return res.json({
      success: true,
      token,
      user: formatSessionUserPayload(user),
    });
  });

  app.get("/api/auth/session", (req, res) => {
    const custPayload = authenticateRequest(req, "customer");
    const adminPayload = authenticateRequest(req, "super_admin");
    let customerUser = null;
    if (custPayload && custPayload.role === "customer") {
      const u = store.users.find((x) => x.uid === custPayload.uid);
      if (u && (u.status === "active" || u.status === "pending")) {
        customerUser = formatSessionUserPayload(u);
      }
    }
    let adminUser = null;
    if (adminPayload && adminPayload.role === "super_admin") {
      adminUser = {
        uid: adminPayload.uid,
        email: adminPayload.email,
        fullName: "Super Admin",
        role: "super_admin" as const,
        status: "active" as const,
      };
    }
    return res.json({ success: true, customerUser, adminUser });
  });

  app.post("/api/auth/logout", (_req, res) => {
    clearSessionCookie(res, CUSTOMER_COOKIE_NAME);
    return res.json({ success: true });
  });

  app.post("/api/auth/firebase-exchange", async (req, res) => {
    const idToken = typeof req.body?.idToken === "string" ? req.body.idToken.trim() : "";
    const roleHint = typeof req.body?.roleHint === "string" ? req.body.roleHint : undefined;
    if (!idToken) {
      return res.status(401).json({
        success: false,
        error: "Missing Firebase ID token.",
      });
    }
    const verified = await verifyFirebaseIdTokenWithGoogle(idToken);
    if (!verified || !verified.emailVerified) {
      return res.status(401).json({
        success: false,
        error: "Could not verify Google/Firebase account credentials. Ensure email is verified.",
      });
    }

    const emailLower = verified.email.toLowerCase();
    const isBootstrappedAdmin =
      ADMIN_OWNER_EMAILS.includes(emailLower) ||
      store.admins.some((a) => a.email.toLowerCase() === emailLower);

    if (roleHint === "admin") {
      if (!isBootstrappedAdmin) {
        return res.status(403).json({
          success: false,
          error: "This Google account is not authorized as a Super Admin.",
        });
      }
      const token = signSessionToken(
        { uid: verified.uid, email: emailLower, role: "super_admin" },
        HMAC_SECRET
      );
      setSessionCookie(res, ADMIN_COOKIE_NAME, token);
      return res.json({
        success: true,
        token,
        user: {
          uid: verified.uid,
          email: emailLower,
          fullName: verified.displayName || "Super Admin",
          role: "super_admin",
          status: "active",
        },
      });
    }

    // Customer login via Google or Firebase Email/Password
    // Recover customer record + owned orders/projects securely from Firestore using their OWN verified ID token after server restarts.
    const uidMatch = store.users.find((u) => u.uid === verified.uid);
    const emailMatches = store.users.filter((u) => u.email.toLowerCase() === emailLower);
    let duplicateEmailConflict = emailMatches.length > 1;
    let duplicateCount = emailMatches.length;

    // Never silently pick the first duplicate email account!
    if (!uidMatch && emailMatches.length > 1) {
      logActivity({
        actorUid: verified.uid,
        actorEmail: emailLower,
        actorRole: "customer",
        action: "DUPLICATE_EMAIL_LOGIN_CONFLICT",
        targetType: "user",
        targetId: verified.uid,
        details: `Blocked automatic login selection for ${emailLower}: ${emailMatches.length} matching records exist. Awaiting Super Admin reconciliation.`,
      });
      persistStore();
      return res.status(409).json({
        success: false,
        code: "DUPLICATE_EMAIL_CONFLICT",
        duplicateCount: emailMatches.length,
        error:
          "Multiple accounts share this email address. For your safety, please contact LoveWish support (Super Admin) to reconcile your records before signing in.",
      });
    }

    let existingCustomer = uidMatch || emailMatches[0];

    if (!existingCustomer) {
      const fsUserRes = await fetchAuthenticatedFirestoreDoc("users", verified.uid, idToken);
      if (fsUserRes.status === 200 && fsUserRes.data && fsUserRes.data.uid === verified.uid) {
        const u = fsUserRes.data;
        const hydratedUser: StoreData["users"][number] = {
          uid: verified.uid,
          email: String(u.email || emailLower).toLowerCase(),
          fullName: sanitizeText(u.fullName || verified.displayName || "Customer", 120),
          mobile: sanitizeText(u.mobile || "", 30),
          role: "customer",
          status: (["pending", "active", "suspended", "deactivated"].includes(u.status)
            ? u.status
            : "pending") as StoreData["users"][number]["status"],
          createdAt: String(u.createdAt || new Date().toISOString()),
          updatedAt: String(u.updatedAt || new Date().toISOString()),
        };
        store.users.push(hydratedUser);
        existingCustomer = hydratedUser;

        const [fsOrders, fsPayments, fsProjects] = await Promise.all([
          fetchCustomerScopedDocsFromFirestore("orders", "customerUid", verified.uid, idToken),
          fetchCustomerScopedDocsFromFirestore("payments", "customerUid", verified.uid, idToken),
          fetchCustomerScopedDocsFromFirestore("surpriseProjects", "ownerUid", verified.uid, idToken),
        ]);
        if (Array.isArray(fsOrders)) {
          for (const ord of fsOrders) {
            if (ord?.id && ord.customerUid === verified.uid && !store.orders.some((o) => o.id === ord.id)) {
              const { orderAccessToken: _rawTok, ...safeOrd } = ord;
              store.orders.push({
                ...safeOrd,
                orderAccessTokenHash:
                  typeof safeOrd.orderAccessTokenHash === "string" &&
                  /^[a-f0-9]{64}$/.test(safeOrd.orderAccessTokenHash)
                    ? safeOrd.orderAccessTokenHash
                    : undefined,
              });
            }
          }
        }
        if (Array.isArray(fsPayments)) {
          for (const pay of fsPayments) {
            if (pay?.id && pay.customerUid === verified.uid && !store.payments.some((p) => p.id === pay.id)) {
              const { setupToken: _rawSt, setupTokenHash: _rawSth, ...safePay } = pay;
              store.payments.push(safePay);
            }
          }
        }
        if (Array.isArray(fsProjects)) {
          for (const proj of fsProjects) {
            if (
              proj?.id &&
              proj.ownerUid === verified.uid &&
              !store.surpriseProjects.some((p) => p.id === proj.id)
            ) {
              store.surpriseProjects.push(proj);
            }
          }
        }
        persistStore();
      }
    } else {
      // Backfill any orders/payments/projects missing in memory after a partial hydration or restart
      const userOrders = store.orders.filter((o) => o.customerUid === verified.uid);
      const missingPayment = userOrders.some((o) => !store.payments.some((p) => p.orderId === o.id));
      if (missingPayment || userOrders.length === 0) {
        const [fsOrders, fsPayments, fsProjects] = await Promise.all([
          fetchCustomerScopedDocsFromFirestore("orders", "customerUid", verified.uid, idToken),
          fetchCustomerScopedDocsFromFirestore("payments", "customerUid", verified.uid, idToken),
          fetchCustomerScopedDocsFromFirestore("surpriseProjects", "ownerUid", verified.uid, idToken),
        ]);
        let changed = false;
        if (Array.isArray(fsOrders)) {
          for (const ord of fsOrders) {
            if (ord?.id && ord.customerUid === verified.uid && !store.orders.some((o) => o.id === ord.id)) {
              const { orderAccessToken: _rawTok, ...safeOrd } = ord;
              store.orders.push({
                ...safeOrd,
                orderAccessTokenHash:
                  typeof safeOrd.orderAccessTokenHash === "string" &&
                  /^[a-f0-9]{64}$/.test(safeOrd.orderAccessTokenHash)
                    ? safeOrd.orderAccessTokenHash
                    : undefined,
              });
              changed = true;
            }
          }
        }
        if (Array.isArray(fsPayments)) {
          for (const pay of fsPayments) {
            if (pay?.id && pay.customerUid === verified.uid && !store.payments.some((p) => p.id === pay.id)) {
              const { setupToken: _rawSt, setupTokenHash: _rawSth, ...safePay } = pay;
              store.payments.push(safePay);
              changed = true;
            }
          }
        }
        if (Array.isArray(fsProjects)) {
          for (const proj of fsProjects) {
            if (
              proj?.id &&
              proj.ownerUid === verified.uid &&
              !store.surpriseProjects.some((p) => p.id === proj.id)
            ) {
              store.surpriseProjects.push(proj);
              changed = true;
            }
          }
        }
        if (changed) persistStore();
      }
    }

    let createdNewAccount = false;
    if (!existingCustomer) {
      // Auto-provision an individual customer account (status: 'pending', zero paid entitlements)
      // matching Firestore Security Rules users/{uid} self-create invariant.
      const requestedName = sanitizeText(req.body?.fullName || req.body?.displayName || "", 120);
      const requestedMobile = sanitizeText(req.body?.mobile || "", 30);
      const mobileDigits = requestedMobile.replace(/\D+/g, "");
      const safeMobile =
        mobileDigits.length >= 8 && mobileDigits.length <= 15 ? requestedMobile : "";
      const fallbackName = sanitizeText(
        verified.displayName || emailLower.split("@")[0] || "Customer",
        120
      );
      const nowIso = new Date().toISOString();
      const newCustomer: StoreData["users"][number] = {
        uid: verified.uid,
        email: emailLower,
        fullName: requestedName.length >= 2 ? requestedName : fallbackName,
        mobile: safeMobile,
        role: "customer",
        status: "pending",
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      store.users.push(newCustomer);
      existingCustomer = newCustomer;
      createdNewAccount = true;
      persistStore();
    }

    if (existingCustomer.status !== "active" && existingCustomer.status !== "pending") {
      return res.status(403).json({
        success: false,
        error: `Your account is ${existingCustomer.status}. Please contact LoveWish support.`,
      });
    }

    let uidMigrated = false;
    const originalExchangeUid = existingCustomer.uid;
    if (originalExchangeUid !== verified.uid) {
      const mig = migrateCustomerUid(originalExchangeUid, verified.uid, emailLower);
      if (mig.targetUser) existingCustomer = mig.targetUser;
      uidMigrated = mig.changed;
      if (uidMigrated) {
        const migNow = new Date().toISOString();
        existingCustomer.pendingUidMigration = {
          oldUid: originalExchangeUid,
          newUid: verified.uid,
          verifiedEmail: emailLower,
          requestedAt: migNow,
          source: "exchange",
        };
        logActivity({
          actorUid: verified.uid,
          actorEmail: emailLower,
          actorRole: "customer",
          action: "UID_MIGRATION_PENDING_ADMIN",
          targetType: "user",
          targetId: verified.uid,
          details: `Firebase exchange migrated ${originalExchangeUid} -> ${verified.uid}; awaiting Admin Firestore reconciliation.`,
        });
      }
    }
    const extraGuestLinked = linkMatchingPendingGuestOrdersByVerifiedEmail(verified.uid, emailLower);
    if (uidMigrated || extraGuestLinked > 0) {
      persistStore();
    }

    const token = signSessionToken(
      { uid: existingCustomer.uid, email: existingCustomer.email, role: "customer" },
      HMAC_SECRET
    );
    setSessionCookie(res, CUSTOMER_COOKIE_NAME, token);
    return res.json({
      success: true,
      token,
      created: createdNewAccount,
      ...(duplicateEmailConflict ? { duplicateEmailConflict: true, duplicateCount } : {}),
      user: formatSessionUserPayload(existingCustomer),
    });
  });

  app.post("/api/auth/firebase-link", requireCustomerOrAdmin, async (req, res) => {
    const authUser = (req as any).authUser as TokenPayload;
    if (authUser.role !== "customer") {
      return res.status(403).json({ success: false, error: "Customer session required" });
    }
    const { idToken } = req.body;
    const verified = await verifyFirebaseIdTokenWithGoogle(idToken);
    if (!verified || !verified.emailVerified) {
      return res.status(401).json({
        success: false,
        error: "A verified Firebase/Google credential is required to link cloud sync.",
      });
    }
    let customer = store.users.find((u) => u.uid === authUser.uid);
    if (!customer) {
      return res.status(404).json({ success: false, error: "Customer account not found" });
    }
    const synthetic = isSyntheticEmail(customer.email);
    if (!synthetic && customer.email.toLowerCase() !== verified.email.toLowerCase()) {
      return res.status(403).json({ success: false, error: "Firebase email does not match account email" });
    }
    let changed = false;
    const originalLinkUid = customer.uid;
    if (originalLinkUid !== verified.uid) {
      const mig = migrateCustomerUid(originalLinkUid, verified.uid, verified.email);
      if (mig.targetUser) customer = mig.targetUser;
      changed = mig.changed;
      if (changed) {
        const migNow = new Date().toISOString();
        customer.pendingUidMigration = {
          oldUid: originalLinkUid,
          newUid: verified.uid,
          verifiedEmail: verified.email.toLowerCase(),
          requestedAt: migNow,
          source: "link",
        };
        logActivity({
          actorUid: verified.uid,
          actorEmail: verified.email.toLowerCase(),
          actorRole: "customer",
          action: "UID_MIGRATION_PENDING_ADMIN",
          targetType: "user",
          targetId: verified.uid,
          details: `Firebase link migrated ${originalLinkUid} -> ${verified.uid}; awaiting Admin Firestore reconciliation.`,
        });
      }
    }
    const extraLinked = linkMatchingPendingGuestOrdersByVerifiedEmail(verified.uid, verified.email);
    if (changed || extraLinked > 0) {
      persistStore();
    }
    const token = signSessionToken({ uid: customer.uid, email: customer.email, role: "customer" }, HMAC_SECRET);
    setSessionCookie(res, CUSTOMER_COOKIE_NAME, token);
    return res.json({
      success: true,
      token,
      user: formatSessionUserPayload(customer),
    });
  });

  app.get("/api/auth/setup-info", (req, res) => {
    const token = sanitizeText(req.query.token, 128);
    const found = findSetupTokenEntry(token);
    const entry = found?.entry;
    if (!entry || entry.expiresAt < Date.now()) {
      return res.status(404).json({ success: false, error: "This password setup link is invalid or has expired." });
    }
    const user = store.users.find((u) => u.uid === entry.uid);
    if (!user || user.status !== "active") {
      return res.status(403).json({
        success: false,
        error: "This account is not active or the setup link is unavailable.",
      });
    }
    return res.json({
      success: true,
      email: user.email,
      mobile: user.mobile || "",
      fullName: user.fullName,
      orderCode: entry.orderCode || "",
      purpose: entry.purpose || "setup",
      hasSyntheticEmail: isSyntheticEmail(user.email),
    });
  });

  app.post("/api/auth/complete-setup", authRateLimiter, async (req, res) => {
    const token = sanitizeText(req.body.token, 128);
    const password = typeof req.body.password === "string" ? req.body.password : "";
    const firebaseIdToken = typeof req.body.firebaseIdToken === "string" ? req.body.firebaseIdToken.trim() : "";

    const found = findSetupTokenEntry(token);
    const entry = found?.entry;
    if (!entry || entry.expiresAt < Date.now()) {
      return res.status(400).json({ success: false, error: "Setup link is invalid or expired." });
    }

    let user = store.users.find((u) => u.uid === entry.uid);
    if (!user) {
      return res.status(404).json({ success: false, error: "Customer account not found." });
    }
    if (user.status !== "active") {
      return res.status(403).json({ success: false, error: "Account is not active." });
    }

    const userHasRealEmail = Boolean(user.email && !isSyntheticEmail(user.email));
    if (!firebaseIdToken && userHasRealEmail) {
      return res.status(400).json({
        success: false,
        error: "A verified Firebase authentication token is required to complete setup for this email account.",
      });
    }
    if (!firebaseIdToken && password.trim().length < 6) {
      return res.status(400).json({ success: false, error: "Password must be at least 6 non-space characters long." });
    }

    let firebaseLinked = !isLegacyGuestUid(user.uid);
    let emailVerificationRequired = false;
    const originalUid = user.uid;

    if (firebaseIdToken) {
      const verified = await verifyFirebaseIdTokenWithGoogle(firebaseIdToken);
      if (!verified) {
        return res.status(401).json({
          success: false,
          error: "Could not verify Firebase account token. Please try signing in again.",
        });
      }
      const isMatchingEmail = user.email.toLowerCase() === verified.email.toLowerCase();
      const canUpgradeSynthetic = verified.emailVerified && isSyntheticEmail(user.email);
      if (!isMatchingEmail && !canUpgradeSynthetic) {
        return res.status(403).json({
          success: false,
          error: "Signed-in Firebase email does not match the customer email on this order.",
        });
      }

      if (isMatchingEmail && verified.emailVerified) {
        if (originalUid !== verified.uid) {
          const mig = migrateCustomerUid(originalUid, verified.uid, verified.email);
          if (mig.targetUser) user = mig.targetUser;
          user.pendingUidMigration = {
            oldUid: originalUid,
            newUid: verified.uid,
            verifiedEmail: verified.email.toLowerCase(),
            requestedAt: new Date().toISOString(),
            source: "setup",
          };
          logActivity({
            actorUid: verified.uid,
            actorEmail: verified.email,
            actorRole: "customer",
            action: "UID_MIGRATION_PENDING_ADMIN",
            targetType: "user",
            targetId: verified.uid,
            details: `Cross-device setup linked ${originalUid} -> ${verified.uid}. Queued for Admin Firestore UID reconciliation.`,
          });
        }
        linkMatchingPendingGuestOrdersByVerifiedEmail(verified.uid, verified.email);
        firebaseLinked = true;
      } else if (isMatchingEmail && !verified.emailVerified) {
        // Do not migrate UID before email ownership is verified — prevents verification hijack.
        emailVerificationRequired = true;
      } else if (canUpgradeSynthetic) {
        if (originalUid !== verified.uid) {
          const mig = migrateCustomerUid(originalUid, verified.uid, verified.email);
          if (mig.targetUser) user = mig.targetUser;
          user.pendingUidMigration = {
            oldUid: originalUid,
            newUid: verified.uid,
            verifiedEmail: verified.email.toLowerCase(),
            requestedAt: new Date().toISOString(),
            source: "setup",
          };
          logActivity({
            actorUid: verified.uid,
            actorEmail: verified.email.toLowerCase(),
            actorRole: "customer",
            action: "UID_MIGRATION_PENDING_ADMIN",
            targetType: "user",
            targetId: verified.uid,
            details: `Synthetic-email setup upgraded ${originalUid} -> ${verified.uid}. Queued for Admin Firestore UID reconciliation.`,
          });
        }
        linkMatchingPendingGuestOrdersByVerifiedEmail(verified.uid, verified.email);
        firebaseLinked = true;
      }
    }

    // Store legacy password hash ONLY for synthetic/no-email accounts during migration.
    // Real-email Firebase accounts rely exclusively on Firebase Auth (zero duplicated password storage).
    if (!userHasRealEmail && password.trim().length >= 6) {
      user.passwordHash = hashPassword(password);
    }
    user.updatedAt = new Date().toISOString();
    // Revoke ALL setup/reset tokens for this user to prevent replay of older links
    revokeUserSetupTokens(user.uid);
    if (entry.uid !== user.uid) {
      revokeUserSetupTokens(entry.uid);
    }
    persistStore();

    const sessionToken = signSessionToken({ uid: user.uid, email: user.email, role: "customer" }, HMAC_SECRET);
    setSessionCookie(res, CUSTOMER_COOKIE_NAME, sessionToken);
    return res.json({
      success: true,
      sessionToken,
      firebaseLinked,
      emailVerificationRequired,
      pendingUidMigration: Boolean(user.pendingUidMigration),
      user: formatSessionUserPayload(user),
    });
  });

  app.post("/api/auth/change-password", requireCustomerOrAdmin, (req, res) => {
    const authUser = (req as any).authUser as TokenPayload;
    const currentPassword = typeof req.body.currentPassword === "string" ? req.body.currentPassword : "";
    const newPassword = typeof req.body.newPassword === "string" ? req.body.newPassword : "";

    if (newPassword.trim().length < 6) {
      return res.status(400).json({ success: false, error: "New password must be at least 6 non-space characters." });
    }

    const user = store.users.find((u) => u.uid === authUser.uid);
    if (!user) return res.status(404).json({ success: false, error: "Account not found." });

    // Real-email Firebase-linked accounts MUST update passwords strictly through Firebase Auth.
    // Never create or overwrite a legacy passwordHash for real-email Firebase users.
    const isRealEmailFirebaseUser = !isLegacyGuestUid(user.uid) && !isSyntheticEmail(user.email);
    if (isRealEmailFirebaseUser) {
      return res.status(400).json({
        success: false,
        code: "USE_FIREBASE_PASSWORD_CHANGE",
        error: "Password changes for Firebase Email/Password accounts must be completed through Firebase Authentication.",
      });
    }

    if (!user.passwordHash) {
      return res.status(400).json({
        success: false,
        error: "This legacy account has no password set yet. Use your setup/reset link or link a Firebase Email/Password login.",
      });
    }

    if (!verifyPassword(currentPassword, user.passwordHash)) {
      return res.status(400).json({ success: false, error: "Current password is incorrect." });
    }

    user.passwordHash = hashPassword(newPassword);
    user.updatedAt = new Date().toISOString();
    revokeUserSetupTokens(user.uid);
    persistStore();

    return res.json({ success: true, message: "Password updated successfully." });
  });

  app.post("/api/auth/request-reset", authRateLimiter, (req, res) => {
    const identifier = sanitizeText(req.body.identifier, 200).toLowerCase();
    const user = store.users.find(
      (u) =>
        u.email.toLowerCase() === identifier ||
        (u.mobile && phonesMatch(u.mobile, identifier))
    );
    if (user) {
      logActivity({
        actorUid: user.uid,
        actorEmail: user.email,
        actorRole: "customer",
        action: "PASSWORD_RESET_REQUESTED",
        targetType: "user",
        targetId: user.uid,
        details: `Customer requested password reset for ${identifier}`,
      });
      persistStore();
    }
    return res.json({
      success: true,
      message:
        "If an active account matches that email/mobile, your reset request has been logged for Super Admin or Firebase email reset.",
    });
  });

  // =========================================================================
  // CUSTOMER DASHBOARD & PROJECT ROUTES (Strict Tenant Isolation)
  // =========================================================================
  function checkProjectEntitlement(
    project: any,
    authUser: TokenPayload
  ): { allowed: boolean; status: number; error?: string; order?: any } {
    if (authUser.role === "super_admin") {
      const order = store.orders.find((o) => o.id === project.orderId);
      return { allowed: true, status: 200, order };
    }
    if (project.ownerUid !== authUser.uid) {
      return { allowed: false, status: 403, error: "Access denied to another customer's project." };
    }
    if (!project.isActive) {
      return {
        allowed: false,
        status: 403,
        error: "This surprise project is currently inactive. Please contact support.",
      };
    }
    const order = store.orders.find((o) => o.id === project.orderId);
    if (!order || order.customerUid !== authUser.uid) {
      return {
        allowed: false,
        status: 403,
        error: "No valid purchased order is linked to this project.",
      };
    }
    if (order.status !== "approved") {
      const msg =
        order.status === "rejected" || order.status === "cancelled"
          ? "This order was rejected or cancelled and customization is locked."
          : "Payment for this order is still pending admin approval. Customization unlocks once marked PAID.";
      return { allowed: false, status: 403, error: msg, order };
    }
    const payment = store.payments.find((p) => p.orderId === order.id);
    if (payment && !isPaidStatus(payment.status)) {
      const msg =
        payment.status === "rejected" || payment.status === "refunded"
          ? "Payment was rejected or refunded. Customization is locked."
          : "Payment verification is still pending. Customization unlocks once marked PAID.";
      return { allowed: false, status: 403, error: msg, order };
    }
    return { allowed: true, status: 200, order };
  }

  app.get("/api/customer/entitlements", requireCustomerOrAdmin, async (req, res) => {
    const authUser = (req as any).authUser as TokenPayload;
    await recoverCustomerFromFirestoreIfNeeded(authUser, req);
    const customerOrders = store.orders.filter((o) => o.customerUid === authUser.uid);

    const approvedProjects = store.surpriseProjects
      .filter((p) => checkProjectEntitlement(p, authUser).allowed && p.ownerUid === authUser.uid)
      .map((p) => {
        const order = customerOrders.find((o) => o.id === p.orderId);
        return {
          id: p.id,
          title: p.title,
          shareId: p.shareId,
          categoryId: p.categoryId,
          categorySlug: p.categorySlug,
          packageId: order?.packageId || "",
          packageName: order?.packageName || "",
          orderId: p.orderId,
          orderCode: order?.orderCode || "",
          partnerName: order?.partnerName || p.config?.recipientName || "",
          paymentStatus: "paid" as const,
          updatedAt: p.updatedAt,
        };
      })
      .sort((a, b) => toEpochMs(b.updatedAt) - toEpochMs(a.updatedAt));

    const pendingOrders = customerOrders
      .filter((o) => o.status === "pending_payment" || o.status === "payment_submitted")
      .map((o) => ({
        id: o.id,
        orderCode: o.orderCode,
        categoryId: o.categoryId,
        categorySlug: o.categorySlug,
        packageId: o.packageId,
        packageName: o.packageName,
        partnerName: o.partnerName,
        status: o.status,
        paymentStatus: o.paymentStatus,
        amount: o.amount,
      }));

    const rejectedOrders = customerOrders
      .filter((o) => o.status === "rejected" || o.status === "cancelled")
      .map((o) => ({
        id: o.id,
        orderCode: o.orderCode,
        categoryId: o.categoryId,
        categorySlug: o.categorySlug,
        packageId: o.packageId,
        packageName: o.packageName,
        partnerName: o.partnerName,
        status: o.status,
        paymentStatus: o.paymentStatus,
        amount: o.amount,
      }));

    return res.json({
      success: true,
      entitlements: {
        approvedProjects,
        pendingOrders,
        rejectedOrders,
      },
    });
  });

  app.get("/api/customer/dashboard", requireCustomerOrAdmin, async (req, res) => {
    const authUser = (req as any).authUser as TokenPayload;
    await recoverCustomerFromFirestoreIfNeeded(authUser, req);
    const user = store.users.find((u) => u.uid === authUser.uid);
    if (!user) return res.status(404).json({ success: false, error: "Profile not found" });

    const orders = store.orders
      .filter((o) => o.customerUid === authUser.uid)
      .map(stripSensitiveOrderFields);
    const payments = store.payments
      .filter((p) => p.customerUid === authUser.uid)
      .map(stripSensitivePaymentFields);
    const projects = store.surpriseProjects
      .filter((p) => p.ownerUid === authUser.uid && checkProjectEntitlement(p, authUser).allowed)
      .map(sanitizeProjectForOwner);

    return res.json({
      success: true,
      user: formatSessionUserPayload(user),
      orders,
      payments,
      projects,
    });
  });

  app.put("/api/customer/profile", requireCustomerOrAdmin, (req, res) => {
    const authUser = (req as any).authUser as TokenPayload;
    const user = store.users.find((u) => u.uid === authUser.uid);
    if (!user) return res.status(404).json({ success: false, error: "Profile not found" });

    const fullName = sanitizeText(req.body.fullName, 120);
    const mobile = sanitizeText(req.body.mobile, 30);

    if (fullName.length < 2) {
      return res.status(400).json({ success: false, error: "Full name must be at least 2 characters." });
    }
    const mobileDigits = mobile.replace(/\D+/g, "");
    if (mobile && (mobileDigits.length < 8 || mobileDigits.length > 15)) {
      return res.status(400).json({ success: false, error: "Please enter a valid 8–15 digit mobile number." });
    }

    user.fullName = fullName;
    if (mobile) user.mobile = mobile;
    user.updatedAt = new Date().toISOString();
    persistStore();

    return res.json({
      success: true,
      user: {
        uid: user.uid,
        email: user.email,
        fullName: user.fullName,
        mobile: user.mobile,
        role: user.role,
        status: user.status,
      },
    });
  });

  function setCustomizerCookie(res: express.Response, token: string) {
    res.append(
      "Set-Cookie",
      `${CUSTOMIZER_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${2 * 3600}`
    );
  }

  function hasValidCustomizerGrant(
    req: express.Request,
    authUser: TokenPayload,
    projectId: string
  ): boolean {
    const headerToken = req.headers["x-customization-token"];
    if (
      typeof headerToken === "string" &&
      verifyCustomizerToken(headerToken.trim(), authUser.uid, projectId, HMAC_SECRET)
    ) {
      return true;
    }
    const cookies = parseCookies(req.headers.cookie);
    const cookieToken = cookies[CUSTOMIZER_COOKIE_NAME];
    if (
      cookieToken &&
      verifyCustomizerToken(cookieToken, authUser.uid, projectId, HMAC_SECRET)
    ) {
      return true;
    }
    return false;
  }

  app.get("/api/customer/projects/:projectId", requireCustomerOrAdmin, async (req, res) => {
    const authUser = (req as any).authUser as TokenPayload;
    await recoverCustomerFromFirestoreIfNeeded(authUser, req);
    const project = store.surpriseProjects.find((p) => p.id === req.params.projectId);
    if (!project) return res.status(404).json({ success: false, error: "Project not found" });
    const entitlement = checkProjectEntitlement(project, authUser);
    if (!entitlement.allowed) {
      return res.status(entitlement.status).json({ success: false, error: entitlement.error });
    }
    return res.json({ success: true, project: sanitizeProjectForOwner(project) });
  });

  app.post(
    "/api/customer/projects/:projectId/verify-customization",
    authRateLimiter,
    requireCustomerOrAdmin,
    (req, res) => {
      const authUser = (req as any).authUser as TokenPayload;
      const project = store.surpriseProjects.find((p) => p.id === req.params.projectId);
      if (!project) return res.status(404).json({ success: false, error: "Project not found" });
      const entitlement = checkProjectEntitlement(project, authUser);
      if (!entitlement.allowed) {
        return res.status(entitlement.status).json({ success: false, error: entitlement.error });
      }

      const hasPassword = isProjectCustomizationLocked(project);
      if (!hasPassword) {
        const customizationToken = signCustomizerToken(authUser.uid, project.id, HMAC_SECRET);
        setCustomizerCookie(res, customizationToken);
        return res.json({
          success: true,
          verified: true,
          hasCustomizationPassword: false,
          customizationToken,
        });
      }

      const enteredPassword = typeof req.body?.password === "string" ? req.body.password.trim() : "";
      if (!enteredPassword) {
        return res.status(400).json({
          success: false,
          error: "Please enter your customization password.",
        });
      }

      let valid = false;
      if (typeof project.customizationPasswordHash === "string" && project.customizationPasswordHash.includes(":")) {
        valid = verifyPassword(enteredPassword, project.customizationPasswordHash);
      } else if (typeof project.config?.customizationPassword === "string" && project.config.customizationPassword.trim()) {
        const legacy = project.config.customizationPassword.trim();
        valid = timingSafeStringEqual(enteredPassword, legacy);
        if (valid) {
          // Migrate legacy plaintext customization password to salted scrypt hash immediately
          project.customizationPasswordHash = hashPassword(legacy);
          project.config.customizationPassword = "";
          persistStore();
        }
      }

      if (!valid) {
        return res.status(401).json({
          success: false,
          error: "Incorrect password. Please try again.",
        });
      }

      const customizationToken = signCustomizerToken(authUser.uid, project.id, HMAC_SECRET);
      setCustomizerCookie(res, customizationToken);
      return res.json({
        success: true,
        verified: true,
        hasCustomizationPassword: true,
        customizationToken,
      });
    }
  );

  app.post(
    "/api/customer/projects/:projectId/lock-customization",
    requireCustomerOrAdmin,
    (_req, res) => {
      clearSessionCookie(res, CUSTOMIZER_COOKIE_NAME);
      return res.json({ success: true });
    }
  );

  app.put("/api/customer/projects/:projectId", requireCustomerOrAdmin, (req, res) => {
    const authUser = (req as any).authUser as TokenPayload;
    const project = store.surpriseProjects.find((p) => p.id === req.params.projectId);
    if (!project) return res.status(404).json({ success: false, error: "Project not found" });
    const entitlement = checkProjectEntitlement(project, authUser);
    if (!entitlement.allowed) {
      return res.status(entitlement.status).json({ success: false, error: entitlement.error });
    }

    if (
      authUser.role !== "super_admin" &&
      isProjectCustomizationLocked(project) &&
      !hasValidCustomizerGrant(req, authUser, project.id)
    ) {
      return res.status(403).json({
        success: false,
        error: "Please unlock customization with your password before saving changes.",
      });
    }

    const {
      title,
      isPublic,
      config,
      clearCustomizationPassword,
      clearSiteLockPassword,
      expectedVersion,
    } = req.body;
    const currentVersion = getConfigCustomizationVersion(project.config);
    if (
      typeof expectedVersion === "number" &&
      Number.isFinite(expectedVersion) &&
      expectedVersion > 0 &&
      Math.floor(expectedVersion) < currentVersion
    ) {
      return res.status(409).json({
        success: false,
        error: "A newer version of this project was saved in another tab or device. Please reload before saving again.",
        currentVersion,
        currentProject: sanitizeProjectForOwner(project),
      });
    }
    let issuedCustomizationToken: string | undefined;
    const nextTitle = typeof title === "string" && title.trim() ? sanitizeText(title, 200) : undefined;
    const nextIsPublic = typeof isPublic === "boolean" ? isPublic : undefined;
    if (config && typeof config === "object") {
      const disabledThemes: string[] = Array.isArray(store.platformSettings.disabledThemes)
        ? store.platformSettings.disabledThemes
        : [];
      const linkedOrder = store.orders.find((o) => o.id === project.orderId);
      const linkedPkg = linkedOrder
        ? store.packages.find((p) => p.id === linkedOrder.packageId)
        : undefined;

      const nextConfig: any = {
        ...project.config,
        ...config,
        experience:
          config.experience && typeof config.experience === "object"
            ? {
                ...(project.config?.experience || {}),
                ...config.experience,
              }
            : project.config?.experience,
      };

      const projectSlug = project.categorySlug || linkedOrder?.categorySlug;
      if (projectSlug && (CANONICAL_SLUGS as readonly string[]).includes(projectSlug)) {
        const lockedTheme = CANONICAL_THEME_BY_SLUG[projectSlug as CanonicalSlug];
        if (
          typeof config.occasionCategory === "string" &&
          config.occasionCategory !== projectSlug
        ) {
          return res.status(403).json({
            success: false,
            error: "Projects are locked to their purchased occasion category.",
          });
        }
        if (typeof config.theme === "string" && config.theme !== lockedTheme) {
          return res.status(403).json({
            success: false,
            error: `This ${projectSlug} project is locked to its exclusive theme.`,
          });
        }
        nextConfig.occasionCategory = projectSlug;
        nextConfig.theme = lockedTheme;
      } else if (typeof nextConfig.theme === "string" && disabledThemes.includes(nextConfig.theme)) {
        nextConfig.theme = "rose";
      }

      if (authUser.role !== "super_admin" && linkedPkg) {
        if (
          typeof linkedPkg.maxPhotos === "number" &&
          linkedPkg.maxPhotos > 0 &&
          Array.isArray(nextConfig.polaroids) &&
          nextConfig.polaroids.length > linkedPkg.maxPhotos
        ) {
          return res.status(400).json({
            success: false,
            error: `Your ${linkedPkg.name} package supports up to ${linkedPkg.maxPhotos} memory photos.`,
          });
        }
        if (linkedPkg.enable3DScenes === false && nextConfig.experience) {
          nextConfig.experience = { ...nextConfig.experience, threeDMode: "none" };
        }
        if (linkedPkg.enablePhotoBooth === false && nextConfig.experience?.photoMode === "photo-booth") {
          nextConfig.experience = { ...nextConfig.experience, photoMode: "polaroid-clothesline" };
        }
        if (linkedPkg.enableVoiceNotes === false && nextConfig.experience?.voiceNoteUrl) {
          nextConfig.experience = { ...nextConfig.experience, voiceNoteUrl: "" };
        }
      }

      const incomingStudioPassword =
        typeof config.customizationPassword === "string"
          ? config.customizationPassword.trim()
          : "";
      if (incomingStudioPassword.length > 0 && incomingStudioPassword.length < 4) {
        return res.status(400).json({
          success: false,
          error: "Customizer Studio password must be at least 4 characters long.",
        });
      }

      const incomingSiteLockPassword =
        typeof config.siteLockPassword === "string" ? config.siteLockPassword.trim() : "";
      if (incomingSiteLockPassword.length > 0) {
        const check = validateStrongSiteLockPassphrase(incomingSiteLockPassword);
        if (!check.valid) {
          return res.status(400).json({
            success: false,
            error: check.error || "Site lock passphrase must be at least 12 characters long.",
          });
        }
      }

      const willHaveSiteLockPassword =
        incomingSiteLockPassword.length > 0
          ? true
          : clearSiteLockPassword === true
          ? false
          : hasSiteLockPasswordConfigured(project);
      if (nextConfig.siteLockEnabled === true && !willHaveSiteLockPassword) {
        return res.status(400).json({
          success: false,
          error: "Please set a strong site lock passphrase (at least 12 characters) before enabling the lock screen.",
        });
      }

      const sanitizedConfig = sanitizeConfigUrlsDeep(nextConfig);
      sanitizedConfig.customizationPassword = "";
      sanitizedConfig.siteLockPassword = "";
      sanitizedConfig.siteLockEnabled = Boolean(nextConfig.siteLockEnabled);
      sanitizedConfig.customizationVersion =
        Math.max(
          getConfigCustomizationVersion(project.config),
          getConfigCustomizationVersion(config)
        ) + 1;

      if (incomingStudioPassword.length > 0) {
        project.customizationPasswordHash = hashPassword(incomingStudioPassword);
        issuedCustomizationToken = signCustomizerToken(authUser.uid, project.id, HMAC_SECRET);
        setCustomizerCookie(res, issuedCustomizationToken);
      } else if (clearCustomizationPassword === true) {
        project.customizationPasswordHash = "";
      } else if (
        !project.customizationPasswordHash &&
        typeof project.config?.customizationPassword === "string" &&
        project.config.customizationPassword.trim()
      ) {
        // Migrate any legacy plaintext password to scrypt hash without keeping plaintext
        project.customizationPasswordHash = hashPassword(project.config.customizationPassword.trim());
      }

      if (incomingSiteLockPassword.length > 0) {
        project.siteLockPasswordHash = hashPassword(incomingSiteLockPassword);
      } else if (clearSiteLockPassword === true) {
        project.siteLockPasswordHash = "";
      } else if (
        !project.siteLockPasswordHash &&
        typeof project.config?.siteLockPassword === "string" &&
        project.config.siteLockPassword.trim()
      ) {
        // Migrate any legacy plaintext site-lock password to salted scrypt hash
        project.siteLockPasswordHash = hashPassword(project.config.siteLockPassword.trim());
      }

      project.config = sanitizedConfig;
    } else {
      if (clearCustomizationPassword === true) {
        project.customizationPasswordHash = "";
        if (project.config && typeof project.config === "object") {
          project.config.customizationPassword = "";
        }
      }
      if (clearSiteLockPassword === true) {
        project.siteLockPasswordHash = "";
        if (project.config && typeof project.config === "object") {
          project.config.siteLockPassword = "";
          project.config.siteLockEnabled = false;
        }
      }
    }
    if (nextTitle !== undefined) project.title = nextTitle;
    if (nextIsPublic !== undefined) project.isPublic = nextIsPublic;
    project.updatedAt = new Date().toISOString();
    persistStore();

    return res.json({
      success: true,
      project: sanitizeProjectForOwner(project),
      ...(issuedCustomizationToken ? { customizationToken: issuedCustomizationToken } : {}),
    });
  });

  app.post("/api/customer/projects/:projectId/regenerate-share", requireCustomerOrAdmin, (req, res) => {
    const authUser = (req as any).authUser as TokenPayload;
    const project = store.surpriseProjects.find((p) => p.id === req.params.projectId);
    if (!project) return res.status(404).json({ success: false, error: "Project not found" });
    if (project.ownerUid !== authUser.uid && authUser.role !== "super_admin") {
      return res.status(403).json({ success: false, error: "Access denied" });
    }

    const oldShareId = project.shareId;
    project.shareId = `lw_${crypto.randomBytes(9).toString("base64url")}`;
    project.updatedAt = new Date().toISOString();
    persistStore();
    return res.json({
      success: true,
      project: sanitizeProjectForOwner(project),
      previousShareId: oldShareId,
    });
  });

  // =========================================================================
  // SUPER ADMIN AUTH & MANAGEMENT ROUTES (Strictly Admin Only)
  // =========================================================================
  app.get("/api/admin/bootstrap-status", (_req, res) => {
    res.json({
      success: true,
      hasClaimedPasscode: Boolean(store.adminPasscodeHash),
      hasEnvPasscode: Boolean(process.env.ADMIN_PASSCODE),
    });
  });

  app.post("/api/admin/claim", authRateLimiter, (req, res) => {
    if (store.adminPasscodeHash || process.env.ADMIN_PASSCODE) {
      return res.status(403).json({ success: false, error: "Admin passcode has already been configured." });
    }
    const email = sanitizeText(req.body.email, 200).toLowerCase();
    const passcode = typeof req.body.passcode === "string" ? req.body.passcode : "";
    const adminIdentity = resolveAdminIdentity(email);

    if (!adminIdentity) {
      return res.status(403).json({
        success: false,
        error: "Unauthorized email for initial Super Admin setup.",
      });
    }
    if (passcode.length < 8) {
      return res.status(400).json({ success: false, error: "Admin passcode must be at least 8 characters." });
    }

    store.adminPasscodeHash = hashPassword(passcode);
    logActivity({
      actorUid: adminIdentity.uid,
      actorEmail: adminIdentity.email,
      actorRole: "super_admin",
      action: "ADMIN_PASSCODE_CLAIMED",
      details: `Super Admin initial passcode configured securely by ${adminIdentity.email}.`,
    });
    persistStore();

    const token = signSessionToken(
      { uid: adminIdentity.uid, email: adminIdentity.email, role: "super_admin" },
      HMAC_SECRET
    );
    setSessionCookie(res, ADMIN_COOKIE_NAME, token);
    return res.json({
      success: true,
      token,
      user: {
        uid: adminIdentity.uid,
        email: adminIdentity.email,
        fullName: "Super Admin",
        role: "super_admin",
        status: "active",
      },
    });
  });

  app.post("/api/admin/login", authRateLimiter, (req, res) => {
    const passcode = typeof req.body.passcode === "string" ? req.body.passcode : "";
    const requestedEmail = sanitizeText(req.body.email, 200).toLowerCase();
    if (!passcode) {
      return res.status(400).json({ success: false, error: "Passcode is required." });
    }
    const adminIdentity = requestedEmail
      ? resolveAdminIdentity(requestedEmail)
      : resolveAdminIdentity(ADMIN_OWNER_EMAIL);
    if (!adminIdentity) {
      return res.status(403).json({ success: false, error: "Unauthorized Super Admin account." });
    }

    const envPasscode = process.env.ADMIN_PASSCODE;
    let valid = false;
    if (envPasscode && timingSafeStringEqual(passcode, envPasscode)) {
      valid = true;
    } else if (store.adminPasscodeHash && verifyPassword(passcode, store.adminPasscodeHash)) {
      valid = true;
    }

    if (!valid) {
      return res.status(401).json({ success: false, error: "Invalid Super Admin passcode." });
    }

    const token = signSessionToken(
      { uid: adminIdentity.uid, email: adminIdentity.email, role: "super_admin" },
      HMAC_SECRET
    );
    setSessionCookie(res, ADMIN_COOKIE_NAME, token);
    return res.json({
      success: true,
      token,
      user: {
        uid: adminIdentity.uid,
        email: adminIdentity.email,
        fullName: "Super Admin",
        role: "super_admin",
        status: "active",
      },
    });
  });

  app.post("/api/admin/logout", (_req, res) => {
    clearSessionCookie(res, ADMIN_COOKIE_NAME);
    return res.json({ success: true });
  });

  app.get("/api/admin/overview", requireAdmin, (req, res) => {
    const authUser = (req as any).authUser as TokenPayload;
    const totalRevenue = store.payments
      .filter((p) => isPaidStatus(p.status))
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);

    const kpis = {
      totalCustomers: store.users.length,
      totalOrders: store.orders.length,
      totalRevenue,
      pendingPayments: store.payments.filter((p) => p.status === "pending" || p.status === "submitted").length,
      approvedPayments: store.payments.filter((p) => isPaidStatus(p.status)).length,
      rejectedPayments: store.payments.filter((p) => p.status === "rejected" || p.status === "refunded").length,
      activeSurpriseLinks: store.surpriseProjects.filter((p) => p.isActive && p.isPublic).length,
    };

    const safeCustomers = store.users.map(({ passwordHash, ...rest }) => ({
      ...rest,
      firebaseLinked: !isLegacyGuestUid(rest.uid),
      hasPasswordHash: Boolean(passwordHash),
      hasSyntheticEmail: isSyntheticEmail(rest.email),
    }));
    const safeOrders = store.orders.map(stripSensitiveOrderFields);
    const safePayments = store.payments.map(stripSensitivePaymentFields);

    return res.json({
      success: true,
      user: {
        uid: authUser.uid,
        email: authUser.email,
        fullName: "Super Admin",
        role: "super_admin",
        status: "active",
      },
      kpis,
      customers: safeCustomers,
      orders: safeOrders,
      payments: safePayments,
      categories: store.categories.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)),
      packages: store.packages.sort((a, b) => a.price - b.price),
      projects: store.surpriseProjects.map(sanitizeProjectForOwner),
      settings: store.platformSettings,
      activityLogs: store.activityLogs.slice(0, 150),
    });
  });

  app.post("/api/admin/payments/:paymentId/review", requireAdmin, (req, res) => {
    const authUser = (req as any).authUser as TokenPayload;
    const payment = store.payments.find((p) => p.id === req.params.paymentId);
    if (!payment) return res.status(404).json({ success: false, error: "Payment not found" });

    const order = store.orders.find((o) => o.id === payment.orderId);
    if (!order) return res.status(404).json({ success: false, error: "Linked order not found" });

    const action = req.body.action as "verify" | "reject" | "refund";
    const adminNote = sanitizeText(req.body.adminNote, 500);
    const utrNumber = sanitizeText(req.body.utrNumber, 100);
    const now = new Date().toISOString();

    if (utrNumber) payment.utrNumber = utrNumber;
    if (adminNote) payment.adminNote = adminNote;
    payment.verifiedBy = authUser.uid;
    payment.verifiedAt = now;
    payment.updatedAt = now;

    if (action === "verify") {
      const wasAlreadyVerified = isPaidStatus(payment.status);
      // Keep wire status 'verified' until updated Firestore rules allowing 'paid' are deployed;
      // API responses and UI treat both 'paid' and 'verified' identically as PAID.
      payment.status = "verified";
      order.status = "approved";
      order.paymentStatus = "verified";
      order.updatedAt = now;

      const customer = store.users.find((u) => u.uid === order.customerUid);
      if (customer) {
        customer.status = "active";
        customer.updatedAt = now;
      }

      // Create SurpriseProject if none yet linked (reuse Firestore-committed IDs when supplied)
      let project = store.surpriseProjects.find((p) => p.orderId === order.id);
      if (!project) {
        const reqProjectId = sanitizeText(req.body.projectId, 128);
        const reqShareId = sanitizeText(req.body.shareId, 128);
        const safeIdPattern = /^[a-zA-Z0-9_-]{4,128}$/;
        const projectId =
          safeIdPattern.test(reqProjectId) && !store.surpriseProjects.some((p) => p.id === reqProjectId)
            ? reqProjectId
            : `proj_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
        const shareId =
          safeIdPattern.test(reqShareId) && !store.surpriseProjects.some((p) => p.shareId === reqShareId)
            ? reqShareId
            : `lw_${crypto.randomBytes(9).toString("base64url")}`;
        const initialConfig = buildInitialServerConfig({
          categorySlug: order.categorySlug,
          recipientName: order.partnerName,
          senderName: order.customerName,
          occasionDate: order.occasionDate,
          relationshipNote: order.relationshipNote,
        });

        project = {
          id: projectId,
          shareId,
          ownerUid: order.customerUid,
          orderId: order.id,
          categoryId: order.categoryId,
          categorySlug: order.categorySlug,
          title: `${order.partnerName}'s ${order.categoryName}`,
          isPublic: true,
          isActive: true,
          config: initialConfig,
          viewCount: 0,
          createdAt: now,
          updatedAt: now,
        };
        store.surpriseProjects.unshift(project);
        order.projectId = projectId;
      } else if (!order.projectId || order.projectId.trim() === "") {
        const validExistingProjectId =
          typeof project.id === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(project.id.trim())
            ? project.id.trim()
            : "";
        if (validExistingProjectId) {
          order.projectId = validExistingProjectId;
        }
      }

      let setupLink: string | undefined;
      if (!wasAlreadyVerified) {
        const rawSetupToken = crypto.randomBytes(20).toString("hex");
        store.setupTokens[sha256Hex(rawSetupToken)] = {
          uid: order.customerUid,
          orderCode: order.orderCode,
          purpose: "setup",
          expiresAt: Date.now() + 72 * 3600 * 1000,
        };
        delete payment.setupToken;
        setupLink = `/setup-password?token=${rawSetupToken}`;
      }

      const resolvedRealEmail =
        (customer?.email && !isSyntheticEmail(customer.email) ? customer.email : "") ||
        (order.customerEmail && !isSyntheticEmail(order.customerEmail) ? order.customerEmail : "");
      const hasRealEmail = Boolean(resolvedRealEmail);

      // Never generate or return plaintext LW-* temp passwords for customers with real email addresses.
      // Real-email customers set their own Firebase Email/Password via the single-use setup link.
      const shouldGenerateTempPassword =
        !hasRealEmail &&
        (req.body.generateTempPassword === true ||
          (req.body.generateTempPassword !== false && (!customer?.passwordHash || !wasAlreadyVerified)));
      let issuedTempPassword: string | undefined;
      if (customer && shouldGenerateTempPassword) {
        issuedTempPassword = generateTempPassword(8);
        customer.passwordHash = hashPassword(issuedTempPassword);
      }

      const loginId = hasRealEmail
        ? resolvedRealEmail
        : customer?.mobile || customer?.email || order.customerMobile || order.customerEmail || "";

      if (!wasAlreadyVerified) {
        logActivity({
          actorUid: authUser.uid,
          actorEmail: authUser.email,
          actorRole: "super_admin",
          action: "PAYMENT_VERIFIED",
          targetType: "payment",
          targetId: payment.id,
          details: `Verified ₹${payment.amount} for ${order.orderCode}. Activated ${order.customerName} (${hasRealEmail ? "Firebase setup link" : "legacy setup"}) & created project ${project.shareId}.`,
        });
      }
      persistStore();

      return res.json({
        success: true,
        isPaid: true,
        paymentDisplayStatus: "PAID",
        authMode: hasRealEmail ? "firebase_setup_link" : "legacy_temp_password",
        payment: stripSensitivePaymentFields(payment),
        order: stripSensitiveOrderFields(order),
        project,
        ...(setupLink ? { setupLink } : {}),
        loginId,
        ...(issuedTempPassword ? { tempPassword: issuedTempPassword } : {}),
      });
    } else if (action === "reject" || action === "refund") {
      payment.status = action === "refund" ? "refunded" : "rejected";
      order.status = action === "refund" ? "cancelled" : "rejected";
      order.paymentStatus = payment.status;
      order.updatedAt = now;

      logActivity({
        actorUid: authUser.uid,
        actorEmail: authUser.email,
        actorRole: "super_admin",
        action: action === "refund" ? "PAYMENT_REFUNDED" : "PAYMENT_REJECTED",
        targetType: "payment",
        targetId: payment.id,
        details: `${payment.status.toUpperCase()} for ${order.orderCode}. Note: ${adminNote || "None"}`,
      });
      persistStore();

      return res.json({
        success: true,
        payment,
        order,
      });
    }

    return res.status(400).json({ success: false, error: "Invalid review action" });
  });

  app.put("/api/admin/customers/:uid/status", requireAdmin, (req, res) => {
    const authUser = (req as any).authUser as TokenPayload;
    const customer = store.users.find((u) => u.uid === req.params.uid);
    if (!customer) return res.status(404).json({ success: false, error: "Customer not found" });

    const status = req.body.status;
    if (!["pending", "active", "suspended", "deactivated"].includes(status)) {
      return res.status(400).json({ success: false, error: "Invalid status" });
    }

    customer.status = status;
    customer.updatedAt = new Date().toISOString();

    // If suspended/deactivated, disable public links automatically
    if (status === "suspended" || status === "deactivated") {
      store.surpriseProjects
        .filter((p) => p.ownerUid === customer.uid)
        .forEach((p) => {
          p.isActive = false;
        });
    } else if (status === "active") {
      store.surpriseProjects
        .filter((p) => p.ownerUid === customer.uid)
        .forEach((p) => {
          p.isActive = true;
        });
    }

    logActivity({
      actorUid: authUser.uid,
      actorEmail: authUser.email,
      actorRole: "super_admin",
      action: "CUSTOMER_STATUS_UPDATED",
      targetType: "user",
      targetId: customer.uid,
      details: `Set ${customer.fullName} status to ${status}`,
    });
    persistStore();

    const { passwordHash: _pw, ...safeCustomer } = customer;
    return res.json({ success: true, customer: safeCustomer });
  });

  app.post("/api/admin/customers/link-guest", requireAdmin, (req, res) => {
    const authUser = (req as any).authUser as TokenPayload;
    const sourceUid = sanitizeText(req.body?.sourceUid, 128);
    const targetUid = sanitizeText(req.body?.targetUid, 128);
    const confirmMerge = req.body?.confirmMerge === true;

    if (!confirmMerge) {
      return res.status(400).json({
        success: false,
        error: "Explicit Super Admin confirmation (confirmMerge: true) is required before linking guest records.",
      });
    }

    if (!sourceUid || !targetUid || sourceUid === targetUid) {
      return res.status(400).json({
        success: false,
        error: "Valid distinct sourceUid and targetUid are required.",
      });
    }
    if (!isLegacyGuestUid(sourceUid)) {
      return res.status(400).json({
        success: false,
        error: "Only legacy guest records (cust_...) can be merged into a verified account.",
      });
    }

    const target = store.users.find((u) => u.uid === targetUid);
    if (!target || target.role !== "customer") {
      return res.status(404).json({ success: false, error: "Target customer account not found." });
    }

    const source = store.users.find((u) => u.uid === sourceUid);
    if (!source) {
      if (Array.isArray(target.linkedFromUids) && target.linkedFromUids.includes(sourceUid)) {
        const { passwordHash: _pw, ...safeTarget } = target;
        return res.json({
          success: true,
          alreadyLinked: true,
          changed: false,
          mergedOrders: 0,
          mergedPayments: 0,
          mergedProjects: 0,
          targetCustomer: safeTarget,
        });
      }
      return res.status(404).json({ success: false, error: "Guest customer record not found." });
    }
    if (source.role !== "customer") {
      return res.status(403).json({
        success: false,
        error: "Only customer guest records can be linked. Admin accounts are strictly protected.",
      });
    }

    const sourceSnapshot = JSON.parse(JSON.stringify(source));
    const targetEmailClean = isSyntheticEmail(target.email) ? undefined : target.email.toLowerCase();
    const result = migrateCustomerUid(sourceUid, targetUid, targetEmailClean);
    if (!result.changed || !result.targetUser) {
      return res.status(400).json({ success: false, error: "No changes were required for this link." });
    }

    const nowIso = new Date().toISOString();
    store.archivedMergedUsers = store.archivedMergedUsers || {};
    store.archivedMergedUsers[sourceUid] = {
      snapshot: sourceSnapshot,
      mergedIntoUid: targetUid,
      mergedAt: nowIso,
      awaitingFirestoreVerification: true,
      source: "link_guest",
    };

    result.targetUser.pendingUidMigration = {
      oldUid: sourceUid,
      newUid: targetUid,
      verifiedEmail: targetEmailClean || "",
      requestedAt: nowIso,
      source: "admin_merge",
      firestoreVerified: false,
    };

    logActivity({
      actorUid: authUser.uid,
      actorEmail: authUser.email,
      actorRole: "super_admin",
      action: "GUEST_ORDERS_LINKED",
      targetType: "user",
      targetId: targetUid,
      details: `Linked guest ${sourceUid} -> ${targetUid} (${result.mergedOrders} orders, ${result.mergedPayments} payments, ${result.mergedProjects} projects). Pending Firestore UID reconciliation.`,
    });
    persistStore();

    const { passwordHash: _pw, ...safeTarget } = result.targetUser;
    return res.json({
      success: true,
      mergedOrders: result.mergedOrders,
      mergedPayments: result.mergedPayments,
      mergedProjects: result.mergedProjects,
      pendingFirestoreVerification: true,
      targetCustomer: {
        ...safeTarget,
        firebaseLinked: !isLegacyGuestUid(safeTarget.uid),
        hasPasswordHash: Boolean(_pw),
        hasSyntheticEmail: isSyntheticEmail(safeTarget.email),
      },
    });
  });

  app.post("/api/admin/customers/:uid/clear-pending-migration", requireAdmin, async (req, res) => {
    const authUser = (req as any).authUser as TokenPayload;
    const customer = store.users.find((u) => u.uid === req.params.uid);
    if (!customer) {
      return res.status(404).json({ success: false, error: "Customer not found." });
    }
    const previous = customer.pendingUidMigration;
    const oldUid = sanitizeText(req.body?.oldUid || previous?.oldUid || "", 128);
    if (!oldUid || oldUid === customer.uid) {
      return res.status(400).json({
        success: false,
        error: "A valid distinct oldUid is required to verify and clear a pending migration.",
      });
    }

    // Never clear if client reported any warning, skipped doc, incomplete record, or unverified run
    const verification = req.body?.verification || {};
    const skippedDocs = Array.isArray(verification.skippedDocs) ? verification.skippedDocs : [];
    const warnings = Array.isArray(verification.warnings) ? verification.warnings : [];
    const incompleteRecords = Array.isArray(verification.incompleteRecords)
      ? verification.incompleteRecords
      : [];
    if (
      verification.verifiedComplete !== true ||
      skippedDocs.length > 0 ||
      warnings.length > 0 ||
      incompleteRecords.length > 0
    ) {
      return res.status(409).json({
        success: false,
        code: "MIGRATION_INCOMPLETE",
        error:
          "Migration cannot be cleared while warnings, skipped documents, or incomplete records remain.",
      });
    }

    // Require verified Super Admin Firebase ID token to independently verify Firestore state (zero trust in client counts)
    const rawFbToken =
      (typeof req.headers["x-firebase-id-token"] === "string"
        ? req.headers["x-firebase-id-token"].trim()
        : "") || (typeof req.body?.firebaseIdToken === "string" ? req.body.firebaseIdToken.trim() : "");
    if (!rawFbToken) {
      return res.status(401).json({
        success: false,
        code: "ADMIN_FIREBASE_TOKEN_REQUIRED",
        error:
          "A verified Super Admin Firebase ID token is required to independently confirm Firestore migration completion.",
      });
    }
    const verifiedAdmin = await verifyFirebaseIdTokenWithGoogle(rawFbToken);
    if (
      !verifiedAdmin ||
      !verifiedAdmin.emailVerified ||
      !ADMIN_OWNER_EMAILS.includes(verifiedAdmin.email.toLowerCase())
    ) {
      return res.status(403).json({
        success: false,
        error: "Verified Super Admin Firebase identity is required to confirm migration completion.",
      });
    }

    // Independently check Firestore via Admin's own short-lived ID token (strictly read-only, Spark-compatible)
    const [fsRemainingOrders, fsRemainingPayments, fsRemainingProjects] = await Promise.all([
      fetchCustomerScopedDocsFromFirestore("orders", "customerUid", oldUid, rawFbToken),
      fetchCustomerScopedDocsFromFirestore("payments", "customerUid", oldUid, rawFbToken),
      fetchCustomerScopedDocsFromFirestore("surpriseProjects", "ownerUid", oldUid, rawFbToken),
    ]);
    if (
      fsRemainingOrders === null ||
      fsRemainingPayments === null ||
      fsRemainingProjects === null
    ) {
      return res.status(503).json({
        success: false,
        code: "FIRESTORE_VERIFICATION_UNAVAILABLE",
        error:
          "Could not independently verify Firestore ownership right now. Pending migration has been kept active for safe retry.",
      });
    }
    if (
      fsRemainingOrders.length > 0 ||
      fsRemainingPayments.length > 0 ||
      fsRemainingProjects.length > 0
    ) {
      return res.status(409).json({
        success: false,
        code: "OLD_UID_DOCS_REMAIN",
        remainingOrders: fsRemainingOrders.length,
        remainingPayments: fsRemainingPayments.length,
        remainingProjects: fsRemainingProjects.length,
        error: `Firestore still has records owned by ${oldUid} (${fsRemainingOrders.length} orders, ${fsRemainingPayments.length} payments, ${fsRemainingProjects.length} projects). Pending migration preserved.`,
      });
    }

    // Also verify zero local store records remain on oldUid
    const localRemainingOrders = store.orders.filter((o) => o.customerUid === oldUid).length;
    const localRemainingPayments = store.payments.filter((p) => p.customerUid === oldUid).length;
    const localRemainingProjects = store.surpriseProjects.filter((p) => p.ownerUid === oldUid).length;
    if (localRemainingOrders > 0 || localRemainingPayments > 0 || localRemainingProjects > 0) {
      return res.status(409).json({
        success: false,
        code: "LOCAL_OLD_UID_DOCS_REMAIN",
        error: `Local store still has records owned by ${oldUid} (${localRemainingOrders} orders, ${localRemainingPayments} payments, ${localRemainingProjects} projects). Pending migration preserved.`,
      });
    }

    const nowIso = new Date().toISOString();
    delete customer.pendingUidMigration;
    customer.updatedAt = nowIso;

    if (store.archivedMergedUsers?.[oldUid]) {
      store.archivedMergedUsers[oldUid].awaitingFirestoreVerification = false;
      store.archivedMergedUsers[oldUid].firestoreVerifiedAt = nowIso;
    }

    const note = sanitizeText(req.body?.note || "", 300);
    logActivity({
      actorUid: authUser.uid,
      actorEmail: verifiedAdmin.email,
      actorRole: "super_admin",
      action: "UID_MIGRATION_COMPLETED",
      targetType: "user",
      targetId: customer.uid,
      details: `Independently verified 0 remaining Firestore & local records for ${oldUid} -> ${customer.uid}.${note ? ` Note: ${note}` : ""}`.slice(
        0,
        1000
      ),
    });
    persistStore();

    const { passwordHash, ...safeCustomer } = customer;
    return res.json({
      success: true,
      independentlyVerified: true,
      remainingOrders: 0,
      remainingPayments: 0,
      remainingProjects: 0,
      customer: {
        ...safeCustomer,
        firebaseLinked: !isLegacyGuestUid(safeCustomer.uid),
        hasPasswordHash: Boolean(passwordHash),
        hasSyntheticEmail: isSyntheticEmail(safeCustomer.email),
      },
    });
  });

  app.get("/api/admin/customers/duplicates", requireAdmin, (_req, res) => {
    const byEmail = new Map<string, StoreData["users"]>();
    for (const u of store.users) {
      if (u.role !== "customer") continue;
      const emailLower = String(u.email || "").trim().toLowerCase();
      if (!emailLower || isSyntheticEmail(emailLower)) continue;
      const list = byEmail.get(emailLower) || [];
      list.push(u);
      byEmail.set(emailLower, list);
    }

    const groups = Array.from(byEmail.entries())
      .filter(([, users]) => users.length >= 2)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([normalizedEmail, users]) => ({
        normalizedEmail,
        accounts: users
          .slice()
          .sort((a, b) => {
            const aLegacy = isLegacyGuestUid(a.uid) ? 1 : 0;
            const bLegacy = isLegacyGuestUid(b.uid) ? 1 : 0;
            if (aLegacy !== bLegacy) return aLegacy - bLegacy;
            return String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
          })
          .map((u) => ({
            uid: u.uid,
            email: u.email,
            fullName: u.fullName,
            mobile: u.mobile || "",
            status: u.status,
            isLegacyGuestUid: isLegacyGuestUid(u.uid),
            firebaseLinked: !isLegacyGuestUid(u.uid),
            hasPasswordHash: Boolean(u.passwordHash),
            linkedFromUids: Array.isArray(u.linkedFromUids) ? u.linkedFromUids : [],
            ordersCount: store.orders.filter((o) => o.customerUid === u.uid).length,
            paymentsCount: store.payments.filter((p) => p.customerUid === u.uid).length,
            projectsCount: store.surpriseProjects.filter((p) => p.ownerUid === u.uid).length,
            createdAt: u.createdAt,
            updatedAt: u.updatedAt,
          })),
      }));

    return res.json({
      success: true,
      groups,
      totalGroups: groups.length,
    });
  });

  app.post("/api/admin/customers/merge-duplicate", requireAdmin, (req, res) => {
    const authUser = (req as any).authUser as TokenPayload;
    const sourceUid = sanitizeText(req.body?.sourceUid, 128);
    const targetUid = sanitizeText(req.body?.targetUid, 128);
    const confirmMerge = req.body?.confirmMerge === true;

    if (!confirmMerge) {
      return res.status(400).json({
        success: false,
        error: "Explicit Super Admin confirmation (confirmMerge: true) is required before merging duplicate accounts.",
      });
    }
    if (!sourceUid || !targetUid || sourceUid === targetUid) {
      return res.status(400).json({
        success: false,
        error: "Valid distinct sourceUid and targetUid are required.",
      });
    }

    const source = store.users.find((u) => u.uid === sourceUid);
    const target = store.users.find((u) => u.uid === targetUid);
    if (!source || !target) {
      return res.status(404).json({
        success: false,
        error: "Both source and target customer records must exist.",
      });
    }
    if (source.role !== "customer" || target.role !== "customer") {
      return res.status(403).json({
        success: false,
        error: "Only customer accounts can be merged. Admin accounts are strictly protected.",
      });
    }

    const sourceEmail = String(source.email || "").trim().toLowerCase();
    const targetEmail = String(target.email || "").trim().toLowerCase();
    if (
      !targetEmail ||
      isSyntheticEmail(targetEmail) ||
      sourceEmail !== targetEmail
    ) {
      return res.status(400).json({
        success: false,
        error: "Manual duplicate merge is only allowed between customer accounts sharing the exact same non-synthetic email address.",
      });
    }

    const sourceSnapshot = JSON.parse(JSON.stringify(source));
    const result = migrateCustomerUid(sourceUid, targetUid, targetEmail);
    if (!result.changed || !result.targetUser) {
      return res.status(400).json({
        success: false,
        error: "No changes were required for this merge.",
      });
    }

    const nowIso = new Date().toISOString();
    store.archivedMergedUsers = store.archivedMergedUsers || {};
    store.archivedMergedUsers[sourceUid] = {
      snapshot: sourceSnapshot,
      mergedIntoUid: targetUid,
      mergedAt: nowIso,
      awaitingFirestoreVerification: true,
      source: "duplicate_merge",
    };

    result.targetUser.pendingUidMigration = {
      oldUid: sourceUid,
      newUid: targetUid,
      verifiedEmail: targetEmail,
      requestedAt: nowIso,
      source: "admin_merge",
      firestoreVerified: false,
    };

    logActivity({
      actorUid: authUser.uid,
      actorEmail: authUser.email,
      actorRole: "super_admin",
      action: "DUPLICATE_CUSTOMER_MERGED",
      targetType: "user",
      targetId: targetUid,
      details: `Manually merged duplicate ${sourceUid} -> ${targetUid} for ${targetEmail} (${result.mergedOrders} orders, ${result.mergedPayments} payments, ${result.mergedProjects} projects). Source archived pending Firestore verification.`,
    });
    persistStore();

    const { passwordHash, ...safeTarget } = result.targetUser;
    return res.json({
      success: true,
      mergedOrders: result.mergedOrders,
      mergedPayments: result.mergedPayments,
      mergedProjects: result.mergedProjects,
      pendingFirestoreVerification: true,
      sourceUid,
      targetUid,
      targetCustomer: {
        ...safeTarget,
        firebaseLinked: !isLegacyGuestUid(safeTarget.uid),
        hasPasswordHash: Boolean(passwordHash),
        hasSyntheticEmail: isSyntheticEmail(safeTarget.email),
      },
    });
  });

  app.post("/api/admin/customers/:uid/reset-password", requireAdmin, (req, res) => {
    const authUser = (req as any).authUser as TokenPayload;
    const customer = store.users.find((u) => u.uid === req.params.uid);
    if (!customer) return res.status(404).json({ success: false, error: "Customer not found" });

    const hasRealEmail = Boolean(customer.email && !isSyntheticEmail(customer.email));
    if (hasRealEmail && !isLegacyGuestUid(customer.uid)) {
      return res.status(400).json({
        success: false,
        code: "USE_FIREBASE_RESET",
        error:
          "This customer uses Firebase Email/Password Authentication. Send a native Firebase password reset email instead (survives server restarts and stores no legacy password).",
      });
    }

    revokeUserSetupTokens(customer.uid);
    const token = crypto.randomBytes(20).toString("hex");
    store.setupTokens[sha256Hex(token)] = {
      uid: customer.uid,
      purpose: "reset",
      expiresAt: Date.now() + 72 * 3600 * 1000,
    };

    let tempPassword: string | undefined;
    // Only issue legacy temp passwords for no-email synthetic accounts (never for real-email Firebase accounts).
    if (!hasRealEmail) {
      tempPassword = generateTempPassword(8);
      customer.passwordHash = hashPassword(tempPassword);
    }
    customer.updatedAt = new Date().toISOString();

    const loginId = hasRealEmail
      ? customer.email
      : customer.mobile || customer.email;

    logActivity({
      actorUid: authUser.uid,
      actorEmail: authUser.email,
      actorRole: "super_admin",
      action: "ADMIN_RESET_LINK_ISSUED",
      targetType: "user",
      targetId: customer.uid,
      details: `Generated password setup/reset link${tempPassword ? " and legacy temporary password" : ""} for ${customer.fullName}`,
    });
    persistStore();

    return res.json({
      success: true,
      authMode: hasRealEmail && !tempPassword ? "firebase_setup_link" : "legacy_temp_password",
      setupLink: `/setup-password?token=${token}`,
      ...(tempPassword ? { tempPassword } : {}),
      loginId,
    });
  });

  app.put("/api/admin/orders/:orderId", requireAdmin, (req, res) => {
    const authUser = (req as any).authUser as TokenPayload;
    const order = store.orders.find((o) => o.id === req.params.orderId);
    if (!order) return res.status(404).json({ success: false, error: "Order not found" });

    const status = req.body.status;
    if (!["pending_payment", "payment_submitted", "approved", "rejected", "cancelled"].includes(status)) {
      return res.status(400).json({ success: false, error: "Invalid order status" });
    }
    if (status === "approved") {
      return res.status(409).json({
        success: false,
        error:
          "Orders cannot be approved directly. Verify the payment via the Payments tab (POST /api/admin/payments/:paymentId/review) so payment status, order status, customer activation, and surprise project creation stay atomic.",
      });
    }
    if (order.status === "approved" && status !== "approved") {
      return res.status(409).json({
        success: false,
        error:
          "Approved orders cannot be changed to pending_payment, payment_submitted, rejected, or cancelled here. Use the Payments tab (Reject / Mark Refunded) so payment and order statuses remain synchronized.",
      });
    }
    order.status = status;
    order.updatedAt = new Date().toISOString();

    logActivity({
      actorUid: authUser.uid,
      actorEmail: authUser.email,
      actorRole: "super_admin",
      action: "ORDER_STATUS_UPDATED",
      targetType: "order",
      targetId: order.id,
      details: `${order.orderCode} -> ${status}`,
    });
    persistStore();
    return res.json({ success: true, order });
  });

  app.post("/api/admin/categories", requireAdmin, (req, res) => {
    const authUser = (req as any).authUser as TokenPayload;
    const { id, slug, name, tagline, description, icon, basePrice, isActive, sortOrder, features } = req.body;
    const cleanSlug = sanitizeText(slug, 80);

    if (!name || !cleanSlug) {
      return res.status(400).json({ success: false, error: "Name and slug are required" });
    }

    if (!(CANONICAL_SLUGS as readonly string[]).includes(cleanSlug)) {
      return res.status(403).json({
        success: false,
        error: "Catalog is locked to the 4 core occasion categories.",
      });
    }

    const lockedTheme = CANONICAL_THEME_BY_SLUG[cleanSlug as CanonicalSlug];
    const now = new Date().toISOString();
    const cat =
      (id && store.categories.find((c) => c.id === id)) ||
      store.categories.find((c) => c.slug === cleanSlug);

    if (!cat) {
      return res.status(403).json({
        success: false,
        error: "Additional categories cannot be created.",
      });
    }

    const parsedBasePrice = Number(basePrice);
    if (!Number.isFinite(parsedBasePrice) || parsedBasePrice < 0) {
      return res.status(400).json({ success: false, error: "Starting price must be 0 or greater." });
    }
    const cleanName = sanitizeText(name, 120);
    if (!cleanName) {
      return res.status(400).json({ success: false, error: "Category name cannot be empty." });
    }

    cat.slug = cleanSlug;
    cat.name = cleanName;
    cat.tagline = sanitizeText(tagline, 200);
    cat.description = sanitizeText(description, 1000);
    cat.icon = sanitizeText(icon, 40) || cat.icon || "Heart";
    cat.basePrice = parsedBasePrice;
    cat.defaultTheme = lockedTheme;
    cat.isActive = typeof isActive === "boolean" ? isActive : true;
    cat.sortOrder = Number.isFinite(Number(sortOrder)) && Number(sortOrder) >= 0 ? Number(sortOrder) : (cat.sortOrder || 1);
    cat.features = Array.isArray(features)
      ? features.map((f: unknown) => sanitizeText(f, 200)).filter(Boolean).slice(0, 12)
      : cat.features;
    cat.updatedAt = now;

    logActivity({
      actorUid: authUser.uid,
      actorEmail: authUser.email,
      actorRole: "super_admin",
      action: "CATEGORY_SAVED",
      targetType: "category",
      targetId: cat.id,
      details: `${cat.name} (₹${cat.basePrice}, theme=${lockedTheme}, active=${cat.isActive})`,
    });
    persistStore();
    return res.json({ success: true, category: cat });
  });

  app.delete("/api/admin/categories/:id", requireAdmin, (req, res) => {
    const authUser = (req as any).authUser as TokenPayload;
    const target = store.categories.find((c) => c.id === req.params.id);
    if (target && (CANONICAL_SLUGS as readonly string[]).includes(target.slug)) {
      return res.status(403).json({
        success: false,
        error: "Core occasion categories cannot be deleted.",
      });
    }
    store.categories = store.categories.filter((c) => c.id !== req.params.id);
    logActivity({
      actorUid: authUser.uid,
      actorEmail: authUser.email,
      actorRole: "super_admin",
      action: "CATEGORY_DELETED",
      targetType: "category",
      targetId: req.params.id,
    });
    persistStore();
    return res.json({ success: true });
  });

  app.post("/api/admin/packages", requireAdmin, (req, res) => {
    const authUser = (req as any).authUser as TokenPayload;
    const {
      id,
      name,
      description,
      price,
      maxPhotos,
      maxVideos,
      customAudio,
      validityDays,
      isActive,
      isPopular,
      features,
      allowedThemes,
      maxOverlays,
      enable3DScenes,
      enableVoiceNotes,
      enablePhotoBooth,
      enableAllInteractiveModules,
    } = req.body;
    const cleanPkgName = sanitizeText(name, 120);
    const parsedPrice = Number(price);
    const parsedMaxPhotos = Number(maxPhotos);
    const parsedMaxVideos = Number(maxVideos);
    const parsedValidityDays = Number(validityDays);

    if (!cleanPkgName || !Number.isFinite(parsedPrice) || parsedPrice < 0) {
      return res.status(400).json({ success: false, error: "Package name and a valid non-negative price are required." });
    }
    if (maxPhotos !== undefined && (!Number.isFinite(parsedMaxPhotos) || parsedMaxPhotos < 1)) {
      return res.status(400).json({ success: false, error: "Max photos must be at least 1." });
    }
    if (maxVideos !== undefined && (!Number.isFinite(parsedMaxVideos) || parsedMaxVideos < 0)) {
      return res.status(400).json({ success: false, error: "Max videos must be 0 or greater." });
    }
    if (validityDays !== undefined && (!Number.isFinite(parsedValidityDays) || parsedValidityDays < 1)) {
      return res.status(400).json({ success: false, error: "Validity days must be at least 1." });
    }

    const safeMaxPhotos = Number.isFinite(parsedMaxPhotos) ? Math.floor(parsedMaxPhotos) : 10;
    const safeMaxVideos = Number.isFinite(parsedMaxVideos) ? Math.floor(parsedMaxVideos) : 1;
    const safeValidityDays = Number.isFinite(parsedValidityDays) ? Math.floor(parsedValidityDays) : 365;

    const cleanAllowedThemes = Array.isArray(allowedThemes)
      ? allowedThemes.map((t: unknown) => sanitizeText(t, 60)).filter(Boolean).slice(0, 35)
      : undefined;
    const now = new Date().toISOString();
    let pkg = id ? store.packages.find((p) => p.id === id) : null;
    if (pkg) {
      pkg.name = cleanPkgName;
      pkg.description = sanitizeText(description, 500);
      pkg.price = parsedPrice;
      pkg.maxPhotos = safeMaxPhotos;
      pkg.maxVideos = safeMaxVideos;
      pkg.customAudio = typeof customAudio === "boolean" ? customAudio : true;
      pkg.validityDays = safeValidityDays;
      pkg.isActive = typeof isActive === "boolean" ? isActive : true;
      pkg.isPopular = Boolean(isPopular);
      pkg.features = Array.isArray(features)
        ? features.map((f: unknown) => sanitizeText(f, 200)).filter(Boolean).slice(0, 15)
        : pkg.features;
      if (cleanAllowedThemes !== undefined) pkg.allowedThemes = cleanAllowedThemes;
      if (typeof maxOverlays === "number") pkg.maxOverlays = Math.max(1, Math.min(20, maxOverlays));
      if (typeof enable3DScenes === "boolean") pkg.enable3DScenes = enable3DScenes;
      if (typeof enableVoiceNotes === "boolean") pkg.enableVoiceNotes = enableVoiceNotes;
      if (typeof enablePhotoBooth === "boolean") pkg.enablePhotoBooth = enablePhotoBooth;
      if (typeof enableAllInteractiveModules === "boolean") {
        pkg.enableAllInteractiveModules = enableAllInteractiveModules;
      }
      pkg.updatedAt = now;
    } else {
      pkg = {
        id: `pkg_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
        name: cleanPkgName,
        description: sanitizeText(description, 500),
        price: parsedPrice,
        maxPhotos: safeMaxPhotos,
        maxVideos: safeMaxVideos,
        customAudio: typeof customAudio === "boolean" ? customAudio : true,
        validityDays: safeValidityDays,
        isActive: typeof isActive === "boolean" ? isActive : true,
        isPopular: Boolean(isPopular),
        features: Array.isArray(features)
          ? features.map((f: unknown) => sanitizeText(f, 200)).filter(Boolean).slice(0, 15)
          : [],
        allowedThemes: cleanAllowedThemes || [],
        maxOverlays: typeof maxOverlays === "number" ? Math.max(1, Math.min(20, maxOverlays)) : 20,
        enable3DScenes: typeof enable3DScenes === "boolean" ? enable3DScenes : true,
        enableVoiceNotes: typeof enableVoiceNotes === "boolean" ? enableVoiceNotes : true,
        enablePhotoBooth: typeof enablePhotoBooth === "boolean" ? enablePhotoBooth : true,
        enableAllInteractiveModules:
          typeof enableAllInteractiveModules === "boolean" ? enableAllInteractiveModules : true,
        updatedAt: now,
      };
      store.packages.push(pkg);
    }

    logActivity({
      actorUid: authUser.uid,
      actorEmail: authUser.email,
      actorRole: "super_admin",
      action: "PACKAGE_SAVED",
      targetType: "package",
      targetId: pkg.id,
      details: `${pkg.name} (₹${pkg.price})`,
    });
    persistStore();
    return res.json({ success: true, package: pkg });
  });

  app.delete("/api/admin/packages/:id", requireAdmin, (req, res) => {
    const authUser = (req as any).authUser as TokenPayload;
    store.packages = store.packages.filter((p) => p.id !== req.params.id);
    logActivity({
      actorUid: authUser.uid,
      actorEmail: authUser.email,
      actorRole: "super_admin",
      action: "PACKAGE_DELETED",
      targetType: "package",
      targetId: req.params.id,
    });
    persistStore();
    return res.json({ success: true });
  });

  app.put("/api/admin/settings", requireAdmin, (req, res) => {
    const authUser = (req as any).authUser as TokenPayload;
    const s = req.body;
    const cleanUpi = sanitizeText(s.upiId, 120);
    const cleanSupportEmail = sanitizeText(s.supportEmail, 150);

    if (cleanUpi && !/^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(cleanUpi)) {
      return res.status(400).json({ success: false, error: "Please enter a valid UPI ID (e.g. name@bank)." });
    }
    if (cleanSupportEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanSupportEmail)) {
      return res.status(400).json({ success: false, error: "Please enter a valid support email address." });
    }

    if (typeof s.upiQrUrl === "string") {
      const qrCheck = validateQrUrlForSave(s.upiQrUrl, store.platformSettings.upiQrUrl);
      if (!qrCheck.ok) {
        return res.status(400).json({
          success: false,
          error: qrCheck.error || "Invalid UPI QR image URL.",
        });
      }
    }

    const cleanDisabledThemes = Array.isArray(s.disabledThemes)
      ? s.disabledThemes.map((t: unknown) => sanitizeText(t, 60)).filter(Boolean).slice(0, 35)
      : store.platformSettings.disabledThemes || [];
    store.platformSettings = {
      ...store.platformSettings,
      brandName: sanitizeText(s.brandName, 100) || store.platformSettings.brandName,
      tagline: sanitizeText(s.tagline, 200),
      upiId: cleanUpi || store.platformSettings.upiId,
      upiQrUrl:
        typeof s.upiQrUrl === "string"
          ? validateQrUrlForSave(s.upiQrUrl, store.platformSettings.upiQrUrl).normalizedUrl
          : store.platformSettings.upiQrUrl,
      upiMerchantName: sanitizeText(s.upiMerchantName, 120) || store.platformSettings.upiMerchantName,
      paymentInstructions:
        typeof s.paymentInstructions === "string"
          ? sanitizeText(s.paymentInstructions, 2000)
          : store.platformSettings.paymentInstructions,
      supportEmail: cleanSupportEmail,
      supportPhone: sanitizeText(s.supportPhone, 40),
      whatsappNumber: sanitizeText(s.whatsappNumber, 40),
      heroBannerTitle: sanitizeText(s.heroBannerTitle, 200),
      heroBannerSubtitle: sanitizeText(s.heroBannerSubtitle, 400),
      disabledThemes: cleanDisabledThemes,
      enableNewExperienceEngine:
        typeof s.enableNewExperienceEngine === "boolean"
          ? s.enableNewExperienceEngine
          : store.platformSettings.enableNewExperienceEngine !== false,
      updatedAt: new Date().toISOString(),
    };

    logActivity({
      actorUid: authUser.uid,
      actorEmail: authUser.email,
      actorRole: "super_admin",
      action: "PLATFORM_SETTINGS_UPDATED",
      targetType: "settings",
      targetId: "public",
      details: `Updated UPI (${store.platformSettings.upiId}) & website branding`,
    });
    persistStore();
    return res.json({ success: true, settings: store.platformSettings });
  });

  app.put("/api/admin/projects/:projectId", requireAdmin, (req, res) => {
    const authUser = (req as any).authUser as TokenPayload;
    const project = store.surpriseProjects.find((p) => p.id === req.params.projectId);
    if (!project) return res.status(404).json({ success: false, error: "Project not found" });

    if (typeof req.body.isActive === "boolean") project.isActive = req.body.isActive;
    if (typeof req.body.isPublic === "boolean") project.isPublic = req.body.isPublic;
    project.updatedAt = new Date().toISOString();

    logActivity({
      actorUid: authUser.uid,
      actorEmail: authUser.email,
      actorRole: "super_admin",
      action: "PROJECT_STATUS_UPDATED",
      targetType: "project",
      targetId: project.id,
      details: `Active=${project.isActive}, Public=${project.isPublic}`,
    });
    persistStore();
    return res.json({ success: true, project });
  });

  app.post("/api/admin/hydrate-from-cloud", requireAdmin, (req, res) => {
    const {
      categories: cloudCats,
      packages: cloudPkgs,
      settings: cloudSettings,
      customers: cloudCustomers,
      orders: cloudOrders,
      payments: cloudPayments,
      projects: cloudProjects,
    } = req.body || {};

    const mergedCounts = {
      categories: 0,
      packages: 0,
      settings: 0,
      customers: 0,
      orders: 0,
      payments: 0,
      projects: 0,
    };

    if (Array.isArray(cloudCats)) {
      for (const c of cloudCats.slice(0, 50)) {
        if (!c || typeof c !== "object" || !(CANONICAL_SLUGS as readonly string[]).includes(c.slug)) {
          continue;
        }
        const lockedTheme = CANONICAL_THEME_BY_SLUG[c.slug as CanonicalSlug];
        const idx = store.categories.findIndex((x) => x.id === c.id || x.slug === c.slug);
        if (idx >= 0) {
          if (toEpochMs(c.updatedAt) > toEpochMs(store.categories[idx].updatedAt)) {
            store.categories[idx] = {
              ...store.categories[idx],
              name: sanitizeText(c.name, 120) || store.categories[idx].name,
              tagline: sanitizeText(c.tagline, 200),
              description: sanitizeText(c.description, 1000),
              icon: sanitizeText(c.icon, 40) || store.categories[idx].icon,
              basePrice: Number(c.basePrice ?? store.categories[idx].basePrice),
              defaultTheme: lockedTheme,
              isActive: typeof c.isActive === "boolean" ? c.isActive : store.categories[idx].isActive,
              sortOrder: Number(c.sortOrder ?? store.categories[idx].sortOrder),
              features: Array.isArray(c.features) ? c.features.slice(0, 20) : store.categories[idx].features,
              updatedAt: c.updatedAt || store.categories[idx].updatedAt,
            };
            mergedCounts.categories += 1;
          }
        }
      }
    }

    if (Array.isArray(cloudPkgs)) {
      for (const p of cloudPkgs.slice(0, 50)) {
        if (!p || typeof p !== "object" || !p.id || !p.name) continue;
        const idx = store.packages.findIndex((x) => x.id === p.id);
        if (idx >= 0) {
          if (toEpochMs(p.updatedAt) > toEpochMs(store.packages[idx].updatedAt)) {
            store.packages[idx] = {
              ...store.packages[idx],
              ...p,
              name: sanitizeText(p.name, 120),
              description: sanitizeText(p.description, 500),
              price: Number(p.price ?? store.packages[idx].price),
            };
            mergedCounts.packages += 1;
          }
        } else {
          store.packages.push({
            ...p,
            id: sanitizeText(p.id, 128),
            name: sanitizeText(p.name, 120),
            description: sanitizeText(p.description, 500),
            price: Number(p.price || 0),
          });
          mergedCounts.packages += 1;
        }
      }
    }

    if (cloudSettings && typeof cloudSettings === "object") {
      if (toEpochMs(cloudSettings.updatedAt) > toEpochMs(store.platformSettings?.updatedAt)) {
        const incomingQr =
          typeof cloudSettings.upiQrUrl === "string"
            ? isSafeQrImageUrlServer(cloudSettings.upiQrUrl)
            : "";
        const existingQr = isSafeQrImageUrlServer(store.platformSettings?.upiQrUrl);
        store.platformSettings = {
          ...store.platformSettings,
          brandName: sanitizeText(cloudSettings.brandName, 100) || store.platformSettings.brandName,
          tagline: sanitizeText(cloudSettings.tagline, 200),
          upiId: sanitizeText(cloudSettings.upiId, 120) || store.platformSettings.upiId,
          upiMerchantName:
            sanitizeText(cloudSettings.upiMerchantName, 120) ||
            store.platformSettings.upiMerchantName,
          upiQrUrl: incomingQr || existingQr || "",
          paymentInstructions:
            typeof cloudSettings.paymentInstructions === "string"
              ? sanitizeText(cloudSettings.paymentInstructions, 2000)
              : store.platformSettings.paymentInstructions,
          supportEmail: sanitizeText(cloudSettings.supportEmail, 150),
          supportPhone: sanitizeText(cloudSettings.supportPhone, 40),
          whatsappNumber: sanitizeText(cloudSettings.whatsappNumber, 40),
          heroBannerTitle: sanitizeText(cloudSettings.heroBannerTitle, 200),
          heroBannerSubtitle: sanitizeText(cloudSettings.heroBannerSubtitle, 400),
          disabledThemes: Array.isArray(cloudSettings.disabledThemes)
            ? cloudSettings.disabledThemes
                .map((t: unknown) => sanitizeText(t, 60))
                .filter(Boolean)
                .slice(0, 35)
            : store.platformSettings.disabledThemes || [],
          enableNewExperienceEngine:
            typeof cloudSettings.enableNewExperienceEngine === "boolean"
              ? cloudSettings.enableNewExperienceEngine
              : store.platformSettings.enableNewExperienceEngine !== false,
          updatedAt: cloudSettings.updatedAt || new Date().toISOString(),
        };
        mergedCounts.settings = 1;
      }
    }

    if (Array.isArray(cloudCustomers)) {
      for (const u of cloudCustomers.slice(0, 100)) {
        if (!u || typeof u !== "object" || !u.uid) continue;
        const idx = store.users.findIndex((x) => x.uid === u.uid);
        const safeStatus = ["pending", "active", "suspended", "deactivated"].includes(u.status)
          ? u.status
          : "pending";
        if (idx >= 0) {
          if (toEpochMs(u.updatedAt) > toEpochMs(store.users[idx].updatedAt)) {
            store.users[idx] = {
              ...store.users[idx],
              email: sanitizeText(u.email, 200) || store.users[idx].email,
              fullName: sanitizeText(u.fullName, 120) || store.users[idx].fullName,
              mobile: sanitizeText(u.mobile, 30) || store.users[idx].mobile,
              status: safeStatus,
              updatedAt: u.updatedAt || store.users[idx].updatedAt,
            };
            mergedCounts.customers += 1;
          }
        } else {
          store.users.push({
            uid: sanitizeText(u.uid, 128),
            email: sanitizeText(u.email, 200) || "",
            fullName: sanitizeText(u.fullName, 120) || "Customer",
            mobile: sanitizeText(u.mobile, 30) || "",
            role: "customer",
            status: safeStatus,
            createdAt: u.createdAt || new Date().toISOString(),
            updatedAt: u.updatedAt || new Date().toISOString(),
          });
          mergedCounts.customers += 1;
        }
      }
    }

    if (Array.isArray(cloudOrders)) {
      for (const o of cloudOrders.slice(0, 100)) {
        if (!o || typeof o !== "object" || !o.id) continue;
        const { orderAccessToken: _rawTok, ...safeO } = o;
        const idx = store.orders.findIndex((x) => x.id === safeO.id);
        if (idx >= 0) {
          if (toEpochMs(safeO.updatedAt) > toEpochMs(store.orders[idx].updatedAt)) {
            store.orders[idx] = {
              ...store.orders[idx],
              ...safeO,
              orderAccessTokenHash:
                store.orders[idx].orderAccessTokenHash || safeO.orderAccessTokenHash,
              orderAccessTokenExpiresAt:
                store.orders[idx].orderAccessTokenExpiresAt || safeO.orderAccessTokenExpiresAt,
            };
            mergedCounts.orders += 1;
          }
        } else {
          // Never fabricate a fresh guest orderAccessToken during cloud hydration;
          // preserve any existing orderAccessTokenHash from Firestore.
          store.orders.push({
            ...safeO,
            orderAccessTokenHash:
              typeof safeO.orderAccessTokenHash === "string" &&
              /^[a-f0-9]{64}$/.test(safeO.orderAccessTokenHash)
                ? safeO.orderAccessTokenHash
                : undefined,
          });
          mergedCounts.orders += 1;
        }
      }
    }

    if (Array.isArray(cloudPayments)) {
      for (const pay of cloudPayments.slice(0, 100)) {
        if (!pay || typeof pay !== "object" || !pay.id) continue;
        const cleanPay = stripSensitivePaymentFields(pay);
        const idx = store.payments.findIndex((x) => x.id === cleanPay.id);
        if (idx >= 0) {
          if (toEpochMs(cleanPay.updatedAt) > toEpochMs(store.payments[idx].updatedAt)) {
            store.payments[idx] = {
              ...store.payments[idx],
              ...cleanPay,
            };
            mergedCounts.payments += 1;
          }
        } else {
          store.payments.push(cleanPay);
          mergedCounts.payments += 1;
        }
      }
    }

    if (Array.isArray(cloudProjects)) {
      for (const proj of cloudProjects.slice(0, 100)) {
        if (!proj || typeof proj !== "object" || !proj.id) continue;
        const idx = store.surpriseProjects.findIndex((x) => x.id === proj.id);
        if (idx >= 0) {
          if (isIncomingProjectNewer(store.surpriseProjects[idx], proj)) {
            store.surpriseProjects[idx] = {
              ...store.surpriseProjects[idx],
              ...proj,
            };
            mergedCounts.projects += 1;
          }
        } else {
          store.surpriseProjects.push(proj);
          mergedCounts.projects += 1;
        }
      }
    }

    const totalMerged = Object.values(mergedCounts).reduce((a, b) => a + b, 0);
    if (totalMerged > 0) {
      persistStore();
    }

    return res.json({ success: true, mergedCounts });
  });

  // Return JSON 404 for unknown API routes instead of falling through to SPA HTML
  app.use("/api", (_req, res) => {
    res.status(404).json({ success: false, error: "API endpoint not found." });
  });

  // Catch unexpected API/middleware errors and return honest JSON responses
  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) {
      return next(err);
    }
    console.error("Unhandled Express error:", err);
    if (req.path.startsWith("/api")) {
      const status =
        typeof err?.status === "number" && err.status >= 400 && err.status < 600
          ? err.status
          : err?.type === "entity.parse.failed"
          ? 400
          : 500;
      const message =
        err?.type === "entity.parse.failed"
          ? "Invalid JSON request body."
          : status >= 500
          ? "An unexpected server error occurred. Please try again."
          : err?.message || "Request failed.";
      return res.status(status).json({ success: false, error: message });
    }
    return next(err);
  });

  const httpServer = http.createServer(app);

  // =========================================================================
  // VITE / STATIC PRODUCTION SERVING
  // =========================================================================
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === "true" ? false : { server: httpServer },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    const distIndexPath = path.join(distPath, "index.html");
    const cachedDistIndexHtml = fs.existsSync(distIndexPath)
      ? fs.readFileSync(distIndexPath, "utf-8")
      : "";

    app.use(
      express.static(distPath, {
        index: false,
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (base === "index.html" || base === "sw.js" || base === "manifest.webmanifest") {
            res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
            res.setHeader("Pragma", "no-cache");
          }
        },
      })
    );
    app.get("*", (req, res) => {
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      res.setHeader("Pragma", "no-cache");
      const rawHtml =
        cachedDistIndexHtml ||
        (fs.existsSync(distIndexPath) ? fs.readFileSync(distIndexPath, "utf-8") : "");
      if (!rawHtml) {
        return res.status(500).send("Application build missing.");
      }
      const origin = getPublicOrigin(req);
      const { html, status, robots } = injectRouteSeoIntoHtml(rawHtml, req.path, origin);
      if (robots.includes("noindex")) {
        res.setHeader("X-Robots-Tag", robots);
      }
      return res.status(status).type("html").send(html);
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`LoveWish SaaS Server running on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("[LoveWish FATAL] Failed to start server:", err);
  process.exit(1);
});

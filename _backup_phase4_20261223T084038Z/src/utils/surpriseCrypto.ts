import type { SurpriseConfig } from '../types';

export const MIN_SITE_LOCK_PASSPHRASE_LENGTH = 12;
export const DEFAULT_PBKDF2_ITERATIONS = 600_000;
export const MAX_PBKDF2_ITERATIONS = 2_000_000;
export const MAX_CIPHERTEXT_CHARS = 900_000;

export interface EncryptedSurprisePayload {
  version: 1;
  alg: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
}

export interface PassphraseValidationResult {
  valid: boolean;
  error?: string;
}

function getSubtleCrypto(): SubtleCrypto {
  const c = globalThis.crypto;
  if (!c?.subtle || typeof c.getRandomValues !== 'function') {
    throw new Error('Secure encryption is not supported in this browser.');
  }
  return c.subtle;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  if (typeof base64 !== 'string' || base64.length === 0 || !/^[A-Za-z0-9+/=]+$/.test(base64)) {
    throw new Error('Encrypted surprise data is corrupted or invalid.');
  }
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'));
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toArrayBuffer(view: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  return copy.buffer;
}

export function validateSiteLockPassphrase(rawPassphrase: string): PassphraseValidationResult {
  const trimmed = typeof rawPassphrase === 'string' ? rawPassphrase.trim() : '';
  if (trimmed.length < MIN_SITE_LOCK_PASSPHRASE_LENGTH) {
    return {
      valid: false,
      error: `Site lock passphrase must be at least ${MIN_SITE_LOCK_PASSPHRASE_LENGTH} characters long.`,
    };
  }
  if (trimmed.length > 200) {
    return {
      valid: false,
      error: 'Site lock passphrase must be 200 characters or fewer.',
    };
  }
  const uniqueChars = new Set(trimmed.toLowerCase()).size;
  if (uniqueChars < 4) {
    return {
      valid: false,
      error: 'Please choose a stronger passphrase with more varied characters.',
    };
  }
  const hasLower = /[a-z]/.test(trimmed);
  const hasUpper = /[A-Z]/.test(trimmed);
  const hasDigit = /[0-9]/.test(trimmed);
  const hasSymbolOrSpace = /[^a-zA-Z0-9]/.test(trimmed);
  const classCount = [hasLower, hasUpper, hasDigit, hasSymbolOrSpace].filter(Boolean).length;
  if (classCount < 2) {
    return {
      valid: false,
      error:
        'Please include at least two character types (for example, letters and numbers, or multiple words with spaces/symbols).',
    };
  }
  return { valid: true };
}

export function isEncryptedSurprisePayload(value: unknown): value is EncryptedSurprisePayload {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  return (
    p.version === 1 &&
    p.alg === 'AES-256-GCM' &&
    p.kdf === 'PBKDF2-SHA256' &&
    typeof p.iterations === 'number' &&
    Number.isInteger(p.iterations) &&
    p.iterations >= DEFAULT_PBKDF2_ITERATIONS &&
    p.iterations <= MAX_PBKDF2_ITERATIONS &&
    typeof p.salt === 'string' &&
    p.salt.length >= 16 &&
    p.salt.length <= 128 &&
    typeof p.iv === 'string' &&
    p.iv.length >= 12 &&
    p.iv.length <= 64 &&
    typeof p.ciphertext === 'string' &&
    p.ciphertext.length >= 16 &&
    p.ciphertext.length <= MAX_CIPHERTEXT_CHARS
  );
}

/**
 * Strips all private/sensitive fields from a locked surprise config, leaving only
 * the minimal non-sensitive teaser required to render the Site Lock screen theme.
 */
export function buildMinimalLockedTeaserConfig(config: SurpriseConfig): Partial<SurpriseConfig> {
  return {
    recipientName: String(config?.recipientName || 'Someone Special').slice(0, 120),
    occasionTitle: String(config?.occasionTitle || 'Private Surprise').slice(0, 160),
    occasionCategory: config?.occasionCategory,
    occasionHeadlinePrefix: config?.occasionHeadlinePrefix
      ? String(config.occasionHeadlinePrefix).slice(0, 160)
      : undefined,
    theme: config?.theme,
    siteLockEnabled: true,
  };
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number,
  usage: KeyUsage[]
): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();
  const encoder = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    'raw',
    toArrayBuffer(encoder.encode(passphrase)),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    usage
  );
}

export async function encryptSurpriseConfig(
  config: SurpriseConfig,
  passphrase: string,
  iterations: number = DEFAULT_PBKDF2_ITERATIONS
): Promise<EncryptedSurprisePayload> {
  const trimmed = passphrase.trim();
  const validation = validateSiteLockPassphrase(trimmed);
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid site lock passphrase.');
  }
  if (!Number.isInteger(iterations) || iterations < DEFAULT_PBKDF2_ITERATIONS || iterations > MAX_PBKDF2_ITERATIONS) {
    throw new Error('Invalid key derivation parameters.');
  }

  // Never encrypt plaintext password fields inside the recipient payload
  const sanitized = JSON.parse(JSON.stringify(config || {})) as Record<string, unknown>;
  delete sanitized.siteLockPassword;
  delete sanitized.customizationPassword;
  delete sanitized.mediaLibrary;

  const subtle = getSubtleCrypto();
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(trimmed, salt, iterations, ['encrypt']);
  const encoded = new TextEncoder().encode(JSON.stringify(sanitized));
  const cipherBuffer = await subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(encoded)
  );
  const ciphertext = bytesToBase64(new Uint8Array(cipherBuffer));
  if (ciphertext.length > MAX_CIPHERTEXT_CHARS) {
    throw new Error(
      'Encrypted surprise content is too large for free-tier storage. Please compress or remove large inline images.'
    );
  }

  return {
    version: 1,
    alg: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext,
  };
}

export async function decryptSurpriseConfig(
  payload: EncryptedSurprisePayload,
  passphrase: string
): Promise<SurpriseConfig> {
  if (!isEncryptedSurprisePayload(payload)) {
    throw new Error('Encrypted surprise data is corrupted or unsupported.');
  }
  const trimmed = typeof passphrase === 'string' ? passphrase.trim() : '';
  if (!trimmed) {
    throw new Error('Please enter the passphrase to unlock this surprise.');
  }

  let salt: Uint8Array;
  let iv: Uint8Array;
  let cipherBytes: Uint8Array;
  try {
    salt = base64ToBytes(payload.salt);
    iv = base64ToBytes(payload.iv);
    cipherBytes = base64ToBytes(payload.ciphertext);
  } catch {
    throw new Error('Encrypted surprise data is corrupted or invalid.');
  }

  if (salt.byteLength < 16 || iv.byteLength !== 12 || cipherBytes.byteLength < 16) {
    throw new Error('Encrypted surprise data is corrupted or invalid.');
  }

  const subtle = getSubtleCrypto();
  let plainBuffer: ArrayBuffer;
  try {
    const key = await deriveAesKey(trimmed, salt, payload.iterations, ['decrypt']);
    plainBuffer = await subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv) },
      key,
      toArrayBuffer(cipherBytes)
    );
  } catch {
    throw new Error('Incorrect passphrase or corrupted surprise data. Please try again.');
  }

  try {
    const text = new TextDecoder().decode(plainBuffer);
    const parsed = JSON.parse(text) as SurpriseConfig;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Invalid payload');
    }
    return {
      ...parsed,
      siteLockEnabled: true,
      siteLockPassword: '',
      customizationPassword: '',
    };
  } catch {
    throw new Error('Decrypted surprise data appears corrupted.');
  }
}

/**
 * Pure Spark Free-Tier UPI QR validation & resolution helpers.
 * Safe to import from React, Node/Express, and isolated unit tests.
 */
import {
  MAX_INLINE_IMAGE_BYTES,
  MAX_INLINE_IMAGE_DATA_URL_CHARS,
  estimateDataUrlBinaryBytes,
  isLegacyServerMediaUrl,
  isValidExternalHttpsUrl,
} from './sparkMediaBudget';

export const MAX_QR_BINARY_BYTES = MAX_INLINE_IMAGE_BYTES; // 90 KB (92,160 bytes)
export const MAX_QR_DATA_URL_CHARS = MAX_INLINE_IMAGE_DATA_URL_CHARS; // 123,000 chars (~90 KB base64 + header)
export const MAX_QR_INPUT_BYTES = 10 * 1024 * 1024; // 10 MB raw upload ceiling before client compression
export const MAX_QR_EXTERNAL_URL_LENGTH = 2_000;

export const ALLOWED_QR_INPUT_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
export const DURABLE_QR_DATA_URL_REGEX =
  /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/;
export const CHECKOUT_COMPAT_QR_DATA_URL_REGEX =
  /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

export interface QrValidationResult {
  ok: boolean;
  normalizedUrl: string;
  error?: string;
  warning?: string;
}

export function isLegacyApiMediaQrUrl(url?: string | null): boolean {
  return isLegacyServerMediaUrl(typeof url === 'string' ? url.trim() : url);
}

/**
 * Strictly validates a newly uploaded/saved durable inline QR image:
 * - Only data:image/png;base64,... or data:image/jpeg;base64,...
 * - Base64 length <= 123,000 chars and decoded binary size > 0 and <= 90 KB (92,160 bytes)
 */
export function isDurableDataQrUrl(url?: string | null): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > MAX_QR_DATA_URL_CHARS) return false;
  if (!DURABLE_QR_DATA_URL_REGEX.test(trimmed)) return false;
  const bytes = estimateDataUrlBinaryBytes(trimmed);
  return bytes > 0 && bytes <= MAX_QR_BINARY_BYTES;
}

/**
 * Validates inline QR data URLs accepted for checkout rendering, including
 * backward-compatible WebP images already persisted in Firestore (still <= 90 KB).
 */
export function isCheckoutCompatDataQrUrl(url?: string | null): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > MAX_QR_DATA_URL_CHARS) return false;
  if (!CHECKOUT_COMPAT_QR_DATA_URL_REGEX.test(trimmed)) return false;
  const bytes = estimateDataUrlBinaryBytes(trimmed);
  return bytes > 0 && bytes <= MAX_QR_BINARY_BYTES;
}

export function isValidExternalHttpsQrUrl(url?: string | null): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > MAX_QR_EXTERNAL_URL_LENGTH) return false;
  return isValidExternalHttpsUrl(trimmed);
}

/**
 * Returns true if the URL is safe and durable for checkout <img> rendering.
 * Explicitly rejects obsolete /api/media/ paths, http://, SVG, HTML, javascript:,
 * blob:, and oversized (> 90 KB) data URLs.
 */
export function isRenderableCheckoutQrUrl(url?: string | null): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('blob:') ||
    lower.startsWith('data:text/') ||
    lower.startsWith('data:image/svg')
  ) {
    return false;
  }
  if (isLegacyApiMediaQrUrl(trimmed)) {
    return false;
  }
  return isCheckoutCompatDataQrUrl(trimmed) || isValidExternalHttpsQrUrl(trimmed);
}

/**
 * Picks the first safe, renderable checkout QR URL from ordered sources
 * (e.g. freshest settings, API, Firestore, context). Returns '' to cleanly
 * fall back to the auto-generated dynamic UPI QR when none are valid.
 */
export function resolveCheckoutQrUrl(candidates: Array<string | null | undefined>): string {
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && isRenderableCheckoutQrUrl(candidate)) {
      return candidate.trim();
    }
  }
  return '';
}

/**
 * Validates raw file metadata before client-side QR compression.
 */
export function validateQrUploadFileMeta(
  mimeType: string,
  sizeBytes: number
): { ok: boolean; error?: string } {
  const mime = String(mimeType || '').trim().toLowerCase();
  if (!ALLOWED_QR_INPUT_MIMES.has(mime)) {
    return {
      ok: false,
      error: 'Please upload a PNG, JPG, or WebP QR code image (SVG, HTML, and non-image files are not allowed).',
    };
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_QR_INPUT_BYTES) {
    return {
      ok: false,
      error: 'QR image must be between 1 byte and 10 MB before compression.',
    };
  }
  return { ok: true };
}

/**
 * Validates a UPI QR value before persisting platform settings.
 * - Empty string is allowed (explicitly switches checkout to auto-generated dynamic UPI QR).
 * - Rejects new/changed obsolete /api/media/ URLs with a clear admin error.
 * - Allows an UNCHANGED legacy /api/media/ value solely so non-QR settings edits do not
 *   silently erase or block saving, while returning a prominent warning.
 * - New inline data URLs must be PNG or JPEG base64 strictly <= 90 KB binary (<= 123,000 chars).
 * - External URLs must be valid https:// URLs (<= 2,000 chars).
 */
export function validateQrUrlForSave(
  url: unknown,
  previousUrl?: string | null
): QrValidationResult {
  if (typeof url !== 'string') {
    return {
      ok: false,
      normalizedUrl: '',
      error: 'UPI QR URL must be a valid string.',
    };
  }

  const trimmed = url.trim();
  if (!trimmed) {
    return { ok: true, normalizedUrl: '' };
  }

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('blob:') ||
    lower.startsWith('data:text/') ||
    lower.startsWith('data:image/svg')
  ) {
    return {
      ok: false,
      normalizedUrl: '',
      error: 'Unsupported QR image format. Please upload a PNG or JPG QR image (max 90 KB) or use an https:// URL.',
    };
  }

  if (isLegacyApiMediaQrUrl(trimmed)) {
    const prevTrimmed = typeof previousUrl === 'string' ? previousUrl.trim() : '';
    if (prevTrimmed && trimmed === prevTrimmed) {
      return {
        ok: true,
        normalizedUrl: trimmed,
        warning:
          'Current QR uses a broken legacy /api/media/ path that is unavailable after restarts. Upload your real PNG or JPG QR image (max 90 KB) to restore durable checkout display.',
      };
    }
    return {
      ok: false,
      normalizedUrl: '',
      error:
        'Temporary /api/media/ paths are no longer allowed for UPI QR codes. Upload a PNG or JPG QR image (max 90 KB) or enter a valid https:// image URL.',
    };
  }

  if (lower.startsWith('data:')) {
    if (!DURABLE_QR_DATA_URL_REGEX.test(trimmed)) {
      return {
        ok: false,
        normalizedUrl: '',
        error:
          'Inline QR images must be durable PNG or JPEG base64 data URLs (data:image/png;base64,... or data:image/jpeg;base64,...).',
      };
    }
    const bytes = estimateDataUrlBinaryBytes(trimmed);
    if (bytes <= 0) {
      return {
        ok: false,
        normalizedUrl: '',
        error: 'Inline QR image data is empty or corrupted.',
      };
    }
    if (bytes > MAX_QR_BINARY_BYTES || trimmed.length > MAX_QR_DATA_URL_CHARS) {
      const kb = Math.ceil(bytes / 1024);
      return {
        ok: false,
        normalizedUrl: '',
        error: `QR image is too large (${kb} KB). Maximum allowed size is 90 KB.`,
      };
    }
    return { ok: true, normalizedUrl: trimmed };
  }

  if (isValidExternalHttpsQrUrl(trimmed)) {
    return { ok: true, normalizedUrl: trimmed };
  }

  return {
    ok: false,
    normalizedUrl: '',
    error:
      'Please upload a PNG or JPG QR image (max 90 KB) or enter a valid external https:// image URL.',
  };
}

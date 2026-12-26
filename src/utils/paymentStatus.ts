import type { OrderStatus, PaymentStatus } from '../types';
import {
  MAX_QR_DATA_URL_CHARS,
  isCheckoutCompatDataQrUrl,
  isRenderableCheckoutQrUrl,
} from './upiQrValidation';

export const MAX_DURABLE_QR_DATA_URL_LENGTH = MAX_QR_DATA_URL_CHARS;
export const LEGACY_FIRESTORE_QR_URL_MAX_LENGTH = 2_000;

/**
 * Treats both the canonical 'paid' status and legacy 'verified' status as PAID
 * so existing approved purchases remain unlocked without migration data loss.
 */
export function isPaidPaymentStatus(status?: string | null): boolean {
  const s = String(status || '').trim().toLowerCase();
  return s === 'paid' || s === 'verified';
}

export function isApprovedOrderStatus(status?: string | null): boolean {
  return String(status || '').trim().toLowerCase() === 'approved';
}

export function isPendingPaymentStatus(status?: string | null): boolean {
  const s = String(status || '').trim().toLowerCase();
  return s === 'pending' || s === 'submitted';
}

export function isRejectedPaymentStatus(status?: string | null): boolean {
  const s = String(status || '').trim().toLowerCase();
  return s === 'rejected' || s === 'refunded';
}

/**
 * Maps internal payment status to the Firestore wire status supported by both
 * legacy deployed rules (where only 'verified' is allowed) and updated rules
 * (where both 'paid' and 'verified' are allowed).
 */
export function toFirestoreCompatPaymentStatus(
  status?: PaymentStatus | string | null
): 'pending' | 'submitted' | 'verified' | 'rejected' | 'refunded' {
  const s = String(status || '').trim().toLowerCase();
  if (s === 'paid' || s === 'verified') return 'verified';
  if (s === 'submitted') return 'submitted';
  if (s === 'rejected') return 'rejected';
  if (s === 'refunded') return 'refunded';
  return 'pending';
}

export function formatPaymentStatusBadge(status?: PaymentStatus | string | null): string {
  const s = String(status || '').trim().toLowerCase();
  if (s === 'paid' || s === 'verified') return 'PAID';
  if (s === 'submitted') return 'Pending Verification';
  if (s === 'rejected') return 'Rejected';
  if (s === 'refunded') return 'Refunded';
  return 'Pending Payment';
}

export function formatOrderStatusBadge(
  status?: OrderStatus | string | null,
  paymentStatus?: PaymentStatus | string | null
): string {
  if (isApprovedOrderStatus(status) || isPaidPaymentStatus(paymentStatus)) {
    return 'PAID & Approved';
  }
  const s = String(status || '').trim().toLowerCase();
  if (s === 'payment_submitted') return 'Payment Submitted';
  if (s === 'rejected') return 'Rejected';
  if (s === 'cancelled') return 'Cancelled';
  return 'Pending Payment';
}

/**
 * Strictly validates a custom UPI QR URL or compact raster base64 data URL.
 * Rejects SVG, HTML, javascript:, blob:, /api/media/, oversized (> 90 KB) payloads, and malformed data URIs.
 */
export function isValidQrDataUrl(url?: string | null): boolean {
  return isCheckoutCompatDataQrUrl(url);
}

export function isSafeQrImageUrl(url?: string | null): boolean {
  return isRenderableCheckoutQrUrl(url);
}

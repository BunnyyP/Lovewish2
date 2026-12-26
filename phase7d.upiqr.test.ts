/**
 * LoveWish Phase 7D — Isolated UPI QR Durability Validation & Regression Tests
 * Zero production writes, zero Firestore network calls, zero store.json edits.
 * Run with: npx tsx phase7d.upiqr.test.ts
 */
import assert from 'node:assert/strict';
import {
  MAX_QR_BINARY_BYTES,
  MAX_QR_DATA_URL_CHARS,
  isDurableDataQrUrl,
  isLegacyApiMediaQrUrl,
  isRenderableCheckoutQrUrl,
  isValidExternalHttpsQrUrl,
  resolveCheckoutQrUrl,
  validateQrUploadFileMeta,
  validateQrUrlForSave,
} from './src/utils/upiQrValidation';
import {
  MAX_DURABLE_QR_DATA_URL_LENGTH,
  isSafeQrImageUrl,
  isValidQrDataUrl,
} from './src/utils/paymentStatus';
import { estimateDataUrlBinaryBytes } from './src/utils/sparkMediaBudget';

// Guard global fetch to prove zero production Firestore or HTTP writes occur
const originalFetch = globalThis.fetch;
let fetchCallCount = 0;
globalThis.fetch = (async (...args: unknown[]) => {
  fetchCallCount += 1;
  throw new Error(`Unexpected network call during isolated Phase 7D test: ${String(args[0])}`);
}) as typeof fetch;

function makeBase64DataUrl(mime: string, byteLength: number): string {
  const buf = Buffer.alloc(byteLength, 0x42);
  return `data:${mime};base64,${buf.toString('base64')}`;
}

const LEGACY_LIVE_QR = '/api/media/1797943057018_868d20c05060_14499_png.png';
const VALID_HTTPS_QR = 'https://cdn.example.com/lovewish/merchant-qr.png';
const VALID_SMALL_PNG = makeBase64DataUrl('image/png', 18 * 1024);
const VALID_SMALL_JPEG = makeBase64DataUrl('image/jpeg', 24 * 1024);
const EXACT_90KB_PNG = makeBase64DataUrl('image/png', MAX_QR_BINARY_BYTES);
const OVER_90KB_ONE_BYTE_PNG = makeBase64DataUrl('image/png', MAX_QR_BINARY_BYTES + 1);
const OVERSIZED_91KB_JPEG = makeBase64DataUrl('image/jpeg', 91 * 1024);
const COMPACT_WEBP = makeBase64DataUrl('image/webp', 12 * 1024);

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    console.error(`  FAIL  ${name}`);
    throw err;
  }
}

try {
  test('constants enforce exact 90 KB binary and 123,000 char ceiling', () => {
    assert.equal(MAX_QR_BINARY_BYTES, 90 * 1024);
    assert.equal(MAX_QR_DATA_URL_CHARS, 123_000);
    assert.equal(MAX_DURABLE_QR_DATA_URL_LENGTH, 123_000);
  });

  test('valid compressed data:image/png;base64 (<= 90 KB) is accepted for save and checkout', () => {
    assert.ok(estimateDataUrlBinaryBytes(VALID_SMALL_PNG) <= MAX_QR_BINARY_BYTES);
    assert.equal(isDurableDataQrUrl(VALID_SMALL_PNG), true);
    assert.equal(isRenderableCheckoutQrUrl(VALID_SMALL_PNG), true);
    assert.equal(isValidQrDataUrl(VALID_SMALL_PNG), true);
    assert.equal(isSafeQrImageUrl(VALID_SMALL_PNG), true);
    const saveRes = validateQrUrlForSave(VALID_SMALL_PNG, LEGACY_LIVE_QR);
    assert.equal(saveRes.ok, true);
    assert.equal(saveRes.normalizedUrl, VALID_SMALL_PNG);
  });

  test('valid compressed data:image/jpeg;base64 (<= 90 KB) is accepted for save and checkout', () => {
    assert.ok(estimateDataUrlBinaryBytes(VALID_SMALL_JPEG) <= MAX_QR_BINARY_BYTES);
    assert.equal(isDurableDataQrUrl(VALID_SMALL_JPEG), true);
    assert.equal(isRenderableCheckoutQrUrl(VALID_SMALL_JPEG), true);
    assert.equal(isValidQrDataUrl(VALID_SMALL_JPEG), true);
    assert.equal(isSafeQrImageUrl(VALID_SMALL_JPEG), true);
    const saveRes = validateQrUrlForSave(VALID_SMALL_JPEG, LEGACY_LIVE_QR);
    assert.equal(saveRes.ok, true);
    assert.equal(saveRes.normalizedUrl, VALID_SMALL_JPEG);
  });

  test('exact 90 KB boundary passes; 90 KB + 1 byte and 91 KB are rejected', () => {
    assert.equal(estimateDataUrlBinaryBytes(EXACT_90KB_PNG), 90 * 1024);
    assert.equal(isDurableDataQrUrl(EXACT_90KB_PNG), true);
    assert.equal(validateQrUrlForSave(EXACT_90KB_PNG).ok, true);

    assert.equal(isDurableDataQrUrl(OVER_90KB_ONE_BYTE_PNG), false);
    assert.equal(isRenderableCheckoutQrUrl(OVER_90KB_ONE_BYTE_PNG), false);
    assert.equal(validateQrUrlForSave(OVER_90KB_ONE_BYTE_PNG).ok, false);

    assert.equal(isDurableDataQrUrl(OVERSIZED_91KB_JPEG), false);
    assert.equal(isSafeQrImageUrl(OVERSIZED_91KB_JPEG), false);
    const oversizedSave = validateQrUrlForSave(OVERSIZED_91KB_JPEG, VALID_SMALL_PNG);
    assert.equal(oversizedSave.ok, false);
    assert.match(String(oversizedSave.error), /90 KB/i);
  });

  test('invalid MIME types and unsafe schemes are rejected', () => {
    const badUrls = [
      'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
      makeBase64DataUrl('image/gif', 1024),
      'javascript:alert(1)',
      'vbscript:msgbox(1)',
      'blob:https://lovewish.in/1234',
      'http://insecure.example.com/qr.png',
      'ftp://example.com/qr.png',
      'not-a-url',
    ];
    for (const bad of badUrls) {
      assert.equal(isDurableDataQrUrl(bad), false, `should reject durable: ${bad}`);
      assert.equal(isRenderableCheckoutQrUrl(bad), false, `should reject render: ${bad}`);
      assert.equal(isSafeQrImageUrl(bad), false, `should reject safeQr: ${bad}`);
      assert.equal(validateQrUrlForSave(bad, VALID_SMALL_PNG).ok, false, `should reject save: ${bad}`);
    }
  });

  test('new WebP data URL is rejected for save, but compact legacy WebP still renders on checkout', () => {
    assert.equal(isDurableDataQrUrl(COMPACT_WEBP), false);
    assert.equal(validateQrUrlForSave(COMPACT_WEBP).ok, false);
    assert.equal(isRenderableCheckoutQrUrl(COMPACT_WEBP), true);
  });

  test('raw upload metadata validation accepts PNG/JPG/WebP and rejects SVG/HTML/oversized', () => {
    assert.equal(validateQrUploadFileMeta('image/png', 1024).ok, true);
    assert.equal(validateQrUploadFileMeta('image/jpeg', 1024).ok, true);
    assert.equal(validateQrUploadFileMeta('image/webp', 1024).ok, true);
    assert.equal(validateQrUploadFileMeta('image/svg+xml', 1024).ok, false);
    assert.equal(validateQrUploadFileMeta('text/html', 1024).ok, false);
    assert.equal(validateQrUploadFileMeta('image/png', 0).ok, false);
    assert.equal(validateQrUploadFileMeta('image/png', 11 * 1024 * 1024).ok, false);
  });

  test('legacy /api/media/ QR URL is detected, blocked on new saves, warned when unchanged, and skipped on checkout', () => {
    assert.equal(isLegacyApiMediaQrUrl(LEGACY_LIVE_QR), true);
    assert.equal(isLegacyApiMediaQrUrl(VALID_SMALL_PNG), false);
    assert.equal(isRenderableCheckoutQrUrl(LEGACY_LIVE_QR), false);
    assert.equal(isSafeQrImageUrl(LEGACY_LIVE_QR), false);

    // New save using /api/media/ is strictly rejected
    const newSave = validateQrUrlForSave(LEGACY_LIVE_QR, VALID_SMALL_PNG);
    assert.equal(newSave.ok, false);
    assert.match(String(newSave.error), /\/api\/media\//i);

    const newSaveFromEmpty = validateQrUrlForSave(LEGACY_LIVE_QR, '');
    assert.equal(newSaveFromEmpty.ok, false);

    // Unchanged legacy value allows unrelated settings edits with warning (does not erase existing record)
    const unchangedEdit = validateQrUrlForSave(LEGACY_LIVE_QR, LEGACY_LIVE_QR);
    assert.equal(unchangedEdit.ok, true);
    assert.equal(unchangedEdit.normalizedUrl, LEGACY_LIVE_QR);
    assert.ok(unchangedEdit.warning && unchangedEdit.warning.includes('/api/media/'));
  });

  test('valid external HTTPS URL accepted; oversized HTTPS and HTTP rejected', () => {
    assert.equal(isValidExternalHttpsQrUrl(VALID_HTTPS_QR), true);
    assert.equal(isRenderableCheckoutQrUrl(VALID_HTTPS_QR), true);
    assert.equal(validateQrUrlForSave(VALID_HTTPS_QR).ok, true);

    assert.equal(isValidExternalHttpsQrUrl('http://example.com/qr.png'), false);
    assert.equal(
      isValidExternalHttpsQrUrl(`https://example.com/${'a'.repeat(2005)}.png`),
      false
    );
  });

  test('explicit empty string is allowed to clear QR and fall back to dynamic UPI QR', () => {
    const clearRes = validateQrUrlForSave('', LEGACY_LIVE_QR);
    assert.equal(clearRes.ok, true);
    assert.equal(clearRes.normalizedUrl, '');
  });

  test('failed upload/save simulation preserves previous upiQrUrl untouched', () => {
    let draftQr = VALID_SMALL_PNG;
    const applyIfValid = (incoming: string) => {
      const check = validateQrUrlForSave(incoming, draftQr);
      if (check.ok) {
        draftQr = check.normalizedUrl;
      }
      return check;
    };

    const bad1 = applyIfValid(OVERSIZED_91KB_JPEG);
    assert.equal(bad1.ok, false);
    assert.equal(draftQr, VALID_SMALL_PNG);

    const bad2 = applyIfValid(LEGACY_LIVE_QR);
    assert.equal(bad2.ok, false);
    assert.equal(draftQr, VALID_SMALL_PNG);

    const bad3 = applyIfValid('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=');
    assert.equal(bad3.ok, false);
    assert.equal(draftQr, VALID_SMALL_PNG);
  });

  test('checkout page-refresh resolution picks durable data URL or HTTPS and skips legacy /api/media/', () => {
    // When live settings still hold broken /api/media/, checkout falls back cleanly to '' (dynamic QR)
    assert.equal(resolveCheckoutQrUrl([LEGACY_LIVE_QR, LEGACY_LIVE_QR, null, undefined]), '');

    // When a durable PNG data URL is persisted after refresh, checkout renders it
    assert.equal(resolveCheckoutQrUrl([VALID_SMALL_PNG, LEGACY_LIVE_QR]), VALID_SMALL_PNG);

    // When fresher settings still hold legacy /api/media/ but Firestore has durable JPEG, checkout picks JPEG
    assert.equal(resolveCheckoutQrUrl([LEGACY_LIVE_QR, VALID_SMALL_JPEG]), VALID_SMALL_JPEG);

    // External HTTPS QR is rendered after refresh
    assert.equal(resolveCheckoutQrUrl([LEGACY_LIVE_QR, VALID_HTTPS_QR]), VALID_HTTPS_QR);

    // Oversized (> 90 KB) data URL is skipped safely in favor of valid HTTPS or dynamic QR
    assert.equal(resolveCheckoutQrUrl([OVERSIZED_91KB_JPEG, VALID_HTTPS_QR]), VALID_HTTPS_QR);
    assert.equal(resolveCheckoutQrUrl([OVERSIZED_91KB_JPEG]), '');
  });

  test('zero production network or Firestore writes occurred', () => {
    assert.equal(fetchCallCount, 0);
  });

  console.log(`\nPhase 7D UPI QR tests: ${passed}/${passed} passed (0 network/Firestore writes).`);
} finally {
  globalThis.fetch = originalFetch;
}

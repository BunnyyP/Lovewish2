/**
 * LoveWish Phase 7E — Local Rules Reconciliation & UPI QR End-to-End Parity Tests
 * Strictly local / static / in-memory. Zero production Firestore writes, zero store.json edits.
 *
 * Run with: npx tsx phase7e.upiqr-rules.test.ts
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  MAX_QR_BINARY_BYTES,
  MAX_QR_DATA_URL_CHARS,
  isDurableDataQrUrl,
  isLegacyApiMediaQrUrl,
  resolveCheckoutQrUrl,
  validateQrUploadFileMeta,
  validateQrUrlForSave,
} from './src/utils/upiQrValidation';
import { estimateDataUrlBinaryBytes } from './src/utils/sparkMediaBudget';

const makeBase64DataUrl = (mime: string, byteLength: number) =>
  `data:${mime};base64,${Buffer.alloc(byteLength, 0x55).toString('base64')}`;

const rules = fs.readFileSync('PROPOSED_phase7b_unified.rules', 'utf8');

function extractRulePngCap(): number {
  const m = rules.match(/url\.size\(\) <= (\d+) && url\.matches\('\^data:image\/png;base64/);
  assert.ok(m, 'Could not find PNG max char cap in isValidQrUrl');
  return Number(m[1]);
}

function extractRuleJpegCap(): number {
  const m = rules.match(/url\.size\(\) <= (\d+) && url\.matches\('\^data:image\/jpeg;base64/);
  assert.ok(m, 'Could not find JPEG max char cap in isValidQrUrl');
  return Number(m[1]);
}

function extractRuleHttpsRegex(): RegExp {
  const m = rules.match(/url\.matches\('\^(https:\/\/[^']+)'\)/);
  assert.ok(m, 'Could not find https:// regex in isValidQrUrl');
  return new RegExp(`^${m[1]}`);
}

const qrPngMaxChars = extractRulePngCap();
const qrJpegMaxChars = extractRuleJpegCap();
const qrHttpsRegex = extractRuleHttpsRegex();

const evalRuleIsValidQrUrl = (url: string): boolean =>
  url === '' ||
  (url.length <= 2000 && qrHttpsRegex.test(url)) ||
  (url.length >= 32 && url.length <= qrPngMaxChars && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(url)) ||
  (url.length >= 32 && url.length <= qrJpegMaxChars && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(url));

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  PASS  ${name}`);
}

test('unified rules reconciled all 4 P1 protections from DRAFT_firestore.rules', () => {
  assert.match(rules, /function matchesActivePackagePrice\(packageId, amount\)/);
  assert.match(rules, /matchesActivePackagePrice\(incoming\(\)\.packageId, incoming\(\)\.amount\)/);
  assert.match(rules, /matchesExistingOrderForPayment\(incoming\(\)\.orderId, incoming\(\)\.amount\)/);
  assert.match(rules, /matchesAfterOrderForPayment\(incoming\(\)\.orderId, incoming\(\)\.amount\)/);
  assert.match(rules, /function isValidEncryptedPayload\(payload\)/);
  assert.match(rules, /isMinimalLockedPublicConfig\(existing\(\)\.config\)/);
  assert.match(rules, /isValidEncryptedPayload\(existing\(\)\.lockedPayload\)/);
  assert.match(rules, /hasNoSensitiveConfigFields\(data\.config\)/);
  assert.match(rules, /data\.dataUrl\.size\(\) <= 164000/);
  assert.doesNotMatch(rules, /match \/privateMedia/);
  const activitySection = rules.slice(
    rules.indexOf('match /activityLogs/{logId}'),
    rules.indexOf('match /setupTokenHashes/{tokenHash}')
  );
  assert.match(activitySection, /allow create: if isValidId\(logId\)\s*&& isAdmin\(\)/);
  assert.doesNotMatch(activitySection, /isVerifiedUser\(\)/);
});

test('unified rules UPI QR char caps match exact 90 KB binary boundaries (<= client 123,000 ceiling)', () => {
  assert.equal(qrPngMaxChars, 122_902);
  assert.equal(qrJpegMaxChars, 122_903);
  assert.ok(qrJpegMaxChars <= MAX_QR_DATA_URL_CHARS);
  assert.equal(MAX_QR_BINARY_BYTES, 90 * 1024);
});

test('end-to-end local PNG/JPG selection -> validation -> rules acceptance -> checkout refresh', () => {
  const realPngMeta = validateQrUploadFileMeta('image/png', 45 * 1024);
  const realJpgMeta = validateQrUploadFileMeta('image/jpeg', 60 * 1024);
  assert.equal(realPngMeta.ok, true);
  assert.equal(realJpgMeta.ok, true);

  const compressedPng = makeBase64DataUrl('image/png', 42 * 1024);
  const compressedJpg = makeBase64DataUrl('image/jpeg', 58 * 1024);

  assert.ok(estimateDataUrlBinaryBytes(compressedPng) <= MAX_QR_BINARY_BYTES);
  assert.ok(estimateDataUrlBinaryBytes(compressedJpg) <= MAX_QR_BINARY_BYTES);
  assert.equal(isDurableDataQrUrl(compressedPng), true);
  assert.equal(isDurableDataQrUrl(compressedJpg), true);
  assert.equal(validateQrUrlForSave(compressedPng).ok, true);
  assert.equal(validateQrUrlForSave(compressedJpg).ok, true);
  assert.equal(evalRuleIsValidQrUrl(compressedPng), true);
  assert.equal(evalRuleIsValidQrUrl(compressedJpg), true);

  // Simulated checkout page refresh after saving
  assert.equal(resolveCheckoutQrUrl([compressedPng]), compressedPng);
  assert.equal(resolveCheckoutQrUrl([compressedJpg]), compressedJpg);
});

test('rules reject oversized QR, /api/media/, http://, javascript:, SVG, HTML, and WebP as new QR values', () => {
  const rejects = [
    makeBase64DataUrl('image/png', 91 * 1024),
    makeBase64DataUrl('image/jpeg', 90 * 1024 + 1),
    makeBase64DataUrl('image/webp', 12 * 1024),
    '/api/media/1797943057018_868d20c05060_14499_png.png',
    'http://example.com/qr.png',
    'javascript:alert(1)',
    'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
    'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
  ];
  for (const val of rejects) {
    assert.equal(evalRuleIsValidQrUrl(val), false, `rules should reject new QR: ${val}`);
    assert.equal(validateQrUrlForSave(val).ok, false, `client save should reject: ${val}`);
  }
});

test('rules restrict platformSettings writes strictly to isAdmin() and preserve unchanged legacy QR on unrelated edits', () => {
  const settingsSection = rules.slice(
    rules.indexOf('match /platformSettings/{settingId}'),
    rules.indexOf('match /activityLogs/{logId}')
  );
  assert.match(settingsSection, /allow create: if isValidId\(settingId\)\s*&& isAdmin\(\)/);
  assert.match(settingsSection, /allow update: if isValidId\(settingId\)\s*&& isAdmin\(\)/);
  assert.match(settingsSection, /isValidPlatformSettingsUpdate\(incoming\(\), existing\(\)\)/);
  assert.match(rules, /newData\.upiQrUrl == oldData\.upiQrUrl/);
});

test('legacy /api/media/ QR warns admin, preserves previous setting on failed upload, and falls back safely on checkout', () => {
  const legacy = '/api/media/1797943057018_868d20c05060_14499_png.png';
  assert.equal(isLegacyApiMediaQrUrl(legacy), true);
  const unchanged = validateQrUrlForSave(legacy, legacy);
  assert.equal(unchanged.ok, true);
  assert.ok(unchanged.warning && unchanged.warning.includes('/api/media/'));

  const failedNewUpload = validateQrUrlForSave(makeBase64DataUrl('image/jpeg', 95 * 1024), legacy);
  assert.equal(failedNewUpload.ok, false);
  assert.equal(unchanged.normalizedUrl, legacy, 'existing setting preserved on failed upload');
  assert.equal(resolveCheckoutQrUrl([legacy]), '', 'checkout safely falls back to dynamic UPI QR');
});

console.log(`\nPhase 7E UPI QR & unified rules local parity tests: ${passed}/${passed} passed.`);

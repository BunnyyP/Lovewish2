import {
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  collection,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  query,
  where,
  limit,
  orderBy,
  startAfter,
  documentId,
  serverTimestamp,
  Timestamp,
  runTransaction,
  writeBatch,
  Unsubscribe,
  DocumentReference,
  DocumentSnapshot,
  Query,
  QuerySnapshot,
} from 'firebase/firestore';
import {
  getFirebaseClient,
  handleFirestoreError,
  isBrowserOffline,
  isTransientFirestoreError,
  OperationType,
} from './firebaseClient';
import {
  ActivityLog,
  BirthdayConfig,
  CategoryItem,
  OrderRecord,
  PackagePlan,
  PaymentRecord,
  PlatformSettings,
  SurpriseConfig,
  SurpriseProject,
  UserProfile,
} from '../types';
import {
  isPaidPaymentStatus,
  isPendingPaymentStatus,
  isSafeQrImageUrl,
  isValidQrDataUrl,
  LEGACY_FIRESTORE_QR_URL_MAX_LENGTH,
  toFirestoreCompatPaymentStatus,
} from '../utils/paymentStatus';
import { compressBase64Image } from '../utils/imageCompressor';
import {
  buildMinimalLockedTeaserConfig,
  encryptSurpriseConfig,
  EncryptedSurprisePayload,
  isEncryptedSurprisePayload,
} from '../utils/surpriseCrypto';
import { uploadMediaToCloudStorage } from './mediaCloudService';
import {
  detectLegacyServerMediaRefs,
  estimateDataUrlBinaryBytes,
  MAX_FIRESTORE_DOC_SAFETY_BYTES,
  MAX_INLINE_AUDIO_DATA_URL_CHARS,
  MAX_INLINE_IMAGE_DATA_URL_CHARS,
  MAX_PROOF_DATA_URL_CHARS,
  MAX_PROOF_IMAGE_BYTES,
  validateProjectMediaBudget,
} from '../utils/sparkMediaBudget';
import {
  MigrationAdapter,
  MigrationDocRecord,
  MigrationWriteOp,
  runUidMigrationWithAdapter,
  UidMigrationEngineResult,
} from '../utils/uidMigrationEngine';
import {
  evaluateLegacyShareAudit,
  LegacyAuditFinding,
  LegacyShareAuditReport,
  RawAuditDoc,
} from '../utils/legacyShareAudit';

export { detectLegacyServerMediaRefs, validateProjectMediaBudget };

export type { LegacyAuditFinding, LegacyShareAuditReport };

export const ADMIN_OWNER_EMAIL = 'cboydehradun@gmail.com';
export const ADMIN_OWNER_EMAILS = ['cboydehradun@gmail.com', 'technochilde@gmail.com'];

export interface CloudSyncResult {
  success: boolean;
  message: string;
}

export interface FirestorePublicShareDoc {
  id: string;
  shareId: string;
  projectId: string;
  categoryId?: string;
  categorySlug: string;
  title?: string;
  isPublic: boolean;
  isActive: boolean;
  siteLockEnabled?: boolean;
  lockedPayload?: EncryptedSurprisePayload;
  config: SurpriseConfig;
  viewCount?: number;
  updatedAt?: unknown;
}

// Connection check is initiated once from PlatformProvider on app boot.

export function isFirebaseVerifiedAdmin(): boolean {
  const { auth } = getFirebaseClient();
  const user = auth?.currentUser;
  return Boolean(
    user &&
      user.emailVerified &&
      ADMIN_OWNER_EMAILS.includes(user.email?.toLowerCase() || '')
  );
}

export async function sha256HexClient(value: string): Promise<string> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    return '';
  }
  const bytes = new TextEncoder().encode(value);
  const digest = await window.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function stripBlobUrlsDeep(value: unknown): unknown {
  if (typeof value === 'string') {
    return value.startsWith('blob:') ? '' : value;
  }
  if (Array.isArray(value)) {
    return value.map(stripBlobUrlsDeep);
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
      if (v !== undefined) {
        out[k] = stripBlobUrlsDeep(v);
      }
    });
    return out;
  }
  return value;
}

export function estimateConfigPayloadBytes(config: unknown): number {
  try {
    return new Blob([JSON.stringify(config || {})]).size;
  } catch {
    return JSON.stringify(config || {}).length;
  }
}

export function getMediaDurabilityWarnings(config?: SurpriseConfig | null): string[] {
  if (!config) return [];
  const report = validateProjectMediaBudget(config as unknown as Record<string, any>);
  return [...report.errors, ...report.warnings];
}

function fitConfigUnderFirestoreLimit(config: SurpriseConfig): SurpriseConfig {
  const cloned = stripBlobUrlsDeep(JSON.parse(JSON.stringify(config || {}))) as Record<string, any>;
  if (estimateConfigPayloadBytes(cloned) <= MAX_FIRESTORE_DOC_SAFETY_BYTES - 40_000) {
    return cloned as unknown as SurpriseConfig;
  }
  // Drop redundant/heavy history or oversized inline non-image media strings so Firestore 1 MiB write never fails silently.
  // Never rewrite or remove existing legacy /api/media/ or external https:// URLs.
  delete cloned.mediaLibrary;
  if (Array.isArray(cloned.savedWishesHistory) && cloned.savedWishesHistory.length > 5) {
    cloned.savedWishesHistory = cloned.savedWishesHistory.slice(0, 5);
  }
  for (const key of ['introMusicAudioUrl', 'musicAudioUrl', 'celebrationVideoUrl', 'surpriseBoxMediaUrl']) {
    if (
      typeof cloned[key] === 'string' &&
      cloned[key].startsWith('data:') &&
      !cloned[key].startsWith('data:image/') &&
      (cloned[key].startsWith('data:video/') || cloned[key].length > MAX_INLINE_AUDIO_DATA_URL_CHARS)
    ) {
      cloned[key] = '';
    }
  }
  if (
    cloned.experience &&
    typeof cloned.experience.voiceNoteUrl === 'string' &&
    cloned.experience.voiceNoteUrl.startsWith('data:') &&
    cloned.experience.voiceNoteUrl.length > MAX_INLINE_AUDIO_DATA_URL_CHARS
  ) {
    cloned.experience.voiceNoteUrl = '';
  }
  return cloned as unknown as SurpriseConfig;
}

const SENSITIVE_PUBLIC_CONFIG_KEYS = [
  'siteLockPassword',
  'siteLockPasswordHash',
  'customizationPassword',
  'customizationPasswordHash',
  'mediaLibrary',
  'ownerUid',
  'customerEmail',
  'customerMobile',
  'orderId',
  'paymentId',
  'paymentStatus',
  'utrNumber',
  'screenshotUrl',
  'password',
  'passwordHash',
  'setupToken',
  'setupTokenHash',
  'orderAccessToken',
  'orderAccessTokenHash',
];

export function sanitizeConfigForPublicShare(config: SurpriseConfig): SurpriseConfig {
  const cloned = JSON.parse(JSON.stringify(config || {})) as Record<string, unknown>;
  for (const key of SENSITIVE_PUBLIC_CONFIG_KEYS) {
    delete cloned[key];
  }
  return fitConfigUnderFirestoreLimit(cloned as unknown as SurpriseConfig);
}

export const SEED_BASELINE_ISO = '2025-01-01T00:00:00.000Z';

export function toEpochMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.getTime() : 0;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (typeof value === 'object') {
    const obj = value as {
      toMillis?: () => number;
      seconds?: number;
      _seconds?: number;
      nanoseconds?: number;
      _nanoseconds?: number;
    };
    if (typeof obj.toMillis === 'function') {
      try {
        return obj.toMillis();
      } catch {
        return 0;
      }
    }
    const sec =
      typeof obj.seconds === 'number'
        ? obj.seconds
        : typeof obj._seconds === 'number'
        ? obj._seconds
        : null;
    if (sec !== null) {
      const nano =
        typeof obj.nanoseconds === 'number'
          ? obj.nanoseconds
          : typeof obj._nanoseconds === 'number'
          ? obj._nanoseconds
          : 0;
      return sec * 1000 + Math.floor(nano / 1e6);
    }
  }
  return 0;
}

export function normalizeTimestampValue(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  const ms = toEpochMs(value);
  return ms > 0 ? new Date(ms).toISOString() : '';
}

export function normalizeFirestoreRecord<T extends Record<string, any>>(raw: T): T {
  if (!raw || typeof raw !== 'object') return raw;
  const out: Record<string, any> = { ...raw };
  if ('createdAt' in out && out.createdAt !== undefined) {
    out.createdAt = normalizeTimestampValue(out.createdAt);
  }
  if ('updatedAt' in out && out.updatedAt !== undefined) {
    out.updatedAt = normalizeTimestampValue(out.updatedAt);
  }
  if ('verifiedAt' in out && out.verifiedAt !== undefined) {
    out.verifiedAt = normalizeTimestampValue(out.verifiedAt);
  }
  return out as T;
}

export function pickFresherTimestamped<T extends { updatedAt?: string }>(
  primary?: T | null,
  secondary?: T | null
): T | null {
  if (!primary && !secondary) return null;
  if (!primary) return secondary || null;
  if (!secondary) return primary;
  const primaryMs = toEpochMs(primary.updatedAt);
  const secondaryMs = toEpochMs(secondary.updatedAt);
  return secondaryMs > primaryMs ? secondary : primary;
}

export function getProjectCustomizationVersion(project?: Pick<SurpriseProject, 'config'> | null): number {
  const v = Number(project?.config?.customizationVersion);
  return Number.isFinite(v) && v >= 1 ? Math.floor(v) : 1;
}

export function pickFresherProject(
  primary?: SurpriseProject | null,
  secondary?: SurpriseProject | null
): SurpriseProject | null {
  if (!primary && !secondary) return null;
  if (!primary) return secondary || null;
  if (!secondary) return primary;
  const primaryVer = getProjectCustomizationVersion(primary);
  const secondaryVer = getProjectCustomizationVersion(secondary);
  if (secondaryVer !== primaryVer) {
    return secondaryVer > primaryVer ? secondary : primary;
  }
  return toEpochMs(secondary.updatedAt) > toEpochMs(primary.updatedAt) ? secondary : primary;
}

async function getDocFresh(ref: DocumentReference): Promise<DocumentSnapshot> {
  try {
    return await getDocFromServer(ref);
  } catch (err: unknown) {
    if (isTransientFirestoreError(err)) {
      return await getDoc(ref);
    }
    throw err;
  }
}

async function getDocsFresh(q: Query): Promise<QuerySnapshot> {
  try {
    return await getDocsFromServer(q);
  } catch (err: unknown) {
    if (isTransientFirestoreError(err)) {
      return await getDocs(q);
    }
    throw err;
  }
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (v !== undefined) {
      out[k] = v;
    }
  });
  return out;
}

async function uploadBase64MediaIfNeeded(
  dataUrl: string | undefined,
  defaultName: string,
  type: string
): Promise<string | undefined> {
  if (!dataUrl || typeof dataUrl !== 'string') return dataUrl;
  if (!dataUrl.startsWith('data:')) return dataUrl;

  try {
    const result = await uploadMediaToCloudStorage(dataUrl, defaultName, type);
    if (result && result.url) {
      return result.url;
    }
  } catch {
    // Ignore upload notice
  }
  return dataUrl;
}

async function compressCompactImageForFirestore(
  dataUrl: string,
  maxDim = 600,
  quality = 0.66,
  maxChars = MAX_INLINE_IMAGE_DATA_URL_CHARS
): Promise<string> {
  let result = await compressBase64Image(dataUrl, maxDim, quality);
  if (result.length > maxChars) {
    result = await compressBase64Image(result, Math.max(360, Math.round(maxDim * 0.72)), 0.56);
  }
  if (result.length > maxChars) {
    result = await compressBase64Image(result, 320, 0.46);
  }
  return result;
}

export async function sanitizeConfigMediaForCloud(config: BirthdayConfig): Promise<BirthdayConfig> {
  const sanitized = stripBlobUrlsDeep(JSON.parse(JSON.stringify(config))) as BirthdayConfig;
  const storageEnabled = import.meta.env.VITE_ENABLE_FIREBASE_STORAGE === 'true';
  const tasks: Promise<void>[] = [];

  if (sanitized.introMusicAudioUrl?.startsWith('data:')) {
    if (!storageEnabled && sanitized.introMusicAudioUrl.length <= MAX_INLINE_AUDIO_DATA_URL_CHARS) {
      // Keep small intro audio clips inline inside Firestore so they survive Render restarts.
    } else {
      tasks.push(
        uploadBase64MediaIfNeeded(
          sanitized.introMusicAudioUrl,
          sanitized.introMusicAudioName || 'intro_music.mp3',
          'audio/mpeg'
        ).then((res) => {
          if (res) sanitized.introMusicAudioUrl = res;
        })
      );
    }
  }

  if (sanitized.musicAudioUrl?.startsWith('data:')) {
    if (!storageEnabled && sanitized.musicAudioUrl.length <= MAX_INLINE_AUDIO_DATA_URL_CHARS) {
      // Keep small background audio clips inline inside Firestore so they survive Render restarts.
    } else {
      tasks.push(
        uploadBase64MediaIfNeeded(
          sanitized.musicAudioUrl,
          sanitized.musicAudioName || 'background_music.mp3',
          'audio/mpeg'
        ).then((res) => {
          if (res) sanitized.musicAudioUrl = res;
        })
      );
    }
  }

  if (sanitized.celebrationVideoUrl?.startsWith('data:')) {
    tasks.push(
      uploadBase64MediaIfNeeded(
        sanitized.celebrationVideoUrl,
        sanitized.celebrationVideoName || 'celebration_video.mp4',
        'video/mp4'
      ).then((res) => {
        if (res) sanitized.celebrationVideoUrl = res;
      })
    );
  }

  if (sanitized.surpriseBoxMediaUrl?.startsWith('data:')) {
    if (sanitized.surpriseBoxMediaUrl.startsWith('data:image')) {
      tasks.push(
        compressCompactImageForFirestore(sanitized.surpriseBoxMediaUrl, 640, 0.7, 90_000).then(async (compressed) => {
          if (storageEnabled) {
            const uploaded = await uploadBase64MediaIfNeeded(
              compressed,
              sanitized.surpriseBoxMediaName || 'surprise_media.jpg',
              'image/jpeg'
            );
            sanitized.surpriseBoxMediaUrl = uploaded || compressed;
          } else {
            sanitized.surpriseBoxMediaUrl = compressed;
          }
        })
      );
    } else {
      tasks.push(
        uploadBase64MediaIfNeeded(
          sanitized.surpriseBoxMediaUrl,
          sanitized.surpriseBoxMediaName || 'surprise_media',
          sanitized.surpriseBoxMediaType === 'video' ? 'video/mp4' : 'image/jpeg'
        ).then((res) => {
          if (res) sanitized.surpriseBoxMediaUrl = res;
        })
      );
    }
  }

  if (sanitized.experience?.voiceNoteUrl?.startsWith('data:')) {
    if (!storageEnabled && sanitized.experience.voiceNoteUrl.length <= MAX_INLINE_AUDIO_DATA_URL_CHARS) {
      // Keep short voice notes inline in Firestore so they survive Render restarts.
    } else {
      tasks.push(
        uploadBase64MediaIfNeeded(
          sanitized.experience.voiceNoteUrl,
          sanitized.experience.voiceNoteName || 'voice_note.webm',
          'audio/webm'
        ).then((res) => {
          if (res && sanitized.experience) sanitized.experience.voiceNoteUrl = res;
        })
      );
    }
  }

  const processImageForCloud = async (dataUrl: string, fileName: string, maxDim = 600, maxChars = 85_000) => {
    const compressed = await compressCompactImageForFirestore(dataUrl, maxDim, 0.68, maxChars);
    if (!storageEnabled) {
      // On Spark free tier, keep compact compressed raster images inside Firestore docs
      // instead of converting them into ephemeral Render /api/media/ disk URLs.
      return compressed;
    }
    const uploaded = await uploadBase64MediaIfNeeded(compressed, fileName, 'image/jpeg');
    return uploaded || compressed;
  };

  if (Array.isArray(sanitized.polaroids)) {
    tasks.push(
      Promise.all(
        sanitized.polaroids.map(async (polaroid) => {
          if (polaroid.url && polaroid.url.startsWith('data:image')) {
            const url = await processImageForCloud(polaroid.url, `polaroid_${polaroid.id}.jpg`, 600, 85_000);
            return { ...polaroid, url };
          }
          return polaroid;
        })
      ).then((list) => {
        sanitized.polaroids = list;
      })
    );
  }

  if (sanitized.experience?.songArtworkUrl?.startsWith('data:image')) {
    tasks.push(
      processImageForCloud(sanitized.experience.songArtworkUrl, 'song_artwork.jpg', 420, 55_000).then((url) => {
        if (sanitized.experience) {
          sanitized.experience.songArtworkUrl = url;
        }
      })
    );
  }

  if (Array.isArray(sanitized.experience?.storyPages)) {
    tasks.push(
      Promise.all(
        sanitized.experience.storyPages.map(async (page) => {
          if (page.imageUrl && page.imageUrl.startsWith('data:image')) {
            const imageUrl = await processImageForCloud(page.imageUrl, `story_${page.id}.jpg`, 560, 75_000);
            return { ...page, imageUrl };
          }
          return page;
        })
      ).then((list) => {
        if (sanitized.experience) sanitized.experience.storyPages = list;
      })
    );
  }

  if (Array.isArray(sanitized.experience?.places)) {
    tasks.push(
      Promise.all(
        sanitized.experience.places.map(async (place) => {
          if (place.imageUrl && place.imageUrl.startsWith('data:image')) {
            const imageUrl = await processImageForCloud(place.imageUrl, `place_${place.id}.jpg`, 560, 75_000);
            return { ...place, imageUrl };
          }
          return place;
        })
      ).then((list) => {
        if (sanitized.experience) sanitized.experience.places = list;
      })
    );
  }

  if (Array.isArray(sanitized.experience?.dreams)) {
    tasks.push(
      Promise.all(
        sanitized.experience.dreams.map(async (dream) => {
          if (dream.imageUrl && dream.imageUrl.startsWith('data:image')) {
            const imageUrl = await processImageForCloud(dream.imageUrl, `dream_${dream.id}.jpg`, 560, 75_000);
            return { ...dream, imageUrl };
          }
          return dream;
        })
      ).then((list) => {
        if (sanitized.experience) sanitized.experience.dreams = list;
      })
    );
  }

  if (Array.isArray(sanitized.experience?.photoBoothStrips)) {
    tasks.push(
      Promise.all(
        sanitized.experience.photoBoothStrips.map(async (strip) => {
          if (strip.url && strip.url.startsWith('data:image')) {
            const url = await processImageForCloud(strip.url, `photobooth_${strip.id}.jpg`, 640, 85_000);
            return { ...strip, url };
          }
          return strip;
        })
      ).then((list) => {
        if (sanitized.experience) sanitized.experience.photoBoothStrips = list;
      })
    );
  }

  if (Array.isArray(sanitized.experience?.journeyTimeline)) {
    tasks.push(
      Promise.all(
        sanitized.experience.journeyTimeline.map(async (item) => {
          if (item.imageUrl && item.imageUrl.startsWith('data:image')) {
            const imageUrl = await processImageForCloud(item.imageUrl, `timeline_${item.id}.jpg`, 560, 75_000);
            return { ...item, imageUrl };
          }
          return item;
        })
      ).then((list) => {
        if (sanitized.experience) sanitized.experience.journeyTimeline = list;
      })
    );
  }

  await Promise.race([Promise.all(tasks), new Promise((resolve) => setTimeout(resolve, 35000))]);
  return sanitized;
}

// ============================================================================
// PUBLIC CATALOG & PLATFORM SETTINGS
// ============================================================================

export async function fetchCategoriesFromFirestore(): Promise<CategoryItem[]> {
  if (isBrowserOffline()) return [];
  const { db } = getFirebaseClient();
  if (!db) return [];
  const colPath = 'categories';
  try {
    const q = query(collection(db, colPath), limit(50));
    const snaps = await getDocs(q);
    return snaps.docs.map((d) => normalizeFirestoreRecord(d.data() as CategoryItem));
  } catch (error) {
    if (isTransientFirestoreError(error)) {
      return [];
    }
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function fetchPackagesFromFirestore(): Promise<PackagePlan[]> {
  if (isBrowserOffline()) return [];
  const { db } = getFirebaseClient();
  if (!db) return [];
  const colPath = 'packages';
  try {
    const q = query(collection(db, colPath), limit(50));
    const snaps = await getDocs(q);
    return snaps.docs.map((d) => normalizeFirestoreRecord(d.data() as PackagePlan));
  } catch (error) {
    if (isTransientFirestoreError(error)) {
      return [];
    }
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function fetchPlatformSettingsFromFirestore(): Promise<PlatformSettings | null> {
  if (isBrowserOffline()) return null;
  const { db } = getFirebaseClient();
  if (!db) return null;
  const docPath = 'platformSettings/public';
  try {
    const snap = await getDoc(doc(db, 'platformSettings', 'public'));
    if (!snap.exists()) return null;
    return normalizeFirestoreRecord(snap.data() as PlatformSettings);
  } catch (error) {
    if (isTransientFirestoreError(error)) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export function subscribePlatformSettingsFromFirestore(
  onData: (settings: PlatformSettings) => void
): Unsubscribe {
  if (isBrowserOffline()) return () => {};
  const { db } = getFirebaseClient();
  if (!db) return () => {};
  const docPath = 'platformSettings/public';
  return onSnapshot(
    doc(db, 'platformSettings', 'public'),
    (snap) => {
      if (snap.exists()) {
        onData(normalizeFirestoreRecord(snap.data() as PlatformSettings));
      }
    },
    (error) => {
      if (isTransientFirestoreError(error)) {
        return;
      }
      console.error('Firestore Error: ', JSON.stringify({
        error: error instanceof Error ? error.message : String(error),
        operationType: OperationType.GET,
        path: docPath,
      }));
    }
  );
}

export async function upsertCategoryToFirestore(category: CategoryItem): Promise<void> {
  const { db, auth } = getFirebaseClient();
  if (!db || !auth?.currentUser?.emailVerified) return;
  const docPath = `categories/${category.id}`;
  const payload = stripUndefined({
    id: category.id,
    slug: category.slug,
    name: String(category.name || '').slice(0, 120),
    tagline: String(category.tagline || '').slice(0, 200),
    description: String(category.description || '').slice(0, 1000),
    icon: String(category.icon || 'Sparkles').slice(0, 40),
    basePrice: Number(category.basePrice || 0),
    defaultTheme: String(category.defaultTheme || 'rose').slice(0, 60),
    isActive: Boolean(category.isActive),
    sortOrder: Number(category.sortOrder || 1),
    features: Array.isArray(category.features)
      ? category.features.slice(0, 20).map((f) => String(f).slice(0, 200))
      : [],
    updatedAt: serverTimestamp(),
  });
  try {
    await setDoc(doc(db, 'categories', category.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteCategoryFromFirestore(categoryId: string): Promise<void> {
  const { db, auth } = getFirebaseClient();
  if (!db || !auth?.currentUser?.emailVerified) return;
  const docPath = `categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function upsertPackageToFirestore(pkg: PackagePlan): Promise<void> {
  const { db, auth } = getFirebaseClient();
  if (!db || !auth?.currentUser?.emailVerified) return;
  const docPath = `packages/${pkg.id}`;
  const payload = stripUndefined({
    id: pkg.id,
    categoryId: pkg.categoryId ? String(pkg.categoryId).slice(0, 128) : undefined,
    name: String(pkg.name || '').slice(0, 120),
    description: String(pkg.description || '').slice(0, 500),
    price: Number(pkg.price || 0),
    maxPhotos: Number(pkg.maxPhotos || 10),
    maxVideos: Number(pkg.maxVideos || 1),
    customAudio: Boolean(pkg.customAudio),
    validityDays: Number(pkg.validityDays || 365),
    isActive: Boolean(pkg.isActive),
    isPopular: Boolean(pkg.isPopular),
    features: Array.isArray(pkg.features)
      ? pkg.features.slice(0, 20).map((f) => String(f).slice(0, 200))
      : [],
    allowedThemes: Array.isArray(pkg.allowedThemes)
      ? pkg.allowedThemes.slice(0, 35).map((t) => String(t).slice(0, 60)).filter(Boolean)
      : undefined,
    maxOverlays:
      typeof pkg.maxOverlays === 'number'
        ? Math.max(0, Math.min(20, pkg.maxOverlays))
        : undefined,
    enable3DScenes: typeof pkg.enable3DScenes === 'boolean' ? pkg.enable3DScenes : undefined,
    enableVoiceNotes:
      typeof pkg.enableVoiceNotes === 'boolean' ? pkg.enableVoiceNotes : undefined,
    enablePhotoBooth:
      typeof pkg.enablePhotoBooth === 'boolean' ? pkg.enablePhotoBooth : undefined,
    enableAllInteractiveModules:
      typeof pkg.enableAllInteractiveModules === 'boolean'
        ? pkg.enableAllInteractiveModules
        : undefined,
    updatedAt: serverTimestamp(),
  });
  try {
    await setDoc(doc(db, 'packages', pkg.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deletePackageFromFirestore(packageId: string): Promise<void> {
  const { db, auth } = getFirebaseClient();
  if (!db || !auth?.currentUser?.emailVerified) return;
  const docPath = `packages/${packageId}`;
  try {
    await deleteDoc(doc(db, 'packages', packageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export interface PlatformSettingsCloudSyncResult {
  synced: boolean;
  qrCloudPersisted: boolean;
  qrReason?: 'invalid' | 'rules_limit' | 'unauthenticated';
}

export async function savePlatformSettingsToFirestore(
  settings: PlatformSettings
): Promise<PlatformSettingsCloudSyncResult> {
  const { db, auth } = getFirebaseClient();
  if (!db || !auth?.currentUser?.emailVerified) {
    return { synced: false, qrCloudPersisted: false, qrReason: 'unauthenticated' };
  }
  const path = 'platformSettings/public';
  const rawQr = String(settings.upiQrUrl || '').trim();
  const hasQr = Boolean(rawQr);
  const qrValid = !hasQr || isSafeQrImageUrl(rawQr);
  const safeQrUrl = qrValid ? rawQr : '';
  const isInlineDurableQr = hasQr && qrValid && isValidQrDataUrl(rawQr) && rawQr.length > LEGACY_FIRESTORE_QR_URL_MAX_LENGTH;

  const basePayload: Record<string, unknown> = {
    brandName: String(settings.brandName || 'LoveWish').slice(0, 100),
    tagline: String(settings.tagline || '').slice(0, 200),
    upiId: String(settings.upiId || 'lovewish.pay@upi').slice(0, 120),
    upiMerchantName: String(settings.upiMerchantName || '').slice(0, 120),
    paymentInstructions: String(settings.paymentInstructions || '').slice(0, 2000),
    supportEmail: String(settings.supportEmail || '').slice(0, 150),
    supportPhone: String(settings.supportPhone || '').slice(0, 40),
    whatsappNumber: String(settings.whatsappNumber || '').slice(0, 40),
    heroBannerTitle: String(settings.heroBannerTitle || '').slice(0, 200),
    heroBannerSubtitle: String(settings.heroBannerSubtitle || '').slice(0, 400),
    disabledThemes: Array.isArray(settings.disabledThemes)
      ? settings.disabledThemes.slice(0, 35).map((t) => String(t).slice(0, 60)).filter(Boolean)
      : [],
    enableNewExperienceEngine: settings.enableNewExperienceEngine !== false,
    updatedAt: serverTimestamp(),
  };

  try {
    // Only include upiQrUrl when it is empty (explicit clear) or passed strict validation
    const fullPayload: Record<string, unknown> = qrValid
      ? { ...basePayload, upiQrUrl: safeQrUrl }
      : { ...basePayload };
    await setDoc(doc(db, 'platformSettings', 'public'), fullPayload, { merge: true });
    return {
      synced: true,
      qrCloudPersisted: qrValid,
      ...(qrValid ? {} : { qrReason: 'invalid' }),
    };
  } catch (error: any) {
    const code = String(error?.code || '').toLowerCase();
    // If live deployed Firestore rules still cap upiQrUrl at 2000 chars, keep non-QR settings
    // synced WITHOUT blanking any previously valid QR stored in Firestore.
    if (isInlineDurableQr && (code.includes('permission-denied') || String(error?.message || '').toLowerCase().includes('permission'))) {
      try {
        await setDoc(doc(db, 'platformSettings', 'public'), basePayload, { merge: true });
        return { synced: true, qrCloudPersisted: false, qrReason: 'rules_limit' };
      } catch (retryError) {
        handleFirestoreError(retryError, OperationType.WRITE, path);
      }
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ============================================================================
// USERS, ORDERS, PAYMENTS & REALTIME SUBSCRIPTIONS
// ============================================================================

const ALLOWED_ORDER_FIELDS = new Set([
  'id',
  'orderCode',
  'customerUid',
  'customerName',
  'customerMobile',
  'customerEmail',
  'partnerName',
  'categoryId',
  'categorySlug',
  'categoryName',
  'packageId',
  'packageName',
  'occasionDate',
  'relationshipNote',
  'amount',
  'currency',
  'status',
  'paymentStatus',
  'projectId',
  'isGuestOrder',
  'orderAccessTokenHash',
  'orderAccessTokenExpiresAt',
  'linkedFromUid',
  'createdAt',
  'updatedAt',
]);

const ALLOWED_USER_FIELDS = new Set([
  'uid',
  'email',
  'fullName',
  'mobile',
  'role',
  'status',
  'createdAt',
  'updatedAt',
]);

const ALLOWED_PROJECT_FIELDS = new Set([
  'id',
  'shareId',
  'ownerUid',
  'orderId',
  'categoryId',
  'categorySlug',
  'title',
  'isPublic',
  'isActive',
  'config',
  'viewCount',
  'createdAt',
  'updatedAt',
]);

const ALLOWED_PAYMENT_FIELDS = new Set([
  'id',
  'orderId',
  'orderCode',
  'customerUid',
  'customerName',
  'customerMobile',
  'amount',
  'method',
  'upiId',
  'utrNumber',
  'screenshotUrl',
  'status',
  'adminNote',
  'verifiedBy',
  'verifiedAt',
  'createdAt',
  'updatedAt',
]);

function isFirestorePermissionDenied(error: unknown): boolean {
  const errObj = error as { code?: unknown; message?: unknown } | null;
  const code = String(errObj?.code || '').toLowerCase();
  const msg = (error instanceof Error ? error.message : String(error || '')).toLowerCase();
  return code === 'permission-denied' || msg.includes('missing or insufficient permissions');
}

function hasUnexpectedFields(
  data: Record<string, unknown>,
  allowed: ReadonlySet<string>
): boolean {
  return Object.keys(data).some((key) => !allowed.has(key));
}

function clampFirestoreAmount(value: unknown): number {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(num, 1_000_000);
}

function toValidFirestoreTimestamp(value: unknown): Timestamp | undefined {
  if (!value) return undefined;
  if (value instanceof Timestamp) return value;
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return undefined;
  return Timestamp.fromDate(date);
}

async function getDocForWriteDecision(
  docRef: DocumentReference,
  adminMode: boolean
): Promise<DocumentSnapshot | null> {
  if (adminMode) {
    // Admin rules allow `get` on non-existent docs; never swallow read errors into a false `setDoc`.
    return await getDocFresh(docRef);
  }
  try {
    return await getDocFresh(docRef);
  } catch (err) {
    // Non-admin `allow get` checks `existing().customerUid == auth.uid`, which raises permission-denied when the doc does not exist yet.
    if (isFirestorePermissionDenied(err)) {
      return null;
    }
    throw err;
  }
}

export async function saveUserProfileToFirestore(
  profile: UserProfile,
  options?: { allowAnonymousCreate?: boolean }
): Promise<void> {
  const { db, auth } = getFirebaseClient();
  const currentUser = auth?.currentUser;
  if (!db || !currentUser) return;
  const canWrite = Boolean(
    currentUser.emailVerified || (options?.allowAnonymousCreate && currentUser.isAnonymous && currentUser.uid === profile.uid)
  );
  if (!canWrite) return;
  const path = `users/${profile.uid}`;
  const docRef = doc(db, 'users', profile.uid);
  const adminMode = isFirebaseVerifiedAdmin();

  try {
    const existing = currentUser.isAnonymous ? null : await getDocForWriteDecision(docRef, adminMode);
    if (existing?.exists()) {
      const existingData = existing.data() as Record<string, unknown>;
      if (adminMode) {
        if (!(existingData.createdAt instanceof Timestamp)) {
          throw new Error(
            `Existing user document ${path} has a missing or non-timestamp createdAt field and cannot be updated under Firestore rules.`
          );
        }
        if (hasUnexpectedFields(existingData, ALLOWED_USER_FIELDS)) {
          await setDoc(docRef, {
            uid: String(existingData.uid || profile.uid),
            email: String(profile.email || existingData.email || '').slice(0, 200),
            fullName: String(profile.fullName || existingData.fullName || 'Customer').slice(0, 120),
            mobile: String(profile.mobile || existingData.mobile || '').slice(0, 30),
            role: 'customer',
            status: profile.status,
            createdAt: existingData.createdAt,
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(docRef, {
            email: String(profile.email || '').slice(0, 200),
            fullName: String(profile.fullName || 'Customer').slice(0, 120),
            mobile: String(profile.mobile || '').slice(0, 30),
            status: profile.status,
            updatedAt: serverTimestamp(),
          });
        }
      } else if (currentUser.uid === profile.uid) {
        await updateDoc(docRef, {
          fullName: String(profile.fullName || 'Customer').slice(0, 120),
          mobile: String(profile.mobile || '').slice(0, 30),
          updatedAt: serverTimestamp(),
        });
      }
    } else if (adminMode || currentUser.uid === profile.uid) {
      await setDoc(docRef, {
        uid: profile.uid,
        email: String(profile.email || '').slice(0, 200),
        fullName: String(profile.fullName || 'Customer').slice(0, 120),
        mobile: String(profile.mobile || '').slice(0, 30),
        role: 'customer',
        status: adminMode ? profile.status : 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    // Ignore already-exists errors on anonymous create retry
    if (currentUser.isAnonymous && isFirestorePermissionDenied(error)) {
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncOrderToFirestore(
  order: OrderRecord,
  options?: { allowAnonymousOwner?: boolean; orderAccessTokenHash?: string }
): Promise<void> {
  const { db, auth } = getFirebaseClient();
  const currentUser = auth?.currentUser;
  if (!db || !currentUser) return;
  const isAnonAllowed = Boolean(
    options?.allowAnonymousOwner && currentUser.isAnonymous && currentUser.uid === order.customerUid
  );
  if (!currentUser.emailVerified && !isAnonAllowed) return;
  const path = `orders/${order.id}`;
  const docRef = doc(db, 'orders', order.id);
  const adminMode = isFirebaseVerifiedAdmin();
  const safeTokenHash =
    options?.orderAccessTokenHash && /^[a-f0-9]{64}$/.test(options.orderAccessTokenHash)
      ? options.orderAccessTokenHash
      : order.orderAccessTokenHash && /^[a-f0-9]{64}$/.test(order.orderAccessTokenHash)
      ? order.orderAccessTokenHash
      : undefined;

  try {
    const existing = await getDocForWriteDecision(docRef, adminMode);
    if (existing?.exists()) {
      const existingData = existing.data() as Record<string, unknown>;
      if (adminMode) {
        if (!(existingData.createdAt instanceof Timestamp)) {
          throw new Error(
            `Existing order document ${path} has a missing or non-timestamp createdAt field and cannot be updated under Firestore rules.`
          );
        }
        if (hasUnexpectedFields(existingData, ALLOWED_ORDER_FIELDS)) {
          const safeCustomerName = String(existingData.customerName || order.customerName || 'Customer').slice(0, 120);
          const safePartnerName = String(existingData.partnerName || order.partnerName || 'Partner').slice(0, 120);
          const safeMobile = String(existingData.customerMobile || order.customerMobile || '00000').slice(0, 30);
          await setDoc(
            docRef,
            stripUndefined({
              id: String(existingData.id || order.id),
              orderCode: String(existingData.orderCode || order.orderCode).slice(0, 128),
              customerUid: String(existingData.customerUid || order.customerUid),
              customerName: safeCustomerName,
              customerMobile: safeMobile.length >= 5 ? safeMobile : String(order.customerMobile || '00000').slice(0, 30),
              customerEmail: existingData.customerEmail !== undefined
                ? String(existingData.customerEmail).slice(0, 200)
                : String(order.customerEmail || '').slice(0, 200),
              partnerName: safePartnerName,
              categoryId: String(existingData.categoryId || order.categoryId),
              categorySlug: String(existingData.categorySlug || order.categorySlug || '').slice(0, 80),
              categoryName: String(existingData.categoryName || order.categoryName || '').slice(0, 120),
              packageId: String(existingData.packageId || order.packageId),
              packageName: String(existingData.packageName || order.packageName || '').slice(0, 120),
              occasionDate: String(existingData.occasionDate || order.occasionDate || '').slice(0, 40),
              relationshipNote: String(existingData.relationshipNote || order.relationshipNote || '').slice(0, 1000),
              amount: clampFirestoreAmount(existingData.amount ?? order.amount),
              currency: String(existingData.currency || order.currency || 'INR').slice(0, 10),
              status: order.status,
              paymentStatus: toFirestoreCompatPaymentStatus(order.paymentStatus),
              projectId: order.projectId
                ? String(order.projectId).slice(0, 128)
                : typeof existingData.projectId === 'string'
                ? existingData.projectId.slice(0, 128)
                : undefined,
              isGuestOrder: typeof existingData.isGuestOrder === 'boolean' ? existingData.isGuestOrder : undefined,
              orderAccessTokenHash:
                typeof existingData.orderAccessTokenHash === 'string' &&
                /^[a-f0-9]{64}$/.test(existingData.orderAccessTokenHash)
                  ? existingData.orderAccessTokenHash
                  : safeTokenHash,
              orderAccessTokenExpiresAt:
                existingData.orderAccessTokenExpiresAt instanceof Timestamp ||
                (typeof existingData.orderAccessTokenExpiresAt === 'string' &&
                  existingData.orderAccessTokenExpiresAt.length >= 10)
                  ? existingData.orderAccessTokenExpiresAt
                  : order.orderAccessTokenExpiresAt
                  ? String(order.orderAccessTokenExpiresAt).slice(0, 60)
                  : undefined,
              linkedFromUid: order.linkedFromUid
                ? String(order.linkedFromUid).slice(0, 128)
                : typeof existingData.linkedFromUid === 'string'
                ? existingData.linkedFromUid.slice(0, 128)
                : undefined,
              createdAt: existingData.createdAt,
              updatedAt: serverTimestamp(),
            })
          );
        } else {
          await updateDoc(
            docRef,
            stripUndefined({
              status: order.status,
              paymentStatus: toFirestoreCompatPaymentStatus(order.paymentStatus),
              projectId: order.projectId ? String(order.projectId).slice(0, 128) : undefined,
              linkedFromUid: order.linkedFromUid ? String(order.linkedFromUid).slice(0, 128) : undefined,
              updatedAt: serverTimestamp(),
            })
          );
        }
      } else if (
        currentUser.uid === order.customerUid &&
        existingData.status === 'pending_payment' &&
        order.status === 'payment_submitted'
      ) {
        await updateDoc(docRef, {
          status: 'payment_submitted',
          paymentStatus: 'submitted',
          updatedAt: serverTimestamp(),
        });
      }
    } else if (adminMode || currentUser.uid === order.customerUid) {
      await setDoc(
        docRef,
        stripUndefined({
          id: order.id,
          orderCode: String(order.orderCode).slice(0, 128),
          customerUid: order.customerUid,
          customerName: String(order.customerName || '').slice(0, 120),
          customerMobile: String(order.customerMobile || '').slice(0, 30),
          customerEmail: String(order.customerEmail || '').slice(0, 200),
          partnerName: String(order.partnerName || '').slice(0, 120),
          categoryId: order.categoryId,
          categorySlug: String(order.categorySlug || '').slice(0, 80),
          categoryName: String(order.categoryName || '').slice(0, 120),
          packageId: order.packageId,
          packageName: String(order.packageName || '').slice(0, 120),
          occasionDate: String(order.occasionDate || '').slice(0, 40),
          relationshipNote: String(order.relationshipNote || '').slice(0, 1000),
          amount: clampFirestoreAmount(order.amount),
          currency: String(order.currency || 'INR').slice(0, 10),
          status: adminMode ? order.status : 'pending_payment',
          paymentStatus: adminMode ? toFirestoreCompatPaymentStatus(order.paymentStatus) : 'pending',
          projectId: order.projectId ? String(order.projectId).slice(0, 128) : undefined,
          isGuestOrder: order.isGuestOrder || currentUser.isAnonymous ? true : undefined,
          orderAccessTokenHash: safeTokenHash,
          orderAccessTokenExpiresAt: order.orderAccessTokenExpiresAt
            ? String(order.orderAccessTokenExpiresAt).slice(0, 60)
            : undefined,
          linkedFromUid: order.linkedFromUid ? String(order.linkedFromUid).slice(0, 128) : undefined,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function savePaymentToFirestore(
  payment: PaymentRecord,
  options?: { allowAnonymousOwner?: boolean }
): Promise<void> {
  const { db, auth } = getFirebaseClient();
  const currentUser = auth?.currentUser;
  if (!db || !currentUser) return;
  const isAnonAllowed = Boolean(
    options?.allowAnonymousOwner && currentUser.isAnonymous && currentUser.uid === payment.customerUid
  );
  if (!currentUser.emailVerified && !isAnonAllowed) return;
  const path = `payments/${payment.id}`;
  const docRef = doc(db, 'payments', payment.id);
  const adminMode = isFirebaseVerifiedAdmin();
  const safeVerifiedAt = toValidFirestoreTimestamp(payment.verifiedAt);
  const safeAmount = clampFirestoreAmount(payment.amount);

  try {
    const existing = await getDocForWriteDecision(docRef, adminMode);
    if (existing?.exists()) {
      const existingData = existing.data() as Record<string, unknown>;
      if (adminMode) {
        if (!(existingData.createdAt instanceof Timestamp)) {
          throw new Error(
            `Existing payment document ${path} has a missing or non-timestamp createdAt field and cannot be updated under Firestore rules.`
          );
        }
        const needsLegacyRepair =
          hasUnexpectedFields(existingData, ALLOWED_PAYMENT_FIELDS) ||
          existingData.method !== 'upi' ||
          typeof existingData.amount !== 'number' ||
          !Number.isFinite(existingData.amount) ||
          existingData.amount < 0 ||
          existingData.amount > 1_000_000 ||
          ('verifiedAt' in existingData && !(existingData.verifiedAt instanceof Timestamp));

        const existingIsPaid = isPaidPaymentStatus(
          typeof existingData.status === 'string' ? existingData.status : undefined
        );
        const incomingCompatStatus = toFirestoreCompatPaymentStatus(payment.status);
        const isStaleAdminDowngrade =
          existingIsPaid && isPendingPaymentStatus(incomingCompatStatus);

        if (isStaleAdminDowngrade && !needsLegacyRepair) {
          // Never overwrite an already verified/paid payment with a stale pending/submitted snapshot.
          return;
        }

        const safeAdminStatus = isStaleAdminDowngrade
          ? toFirestoreCompatPaymentStatus(existingData.status as string)
          : incomingCompatStatus;

        const updatePayload: Record<string, unknown> = isStaleAdminDowngrade
          ? {
              upiId: String(existingData.upiId ?? '').slice(0, 120),
              utrNumber: String(existingData.utrNumber ?? '').slice(0, 100),
              screenshotUrl: String(existingData.screenshotUrl ?? '').slice(0, 2000),
              status: safeAdminStatus,
              adminNote: String(existingData.adminNote ?? '').slice(0, 500),
              updatedAt: serverTimestamp(),
            }
          : {
              upiId: String(payment.upiId || '').slice(0, 120),
              utrNumber: String(payment.utrNumber || '').slice(0, 100),
              screenshotUrl: String(payment.screenshotUrl || '').slice(0, 2000),
              status: safeAdminStatus,
              adminNote: String(payment.adminNote || '').slice(0, 500),
              updatedAt: serverTimestamp(),
            };
        if (isStaleAdminDowngrade) {
          if (typeof existingData.verifiedBy === 'string' && existingData.verifiedBy) {
            updatePayload.verifiedBy = existingData.verifiedBy.slice(0, 128);
          }
          if (existingData.verifiedAt instanceof Timestamp) {
            updatePayload.verifiedAt = existingData.verifiedAt;
          }
        } else {
          if (payment.verifiedBy) {
            updatePayload.verifiedBy = String(payment.verifiedBy).slice(0, 128);
          } else if (existingIsPaid && typeof existingData.verifiedBy === 'string' && existingData.verifiedBy) {
            updatePayload.verifiedBy = existingData.verifiedBy.slice(0, 128);
          }
          if (safeVerifiedAt) updatePayload.verifiedAt = safeVerifiedAt;
        }

        if (needsLegacyRepair) {
          // Preserve immutable fields (id, orderId, customerUid, createdAt) so both current and legacy rules accept the repair.
          await setDoc(
            docRef,
            stripUndefined({
              id: String(existingData.id || payment.id),
              orderId: String(existingData.orderId || payment.orderId),
              orderCode: String(existingData.orderCode ?? payment.orderCode ?? '').slice(0, 40),
              customerUid: String(existingData.customerUid || payment.customerUid),
              customerName: String(existingData.customerName ?? payment.customerName ?? '').slice(0, 120),
              customerMobile: String(existingData.customerMobile ?? payment.customerMobile ?? '').slice(0, 30),
              amount: clampFirestoreAmount(existingData.amount ?? safeAmount),
              method: 'upi',
              ...updatePayload,
              verifiedAt: isStaleAdminDowngrade
                ? existingData.verifiedAt instanceof Timestamp
                  ? existingData.verifiedAt
                  : undefined
                : safeVerifiedAt ??
                  (existingData.verifiedAt instanceof Timestamp ? existingData.verifiedAt : undefined),
              createdAt: existingData.createdAt,
            })
          );
        } else {
          await updateDoc(docRef, updatePayload);
        }
      } else if (
        currentUser.uid === payment.customerUid &&
        existingData.status === 'pending' &&
        payment.status === 'submitted'
      ) {
        await updateDoc(docRef, {
          utrNumber: String(payment.utrNumber || '').slice(0, 100),
          screenshotUrl: String(payment.screenshotUrl || '').slice(0, 2000),
          status: 'submitted',
          updatedAt: serverTimestamp(),
        });
      }
    } else if (
      adminMode ||
      (currentUser.uid === payment.customerUid &&
        (payment.status === 'pending' || payment.status === 'submitted'))
    ) {
      const createPayload: Record<string, unknown> = {
        id: payment.id,
        orderId: payment.orderId,
        orderCode: String(payment.orderCode || '').slice(0, 40),
        customerUid: payment.customerUid,
        customerName: String(payment.customerName || '').slice(0, 120),
        customerMobile: String(payment.customerMobile || '').slice(0, 30),
        amount: safeAmount,
        method: 'upi',
        upiId: String(payment.upiId || '').slice(0, 120),
        utrNumber: String(payment.utrNumber || '').slice(0, 100),
        screenshotUrl: String(payment.screenshotUrl || '').slice(0, 2000),
        status: adminMode
          ? toFirestoreCompatPaymentStatus(payment.status)
          : payment.status === 'submitted'
          ? 'submitted'
          : 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (adminMode) {
        if (payment.adminNote) createPayload.adminNote = String(payment.adminNote).slice(0, 500);
        if (payment.verifiedBy) createPayload.verifiedBy = String(payment.verifiedBy).slice(0, 128);
        if (safeVerifiedAt) createPayload.verifiedAt = safeVerifiedAt;
      }
      await setDoc(docRef, createPayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export const PAYMENT_PROOF_REF_PREFIX = 'firestore:payments/';

export function buildPaymentProofRef(paymentId: string): string {
  return `${PAYMENT_PROOF_REF_PREFIX}${paymentId}/proof/latest`;
}

export function extractPaymentIdFromProofRef(ref?: string): string | null {
  if (!ref || typeof ref !== 'string') return null;
  const m = /^firestore:payments\/([a-zA-Z0-9_-]{1,128})\/proof\/latest$/.exec(ref.trim());
  return m ? m[1] : null;
}

/**
 * Compresses and saves a private UPI payment proof screenshot inside an owner/admin-only
 * Firestore subcollection doc (`payments/{paymentId}/proof/latest`).
 */
export async function savePaymentProofToFirestore(
  paymentId: string,
  customerUid: string,
  dataUrl: string,
  fileName: string
): Promise<string> {
  const { db, auth } = getFirebaseClient();
  const currentUser = auth?.currentUser;
  if (!db || !currentUser || currentUser.uid !== customerUid) {
    throw new Error('Please sign in with the order session account to save payment proof to cloud storage.');
  }
  let safeDataUrl = await compressBase64Image(dataUrl, 720, 0.6);
  if (safeDataUrl.length > MAX_PROOF_DATA_URL_CHARS) {
    safeDataUrl = await compressBase64Image(safeDataUrl, 560, 0.52);
  }
  if (safeDataUrl.length > MAX_PROOF_DATA_URL_CHARS) {
    safeDataUrl = await compressBase64Image(safeDataUrl, 480, 0.45);
  }
  if (
    !safeDataUrl.startsWith('data:image/') ||
    estimateDataUrlBinaryBytes(safeDataUrl) > MAX_PROOF_IMAGE_BYTES
  ) {
    throw new Error(
      `Payment screenshot exceeds the ${Math.round(MAX_PROOF_IMAGE_BYTES / 1024)} KB compressed cloud limit. Please choose a smaller screenshot or submit your UTR number.`
    );
  }
  const docPath = `payments/${paymentId}/proof/latest`;
  const proofRef = doc(db, 'payments', paymentId, 'proof', 'latest');
  const adminMode = isFirebaseVerifiedAdmin();
  const safeFileName = String(fileName || 'upi_proof.jpg').slice(0, 120);
  const mimeType = safeDataUrl.startsWith('data:image/webp')
    ? 'image/webp'
    : safeDataUrl.startsWith('data:image/png')
    ? 'image/png'
    : 'image/jpeg';
  try {
    const existingProof = await getDocForWriteDecision(proofRef, adminMode);
    if (existingProof?.exists()) {
      await updateDoc(proofRef, {
        fileName: safeFileName,
        mimeType,
        dataUrl: safeDataUrl,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(proofRef, {
        paymentId,
        customerUid,
        fileName: safeFileName,
        mimeType,
        dataUrl: safeDataUrl,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return buildPaymentProofRef(paymentId);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function fetchPaymentProofFromFirestore(paymentId: string): Promise<string | null> {
  const { db, auth } = getFirebaseClient();
  if (!db || !auth?.currentUser) return null;
  const docPath = `payments/${paymentId}/proof/latest`;
  try {
    const snap = await getDoc(doc(db, 'payments', paymentId, 'proof', 'latest'));
    if (!snap.exists()) return null;
    const data = snap.data() as { dataUrl?: unknown };
    return typeof data?.dataUrl === 'string' && data.dataUrl.startsWith('data:image/')
      ? data.dataUrl
      : null;
  } catch {
    return null;
  }
}

/**
 * Persists a newly created customer order (verified Google OR anonymous guest) and initial pending
 * payment record directly in Firestore. Writes user/order before payment so rules' exists()/get() pass.
 */
export async function createOrderAndPaymentInFirestore(
  userProfile: UserProfile,
  order: OrderRecord,
  payment: PaymentRecord,
  options?: { allowAnonymousOwner?: boolean; orderAccessTokenHash?: string }
): Promise<void> {
  const { db, auth } = getFirebaseClient();
  const currentUser = auth?.currentUser;
  const isAnonAllowed = Boolean(options?.allowAnonymousOwner && currentUser?.isAnonymous);
  if (!db || !currentUser || (!currentUser.emailVerified && !isAnonAllowed)) {
    throw new Error('Firebase session is required to persist your order to the cloud database.');
  }
  if (currentUser.uid !== order.customerUid || currentUser.uid !== payment.customerUid) {
    throw new Error('Order ownership mismatch. Please sign in again.');
  }

  await saveUserProfileToFirestore(userProfile, { allowAnonymousCreate: isAnonAllowed });
  await syncOrderToFirestore(order, {
    allowAnonymousOwner: isAnonAllowed,
    orderAccessTokenHash: options?.orderAccessTokenHash,
  });
  await savePaymentToFirestore(payment, { allowAnonymousOwner: isAnonAllowed });
}

export async function createGuestOrderAndPaymentInFirestore(
  userProfile: UserProfile,
  order: OrderRecord,
  payment: PaymentRecord,
  orderAccessTokenHash?: string
): Promise<void> {
  return createOrderAndPaymentInFirestore(userProfile, order, payment, {
    allowAnonymousOwner: true,
    orderAccessTokenHash,
  });
}

/**
 * Atomically submits UPI payment proof (UTR / proof marker) updating both payment and order docs.
 * Supports both verified Google customers and anonymous guest checkout owners on pending orders.
 */
export async function submitCustomerPaymentProofInFirestore(
  order: OrderRecord,
  payment: PaymentRecord
): Promise<void> {
  const { db, auth } = getFirebaseClient();
  const currentUser = auth?.currentUser;
  if (!db || !currentUser) {
    throw new Error('An active order session is required to submit payment proof.');
  }
  if (currentUser.uid !== order.customerUid || currentUser.uid !== payment.customerUid) {
    throw new Error('Not authorized to submit proof for this order.');
  }

  const orderPath = `orders/${order.id}`;
  const payPath = `payments/${payment.id}`;
  const orderRef = doc(db, 'orders', order.id);
  const payRef = doc(db, 'payments', payment.id);

  try {
    const [orderSnap, paySnap] = await Promise.all([getDoc(orderRef), getDoc(payRef)]);
    if (!orderSnap.exists()) {
      await syncOrderToFirestore(
        {
          ...order,
          status: 'pending_payment',
          paymentStatus: 'pending',
        },
        { allowAnonymousOwner: currentUser.isAnonymous }
      );
    }
    const batch = writeBatch(db);
    if (paySnap.exists()) {
      if (paySnap.data()?.status === 'pending') {
        batch.update(payRef, {
          utrNumber: String(payment.utrNumber || '').slice(0, 100),
          screenshotUrl: String(payment.screenshotUrl || '').slice(0, 2000),
          status: 'submitted',
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      batch.set(
        payRef,
        stripUndefined({
          id: payment.id,
          orderId: payment.orderId,
          orderCode: String(payment.orderCode || '').slice(0, 40),
          customerUid: payment.customerUid,
          customerName: String(payment.customerName || '').slice(0, 120),
          customerMobile: String(payment.customerMobile || '').slice(0, 30),
          amount: Number(payment.amount || 0),
          method: 'upi',
          upiId: String(payment.upiId || '').slice(0, 120),
          utrNumber: String(payment.utrNumber || '').slice(0, 100),
          screenshotUrl: String(payment.screenshotUrl || '').slice(0, 2000),
          status: 'submitted',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }

    const currentOrderStatus = orderSnap.exists() ? orderSnap.data()?.status : 'pending_payment';
    if (currentOrderStatus === 'pending_payment') {
      batch.update(orderRef, {
        status: 'payment_submitted',
        paymentStatus: 'submitted',
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${orderPath}|${payPath}`);
  }
}

export async function fetchOrderForPaymentFromFirestore(
  orderIdOrCode: string
): Promise<{ order: OrderRecord; payment: PaymentRecord | null } | null> {
  const { db, auth } = getFirebaseClient();
  if (!db || !auth?.currentUser) return null;
  try {
    let order: OrderRecord | null = null;
    const directSnap = await getDoc(doc(db, 'orders', orderIdOrCode)).catch(() => null);
    if (directSnap?.exists()) {
      order = normalizeFirestoreRecord(directSnap.data() as OrderRecord);
    } else {
      const ordersQ = query(
        collection(db, 'orders'),
        where('customerUid', '==', auth.currentUser.uid),
        limit(50)
      );
      const orderSnaps = await getDocs(ordersQ);
      const matched = orderSnaps.docs
        .map((d) => normalizeFirestoreRecord(d.data() as OrderRecord))
        .find((o) => o.id === orderIdOrCode || o.orderCode === orderIdOrCode);
      if (matched) order = matched;
    }

    if (!order) return null;

    // Single-field customerUid query avoids requiring a composite (orderId, customerUid) index
    const payQ = query(
      collection(db, 'payments'),
      where('customerUid', '==', order.customerUid),
      limit(50)
    );
    const paySnaps = await getDocs(payQ);
    const payment =
      paySnaps.docs
        .map((d) => normalizeFirestoreRecord(d.data() as PaymentRecord))
        .find((p) => p.orderId === order!.id) || null;
    return { order, payment };
  } catch (error) {
    if (isTransientFirestoreError(error)) return null;
    return null;
  }
}

/**
 * Atomic Super Admin manual UPI payment review write across payment, order, user, project,
 * sanitized public share, and immutable activity log.
 */
const VALID_FIRESTORE_DOC_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export function sanitizeValidProjectId(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return VALID_FIRESTORE_DOC_ID_RE.test(trimmed) ? trimmed : undefined;
}

export function deriveDeterministicProjectId(orderId: string): string | undefined {
  const cleanOrderId = sanitizeValidProjectId(orderId);
  if (!cleanOrderId) return undefined;
  const candidate = `proj_${cleanOrderId}`;
  return candidate.length <= 128 ? candidate : cleanOrderId;
}

export type ExistingProjectLinkDecision =
  | { mode: 'create_new' }
  | {
      mode: 'reuse_existing';
      linkPatch: Record<string, unknown> | null;
      shouldWritePublicShare: false;
    };

export function validateExistingProjectConflicts(params: {
  projectId: string;
  orderId: string;
  expectedOwnerUid: string;
  existingProjData: Record<string, unknown>;
}): void {
  const { projectId, orderId, expectedOwnerUid, existingProjData } = params;
  const existingOrderId =
    typeof existingProjData.orderId === 'string' ? existingProjData.orderId.trim() : '';
  if (existingOrderId !== '' && existingOrderId !== orderId) {
    throw new Error(
      `Project surpriseProjects/${projectId} is already bound to a different order (${existingProjData.orderId}).`
    );
  }
  const existingOwnerUid =
    typeof existingProjData.ownerUid === 'string' ? existingProjData.ownerUid.trim() : '';
  if (existingOwnerUid !== '' && expectedOwnerUid !== '' && existingOwnerUid !== expectedOwnerUid) {
    throw new Error(
      `Project surpriseProjects/${projectId} belongs to a different customer (${existingProjData.ownerUid}).`
    );
  }
}

export function resolveExistingProjectLinkDecision(params: {
  existingProjData: Record<string, unknown> | null;
  effectiveShareId?: string;
  expectedOwnerUid: string;
}): ExistingProjectLinkDecision {
  const { existingProjData, effectiveShareId, expectedOwnerUid } = params;
  if (!existingProjData) {
    return { mode: 'create_new' };
  }
  // Never overwrite an already-existing project (title, config, siteLockEnabled, lockedPayload,
  // media, or public share) with starter-template data—even if the retry uses the same deterministic
  // project ID. Only repair genuinely missing link/ownership fields via targeted update.
  const linkPatch: Record<string, unknown> = {};
  const existingOwnerUid =
    typeof existingProjData.ownerUid === 'string' ? existingProjData.ownerUid.trim() : '';
  if (existingOwnerUid === '' && expectedOwnerUid !== '') {
    linkPatch.ownerUid = expectedOwnerUid;
  }
  const existingShareId = sanitizeValidProjectId(existingProjData.shareId);
  if (!existingShareId && effectiveShareId) {
    linkPatch.shareId = effectiveShareId;
  }
  return {
    mode: 'reuse_existing',
    linkPatch: Object.keys(linkPatch).length > 0 ? linkPatch : null,
    shouldWritePublicShare: false,
  };
}

export async function reviewPaymentAtomicInFirestore(params: {
  payment: PaymentRecord;
  order: OrderRecord;
  customerProfile?: UserProfile;
  project?: SurpriseProject | null;
  action: 'verify' | 'reject' | 'refund';
}): Promise<{ projectId?: string; shareId?: string }> {
  const { db, auth } = getFirebaseClient();
  if (!db || !isFirebaseVerifiedAdmin() || !auth?.currentUser) {
    throw new Error(
      'Super Admin verified Google Sign-In is required to approve or reject UPI payments in Firestore.'
    );
  }

  const { payment, order, customerProfile, project, action } = params;
  const payRef = doc(db, 'payments', payment.id);
  const orderRef = doc(db, 'orders', order.id);
  const userRef =
    action === 'verify' && customerProfile ? doc(db, 'users', customerProfile.uid) : null;

  // Query live Firestore for any existing project bound to this order (do not trust stale React state).
  // Firestore client transactions cannot lock collection queries without a rules change, so combining
  // this fresh query with deterministic projectId (`proj_${order.id}`) + tx.get(orderRef/projRef)
  // prevents duplicate projects across concurrent Phase 7L admin tabs/devices.
  let queriedExistingProject: { id: string; shareId?: string } | null = null;
  if (action === 'verify') {
    try {
      const existingProjQuery = query(
        collection(db, 'surpriseProjects'),
        where('orderId', '==', order.id),
        limit(1)
      );
      const existingProjSnaps = await getDocsFromServer(existingProjQuery);
      if (!existingProjSnaps.empty) {
        const d = existingProjSnaps.docs[0];
        const validId = sanitizeValidProjectId(d.id);
        if (validId) {
          const data = d.data() as Record<string, unknown>;
          queriedExistingProject = {
            id: validId,
            shareId: sanitizeValidProjectId(data?.shareId),
          };
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, `surpriseProjects?orderId=${order.id}`);
    }
  }

  const batchTargets: string[] = [];
  const compatPayStatus = toFirestoreCompatPaymentStatus(payment.status);
  const compatOrderPayStatus = toFirestoreCompatPaymentStatus(order.paymentStatus);
  const safeVerifiedAt = toValidFirestoreTimestamp(payment.verifiedAt);
  const adminUid = auth.currentUser.uid;
  const adminEmail = String(auth.currentUser.email || '').slice(0, 200);

  let committedResult: { projectId?: string; shareId?: string } = {};

  try {
    committedResult = await runTransaction(db, async (tx) => {
      batchTargets.length = 0;

      // Phase 1: ALL transaction reads before any write.
      const [paySnap, orderSnap, userSnap] = await Promise.all([
        tx.get(payRef),
        tx.get(orderRef),
        userRef ? tx.get(userRef) : Promise.resolve(null),
      ]);

      const existingOrderData = orderSnap.exists()
        ? (orderSnap.data() as Record<string, unknown>)
        : null;
      const existingOrderProjectId = sanitizeValidProjectId(existingOrderData?.projectId);

      let effectiveProjectId: string | undefined;
      let effectiveShareId: string | undefined;
      let projRef: DocumentReference | null = null;
      let projSnap: DocumentSnapshot | null = null;
      let shareRef: DocumentReference | null = null;
      let existingShareSnap: DocumentSnapshot | null = null;
      let existingProjData: Record<string, unknown> | null = null;

      const expectedOwnerUid =
        typeof existingOrderData?.customerUid === 'string' &&
        existingOrderData.customerUid.trim() !== ''
          ? existingOrderData.customerUid.trim()
          : order.customerUid.trim();

      if (action === 'verify') {
        effectiveProjectId =
          existingOrderProjectId ??
          queriedExistingProject?.id ??
          deriveDeterministicProjectId(order.id) ??
          sanitizeValidProjectId(project?.id);

        if (effectiveProjectId) {
          projRef = doc(db, 'surpriseProjects', effectiveProjectId);
          projSnap = await tx.get(projRef);
          if (projSnap.exists()) {
            existingProjData = projSnap.data() as Record<string, unknown>;
            validateExistingProjectConflicts({
              projectId: effectiveProjectId,
              orderId: order.id,
              expectedOwnerUid,
              existingProjData,
            });
          }

          effectiveShareId =
            sanitizeValidProjectId(existingProjData?.shareId) ??
            queriedExistingProject?.shareId ??
            sanitizeValidProjectId(project?.shareId);

          if (effectiveShareId) {
            shareRef = doc(db, 'publicShares', effectiveShareId);
            existingShareSnap = await tx.get(shareRef);
            if (existingShareSnap.exists()) {
              const existingShareData = existingShareSnap.data() as FirestorePublicShareDoc;
              if (existingShareData.projectId && existingShareData.projectId !== effectiveProjectId) {
                throw new Error(
                  `Public share publicShares/${effectiveShareId} is already bound to a different project (${existingShareData.projectId}).`
                );
              }
            }
          }
        }
      }

      // Validate preconditions before issuing any write.
      if (paySnap.exists()) {
        const existingPay = paySnap.data() as Record<string, unknown>;
        if (!(existingPay.createdAt instanceof Timestamp)) {
          throw new Error(
            `Existing payment document payments/${payment.id} has a missing or non-timestamp createdAt field and cannot be updated.`
          );
        }
      }
      if (orderSnap.exists() && !(existingOrderData?.createdAt instanceof Timestamp)) {
        throw new Error(
          `Existing order document orders/${order.id} has a missing or non-timestamp createdAt field and cannot be updated.`
        );
      }
      if (action === 'verify' && customerProfile && userSnap?.exists()) {
        const existingUser = userSnap.data() as Record<string, unknown>;
        if (!(existingUser.createdAt instanceof Timestamp)) {
          throw new Error(
            `Existing user document users/${customerProfile.uid} has a missing or non-timestamp createdAt field and cannot be updated.`
          );
        }
      }
      if (action === 'verify' && projSnap?.exists() && !(existingProjData?.createdAt instanceof Timestamp)) {
        throw new Error(
          `Existing project document surpriseProjects/${effectiveProjectId} has a missing or non-timestamp createdAt field and cannot be updated.`
        );
      }

      // Phase 2: ALL transaction writes.
      const payUpdate: Record<string, unknown> = {
        upiId: String(payment.upiId || '').slice(0, 120),
        utrNumber: String(payment.utrNumber || '').slice(0, 100),
        screenshotUrl: String(payment.screenshotUrl || '').slice(0, 2000),
        status: compatPayStatus,
        adminNote: String(payment.adminNote || '').slice(0, 500),
        verifiedBy: String(payment.verifiedBy || adminUid).slice(0, 128),
        updatedAt: serverTimestamp(),
      };
      if (safeVerifiedAt) {
        payUpdate.verifiedAt = safeVerifiedAt;
      }

      batchTargets.push(`payments/${payment.id}`);
      if (paySnap.exists()) {
        const existingPay = paySnap.data() as Record<string, unknown>;
        const payNeedsRepair =
          hasUnexpectedFields(existingPay, ALLOWED_PAYMENT_FIELDS) ||
          existingPay.method !== 'upi' ||
          typeof existingPay.amount !== 'number' ||
          !Number.isFinite(existingPay.amount) ||
          ('verifiedAt' in existingPay && !(existingPay.verifiedAt instanceof Timestamp));
        if (payNeedsRepair) {
          tx.set(
            payRef,
            stripUndefined({
              id: String(existingPay.id || payment.id),
              orderId: String(existingPay.orderId || payment.orderId),
              orderCode: String(existingPay.orderCode ?? payment.orderCode ?? '').slice(0, 40),
              customerUid: String(existingPay.customerUid || payment.customerUid),
              customerName: String(existingPay.customerName ?? payment.customerName ?? '').slice(0, 120),
              customerMobile: String(existingPay.customerMobile ?? payment.customerMobile ?? '').slice(0, 30),
              amount: clampFirestoreAmount(existingPay.amount ?? payment.amount),
              method: 'upi',
              ...payUpdate,
              verifiedAt:
                safeVerifiedAt ??
                (existingPay.verifiedAt instanceof Timestamp ? existingPay.verifiedAt : undefined),
              createdAt: existingPay.createdAt,
            })
          );
        } else {
          tx.update(payRef, payUpdate);
        }
      } else {
        tx.set(
          payRef,
          stripUndefined({
            id: payment.id,
            orderId: payment.orderId,
            orderCode: String(payment.orderCode || '').slice(0, 40),
            customerUid: payment.customerUid,
            customerName: String(payment.customerName || '').slice(0, 120),
            customerMobile: String(payment.customerMobile || '').slice(0, 30),
            amount: clampFirestoreAmount(payment.amount),
            method: 'upi',
            ...payUpdate,
            createdAt: serverTimestamp(),
          })
        );
      }

      const resolvedOrderProjectId =
        action === 'verify'
          ? sanitizeValidProjectId(effectiveProjectId) ??
            sanitizeValidProjectId(order.projectId) ??
            existingOrderProjectId
          : sanitizeValidProjectId(order.projectId);

      batchTargets.push(`orders/${order.id}`);
      if (orderSnap.exists() && existingOrderData) {
        if (hasUnexpectedFields(existingOrderData, ALLOWED_ORDER_FIELDS)) {
          const safeMobile = String(existingOrderData.customerMobile || order.customerMobile || '00000').slice(0, 30);
          tx.set(
            orderRef,
            stripUndefined({
              id: String(existingOrderData.id || order.id),
              orderCode: String(existingOrderData.orderCode || order.orderCode).slice(0, 128),
              customerUid: String(existingOrderData.customerUid || order.customerUid),
              customerName: String(existingOrderData.customerName || order.customerName || 'Customer').slice(0, 120),
              customerMobile: safeMobile.length >= 5 ? safeMobile : String(order.customerMobile || '00000').slice(0, 30),
              customerEmail:
                existingOrderData.customerEmail !== undefined
                  ? String(existingOrderData.customerEmail).slice(0, 200)
                  : String(order.customerEmail || '').slice(0, 200),
              partnerName: String(existingOrderData.partnerName || order.partnerName || 'Partner').slice(0, 120),
              categoryId: String(existingOrderData.categoryId || order.categoryId),
              categorySlug: String(existingOrderData.categorySlug || order.categorySlug || '').slice(0, 80),
              categoryName: String(existingOrderData.categoryName || order.categoryName || '').slice(0, 120),
              packageId: String(existingOrderData.packageId || order.packageId),
              packageName: String(existingOrderData.packageName || order.packageName || '').slice(0, 120),
              occasionDate: String(existingOrderData.occasionDate || order.occasionDate || '').slice(0, 40),
              relationshipNote: String(existingOrderData.relationshipNote || order.relationshipNote || '').slice(0, 1000),
              amount: clampFirestoreAmount(existingOrderData.amount ?? order.amount),
              currency: String(existingOrderData.currency || order.currency || 'INR').slice(0, 10),
              status: order.status,
              paymentStatus: compatOrderPayStatus,
              projectId: resolvedOrderProjectId ?? existingOrderProjectId,
              isGuestOrder: typeof existingOrderData.isGuestOrder === 'boolean' ? existingOrderData.isGuestOrder : undefined,
              orderAccessTokenHash:
                typeof existingOrderData.orderAccessTokenHash === 'string' &&
                /^[a-f0-9]{64}$/.test(existingOrderData.orderAccessTokenHash)
                  ? existingOrderData.orderAccessTokenHash
                  : undefined,
              orderAccessTokenExpiresAt:
                existingOrderData.orderAccessTokenExpiresAt instanceof Timestamp ||
                (typeof existingOrderData.orderAccessTokenExpiresAt === 'string' &&
                  existingOrderData.orderAccessTokenExpiresAt.length >= 10)
                  ? existingOrderData.orderAccessTokenExpiresAt
                  : undefined,
              linkedFromUid:
                typeof existingOrderData.linkedFromUid === 'string'
                  ? existingOrderData.linkedFromUid.slice(0, 128)
                  : undefined,
              createdAt: existingOrderData.createdAt,
              updatedAt: serverTimestamp(),
            })
          );
        } else {
          tx.update(
            orderRef,
            stripUndefined({
              status: order.status,
              paymentStatus: compatOrderPayStatus,
              projectId: resolvedOrderProjectId,
              updatedAt: serverTimestamp(),
            })
          );
        }
      } else {
        tx.set(
          orderRef,
          stripUndefined({
            id: order.id,
            orderCode: String(order.orderCode).slice(0, 40),
            customerUid: order.customerUid,
            customerName: String(order.customerName || '').slice(0, 120),
            customerMobile: String(order.customerMobile || '').slice(0, 30),
            customerEmail: String(order.customerEmail || '').slice(0, 200),
            partnerName: String(order.partnerName || '').slice(0, 120),
            categoryId: order.categoryId,
            categorySlug: String(order.categorySlug || '').slice(0, 80),
            categoryName: String(order.categoryName || '').slice(0, 120),
            packageId: order.packageId,
            packageName: String(order.packageName || '').slice(0, 120),
            occasionDate: String(order.occasionDate || '').slice(0, 40),
            relationshipNote: String(order.relationshipNote || '').slice(0, 1000),
            amount: clampFirestoreAmount(order.amount),
            currency: String(order.currency || 'INR').slice(0, 10),
            status: order.status,
            paymentStatus: compatOrderPayStatus,
            projectId: resolvedOrderProjectId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }

      if (action === 'verify' && customerProfile && userRef) {
        batchTargets.push(`users/${customerProfile.uid}`);
        const safeEmail = String(customerProfile.email || '').trim().slice(0, 200);
        const safeFullName = String(customerProfile.fullName || 'Customer').trim().slice(0, 120) || 'Customer';
        const safeMobile = String(customerProfile.mobile || '').slice(0, 30);

        if (userSnap?.exists()) {
          const existingUser = userSnap.data() as Record<string, unknown>;
          if (hasUnexpectedFields(existingUser, ALLOWED_USER_FIELDS)) {
            tx.set(userRef, {
              uid: String(existingUser.uid || customerProfile.uid),
              email: (safeEmail.length >= 3 ? safeEmail : String(existingUser.email || 'customer@lovewish.local')).slice(0, 200),
              fullName: safeFullName,
              mobile: safeMobile,
              role: 'customer',
              status: 'active',
              createdAt: existingUser.createdAt,
              updatedAt: serverTimestamp(),
            });
          } else {
            tx.update(userRef, {
              email: (safeEmail.length >= 3 ? safeEmail : String(existingUser.email || 'customer@lovewish.local')).slice(0, 200),
              fullName: safeFullName,
              mobile: safeMobile,
              status: 'active',
              updatedAt: serverTimestamp(),
            });
          }
        } else {
          tx.set(userRef, {
            uid: customerProfile.uid,
            email: safeEmail.length >= 3 ? safeEmail : `${customerProfile.uid}@customer.lovewish.local`.slice(0, 200),
            fullName: safeFullName,
            mobile: safeMobile,
            role: 'customer',
            status: 'active',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      if (action === 'verify' && effectiveProjectId && projRef) {
        const projectDecision = resolveExistingProjectLinkDecision({
          existingProjData,
          effectiveShareId,
          expectedOwnerUid,
        });

        if (projectDecision.mode === 'reuse_existing') {
          if (projectDecision.linkPatch) {
            batchTargets.push(`surpriseProjects/${effectiveProjectId}`);
            tx.update(projRef, {
              ...projectDecision.linkPatch,
              updatedAt: serverTimestamp(),
            });
          }
        } else if (project && shareRef && effectiveShareId) {
          const safeProjectConfig = fitConfigUnderFirestoreLimit(
            sanitizeConfigForPublicShare(project.config)
          );
          batchTargets.push(`surpriseProjects/${effectiveProjectId}`);
          tx.set(
            projRef,
            stripUndefined({
              id: effectiveProjectId,
              shareId: effectiveShareId,
              ownerUid: project.ownerUid,
              orderId: project.orderId,
              categoryId: project.categoryId ? String(project.categoryId).slice(0, 128) : undefined,
              categorySlug: String(project.categorySlug || 'surprise').slice(0, 80),
              title: String(project.title || '').slice(0, 200),
              isPublic: Boolean(project.isPublic),
              isActive: Boolean(project.isActive),
              config: safeProjectConfig,
              viewCount: Number(project.viewCount || 0),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );

          const existingShareData = existingShareSnap?.exists()
            ? (existingShareSnap.data() as FirestorePublicShareDoc)
            : null;
          const preservedLockedPayload =
            project.config?.siteLockEnabled &&
            existingShareData &&
            isEncryptedSurprisePayload(existingShareData.lockedPayload)
              ? existingShareData.lockedPayload
              : undefined;
          const effectiveSiteLock = Boolean(project.config?.siteLockEnabled && preservedLockedPayload);
          const shareConfig = effectiveSiteLock
            ? buildMinimalLockedTeaserConfig(safeProjectConfig)
            : safeProjectConfig;

          batchTargets.push(`publicShares/${effectiveShareId}`);
          if (existingShareSnap?.exists()) {
            tx.update(
              shareRef,
              stripUndefined({
                categoryId: project.categoryId ? String(project.categoryId).slice(0, 128) : undefined,
                categorySlug: String(project.categorySlug || 'surprise').slice(0, 80),
                title: String(project.title || '').slice(0, 200),
                isPublic: Boolean(project.isPublic),
                isActive: Boolean(project.isActive),
                siteLockEnabled: effectiveSiteLock,
                lockedPayload: effectiveSiteLock
                  ? preservedLockedPayload
                  : existingShareData?.lockedPayload
                  ? deleteField()
                  : undefined,
                config: shareConfig,
                updatedAt: serverTimestamp(),
              })
            );
          } else {
            tx.set(
              shareRef,
              stripUndefined({
                id: effectiveShareId,
                shareId: effectiveShareId,
                projectId: effectiveProjectId,
                categoryId: project.categoryId ? String(project.categoryId).slice(0, 128) : undefined,
                categorySlug: String(project.categorySlug || 'surprise').slice(0, 80),
                title: String(project.title || '').slice(0, 200),
                isPublic: Boolean(project.isPublic),
                isActive: Boolean(project.isActive),
                siteLockEnabled: effectiveSiteLock,
                lockedPayload: effectiveSiteLock ? preservedLockedPayload : undefined,
                config: shareConfig,
                viewCount: Number(project.viewCount || 0),
                updatedAt: serverTimestamp(),
              })
            );
          }
        }
      }

      const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      batchTargets.push(`activityLogs/${logId}`);
      tx.set(doc(db, 'activityLogs', logId), {
        id: logId,
        actorUid: adminUid,
        actorEmail: adminEmail,
        actorRole: 'super_admin',
        action:
          action === 'verify'
            ? 'UPI_PAYMENT_VERIFIED'
            : action === 'reject'
            ? 'UPI_PAYMENT_REJECTED'
            : 'UPI_PAYMENT_REFUNDED',
        targetType: 'payment',
        targetId: payment.id,
        details: `${order.orderCode} (${action}) — ₹${payment.amount}`,
        createdAt: serverTimestamp(),
      });

      return {
        projectId: effectiveProjectId,
        shareId: effectiveShareId,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, batchTargets.join('|'));
  }

  return committedResult;
}

export async function fetchCustomerOrdersFromFirestore(uid: string): Promise<OrderRecord[]> {
  const { db, auth } = getFirebaseClient();
  if (!db || !auth?.currentUser) return [];
  const colPath = 'orders';
  try {
    const q = query(collection(db, colPath), where('customerUid', '==', uid), limit(50));
    const snaps = await getDocsFresh(q);
    return snaps.docs.map((d) => normalizeFirestoreRecord(d.data() as OrderRecord));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function fetchCustomerPaymentsFromFirestore(uid: string): Promise<PaymentRecord[]> {
  const { db, auth } = getFirebaseClient();
  if (!db || !auth?.currentUser) return [];
  const colPath = 'payments';
  try {
    const q = query(collection(db, colPath), where('customerUid', '==', uid), limit(50));
    const snaps = await getDocsFresh(q);
    return snaps.docs.map((d) => normalizeFirestoreRecord(d.data() as PaymentRecord));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function fetchCustomerProjectsFromFirestore(uid: string): Promise<SurpriseProject[]> {
  const { db, auth } = getFirebaseClient();
  if (!db || !auth?.currentUser) return [];
  const colPath = 'surpriseProjects';
  try {
    const q = query(collection(db, colPath), where('ownerUid', '==', uid), limit(50));
    const snaps = await getDocsFresh(q);
    return snaps.docs.map((d) => normalizeFirestoreRecord(d.data() as SurpriseProject));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function fetchCustomerProjectByIdFromFirestore(
  projectId: string
): Promise<SurpriseProject | null> {
  const { db, auth } = getFirebaseClient();
  if (!db || !auth?.currentUser) return null;
  const docPath = `surpriseProjects/${projectId}`;
  try {
    const snap = await getDocFresh(doc(db, 'surpriseProjects', projectId));
    if (!snap.exists()) return null;
    return normalizeFirestoreRecord(snap.data() as SurpriseProject);
  } catch (error) {
    if (isTransientFirestoreError(error)) return null;
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export function subscribeCustomerOrdersFromFirestore(
  uid: string,
  onData: (orders: OrderRecord[]) => void
): Unsubscribe {
  const { db, auth } = getFirebaseClient();
  if (!db || !auth?.currentUser) return () => {};
  const colPath = 'orders';
  const q = query(collection(db, colPath), where('customerUid', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => normalizeFirestoreRecord(d.data() as OrderRecord)));
    },
    (error) => {
      console.warn(`Firestore live listener warning (${colPath}):`, error?.message || error);
    }
  );
}

export function subscribeCustomerPaymentsFromFirestore(
  uid: string,
  onData: (payments: PaymentRecord[]) => void
): Unsubscribe {
  const { db, auth } = getFirebaseClient();
  if (!db || !auth?.currentUser) return () => {};
  const colPath = 'payments';
  const q = query(collection(db, colPath), where('customerUid', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => normalizeFirestoreRecord(d.data() as PaymentRecord)));
    },
    (error) => {
      console.warn(`Firestore live listener warning (${colPath}):`, error?.message || error);
    }
  );
}

export function subscribeCustomerProjectsFromFirestore(
  uid: string,
  onData: (projects: SurpriseProject[]) => void
): Unsubscribe {
  const { db, auth } = getFirebaseClient();
  if (!db || !auth?.currentUser || !auth.currentUser.emailVerified) return () => {};
  const colPath = 'surpriseProjects';
  const q = query(collection(db, colPath), where('ownerUid', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => normalizeFirestoreRecord(d.data() as SurpriseProject)));
    },
    (error) => {
      console.warn(`Firestore live listener warning (${colPath}):`, error?.message || error);
    }
  );
}

export function subscribePaymentFromFirestore(
  paymentId: string,
  onData: (payment: PaymentRecord) => void
): Unsubscribe {
  const { db, auth } = getFirebaseClient();
  if (!db || !auth?.currentUser) return () => {};
  const docPath = `payments/${paymentId}`;
  return onSnapshot(
    doc(db, 'payments', paymentId),
    (snap) => {
      if (snap.exists()) {
        onData(normalizeFirestoreRecord(snap.data() as PaymentRecord));
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, docPath);
    }
  );
}

export function subscribeAdminPaymentsFromFirestore(
  onData: (payments: PaymentRecord[]) => void
): Unsubscribe {
  const { db } = getFirebaseClient();
  if (!db || !isFirebaseVerifiedAdmin()) return () => {};
  const colPath = 'payments';
  const q = query(collection(db, colPath), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => normalizeFirestoreRecord(d.data() as PaymentRecord)));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  );
}

// ============================================================================
// SURPRISE PROJECTS & SANITIZED PUBLIC SHARES
// ============================================================================

export async function syncPublicShareToFirestore(
  project: SurpriseProject,
  previousShareId?: string,
  options?: { siteLockPassphrase?: string; clearSiteLock?: boolean }
): Promise<{ encryptedUpdated: boolean; needsPassphraseForUpdate?: boolean }> {
  const { db, auth } = getFirebaseClient();
  if (!db || !auth?.currentUser?.emailVerified) {
    return { encryptedUpdated: false };
  }

  const sharePath = `publicShares/${project.shareId}`;
  const shareRef = doc(db, 'publicShares', project.shareId);
  const adminMode = isFirebaseVerifiedAdmin();

  if (previousShareId && previousShareId !== project.shareId) {
    try {
      await deleteDoc(doc(db, 'publicShares', previousShareId));
    } catch {
      // Ignore if previous share wasn't stored in Firestore
    }
  }

  const siteLockEnabled = options?.clearSiteLock ? false : Boolean(project.config?.siteLockEnabled);
  const safeConfig = sanitizeConfigForPublicShare(project.config);

  try {
    const existing = await getDoc(shareRef);
    const existingData = existing.exists() ? (existing.data() as FirestorePublicShareDoc) : null;
    let encryptedUpdated = false;
    let needsPassphraseForUpdate = false;
    let nextConfig: Record<string, unknown> = safeConfig as unknown as Record<string, unknown>;
    let nextLockedPayload: EncryptedSurprisePayload | undefined;

    if (siteLockEnabled) {
      // Zero-knowledge protection: NEVER store private locked config, plaintext passwords, or password hashes in publicShares.
      nextConfig = buildMinimalLockedTeaserConfig(safeConfig) as Record<string, unknown>;
      const passphrase = options?.siteLockPassphrase?.trim() || '';
      if (passphrase) {
        nextLockedPayload = await encryptSurpriseConfig(safeConfig, passphrase);
        encryptedUpdated = true;
      } else if (existingData && isEncryptedSurprisePayload(existingData.lockedPayload)) {
        nextLockedPayload = existingData.lockedPayload;
        needsPassphraseForUpdate = true;
      } else {
        needsPassphraseForUpdate = true;
      }
    }

    if (existing.exists()) {
      const updatePayload: Record<string, unknown> = stripUndefined({
        title: String(project.title || '').slice(0, 200),
        categoryId: project.categoryId ? String(project.categoryId).slice(0, 128) : undefined,
        categorySlug: String(project.categorySlug || '').slice(0, 80),
        isPublic: Boolean(project.isPublic),
        siteLockEnabled,
        lockedPayload: siteLockEnabled
          ? nextLockedPayload
          : existingData?.lockedPayload
          ? deleteField()
          : undefined,
        config: nextConfig,
        updatedAt: serverTimestamp(),
      });
      if (adminMode) {
        updatePayload.isActive = Boolean(project.isActive);
      }
      await updateDoc(shareRef, updatePayload);
    } else {
      await setDoc(
        shareRef,
        stripUndefined({
          id: project.shareId,
          shareId: project.shareId,
          projectId: project.id,
          categoryId: project.categoryId ? String(project.categoryId).slice(0, 128) : undefined,
          categorySlug: String(project.categorySlug || '').slice(0, 80),
          title: String(project.title || '').slice(0, 200),
          isPublic: Boolean(project.isPublic),
          isActive: Boolean(project.isActive),
          siteLockEnabled,
          lockedPayload: siteLockEnabled ? nextLockedPayload : undefined,
          config: nextConfig,
          viewCount: Number(project.viewCount || 0),
          updatedAt: serverTimestamp(),
        })
      );
    }

    return { encryptedUpdated, needsPassphraseForUpdate };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, sharePath);
  }
}

/**
 * Atomically syncs a customer's SurpriseProject (stripping plaintext passwords) and sanitized/encrypted
 * PublicShare document (plus retiring any previous shareId) inside a single Firestore writeBatch.
 */
export async function syncProjectToFirestore(
  project: SurpriseProject,
  options?: { previousShareId?: string; siteLockPassphrase?: string; clearSiteLock?: boolean }
): Promise<{
  synced: boolean;
  reason?: 'unauthenticated' | 'unverified';
  encryptedUpdated: boolean;
  needsPassphraseForUpdate?: boolean;
  skippedShareWrite?: boolean;
}> {
  const { db, auth } = getFirebaseClient();
  if (!db || !auth?.currentUser) {
    return { synced: false, reason: 'unauthenticated', encryptedUpdated: false };
  }
  if (!auth.currentUser.emailVerified) {
    return { synced: false, reason: 'unverified', encryptedUpdated: false };
  }

  const docPath = `surpriseProjects/${project.id}`;
  const sharePath = `publicShares/${project.shareId}`;
  const docRef = doc(db, 'surpriseProjects', project.id);
  const shareRef = doc(db, 'publicShares', project.shareId);
  const adminMode = isFirebaseVerifiedAdmin();

  // Never store plaintext passwords inside surpriseProjects or publicShares.
  const safeProjectConfig = fitConfigUnderFirestoreLimit(
    sanitizeConfigForPublicShare(project.config)
  );
  const siteLockEnabled = options?.clearSiteLock ? false : Boolean(project.config?.siteLockEnabled);

  try {
    const [existingProjSnap, existingShareSnap] = await Promise.all([
      getDoc(docRef),
      getDoc(shareRef),
    ]);
    const existingShareData = existingShareSnap.exists()
      ? (existingShareSnap.data() as FirestorePublicShareDoc)
      : null;

    let encryptedUpdated = false;
    let needsPassphraseForUpdate = false;
    let skippedShareWrite = false;
    let nextShareConfig: Record<string, unknown> =
      safeProjectConfig as unknown as Record<string, unknown>;
    let nextLockedPayload: EncryptedSurprisePayload | undefined;

    if (siteLockEnabled) {
      nextShareConfig = buildMinimalLockedTeaserConfig(
        safeProjectConfig
      ) as Record<string, unknown>;
      const passphrase = options?.siteLockPassphrase?.trim() || '';
      if (passphrase) {
        nextLockedPayload = await encryptSurpriseConfig(safeProjectConfig, passphrase);
        encryptedUpdated = true;
      } else if (existingShareData && isEncryptedSurprisePayload(existingShareData.lockedPayload)) {
        nextLockedPayload = existingShareData.lockedPayload;
        needsPassphraseForUpdate = true;
      } else {
        // Under hardened rules, NEVER write a locked publicShare without a valid encrypted lockedPayload.
        needsPassphraseForUpdate = true;
        skippedShareWrite = true;
      }
    }

    const ownerMismatchRecreate =
      existingProjSnap.exists() &&
      adminMode &&
      existingProjSnap.data()?.ownerUid !== project.ownerUid;

    if (ownerMismatchRecreate) {
      // ownerUid is immutable under Firestore update rules; delete before recreating in the batch.
      await deleteDoc(docRef);
    }

    const batch = writeBatch(db);
    let wroteAny = false;

    if (existingProjSnap.exists() && !ownerMismatchRecreate) {
      if (adminMode) {
        batch.update(docRef, {
          title: String(project.title || '').slice(0, 200),
          shareId: project.shareId,
          isPublic: Boolean(project.isPublic),
          isActive: Boolean(project.isActive),
          config: safeProjectConfig,
          updatedAt: serverTimestamp(),
        });
        wroteAny = true;
      } else if (auth.currentUser.uid === project.ownerUid) {
        batch.update(docRef, {
          title: String(project.title || '').slice(0, 200),
          shareId: project.shareId,
          isPublic: Boolean(project.isPublic),
          config: safeProjectConfig,
          updatedAt: serverTimestamp(),
        });
        wroteAny = true;
      }
    } else if (adminMode) {
      batch.set(
        docRef,
        stripUndefined({
          id: project.id,
          shareId: project.shareId,
          ownerUid: project.ownerUid,
          orderId: project.orderId,
          categoryId: project.categoryId ? String(project.categoryId).slice(0, 128) : undefined,
          categorySlug: String(project.categorySlug || '').slice(0, 80),
          title: String(project.title || '').slice(0, 200),
          isPublic: Boolean(project.isPublic),
          isActive: Boolean(project.isActive),
          config: safeProjectConfig,
          viewCount: Number(project.viewCount || 0),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      wroteAny = true;
    }

    if (!skippedShareWrite && (adminMode || auth.currentUser.uid === project.ownerUid)) {
      if (options?.previousShareId && options.previousShareId !== project.shareId) {
        batch.delete(doc(db, 'publicShares', options.previousShareId));
        wroteAny = true;
      }

      if (existingShareSnap.exists()) {
        const shareUpdate: Record<string, unknown> = stripUndefined({
          title: String(project.title || '').slice(0, 200),
          categoryId: project.categoryId ? String(project.categoryId).slice(0, 128) : undefined,
          categorySlug: String(project.categorySlug || '').slice(0, 80),
          isPublic: Boolean(project.isPublic),
          siteLockEnabled,
          lockedPayload: siteLockEnabled
            ? nextLockedPayload
            : existingShareData?.lockedPayload
            ? deleteField()
            : undefined,
          config: nextShareConfig,
          updatedAt: serverTimestamp(),
        });
        if (adminMode) {
          shareUpdate.isActive = Boolean(project.isActive);
        }
        batch.update(shareRef, shareUpdate);
        wroteAny = true;
      } else {
        batch.set(
          shareRef,
          stripUndefined({
            id: project.shareId,
            shareId: project.shareId,
            projectId: project.id,
            categoryId: project.categoryId ? String(project.categoryId).slice(0, 128) : undefined,
            categorySlug: String(project.categorySlug || '').slice(0, 80),
            title: String(project.title || '').slice(0, 200),
            isPublic: Boolean(project.isPublic),
            isActive: Boolean(project.isActive),
            siteLockEnabled,
            lockedPayload: siteLockEnabled ? nextLockedPayload : undefined,
            config: nextShareConfig,
            viewCount: adminMode ? Number(project.viewCount || 0) : 0,
            updatedAt: serverTimestamp(),
          })
        );
        wroteAny = true;
      }
    }

    if (wroteAny) {
      await batch.commit();
    }

    return {
      synced: wroteAny,
      encryptedUpdated,
      needsPassphraseForUpdate,
      skippedShareWrite,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${docPath}|${sharePath}`);
  }
}

export async function fetchPublicShareFromFirestore(shareId: string): Promise<{
  project: SurpriseProject;
  siteLockEnabled: boolean;
  lockedPayload?: EncryptedSurprisePayload;
} | null> {
  const { db } = getFirebaseClient();
  if (!db) return null;
  const docPath = `publicShares/${shareId}`;
  try {
    const snap = await getDocFresh(doc(db, 'publicShares', shareId));
    if (!snap.exists()) return null;
    const data = snap.data() as FirestorePublicShareDoc;
    const normalizedUpdatedAt = normalizeTimestampValue(data.updatedAt);
    const validLockedPayload = isEncryptedSurprisePayload(data.lockedPayload)
      ? data.lockedPayload
      : undefined;
    const siteLockEnabled = Boolean(data.siteLockEnabled);
    const project: SurpriseProject = {
      id: data.projectId || data.id,
      shareId: data.shareId,
      ownerUid: '',
      orderId: '',
      categoryId: data.categoryId || '',
      categorySlug: data.categorySlug as SurpriseProject['categorySlug'],
      title: data.title || 'LoveWish Surprise',
      isPublic: Boolean(data.isPublic),
      isActive: Boolean(data.isActive),
      lockedPayload: siteLockEnabled ? validLockedPayload : undefined,
      config: data.config,
      viewCount: Number(data.viewCount || 0),
      createdAt: normalizedUpdatedAt,
      updatedAt: normalizedUpdatedAt,
    };
    return {
      project,
      siteLockEnabled,
      lockedPayload: siteLockEnabled ? validLockedPayload : undefined,
    };
  } catch (error) {
    if (isTransientFirestoreError(error)) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function saveActivityLogToFirestore(log: ActivityLog): Promise<void> {
  const { db, auth } = getFirebaseClient();
  if (!db || !auth?.currentUser?.emailVerified) return;
  const docPath = `activityLogs/${log.id}`;
  const docRef = doc(db, 'activityLogs', log.id);
  try {
    const existing = await getDoc(docRef);
    if (existing.exists()) return;
    await setDoc(docRef, {
      id: log.id,
      actorUid: auth.currentUser.uid,
      actorEmail: String(auth.currentUser.email || log.actorEmail || '').slice(0, 200),
      actorRole: String(log.actorRole || 'super_admin').slice(0, 40),
      action: String(log.action || 'ACTIVITY').slice(0, 120),
      targetType: String(log.targetType || '').slice(0, 80),
      targetId: String(log.targetId || '').slice(0, 128),
      details: String(log.details || '').slice(0, 1000),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export interface AdminCloudStoreSnapshot {
  categories: CategoryItem[];
  packages: PackagePlan[];
  settings: PlatformSettings | null;
  customers: UserProfile[];
  orders: OrderRecord[];
  payments: PaymentRecord[];
  projects: SurpriseProject[];
  loadFailed?: Partial<
    Record<
      'categories' | 'packages' | 'settings' | 'customers' | 'orders' | 'payments' | 'projects',
      boolean
    >
  >;
}

export async function fetchAdminCloudStoreSnapshot(): Promise<AdminCloudStoreSnapshot | null> {
  const { db } = getFirebaseClient();
  if (!db || !isFirebaseVerifiedAdmin()) return null;

  const [
    catSnaps,
    pkgSnaps,
    settingsSnap,
    userSnaps,
    orderSnaps,
    paymentSnaps,
    projectSnaps,
  ] = await Promise.all([
    getDocsFresh(query(collection(db, 'categories'), limit(50))).catch(() => null),
    getDocsFresh(query(collection(db, 'packages'), limit(50))).catch(() => null),
    getDocFresh(doc(db, 'platformSettings', 'public')).catch(() => null),
    getDocsFresh(query(collection(db, 'users'), limit(50))).catch(() => null),
    getDocsFresh(query(collection(db, 'orders'), limit(50))).catch(() => null),
    getDocsFresh(query(collection(db, 'payments'), limit(50))).catch(() => null),
    getDocsFresh(query(collection(db, 'surpriseProjects'), limit(50))).catch(() => null),
  ]);

  return {
    categories: catSnaps
      ? catSnaps.docs.map((d) => normalizeFirestoreRecord(d.data() as CategoryItem))
      : [],
    packages: pkgSnaps
      ? pkgSnaps.docs.map((d) => normalizeFirestoreRecord(d.data() as PackagePlan))
      : [],
    settings:
      settingsSnap && settingsSnap.exists()
        ? normalizeFirestoreRecord(settingsSnap.data() as PlatformSettings)
        : null,
    customers: userSnaps
      ? userSnaps.docs.map((d) => normalizeFirestoreRecord(d.data() as UserProfile))
      : [],
    orders: orderSnaps
      ? orderSnaps.docs.map((d) => normalizeFirestoreRecord(d.data() as OrderRecord))
      : [],
    payments: paymentSnaps
      ? paymentSnaps.docs.map((d) => normalizeFirestoreRecord(d.data() as PaymentRecord))
      : [],
    projects: projectSnaps
      ? projectSnaps.docs.map((d) => normalizeFirestoreRecord(d.data() as SurpriseProject))
      : [],
    loadFailed: {
      categories: !catSnaps,
      packages: !pkgSnaps,
      settings: !settingsSnap,
      customers: !userSnaps,
      orders: !orderSnaps,
      payments: !paymentSnaps,
      projects: !projectSnaps,
    },
  };
}

export async function syncFullStoreToFirestore(data: {
  categories: CategoryItem[];
  packages: PackagePlan[];
  settings: PlatformSettings | null;
  customers: UserProfile[];
  orders: OrderRecord[];
  payments: PaymentRecord[];
  projects: SurpriseProject[];
}): Promise<CloudSyncResult> {
  if (!isFirebaseVerifiedAdmin()) {
    return {
      success: false,
      message: `Sign in with verified Google Admin (${ADMIN_OWNER_EMAIL}) to sync directly to Cloud Firestore.`,
    };
  }

  let syncedCount = 0;
  const failedItems: string[] = [];

  const runSync = async (label: string, fn: () => Promise<unknown>) => {
    try {
      await fn();
      syncedCount += 1;
    } catch (err) {
      failedItems.push(label);
      console.warn(`Cloud sync skipped for ${label}:`, err instanceof Error ? err.message : err);
    }
  };

  for (const cat of data.categories.slice(0, 30)) {
    await runSync(`categories/${cat.id}`, () => upsertCategoryToFirestore(cat));
  }
  for (const pkg of data.packages.slice(0, 30)) {
    await runSync(`packages/${pkg.id}`, () => upsertPackageToFirestore(pkg));
  }
  if (data.settings) {
    await runSync('platformSettings/public', () => savePlatformSettingsToFirestore(data.settings!));
  }
  for (const cust of data.customers.slice(0, 50)) {
    await runSync(`users/${cust.uid}`, () => saveUserProfileToFirestore(cust));
  }
  for (const ord of data.orders.slice(0, 50)) {
    await runSync(`orders/${ord.id}`, () => syncOrderToFirestore(ord));
  }
  for (const pay of data.payments.slice(0, 50)) {
    await runSync(`payments/${pay.id}`, () => savePaymentToFirestore(pay));
  }
  for (const proj of data.projects.slice(0, 50)) {
    await runSync(`surpriseProjects/${proj.id}`, () => syncProjectToFirestore(proj));
  }

  if (failedItems.length > 0) {
    const preview = failedItems.slice(0, 3).join(', ');
    const more = failedItems.length > 3 ? ` (+${failedItems.length - 3} more)` : '';
    return {
      success: syncedCount > 0,
      message: `Synced ${syncedCount} records to Cloud Firestore. ${failedItems.length} skipped due to permission or schema issues: ${preview}${more}.`,
    };
  }

  return {
    success: true,
    message: `Synced ${syncedCount} records (catalog, orders, payments, projects & public shares) to Cloud Firestore.`,
  };
}

async function fetchPaginatedDocsReadOnly(
  collectionName: 'publicShares' | 'surpriseProjects' | 'orders' | 'payments' | 'users',
  maxPages = 5,
  pageSize = 100
): Promise<{ docs: RawAuditDoc[]; truncated: boolean; pagesScanned: number }> {
  const { db } = getFirebaseClient();
  if (!db) {
    throw new Error('Firebase Firestore is not initialized.');
  }
  const results: RawAuditDoc[] = [];
  let cursor: DocumentSnapshot | null = null;
  let truncated = false;
  let pagesScanned = 0;

  for (let page = 0; page < maxPages; page += 1) {
    const q: Query = cursor
      ? query(collection(db, collectionName), orderBy(documentId()), startAfter(cursor), limit(pageSize))
      : query(collection(db, collectionName), orderBy(documentId()), limit(pageSize));
    const snap: QuerySnapshot = await getDocsFromServer(q);
    pagesScanned += 1;
    for (const d of snap.docs) {
      results.push({ id: d.id, data: (d.data() || {}) as Record<string, any> });
    }
    if (snap.docs.length < pageSize) {
      truncated = false;
      break;
    }
    cursor = snap.docs[snap.docs.length - 1];
    if (page === maxPages - 1) {
      truncated = true;
    }
  }

  return { docs: results, truncated, pagesScanned };
}

/**
 * Strictly READ-ONLY legacy compatibility & security audit for Super Admins.
 * Enforced server-side by Firestore Security Rules (isAdmin()).
 * Performs zero writes/migrations and returns only counts, document IDs, and issue categories.
 */
export async function runReadOnlyLegacyShareAudit(options?: {
  maxPages?: number;
  pageSize?: number;
}): Promise<LegacyShareAuditReport> {
  if (!isFirebaseVerifiedAdmin()) {
    throw new Error(
      `Sign in with a verified Super Admin Google account (${ADMIN_OWNER_EMAILS.join(' or ')}) to run the read-only Firestore audit.`
    );
  }

  const safeMaxPages = Math.min(Math.max(Math.floor(options?.maxPages ?? 5), 1), 20);
  const safePageSize = Math.min(Math.max(Math.floor(options?.pageSize ?? 100), 10), 200);

  let sharesResult: { docs: RawAuditDoc[]; truncated: boolean; pagesScanned: number };
  let projectsResult: { docs: RawAuditDoc[]; truncated: boolean; pagesScanned: number };
  let ordersResult: { docs: RawAuditDoc[]; truncated: boolean; pagesScanned: number };
  let paymentsResult: { docs: RawAuditDoc[]; truncated: boolean; pagesScanned: number };
  let usersResult: { docs: RawAuditDoc[]; truncated: boolean; pagesScanned: number };
  try {
    [sharesResult, projectsResult, ordersResult, paymentsResult, usersResult] = await Promise.all([
      fetchPaginatedDocsReadOnly('publicShares', safeMaxPages, safePageSize),
      fetchPaginatedDocsReadOnly('surpriseProjects', safeMaxPages, safePageSize),
      fetchPaginatedDocsReadOnly('orders', safeMaxPages, safePageSize),
      fetchPaginatedDocsReadOnly('payments', safeMaxPages, safePageSize),
      fetchPaginatedDocsReadOnly('users', safeMaxPages, safePageSize),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'publicShares|surpriseProjects|orders|payments|users');
  }

  return evaluateLegacyShareAudit({
    publicShares: sharesResult.docs,
    projects: projectsResult.docs,
    orders: ordersResult.docs,
    payments: paymentsResult.docs,
    users: usersResult.docs,
    truncatedPublicShares: sharesResult.truncated,
    truncatedProjects: projectsResult.truncated,
    truncatedOrders: ordersResult.truncated,
    truncatedPayments: paymentsResult.truncated,
    truncatedUsers: usersResult.truncated,
    pagesScannedPublicShares: sharesResult.pagesScanned,
    pagesScannedProjects: projectsResult.pagesScanned,
    pagesScannedOrders: ordersResult.pagesScanned,
    pagesScannedPayments: paymentsResult.pagesScanned,
    pagesScannedUsers: usersResult.pagesScanned,
  });
}

export type AdminUidMigrationResult = UidMigrationEngineResult;

async function queryAllDocsByFieldPaginated(
  collectionName: 'orders' | 'payments' | 'surpriseProjects',
  fieldName: 'customerUid' | 'ownerUid',
  ownerUid: string,
  pageSize = 100,
  maxPages = 50
): Promise<{ docs: MigrationDocRecord[]; truncated: boolean }> {
  const { db } = getFirebaseClient();
  if (!db) throw new Error('Firestore is unavailable.');

  const collected: MigrationDocRecord[] = [];
  let cursor: DocumentSnapshot | null = null;
  let truncated = false;

  for (let page = 0; page < maxPages; page += 1) {
    const q: Query = cursor
      ? query(
          collection(db, collectionName),
          where(fieldName, '==', ownerUid),
          orderBy(documentId()),
          startAfter(cursor),
          limit(pageSize)
        )
      : query(
          collection(db, collectionName),
          where(fieldName, '==', ownerUid),
          orderBy(documentId()),
          limit(pageSize)
        );
    const snap = await getDocsFromServer(q);
    for (const d of snap.docs) {
      collected.push({ id: d.id, data: d.data() as Record<string, unknown> });
    }
    if (snap.docs.length < pageSize) {
      truncated = false;
      break;
    }
    cursor = snap.docs[snap.docs.length - 1];
    if (page === maxPages - 1) {
      truncated = true;
    }
  }

  return { docs: collected, truncated };
}

/**
 * Super Admin assisted UID migration in Cloud Firestore.
 * - Uses deterministic pagination (no silent limit(200) truncation).
 * - Keeps payments/{id} and payments/{id}/proof/latest inside the exact same writeBatch.
 * - Fails closed on any proof read failure, truncation, schema mismatch, or remaining oldUid doc.
 * - Never modifies publicShares/{shareId}, keeping permanent lw_* links 100% intact.
 * - Skips duplicate activityLogs on no-op retries.
 */
export async function migrateCustomerUidInFirestoreAdmin(params: {
  oldUid: string;
  newUid: string;
  verifiedEmail?: string;
  targetProfile?: Partial<UserProfile>;
}): Promise<AdminUidMigrationResult> {
  const { db, auth } = getFirebaseClient();
  if (!db || !isFirebaseVerifiedAdmin() || !auth?.currentUser) {
    throw new Error(
      `Sign in with a verified Super Admin Google account (${ADMIN_OWNER_EMAILS.join(' or ')}) to migrate Firestore UIDs.`
    );
  }

  const adapter: MigrationAdapter = {
    actorUid: auth.currentUser.uid,
    actorEmail: String(auth.currentUser.email || ''),
    async getUserDoc(uid: string) {
      const snap = await getDocFromServer(doc(db, 'users', uid));
      return snap.exists()
        ? { id: snap.id, data: snap.data() as Record<string, unknown> }
        : null;
    },
    queryOrdersByOwner(oldUid: string) {
      return queryAllDocsByFieldPaginated('orders', 'customerUid', oldUid);
    },
    queryPaymentsByOwner(oldUid: string) {
      return queryAllDocsByFieldPaginated('payments', 'customerUid', oldUid);
    },
    queryProjectsByOwner(oldUid: string) {
      return queryAllDocsByFieldPaginated('surpriseProjects', 'ownerUid', oldUid);
    },
    async getPaymentProof(paymentId: string) {
      const snap = await getDocFromServer(doc(db, 'payments', paymentId, 'proof', 'latest'));
      return snap.exists()
        ? { id: snap.id, data: snap.data() as Record<string, unknown> }
        : null;
    },
    isTimestampValue(val: unknown) {
      return val instanceof Timestamp;
    },
    serverTimestampSentinel() {
      return serverTimestamp();
    },
    async commitBatch(ops: MigrationWriteOp[], batchIndex: number) {
      const batch = writeBatch(db);
      for (const op of ops) {
        const ref = doc(db, op.docPath);
        if (op.kind === 'set') {
          batch.set(ref, op.payload);
        } else {
          batch.update(ref, op.payload);
        }
      }
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.WRITE,
          `migration:${params.oldUid}->${params.newUid}:batch${batchIndex}`
        );
      }
    },
    async countRemainingByOwner(oldUid: string) {
      const [ordSnap, paySnap, projSnap] = await Promise.all([
        getDocsFromServer(
          query(collection(db, 'orders'), where('customerUid', '==', oldUid), limit(5))
        ),
        getDocsFromServer(
          query(collection(db, 'payments'), where('customerUid', '==', oldUid), limit(5))
        ),
        getDocsFromServer(
          query(collection(db, 'surpriseProjects'), where('ownerUid', '==', oldUid), limit(5))
        ),
      ]);
      return {
        remainingOrders: ordSnap.size,
        remainingPayments: paySnap.size,
        remainingProjects: projSnap.size,
      };
    },
  };

  return runUidMigrationWithAdapter(adapter, {
    oldUid: params.oldUid,
    newUid: params.newUid,
    verifiedEmail: params.verifiedEmail,
    targetProfile: params.targetProfile,
    maxOpsPerBatch: 350,
  });
}



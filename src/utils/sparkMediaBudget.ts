/**
 * Pure Spark Free-Tier media budget & legacy /api/media/ detection helpers.
 * Safe to import from React, Node/Express, and isolated regression tests.
 * Never rewrites or deletes existing URLs; reports diagnostics only.
 */

export const MAX_INLINE_IMAGE_BYTES = 90 * 1024; // 90 KB binary hard limit per inline image
export const TARGET_INLINE_IMAGE_BYTES = 60 * 1024; // 60 KB binary compression target
export const MAX_INLINE_IMAGE_DATA_URL_CHARS = 123_000; // ~90 KB binary after base64 + data URI header

export const MAX_INLINE_AUDIO_BYTES = 150 * 1024; // Short voice notes only on Spark
export const MAX_INLINE_AUDIO_DATA_URL_CHARS = 205_000;

export const MAX_TOTAL_INLINE_MEDIA_BYTES = 400 * 1024; // 400 KB total inline media budget per project

export const MAX_PROOF_IMAGE_BYTES = 120 * 1024; // 120 KB binary max for private payment proofs
export const MAX_PROOF_DATA_URL_CHARS = 164_000; // ~120 KB binary after base64 + header

export const MAX_FIRESTORE_DOC_SAFETY_BYTES = 900 * 1024; // Stay safely under Firestore's 1 MiB limit

export interface LegacyMediaRef {
  field: string;
  url: string;
}

export interface ProjectMediaBudgetReport {
  ok: boolean;
  totalInlineMediaBytes: number;
  totalDocBytes: number;
  oversizedImages: { field: string; approxBytes: number }[];
  inlineVideos: string[];
  legacyRefs: LegacyMediaRef[];
  warnings: string[];
  errors: string[];
}

export function estimateDataUrlBinaryBytes(dataUrl: string): number {
  if (!dataUrl || !dataUrl.startsWith('data:')) return 0;
  const commaIdx = dataUrl.indexOf(',');
  const payload = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((payload.length * 3) / 4) - padding);
}

export function estimateJsonUtf8Bytes(value: unknown): number {
  const json = JSON.stringify(value ?? {});
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(json).length;
  }
  return json.length;
}

export function isLegacyServerMediaUrl(val: unknown): val is string {
  return typeof val === 'string' && val.startsWith('/api/media/');
}

export function isValidExternalHttpsUrl(val: unknown): boolean {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function detectLegacyServerMediaRefs(config: Record<string, any> | null | undefined): LegacyMediaRef[] {
  if (!config || typeof config !== 'object') return [];
  const refs: LegacyMediaRef[] = [];
  const check = (field: string, val: unknown) => {
    if (isLegacyServerMediaUrl(val)) {
      refs.push({ field, url: val });
    }
  };

  check('musicAudioUrl', config.musicAudioUrl);
  check('introMusicAudioUrl', config.introMusicAudioUrl);
  check('celebrationVideoUrl', config.celebrationVideoUrl);
  check('surpriseBoxMediaUrl', config.surpriseBoxMediaUrl);
  check('experience.voiceNoteUrl', config.experience?.voiceNoteUrl);

  if (Array.isArray(config.polaroids)) {
    config.polaroids.forEach((p: any, i: number) => check(`polaroids[${i}].url`, p?.url));
  }
  if (Array.isArray(config.experience?.storyPages)) {
    config.experience.storyPages.forEach((p: any, i: number) =>
      check(`experience.storyPages[${i}].imageUrl`, p?.imageUrl)
    );
  }
  if (Array.isArray(config.experience?.places)) {
    config.experience.places.forEach((p: any, i: number) =>
      check(`experience.places[${i}].imageUrl`, p?.imageUrl)
    );
  }
  if (Array.isArray(config.experience?.dreams)) {
    config.experience.dreams.forEach((p: any, i: number) =>
      check(`experience.dreams[${i}].imageUrl`, p?.imageUrl)
    );
  }
  if (Array.isArray(config.experience?.journeyTimeline)) {
    config.experience.journeyTimeline.forEach((p: any, i: number) =>
      check(`experience.journeyTimeline[${i}].imageUrl`, p?.imageUrl)
    );
  }
  if (Array.isArray(config.experience?.photoBoothStrips)) {
    config.experience.photoBoothStrips.forEach((p: any, i: number) =>
      check(`experience.photoBoothStrips[${i}].url`, p?.url)
    );
  }
  return refs;
}

export function validateProjectMediaBudget(
  config: Record<string, any> | null | undefined
): ProjectMediaBudgetReport {
  const safe = config && typeof config === 'object' ? config : {};
  let totalInlineMediaBytes = 0;
  const oversizedImages: { field: string; approxBytes: number }[] = [];
  const inlineVideos: string[] = [];
  const warnings: string[] = [];
  const errors: string[] = [];

  const inspectValue = (field: string, val: unknown) => {
    if (typeof val !== 'string' || !val.startsWith('data:')) return;
    const bytes = estimateDataUrlBinaryBytes(val);
    totalInlineMediaBytes += bytes;
    if (val.startsWith('data:video/')) {
      inlineVideos.push(field);
    } else if (val.startsWith('data:image/') && bytes > MAX_INLINE_IMAGE_BYTES) {
      oversizedImages.push({ field, approxBytes: bytes });
    }
  };

  inspectValue('musicAudioUrl', safe.musicAudioUrl);
  inspectValue('introMusicAudioUrl', safe.introMusicAudioUrl);
  inspectValue('celebrationVideoUrl', safe.celebrationVideoUrl);
  inspectValue('surpriseBoxMediaUrl', safe.surpriseBoxMediaUrl);
  inspectValue('experience.voiceNoteUrl', safe.experience?.voiceNoteUrl);

  if (Array.isArray(safe.polaroids)) {
    safe.polaroids.forEach((p: any, i: number) => inspectValue(`polaroids[${i}].url`, p?.url));
  }
  if (Array.isArray(safe.experience?.storyPages)) {
    safe.experience.storyPages.forEach((p: any, i: number) =>
      inspectValue(`experience.storyPages[${i}].imageUrl`, p?.imageUrl)
    );
  }
  if (Array.isArray(safe.experience?.places)) {
    safe.experience.places.forEach((p: any, i: number) =>
      inspectValue(`experience.places[${i}].imageUrl`, p?.imageUrl)
    );
  }
  if (Array.isArray(safe.experience?.dreams)) {
    safe.experience.dreams.forEach((p: any, i: number) =>
      inspectValue(`experience.dreams[${i}].imageUrl`, p?.imageUrl)
    );
  }
  if (Array.isArray(safe.experience?.journeyTimeline)) {
    safe.experience.journeyTimeline.forEach((p: any, i: number) =>
      inspectValue(`experience.journeyTimeline[${i}].imageUrl`, p?.imageUrl)
    );
  }
  if (Array.isArray(safe.experience?.photoBoothStrips)) {
    safe.experience.photoBoothStrips.forEach((p: any, i: number) =>
      inspectValue(`experience.photoBoothStrips[${i}].url`, p?.url)
    );
  }

  const legacyRefs = detectLegacyServerMediaRefs(safe);
  const totalDocBytes = estimateJsonUtf8Bytes(safe);

  if (legacyRefs.length > 0) {
    warnings.push(
      `Contains ${legacyRefs.length} legacy temporary server media link(s) (/api/media/) which may disappear after a server restart. Existing links are preserved and not deleted.`
    );
  }
  if (inlineVideos.length > 0) {
    errors.push(
      `Videos cannot be stored inline in Firestore (${inlineVideos.join(', ')}). Please use an external HTTPS link (e.g., YouTube unlisted or Google Drive).`
    );
  }
  if (oversizedImages.length > 0) {
    warnings.push(
      `${oversizedImages.length} inline photo(s) exceed the ${Math.round(MAX_INLINE_IMAGE_BYTES / 1024)} KB target budget and will be compressed or trimmed to stay reliable on the free plan.`
    );
  }
  if (totalInlineMediaBytes > MAX_TOTAL_INLINE_MEDIA_BYTES) {
    warnings.push(
      `Inline media totals ~${Math.round(totalInlineMediaBytes / 1024)} KB (recommended Spark budget: <= ${Math.round(MAX_TOTAL_INLINE_MEDIA_BYTES / 1024)} KB per project). Consider removing extra photos or using external HTTPS links.`
    );
  }
  if (totalDocBytes > MAX_FIRESTORE_DOC_SAFETY_BYTES) {
    errors.push(
      `Project data is ${Math.round(totalDocBytes / 1024)} KB, exceeding the ${Math.round(MAX_FIRESTORE_DOC_SAFETY_BYTES / 1024)} KB safe document cap (Firestore max is 1 MiB).`
    );
  }

  return {
    ok: errors.length === 0,
    totalInlineMediaBytes,
    totalDocBytes,
    oversizedImages,
    inlineVideos,
    legacyRefs,
    warnings,
    errors,
  };
}

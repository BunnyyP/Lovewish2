import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { MediaLibraryItem } from '../types';
import { compressBase64Image } from '../utils/imageCompressor';
import {
  estimateDataUrlBinaryBytes,
  MAX_INLINE_AUDIO_BYTES,
  MAX_INLINE_IMAGE_BYTES,
  MAX_INLINE_IMAGE_DATA_URL_CHARS,
} from '../utils/sparkMediaBudget';
import { getAdminToken, getCustomerToken } from './apiClient';
import { getFirebaseClient } from './firebaseClient';

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read media file.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Detect media category from filename or MIME type
 */
export function detectMediaType(filename: string, mimeType?: string): 'audio' | 'video' | 'image' {
  const ext = filename.toLowerCase();
  if (
    mimeType?.startsWith('audio/') ||
    ['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac', '.webm'].some((e) => ext.endsWith(e))
  ) {
    return mimeType?.startsWith('video/') ? 'video' : 'audio';
  }
  if (
    mimeType?.startsWith('video/') ||
    ['.mp4', '.webm', '.mov', '.m4v', '.ogv', '.avi', '.mkv'].some((e) => ext.endsWith(e))
  ) {
    return 'video';
  }
  return 'image';
}

function getPreferredAuthToken(): string | null {
  return getCustomerToken() || getAdminToken();
}

async function sourceToBlob(
  source: File | Blob | string,
  mimeType?: string
): Promise<{ blob: Blob; mime: string } | null> {
  if (source instanceof Blob) {
    return {
      blob: source,
      mime: mimeType || source.type || 'application/octet-stream',
    };
  }
  if (typeof source === 'string' && source.startsWith('data:')) {
    const res = await fetch(source);
    const blob = await res.blob();
    return {
      blob,
      mime: mimeType || blob.type || 'application/octet-stream',
    };
  }
  return null;
}

export async function uploadMediaToFirebaseStorage(
  source: File | Blob | string,
  fileName: string,
  mimeType?: string
): Promise<{ url: string; item: MediaLibraryItem; provider: 'firebase' } | null> {
  try {
    const { auth, storage } = getFirebaseClient();
    const uid = auth?.currentUser?.uid;
    if (!storage || !uid) return null;

    const prepared = await sourceToBlob(source, mimeType);
    if (!prepared) return null;

    const safeName = `${Date.now()}_${(fileName || 'media_file').replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const storageRef = ref(storage, `lovewish_media/${uid}/${safeName}`);

    await uploadBytes(storageRef, prepared.blob, {
      contentType: prepared.mime,
      customMetadata: {
        originalName: fileName || safeName,
      },
    });

    const downloadUrl = await getDownloadURL(storageRef);
    const detectedType = detectMediaType(fileName, prepared.mime);
    const item: MediaLibraryItem = {
      id: safeName,
      name: fileName || safeName,
      type: detectedType,
      mimeType: prepared.mime,
      url: downloadUrl,
      size: prepared.blob.size,
      uploadedAt: new Date().toISOString(),
      storageProvider: 'firebase',
    };
    return { url: downloadUrl, item, provider: 'firebase' };
  } catch (err) {
    console.warn('Firebase Storage primary upload fallback notice:', err);
    return null;
  }
}

export async function uploadMediaToServer(
  source: File | Blob | string,
  fileName: string,
  mimeType?: string,
  orderAuth?: { orderId: string; orderAccessToken?: string; purpose?: 'payment_proof' },
  options?: { allowBlobFallback?: boolean; preferInlineImages?: boolean }
): Promise<{ url: string; item?: MediaLibraryItem; provider: 'firebase' | 'firestore' | 'server' | 'local' }> {
  const storageEnabled = import.meta.env.VITE_ENABLE_FIREBASE_STORAGE === 'true';

  // Payment proofs must use the private Firestore subcollection (`payments/{id}/proof/latest`)
  if (orderAuth?.purpose === 'payment_proof') {
    throw new Error(
      'Payment proofs must be saved to private cloud storage (savePaymentProofToFirestore), not temporary server disk.'
    );
  }

  // Firebase Storage is only attempted when explicitly enabled on Blaze tier
  if (!orderAuth && storageEnabled) {
    const fbResult = await uploadMediaToFirebaseStorage(source, fileName, mimeType);
    if (fbResult) return fbResult;
  }

  // On Spark Free tier, keep customization images compact (<= 90 KB binary) inline inside Firestore
  // and refuse ephemeral local disk uploads for videos or large audio files.
  if (!orderAuth && !storageEnabled) {
    if (typeof source === 'string' && (source.startsWith('/api/media/') || source.startsWith('https://') || source.startsWith('default:'))) {
      return { url: source, provider: 'server' };
    }
    const effectiveMime = mimeType || (source instanceof Blob ? source.type : '');
    const detectedType = detectMediaType(fileName, effectiveMime);

    if (detectedType === 'video') {
      throw new Error(
        'Videos cannot be saved permanently on the free plan (server disk clears on restart and videos cannot fit in Firestore). Please paste an external HTTPS video link (YouTube unlisted, Google Drive, or CDN).'
      );
    }

    if (detectedType === 'audio') {
      const sizeBytes =
        source instanceof Blob
          ? source.size
          : typeof source === 'string' && source.startsWith('data:')
          ? estimateDataUrlBinaryBytes(source)
          : 0;
      if (sizeBytes > MAX_INLINE_AUDIO_BYTES) {
        throw new Error(
          `This audio file (${Math.round(sizeBytes / 1024)} KB) is too large for permanent inline storage on the free plan (max ${Math.round(MAX_INLINE_AUDIO_BYTES / 1024)} KB for short voice notes). Please paste an external HTTPS audio link instead.`
        );
      }
      if (source instanceof Blob || (typeof source === 'string' && source.startsWith('data:'))) {
        const audioDataUrl = source instanceof Blob ? await blobToDataUrl(source) : source;
        if (estimateDataUrlBinaryBytes(audioDataUrl) <= MAX_INLINE_AUDIO_BYTES) {
          const item: MediaLibraryItem = {
            id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            name: fileName || 'voice_note.webm',
            type: 'audio',
            mimeType: effectiveMime || 'audio/webm',
            url: audioDataUrl,
            size: estimateDataUrlBinaryBytes(audioDataUrl),
            uploadedAt: new Date().toISOString(),
            storageProvider: 'firestore',
          };
          return { url: audioDataUrl, item, provider: 'firestore' };
        }
      }
    }

    if (detectedType === 'image' && options?.preferInlineImages !== false) {
      const rawDataUrl =
        source instanceof Blob
          ? await blobToDataUrl(source)
          : typeof source === 'string' && source.startsWith('data:image')
          ? source
          : '';
      if (rawDataUrl) {
        let compact = await compressBase64Image(rawDataUrl, 600, 0.66);
        if (compact.length > MAX_INLINE_IMAGE_DATA_URL_CHARS) {
          compact = await compressBase64Image(compact, 460, 0.56);
        }
        if (compact.length > MAX_INLINE_IMAGE_DATA_URL_CHARS) {
          compact = await compressBase64Image(compact, 360, 0.46);
        }
        const approxBytes = estimateDataUrlBinaryBytes(compact);
        if (approxBytes > MAX_INLINE_IMAGE_BYTES) {
          throw new Error(
            `Image could not be compressed under ${Math.round(MAX_INLINE_IMAGE_BYTES / 1024)} KB for free-tier cloud storage. Please pick a smaller image or use an external HTTPS URL.`
          );
        }
        const item: MediaLibraryItem = {
          id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          name: fileName || 'image.jpg',
          type: 'image',
          mimeType: compact.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg',
          url: compact,
          size: approxBytes,
          uploadedAt: new Date().toISOString(),
          storageProvider: 'firestore',
        };
        return { url: compact, item, provider: 'firestore' };
      }
    }
  }

  let base64Payload = '';
  let fileSize = 0;
  let serverErrorMessage = '';

  try {
    if (typeof source === 'string') {
      if (source.startsWith('data:')) {
        base64Payload = source;
      } else if (source.startsWith('/api/media/') || source.startsWith('http') || source.startsWith('default:')) {
        return { url: source, provider: 'server' };
      } else if (source.startsWith('blob:')) {
        throw new Error('Temporary browser preview URL cannot be shared across devices. Please re-upload the file.');
      }
    } else if (source instanceof Blob) {
      fileSize = source.size;
      base64Payload = await blobToDataUrl(source);
    }

    if (base64Payload) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 35000);

      try {
        const effectiveMime = mimeType || (source instanceof Blob ? source.type : 'application/octet-stream');
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'LoveWish-SPA',
        };
        const token = getPreferredAuthToken();
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
        }

        const res = await fetch('/api/upload-media', {
          method: 'POST',
          credentials: 'include',
          headers,
          body: JSON.stringify({
            name: fileName || 'media_file',
            type: effectiveMime,
            data: base64Payload,
            ...(orderAuth || {}),
          }),
          signal: controller.signal,
        });
        clearTimeout(timeoutId);

        if (res.ok) {
          const data = await res.json();
          if (data.success && data.url) {
            const detectedType = detectMediaType(fileName, effectiveMime);
            const item: MediaLibraryItem = {
              id: data.filename || `media_${Date.now()}`,
              name: fileName,
              type: detectedType,
              mimeType: effectiveMime,
              url: data.url,
              size: data.size || fileSize,
              uploadedAt: new Date().toISOString(),
              storageProvider: 'server',
            };
            return { url: data.url, item, provider: 'server' };
          }
        } else {
          const errJson = await res.json().catch(() => ({}));
          serverErrorMessage = String(errJson?.error || `Upload error (${res.status})`);
        }
      } catch (fetchErr: any) {
        clearTimeout(timeoutId);
        serverErrorMessage = String(fetchErr?.message || 'Upload request timed out.');
        console.warn('Upload to /api/upload-media notice:', serverErrorMessage);
      }
    }
  } catch (err: any) {
    serverErrorMessage = String(err?.message || serverErrorMessage || 'Upload failed.');
    console.warn('Upload media notice:', serverErrorMessage);
  }

  if (typeof source === 'string' && source.startsWith('data:')) {
    if (source.startsWith('data:image')) {
      const compact = await compressBase64Image(source, 720, 0.7);
      return { url: compact, provider: 'local' };
    }
    return { url: source, provider: 'local' };
  }

  if (source instanceof Blob && !orderAuth) {
    const effectiveMime = mimeType || source.type || '';
    const detectedType = detectMediaType(fileName, effectiveMime);
    if (detectedType === 'image' && base64Payload.startsWith('data:image')) {
      const compact = await compressBase64Image(base64Payload, 720, 0.7);
      return { url: compact, provider: 'local' };
    }
    if (detectedType === 'audio' && source.size <= 550 * 1024 && base64Payload.startsWith('data:')) {
      return { url: base64Payload, provider: 'local' };
    }
    if (options?.allowBlobFallback) {
      const localUrl = URL.createObjectURL(source);
      return { url: localUrl, provider: 'local' };
    }
  }

  throw new Error(
    serverErrorMessage ||
      'Could not upload media to cloud storage. Please check your connection or use a smaller file.'
  );
}

export async function fetchMediaListFromServer(): Promise<MediaLibraryItem[]> {
  try {
    const token = getPreferredAuthToken();
    const headers: Record<string, string> = {
      'X-Requested-With': 'LoveWish-SPA',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    const res = await fetch('/api/media-list', {
      credentials: 'include',
      headers,
    });
    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.files)) {
        return data.files as MediaLibraryItem[];
      }
    }
  } catch (err) {
    console.warn('Failed to fetch media list from server:', err);
  }
  return [];
}

export async function deleteMediaFromServer(filename: string): Promise<boolean> {
  try {
    const token = getPreferredAuthToken();
    const headers: Record<string, string> = {
      'X-Requested-With': 'LoveWish-SPA',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    const res = await fetch(`/api/media/${encodeURIComponent(filename)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers,
    });
    if (res.ok) {
      const data = await res.json();
      return Boolean(data.success);
    }
  } catch (err) {
    console.warn('Failed to delete media file from server:', err);
  }
  return false;
}

export const uploadMediaToCloudStorage = uploadMediaToServer;

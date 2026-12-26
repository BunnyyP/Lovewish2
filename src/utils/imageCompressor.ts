import {
  MAX_QR_BINARY_BYTES,
  MAX_QR_DATA_URL_CHARS,
  DURABLE_QR_DATA_URL_REGEX,
  isDurableDataQrUrl,
  validateQrUploadFileMeta,
} from './upiQrValidation';
import { estimateDataUrlBinaryBytes } from './sparkMediaBudget';

/**
 * Compresses base64 data URLs so they stay small (<50KB) and safely fit
 * inside Firestore's 1MB document limit.
 */
export async function compressBase64Image(dataUrl: string, maxDimension = 640, quality = 0.65): Promise<string> {
  if (!dataUrl || !dataUrl.startsWith('data:image')) {
    return dataUrl;
  }

  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          let { width, height } = img;
          if (width > maxDimension || height > maxDimension) {
            if (width > height) {
              height = Math.round((height * maxDimension) / width);
              width = maxDimension;
            } else {
              width = Math.round((width * maxDimension) / height);
              height = maxDimension;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(dataUrl);
            return;
          }

          ctx.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL('image/jpeg', quality);
          resolve(compressed);
        } catch {
          resolve(dataUrl);
        }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    } catch {
      resolve(dataUrl);
    }
  });
}


/**
 * Compresses an uploaded merchant UPI QR image into a crisp, durable raster
 * data URL strictly as data:image/png;base64,... or data:image/jpeg;base64,...
 * within the 90 KB binary (92,160 bytes / 123,000 chars) Spark Free-Tier cap.
 * Rejects SVG/HTML/non-image files.
 */
export async function compressQrImageToDataUrl(
  file: File
): Promise<{ dataUrl: string; mimeType: 'image/png' | 'image/jpeg'; sizeBytes: number }> {
  const metaCheck = validateQrUploadFileMeta(file.type, file.size);
  if (!metaCheck.ok) {
    throw new Error(metaCheck.error || 'Please upload a PNG, JPG, or WebP QR code image.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected QR image file.'));
    reader.readAsDataURL(file);
  });

  if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(rawDataUrl)) {
    throw new Error('Selected file is not a valid PNG, JPG, or WebP image.');
  }

  // Already a compact, durable PNG or JPEG strictly <= 90 KB binary? Keep original lossless bytes.
  if (isDurableDataQrUrl(rawDataUrl)) {
    const binaryBytes = estimateDataUrlBinaryBytes(rawDataUrl);
    return {
      dataUrl: rawDataUrl,
      mimeType: rawDataUrl.startsWith('data:image/png;') ? 'image/png' : 'image/jpeg',
      sizeBytes: binaryBytes,
    };
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode the selected QR image. Please try another file.'));
    el.src = rawDataUrl;
  });

  // Try lossless PNG first when compact, then crisp JPEG with white quiet-zone backing
  const attempts: Array<{ maxDim: number; format: 'image/png' | 'image/jpeg'; quality: number }> = [
    { maxDim: 520, format: 'image/png', quality: 1 },
    { maxDim: 520, format: 'image/jpeg', quality: 0.88 },
    { maxDim: 440, format: 'image/jpeg', quality: 0.84 },
    { maxDim: 380, format: 'image/jpeg', quality: 0.76 },
    { maxDim: 320, format: 'image/jpeg', quality: 0.68 },
    { maxDim: 280, format: 'image/jpeg', quality: 0.60 },
  ];

  for (const attempt of attempts) {
    let { width, height } = img;
    if (width > attempt.maxDim || height > attempt.maxDim) {
      if (width > height) {
        height = Math.max(1, Math.round((height * attempt.maxDim) / width));
        width = attempt.maxDim;
      } else {
        width = Math.max(1, Math.round((width * attempt.maxDim) / height));
        height = attempt.maxDim;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    // White quiet-zone backing guarantees transparent PNG QRs stay scannable on JPEG
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = attempt.format !== 'image/png';
    ctx.drawImage(img, 0, 0, width, height);

    const candidate = canvas.toDataURL(attempt.format, attempt.quality);
    const bytes = estimateDataUrlBinaryBytes(candidate);
    if (
      candidate.length <= MAX_QR_DATA_URL_CHARS &&
      DURABLE_QR_DATA_URL_REGEX.test(candidate) &&
      bytes > 0 &&
      bytes <= MAX_QR_BINARY_BYTES
    ) {
      return {
        dataUrl: candidate,
        mimeType: candidate.startsWith('data:image/png;') ? 'image/png' : 'image/jpeg',
        sizeBytes: bytes,
      };
    }
  }

  throw new Error(
    'Could not compress this QR image within the 90 KB limit. Please upload a cropped square PNG or JPG QR image.'
  );
}

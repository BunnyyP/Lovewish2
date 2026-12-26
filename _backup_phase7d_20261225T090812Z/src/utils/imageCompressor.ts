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

const ALLOWED_QR_INPUT_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_QR_INPUT_BYTES = 10 * 1024 * 1024;
const MAX_QR_DATA_URL_CHARS = 220_000;

/**
 * Compresses an uploaded merchant UPI QR image into a crisp, durable raster
 * data URL (PNG/WebP/JPEG) strictly under Firestore document & security-rule limits.
 * Rejects SVG/HTML/non-image files.
 */
export async function compressQrImageToDataUrl(
  file: File
): Promise<{ dataUrl: string; mimeType: 'image/png' | 'image/jpeg' | 'image/webp'; sizeBytes: number }> {
  const mime = String(file.type || '').toLowerCase();
  if (!ALLOWED_QR_INPUT_MIMES.has(mime)) {
    throw new Error('Please upload a PNG, JPG, or WebP QR code image (SVG files are not allowed).');
  }
  if (file.size <= 0 || file.size > MAX_QR_INPUT_BYTES) {
    throw new Error('QR image must be between 1 byte and 10 MB.');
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

  // Already very compact and scannable? Keep original lossless bytes.
  if (rawDataUrl.length <= 120_000) {
    return {
      dataUrl: rawDataUrl,
      mimeType: mime as 'image/png' | 'image/jpeg' | 'image/webp',
      sizeBytes: file.size,
    };
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode the selected QR image. Please try another file.'));
    el.src = rawDataUrl;
  });

  // Try progressively smaller dimensions & qualities, preserving crisp white background for scanners
  const attempts: Array<{ maxDim: number; format: 'image/webp' | 'image/jpeg' | 'image/png'; quality: number }> = [
    { maxDim: 520, format: 'image/webp', quality: 0.88 },
    { maxDim: 440, format: 'image/webp', quality: 0.82 },
    { maxDim: 440, format: 'image/jpeg', quality: 0.86 },
    { maxDim: 380, format: 'image/jpeg', quality: 0.78 },
    { maxDim: 320, format: 'image/jpeg', quality: 0.72 },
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
    // White quiet-zone backing guarantees transparent PNG QRs stay scannable on JPEG/WebP
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(img, 0, 0, width, height);

    const candidate = canvas.toDataURL(attempt.format, attempt.quality);
    if (
      candidate.length <= MAX_QR_DATA_URL_CHARS &&
      /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(candidate)
    ) {
      const detectedMime = candidate.startsWith('data:image/webp;')
        ? 'image/webp'
        : candidate.startsWith('data:image/jpeg;')
        ? 'image/jpeg'
        : 'image/png';
      return {
        dataUrl: candidate,
        mimeType: detectedMime,
        sizeBytes: Math.round((candidate.length * 3) / 4),
      };
    }
  }

  throw new Error('Could not compress this QR image small enough for cloud storage. Please upload a cropped square QR image.');
}


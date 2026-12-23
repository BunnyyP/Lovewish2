export function normalizePhoneDigits(value: string): string {
  return String(value || '').replace(/\D+/g, '');
}

export function isValidPhone(value: string): boolean {
  const digits = normalizePhoneDigits(value);
  return digits.length >= 8 && digits.length <= 15;
}

export function isValidEmail(value: string): boolean {
  const trimmed = String(value || '').trim();
  if (!trimmed) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

export function isValidUpiId(value: string): boolean {
  const trimmed = String(value || '').trim();
  return /^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(trimmed);
}

export function isValidMediaUrl(value: string): boolean {
  const trimmed = String(value || '').trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:') || trimmed.startsWith('/')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export interface FileValidationResult {
  valid: boolean;
  error?: string;
}

export function validateFileUpload(
  file: File,
  options: {
    accept?: 'image' | 'audio' | 'video' | 'media';
    maxBytes?: number;
  } = {}
): FileValidationResult {
  const maxBytes = options.maxBytes ?? 45 * 1024 * 1024;
  const accept = options.accept ?? 'image';

  if (!file) {
    return { valid: false, error: 'No file selected.' };
  }

  if (file.size === 0) {
    return { valid: false, error: 'The selected file is empty.' };
  }

  if (file.size > maxBytes) {
    const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    return { valid: false, error: `File is too large. Maximum allowed size is ${maxMb} MB.` };
  }

  const mime = (file.type || '').toLowerCase();
  const ext = (file.name.split('.').pop() || '').toLowerCase();

  if (accept === 'image') {
    const okMime = mime.startsWith('image/');
    const okExt = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'heic', 'heif', 'bmp'].includes(ext);
    if (!okMime && !okExt) {
      return { valid: false, error: 'Please select a valid image file (JPG, PNG, WebP, or GIF).' };
    }
  } else if (accept === 'audio') {
    const okMime = mime.startsWith('audio/');
    const okExt = ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'webm', 'flac'].includes(ext);
    if (!okMime && !okExt) {
      return { valid: false, error: 'Please select a valid audio file (MP3, WAV, M4A, or OGG).' };
    }
  } else if (accept === 'video') {
    const okMime = mime.startsWith('video/');
    const okExt = ['mp4', 'webm', 'mov', 'm4v', 'ogv'].includes(ext);
    if (!okMime && !okExt) {
      return { valid: false, error: 'Please select a valid video file (MP4, WebM, or MOV).' };
    }
  } else if (accept === 'media') {
    const okMime = mime.startsWith('image/') || mime.startsWith('audio/') || mime.startsWith('video/');
    const okExt = [
      'jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'heic', 'heif',
      'mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac',
      'mp4', 'webm', 'mov', 'm4v', 'ogv',
    ].includes(ext);
    if (!okMime && !okExt) {
      return { valid: false, error: 'Please select a valid image, audio, or video file.' };
    }
  }

  return { valid: true };
}

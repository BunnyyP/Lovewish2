import { useEffect, useRef, useState } from 'react';
import { Camera, Download, Sparkles, UploadCloud, Video, RefreshCw } from 'lucide-react';
import { BirthdayConfig } from '../types';
import { getThemeStyles } from '../utils/themeStyles';
import { sound } from '../utils/audio';
import { fireHeartConfetti } from '../utils/confetti';
import { validateFileUpload } from '../utils/validation';

interface PhotoBoothModeProps {
  config: BirthdayConfig;
  onSavePhotoBoothStrip?: (strip: { id: string; url: string; caption: string; createdAt: string }) => void;
  readOnlyRecipient?: boolean;
}

export function PhotoBoothMode({
  config,
  onSavePhotoBoothStrip,
  readOnlyRecipient = false,
}: PhotoBoothModeProps) {
  const themeStyles = getThemeStyles(config.theme);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [countdown, setCountdown] = useState<number | null>(null);
  const [composing, setComposing] = useState(false);
  const [frames, setFrames] = useState<string[]>(() =>
    config.polaroids.slice(0, 4).map((p) => p.url).filter(Boolean)
  );
  const [stripCaption, setStripCaption] = useState(
    `${config.recipientName} & ${config.senderName} • Forever`
  );
  const [stripPreviewUrl, setStripPreviewUrl] = useState<string | null>(null);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, []);

  const startCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is not supported in this browser. Upload 4 photos below instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setCameraError('Camera unavailable or permission denied. You can still upload 4 photos below!');
    }
  };

  const captureSingleFrame = () => {
    const vid = videoRef.current;
    if (!vid) return;
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    sound.playCameraClick();
    setFrames((prev) => [dataUrl, ...prev].slice(0, 4));
  };

  const handleTimerSnap = () => {
    if (!cameraActive || countdown !== null) return;
    setCountdown(3);
    let c = 3;
    if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    countdownTimerRef.current = window.setInterval(() => {
      c -= 1;
      if (c <= 0) {
        if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = null;
        setCountdown(null);
        captureSingleFrame();
      } else {
        setCountdown(c);
      }
    }, 850);
  };

  const generateStrip = async () => {
    if (composing) return;
    const validFrames = frames.filter(Boolean);
    if (validFrames.length === 0) {
      setCameraError('Please capture or upload at least 1 photo before composing a strip.');
      return;
    }
    setCameraError('');
    setComposing(true);
    try {
      const width = 420;
      const frameH = 260;
      const pad = 22;
      const footerH = 84;
      const count = Math.min(4, validFrames.length);
      const height = pad + count * (frameH + 14) + footerH;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = themeStyles.isDark ? '#18101c' : '#fff8fa';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = themeStyles.isDark ? '#fb7185' : '#fda4af';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, width - 16, height - 16);

    for (let i = 0; i < count; i++) {
      const y = pad + i * (frameH + 14);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise<void>((resolve) => {
        img.onload = () => resolve();
        img.onerror = () => resolve();
        img.src = validFrames[i];
      });
      if (img.naturalWidth > 0) {
        ctx.drawImage(img, pad, y, width - pad * 2, frameH);
      } else {
        ctx.fillStyle = '#fecdd3';
        ctx.fillRect(pad, y, width - pad * 2, frameH);
      }
    }

    ctx.fillStyle = themeStyles.isDark ? '#ffe4e6' : '#881337';
    ctx.font = 'bold 20px "Playfair Display", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(stripCaption.trim() || `${config.recipientName} & ${config.senderName}`, width / 2, height - 42);
    ctx.font = '12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`Crafted on LoveWish • ${new Date().toLocaleDateString()}`, width / 2, height - 20);

    const out = canvas.toDataURL('image/png');
    setStripPreviewUrl(out);
    sound.playCelebrationPop();
    fireHeartConfetti();
    if (!readOnlyRecipient && onSavePhotoBoothStrip) {
      onSavePhotoBoothStrip({
        id: `strip_${Date.now()}`,
        url: out,
        caption: stripCaption.trim() || `${config.recipientName} & ${config.senderName}`,
        createdAt: new Date().toISOString(),
      });
    }
    } finally {
      setComposing(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className={`${themeStyles.cardBg} border ${themeStyles.cardBorder} ${themeStyles.cardRadiusClass} p-6 space-y-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-left">
            <h3 className={`text-xl sm:text-2xl font-bold ${themeStyles.displayFontClass} ${themeStyles.cardTitleColor}`}>
              Romantic Photo Booth Studio
            </h3>
            <p className={`text-xs ${themeStyles.cardMutedColor}`}>
              Snap 4 frames with your camera or upload favorite shots to compose a keepsake strip.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {!cameraActive ? (
              <button
                type="button"
                onClick={startCamera}
                className={`inline-flex items-center gap-1.5 px-4 py-2 ${themeStyles.buttonShapeClass} bg-gradient-to-r ${themeStyles.accentBtnGradient} text-white text-xs font-semibold cursor-pointer min-h-[42px]`}
              >
                <Video className="w-4 h-4" /> Start Camera
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleTimerSnap}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 ${themeStyles.buttonShapeClass} bg-gradient-to-r ${themeStyles.accentBtnGradient} text-white text-xs font-semibold cursor-pointer min-h-[42px]`}
                >
                  <Camera className="w-4 h-4" /> {countdown ? `Smile (${countdown})...` : 'Snap (3s)'}
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  className={`px-3 py-2 ${themeStyles.buttonShapeClass} border ${themeStyles.cardBorder} text-xs font-semibold cursor-pointer min-h-[42px]`}
                >
                  Close Camera
                </button>
              </>
            )}
          </div>
        </div>

        {cameraError && <p className="text-xs text-rose-500 text-left">{cameraError}</p>}

        {cameraActive && (
          <div className="relative max-w-md mx-auto rounded-2xl overflow-hidden border-2 border-rose-400/50 bg-black">
            <video ref={videoRef} playsInline muted className="w-full h-64 object-cover scale-x-[-1]" />
            {countdown !== null && (
              <div className="absolute inset-0 bg-black/45 flex items-center justify-center text-white text-6xl font-bold">
                {countdown}
              </div>
            )}
          </div>
        )}

        {/* Frame Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[0, 1, 2, 3].map((slot) => (
            <div key={slot} className={`aspect-[4/3] rounded-xl overflow-hidden border ${themeStyles.cardBorder} relative bg-stone-900/20 flex items-center justify-center`}>
              {frames[slot] ? (
                <img loading="lazy" decoding="async" src={frames[slot]} alt={`Frame ${slot + 1}`} className="w-full h-full object-cover" />
              ) : (
                <span className="text-xs opacity-60">Slot {slot + 1}</span>
              )}
              <label className="absolute bottom-1.5 right-1.5 px-2 py-1 rounded-lg bg-black/65 text-white text-[10px] font-semibold cursor-pointer inline-flex items-center gap-1">
                <UploadCloud className="w-3 h-3" />
                <span>Set</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.currentTarget.value = '';
                    if (!f) return;
                    const validation = validateFileUpload(f, { accept: 'image', maxBytes: 15 * 1024 * 1024 });
                    if (!validation.valid) {
                      setCameraError(validation.error || 'Invalid image file.');
                      return;
                    }
                    setCameraError('');
                    const r = new FileReader();
                    r.onerror = () => setCameraError('Could not read selected image file.');
                    r.onload = () => {
                      const next = [...frames];
                      next[slot] = r.result as string;
                      setFrames(next);
                    };
                    r.readAsDataURL(f);
                  }}
                />
              </label>
            </div>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-center">
          <input
            type="text"
            value={stripCaption}
            onChange={(e) => setStripCaption(e.target.value)}
            placeholder="Photo strip caption..."
            className={`flex-1 w-full px-4 py-2.5 rounded-xl border ${themeStyles.cardBorder} bg-white/80 dark:bg-stone-900 text-stone-900 dark:text-stone-100 text-sm`}
          />
          <button
            type="button"
            disabled={composing}
            onClick={generateStrip}
            className={`inline-flex items-center gap-2 px-5 py-2.5 ${themeStyles.buttonShapeClass} bg-gradient-to-r ${themeStyles.accentBtnGradient} text-white text-sm font-semibold shadow-md cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed min-h-[44px] shrink-0`}
          >
            <Sparkles className="w-4 h-4" /> {composing ? 'Composing...' : 'Compose Photo Strip'}
          </button>
          <button
            type="button"
            onClick={() => {
              setFrames(config.polaroids.slice(0, 4).map((p) => p.url).filter(Boolean));
              setStripPreviewUrl(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2.5 ${themeStyles.buttonShapeClass} border ${themeStyles.cardBorder} text-xs font-semibold cursor-pointer min-h-[44px]`}
          >
            <RefreshCw className="w-3.5 h-3.5" /> Use Memories
          </button>
        </div>

        {stripPreviewUrl && (
          <div className="pt-4 flex flex-col items-center gap-3">
            <img
              loading="lazy"
              decoding="async"
              src={stripPreviewUrl}
              alt="Composed LoveWish Photo Strip"
              className="max-w-[260px] rounded-xl shadow-2xl border border-rose-300"
            />
            <a
              href={stripPreviewUrl}
              download={`lovewish_photobooth_${Date.now()}.png`}
              className={`inline-flex items-center gap-2 px-5 py-2.5 ${themeStyles.buttonShapeClass} bg-gradient-to-r ${themeStyles.accentBtnGradient} text-white text-xs font-semibold shadow-md`}
            >
              <Download className="w-4 h-4" /> Download Keepsake Strip
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

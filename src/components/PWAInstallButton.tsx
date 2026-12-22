import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, MoreVertical, Smartphone, X, CheckCircle2 } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'navbar' | 'hero' | 'compact' | 'menu';
  className?: string;
}

export function PWAInstallButton({
  variant = 'navbar',
  className = '',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuideModal(true);
      }
      return;
    }
    setShowGuideModal(true);
  };

  const buttonClasses =
    variant === 'hero'
      ? 'inline-flex items-center gap-2 px-5 py-3.5 rounded-xl border border-amber-200/35 bg-white/10 hover:bg-white/20 backdrop-blur-md text-amber-50 text-sm font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0'
      : variant === 'compact'
        ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-900 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0'
        : variant === 'menu'
          ? 'w-full text-left min-h-[44px] flex items-center gap-2 px-2 hover:bg-rose-50/70 rounded-lg text-sm font-medium text-[#2B0D18] transition-colors cursor-pointer'
          : 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200/80 bg-rose-50/90 hover:bg-rose-100 text-rose-900 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`${buttonClasses} ${className}`}
        title="Install LoveWish as an app on your phone"
      >
        <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
        <span>
          Install<span className={variant === 'compact' ? 'hidden sm:inline' : ''}> App</span>
        </span>
      </button>

      {showGuideModal &&
        typeof document !== 'undefined' &&
        createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          onClick={() => setShowGuideModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-rose-200/30 bg-[#1B0B13] text-stone-100 p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-rose-600 to-amber-500 p-0.5 shrink-0">
                  <img
                    loading="lazy"
                    decoding="async"
                    src="/pwa-192x192.png"
                    alt="LoveWish App Icon"
                    className="w-full h-full rounded-[10px] object-cover"
                  />
                </div>
                <div>
                  <h3 className="font-serif-romantic text-xl font-bold text-white">
                    Install LoveWish App
                  </h3>
                  <p className="text-xs text-rose-200/80">
                    Launch directly from your phone home screen
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Close install instructions"
                className="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-3 rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-stone-200">
                <div className="font-semibold text-amber-200 flex items-center gap-2">
                  <Smartphone className="w-4 h-4" />
                  <span>iPhone / iPad (Safari)</span>
                </div>
                <ol className="space-y-2 text-xs sm:text-sm text-stone-300 list-decimal list-inside">
                  <li>
                    Tap the <strong className="text-white inline-flex items-center gap-1"><Share className="w-3.5 h-3.5 inline" /> Share</strong> button in Safari&apos;s toolbar.
                  </li>
                  <li>
                    Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.
                  </li>
                  <li>
                    Tap <strong className="text-white">Add</strong> in the top-right corner.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-3 rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-stone-200">
                <div className="font-semibold text-amber-200 flex items-center gap-2">
                  <Smartphone className="w-4 h-4" />
                  <span>{isAndroid ? 'Android Chrome Install' : 'Chrome / Edge Install'}</span>
                </div>
                <ol className="space-y-2 text-xs sm:text-sm text-stone-300 list-decimal list-inside">
                  <li>
                    Tap the browser menu icon{' '}
                    <strong className="text-white inline-flex items-center gap-0.5">
                      <MoreVertical className="w-3.5 h-3.5 inline" />
                    </strong>{' '}
                    at the top-right of Chrome.
                  </li>
                  <li>
                    Tap <strong className="text-white">Install app</strong> or{' '}
                    <strong className="text-white">Add to Home screen</strong>.
                  </li>
                  <li>
                    Confirm <strong className="text-white">Install</strong> — the LoveWish icon will appear on your home screen.
                  </li>
                </ol>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-1.5 text-xs text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Fast full-screen app mode</span>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

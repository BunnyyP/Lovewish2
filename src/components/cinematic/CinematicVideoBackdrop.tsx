import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CanonicalOccasionSlug } from '../../types';
import { getCategoryCoverImage } from '../../utils/defaultAssets';

export const CATEGORY_CINEMATIC_VIDEOS: Record<CanonicalOccasionSlug, string> = {
  birthday: '/videos/birthday-celebration.mp4',
  valentine: '/videos/valentine-romance.mp4',
  'marriage-anniversary': '/videos/anniversary-forever.mp4',
  proposal: '/videos/proposal-starlight.mp4',
};

const RAIN_DROPS = [
  { left: '12%', delay: '0s', duration: '4.4s', height: '72px' },
  { left: '28%', delay: '1.3s', duration: '5.1s', height: '58px' },
  { left: '47%', delay: '0.6s', duration: '4.6s', height: '84px' },
  { left: '66%', delay: '2.1s', duration: '5.3s', height: '64px' },
  { left: '83%', delay: '0.9s', duration: '4.9s', height: '76px' },
] as const;

export interface CinematicVideoBackdropProps {
  category: CanonicalOccasionSlug;
  customVideoUrl?: string;
  posterUrl?: string;
  enabled?: boolean;
  position?: 'fixed' | 'absolute';
  intensity?: 'soft' | 'rich';
  className?: string;
}

function resolveVideoSrc(category: CanonicalOccasionSlug, customVideoUrl?: string): string {
  const trimmed = customVideoUrl?.trim();
  if (
    trimmed &&
    (trimmed.startsWith('http://') ||
      trimmed.startsWith('https://') ||
      trimmed.startsWith('/videos/') ||
      trimmed.startsWith('/api/media/') ||
      trimmed.startsWith('blob:'))
  ) {
    return trimmed;
  }
  return CATEGORY_CINEMATIC_VIDEOS[category] || CATEGORY_CINEMATIC_VIDEOS.valentine;
}

export const CinematicVideoBackdrop: React.FC<CinematicVideoBackdropProps> = ({
  category,
  customVideoUrl,
  posterUrl,
  enabled = true,
  position = 'fixed',
  intensity = 'soft',
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const parallaxRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoFailed, setVideoFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const src = useMemo(() => resolveVideoSrc(category, customVideoUrl), [category, customVideoUrl]);
  const poster = useMemo(() => posterUrl || getCategoryCoverImage(category), [posterUrl, category]);

  useEffect(() => {
    setVideoFailed(false);
  }, [src]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (ev: MediaQueryListEvent) => setReducedMotion(ev.matches);
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, []);

  // Slow-motion playback + automatic pause when offscreen or tab hidden
  useEffect(() => {
    if (!enabled || videoFailed) return;
    const video = videoRef.current;
    if (!video) return;

    const targetRate = category === 'valentine' || category === 'marriage-anniversary' ? 0.74 : 0.82;
    try {
      video.defaultPlaybackRate = targetRate;
      video.playbackRate = targetRate;
    } catch {}

    let isVisible = true;
    const syncPlayState = () => {
      if (!video) return;
      if (reducedMotion || document.hidden || !isVisible) {
        video.pause();
      } else {
        try {
          video.playbackRate = targetRate;
        } catch {}
        video.play().catch(() => {});
      }
    };

    const observer =
      typeof IntersectionObserver !== 'undefined' && containerRef.current
        ? new IntersectionObserver(
            (entries) => {
              isVisible = entries[0]?.isIntersecting ?? true;
              syncPlayState();
            },
            { threshold: 0.05 }
          )
        : null;

    if (observer && containerRef.current) {
      observer.observe(containerRef.current);
    }
    document.addEventListener('visibilitychange', syncPlayState);
    syncPlayState();

    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', syncPlayState);
    };
  }, [enabled, videoFailed, category, reducedMotion, src]);

  // Subtle GPU-composited pointer parallax (desktop/pointer devices, zero React re-renders)
  useEffect(() => {
    if (!enabled || reducedMotion) {
      if (parallaxRef.current) {
        parallaxRef.current.style.transform = 'none';
      }
      return;
    }
    let raf = 0;
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 14;
      const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 10;
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (parallaxRef.current) {
          parallaxRef.current.style.transform = `translate3d(${(-nx).toFixed(1)}px, ${(-ny).toFixed(1)}px, 0) scale(1.06)`;
        }
      });
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [enabled, reducedMotion]);

  const isDarkTheme = category === 'proposal';
  const mediaOpacityClass =
    intensity === 'rich'
      ? isDarkTheme
        ? 'opacity-45'
        : 'opacity-28'
      : isDarkTheme
      ? 'opacity-36'
      : 'opacity-22';

  if (!enabled) return null;

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`${position} inset-0 z-0 overflow-hidden pointer-events-none select-none ${className}`}
    >
      {/* LAYER 1: Live Muted Cinematic Video Loop (with graceful Ken Burns poster fallback) */}
      <div
        ref={parallaxRef}
        className="absolute inset-[-3%] transition-transform duration-500 ease-out will-change-transform"
        style={{
          transform: reducedMotion ? 'none' : 'translate3d(0px, 0px, 0) scale(1.06)',
        }}
      >
        {!videoFailed ? (
          <video
            ref={videoRef}
            key={src}
            src={src}
            poster={poster}
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            onError={() => setVideoFailed(true)}
            className={`w-full h-full object-cover transition-opacity duration-700 ${mediaOpacityClass}`}
          />
        ) : (
          <img
            src={poster}
            alt=""
            decoding="async"
            className={`w-full h-full object-cover lw-kenburns-slow ${mediaOpacityClass}`}
          />
        )}
      </div>

      {/* LAYER 2: Category-Specific Atmospheric Lighting & Environmental Overlay */}
      {category === 'birthday' && (
        <>
          <div
            className="absolute -top-24 -left-16 w-[44vw] h-[55vh] rounded-full blur-3xl lw-sunray-shimmer"
            style={{
              background:
                'radial-gradient(circle, rgba(251,146,184,0.34) 0%, rgba(253,186,116,0.16) 55%, transparent 78%)',
            }}
          />
          <div
            className="absolute bottom-[-10%] right-[-6%] w-[42vw] h-[48vh] rounded-full blur-3xl lw-aurora-drift"
            style={{
              background:
                'radial-gradient(circle, rgba(251,191,36,0.22) 0%, rgba(244,63,94,0.12) 55%, transparent 78%)',
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(255,248,243,0.72) 0%, rgba(255,248,243,0.52) 48%, rgba(255,243,238,0.78) 100%)',
            }}
          />
        </>
      )}

      {category === 'valentine' && (
        <>
          {/* Warm candlelit rose glow */}
          <div
            className="absolute top-[8%] left-[12%] w-[46vw] h-[52vh] rounded-full blur-3xl lw-aurora-drift"
            style={{
              background:
                'radial-gradient(circle, rgba(190,18,60,0.18) 0%, rgba(225,29,72,0.08) 58%, transparent 80%)',
            }}
          />
          {/* Subtle atmospheric rain-on-glass highlight streaks */}
          {!reducedMotion && (
            <div className="absolute inset-0 overflow-hidden opacity-45">
              {RAIN_DROPS.map((drop, idx) => (
                <span
                  key={idx}
                  className="lw-rain-streak absolute top-0 w-[1.5px] rounded-full"
                  style={{
                    left: drop.left,
                    height: drop.height,
                    animationDelay: drop.delay,
                    animationDuration: drop.duration,
                    background:
                      'linear-gradient(to bottom, transparent, rgba(255,255,255,0.65), rgba(244,63,94,0.22), transparent)',
                  }}
                />
              ))}
            </div>
          )}
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(250,246,240,0.72) 0%, rgba(250,246,240,0.54) 50%, rgba(246,238,231,0.78) 100%)',
            }}
          />
        </>
      )}

      {category === 'marriage-anniversary' && (
        <>
          {/* Warm champagne-gold heirloom light shafts */}
          <div
            className="absolute -top-24 right-[4%] w-[48vw] h-[72vh] blur-2xl lw-sunray-shimmer"
            style={{
              background:
                'linear-gradient(135deg, rgba(212,175,55,0.28) 0%, rgba(242,216,145,0.16) 52%, transparent 82%)',
            }}
          />
          <div
            className="absolute bottom-[-10%] left-[2%] w-[44vw] h-[48vh] rounded-full blur-3xl lw-aurora-drift"
            style={{
              background:
                'radial-gradient(circle, rgba(196,154,69,0.20) 0%, rgba(244,228,195,0.14) 60%, transparent 80%)',
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(250,245,235,0.74) 0%, rgba(250,244,232,0.56) 50%, rgba(244,235,216,0.82) 100%)',
            }}
          />
        </>
      )}

      {category === 'proposal' && (
        <>
          {/* Midnight aurora ribbons */}
          <div
            className="absolute -top-24 left-[8%] w-[64vw] h-[48vh] rounded-full blur-3xl lw-aurora-drift"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(167,139,250,0.22) 0%, rgba(245,158,11,0.14) 48%, transparent 78%)',
            }}
          />
          <div
            className="absolute bottom-[-12%] right-[4%] w-[52vw] h-[44vh] rounded-full blur-3xl lw-sunray-shimmer"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(56,189,248,0.15) 0%, rgba(139,92,246,0.12) 52%, transparent 80%)',
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(6,10,25,0.68) 0%, rgba(6,10,25,0.5) 50%, rgba(5,8,20,0.76) 100%)',
            }}
          />
        </>
      )}
    </div>
  );
};

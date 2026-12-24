import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  MapPin,
  Maximize2,
  Pause,
  Play,
  RotateCw,
  Sparkles,
} from 'lucide-react';
import { PolaroidPhoto } from '../../types';
import { sound } from '../../utils/audio';

interface Eternal3DPolaroidAlbumProps {
  photos: PolaroidPhoto[];
  onOpenLightbox: (index: number) => void;
  recipientName?: string;
}

interface AlbumPolaroidCardProps {
  photo: PolaroidPhoto;
  index: number;
  isFlipped: boolean;
  onToggleFlip: (id: string) => void;
  onZoom: (index: number) => void;
  tiltDeg: number;
  reducedMotion: boolean;
}

function AlbumPolaroidCard({
  photo,
  index,
  isFlipped,
  onToggleFlip,
  onZoom,
  tiltDeg,
  reducedMotion,
}: AlbumPolaroidCardProps) {
  const hasNote = Boolean(photo.noteOnBack?.trim());

  return (
    <div
      className="relative w-full h-full flex flex-col justify-center"
      style={{ perspective: '1200px' }}
    >
      {/* Subtle decorative gold corner tape */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 z-20 w-16 h-4 rounded-[2px] bg-[#E8CFA0]/75 border border-[#C9A66B]/45 shadow-sm -rotate-1"
      />

      <motion.div
        animate={{
          rotateY: isFlipped && hasNote ? 180 : 0,
          rotateZ: isFlipped && hasNote ? 0 : tiltDeg,
        }}
        transition={
          reducedMotion
            ? { duration: 0.2 }
            : { duration: 0.68, ease: [0.22, 1, 0.36, 1] }
        }
        whileHover={reducedMotion ? undefined : { y: -4, scale: 1.015, rotateZ: 0 }}
        className="relative w-full rounded-xl shadow-[0_18px_38px_rgba(62,13,29,0.18)]"
        style={{ transformStyle: 'preserve-3d' }}
      >
        {/* Front Face: Framed Polaroid Photo */}
        <div
          className="relative w-full rounded-xl bg-[#FFFDF9] border border-[#E5D3B8] p-2.5 sm:p-3 pb-4 flex flex-col gap-2.5"
          style={{ backfaceVisibility: 'hidden' }}
        >
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-[#F5ECE0] group">
            <img
              loading="lazy"
              decoding="async"
              src={photo.url}
              alt={photo.caption || `Memory ${index + 1}`}
              onClick={() => onZoom(index)}
              className="w-full h-full object-cover cursor-zoom-in transition-transform duration-700 group-hover:scale-[1.06]"
              referrerPolicy="no-referrer"
            />
            {/* Soft living sheen sweeping over active album photo */}
            {!reducedMotion && (
              <motion.div
                aria-hidden="true"
                animate={{ x: ['-130%', '220%'] }}
                transition={{
                  duration: 5.5,
                  repeat: Infinity,
                  repeatDelay: 4,
                  ease: 'easeInOut',
                  delay: (index % 3) * 1.1,
                }}
                className="pointer-events-none absolute inset-y-0 w-1/2 skew-x-[-22deg] bg-gradient-to-r from-transparent via-white/25 to-transparent"
              />
            )}
            <button
              type="button"
              onClick={() => onZoom(index)}
              aria-label={`Zoom photo ${index + 1}`}
              className="absolute top-2 right-2 p-2 rounded-full bg-black/55 hover:bg-black/75 text-white transition-opacity cursor-pointer shadow-sm"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-[#3E0D1D]/72 backdrop-blur-xs text-[10px] font-semibold tracking-wider text-[#FDE68A]">
              #{String(index + 1).padStart(2, '0')}
            </span>
          </div>

          <div className="px-1 space-y-1">
            {photo.caption && (
              <p className="font-handwriting text-lg sm:text-xl text-[#4A0E22] leading-snug line-clamp-2">
                {photo.caption}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7C6356]">
              <div className="flex items-center gap-2 flex-wrap min-w-0">
                {photo.date && <span className="truncate">{photo.date}</span>}
                {photo.location && (
                  <span className="inline-flex items-center gap-0.5 truncate max-w-[140px]">
                    <MapPin className="w-3 h-3 text-[#9F1239] shrink-0" />
                    <span className="truncate">{photo.location}</span>
                  </span>
                )}
              </div>
              {hasNote && (
                <button
                  type="button"
                  onClick={() => onToggleFlip(photo.id)}
                  className="inline-flex items-center gap-1 text-[#881337] font-semibold hover:underline cursor-pointer shrink-0"
                >
                  <RotateCw className="w-3 h-3" />
                  <span>Read Back</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Back Face: Handwritten Secret Note */}
        {hasNote && (
          <div
            className="absolute inset-0 rounded-xl bg-gradient-to-br from-[#FFF9EE] via-[#FAF0DF] to-[#F3E2C6] border border-[#D7B98A] p-4 sm:p-5 flex flex-col justify-between text-left shadow-inner"
            style={{
              backfaceVisibility: 'hidden',
              transform: 'rotateY(180deg)',
            }}
          >
            <div className="flex items-center justify-between border-b border-[#DFC9A6] pb-2">
              <span className="text-[10px] uppercase tracking-[0.22em] font-semibold text-[#881337]">
                Secret Back Note
              </span>
              <Heart className="w-3.5 h-3.5 text-[#9F1239] fill-[#9F1239]/25" />
            </div>

            <div className="my-auto py-3 overflow-y-auto max-h-[200px]">
              <p className="font-handwriting text-xl sm:text-2xl text-[#3E0D1D] leading-relaxed">
                "{photo.noteOnBack}"
              </p>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#DFC9A6]">
              <span className="text-[10px] text-[#7C6356] font-medium truncate">
                {photo.date || `Memory ${index + 1}`}
              </span>
              <button
                type="button"
                onClick={() => onToggleFlip(photo.id)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#881337] hover:underline cursor-pointer shrink-0"
              >
                <RotateCw className="w-3 h-3" />
                <span>Flip Back</span>
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}

const AMBIENT_MOTES = [
  { top: '12%', left: '8%', size: 5, dur: 4.8, delay: 0 },
  { top: '20%', left: '88%', size: 4, dur: 5.6, delay: 0.9 },
  { top: '76%', left: '6%', size: 6, dur: 6.2, delay: 1.5 },
  { top: '84%', left: '92%', size: 5, dur: 5.1, delay: 0.5 },
  { top: '46%', left: '50%', size: 4, dur: 6.8, delay: 1.9 },
  { top: '8%', left: '54%', size: 3, dur: 4.5, delay: 1.2 },
];

export function Eternal3DPolaroidAlbum({
  photos,
  onOpenLightbox,
  recipientName,
}: Eternal3DPolaroidAlbumProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [spreadIdx, setSpreadIdx] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [isAutoPlay, setIsAutoPlay] = useState<boolean>(() => !prefersReducedMotion);
  const [flippedIds, setFlippedIds] = useState<Set<string>>(() => new Set());
  const [isHovered, setIsHovered] = useState(false);
  const [bookTilt, setBookTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const apply = () => setIsDesktop(mq.matches);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);

  useEffect(() => {
    if (prefersReducedMotion) setIsAutoPlay(false);
  }, [prefersReducedMotion]);

  // Group into 2-photo spreads on tablet/desktop, 1-photo folio pages on mobile
  const spreads = useMemo(() => {
    const perSpread = isDesktop && photos.length > 1 ? 2 : 1;
    const groups: Array<Array<{ photo: PolaroidPhoto; globalIndex: number }>> = [];
    for (let i = 0; i < photos.length; i += perSpread) {
      groups.push(
        photos.slice(i, i + perSpread).map((photo, offset) => ({
          photo,
          globalIndex: i + offset,
        }))
      );
    }
    return groups;
  }, [photos, isDesktop]);

  const totalSpreads = Math.max(1, spreads.length);
  const safeSpreadIdx = Math.min(spreadIdx, totalSpreads - 1);
  const activeSpread = spreads[safeSpreadIdx] || [];
  const hasFlippedOnCurrent = activeSpread.some((item) => flippedIds.has(item.photo.id));

  // Clamp spread index cleanly when resizing between mobile and desktop
  useEffect(() => {
    if (spreadIdx >= totalSpreads) {
      setSpreadIdx(Math.max(0, totalSpreads - 1));
    }
  }, [spreadIdx, totalSpreads]);

  // Live gentle auto-turn loop (pauses when hovering, reading a note, or reduced-motion)
  useEffect(() => {
    if (
      !isAutoPlay ||
      prefersReducedMotion ||
      isHovered ||
      hasFlippedOnCurrent ||
      totalSpreads <= 1
    ) {
      return;
    }
    const id = window.setInterval(() => {
      setDirection(1);
      setSpreadIdx((prev) => (prev + 1) % totalSpreads);
    }, 4800);
    return () => window.clearInterval(id);
  }, [isAutoPlay, prefersReducedMotion, isHovered, hasFlippedOnCurrent, totalSpreads]);

  const goPrev = () => {
    if (totalSpreads <= 1) return;
    sound.playPageTurn();
    setDirection(-1);
    setSpreadIdx((prev) => (prev - 1 + totalSpreads) % totalSpreads);
  };

  const goNext = () => {
    if (totalSpreads <= 1) return;
    sound.playPageTurn();
    setDirection(1);
    setSpreadIdx((prev) => (prev + 1) % totalSpreads);
  };

  const goToSpread = (target: number) => {
    if (target === safeSpreadIdx) return;
    sound.playPageTurn();
    setDirection(target > safeSpreadIdx ? 1 : -1);
    setSpreadIdx(target);
  };

  const toggleFlip = (id: string) => {
    sound.playPop();
    setFlippedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || !isDesktop || e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setBookTilt({
      rx: Number((-ny * 5).toFixed(2)),
      ry: Number((nx * 6).toFixed(2)),
    });
  };

  const handlePointerLeave = () => {
    setIsHovered(false);
    setBookTilt({ rx: 0, ry: 0 });
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
    if (dx < 0) goNext();
    else goPrev();
  };

  return (
    <div
      data-story-no-swipe="true"
      className="relative w-full max-w-4xl mx-auto space-y-2.5 sm:space-y-4 select-none"
      onMouseEnter={() => setIsHovered(true)}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      {/* Subtle Live Album Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#881337]">
          <Sparkles className="w-3.5 h-3.5 text-[#B45309]" />
          <span>3D Live Photo Album</span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold text-[#7C6356] tabular-nums">
            {isDesktop && photos.length > 1
              ? `Spread ${safeSpreadIdx + 1} / ${totalSpreads}`
              : `Page ${safeSpreadIdx + 1} / ${totalSpreads}`}
          </span>
          {totalSpreads > 1 && !prefersReducedMotion && (
            <button
              type="button"
              onClick={() => setIsAutoPlay((p) => !p)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[#DFC9A6] bg-[#FFFDF9] hover:bg-[#FAF2E6] text-[11px] font-semibold text-[#5B0E24] cursor-pointer transition-colors"
              aria-label={isAutoPlay ? 'Pause live album rotation' : 'Play live album rotation'}
            >
              {isAutoPlay ? (
                <>
                  <Pause className="w-3 h-3" />
                  <span>Live</span>
                </>
              ) : (
                <>
                  <Play className="w-3 h-3" />
                  <span>Auto</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* 3D Perspective Stage */}
      <div
        className="relative w-full py-2 sm:py-4"
        style={{ perspective: '1800px' }}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Ambient drifting gold motes around the album */}
        {!prefersReducedMotion && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {AMBIENT_MOTES.map((m, i) => (
              <motion.span
                key={i}
                animate={{
                  y: [0, -14, 0],
                  opacity: [0.25, 0.85, 0.25],
                  scale: [0.85, 1.2, 0.85],
                }}
                transition={{
                  duration: m.dur,
                  repeat: Infinity,
                  delay: m.delay,
                  ease: 'easeInOut',
                }}
                className="absolute rounded-full bg-[#D4AF37]"
                style={{
                  top: m.top,
                  left: m.left,
                  width: m.size,
                  height: m.size,
                  boxShadow: '0 0 10px rgba(212,175,55,0.6)',
                }}
              />
            ))}
          </div>
        )}

        {/* Hardcover Leather-Bound Album Shell */}
        <motion.div
          animate={{
            rotateX: prefersReducedMotion ? 0 : bookTilt.rx,
            rotateY: prefersReducedMotion ? 0 : bookTilt.ry,
          }}
          transition={{ type: 'spring', stiffness: 180, damping: 24, mass: 0.6 }}
          className="relative rounded-2xl sm:rounded-3xl bg-gradient-to-br from-[#4D0F24] via-[#3A0A1B] to-[#260611] p-2.5 sm:p-4 shadow-[0_32px_70px_rgba(42,8,19,0.34),0_8px_20px_rgba(0,0,0,0.18)] border border-[#D4AF37]/45"
          style={{ transformStyle: 'preserve-3d' }}
        >
          {/* Decorative stacked gold-leaf page edges */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-4 -right-0.5 w-1.5 rounded-r bg-gradient-to-b from-[#F5E7CE] via-[#D4AF37]/70 to-[#E8D2B0] opacity-75 hidden sm:block"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-4 -left-0.5 w-1.5 rounded-l bg-gradient-to-b from-[#F5E7CE] via-[#D4AF37]/70 to-[#E8D2B0] opacity-75 hidden sm:block"
          />

          {/* Inner Open Album Spread */}
          <div
            className="relative rounded-xl sm:rounded-2xl bg-[#FAF2E6] overflow-hidden shadow-inner border border-[#D9BE93]"
            style={{ perspective: '1600px' }}
          >
            {/* Central Spine Shadow on Tablet/Desktop */}
            {isDesktop && photos.length > 1 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-10 z-20"
                style={{
                  background:
                    'linear-gradient(90deg, transparent 0%, rgba(62,13,29,0.12) 38%, rgba(42,8,19,0.28) 50%, rgba(62,13,29,0.12) 62%, transparent 100%)',
                }}
              />
            )}

            {/* Animated 3D Turning Page Spread */}
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`spread-${isDesktop ? '2p' : '1p'}-${safeSpreadIdx}`}
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : {
                        opacity: 0.25,
                        rotateY: direction > 0 ? 52 : -52,
                        x: direction > 0 ? 28 : -28,
                        scale: 0.96,
                      }
                }
                animate={
                  prefersReducedMotion
                    ? { opacity: 1 }
                    : {
                        opacity: 1,
                        rotateY: 0,
                        x: 0,
                        scale: 1,
                      }
                }
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : {
                        opacity: 0.15,
                        rotateY: direction > 0 ? -56 : 56,
                        x: direction > 0 ? -28 : 28,
                        scale: 0.96,
                      }
                }
                transition={
                  prefersReducedMotion
                    ? { duration: 0.2 }
                    : { duration: 0.56, ease: [0.22, 1, 0.36, 1] }
                }
                className={`relative z-10 grid gap-4 sm:gap-8 p-3 sm:p-6 md:p-8 min-h-[250px] sm:min-h-[360px] ${
                  isDesktop && photos.length > 1 ? 'grid-cols-2' : 'grid-cols-1 max-w-md mx-auto'
                }`}
                style={{
                  transformStyle: 'preserve-3d',
                  transformOrigin: direction > 0 ? 'left center' : 'right center',
                }}
              >
                {activeSpread.map(({ photo, globalIndex }, slotIdx) => (
                  <div key={photo.id || globalIndex} className="flex flex-col justify-center">
                    <AlbumPolaroidCard
                      photo={photo}
                      index={globalIndex}
                      isFlipped={flippedIds.has(photo.id)}
                      onToggleFlip={toggleFlip}
                      onZoom={onOpenLightbox}
                      tiltDeg={slotIdx === 0 ? -1.4 : 1.4}
                      reducedMotion={prefersReducedMotion}
                    />
                  </div>
                ))}

                {/* Balanced embossed closing page when odd count on 2-page desktop spread */}
                {isDesktop && photos.length > 1 && activeSpread.length === 1 && (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#C9A66B]/60 bg-[#F5EBDC]/80 p-6 text-center space-y-3">
                    <div className="w-12 h-12 rounded-full bg-[#881337]/10 border border-[#C9A66B]/50 flex items-center justify-center">
                      <Heart className="w-5 h-5 text-[#881337] fill-[#881337]/25" />
                    </div>
                    <p className="font-cormorant italic text-2xl font-bold text-[#3E0D1D]">
                      {recipientName ? `Forever With ${recipientName}` : 'To Be Continued...'}
                    </p>
                    <p className="font-lora text-xs text-[#6B4E42] max-w-[210px] leading-relaxed">
                      Every captured moment here is just the beginning of the chapters still waiting
                      for us.
                    </p>
                    <span className="text-[10px] uppercase tracking-[0.22em] font-semibold text-[#9F1239]">
                      {photos.length} Keepsake Frames
                    </span>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>

            {/* Moving golden page-turn sheen sweep */}
            {!prefersReducedMotion && (
              <motion.div
                key={`sheen-${safeSpreadIdx}-${direction}`}
                aria-hidden="true"
                initial={{
                  x: direction > 0 ? '100%' : '-100%',
                  opacity: 0,
                }}
                animate={{
                  x: direction > 0 ? '-100%' : '100%',
                  opacity: [0, 0.5, 0],
                }}
                transition={{ duration: 0.68, ease: 'easeOut' }}
                className="pointer-events-none absolute inset-y-0 w-1/3 z-30"
                style={{
                  background:
                    'linear-gradient(90deg, transparent, rgba(255,253,245,0.45), rgba(212,175,55,0.22), transparent)',
                }}
              />
            )}
          </div>
        </motion.div>
      </div>

      {/* Internal Album Page Controls & Dots */}
      {totalSpreads > 1 && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 pt-0.5"
          role="group"
          aria-label="Photo album pages"
        >
          <button
            type="button"
            onClick={goPrev}
            className="inline-flex items-center gap-1 px-3 h-9 rounded-lg border border-[#DFC9A6] bg-[#FFFDF9] hover:bg-[#FAF2E6] text-[11px] font-semibold text-[#5B0E24] cursor-pointer shadow-xs transition-colors"
            aria-label="Previous album page"
          >
            <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
            <span>Prev Page</span>
          </button>

          <div className="flex items-center gap-1 overflow-x-auto max-w-[180px] sm:max-w-[360px] py-1">
            {spreads.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => goToSpread(i)}
                aria-label={`Jump to album page ${i + 1}`}
                aria-current={i === safeSpreadIdx ? 'true' : undefined}
                className="py-1.5 px-0.5 cursor-pointer flex items-center"
              >
                <span
                  className={`block h-1.5 rounded-full transition-all duration-300 ${
                    i === safeSpreadIdx
                      ? 'w-5 bg-[#881337]'
                      : 'w-1.5 bg-[#C9A66B]/55 hover:bg-[#881337]/60'
                  }`}
                />
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={goNext}
            className="inline-flex items-center gap-1 px-3 h-9 rounded-lg bg-[#881337] hover:bg-[#9F1239] text-white text-[11px] font-semibold cursor-pointer shadow-sm transition-colors"
            aria-label="Next album page"
          >
            <span>Next Page</span>
            <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      )}

      {/* Quick Thumbnail Strip (tablet/desktop; mobile uses swipe + dots to stay scroll-free) */}
      {photos.length > 2 && (
        <div className="hidden sm:flex items-center justify-center gap-2 overflow-x-auto pb-1 px-1">
          {photos.map((photo, idx) => {
            const targetSpread = isDesktop && photos.length > 1 ? Math.floor(idx / 2) : idx;
            const isCurrent = targetSpread === safeSpreadIdx;
            return (
              <button
                key={photo.id || idx}
                type="button"
                onClick={() => goToSpread(targetSpread)}
                aria-label={`View memory ${idx + 1}`}
                className={`relative shrink-0 w-12 h-12 sm:w-14 sm:h-14 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                  isCurrent
                    ? 'border-[#881337] scale-105 shadow-md'
                    : 'border-[#E5D3B8] opacity-65 hover:opacity-100'
                }`}
              >
                <img
                  loading="lazy"
                  decoding="async"
                  src={photo.url}
                  alt={photo.caption || `Thumbnail ${idx + 1}`}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

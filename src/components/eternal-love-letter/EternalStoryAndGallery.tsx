import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Layers,
  MapPin,
  Maximize2,
  RotateCw,
  X,
} from 'lucide-react';
import { LoveLetterGalleryStyle, PolaroidPhoto, SurpriseConfig } from '../../types';
import { sound } from '../../utils/audio';
import { LivingLoveBook3D } from '../love-book/LivingLoveBook3D';

interface EternalStoryBookSectionProps {
  config: SurpriseConfig;
}

export function EternalStoryBookSection({ config }: EternalStoryBookSectionProps) {
  if (config.experience?.loveBookEnabled === false) return null;
  return <LivingLoveBook3D config={config} sectionId="ell-story" />;
}

interface EternalPhotoGallerySectionProps {
  config: SurpriseConfig;
}

export function EternalPhotoGallerySection({ config }: EternalPhotoGallerySectionProps) {
  const photos: PolaroidPhoto[] = (config.polaroids || []).filter((p) => Boolean(p.url?.trim()));
  const defaultStyle: LoveLetterGalleryStyle = config.experience?.loveLetterGalleryStyle || 'polaroid-grid';

  const [viewStyle, setViewStyle] = useState<LoveLetterGalleryStyle>(defaultStyle);
  const [flippedIds, setFlippedIds] = useState<Set<string>>(() => new Set());
  const [stackIdx, setStackIdx] = useState(0);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    setViewStyle(defaultStyle);
  }, [defaultStyle]);

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight') setLightboxIdx((prev) => (prev === null ? null : (prev + 1) % photos.length));
      if (e.key === 'ArrowLeft')
        setLightboxIdx((prev) => (prev === null ? null : (prev - 1 + photos.length) % photos.length));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, photos.length]);

  if (photos.length === 0) return null;

  const toggleFlip = (id: string) => {
    setFlippedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    sound.playPop();
  };

  const safeStackIdx = Math.min(stackIdx, photos.length - 1);

  return (
    <section id="ell-photos" className="py-12 sm:py-16 px-4 scroll-mt-24">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Heading & Curated Layout Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#DFC9A6] pb-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.25em] font-semibold text-[#881337]">
              <Camera className="w-3.5 h-3.5 text-[#B45309]" />
              <span>Our Photos • Captured Moments</span>
            </div>
            <h2 className="font-cormorant text-3xl sm:text-4xl font-bold text-[#3E0D1D]">
              Frames That Hold Our Time
            </h2>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#F5ECE0] border border-[#DFC9A6] self-start">
            {[
              { id: 'polaroid-grid' as const, label: 'Polaroid Grid' },
              { id: 'stacked-cards' as const, label: 'Stacked Deck' },
              { id: 'editorial-filmstrip' as const, label: 'Filmstrip' },
            ].map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setViewStyle(mode.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                  viewStyle === mode.id
                    ? 'bg-[#881337] text-white'
                    : 'text-[#6B4E42] hover:text-[#3E0D1D]'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        {/* Layout 1: Polaroid Grid with Flip Notes & Zoom */}
        {viewStyle === 'polaroid-grid' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {photos.map((photo, idx) => {
              const isFlipped = flippedIds.has(photo.id) && Boolean(photo.noteOnBack?.trim());
              const tiltClass = idx % 3 === 0 ? 'sm:-rotate-1' : idx % 3 === 1 ? 'sm:rotate-1' : 'sm:-rotate-0.5';
              return (
                <motion.div
                  key={photo.id || idx}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.45, delay: Math.min(idx * 0.06, 0.3) }}
                  className={`group rounded-xl bg-[#FFFDF9] border border-[#E5D3B8] shadow-[0_16px_36px_rgba(74,14,34,0.1)] p-3.5 pb-5 transition-transform duration-300 hover:rotate-0 hover:-translate-y-1 ${tiltClass}`}
                >
                  {!isFlipped ? (
                    <div className="space-y-3">
                      <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-[#F5ECE0]">
                        <img
                          loading="lazy"
                          decoding="async"
                          src={photo.url}
                          alt={photo.caption || `Memory ${idx + 1}`}
                          onClick={() => setLightboxIdx(idx)}
                          className="w-full h-full object-cover cursor-zoom-in transition-transform duration-500 group-hover:scale-[1.03]"
                          referrerPolicy="no-referrer"
                        />
                        <button
                          type="button"
                          onClick={() => setLightboxIdx(idx)}
                          aria-label={`Zoom photo ${idx + 1}`}
                          className="absolute top-2.5 right-2.5 p-2 rounded-full bg-black/55 hover:bg-black/75 text-white opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="px-1 space-y-1.5">
                        {photo.caption && (
                          <p className="font-handwriting text-xl sm:text-2xl text-[#4A0E22] leading-snug">
                            {photo.caption}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7C6356]">
                          <div className="flex items-center gap-2 flex-wrap">
                            {photo.date && <span>{photo.date}</span>}
                            {photo.location && (
                              <span className="inline-flex items-center gap-0.5">
                                <MapPin className="w-3 h-3 text-[#9F1239]" />
                                {photo.location}
                              </span>
                            )}
                          </div>
                          {photo.noteOnBack?.trim() && (
                            <button
                              type="button"
                              onClick={() => toggleFlip(photo.id)}
                              className="inline-flex items-center gap-1 text-[#881337] font-semibold hover:underline cursor-pointer"
                            >
                              <RotateCw className="w-3 h-3" />
                              <span>Read Back</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="aspect-[4/3] flex flex-col justify-between p-4 rounded-lg bg-[#FAF2E6] border border-[#DFC9A6] text-left">
                      <span className="text-[10px] uppercase tracking-[0.22em] font-semibold text-[#881337]">
                        Handwritten Note
                      </span>
                      <p className="font-handwriting text-xl text-[#3E0D1D] leading-relaxed">
                        "{photo.noteOnBack}"
                      </p>
                      <button
                        type="button"
                        onClick={() => toggleFlip(photo.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#881337] hover:underline cursor-pointer w-fit"
                      >
                        <RotateCw className="w-3 h-3" />
                        <span>Flip to Photo</span>
                      </button>
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>
        )}

        {/* Layout 2: Stacked Interactive Photo Deck (Swipeable) */}
        {viewStyle === 'stacked-cards' && (
          <div className="max-w-lg mx-auto space-y-5">
            <div
              onTouchStart={(e) => {
                touchStartX.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                if (touchStartX.current === null) return;
                const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
                const delta = endX - touchStartX.current;
                touchStartX.current = null;
                if (delta < -40) setStackIdx((p) => (p + 1) % photos.length);
                if (delta > 40) setStackIdx((p) => (p - 1 + photos.length) % photos.length);
              }}
              className="relative"
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={photos[safeStackIdx].id || safeStackIdx}
                  initial={{ opacity: 0, rotate: -2, scale: 0.96 }}
                  animate={{ opacity: 1, rotate: 0, scale: 1 }}
                  exit={{ opacity: 0, rotate: 2, scale: 0.96 }}
                  transition={{ duration: 0.35 }}
                  className="rounded-2xl bg-[#FFFDF9] border border-[#DFC9A6] shadow-[0_24px_55px_rgba(74,14,34,0.14)] p-4 sm:p-5 space-y-4"
                >
                  <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-[#F5ECE0]">
                    <img
                      loading="lazy"
                      decoding="async"
                      src={photos[safeStackIdx].url}
                      alt={photos[safeStackIdx].caption || `Memory ${safeStackIdx + 1}`}
                      onClick={() => setLightboxIdx(safeStackIdx)}
                      className="w-full h-full object-cover cursor-zoom-in"
                      referrerPolicy="no-referrer"
                    />
                    <button
                      type="button"
                      onClick={() => setLightboxIdx(safeStackIdx)}
                      aria-label="Open photo in lightbox"
                      className="absolute top-3 right-3 p-2.5 rounded-full bg-black/55 hover:bg-black/75 text-white cursor-pointer"
                    >
                      <Maximize2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    {photos[safeStackIdx].caption && (
                      <p className="font-handwriting text-2xl text-[#4A0E22]">
                        {photos[safeStackIdx].caption}
                      </p>
                    )}
                    {photos[safeStackIdx].noteOnBack && (
                      <p className="font-lora italic text-sm text-[#6B4E42]">
                        "{photos[safeStackIdx].noteOnBack}"
                      </p>
                    )}
                    <div className="flex items-center gap-3 text-xs text-[#7C6356] pt-1">
                      {photos[safeStackIdx].date && <span>{photos[safeStackIdx].date}</span>}
                      {photos[safeStackIdx].location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-[#9F1239]" />
                          {photos[safeStackIdx].location}
                        </span>
                      )}
                    </div>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStackIdx((p) => (p - 1 + photos.length) % photos.length)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#DFC9A6] bg-[#FFFDF9] hover:bg-[#FAF2E6] text-xs font-semibold text-[#5B0E24] cursor-pointer min-h-[44px]"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Prev Photo</span>
              </button>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7C6356]">
                <Layers className="w-3.5 h-3.5 text-[#B45309]" />
                {safeStackIdx + 1} of {photos.length}
              </span>
              <button
                type="button"
                onClick={() => setStackIdx((p) => (p + 1) % photos.length)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#881337] hover:bg-[#9F1239] text-white text-xs font-semibold cursor-pointer min-h-[44px]"
              >
                <span>Next Photo</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Layout 3: Horizontal Editorial Filmstrip */}
        {viewStyle === 'editorial-filmstrip' && (
          <div className="flex gap-5 overflow-x-auto pb-4 snap-x snap-mandatory">
            {photos.map((photo, idx) => (
              <div
                key={photo.id || idx}
                className="snap-center shrink-0 w-[290px] sm:w-[340px] rounded-2xl bg-[#FFFDF9] border border-[#DFC9A6] shadow-[0_14px_32px_rgba(74,14,34,0.1)] p-3.5 space-y-3"
              >
                <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-[#F5ECE0]">
                  <img
                    loading="lazy"
                    decoding="async"
                    src={photo.url}
                    alt={photo.caption || `Photo ${idx + 1}`}
                    onClick={() => setLightboxIdx(idx)}
                    className="w-full h-full object-cover cursor-zoom-in"
                    referrerPolicy="no-referrer"
                  />
                </div>
                {photo.caption && (
                  <p className="font-handwriting text-xl text-[#4A0E22]">{photo.caption}</p>
                )}
                {(photo.date || photo.location) && (
                  <p className="text-xs text-[#7C6356]">
                    {[photo.date, photo.location].filter(Boolean).join(' • ')}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Fullscreen Zoom Lightbox */}
      <AnimatePresence>
        {lightboxIdx !== null && photos[lightboxIdx] && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxIdx(null)}
            className="fixed inset-0 z-50 bg-[#1B090F]/92 backdrop-blur-md flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-4xl w-full bg-[#FFFDF9] rounded-2xl border border-[#DFC9A6] p-3 sm:p-5 shadow-2xl space-y-4"
            >
              <button
                type="button"
                onClick={() => setLightboxIdx(null)}
                aria-label="Close photo lightbox"
                className="absolute top-4 right-4 z-10 p-2.5 rounded-full bg-black/70 hover:bg-black text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="relative max-h-[70vh] flex items-center justify-center bg-[#F5ECE0] rounded-xl overflow-hidden">
                <img
                  loading="lazy"
                  decoding="async"
                  src={photos[lightboxIdx].url}
                  alt={photos[lightboxIdx].caption || 'Memory'}
                  className="max-h-[68vh] w-auto object-contain"
                  referrerPolicy="no-referrer"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 px-2">
                <div>
                  {photos[lightboxIdx].caption && (
                    <p className="font-handwriting text-2xl text-[#4A0E22]">
                      {photos[lightboxIdx].caption}
                    </p>
                  )}
                  {(photos[lightboxIdx].date || photos[lightboxIdx].location || photos[lightboxIdx].noteOnBack) && (
                    <p className="font-lora text-xs sm:text-sm text-[#6B4E42] mt-0.5">
                      {[photos[lightboxIdx].date, photos[lightboxIdx].location, photos[lightboxIdx].noteOnBack]
                        .filter(Boolean)
                        .join(' — ')}
                    </p>
                  )}
                </div>

                {photos.length > 1 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setLightboxIdx((lightboxIdx - 1 + photos.length) % photos.length)}
                      className="p-2.5 rounded-full border border-[#DFC9A6] bg-[#FAF6F0] hover:bg-[#F3E8D8] text-[#5B0E24] cursor-pointer"
                      aria-label="Previous photo"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setLightboxIdx((lightboxIdx + 1) % photos.length)}
                      className="p-2.5 rounded-full bg-[#881337] hover:bg-[#9F1239] text-white cursor-pointer"
                      aria-label="Next photo"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

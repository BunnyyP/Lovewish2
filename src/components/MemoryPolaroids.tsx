import { useState, useEffect, MouseEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Camera,
  RotateCw,
  MapPin,
  Calendar,
  Heart,
  ZoomIn,
  X,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
} from 'lucide-react';
import { BirthdayConfig, PhotoPresentationMode, PolaroidPhoto } from '../types';
import { sound } from '../utils/audio';
import { getThemeStyles } from '../utils/themeStyles';
import { resolveAssetUrl, DEFAULT_MEDIA_ASSETS } from '../utils/defaultAssets';
import { PhotoBoothMode } from './PhotoBoothMode';
import { MobileSlideDeck } from './cinematic/MobileSlideDeck';

export const PHOTO_MODES_CATALOG: Array<{
  id: PhotoPresentationMode;
  name: string;
  description: string;
}> = [
  { id: 'polaroid-clothesline', name: 'Polaroid Clothesline', description: 'Original pinned polaroids with secret back notes' },
  { id: 'carousel-3d', name: '3D Memory Carousel', description: 'Interactive rotating stage with central spotlight' },
  { id: 'scrapbook-album', name: 'Scrapbook Journal', description: 'Taped keepsake spreads with handwritten annotations' },
  { id: 'masonry-grid', name: 'Editorial Masonry', description: 'Asymmetric staggered gallery frames' },
  { id: 'ken-burns-slideshow', name: 'Cinematic Slideshow', description: 'Slow pan & zoom documentary reel with music mood' },
  { id: 'floating-bubbles', name: 'Floating Memory Bubbles', description: 'Gently bobbing circular glass memory orbs' },
  { id: 'flip-gallery', name: 'Interactive Flip Cards', description: 'Clean reversible cards revealing back stories' },
  { id: 'story-chapters', name: 'Memory Chapters', description: 'Numbered timeline chapters pairing photos & quotes' },
  { id: 'photo-booth', name: 'Live Photo Booth', description: 'Webcam & upload 4-frame romantic strip composer' },
];

interface MemoryPolaroidsProps {
  config: BirthdayConfig;
  onOpenCustomizer?: () => void;
  onSavePhotoBoothStrip?: (strip: { id: string; url: string; caption: string; createdAt: string }) => void;
  readOnlyRecipient?: boolean;
}

export function MemoryPolaroids({
  config,
  onOpenCustomizer,
  onSavePhotoBoothStrip,
  readOnlyRecipient = false,
}: MemoryPolaroidsProps) {
  const themeStyles = getThemeStyles(config.theme);
  const photoMode: PhotoPresentationMode = config.experience?.photoMode || 'polaroid-clothesline';

  const [flippedIds, setFlippedIds] = useState<Record<string, boolean>>({});
  const [selectedPhoto, setSelectedPhoto] = useState<PolaroidPhoto | null>(null);
  const [slideIdx, setSlideIdx] = useState(0);
  const [autoPlaySlides, setAutoPlaySlides] = useState(true);

  const photos = config.polaroids || [];

  useEffect(() => {
    if (photoMode !== 'ken-burns-slideshow' || !autoPlaySlides || photos.length <= 1) return;
    const tid = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % photos.length);
    }, 4500);
    return () => clearInterval(tid);
  }, [photoMode, autoPlaySlides, photos.length]);

  const toggleFlip = (id: string, e?: MouseEvent) => {
    if (e) e.stopPropagation();
    sound.playCameraClick();
    setFlippedIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const handleOpenPhoto = (photo: PolaroidPhoto) => {
    sound.playCameraClick();
    setSelectedPhoto(photo);
  };

  const rotations = [-3, 2, -2, 3, -1, 2.5];

  return (
    <section id="photo-memories" className="py-6 sm:py-12 px-4 max-w-6xl mx-auto text-center relative">
      {/* Header */}
      <div className="mb-5 sm:mb-10">
        <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full ${themeStyles.badgeBg} border ${themeStyles.badgeBorder} ${themeStyles.badgeText} text-[11px] sm:text-xs font-semibold uppercase tracking-wider mb-1.5`}>
          <Camera className="w-3.5 h-3.5" />
          <span>{PHOTO_MODES_CATALOG.find((m) => m.id === photoMode)?.name || 'Memory Gallery'}</span>
        </div>
        <h2 className={`${themeStyles.displayFontClass} text-2xl sm:text-5xl font-bold`}>
          <span className={`bg-clip-text text-transparent bg-gradient-to-r ${themeStyles.sectionHeaderGradient} drop-shadow-sm`}>
            Our Favorite Moments Together 📸
          </span>
        </h2>
        <p className={`hidden sm:block text-sm sm:text-base font-sans-clean mt-2 max-w-xl mx-auto font-medium ${themeStyles.sectionSubtitleColor}`}>
          Every picture holds a thousand memories. Click any memory to zoom in or explore the secret note.
        </p>
      </div>

      {/* MODE 1: ORIGINAL POLAROID CLOTHESLINE */}
      {photoMode === 'polaroid-clothesline' && (
        <>
          <div className="relative mb-6 hidden md:block">
            <div className="h-1 w-full bg-gradient-to-r from-stone-400 via-stone-500 to-stone-400 rounded-full shadow-xs opacity-70" />
          </div>
          <MobileSlideDeck
            items={photos}
            itemLabel="Memory"
            tone={themeStyles.isDark ? 'dark' : 'light'}
            desktopClassName="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 sm:gap-6 pt-4"
            desktopMinWidthPx={640}
            getKey={(photo) => photo.id}
            renderItem={(photo, index) => {
              const isFlipped = !!flippedIds[photo.id];
              const rotation = rotations[index % rotations.length];
              return (
                <div
                  key={photo.id}
                  className="relative flex flex-col items-center group perspective-1000"
                  style={{ transform: `rotate(${rotation}deg)` }}
                >
                  <div className="w-4 h-7 bg-amber-700 rounded-t-xs shadow-md border-t border-amber-500 -mb-3 z-20 relative flex items-center justify-center">
                    <div className="w-2 h-1 bg-stone-300 rounded-full" />
                  </div>
                  <div
                    onClick={() => handleOpenPhoto(photo)}
                    className="w-full max-w-[280px] h-[300px] sm:h-[360px] cursor-pointer transition-all duration-300 hover:scale-105 hover:shadow-2xl relative"
                    style={{
                      transformStyle: 'preserve-3d',
                      transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
                      transition: 'transform 0.6s cubic-bezier(0.4, 0.2, 0.2, 1)',
                    }}
                  >
                    <div
                      className="absolute inset-0 bg-white dark:bg-stone-850 p-3.5 sm:p-4 pb-4 sm:pb-6 rounded-lg shadow-[0_10px_25px_rgba(0,0,0,0.12)] border border-stone-200 dark:border-stone-700 flex flex-col justify-between select-none"
                      style={{ backfaceVisibility: 'hidden' }}
                    >
                      <div className="relative w-full h-[180px] sm:h-[220px] bg-stone-100 dark:bg-stone-900 rounded-xs overflow-hidden shadow-inner border border-stone-200/50">
                        <img
                          loading="lazy"
                          decoding="async"
                          src={resolveAssetUrl(photo.url, DEFAULT_MEDIA_ASSETS.memoryCafeImg)}
                          alt={photo.caption}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          referrerPolicy="no-referrer"
                        />
                        <div className="absolute top-2 right-2 p-1.5 rounded-full bg-black/40 text-white backdrop-blur-xs opacity-0 group-hover:opacity-100 transition-opacity">
                          <ZoomIn className="w-3.5 h-3.5" />
                        </div>
                      </div>
                      <div className="pt-2.5 sm:pt-3 text-left flex flex-col justify-between flex-1">
                        <p className="font-casual text-base sm:text-xl text-stone-850 dark:text-stone-100 font-bold leading-tight line-clamp-2">
                          {photo.caption}
                        </p>
                        <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400 mt-1.5 sm:mt-2">
                          <div className="flex items-center gap-1 font-mono">
                            {photo.date && (
                              <span className="flex items-center gap-0.5">
                                <Calendar className="w-3 h-3 text-rose-500" />
                                {photo.date}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={(e) => toggleFlip(photo.id, e)}
                            className={`flex items-center gap-1 px-2 py-1 rounded ${themeStyles.cardHighlightBg} border ${themeStyles.cardBorder} text-xs font-semibold ${themeStyles.isDark ? 'text-rose-300' : 'text-rose-700'} hover:scale-105 transition-all cursor-pointer`}
                          >
                            <RotateCw className="w-3 h-3" />
                            <span>Flip Note</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    <div
                      className={`absolute inset-0 ${themeStyles.isDark ? 'bg-stone-900 border-stone-700' : 'bg-[#fffbf2] border-amber-200/80'} p-5 rounded-lg shadow-xl border flex flex-col justify-between text-left select-none`}
                      style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
                    >
                      <div className={`flex items-center justify-between border-b ${themeStyles.isDark ? 'border-stone-800' : 'border-amber-200'} pb-2`}>
                        <div className="flex items-center gap-1 text-rose-500 text-xs font-bold font-serif-romantic">
                          <Heart className="w-3.5 h-3.5 fill-rose-500" />
                          <span>Secret Memory Note</span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => toggleFlip(photo.id, e)}
                          className="text-stone-400 hover:text-stone-600 text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCw className="w-3 h-3" />
                          <span>Flip Back</span>
                        </button>
                      </div>
                      <div className="my-auto py-2">
                        <p className={`font-casual text-base sm:text-lg ${themeStyles.isDark ? 'text-stone-200' : 'text-stone-800'} leading-relaxed italic`}>
                          "{photo.noteOnBack || 'Every second with you is a treasure I hold close to my heart.'}"
                        </p>
                      </div>
                      <div className={`pt-2 border-t ${themeStyles.isDark ? 'border-stone-800' : 'border-amber-200/60'} flex items-center justify-between text-[11px] text-stone-500`}>
                        {photo.location && (
                          <span className="flex items-center gap-0.5">
                            <MapPin className="w-3 h-3 text-rose-500" />
                            {photo.location}
                          </span>
                        )}
                        <span className="font-handwriting text-rose-600 dark:text-rose-400 text-sm font-bold">
                          Forever with you ❤️
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            }}
          />
        </>
      )}

      {/* MODE 2: 3D CAROUSEL */}
      {photoMode === 'carousel-3d' && photos.length > 0 && (
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="relative flex items-center justify-center gap-2 sm:gap-6 min-h-[320px] sm:min-h-[380px]">
            <button
              type="button"
              aria-label="Previous memory"
              onClick={() => setSlideIdx((p) => (p - 1 + photos.length) % photos.length)}
              className={`p-2 sm:p-3 rounded-full border ${themeStyles.cardBorder} ${themeStyles.cardBg} cursor-pointer min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] flex items-center justify-center shrink-0`}
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <AnimatePresence mode="wait">
              <motion.div
                key={photos[slideIdx % photos.length].id}
                initial={{ opacity: 0, scale: 0.88, rotateY: 18 }}
                animate={{ opacity: 1, scale: 1, rotateY: 0 }}
                exit={{ opacity: 0, scale: 0.88, rotateY: -18 }}
                transition={{ duration: 0.4 }}
                onClick={() => handleOpenPhoto(photos[slideIdx % photos.length])}
                className={`${themeStyles.photoFrameClass} flex-1 min-w-0 max-w-md w-full cursor-pointer`}
              >
                <img
                  loading="lazy"
                  decoding="async"
                  src={resolveAssetUrl(photos[slideIdx % photos.length].url, DEFAULT_MEDIA_ASSETS.memoryCafeImg)}
                  alt={photos[slideIdx % photos.length].caption}
                  className="w-full h-56 sm:h-72 object-cover rounded-lg"
                />
                <div className="pt-3 sm:pt-4 text-center space-y-1">
                  <p className={`font-casual text-lg sm:text-xl font-bold ${themeStyles.cardTitleColor}`}>
                    {photos[slideIdx % photos.length].caption}
                  </p>
                  {photos[slideIdx % photos.length].noteOnBack && (
                    <p className={`text-xs italic ${themeStyles.cardMutedColor}`}>
                      "{photos[slideIdx % photos.length].noteOnBack}"
                    </p>
                  )}
                </div>
              </motion.div>
            </AnimatePresence>

            <button
              type="button"
              aria-label="Next memory"
              onClick={() => setSlideIdx((p) => (p + 1) % photos.length)}
              className={`p-2 sm:p-3 rounded-full border ${themeStyles.cardBorder} ${themeStyles.cardBg} cursor-pointer min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] flex items-center justify-center shrink-0`}
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
          <div className="flex justify-center gap-2">
            {photos.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSlideIdx(idx)}
                className={`h-2.5 rounded-full transition-all cursor-pointer ${
                  idx === slideIdx % photos.length ? 'w-7 bg-rose-500' : 'w-2.5 bg-stone-400/50'
                }`}
              />
            ))}
          </div>
        </div>
      )}

      {/* MODE 3: SCRAPBOOK ALBUM */}
      {photoMode === 'scrapbook-album' && (
        <MobileSlideDeck
          items={photos}
          itemLabel="Page"
          tone={themeStyles.isDark ? 'dark' : 'light'}
          desktopClassName="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-5xl mx-auto"
          getKey={(photo) => photo.id}
          renderItem={(photo, idx) => (
            <motion.div
              key={photo.id}
              whileHover={{ y: -4 }}
              onClick={() => handleOpenPhoto(photo)}
              className={`${themeStyles.letterPaperBg} border ${themeStyles.letterPaperBorder} rounded-2xl p-4 sm:p-6 relative cursor-pointer text-left`}
              style={{ transform: `rotate(${idx % 2 === 0 ? -1 : 1}deg)` }}
            >
              <div className="w-16 h-4 bg-amber-300/60 -mt-5 sm:-mt-8 mx-auto mb-2 sm:mb-3 rotate-[-2deg] shadow-xs" />
              <img
                loading="lazy"
                decoding="async"
                src={resolveAssetUrl(photo.url, DEFAULT_MEDIA_ASSETS.memoryCafeImg)}
                alt={photo.caption}
                className="w-full h-44 sm:h-60 object-cover rounded-lg mb-3 sm:mb-4 shadow-md"
              />
              <h4 className={`font-handwriting text-2xl sm:text-3xl font-bold ${themeStyles.letterTitleColor}`}>
                {photo.caption}
              </h4>
              <p className={`font-casual text-base sm:text-lg mt-1 ${themeStyles.letterBodyColor}`}>
                "{photo.noteOnBack || 'Kept safe inside our favorite chapter.'}"
              </p>
              <div className={`text-xs mt-2 sm:mt-3 flex justify-between ${themeStyles.cardMutedColor}`}>
                <span>{photo.date || ''}</span>
                <span>{photo.location || ''}</span>
              </div>
            </motion.div>
          )}
        />
      )}

      {/* MODE 4: MASONRY GRID */}
      {photoMode === 'masonry-grid' && (
        <MobileSlideDeck
          items={photos}
          itemLabel="Photo"
          tone={themeStyles.isDark ? 'dark' : 'light'}
          desktopClassName="columns-1 sm:columns-2 lg:columns-3 gap-5 space-y-5 text-left"
          desktopMinWidthPx={640}
          getKey={(photo) => photo.id}
          renderItem={(photo, idx) => (
            <div
              key={photo.id}
              onClick={() => handleOpenPhoto(photo)}
              className={`break-inside-avoid ${themeStyles.photoFrameClass} cursor-pointer group overflow-hidden text-left`}
            >
              <img
                loading="lazy"
                decoding="async"
                src={resolveAssetUrl(photo.url, DEFAULT_MEDIA_ASSETS.memoryCafeImg)}
                alt={photo.caption}
                className={`w-full object-cover rounded-lg group-hover:scale-105 transition-transform duration-500 ${
                  idx % 2 === 0 ? 'h-52 sm:h-64' : 'h-56 sm:h-80'
                }`}
              />
              <div className="pt-2.5 sm:pt-3">
                <p className={`font-bold text-base ${themeStyles.cardTitleColor}`}>{photo.caption}</p>
                {photo.date && <p className={`text-xs ${themeStyles.cardMutedColor}`}>{photo.date}</p>}
              </div>
            </div>
          )}
        />
      )}

      {/* MODE 5: KEN BURNS CINEMATIC SLIDESHOW */}
      {photoMode === 'ken-burns-slideshow' && photos.length > 0 && (
        <div className="max-w-4xl mx-auto space-y-4">
          <div className="relative h-[260px] sm:h-[460px] rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl border border-amber-400/30 bg-black">
            <AnimatePresence mode="wait">
              <motion.img
                key={photos[slideIdx % photos.length].id}
                src={resolveAssetUrl(photos[slideIdx % photos.length].url, DEFAULT_MEDIA_ASSETS.memoryCafeImg)}
                alt={photos[slideIdx % photos.length].caption}
                initial={{ opacity: 0, scale: 1.0 }}
                animate={{ opacity: 1, scale: 1.12 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 4.3, ease: 'easeOut' }}
                className="w-full h-full object-cover"
              />
            </AnimatePresence>
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex flex-col justify-end p-4 sm:p-8 text-left">
              <p className="font-serif-romantic text-xl sm:text-3xl font-bold text-white">
                {photos[slideIdx % photos.length].caption}
              </p>
              {photos[slideIdx % photos.length].noteOnBack && (
                <p className="text-xs sm:text-sm text-rose-100/90 mt-1">
                  "{photos[slideIdx % photos.length].noteOnBack}"
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setAutoPlaySlides((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 ${themeStyles.buttonShapeClass} bg-gradient-to-r ${themeStyles.accentBtnGradient} text-white text-xs font-semibold cursor-pointer min-h-[40px]`}
            >
              {autoPlaySlides ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{autoPlaySlides ? 'Pause Reel' : 'Play Reel'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSlideIdx((p) => (p + 1) % photos.length)}
              className={`px-4 py-2 ${themeStyles.buttonShapeClass} border ${themeStyles.cardBorder} text-xs font-semibold cursor-pointer min-h-[40px]`}
            >
              Next Memory →
            </button>
          </div>
        </div>
      )}

      {/* MODE 6: FLOATING BUBBLES */}
      {photoMode === 'floating-bubbles' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6 max-w-5xl mx-auto">
          {photos.map((photo, idx) => (
            <motion.button
              key={photo.id}
              type="button"
              onClick={() => handleOpenPhoto(photo)}
              animate={{ y: [0, -10, 0] }}
              transition={{ duration: 3.4 + idx * 0.35, repeat: Infinity, ease: 'easeInOut' }}
              className="flex flex-col items-center gap-2.5 sm:gap-3 cursor-pointer group min-w-0"
            >
              <div className="w-32 h-32 sm:w-44 sm:h-44 lg:w-48 lg:h-48 max-w-full aspect-square rounded-full p-1.5 sm:p-2 bg-gradient-to-tr from-rose-400/50 via-white/40 to-amber-300/50 border-2 border-white/60 shadow-2xl overflow-hidden group-hover:scale-105 transition-transform">
                <img
                  loading="lazy"
                  decoding="async"
                  src={resolveAssetUrl(photo.url, DEFAULT_MEDIA_ASSETS.memoryCafeImg)}
                  alt={photo.caption}
                  className="w-full h-full object-cover rounded-full"
                />
              </div>
              <span className={`font-casual text-base sm:text-lg font-bold ${themeStyles.cardTitleColor} truncate max-w-full`}>
                {photo.caption}
              </span>
            </motion.button>
          ))}
        </div>
      )}

      {/* MODE 7: INTERACTIVE FLIP GALLERY */}
      {photoMode === 'flip-gallery' && (
        <MobileSlideDeck
          items={photos}
          itemLabel="Card"
          tone={themeStyles.isDark ? 'dark' : 'light'}
          desktopClassName="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 max-w-5xl mx-auto"
          desktopMinWidthPx={640}
          getKey={(photo) => photo.id}
          renderItem={(photo) => {
            const isFlipped = !!flippedIds[photo.id];
            return (
              <div key={photo.id} className="perspective-1000 h-72 sm:h-80">
                <div
                  onClick={() => toggleFlip(photo.id)}
                  className="w-full h-full relative cursor-pointer transition-transform duration-500"
                  style={{
                    transformStyle: 'preserve-3d',
                    transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
                  }}
                >
                  <div
                    className={`absolute inset-0 ${themeStyles.cardBg} border ${themeStyles.cardBorder} ${themeStyles.cardRadiusClass} p-3 flex flex-col`}
                    style={{ backfaceVisibility: 'hidden' }}
                  >
                    <img
                      loading="lazy"
                      decoding="async"
                      src={resolveAssetUrl(photo.url, DEFAULT_MEDIA_ASSETS.memoryCafeImg)}
                      alt={photo.caption}
                      className="w-full h-52 sm:h-56 object-cover rounded-xl"
                    />
                    <div className="pt-3 flex items-center justify-between px-1">
                      <span className={`font-bold text-sm truncate ${themeStyles.cardTitleColor}`}>
                        {photo.caption}
                      </span>
                      <RotateCw className="w-4 h-4 text-rose-500 shrink-0" />
                    </div>
                  </div>
                  <div
                    className={`absolute inset-0 ${themeStyles.letterPaperBg} border ${themeStyles.letterPaperBorder} ${themeStyles.cardRadiusClass} p-6 flex flex-col justify-center text-center`}
                    style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
                  >
                    <Heart className="w-6 h-6 text-rose-500 fill-rose-500 mx-auto mb-3" />
                    <p className={`font-casual text-xl ${themeStyles.letterBodyColor}`}>
                      "{photo.noteOnBack || photo.caption}"
                    </p>
                    <span className="text-xs text-rose-500 mt-4 font-semibold">Tap to flip front</span>
                  </div>
                </div>
              </div>
            );
          }}
        />
      )}

      {/* MODE 8: STORY CHAPTERS */}
      {photoMode === 'story-chapters' && (
        <MobileSlideDeck
          items={photos}
          itemLabel="Chapter"
          tone={themeStyles.isDark ? 'dark' : 'light'}
          desktopClassName="space-y-8 max-w-4xl mx-auto"
          getKey={(photo) => photo.id}
          renderItem={(photo, idx) => (
            <div
              key={photo.id}
              onClick={() => handleOpenPhoto(photo)}
              className={`${themeStyles.cardBg} border ${themeStyles.cardBorder} ${themeStyles.cardRadiusClass} p-4 sm:p-7 grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-6 items-center text-left cursor-pointer hover:scale-[1.01] transition-transform`}
            >
              <div className={`md:col-span-5 ${idx % 2 === 1 ? 'md:order-2' : ''}`}>
                <img
                  loading="lazy"
                  decoding="async"
                  src={resolveAssetUrl(photo.url, DEFAULT_MEDIA_ASSETS.memoryCafeImg)}
                  alt={photo.caption}
                  className="w-full h-44 sm:h-56 object-cover rounded-xl shadow-md"
                />
              </div>
              <div className="md:col-span-7 space-y-1.5 sm:space-y-2">
                <div className="text-[11px] sm:text-xs font-bold uppercase tracking-widest text-rose-500">
                  Memory Chapter {idx + 1} {photo.date ? `• ${photo.date}` : ''}
                </div>
                <h4 className={`text-xl sm:text-2xl font-bold ${themeStyles.displayFontClass} ${themeStyles.cardTitleColor}`}>
                  {photo.caption}
                </h4>
                <p className={`font-casual text-base sm:text-lg ${themeStyles.cardBodyColor}`}>
                  "{photo.noteOnBack || 'A day I would relive a hundred times just to see you smile.'}"
                </p>
                {photo.location && (
                  <div className={`text-xs flex items-center gap-1 pt-1 ${themeStyles.cardMutedColor}`}>
                    <MapPin className="w-3.5 h-3.5 text-rose-500" /> {photo.location}
                  </div>
                )}
              </div>
            </div>
          )}
        />
      )}

      {/* MODE 9: LIVE PHOTO BOOTH */}
      {photoMode === 'photo-booth' && (
        <PhotoBoothMode
          config={config}
          readOnlyRecipient={readOnlyRecipient}
          onSavePhotoBoothStrip={onSavePhotoBoothStrip}
        />
      )}

      {/* Add / Edit Photos Callout */}
      {!readOnlyRecipient && onOpenCustomizer && (
        <div className="mt-12">
          <button
            onClick={onOpenCustomizer}
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full ${themeStyles.cardBg} border ${themeStyles.cardBorder} ${themeStyles.isDark ? 'text-stone-100' : 'text-stone-800'} text-xs font-semibold shadow-md transition-all hover:scale-105 cursor-pointer`}
          >
            <Camera className="w-4 h-4 text-rose-500" />
            <span>Add More Memories or Change Gallery Mode</span>
          </button>
        </div>
      )}

      {/* Fullscreen Photo Lightbox Modal */}
      <AnimatePresence>
        {selectedPhoto && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedPhoto(null)}
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-2xl w-full bg-white dark:bg-stone-900 rounded-3xl overflow-hidden shadow-2xl border border-stone-700"
            >
              <button
                onClick={() => setSelectedPhoto(null)}
                className="absolute top-4 right-4 z-10 p-2 rounded-full bg-black/50 hover:bg-black/70 text-white backdrop-blur-sm transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="w-full max-h-[60vh] bg-black flex items-center justify-center">
                <img
                  loading="lazy"
                  decoding="async"
                  src={resolveAssetUrl(selectedPhoto.url, DEFAULT_MEDIA_ASSETS.memoryCafeImg)}
                  alt={selectedPhoto.caption}
                  className="max-h-[60vh] w-auto object-contain"
                  referrerPolicy="no-referrer"
                />
              </div>

              <div className="p-6 text-left space-y-3">
                <h3 className="font-serif-romantic text-2xl font-bold text-stone-900 dark:text-stone-100 font-glow-gold">
                  {selectedPhoto.caption}
                </h3>
                {selectedPhoto.noteOnBack && (
                  <p className="font-casual text-lg text-stone-600 dark:text-stone-300 italic">
                    "{selectedPhoto.noteOnBack}"
                  </p>
                )}
                <div className="flex items-center gap-4 text-xs text-stone-500 pt-2 border-t border-stone-200 dark:border-stone-800">
                  {selectedPhoto.date && (
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-rose-500" />
                      {selectedPhoto.date}
                    </span>
                  )}
                  {selectedPhoto.location && (
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-rose-500" />
                      {selectedPhoto.location}
                    </span>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

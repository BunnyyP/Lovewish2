import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  Calendar,
  Camera,
  Check,
  Heart,
  MapPin,
  Maximize2,
  Music,
  RotateCcw,
  Share2,
  Sparkles,
  Ticket,
  Wand2,
  X,
} from 'lucide-react';
import { LoveCoupon, SurpriseConfig } from '../../types';
import { sound } from '../../utils/audio';
import { fireHeartConfetti } from '../../utils/confetti';
import { DEFAULT_MEDIA_ASSETS, resolveAssetUrl } from '../../utils/defaultAssets';
import { AudioController } from '../AudioController';
import { PhotoBoothMode } from '../PhotoBoothMode';
import { VinylVoiceNotePlayer } from '../VoiceNoteStudio';
import { generateProjectShareUrl, generateShareUrl } from '../../utils/storage';
import { LivingLoveBook3D } from '../love-book/LivingLoveBook3D';
import { CinematicVideoBackdrop } from '../cinematic/CinematicVideoBackdrop';
import { RomanticTouchOverlayCanvas } from '../cinematic/RomanticTouchOverlayCanvas';
import { InteractiveRomanticSymbols } from '../cinematic/InteractiveRomanticSymbols';
import { AnimatedRecipientName, SceneTransitionStage } from '../cinematic/LiveAnimatedTypography';

interface OurForeverStoryExperienceProps {
  config: SurpriseConfig;
  readOnlyRecipient?: boolean;
  shareId?: string;
  onUpdateCoupons?: (coupons: LoveCoupon[]) => void;
  onSavePhotoBoothStrip?: (strip: { id: string; url: string; caption: string; createdAt: string }) => void;
  onOpenCustomizer?: () => void;
  previewSkipIntro?: boolean;
}

function getMarriageDuration(weddingDateStr?: string) {
  const start = weddingDateStr ? new Date(weddingDateStr) : new Date('2021-06-14');
  const now = new Date();
  if (Number.isNaN(start.getTime()) || start > now) {
    return { years: 0, months: 0, days: 0, totalDays: 0 };
  }
  let years = now.getFullYear() - start.getFullYear();
  let months = now.getMonth() - start.getMonth();
  let days = now.getDate() - start.getDate();

  if (days < 0) {
    months -= 1;
    const prevMonth = new Date(now.getFullYear(), now.getMonth(), 0);
    days += prevMonth.getDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  const totalDays = Math.floor((now.getTime() - start.getTime()) / 86400000);
  return { years, months, days, totalDays };
}

export function OurForeverStoryExperience({
  config,
  readOnlyRecipient = false,
  shareId,
  onUpdateCoupons,
  onSavePhotoBoothStrip,
  onOpenCustomizer,
  previewSkipIntro = false,
}: OurForeverStoryExperienceProps) {
  const exp = config.experience || {};
  const [hasEntered, setHasEntered] = useState(previewSkipIntro);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const timeline = useMemo(() => {
    if (exp.journeyTimeline && exp.journeyTimeline.length > 0) {
      return exp.journeyTimeline;
    }
    return [
      {
        id: 'jt1',
        date: 'Chapter 01',
        milestoneStage: 'First Meeting',
        title: 'Where Our Paths Crossed',
        location: exp.firstMeetingLocation || 'Our Beginning',
        description: exp.firstMeetingStory || 'A quiet moment that changed both our lives forever.',
        imageUrl: DEFAULT_MEDIA_ASSETS.memoryCafeImg,
      },
      {
        id: 'jt2',
        date: exp.weddingDate || config.birthdayDate,
        milestoneStage: 'Our Wedding Day',
        title: 'The Day We Said "I Do"',
        location: 'Surrounded By Grace',
        description: 'Exchanging rings, lifelong vows, and stepping into forever.',
        imageUrl: DEFAULT_MEDIA_ASSETS.surpriseRosesImg,
      },
    ];
  }, [exp.journeyTimeline, exp.firstMeetingLocation, exp.firstMeetingStory, exp.weddingDate, config.birthdayDate]);

  const [activeStageIdx, setActiveStageIdx] = useState(0);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [showPhotoBooth, setShowPhotoBooth] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  const weddingDateValue = exp.weddingDate || config.birthdayDate;
  const duration = useMemo(() => getMarriageDuration(weddingDateValue), [weddingDateValue]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    document.title = `Our Forever Story · ${config.senderName} & ${config.recipientName}`;
  }, [config.senderName, config.recipientName]);

  const enterStory = (withMusic: boolean) => {
    sound.primeAudio();
    setHasEntered(true);
    if (withMusic && config.bgMusicEnabled !== false) {
      sound.setThemeAtmosphere('waltz');
      sound.setMusicMode(config.musicType || 'synth');
      if ((config.musicType === 'upload' || config.musicType === 'url') && config.musicAudioUrl) {
        sound.setCustomAudio(config.musicAudioUrl);
      }
      sound.startBackgroundMusic({
        startTime: config.bgMusicStartTime ?? 0,
        endTime: config.bgMusicEndTime ?? 0,
        loop: config.bgMusicLoop !== false,
      });
    }
  };

  const handleRedeemPromise = (id: string) => {
    if (!onUpdateCoupons) return;
    sound.playSparkleChime();
    fireHeartConfetti();
    const updated = (config.coupons || []).map((c) =>
      c.id === id ? { ...c, redeemed: true, redeemedDate: new Date().toLocaleDateString() } : c
    );
    onUpdateCoupons(updated);
  };

  const handleCopyShare = () => {
    const url = shareId ? generateProjectShareUrl(shareId) : generateShareUrl(config);
    navigator.clipboard.writeText(url);
    setCopiedShare(true);
    sound.playSparkleChime();
    setTimeout(() => setCopiedShare(false), 2500);
  };

  const photos = (config.polaroids || []).filter((p) => Boolean(p.url?.trim()));
  const monogram =
    exp.coupleMonogram ||
    `${(config.senderName[0] || 'A').toUpperCase()} & ${(config.recipientName[0] || 'B').toUpperCase()}`;

  // =========================================================================
  // 1 & 2. EMBOSSED IVORY CREST COVER + INTERLOCKING GOLD WEDDING RINGS
  // =========================================================================
  if (!hasEntered) {
    return (
      <div className="min-h-screen relative overflow-hidden bg-[#FAF7F2] text-[#1C1917] flex items-center justify-center p-4 sm:p-8 font-lora">
        <CinematicVideoBackdrop
          category="marriage-anniversary"
          customVideoUrl={exp.cinematicVideoUrl}
          enabled={exp.cinematicBackdropEnabled !== false}
          position="absolute"
          intensity="soft"
        />
        <RomanticTouchOverlayCanvas
          category="marriage-anniversary"
          enabled={exp.touchTrailsEnabled !== false}
          ambientEnabled={false}
        />

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55 }}
          className="relative z-30 max-w-xl w-full rounded-sm bg-[#FFFDF9]/95 border border-[#D4AF37]/60 shadow-[0_24px_60px_rgba(28,25,23,0.1)] p-8 sm:p-12 text-center space-y-7"
        >
          <div className="border border-[#E5D3B3] p-6 sm:p-8 space-y-6">
            <p className="text-[11px] uppercase tracking-[0.28em] text-[#9A742B] font-semibold">
              {exp.anniversaryNumber || 'Marriage Anniversary Keepsake'}
            </p>

            {/* Animated Interlocking Champagne Gold Wedding Rings SVG */}
            <div className="flex justify-center py-2">
              <svg
                width="136"
                height="76"
                viewBox="0 0 136 76"
                fill="none"
                aria-label="Interlocking golden wedding rings"
              >
                <defs>
                  <linearGradient id="goldRingLeft" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#E6C987" />
                    <stop offset="50%" stopColor="#B8924A" />
                    <stop offset="100%" stopColor="#F3DC9E" />
                  </linearGradient>
                  <linearGradient id="goldRingRight" x1="1" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#F3DC9E" />
                    <stop offset="50%" stopColor="#B8924A" />
                    <stop offset="100%" stopColor="#8F6B29" />
                  </linearGradient>
                </defs>
                <motion.circle
                  cx="50"
                  cy="38"
                  r="25"
                  stroke="url(#goldRingLeft)"
                  strokeWidth="6"
                  initial={prefersReducedMotion ? false : { x: -10, opacity: 0.4 }}
                  animate={{ x: 0, opacity: 1 }}
                  transition={{ duration: 0.9, ease: 'easeOut' }}
                />
                <motion.circle
                  cx="86"
                  cy="38"
                  r="25"
                  stroke="url(#goldRingRight)"
                  strokeWidth="6"
                  initial={prefersReducedMotion ? false : { x: 10, opacity: 0.4 }}
                  animate={{ x: 0, opacity: 1 }}
                  transition={{ duration: 0.9, ease: 'easeOut' }}
                />
              </svg>
            </div>

            <div className="space-y-2">
              <div className="font-cormorant text-2xl italic text-[#9A742B]">{monogram}</div>
              <h1 className="font-cormorant text-4xl sm:text-5xl font-bold text-[#1C1917] leading-tight text-balance">
                Our Forever Story
              </h1>
              <p className="text-sm text-[#6B5D52]">
                {config.senderName} &amp; {config.recipientName} · Married {weddingDateValue}
              </p>
            </div>

            <div className="w-16 h-px bg-[#D4AF37]/60 mx-auto" />

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => enterStory(true)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 bg-[#1C1917] hover:bg-[#292524] text-[#FAF7F2] text-xs uppercase tracking-[0.18em] font-semibold cursor-pointer min-h-[44px] whitespace-nowrap"
              >
                <span>Open Memory Book</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#E6C987]" />
              </button>
              <button
                type="button"
                onClick={() => enterStory(false)}
                className="w-full sm:w-auto px-5 py-3.5 border border-[#D6C3A5] hover:bg-[#F5EFE6] text-[#574A3E] text-xs uppercase tracking-[0.16em] font-semibold cursor-pointer min-h-[44px] whitespace-nowrap"
              >
                Read Silently
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen relative text-[#1C1917] font-lora pb-24 ${
        exp.cinematicBackdropEnabled === false ? 'bg-[#FAF7F2]' : 'bg-[#FAF7F2]/45'
      }`}
    >
      <CinematicVideoBackdrop
        category="marriage-anniversary"
        customVideoUrl={exp.cinematicVideoUrl}
        enabled={exp.cinematicBackdropEnabled !== false}
        intensity="soft"
      />
      <RomanticTouchOverlayCanvas
        category="marriage-anniversary"
        enabled={exp.touchTrailsEnabled !== false}
        ambientEnabled={!prefersReducedMotion}
      />
      {/* Editorial Top Bar */}
      <header className="sticky top-0 z-30 bg-[#FAF7F2]/92 backdrop-blur-md border-b border-[#E5D7C3]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <span className="font-cormorant text-lg font-bold text-[#1C1917] whitespace-nowrap shrink-0">
            {monogram} · Our Forever Story
          </span>
          <nav className="hidden md:flex items-center gap-6 text-xs uppercase tracking-[0.16em] text-[#6B5D52] font-semibold">
            <a href="#anniv-years" className="hover:text-[#9A742B] whitespace-nowrap">Years</a>
            <a href="#anniv-journey" className="hover:text-[#9A742B] whitespace-nowrap">Our Journey</a>
            <a href="#anniv-lovebook" className="hover:text-[#9A742B] whitespace-nowrap">Love Book</a>
            <a href="#anniv-vows" className="hover:text-[#9A742B] whitespace-nowrap">Vows Letter</a>
            <a href="#anniv-future" className="hover:text-[#9A742B] whitespace-nowrap">Future</a>
          </nav>
          <button
            type="button"
            onClick={() => setHasEntered(false)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B5D52] hover:text-[#1C1917] cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Cover Crest</span>
          </button>
        </div>
      </header>

      {/* 3 & 4. WEDDING DATE REVEAL + LIVE YEARS-TOGETHER COUNTER */}
      <SceneTransitionStage mode="fade-blur">
        <section id="anniv-years" className="relative z-10 max-w-5xl mx-auto px-4 pt-14 pb-12 text-center space-y-8 scroll-mt-16">
          <div className="space-y-2">
            <p className="text-xs uppercase tracking-[0.26em] text-[#9A742B] font-semibold">
              {exp.anniversaryNumber || 'Marriage Anniversary'} · Since {weddingDateValue}
            </p>
            <h1 className="font-cormorant text-4xl sm:text-6xl font-bold text-[#1C1917] leading-tight text-balance">
              <AnimatedRecipientName
                name={`${config.senderName} & ${config.recipientName}`}
                styleMode={exp.cinematicTypographyStyle || 'gradient-sweep'}
                tone="champagne-gold"
              />
            </h1>
            <p className="text-base sm:text-lg italic text-[#574A3E] max-w-2xl mx-auto">
              {config.occasionSubheadline}
            </p>
          </div>

          {/* Years Together Heirloom Plaque */}
          <div className="max-w-3xl mx-auto bg-[#FFFDF9]/95 border border-[#D4AF37]/50 p-6 sm:p-8 shadow-sm space-y-4">
            <div className="flex items-center justify-center gap-2 text-xs uppercase tracking-[0.22em] text-[#9A742B] font-semibold">
              <Calendar className="w-3.5 h-3.5" />
              <span>Time Spent Hand In Hand</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                { label: 'Years Married', value: duration.years },
                { label: 'Months', value: duration.months },
                { label: 'Days', value: duration.days },
                { label: 'Total Days Together', value: duration.totalDays },
              ].map((item) => (
                <div key={item.label} className="bg-[#FAF4EB] border border-[#E6D6BE] p-4">
                  <div className="font-cormorant text-3xl sm:text-4xl font-bold text-[#1C1917] tabular-nums">
                    {item.value.toLocaleString()}
                  </div>
                  <div className="text-[11px] uppercase tracking-wider text-[#6B5D52] mt-1">
                    {item.label}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <InteractiveRomanticSymbols
            category="marriage-anniversary"
            recipientName={config.recipientName}
            senderName={config.senderName}
            enabled={exp.interactiveSymbolsEnabled !== false}
          />
        </section>
      </SceneTransitionStage>

      {/* 5 & 6. INTERACTIVE VISUAL "OUR JOURNEY" TIMELINE & FIRST MEETING MEMORIES */}
      <section id="anniv-journey" className="relative z-10 bg-[#F2EAE0]/92 border-y border-[#E2D4C0] py-16 px-4 scroll-mt-16">
        <div className="max-w-5xl mx-auto space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.24em] text-[#9A742B] font-semibold">
                Milestones From Day One To Forever
              </p>
              <h2 className="font-cormorant text-3xl sm:text-5xl font-bold text-[#1C1917]">
                Our Journey
              </h2>
            </div>

            {/* Interactive Milestone Tabs */}
            <div className="flex flex-wrap gap-2">
              {timeline.map((step, idx) => (
                <button
                  key={step.id || idx}
                  type="button"
                  onClick={() => setActiveStageIdx(idx)}
                  className={`px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors min-h-[40px] ${
                    activeStageIdx === idx
                      ? 'bg-[#1C1917] text-[#E6C987]'
                      : 'bg-[#FFFDF9] text-[#574A3E] border border-[#D8C7AE] hover:bg-[#FAF7F2]'
                  }`}
                >
                  {step.milestoneStage || `Chapter ${idx + 1}`}
                </button>
              ))}
            </div>
          </div>

          {/* Spotlight Milestone Spread */}
          {timeline[activeStageIdx] && (
            <motion.div
              key={timeline[activeStageIdx].id || activeStageIdx}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="grid grid-cols-1 lg:grid-cols-12 bg-[#FFFDF9] border border-[#D4AF37]/45 overflow-hidden shadow-md items-stretch"
            >
              <div className="lg:col-span-6 bg-[#EDE2D3] min-h-[260px]">
                <img
                  src={resolveAssetUrl(timeline[activeStageIdx].imageUrl, DEFAULT_MEDIA_ASSETS.memoryCafeImg)}
                  alt={timeline[activeStageIdx].title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full max-h-[380px] object-cover"
                />
              </div>
              <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <div className="text-xs uppercase tracking-[0.2em] text-[#9A742B] font-semibold">
                    {timeline[activeStageIdx].milestoneStage} · {timeline[activeStageIdx].date}
                  </div>
                  <h3 className="font-cormorant text-3xl font-bold text-[#1C1917]">
                    {timeline[activeStageIdx].title}
                  </h3>
                  {timeline[activeStageIdx].location && (
                    <div className="inline-flex items-center gap-1.5 text-xs text-[#6B5D52]">
                      <MapPin className="w-3.5 h-3.5 text-[#9A742B]" />
                      <span>{timeline[activeStageIdx].location}</span>
                    </div>
                  )}
                  <p className="text-base leading-[1.8] text-[#443B34] pt-2">
                    {timeline[activeStageIdx].description}
                  </p>
                </div>

                <div className="pt-4 border-t border-[#E6D6BE] flex items-center justify-between text-xs">
                  <button
                    type="button"
                    disabled={activeStageIdx === 0}
                    onClick={() => setActiveStageIdx((p) => Math.max(0, p - 1))}
                    className="font-semibold text-[#574A3E] hover:text-[#1C1917] disabled:opacity-40 cursor-pointer"
                  >
                    Previous Milestone
                  </button>
                  <span className="tabular-nums text-[#8B7866]">
                    {activeStageIdx + 1} / {timeline.length}
                  </span>
                  <button
                    type="button"
                    disabled={activeStageIdx === timeline.length - 1}
                    onClick={() => setActiveStageIdx((p) => Math.min(timeline.length - 1, p + 1))}
                    className="font-semibold text-[#9A742B] hover:text-[#1C1917] disabled:opacity-40 cursor-pointer"
                  >
                    Next Milestone
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {/* First Meeting Dedication */}
          {exp.firstMeetingStory && (
            <div className="bg-[#FFFDF9] border border-[#E2D4C0] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="space-y-1.5 max-w-2xl">
                <div className="text-xs uppercase tracking-[0.2em] text-[#9A742B] font-semibold">
                  First Meeting Memory · {exp.firstMeetingDate || 'The Beginning'}
                </div>
                <p className="text-base italic text-[#3F352E] leading-relaxed">
                  "{exp.firstMeetingStory}"
                </p>
              </div>
              {exp.firstMeetingLocation && (
                <div className="text-xs text-[#6B5D52] shrink-0 text-left sm:text-right">
                  <div className="font-semibold text-[#1C1917]">Where It Happened</div>
                  <div>{exp.firstMeetingLocation}</div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 7. HEIRLOOM WEDDING ALBUM (MOST BEAUTIFUL MOMENTS TOGETHER) */}
      {photos.length > 0 && (
        <section id="anniv-album" className="max-w-5xl mx-auto px-4 py-14 space-y-8 scroll-mt-16">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5D7C3] pb-4">
            <div>
              <p className="text-xs uppercase tracking-[0.24em] text-[#9A742B] font-semibold">
                Heirloom Wedding & Memory Album
              </p>
              <h2 className="font-cormorant text-3xl sm:text-4xl font-bold text-[#1C1917]">
                Most Beautiful Moments Together
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setShowPhotoBooth((p) => !p)}
              className="inline-flex items-center gap-2 px-4 py-2 border border-[#D4AF37]/60 bg-[#FFFDF9] hover:bg-[#FAF4EB] text-xs font-semibold text-[#574A3E] cursor-pointer min-h-[40px]"
            >
              <Camera className="w-4 h-4 text-[#9A742B]" />
              <span>{showPhotoBooth ? 'View Heirloom Album' : 'Anniversary Photo Booth'}</span>
            </button>
          </div>

          {showPhotoBooth ? (
            <PhotoBoothMode
              config={config}
              onSavePhotoBoothStrip={onSavePhotoBoothStrip}
              readOnlyRecipient={readOnlyRecipient}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {photos.map((photo, idx) => (
                <figure
                  key={photo.id || idx}
                  className="bg-[#FFFDF9] border border-[#E2D4C0] p-4 space-y-3 shadow-xs group"
                >
                  <div className="relative aspect-[4/3] overflow-hidden bg-[#F2EAE0]">
                    <img
                      src={photo.url}
                      alt={photo.caption || `Anniversary moment ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      onClick={() => setLightboxIdx(idx)}
                      className="w-full h-full object-cover cursor-zoom-in group-hover:scale-[1.02] transition-transform"
                    />
                    <button
                      type="button"
                      onClick={() => setLightboxIdx(idx)}
                      aria-label="Enlarge photograph"
                      className="absolute bottom-2.5 right-2.5 p-2 bg-black/60 text-white cursor-pointer"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <figcaption className="space-y-1">
                    {photo.caption && (
                      <div className="font-cormorant text-xl font-bold text-[#1C1917]">{photo.caption}</div>
                    )}
                    {photo.noteOnBack && (
                      <p className="text-xs italic text-[#6B5D52]">"{photo.noteOnBack}"</p>
                    )}
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 8. PERSONALISED ANNIVERSARY LETTER */}
      <section id="anniv-vows" className="max-w-3xl mx-auto px-4 py-10 scroll-mt-16">
        <article className="bg-[#FFFDF9] border border-[#D4AF37]/50 p-8 sm:p-12 shadow-sm space-y-6">
          <div className="text-center space-y-2 border-b border-[#EFE3D1] pb-5">
            <p className="text-xs uppercase tracking-[0.26em] text-[#9A742B] font-semibold">
              Anniversary Letter & Vows
            </p>
            <h2 className="font-cormorant text-3xl sm:text-4xl font-bold text-[#1C1917]">
              {config.loveLetterTitle}
            </h2>
          </div>

          <p className="text-base sm:text-lg leading-[1.9] text-[#332B24] whitespace-pre-line">
            {config.loveLetterBody}
          </p>

          <div className="pt-5 border-t border-[#EFE3D1] flex items-center justify-between">
            <span className="text-xs uppercase tracking-widest text-[#786B5E]">Forever Yours</span>
            <span className="font-cormorant italic text-3xl font-bold text-[#9A742B]">
              {config.senderName}
            </span>
          </div>
        </article>
      </section>

      {/* 8B. INTERACTIVE 3D LIVING LOVE BOOK (MARRIAGE ANNIVERSARY EDITION) */}
      {exp.loveBookEnabled !== false && (
        <LivingLoveBook3D config={config} sectionId="anniv-lovebook" />
      )}

      {/* 9. VOICE NOTE + FAVOURITE MEMORIES & PROMISES */}
      <VinylVoiceNotePlayer
        config={config}
        onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
        readOnlyRecipient={readOnlyRecipient}
      />

      {((config.reasons && config.reasons.length > 0) || (config.coupons && config.coupons.length > 0)) && (
        <section className="max-w-5xl mx-auto px-4 py-10 space-y-10">
          {config.reasons && config.reasons.length > 0 && (
            <div className="space-y-4">
              <h3 className="font-cormorant text-3xl font-bold text-[#1C1917] text-center">
                Favourite Memories & Gratitude
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {config.reasons.map((r) => (
                  <div key={r.id} className="bg-[#FFFDF9] border border-[#E5D7C3] p-6 space-y-2">
                    <div className="flex items-center gap-2 text-[#9A742B] font-cormorant text-xl font-bold">
                      <Heart className="w-4 h-4 fill-[#B8924A] text-[#B8924A]" />
                      <span>{r.title}</span>
                    </div>
                    <p className="text-sm text-[#574A3E] leading-relaxed">{r.message}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {config.coupons && config.coupons.length > 0 && (
            <div className="space-y-4">
              <h3 className="font-cormorant text-2xl font-bold text-[#1C1917] text-center">
                {config.occasionVoucherLabel || 'Anniversary Promises'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {config.coupons.map((c) => (
                  <div
                    key={c.id}
                    className="bg-[#FFFDF9] border border-[#D4AF37]/50 p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#9A742B] font-semibold">
                        <span className="inline-flex items-center gap-1">
                          <Ticket className="w-3.5 h-3.5" />
                          {c.code}
                        </span>
                        {c.redeemed && <span className="text-emerald-800">Honored</span>}
                      </div>
                      <h4 className="font-cormorant text-xl font-bold text-[#1C1917]">{c.title}</h4>
                      <p className="text-xs text-[#574A3E] leading-relaxed">{c.description}</p>
                    </div>
                    <button
                      type="button"
                      disabled={c.redeemed}
                      onClick={() => handleRedeemPromise(c.id)}
                      className={`w-full py-2.5 text-xs uppercase tracking-wider font-semibold cursor-pointer min-h-[40px] ${
                        c.redeemed
                          ? 'bg-[#F2EAE0] text-[#6B5D52] cursor-default'
                          : 'bg-[#1C1917] hover:bg-[#292524] text-[#E6C987]'
                      }`}
                    >
                      {c.redeemed ? 'Promise Redeemed' : 'Redeem Promise'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* 10 & 11. SONG DEDICATION + FUTURE TOGETHER SECTION */}
      <section id="anniv-future" className="max-w-5xl mx-auto px-4 py-10 space-y-6 scroll-mt-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
          <div className="md:col-span-7 bg-[#1C1917] text-[#FAF7F2] p-8 sm:p-10 space-y-4 flex flex-col justify-between">
            <div className="space-y-3">
              <p className="text-xs uppercase tracking-[0.24em] text-[#E6C987] font-semibold">
                Looking Ahead Together
              </p>
              <h2 className="font-cormorant text-3xl sm:text-4xl font-bold">
                {exp.futureTogetherTitle || 'Our Next Chapters Ahead'}
              </h2>
              <p className="text-sm sm:text-base text-[#E5DDD3] leading-relaxed">
                {exp.futureTogetherVision ||
                  'More quiet Sunday mornings, silver anniversaries, golden road trips, and growing gentler and prouder together.'}
              </p>
            </div>
            <div className="text-xs text-[#C8B9A6] pt-4 border-t border-white/15">
              Written for every anniversary yet to come
            </div>
          </div>

          <div className="md:col-span-5 bg-[#FFFDF9] border border-[#D4AF37]/50 p-8 flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-[#9A742B] font-semibold">
                <Music className="w-4 h-4" />
                <span>Our Wedding Waltz</span>
              </div>
              <h3 className="font-cormorant text-2xl font-bold text-[#1C1917]">
                {exp.anniversarySongTitle || 'Our Forever Melody'}
              </h3>
              <p className="text-xs text-[#6B5D52]">
                {exp.anniversarySongArtist || `${config.senderName} & ${config.recipientName}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                sound.setThemeAtmosphere('waltz');
                sound.toggleBackgroundMusic();
              }}
              className="w-full py-3 bg-[#9A742B] hover:bg-[#826020] text-white text-xs uppercase tracking-[0.16em] font-semibold cursor-pointer min-h-[44px]"
            >
              Toggle Anniversary Music
            </button>
          </div>
        </div>
      </section>

      {/* 12. EMOTIONAL ANNIVERSARY ENDING */}
      <section className="max-w-3xl mx-auto px-4 py-12 text-center">
        <div className="bg-[#FFFDF9] border-2 border-[#D4AF37]/60 p-8 sm:p-12 shadow-md space-y-5">
          <Sparkles className="w-6 h-6 text-[#B8924A] mx-auto" />
          <h2 className="font-cormorant text-3xl sm:text-5xl font-bold text-[#1C1917] text-balance">
            {config.finaleMessageTitle}
          </h2>
          <p className="text-base text-[#443B34] max-w-xl mx-auto leading-relaxed">
            {config.finaleMessageBody}
          </p>
          <blockquote className="p-5 bg-[#FAF4EB] border border-[#E5D3B3] font-cormorant italic text-xl text-[#1C1917]">
            "{config.finalePromise}"
          </blockquote>
          {exp.eternityClosingQuote && (
            <p className="text-xs italic text-[#786B5E]">{exp.eternityClosingQuote}</p>
          )}
          <div className="pt-3 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleCopyShare}
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#1C1917] hover:bg-[#292524] text-[#E6C987] text-xs uppercase tracking-[0.16em] font-semibold cursor-pointer min-h-[44px]"
            >
              {copiedShare ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
              <span>{copiedShare ? 'Link Copied' : 'Share Anniversary Book'}</span>
            </button>
            <button
              type="button"
              onClick={() => setHasEntered(false)}
              className="inline-flex items-center gap-2 px-5 py-3 border border-[#D6C3A5] text-[#574A3E] hover:bg-[#F5EFE6] text-xs uppercase tracking-[0.16em] font-semibold cursor-pointer min-h-[44px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Return To Crest</span>
            </button>
          </div>
        </div>
      </section>

      {/* Lightbox */}
      <AnimatePresence>
        {lightboxIdx !== null && photos[lightboxIdx] && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxIdx(null)}
            className="fixed inset-0 z-50 bg-black/88 flex items-center justify-center p-4"
          >
            <div onClick={(e) => e.stopPropagation()} className="max-w-3xl w-full bg-[#FFFDF9] border border-[#D4AF37]/60 p-4 space-y-3 relative">
              <button
                type="button"
                onClick={() => setLightboxIdx(null)}
                aria-label="Close photograph"
                className="absolute top-3 right-3 p-2 bg-[#1C1917] text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <img
                src={photos[lightboxIdx].url}
                alt={photos[lightboxIdx].caption || 'Wedding memory'}
                referrerPolicy="no-referrer"
                className="w-full max-h-[70vh] object-contain bg-[#F2EAE0]"
              />
              {photos[lightboxIdx].caption && (
                <p className="font-cormorant text-2xl text-center text-[#1C1917]">
                  {photos[lightboxIdx].caption}
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Owner Studio Trigger */}
      {!readOnlyRecipient && onOpenCustomizer && (
        <div className="fixed bottom-5 left-5 z-40">
          <button
            type="button"
            onClick={onOpenCustomizer}
            className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#1C1917] text-[#E6C987] border border-[#D4AF37]/50 text-xs font-semibold shadow-lg cursor-pointer min-h-[44px]"
          >
            <Wand2 className="w-4 h-4" />
            <span>Customize Story Book</span>
          </button>
        </div>
      )}

      <AudioController config={config} />
    </div>
  );
}

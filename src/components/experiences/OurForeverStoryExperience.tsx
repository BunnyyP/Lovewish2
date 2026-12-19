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
import { RomanticEnvelopeOpening } from '../RomanticEnvelopeOpening';
import { copyTextToClipboard } from '../../utils/clipboard';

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
  const [copyError, setCopyError] = useState('');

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
    const target = (config.coupons || []).find((c) => c.id === id);
    if (!target || target.redeemed) return;
    sound.playSparkleChime();
    fireHeartConfetti();
    const updated = (config.coupons || []).map((c) =>
      c.id === id ? { ...c, redeemed: true, redeemedDate: new Date().toLocaleDateString() } : c
    );
    onUpdateCoupons(updated);
  };

  const handleCopyShare = async () => {
    setCopyError('');
    const url = shareId ? generateProjectShareUrl(shareId) : generateShareUrl(config);
    const ok = await copyTextToClipboard(url);
    if (!ok) {
      setCopyError('Clipboard copy was blocked. Please copy the URL from your browser bar.');
      return;
    }
    setCopiedShare(true);
    sound.playSparkleChime();
    setTimeout(() => setCopiedShare(false), 2500);
  };

  const photos = (config.polaroids || []).filter((p) => Boolean(p.url?.trim()));
  const monogram =
    exp.coupleMonogram ||
    `${(config.senderName[0] || 'A').toUpperCase()} & ${(config.recipientName[0] || 'B').toUpperCase()}`;

  // =========================================================================
  // 1 & 2. CLOSED VELVET ROSE & CHAMPAGNE GOLD ANNIVERSARY ENVELOPE
  // =========================================================================
  if (!hasEntered) {
    return (
      <RomanticEnvelopeOpening
        config={config}
        mood="love"
        category="marriage-anniversary"
        eyebrowText={exp.anniversaryNumber || 'Marriage Anniversary Keepsake'}
        headlineText="Our Forever Story,"
        subtitleText={`${config.senderName} & ${config.recipientName} · Married ${weddingDateValue}`}
        sealLabel="OPEN"
        ctaLabel="Tap Envelope To Unseal Our Story"
        cardHeadline={monogram}
        cardSubline={config.loveLetterTitle || 'A keepsake of our vows, memories, and eternal love.'}
        onEnterExperience={(withMusic) => enterStory(withMusic)}
        onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
        readOnlyRecipient={readOnlyRecipient}
      />
    );
  }

  return (
    <div
      className={`min-h-screen relative text-[#063426] font-lora pb-24 ${
        exp.cinematicBackdropEnabled === false
          ? 'bg-gradient-to-b from-[#F4FBF7] via-[#E9F7F0] to-[#DBF0E5]'
          : 'bg-[#F4FBF7]/60'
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
      <header className="sticky top-0 z-30 bg-[#F4FBF7]/92 backdrop-blur-md border-b border-[#059669]/20">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-3">
          <span className="font-cormorant text-base sm:text-lg font-bold text-[#065F46] truncate max-w-[175px] sm:max-w-none">
            {monogram} · Our Forever Story
          </span>
          <nav className="hidden md:flex items-center gap-6 text-xs uppercase tracking-[0.16em] text-[#0F5132] font-semibold">
            <a href="#anniv-years" className="hover:text-[#B45309] transition-colors whitespace-nowrap">Years</a>
            <a href="#anniv-journey" className="hover:text-[#B45309] transition-colors whitespace-nowrap">Our Journey</a>
            <a href="#anniv-lovebook" className="hover:text-[#B45309] transition-colors whitespace-nowrap">Love Book</a>
            <a href="#anniv-vows" className="hover:text-[#B45309] transition-colors whitespace-nowrap">Vows Letter</a>
            <a href="#anniv-future" className="hover:text-[#B45309] transition-colors whitespace-nowrap">Future</a>
          </nav>
          <button
            type="button"
            onClick={() => setHasEntered(false)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#065F46] hover:text-[#B45309] cursor-pointer whitespace-nowrap shrink-0 min-h-[38px]"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">Replay</span>
            <span className="hidden sm:inline">Replay Envelope</span>
          </button>
        </div>
      </header>

      {/* 3 & 4. WEDDING DATE REVEAL + LIVE YEARS-TOGETHER COUNTER */}
      <SceneTransitionStage mode="fade-blur">
        <section id="anniv-years" className="relative z-10 max-w-5xl mx-auto px-4 pt-14 pb-12 text-center space-y-8 scroll-mt-16">
          <div className="space-y-2">
            <p className="text-xs uppercase tracking-[0.26em] text-[#047857] font-semibold">
              {exp.anniversaryNumber || 'Marriage Anniversary'} · Since {weddingDateValue}
            </p>
            <h1 className="font-cormorant text-4xl sm:text-6xl font-bold text-[#043927] leading-tight text-balance">
              <AnimatedRecipientName
                name={`${config.senderName} & ${config.recipientName}`}
                styleMode={exp.cinematicTypographyStyle || 'gradient-sweep'}
                tone="emerald-gold"
              />
            </h1>
            <p className="text-base sm:text-lg italic text-[#135D43] max-w-2xl mx-auto">
              {config.occasionSubheadline}
            </p>
          </div>

          {/* Years Together Heirloom Plaque */}
          <div className="max-w-3xl mx-auto bg-[#FAFDFB]/95 border border-[#D4AF37]/55 p-6 sm:p-8 shadow-[0_16px_40px_rgba(4,120,87,0.10)] space-y-4">
            <div className="flex items-center justify-center gap-2 text-xs uppercase tracking-[0.22em] text-[#B45309] font-semibold">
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
                <div key={item.label} className="bg-[#ECFDF5] border border-[#A7F3D0] p-4">
                  <div className="font-cormorant text-3xl sm:text-4xl font-bold text-[#065F46] tabular-nums">
                    {item.value.toLocaleString()}
                  </div>
                  <div className="text-[11px] uppercase tracking-wider text-[#047857] font-semibold mt-1">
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
      <section id="anniv-journey" className="relative z-10 bg-[#E6F6EE]/88 border-y border-[#A7F3D0] py-16 px-4 scroll-mt-16">
        <div className="max-w-5xl mx-auto space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.24em] text-[#B45309] font-semibold">
                Milestones From Day One To Forever
              </p>
              <h2 className="font-cormorant text-3xl sm:text-5xl font-bold text-[#043927]">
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
                      ? 'bg-gradient-to-r from-[#064E3B] to-[#047857] text-[#FDE68A]'
                      : 'bg-[#FAFDFB] text-[#065F46] border border-[#A7F3D0] hover:bg-[#ECFDF5]'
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
              className="grid grid-cols-1 lg:grid-cols-12 bg-[#FAFDFB] border border-[#D4AF37]/50 overflow-hidden shadow-md items-stretch"
            >
              <div className="lg:col-span-6 bg-[#D1FAE5] min-h-[260px]">
                <img
                  loading="lazy"
                  decoding="async"
                  src={resolveAssetUrl(timeline[activeStageIdx].imageUrl, DEFAULT_MEDIA_ASSETS.memoryCafeImg)}
                  alt={timeline[activeStageIdx].title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full max-h-[380px] object-cover"
                />
              </div>
              <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <div className="text-xs uppercase tracking-[0.2em] text-[#B45309] font-semibold">
                    {timeline[activeStageIdx].milestoneStage} · {timeline[activeStageIdx].date}
                  </div>
                  <h3 className="font-cormorant text-3xl font-bold text-[#043927]">
                    {timeline[activeStageIdx].title}
                  </h3>
                  {timeline[activeStageIdx].location && (
                    <div className="inline-flex items-center gap-1.5 text-xs text-[#047857]">
                      <MapPin className="w-3.5 h-3.5 text-[#B45309]" />
                      <span>{timeline[activeStageIdx].location}</span>
                    </div>
                  )}
                  <p className="text-base leading-[1.8] text-[#144333] pt-2">
                    {timeline[activeStageIdx].description}
                  </p>
                </div>

                <div className="pt-4 border-t border-[#A7F3D0] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    disabled={activeStageIdx === 0}
                    onClick={() => setActiveStageIdx((p) => Math.max(0, p - 1))}
                    className="min-h-[40px] flex items-center font-semibold text-[#065F46] hover:text-[#043927] disabled:opacity-40 cursor-pointer"
                  >
                    Previous Milestone
                  </button>
                  <span className="tabular-nums text-[#047857]">
                    {activeStageIdx + 1} / {timeline.length}
                  </span>
                  <button
                    type="button"
                    disabled={activeStageIdx === timeline.length - 1}
                    onClick={() => setActiveStageIdx((p) => Math.min(timeline.length - 1, p + 1))}
                    className="min-h-[40px] flex items-center font-semibold text-[#B45309] hover:text-[#043927] disabled:opacity-40 cursor-pointer"
                  >
                    Next Milestone
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {/* First Meeting Dedication */}
          {exp.firstMeetingStory && (
            <div className="bg-[#FAFDFB] border border-[#A7F3D0] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="space-y-1.5 max-w-2xl">
                <div className="text-xs uppercase tracking-[0.2em] text-[#B45309] font-semibold">
                  First Meeting Memory · {exp.firstMeetingDate || 'The Beginning'}
                </div>
                <p className="text-base italic text-[#144333] leading-relaxed">
                  "{exp.firstMeetingStory}"
                </p>
              </div>
              {exp.firstMeetingLocation && (
                <div className="text-xs text-[#047857] shrink-0 text-left sm:text-right">
                  <div className="font-semibold text-[#043927]">Where It Happened</div>
                  <div>{exp.firstMeetingLocation}</div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 7. HEIRLOOM WEDDING ALBUM (MOST BEAUTIFUL MOMENTS TOGETHER) */}
      {photos.length > 0 && (
        <section id="anniv-album" className="relative z-10 max-w-5xl mx-auto px-4 py-14 space-y-8 scroll-mt-16">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#A7F3D0] pb-4">
            <div>
              <p className="text-xs uppercase tracking-[0.24em] text-[#B45309] font-semibold">
                Heirloom Wedding &amp; Memory Album
              </p>
              <h2 className="font-cormorant text-3xl sm:text-4xl font-bold text-[#043927]">
                Most Beautiful Moments Together
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setShowPhotoBooth((p) => !p)}
              className="inline-flex items-center gap-2 px-4 py-2 border border-[#D4AF37]/60 bg-[#FAFDFB] hover:bg-[#ECFDF5] text-xs font-semibold text-[#065F46] cursor-pointer min-h-[40px]"
            >
              <Camera className="w-4 h-4 text-[#047857]" />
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
                  className="bg-[#FAFDFB] border border-[#A7F3D0] p-4 space-y-3 shadow-xs group"
                >
                  <div className="relative aspect-[4/3] overflow-hidden bg-[#ECFDF5]">
                    <img
                      loading="lazy"
                      decoding="async"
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
                      className="absolute bottom-2.5 right-2.5 p-2 bg-[#043927]/85 text-[#FDE68A] cursor-pointer"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <figcaption className="space-y-1">
                    {photo.caption && (
                      <div className="font-cormorant text-xl font-bold text-[#043927]">{photo.caption}</div>
                    )}
                    {photo.noteOnBack && (
                      <p className="text-xs italic text-[#047857]">"{photo.noteOnBack}"</p>
                    )}
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 8. PERSONALISED ANNIVERSARY LETTER */}
      <section id="anniv-vows" className="relative z-10 max-w-3xl mx-auto px-4 py-10 scroll-mt-16">
        <article className="bg-[#FAFDFB] border border-[#D4AF37]/55 p-8 sm:p-12 shadow-[0_18px_45px_rgba(4,120,87,0.10)] space-y-6">
          <div className="text-center space-y-2 border-b border-[#D1FAE5] pb-5">
            <p className="text-xs uppercase tracking-[0.26em] text-[#B45309] font-semibold">
              Anniversary Letter &amp; Vows
            </p>
            <h2 className="font-cormorant text-3xl sm:text-4xl font-bold text-[#043927]">
              {config.loveLetterTitle}
            </h2>
          </div>

          <p className="text-base sm:text-lg leading-[1.9] text-[#144333] whitespace-pre-line">
            {config.loveLetterBody}
          </p>

          <div className="pt-5 border-t border-[#D1FAE5] flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs uppercase tracking-widest text-[#047857]">Forever Yours</span>
            <span className="font-cormorant italic text-3xl font-bold text-[#B45309]">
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
        <section className="relative z-10 max-w-5xl mx-auto px-4 py-10 space-y-10">
          {config.reasons && config.reasons.length > 0 && (
            <div className="space-y-4">
              <h3 className="font-cormorant text-3xl font-bold text-[#043927] text-center">
                Favourite Memories &amp; Gratitude
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {config.reasons.map((r) => (
                  <div key={r.id} className="bg-[#FAFDFB] border border-[#A7F3D0] p-6 space-y-2 shadow-xs">
                    <div className="flex items-center gap-2 text-[#047857] font-cormorant text-xl font-bold">
                      <Heart className="w-4 h-4 fill-[#B45309] text-[#B45309]" />
                      <span>{r.title}</span>
                    </div>
                    <p className="text-sm text-[#144333] leading-relaxed">{r.message}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {config.coupons && config.coupons.length > 0 && (
            <div className="space-y-4">
              <h3 className="font-cormorant text-2xl font-bold text-[#043927] text-center">
                {config.occasionVoucherLabel || 'Anniversary Promises'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {config.coupons.map((c) => (
                  <div
                    key={c.id}
                    className="bg-[#FAFDFB] border border-[#D4AF37]/55 p-5 flex flex-col justify-between gap-4 shadow-xs"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#B45309] font-semibold">
                        <span className="inline-flex items-center gap-1">
                          <Ticket className="w-3.5 h-3.5" />
                          {c.code}
                        </span>
                        {c.redeemed && <span className="text-emerald-700">Honored</span>}
                      </div>
                      <h4 className="font-cormorant text-xl font-bold text-[#043927]">{c.title}</h4>
                      <p className="text-xs text-[#144333] leading-relaxed">{c.description}</p>
                    </div>
                    <button
                      type="button"
                      disabled={c.redeemed}
                      onClick={() => handleRedeemPromise(c.id)}
                      className={`w-full py-2.5 text-xs uppercase tracking-wider font-semibold cursor-pointer min-h-[40px] ${
                        c.redeemed
                          ? 'bg-[#ECFDF5] text-[#065F46] cursor-default border border-[#A7F3D0]'
                          : 'bg-gradient-to-r from-[#064E3B] to-[#047857] hover:brightness-110 text-[#FDE68A]'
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
      <section id="anniv-future" className="relative z-10 max-w-5xl mx-auto px-4 py-10 space-y-6 scroll-mt-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
          <div className="md:col-span-7 bg-gradient-to-br from-[#042F25] via-[#064E3B] to-[#021E17] text-[#ECFDF5] p-8 sm:p-10 space-y-4 flex flex-col justify-between border border-[#D4AF37]/40 shadow-xl">
            <div className="space-y-3">
              <p className="text-xs uppercase tracking-[0.24em] text-[#FDE68A] font-semibold">
                Looking Ahead Together
              </p>
              <h2 className="font-cormorant text-3xl sm:text-4xl font-bold text-white">
                {exp.futureTogetherTitle || 'Our Next Chapters Ahead'}
              </h2>
              <p className="text-sm sm:text-base text-[#D1FAE5] leading-relaxed">
                {exp.futureTogetherVision ||
                  'More quiet Sunday mornings, silver anniversaries, golden road trips, and growing gentler and prouder together.'}
              </p>
            </div>
            <div className="text-xs text-[#A7F3D0] pt-4 border-t border-white/15">
              Written for every anniversary yet to come
            </div>
          </div>

          <div className="md:col-span-5 bg-[#FAFDFB] border border-[#D4AF37]/55 p-8 flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-[#B45309] font-semibold">
                <Music className="w-4 h-4" />
                <span>Our Wedding Waltz</span>
              </div>
              <h3 className="font-cormorant text-2xl font-bold text-[#043927]">
                {exp.anniversarySongTitle || 'Our Forever Melody'}
              </h3>
              <p className="text-xs text-[#047857]">
                {exp.anniversarySongArtist || `${config.senderName} & ${config.recipientName}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                sound.setThemeAtmosphere('waltz');
                sound.toggleBackgroundMusic();
              }}
              className="w-full py-3 bg-gradient-to-r from-[#047857] to-[#B45309] hover:brightness-105 text-white text-xs uppercase tracking-[0.16em] font-semibold cursor-pointer min-h-[44px]"
            >
              Toggle Anniversary Music
            </button>
          </div>
        </div>
      </section>

      {/* 12. EMOTIONAL ANNIVERSARY ENDING */}
      <section className="relative z-10 max-w-3xl mx-auto px-4 py-12 text-center">
        <div className="bg-[#FAFDFB] border-2 border-[#D4AF37]/60 p-8 sm:p-12 shadow-[0_22px_55px_rgba(4,120,87,0.12)] space-y-5">
          <Sparkles className="w-6 h-6 text-[#B45309] mx-auto" />
          <h2 className="font-cormorant text-3xl sm:text-5xl font-bold text-[#043927] text-balance">
            {config.finaleMessageTitle}
          </h2>
          <p className="text-base text-[#144333] max-w-xl mx-auto leading-relaxed">
            {config.finaleMessageBody}
          </p>
          <blockquote className="p-5 bg-[#ECFDF5] border border-[#A7F3D0] font-cormorant italic text-xl text-[#064E3B]">
            "{config.finalePromise}"
          </blockquote>
          {exp.eternityClosingQuote && (
            <p className="text-xs italic text-[#047857]">{exp.eternityClosingQuote}</p>
          )}
          <div className="pt-3 flex flex-wrap items-center justify-center gap-3">
            {shareId && (
              <button
                type="button"
                onClick={handleCopyShare}
                className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-[#064E3B] to-[#047857] hover:brightness-110 text-[#FDE68A] text-xs uppercase tracking-[0.16em] font-semibold cursor-pointer min-h-[44px]"
              >
                {copiedShare ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
                <span>{copiedShare ? 'Link Copied' : 'Share Anniversary Book'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setHasEntered(false)}
              className="inline-flex items-center gap-2 px-5 py-3 border border-[#6EE7B7] text-[#065F46] hover:bg-[#ECFDF5] text-xs uppercase tracking-[0.16em] font-semibold cursor-pointer min-h-[44px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Seal &amp; Replay Envelope</span>
            </button>
          </div>
          {copyError && <p className="text-xs text-rose-700 font-medium">{copyError}</p>}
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
            <div onClick={(e) => e.stopPropagation()} className="max-w-3xl w-full bg-[#FAFDFB] border border-[#D4AF37]/60 p-4 space-y-3 relative">
              <button
                type="button"
                onClick={() => setLightboxIdx(null)}
                aria-label="Close photograph"
                className="absolute top-3 right-3 p-2 bg-[#064E3B] text-[#FDE68A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <img
                loading="lazy"
                decoding="async"
                src={photos[lightboxIdx].url}
                alt={photos[lightboxIdx].caption || 'Wedding memory'}
                referrerPolicy="no-referrer"
                className="w-full max-h-[70vh] object-contain bg-[#ECFDF5]"
              />
              {photos[lightboxIdx].caption && (
                <p className="font-cormorant text-2xl text-center text-[#043927]">
                  {photos[lightboxIdx].caption}
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Owner Studio Trigger */}
      {!readOnlyRecipient && onOpenCustomizer && (
        <div className="fixed bottom-3 left-3 sm:bottom-5 sm:left-5 z-40">
          <button
            type="button"
            onClick={onOpenCustomizer}
            className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-full bg-gradient-to-r from-[#064E3B] to-[#047857] text-[#FDE68A] border border-[#D4AF37]/50 text-xs font-semibold shadow-lg cursor-pointer min-h-[40px] sm:min-h-[44px]"
          >
            <Wand2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="sm:hidden">Customize</span>
            <span className="hidden sm:inline">Customize Story Book</span>
          </button>
        </div>
      )}

      <AudioController config={config} />
    </div>
  );
}

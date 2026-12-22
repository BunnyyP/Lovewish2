import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Calendar,
  Camera,
  Check,
  Heart,
  MapPin,
  Music,
  RotateCcw,
  Share2,
  Ticket,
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
import { AnimatedRecipientName, SceneTransitionStage } from '../cinematic/LiveAnimatedTypography';
import { RomanticEnvelopeOpening } from '../RomanticEnvelopeOpening';
import { copyTextToClipboard } from '../../utils/clipboard';
import {
  CinematicStoryScene,
  CinematicStoryStage,
  CinematicStoryStageChromeTone,
} from '../cinematic/CinematicStoryStage';
import { PaginatedMessageView } from '../cinematic/PaginatedMessageView';
import { MobileSlideDeck } from '../cinematic/MobileSlideDeck';
import { AnniversaryRings3D } from './AnniversaryRings3D';
import { Eternal3DPolaroidAlbum } from '../eternal-love-letter/Eternal3DPolaroidAlbum';

interface OurForeverStoryExperienceProps {
  config: SurpriseConfig;
  readOnlyRecipient?: boolean;
  shareId?: string;
  onUpdateCoupons?: (coupons: LoveCoupon[]) => void;
  onSavePhotoBoothStrip?: (strip: { id: string; url: string; caption: string; createdAt: string }) => void;
  onOpenCustomizer?: () => void;
  previewSkipIntro?: boolean;
  embedded?: boolean;
  disableHistorySync?: boolean;
  topBanner?: React.ReactNode;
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
  embedded = false,
  disableHistorySync = false,
  topBanner,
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

  useEffect(() => {
    return () => {
      sound.stopAllThemeAudio();
    };
  }, []);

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

  const foreverTone: CinematicStoryStageChromeTone = useMemo(
    () => ({
      isDark: false,
      surfaceClass:
        exp.cinematicBackdropEnabled === false
          ? 'bg-gradient-to-b from-[#FAF5EA] via-[#F4ECDC] to-[#EBE0C8] text-[#2B2114]'
          : 'bg-[#FAF5EA] text-[#2B2114]',
      borderClass: 'bg-[#FAF5EA]/90 border-[#C9A24B]/30',
      titleClass: 'text-[#3B2E1E] font-cormorant',
      mutedClass: 'text-[#7C5C20]',
      progressFillClass: 'bg-gradient-to-r from-[#8F6720] via-[#C9A24B] to-[#E6C97E]',
      primaryBtnClass: 'bg-gradient-to-r from-[#2D2318] to-[#4A3822] text-[#F5DEA0] hover:brightness-110',
      secondaryBtnClass: 'bg-[#FFFDF8] border border-[#D4AF37]/45 text-[#4A3822] hover:bg-[#F5ECDA]',
      dotActiveClass: 'bg-[#9A7228]',
      dotIdleClass: 'bg-[#C9A24B]/35',
    }),
    [exp.cinematicBackdropEnabled]
  );

  // =========================================================================
  // 1 & 2. CLOSED VELVET ROSE & CHAMPAGNE GOLD ANNIVERSARY ENVELOPE
  // =========================================================================
  if (!hasEntered) {
    return (
      <div className={`${embedded ? 'h-full' : 'min-h-[100vh] supports-[height:100svh]:min-h-[100svh] supports-[height:100dvh]:min-h-[100dvh]'} relative flex flex-col bg-[#1F1810]`}>
        {topBanner && (
          <div
            className="absolute inset-x-0 top-0 z-50 pointer-events-none px-2.5 sm:px-4 flex items-center"
            style={{ paddingTop: embedded ? '0.5rem' : 'max(0.5rem, env(safe-area-inset-top, 0px))' }}
          >
            {topBanner}
          </div>
        )}
        <div className="flex-1 min-h-0 flex flex-col">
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
        </div>
      </div>
    );
  }

  const foreverBackdrop = (
    <>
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
    </>
  );

  const storyScenes: CinematicStoryScene[] = [
    {
      id: 'anniv-years',
      label: 'Years',
      title: 'Time Hand In Hand',
      musicAtmosphere: 'waltz',
      sfx: 'ring',
      render: () => (
        <SceneTransitionStage mode="fade-blur">
          <section className="relative z-10 max-w-4xl mx-auto px-3 sm:px-4 py-1 sm:py-2 text-center space-y-2.5 sm:space-y-4">
            <div className="space-y-1">
              <div className="flex items-center justify-center gap-3 text-[10px] sm:text-[11px] uppercase tracking-[0.28em] text-[#8F6720] font-semibold">
                <span className="h-px w-8 sm:w-16 bg-[#C9A24B]/55" aria-hidden="true" />
                <span className="font-cormorant italic text-sm sm:text-base tracking-[0.18em] text-[#6E542B] normal-case">
                  {monogram}
                </span>
                <span className="h-px w-8 sm:w-16 bg-[#C9A24B]/55" aria-hidden="true" />
              </div>
              <p className="text-[10px] sm:text-[11px] uppercase tracking-[0.24em] text-[#8F6720] font-semibold">
                {exp.anniversaryNumber || 'Marriage Anniversary'} · Since {weddingDateValue}
              </p>
              <h1 className="font-cormorant text-[28px] sm:text-6xl font-bold text-[#2B2114] leading-[1.08] text-balance">
                <AnimatedRecipientName
                  name={`${config.senderName} & ${config.recipientName}`}
                  styleMode={exp.cinematicTypographyStyle || 'gradient-sweep'}
                  tone="champagne-gold"
                />
              </h1>
              <p className="hidden sm:block text-sm sm:text-base italic text-[#6E542B] max-w-xl mx-auto">
                {config.occasionSubheadline}
              </p>
            </div>

            {/* Signature 3D Interlocking Champagne-Gold Wedding Rings */}
            <AnniversaryRings3D
              monogram={monogram}
              weddingDate={weddingDateValue}
              senderName={config.senderName}
              recipientName={config.recipientName}
            />

            <div className="max-w-2xl mx-auto rounded-none sm:rounded-xs bg-[#FFFDF8]/94 backdrop-blur-sm border border-[#C9A24B]/60 ring-1 ring-inset ring-[#C9A24B]/22 p-2.5 sm:p-4 shadow-[0_14px_38px_rgba(124,92,32,0.09)] space-y-2">
              <div className="flex items-center justify-center gap-2 text-[10px] sm:text-[11px] uppercase tracking-[0.24em] text-[#8F6720] font-semibold">
                <Calendar className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span>Time Spent Hand In Hand</span>
              </div>
              <div className="grid grid-cols-4 divide-x divide-[#E5CFA0] border-t border-[#E5CFA0]/75 pt-2">
                {[
                  { label: 'Years', value: duration.years },
                  { label: 'Months', value: duration.months },
                  { label: 'Days', value: duration.days },
                  { label: 'Total', value: duration.totalDays },
                ].map((item) => (
                  <div key={item.label} className="px-1 sm:px-3 py-0.5 sm:py-1">
                    <div className="font-cormorant text-xl sm:text-3xl font-bold text-[#3B2E1E] tabular-nums leading-none">
                      {item.value.toLocaleString()}
                    </div>
                    <div className="text-[9px] sm:text-[11px] uppercase tracking-[0.16em] text-[#8F6720] font-semibold mt-1">
                      {item.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </SceneTransitionStage>
      ),
    },
    {
      id: 'anniv-journey',
      label: 'Our Journey',
      title: 'Milestones Together',
      render: () => (
        <section className="relative z-10 px-4 py-1 sm:py-2">
          <div className="max-w-5xl mx-auto space-y-3 sm:space-y-5">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-2 sm:gap-3 border-b border-[#C9A24B]/35 pb-2.5">
              <div>
                <p className="text-[10px] sm:text-xs uppercase tracking-[0.26em] text-[#8F6720] font-semibold">
                  Archival Plates · Day One To Forever
                </p>
                <h2 className="font-cormorant text-2xl sm:text-4xl font-bold text-[#2B2114]">
                  Our Journey
                </h2>
              </div>
              <div className="flex flex-wrap gap-1.5" data-story-no-swipe="true">
                {timeline.map((step, idx) => (
                  <button
                    key={step.id || idx}
                    type="button"
                    onClick={() => setActiveStageIdx(idx)}
                    className={`px-3 py-1.5 text-[11px] uppercase tracking-[0.14em] font-semibold rounded-none cursor-pointer transition-colors min-h-[34px] sm:min-h-[38px] ${
                      activeStageIdx === idx
                        ? 'bg-[#2D2318] text-[#F5DEA0] border border-[#2D2318]'
                        : 'bg-[#FFFDF8] text-[#4A3822] border border-[#C9A24B]/50 hover:bg-[#FAF2E1]'
                    }`}
                  >
                    {step.milestoneStage || `Plate ${idx + 1}`}
                  </button>
                ))}
              </div>
            </div>

            {timeline[activeStageIdx] && (
              <motion.div
                key={timeline[activeStageIdx].id || activeStageIdx}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="relative grid grid-cols-1 lg:grid-cols-12 rounded-none sm:rounded-xs bg-[#FFFDF8] border border-[#C9A24B]/60 ring-1 ring-inset ring-[#C9A24B]/22 overflow-hidden shadow-[0_14px_38px_rgba(124,92,32,0.10)] items-stretch"
              >
                <div className="lg:col-span-6 bg-[#EFE4CC] min-h-[155px] sm:min-h-[220px] p-2 sm:p-3 border-b lg:border-b-0 lg:border-r border-[#C9A24B]/35">
                  <img
                    loading="lazy"
                    decoding="async"
                    src={resolveAssetUrl(timeline[activeStageIdx].imageUrl, DEFAULT_MEDIA_ASSETS.memoryCafeImg)}
                    alt={timeline[activeStageIdx].title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full max-h-[185px] sm:max-h-[330px] object-cover border border-[#C9A24B]/35"
                  />
                </div>
                <div className="lg:col-span-6 p-3.5 sm:p-7 flex flex-col justify-between space-y-2.5 sm:space-y-4">
                  <div className="space-y-1.5 sm:space-y-2">
                    <div className="text-[10px] sm:text-xs uppercase tracking-[0.22em] text-[#8F6720] font-semibold">
                      {timeline[activeStageIdx].milestoneStage} · {timeline[activeStageIdx].date}
                    </div>
                    <h3 className="font-cormorant text-xl sm:text-3xl font-bold text-[#2B2114] leading-tight">
                      {timeline[activeStageIdx].title}
                    </h3>
                    {timeline[activeStageIdx].location && (
                      <div className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs text-[#6E542B]">
                        <MapPin className="w-3.5 h-3.5 text-[#8F6720]" />
                        <span>{timeline[activeStageIdx].location}</span>
                      </div>
                    )}
                    <p className="text-xs sm:text-base leading-[1.65] text-[#4A3822] pt-0.5 line-clamp-4 sm:line-clamp-none">
                      {timeline[activeStageIdx].description}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-[#E5CFA0] flex items-center justify-between gap-2 text-[11px] uppercase tracking-[0.14em]" data-story-no-swipe="true">
                    <button
                      type="button"
                      disabled={activeStageIdx === 0}
                      onClick={() => setActiveStageIdx((p) => Math.max(0, p - 1))}
                      className="min-h-[36px] flex items-center font-semibold text-[#6E542B] hover:text-[#2B2114] disabled:opacity-35 cursor-pointer"
                    >
                      Prev Plate
                    </button>
                    <span className="tabular-nums text-[#8F6720]">
                      0{activeStageIdx + 1} / 0{timeline.length}
                    </span>
                    <button
                      type="button"
                      disabled={activeStageIdx === timeline.length - 1}
                      onClick={() => setActiveStageIdx((p) => Math.min(timeline.length - 1, p + 1))}
                      className="min-h-[36px] flex items-center font-semibold text-[#8F6720] hover:text-[#2B2114] disabled:opacity-35 cursor-pointer"
                    >
                      Next Plate
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </div>
        </section>
      ),
    },
  ];

  if (photos.length > 0) {
    storyScenes.push({
      id: 'anniv-album',
      label: 'Album',
      title: 'Heirloom Album',
      musicAtmosphere: 'cello',
      render: () => (
        <section className="relative z-10 max-w-5xl mx-auto px-4 py-1 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2.5 border-b border-[#DFC9A6] pb-3">
            <div>
              <p className="text-[11px] uppercase tracking-[0.24em] text-[#8F6720] font-semibold">
                Heirloom Wedding &amp; Memory Album
              </p>
              <h2 className="font-cormorant text-2xl sm:text-4xl font-bold text-[#2B2114]">
                Most Beautiful Moments Together
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowPhotoBooth((p) => !p)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#D4AF37]/60 bg-[#FFFDF8] hover:bg-[#FAF2E1] text-xs font-semibold text-[#4A3822] cursor-pointer min-h-[40px]"
            >
              <Camera className="w-4 h-4 text-[#8F6720]" />
              <span>{showPhotoBooth ? 'View 3D Album' : 'Anniversary Photo Booth'}</span>
            </button>
          </div>
          {showPhotoBooth ? (
            <PhotoBoothMode
              config={config}
              onSavePhotoBoothStrip={onSavePhotoBoothStrip}
              readOnlyRecipient={readOnlyRecipient}
            />
          ) : (
            <Eternal3DPolaroidAlbum
              photos={photos}
              onOpenLightbox={(idx) => setLightboxIdx(idx)}
              recipientName={`${config.senderName} & ${config.recipientName}`}
            />
          )}
        </section>
      ),
    });
  }

  storyScenes.push({
    id: 'anniv-vows',
    label: 'Vows Letter',
    title: 'Anniversary Letter & Vows',
    render: () => (
      <section className="relative z-10 max-w-3xl mx-auto px-4 py-1 sm:py-2">
        <article className="relative rounded-none sm:rounded-xs bg-[#FFFDF8] border border-[#C9A24B]/60 p-5 sm:p-10 shadow-[0_18px_45px_rgba(124,92,32,0.10)] space-y-3.5 sm:space-y-5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-1.5 sm:inset-3 border border-[#C9A24B]/28"
          />
          <div className="relative text-center space-y-1 border-b border-[#E5CFA0] pb-3">
            <p className="text-[10px] sm:text-xs uppercase tracking-[0.26em] text-[#8F6720] font-semibold">
              Anniversary Letter &amp; Vows
            </p>
            <h2 className="font-cormorant text-2xl sm:text-4xl font-bold text-[#2B2114]">
              {config.loveLetterTitle}
            </h2>
          </div>

          <div className="relative">
            <PaginatedMessageView
              text={config.loveLetterBody}
              isDarkSurface={false}
              bodyClassName="text-[14px] sm:text-lg leading-[1.72] sm:leading-[1.82] text-[#4A3822]"
              accentDotClassName="bg-[#9A7228]"
              controlClassName="inline-flex items-center gap-1 px-3 py-1.5 rounded-none border border-[#C9A24B]/55 bg-[#FAF2E1] hover:bg-[#F2E4C8] text-xs font-semibold text-[#4A3822] min-h-[38px] cursor-pointer disabled:opacity-35 disabled:cursor-default transition-colors"
            />
          </div>

          <div className="relative pt-3 border-t border-[#E5CFA0] flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] uppercase tracking-[0.22em] text-[#6E542B]">Forever Yours</span>
            <span className="font-cormorant italic text-2xl sm:text-3xl font-bold text-[#8F6720]">
              {config.senderName}
            </span>
          </div>
        </article>
      </section>
    ),
  });

  if (exp.loveBookEnabled !== false) {
    storyScenes.push({
      id: 'anniv-lovebook',
      label: 'Love Book',
      title: 'Living Love Book',
      render: () => <LivingLoveBook3D config={config} sectionId="anniv-lovebook" />,
    });
  }

  storyScenes.push({
    id: 'anniv-voice',
    label: 'Voice',
    title: 'Voice Note & Gratitude',
    render: () => (
      <div className="space-y-6 px-4">
        <VinylVoiceNotePlayer
          config={config}
          onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
          readOnlyRecipient={readOnlyRecipient}
        />
        {config.reasons && config.reasons.length > 0 && (
          <div className="max-w-5xl mx-auto space-y-3.5">
            <h3 className="font-cormorant text-2xl sm:text-3xl font-bold text-[#2B2114] text-center">
              Favourite Memories &amp; Gratitude
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 sm:gap-4">
              {config.reasons.map((r) => (
                <div key={r.id} className="rounded-none bg-[#FFFDF8] border border-[#C9A24B]/45 ring-1 ring-inset ring-[#C9A24B]/18 p-3.5 sm:p-5 space-y-1.5 shadow-xs">
                  <div className="flex items-center gap-2 text-[#2B2114] font-cormorant text-lg sm:text-xl font-bold">
                    <Heart className="w-3.5 h-3.5 fill-[#C9A24B] text-[#8F6720]" />
                    <span>{r.title}</span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#4A3822] leading-relaxed">{r.message}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    ),
  });

  if (config.coupons && config.coupons.length > 0) {
    storyScenes.push({
      id: 'anniv-promises',
      label: 'Promises',
      title: config.occasionVoucherLabel || 'Anniversary Promises',
      render: () => (
        <section className="max-w-5xl mx-auto px-4 space-y-4 sm:space-y-5">
          <h3 className="font-cormorant text-2xl sm:text-4xl font-bold text-[#2B2114] text-center">
            {config.occasionVoucherLabel || 'Anniversary Promises'}
          </h3>
          <MobileSlideDeck
            items={config.coupons}
            itemLabel="Promise"
            tone="light"
            desktopClassName="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
            desktopMinWidthPx={640}
            getKey={(c) => c.id}
            renderItem={(c) => (
              <div
                key={c.id}
                className="rounded-none bg-[#FFFDF8] border border-[#C9A24B]/55 ring-1 ring-inset ring-[#C9A24B]/20 p-4 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4 shadow-xs"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] sm:text-[11px] uppercase tracking-[0.18em] text-[#8F6720] font-semibold border-b border-[#E5CFA0] pb-1.5">
                    <span className="inline-flex items-center gap-1">
                      <Ticket className="w-3.5 h-3.5" />
                      {c.code}
                    </span>
                    {c.redeemed && <span className="text-[#8F6720]">Honored</span>}
                  </div>
                  <h4 className="font-cormorant text-xl font-bold text-[#2B2114]">{c.title}</h4>
                  <p className="text-xs sm:text-sm text-[#4A3822] leading-relaxed">{c.description}</p>
                </div>
                <button
                  type="button"
                  disabled={c.redeemed}
                  onClick={() => handleRedeemPromise(c.id)}
                  className={`w-full py-2.5 rounded-none text-[11px] uppercase tracking-[0.18em] font-semibold cursor-pointer min-h-[42px] ${
                    c.redeemed
                      ? 'bg-[#FAF2E1] text-[#6E542B] cursor-default border border-[#C9A24B]/40'
                      : 'bg-[#2D2318] hover:bg-[#3F3122] text-[#F5DEA0] border border-[#2D2318]'
                  }`}
                >
                  {c.redeemed ? 'Promise Redeemed' : 'Redeem Promise'}
                </button>
              </div>
            )}
          />
        </section>
      ),
    });
  }

  storyScenes.push(
    {
      id: 'anniv-future',
      label: 'Future',
      title: 'Looking Ahead Together',
      render: () => (
        <section className="relative z-10 max-w-5xl mx-auto px-3 sm:px-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 sm:gap-5 items-stretch">
            <div className="md:col-span-7 rounded-none bg-gradient-to-br from-[#231B12] via-[#352818] to-[#1A130C] text-[#FAF3E4] p-4 sm:p-9 space-y-2.5 sm:space-y-4 flex flex-col justify-between border border-[#C9A24B]/55 ring-1 ring-inset ring-[#C9A24B]/22 shadow-xl">
              <div className="space-y-2 sm:space-y-3">
                <p className="text-[10px] sm:text-xs uppercase tracking-[0.26em] text-[#F2D58C] font-semibold">
                  Looking Ahead Together
                </p>
                <h2 className="font-cormorant text-2xl sm:text-4xl font-bold text-white leading-tight">
                  {exp.futureTogetherTitle || 'Our Next Chapters Ahead'}
                </h2>
                <p className="text-xs sm:text-base text-[#EFE2C4] leading-relaxed">
                  {exp.futureTogetherVision ||
                    'More quiet Sunday mornings, silver anniversaries, golden road trips, and growing gentler and prouder together.'}
                </p>
              </div>
              <div className="text-[11px] uppercase tracking-[0.18em] text-[#DFC486] pt-3 border-t border-[#C9A24B]/30">
                Written for every anniversary yet to come
              </div>
            </div>
            <div className="md:col-span-5 rounded-none bg-[#FFFDF8] border border-[#C9A24B]/60 ring-1 ring-inset ring-[#C9A24B]/22 p-4 sm:p-8 flex flex-col justify-between space-y-3 sm:space-y-4 shadow-[0_14px_38px_rgba(124,92,32,0.08)]">
              <div className="space-y-1.5 sm:space-y-2">
                <div className="inline-flex items-center gap-2 text-[10px] sm:text-xs uppercase tracking-[0.22em] text-[#8F6720] font-semibold">
                  <Music className="w-3.5 h-3.5" />
                  <span>Our Wedding Waltz</span>
                </div>
                <h3 className="font-cormorant text-xl sm:text-2xl font-bold text-[#2B2114]">
                  {exp.anniversarySongTitle || 'Our Forever Melody'}
                </h3>
                <p className="text-xs text-[#6E542B]">
                  {exp.anniversarySongArtist || `${config.senderName} & ${config.recipientName}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  sound.setThemeAtmosphere('waltz');
                  sound.toggleBackgroundMusic();
                }}
                className="w-full py-2.5 sm:py-3 rounded-none bg-gradient-to-r from-[#8F6720] via-[#C9A24B] to-[#8F6720] hover:brightness-105 text-[#1F1810] text-[11px] uppercase tracking-[0.18em] font-semibold cursor-pointer min-h-[42px]"
              >
                Toggle Anniversary Music
              </button>
            </div>
          </div>
        </section>
      ),
    },
    {
      id: 'anniv-finale',
      label: 'Finale',
      title: 'Forever Begins',
      render: () => (
        <section className="relative z-10 max-w-3xl mx-auto px-3 sm:px-4 text-center">
          <div className="relative rounded-none bg-[#FFFDF8] border border-[#C9A24B]/65 p-6 sm:p-12 shadow-[0_22px_55px_rgba(124,92,32,0.12)] space-y-3.5 sm:space-y-5">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-2 sm:inset-4 border border-[#C9A24B]/32"
            />
            <div className="relative flex items-center justify-center gap-3 text-[#8F6720]">
              <span className="h-px w-8 sm:w-14 bg-[#C9A24B]/55" aria-hidden="true" />
              <span className="font-cormorant italic text-base sm:text-lg tracking-[0.18em]">{monogram}</span>
              <span className="h-px w-8 sm:w-14 bg-[#C9A24B]/55" aria-hidden="true" />
            </div>
            <h2 className="relative font-cormorant text-[28px] sm:text-5xl font-bold text-[#2B2114] text-balance leading-tight">
              {config.finaleMessageTitle}
            </h2>
            <p className="relative text-xs sm:text-base text-[#4A3822] max-w-xl mx-auto leading-relaxed">
              {config.finaleMessageBody}
            </p>
            <blockquote className="relative py-3 sm:py-4 border-y border-[#C9A24B]/40 font-cormorant italic text-lg sm:text-2xl text-[#3B2E1E]">
              "{config.finalePromise}"
            </blockquote>
            {exp.eternityClosingQuote && (
              <p className="relative text-[11px] uppercase tracking-[0.18em] text-[#8F6720]">
                {exp.eternityClosingQuote}
              </p>
            )}
            <div className="relative pt-1.5 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
              {shareId && (
                <button
                  type="button"
                  onClick={handleCopyShare}
                  className="inline-flex items-center gap-2 px-5 py-2.5 sm:py-3 rounded-none bg-[#2D2318] hover:bg-[#3F3122] text-[#F5DEA0] text-[11px] uppercase tracking-[0.18em] font-semibold cursor-pointer min-h-[42px]"
                >
                  {copiedShare ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
                  <span>{copiedShare ? 'Link Copied' : 'Share Keepsake'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setHasEntered(false)}
                className="inline-flex items-center gap-2 px-5 py-2.5 sm:py-3 rounded-none border border-[#C9A24B]/65 text-[#4A3822] hover:bg-[#FAF2E1] text-[11px] uppercase tracking-[0.18em] font-semibold cursor-pointer min-h-[42px]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Seal &amp; Replay</span>
              </button>
            </div>
            {copyError && <p className="relative text-xs text-rose-700 font-medium">{copyError}</p>}
          </div>
        </section>
      ),
    }
  );

  return (
    <div className="font-lora text-[#2B2114]">
      <CinematicStoryStage
        theme="our-forever-story"
        scenes={storyScenes}
        storyTitle={`${monogram} · Forever Story`}
        chromeTone={foreverTone}
        transitionStyle="page-turn"
        onReplay={() => setHasEntered(false)}
        replayLabel="Replay Envelope"
        onShare={shareId ? handleCopyShare : undefined}
        shareCopied={copiedShare}
        onOpenCustomizer={!readOnlyRecipient ? onOpenCustomizer : undefined}
        topBanner={topBanner}
        embedded={embedded}
        disableHistorySync={disableHistorySync}
        historyParam="scene"
        reserveAudioCorner={false}
        backdrop={foreverBackdrop}
        headerActions={<AudioController config={config} compact={true} />}
        ariaLabel={`Our Forever Story for ${config.senderName} and ${config.recipientName}`}
      />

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
            <div onClick={(e) => e.stopPropagation()} className="max-w-3xl w-full rounded-2xl bg-[#FFFDF8] border border-[#D4AF37]/60 p-4 space-y-3 relative">
              <button
                type="button"
                onClick={() => setLightboxIdx(null)}
                aria-label="Close photograph"
                className="absolute top-3 right-3 p-2 rounded-full bg-[#2D2318] text-[#F5DEA0] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <img
                loading="lazy"
                decoding="async"
                src={photos[lightboxIdx].url}
                alt={photos[lightboxIdx].caption || 'Wedding memory'}
                referrerPolicy="no-referrer"
                className="w-full max-h-[70vh] object-contain rounded-xl bg-[#FAF2E1]"
              />
              {photos[lightboxIdx].caption && (
                <p className="font-cormorant text-2xl text-center text-[#2B2114]">
                  {photos[lightboxIdx].caption}
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}


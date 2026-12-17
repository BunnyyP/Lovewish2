import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  Calendar,
  Camera,
  Check,
  Crown,
  Heart,
  LockOpen,
  Maximize2,
  Music,
  RotateCcw,
  Share2,
  Sparkles,
  Stars,
  Wand2,
  X,
} from 'lucide-react';
import { SurpriseConfig } from '../../types';
import { sound } from '../../utils/audio';
import { fireFireworks, fireHeartConfetti } from '../../utils/confetti';
import { DEFAULT_MEDIA_ASSETS, resolveAssetUrl } from '../../utils/defaultAssets';
import { dataUrlToBlobUrl, getGoogleDriveEmbedUrl, isGoogleDriveUrl } from '../../utils/media';
import { AudioController } from '../AudioController';
import { PhotoBoothMode } from '../PhotoBoothMode';
import { VinylVoiceNotePlayer } from '../VoiceNoteStudio';
import { generateProjectShareUrl, generateShareUrl } from '../../utils/storage';
import { LivingLoveBook3D } from '../love-book/LivingLoveBook3D';
import { CinematicVideoBackdrop } from '../cinematic/CinematicVideoBackdrop';
import { RomanticTouchOverlayCanvas } from '../cinematic/RomanticTouchOverlayCanvas';
import { InteractiveRomanticSymbols } from '../cinematic/InteractiveRomanticSymbols';
import { AnimatedRecipientName, SceneTransitionStage } from '../cinematic/LiveAnimatedTypography';

interface TheBigQuestionExperienceProps {
  config: SurpriseConfig;
  readOnlyRecipient?: boolean;
  shareId?: string;
  onSavePhotoBoothStrip?: (strip: { id: string; url: string; caption: string; createdAt: string }) => void;
  onAnswerProposal?: (answer: 'yes' | 'thinking') => void;
  onOpenCustomizer?: () => void;
  previewSkipIntro?: boolean;
}

function extractYouTubeEmbed(url?: string): string | null {
  if (!url) return null;
  const m = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
  return m ? `https://www.youtube.com/embed/${m[1]}?autoplay=1&rel=0&modestbranding=1` : null;
}

function getCountdownParts(targetIso?: string, fallbackDate?: string) {
  const now = Date.now();
  let target = targetIso ? Date.parse(targetIso) : NaN;
  if (!Number.isFinite(target) && fallbackDate) {
    target = Date.parse(`${fallbackDate}T20:00:00`);
  }
  if (!Number.isFinite(target) || target <= now) {
    return { days: 0, hours: 0, mins: 0, secs: 0, arrived: true };
  }
  const diff = Math.floor((target - now) / 1000);
  return {
    days: Math.floor(diff / 86400),
    hours: Math.floor((diff % 86400) / 3600),
    mins: Math.floor((diff % 3600) / 60),
    secs: diff % 60,
    arrived: false,
  };
}

const RING_BOX_STYLES: Record<
  'velvet-burgundy' | 'midnight-sapphire' | 'champagne-gold',
  {
    label: string;
    outerGradient: string;
    innerCushion: string;
    border: string;
    clasp: string;
  }
> = {
  'velvet-burgundy': {
    label: 'Velvet Burgundy Box',
    outerGradient: 'from-[#4A0E22] via-[#2A0A18] to-[#1A050E]',
    innerCushion: 'from-[#2A0A18] via-[#3E0D1D] to-[#1D0710]',
    border: 'border-[#E09F98]/50',
    clasp: 'bg-[#F2D29B] text-[#2A0A18]',
  },
  'midnight-sapphire': {
    label: 'Midnight Sapphire Box',
    outerGradient: 'from-[#162044] via-[#0B1021] to-[#060914]',
    innerCushion: 'from-[#0E1530] via-[#1B264E] to-[#070B18]',
    border: 'border-[#F2D29B]/50',
    clasp: 'bg-[#F2D29B] text-[#0B1021]',
  },
  'champagne-gold': {
    label: 'Champagne Velvet Box',
    outerGradient: 'from-[#5C4426] via-[#3A2916] to-[#21170B]',
    innerCushion: 'from-[#362614] via-[#4D371F] to-[#1F150A]',
    border: 'border-[#F2D29B]/65',
    clasp: 'bg-[#FAF6F0] text-[#3A2916]',
  },
};

export function TheBigQuestionExperience({
  config,
  readOnlyRecipient = false,
  shareId,
  onSavePhotoBoothStrip,
  onAnswerProposal,
  onOpenCustomizer,
  previewSkipIntro = false,
}: TheBigQuestionExperienceProps) {
  const exp = config.experience || {};
  const [hasEntered, setHasEntered] = useState(previewSkipIntro);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [effectsEnabled, setEffectsEnabled] = useState(true);

  const hints = useMemo(() => {
    if (exp.mysteryHints && exp.mysteryHints.length > 0) {
      return exp.mysteryHints;
    }
    return [
      'Think back to the very first night we lost track of time talking...',
      'Every ordinary day since then has quietly led me to tonight.',
      'There is one question I have been carrying in my heart for you.',
    ];
  }, [exp.mysteryHints]);

  const [revealedCount, setRevealedCount] = useState(1);
  const [ringBoxOpen, setRingBoxOpen] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [flippedPhotoIds, setFlippedPhotoIds] = useState<Record<string, boolean>>({});
  const [showPhotoBooth, setShowPhotoBooth] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  const [countdown, setCountdown] = useState(() =>
    getCountdownParts(exp.proposalCountdownIso || exp.countdownTargetIso, config.birthdayDate)
  );

  // Respectful non-coercive Proposal State
  const [answerState, setAnswerState] = useState<'yes' | 'thinking' | null>(
    exp.proposalAnswered ?? null
  );
  const [thinkingIdx, setThinkingIdx] = useState(0);

  useEffect(() => {
    if (exp.proposalAnswered) {
      setAnswerState(exp.proposalAnswered);
    }
  }, [exp.proposalAnswered]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdown(
        getCountdownParts(exp.proposalCountdownIso || exp.countdownTargetIso, config.birthdayDate)
      );
    }, 1000);
    return () => clearInterval(id);
  }, [exp.proposalCountdownIso, exp.countdownTargetIso, config.birthdayDate]);

  useEffect(() => {
    document.title = `The Big Question · ${config.senderName} & ${config.recipientName}`;
  }, [config.senderName, config.recipientName]);

  const starSeeds = useMemo(
    () =>
      Array.from({ length: 34 }, (_, idx) => ({
        id: idx,
        cx: ((idx * 37 + 13) % 94) + 3,
        cy: ((idx * 29 + 11) % 88) + 6,
        r: idx % 4 === 0 ? 1.8 : 1.1,
        opacity: 0.35 + ((idx * 17) % 55) / 100,
      })),
    []
  );

  const enterStory = (withMusic: boolean) => {
    sound.primeAudio();
    sound.playSparkleChime();
    setHasEntered(true);
    if (withMusic && config.bgMusicEnabled !== false) {
      sound.setThemeAtmosphere('cinema');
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

  const handleOpenRingBox = () => {
    setRingBoxOpen((prev) => {
      const next = !prev;
      if (next) {
        sound.playSparkleChime();
        fireHeartConfetti();
      }
      return next;
    });
  };

  const handleSayYes = () => {
    setAnswerState('yes');
    sound.playCelebrationPop();
    fireHeartConfetti();
    setTimeout(() => fireFireworks(), 280);
    onAnswerProposal?.('yes');
  };

  const gentleResponses = useMemo(() => {
    if (exp.noGentleResponses && exp.noGentleResponses.length > 0) {
      return exp.noGentleResponses;
    }
    return [
      'Take every breath you need — there is zero rush when my heart is already yours.',
      'We can talk, hold hands, and stay right in this moment as long as you wish.',
      'Whenever you feel ready, I am standing right here waiting with all my love.',
    ];
  }, [exp.noGentleResponses]);

  const handleNeedMoment = () => {
    sound.playSparkleChime();
    setAnswerState('thinking');
    setThinkingIdx((prev) => (prev + 1) % gentleResponses.length);
    onAnswerProposal?.('thinking');
  };

  const handleCopyShare = () => {
    const url = shareId ? generateProjectShareUrl(shareId) : generateShareUrl(config);
    navigator.clipboard.writeText(url);
    setCopiedShare(true);
    sound.playSparkleChime();
    setTimeout(() => setCopiedShare(false), 2600);
  };

  const ringBoxStyle = RING_BOX_STYLES[exp.ringBoxStyle || 'velvet-burgundy'];
  const photos = (config.polaroids || []).filter((p) => Boolean(p.url?.trim()));
  const savedStrips = exp.photoBoothStrips || [];
  const ytGiftUrl =
    config.surpriseBoxMediaType === 'youtube'
      ? extractYouTubeEmbed(config.surpriseBoxYoutubeUrl || config.surpriseBoxMediaUrl)
      : null;
  const driveGiftUrl =
    config.surpriseBoxMediaType === 'drive' || isGoogleDriveUrl(config.surpriseBoxMediaUrl || '')
      ? getGoogleDriveEmbedUrl(config.surpriseBoxMediaUrl || '')
      : null;

  // =========================================================================
  // 1. STARRY MIDNIGHT ATMOSPHERIC INTRO
  // =========================================================================
  if (!hasEntered) {
    return (
      <div className="min-h-screen relative overflow-hidden bg-gradient-to-b from-[#070913] via-[#0B1021] to-[#2A0A18] text-[#FAF6F0] flex items-center justify-center p-4 sm:p-8 font-sans-clean">
        <CinematicVideoBackdrop
          category="proposal"
          customVideoUrl={exp.cinematicVideoUrl}
          enabled={exp.cinematicBackdropEnabled !== false}
          position="absolute"
          intensity="rich"
        />
        <RomanticTouchOverlayCanvas
          category="proposal"
          enabled={effectsEnabled && exp.touchTrailsEnabled !== false}
          ambientEnabled={!prefersReducedMotion}
        />

        {/* Atmospheric Starlight Field */}
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none fixed inset-0 w-full h-full opacity-75 z-[1]"
        >
          {starSeeds.map((s) => (
            <circle key={s.id} cx={s.cx} cy={s.cy} r={s.r * 0.25} fill="#F2D29B" opacity={s.opacity} />
          ))}
        </svg>

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="relative z-30 max-w-xl w-full rounded-2xl bg-[#0D1328]/90 backdrop-blur-md border border-[#F2D29B]/35 shadow-[0_28px_80px_rgba(0,0,0,0.65)] p-8 sm:p-12 text-center space-y-7"
        >
          <p className="text-xs uppercase tracking-[0.26em] text-[#E09F98] font-semibold">
            Under Tonight’s Stars · Only For {config.recipientName}
          </p>

          <div className="w-20 h-20 mx-auto rounded-full bg-gradient-to-br from-[#2A0A18] to-[#0B1021] border border-[#F2D29B]/50 flex items-center justify-center shadow-[0_0_32px_rgba(242,210,155,0.22)]">
            <Crown className="w-9 h-9 text-[#F2D29B]" />
          </div>

          <div className="space-y-3">
            <h1 className="font-serif-romantic text-4xl sm:text-5xl font-bold text-[#FAF6F0] leading-tight text-balance">
              The Big Question
            </h1>
            <p className="text-sm sm:text-base text-[#DED2C4] max-w-md mx-auto leading-relaxed">
              {config.senderName} gathered tonight’s sky, our quietest whispers, and one life-changing promise just for you.
            </p>
          </div>

          <div className="w-16 h-px bg-[#F2D29B]/40 mx-auto" />

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => enterStory(true)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-gradient-to-r from-[#E09F98] via-[#F2D29B] to-[#D9A760] hover:brightness-105 text-[#0B1021] text-xs uppercase tracking-[0.16em] font-bold shadow-lg cursor-pointer min-h-[44px] whitespace-nowrap"
            >
              <span>Begin Tonight’s Story</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => enterStory(false)}
              className="w-full sm:w-auto px-5 py-3.5 rounded-full border border-[#F2D29B]/35 hover:bg-white/5 text-[#EADBC8] text-xs uppercase tracking-[0.14em] font-semibold cursor-pointer min-h-[44px] whitespace-nowrap"
            >
              Enter Silently
            </button>
          </div>

          {!readOnlyRecipient && onOpenCustomizer && (
            <button
              type="button"
              onClick={onOpenCustomizer}
              className="text-xs text-[#F2D29B] hover:underline cursor-pointer"
            >
              Customize Proposal Details in Studio
            </button>
          )}
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen relative overflow-x-hidden bg-gradient-to-b from-[#070913] via-[#0B1021] to-[#2A0A18] text-[#FAF6F0] font-sans-clean pb-24">
      {/* Layer 1 + Layer 2: Midnight Starlight Aurora Video Backdrop */}
      <CinematicVideoBackdrop
        category="proposal"
        customVideoUrl={exp.cinematicVideoUrl}
        enabled={exp.cinematicBackdropEnabled !== false}
        intensity="rich"
      />

      {/* Layer 3 + Layer 5: Shooting Stars, Twinkling Dust & Interactive Touch Trails */}
      <RomanticTouchOverlayCanvas
        category="proposal"
        enabled={effectsEnabled && exp.touchTrailsEnabled !== false}
        ambientEnabled={!prefersReducedMotion}
      />

      {/* Subtle Ambient Midnight Starfield */}
      {effectsEnabled && !prefersReducedMotion && (
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none fixed inset-0 w-full h-full z-0 opacity-60"
        >
          {starSeeds.map((s) => (
            <circle key={s.id} cx={s.cx} cy={s.cy} r={s.r * 0.22} fill="#F2D29B" opacity={s.opacity} />
          ))}
        </svg>
      )}

      {/* 2. STICKY MINIMAL CHAPTER HEADER */}
      <header className="sticky top-0 z-30 bg-[#070913]/88 backdrop-blur-md border-b border-[#F2D29B]/20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <span className="font-serif-romantic text-lg font-bold text-[#F2D29B] whitespace-nowrap shrink-0">
            {config.senderName} &amp; {config.recipientName}
          </span>

          <nav
            aria-label="Proposal story chapters"
            className="hidden md:flex items-center gap-6 text-xs font-medium text-[#D8CBB8]"
          >
            <a href="#prop-hints" className="hover:text-[#F2D29B] transition-colors whitespace-nowrap">
              Whispers
            </a>
            <a href="#prop-ring" className="hover:text-[#F2D29B] transition-colors whitespace-nowrap">
              Velvet Box
            </a>
            <a href="#prop-lovebook" className="hover:text-[#F2D29B] transition-colors whitespace-nowrap">
              Love Book
            </a>
            <a href="#prop-memories" className="hover:text-[#F2D29B] transition-colors whitespace-nowrap">
              Memories
            </a>
            <a href="#prop-question" className="hover:text-[#F2D29B] transition-colors whitespace-nowrap">
              The Question
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setEffectsEnabled((v) => !v)}
              className="hidden sm:inline-flex items-center px-3 py-1.5 rounded-full border border-[#F2D29B]/30 text-xs font-medium text-[#EADBC8] hover:bg-white/5 cursor-pointer whitespace-nowrap"
            >
              {effectsEnabled ? 'Stars On' : 'Stars Off'}
            </button>
            <button
              type="button"
              onClick={() => setHasEntered(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#F2D29B]/30 text-xs font-semibold text-[#F2D29B] hover:bg-white/5 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Replay Intro</span>
            </button>
          </div>
        </div>
      </header>

      {/* HERO + 4. ANIMATED CONSTELLATION NIGHT SKY */}
      <SceneTransitionStage mode="light-burst">
        <section className="relative z-10 max-w-5xl mx-auto px-4 pt-14 pb-10 text-center space-y-8">
          <div className="space-y-3">
            <p className="text-xs uppercase tracking-[0.26em] text-[#E09F98] font-semibold">
              Written In Tonight’s Sky · {config.birthdayDate}
            </p>
            <h1 className="font-serif-romantic text-4xl sm:text-6xl font-bold text-[#FAF6F0] leading-tight text-balance">
              {(config.occasionHeadlinePrefix || 'My Dearest').replace(/,+$/, '')},{' '}
              <AnimatedRecipientName
                name={config.recipientName}
                styleMode={exp.cinematicTypographyStyle || 'cinematic'}
                tone="starlight-gold"
                className="italic"
              />
            </h1>
            <p className="text-base sm:text-lg text-[#D8CBB8] max-w-2xl mx-auto leading-relaxed">
              {config.occasionSubheadline}
            </p>
          </div>

          {/* Interactive Constellation Dedication Plate */}
          <div className="max-w-3xl mx-auto rounded-2xl bg-[#0D1328]/85 border border-[#F2D29B]/30 p-6 sm:p-8 shadow-xl space-y-4">
            <div className="flex items-center justify-center gap-2 text-xs uppercase tracking-[0.22em] text-[#F2D29B] font-semibold">
              <Stars className="w-4 h-4" />
              <span>Constellation Of Us</span>
            </div>
            <svg
              viewBox="0 0 600 130"
              className="w-full max-w-xl mx-auto h-28"
              aria-label={`Constellation connecting ${config.senderName} and ${config.recipientName}`}
            >
              <motion.path
                d="M70 85 L165 42 L255 72 L345 36 L440 74 L530 45"
                fill="none"
                stroke="rgba(242, 210, 155, 0.5)"
                strokeWidth="1.4"
                strokeDasharray="4 4"
                initial={prefersReducedMotion ? false : { pathLength: 0 }}
                whileInView={{ pathLength: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 1.4, ease: 'easeOut' }}
              />
              {[
                { x: 70, y: 85, r: 4.5, label: config.senderName },
                { x: 165, y: 42, r: 3 },
                { x: 255, y: 72, r: 3.5 },
                { x: 345, y: 36, r: 4 },
                { x: 440, y: 74, r: 3 },
                { x: 530, y: 45, r: 4.5, label: config.recipientName },
              ].map((node, i) => (
                <g key={i}>
                  <circle cx={node.x} cy={node.y} r={node.r + 4} fill="rgba(224,159,152,0.18)" />
                  <circle cx={node.x} cy={node.y} r={node.r} fill="#F2D29B" />
                  {node.label && (
                    <text
                      x={node.x}
                      y={node.y + 22}
                      textAnchor="middle"
                      fill="#EADBC8"
                      fontSize="12"
                      fontFamily="Cormorant Garamond, Georgia, serif"
                    >
                      {node.label}
                    </text>
                  )}
                </g>
              ))}
            </svg>
          </div>

          <InteractiveRomanticSymbols
            category="proposal"
            recipientName={config.recipientName}
            senderName={config.senderName}
            enabled={exp.interactiveSymbolsEnabled !== false}
            className="mt-6"
          />
        </section>
      </SceneTransitionStage>

      {/* 3. INTERACTIVE MYSTERY HINTS */}
      <section id="prop-hints" className="relative z-10 max-w-4xl mx-auto px-4 py-10 scroll-mt-16 space-y-6">
        <div className="text-center space-y-2">
          <p className="text-xs uppercase tracking-[0.24em] text-[#E09F98] font-semibold">
            Before You Reach The Final Surprise
          </p>
          <h2 className="font-serif-romantic text-3xl sm:text-4xl font-bold text-[#FAF6F0]">
            Whispers Along The Way
          </h2>
          <p className="text-xs sm:text-sm text-[#C7B9A7]">
            Tap each veil below to uncover what brought us to tonight.
          </p>
        </div>

        <div className="space-y-4">
          {hints.map((hint, idx) => {
            const isRevealed = idx < revealedCount;
            const isNext = idx === revealedCount - 1 && revealedCount < hints.length;
            return (
              <motion.div
                key={idx}
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                className={`rounded-2xl border p-5 sm:p-6 transition-all ${
                  isRevealed
                    ? 'bg-[#121933]/90 border-[#F2D29B]/40'
                    : 'bg-[#0B1021]/60 border-white/10'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="text-[11px] uppercase tracking-[0.2em] text-[#E09F98] font-semibold tabular-nums">
                      Whisper 0{idx + 1}
                    </div>
                    {isRevealed ? (
                      <p className="font-cormorant italic text-xl sm:text-2xl text-[#FAF6F0] leading-relaxed">
                        "{hint}"
                      </p>
                    ) : (
                      <p className="text-sm text-[#9B8F82] italic">
                        Reveal the previous whisper to unlock this secret.
                      </p>
                    )}
                  </div>

                  {isNext && (
                    <button
                      type="button"
                      onClick={() => {
                        sound.playSparkleChime();
                        setRevealedCount((prev) => Math.min(hints.length, prev + 1));
                      }}
                      className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#F2D29B] hover:bg-[#FAF6F0] text-[#0B1021] text-xs font-bold cursor-pointer min-h-[40px] whitespace-nowrap"
                    >
                      <LockOpen className="w-3.5 h-3.5" />
                      <span>Reveal Next Whisper</span>
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* 5. VELVET RING BOX OPENING */}
      <section id="prop-ring" className="relative z-10 max-w-4xl mx-auto px-4 py-12 scroll-mt-16 text-center space-y-6">
        <div className="space-y-2">
          <p className="text-xs uppercase tracking-[0.24em] text-[#F2D29B] font-semibold">
            {ringBoxStyle.label}
          </p>
          <h2 className="font-serif-romantic text-3xl sm:text-5xl font-bold text-[#FAF6F0]">
            A Keepsake Held Inside
          </h2>
        </div>

        {!ringBoxOpen ? (
          <button
            type="button"
            onClick={handleOpenRingBox}
            className={`mx-auto max-w-sm w-full rounded-3xl bg-gradient-to-br ${ringBoxStyle.outerGradient} border ${ringBoxStyle.border} p-10 shadow-[0_24px_70px_rgba(0,0,0,0.6)] hover:scale-[1.02] transition-transform cursor-pointer flex flex-col items-center gap-5`}
          >
            <div className="w-20 h-20 rounded-full border border-[#F2D29B]/50 bg-black/25 flex items-center justify-center">
              <Sparkles className="w-9 h-9 text-[#F2D29B]" />
            </div>
            <div className="space-y-1.5">
              <div className="font-serif-romantic text-2xl font-bold text-[#FAF6F0]">
                Tap To Open Velvet Box
              </div>
              <p className="text-xs text-[#D8CBB8]">
                A promise crafted only for {config.recipientName}
              </p>
            </div>
            <span className={`px-5 py-2 rounded-full text-xs font-bold ${ringBoxStyle.clasp}`}>
              Unclasp Box
            </span>
          </button>
        ) : (
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            className={`rounded-3xl bg-gradient-to-b ${ringBoxStyle.innerCushion} border ${ringBoxStyle.border} p-7 sm:p-10 shadow-[0_24px_80px_rgba(0,0,0,0.65)] space-y-6`}
          >
            <div className="flex items-center justify-between border-b border-white/15 pb-3">
              <span className="text-xs uppercase tracking-[0.2em] text-[#F2D29B] font-semibold">
                Forever Promise Ring
              </span>
              <button
                type="button"
                onClick={() => setRingBoxOpen(false)}
                className="text-xs text-[#D8CBB8] hover:text-white cursor-pointer"
              >
                Close Lid
              </button>
            </div>

            {/* Radiant Diamond & Rose-Gold Solitaire Ring SVG */}
            <div className="flex justify-center py-2">
              <svg width="132" height="132" viewBox="0 0 132 132" fill="none" aria-label="Glowing engagement ring">
                <defs>
                  <radialGradient id="ringHalo" cx="50%" cy="35%" r="55%">
                    <stop offset="0%" stopColor="rgba(242,210,155,0.45)" />
                    <stop offset="100%" stopColor="rgba(242,210,155,0)" />
                  </radialGradient>
                  <linearGradient id="roseGoldBand" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#F2D29B" />
                    <stop offset="50%" stopColor="#E09F98" />
                    <stop offset="100%" stopColor="#C9887F" />
                  </linearGradient>
                </defs>
                <circle cx="66" cy="54" r="52" fill="url(#ringHalo)" />
                <circle cx="66" cy="76" r="31" stroke="url(#roseGoldBand)" strokeWidth="7" />
                <polygon
                  points="66,22 84,38 76,52 56,52 48,38"
                  fill="#FAF6F0"
                  stroke="#F2D29B"
                  strokeWidth="2"
                />
                <polyline points="48,38 84,38" stroke="#E09F98" strokeWidth="1.3" />
                <polyline points="66,22 61,38 66,52 71,38 66,22" stroke="#D4AF37" strokeWidth="1.2" fill="none" />
              </svg>
            </div>

            {config.surpriseBoxMediaType === 'image' && config.surpriseBoxMediaUrl && (
              <div className="rounded-2xl overflow-hidden bg-black/40 border border-white/10 max-w-xl mx-auto">
                <img
                  src={resolveAssetUrl(config.surpriseBoxMediaUrl, DEFAULT_MEDIA_ASSETS.surpriseRosesImg)}
                  alt="Proposal keepsake memory"
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[340px] object-cover"
                />
              </div>
            )}

            {config.surpriseBoxMediaType === 'video' && config.surpriseBoxMediaUrl && !driveGiftUrl && (
              <video
                src={dataUrlToBlobUrl(config.surpriseBoxMediaUrl)}
                controls
                playsInline
                className="w-full max-w-xl mx-auto max-h-[340px] rounded-2xl bg-black"
              />
            )}

            {ytGiftUrl && (
              <div className="aspect-video max-w-xl mx-auto rounded-2xl overflow-hidden bg-black">
                <iframe src={ytGiftUrl} title="Proposal Video" allowFullScreen className="w-full h-full border-0" />
              </div>
            )}

            {driveGiftUrl && (
              <div className="aspect-video max-w-xl mx-auto rounded-2xl overflow-hidden bg-black">
                <iframe src={driveGiftUrl} title="Proposal Video" allowFullScreen className="w-full h-full border-0" />
              </div>
            )}

            {config.surpriseBoxMediaCaption && (
              <p className="font-cormorant italic text-2xl text-[#FAF6F0] max-w-xl mx-auto">
                "{config.surpriseBoxMediaCaption}"
              </p>
            )}
          </motion.div>
        )}
      </section>

      {/* 6. HEARTFELT PROPOSAL LETTER */}
      <section id="prop-letter" className="relative z-10 max-w-3xl mx-auto px-4 py-10 scroll-mt-16">
        <article className="rounded-2xl bg-[#10172F]/92 border border-[#F2D29B]/35 p-7 sm:p-12 shadow-xl space-y-6">
          <div className="space-y-2 border-b border-white/10 pb-5 text-center">
            <p className="text-xs uppercase tracking-[0.24em] text-[#E09F98] font-semibold">
              From My Heart To Yours
            </p>
            <h2 className="font-serif-romantic text-3xl sm:text-4xl font-bold text-[#FAF6F0]">
              {config.loveLetterTitle}
            </h2>
          </div>

          <p className="font-cormorant text-xl sm:text-2xl leading-[1.85] text-[#EFE6DA] whitespace-pre-line">
            {config.loveLetterBody}
          </p>

          <div className="pt-5 border-t border-white/10 flex items-center justify-between">
            <span className="text-xs uppercase tracking-widest text-[#C7B9A7]">With All My Love</span>
            <span className="font-serif-romantic italic text-3xl font-bold text-[#F2D29B]">
              {config.senderName}
            </span>
          </div>
        </article>
      </section>

      {/* 6B. INTERACTIVE 3D LIVING LOVE BOOK (STARLIT PROPOSAL EDITION) */}
      {exp.loveBookEnabled !== false && (
        <LivingLoveBook3D config={config} sectionId="prop-lovebook" />
      )}

      {/* 7. PERSONAL VOICE MESSAGE */}
      <div className="relative z-10">
        <VinylVoiceNotePlayer
          config={config}
          onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
          readOnlyRecipient={readOnlyRecipient}
        />
      </div>

      {/* 8. SPECIAL MEMORIES & PHOTO BOOTH */}
      {(photos.length > 0 || savedStrips.length > 0 || !readOnlyRecipient) && (
        <section id="prop-memories" className="relative z-10 max-w-5xl mx-auto px-4 py-12 scroll-mt-16 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <p className="text-xs uppercase tracking-[0.24em] text-[#E09F98] font-semibold">
                Every Step Toward Tonight
              </p>
              <h2 className="font-serif-romantic text-3xl sm:text-4xl font-bold text-[#FAF6F0]">
                Our Special Memories
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setShowPhotoBooth((p) => !p)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#F2D29B]/40 bg-[#121933] hover:bg-[#1B2447] text-xs font-semibold text-[#F2D29B] cursor-pointer min-h-[40px]"
            >
              <Camera className="w-4 h-4" />
              <span>{showPhotoBooth ? 'View Polaroid Gallery' : 'Proposal Photo Booth'}</span>
            </button>
          </div>

          {showPhotoBooth ? (
            <PhotoBoothMode
              config={config}
              onSavePhotoBoothStrip={onSavePhotoBoothStrip}
              readOnlyRecipient={readOnlyRecipient}
            />
          ) : (
            <div className="space-y-8">
              {photos.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {photos.map((photo, idx) => {
                    const isFlipped = Boolean(flippedPhotoIds[photo.id] && photo.noteOnBack);
                    return (
                      <div
                        key={photo.id || idx}
                        className="rounded-2xl bg-[#10172F]/90 border border-[#F2D29B]/25 p-3.5 space-y-3 group"
                      >
                        <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-[#070913]">
                          {isFlipped ? (
                            <div
                              onClick={() =>
                                setFlippedPhotoIds((p) => ({ ...p, [photo.id]: false }))
                              }
                              className="w-full h-full p-5 flex flex-col justify-center items-center text-center bg-[#2A0A18] cursor-pointer"
                            >
                              <p className="font-cormorant italic text-xl text-[#FAF6F0]">
                                "{photo.noteOnBack}"
                              </p>
                              <span className="text-[11px] text-[#F2D29B] mt-3">Tap to flip back</span>
                            </div>
                          ) : (
                            <>
                              <img
                                src={photo.url}
                                alt={photo.caption || `Memory ${idx + 1}`}
                                referrerPolicy="no-referrer"
                                onClick={() => setLightboxIdx(idx)}
                                className="w-full h-full object-cover cursor-zoom-in group-hover:scale-[1.03] transition-transform"
                              />
                              <button
                                type="button"
                                onClick={() => setLightboxIdx(idx)}
                                aria-label="Zoom photograph"
                                className="absolute top-2.5 right-2.5 p-2 rounded-full bg-black/65 text-white cursor-pointer"
                              >
                                <Maximize2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                        <div className="flex items-start justify-between gap-2 px-1">
                          <div>
                            {photo.caption && (
                              <div className="font-cormorant text-xl font-bold text-[#FAF6F0]">
                                {photo.caption}
                              </div>
                            )}
                            {(photo.date || photo.location) && (
                              <div className="text-xs text-[#C7B9A7]">
                                {[photo.date, photo.location].filter(Boolean).join(' · ')}
                              </div>
                            )}
                          </div>
                          {photo.noteOnBack && (
                            <button
                              type="button"
                              onClick={() =>
                                setFlippedPhotoIds((p) => ({ ...p, [photo.id]: !p[photo.id] }))
                              }
                              className="text-[11px] font-semibold text-[#E09F98] hover:underline shrink-0 cursor-pointer"
                            >
                              {isFlipped ? 'Photo' : 'Read Note'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {savedStrips.length > 0 && (
                <div className="space-y-3 pt-2">
                  <h3 className="font-serif-romantic text-2xl font-bold text-[#F2D29B]">
                    Saved Photo Booth Keepsake Strips
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {savedStrips.map((strip) => (
                      <div
                        key={strip.id}
                        className="rounded-xl bg-[#10172F] border border-[#F2D29B]/25 p-3 space-y-2 text-center"
                      >
                        <img
                          src={strip.url}
                          alt={strip.caption || 'Saved photo booth strip'}
                          referrerPolicy="no-referrer"
                          className="w-full max-h-64 object-contain rounded-lg bg-[#070913]"
                        />
                        <p className="text-xs text-[#EADBC8]">{strip.caption}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* 9. ROMANTIC COUNTDOWN */}
      <section className="relative z-10 max-w-3xl mx-auto px-4 py-8 text-center">
        <div className="rounded-2xl bg-[#10172F]/90 border border-[#F2D29B]/30 p-6 sm:p-8 space-y-4">
          <div className="flex items-center justify-center gap-2 text-xs uppercase tracking-[0.22em] text-[#F2D29B] font-semibold">
            <Calendar className="w-4 h-4" />
            <span>{countdown.arrived ? 'Our Moment Has Arrived' : 'Counting Down To Tonight'}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Days', value: countdown.days },
              { label: 'Hours', value: countdown.hours },
              { label: 'Minutes', value: countdown.mins },
              { label: 'Seconds', value: countdown.secs },
            ].map((cell) => (
              <div key={cell.label} className="rounded-xl bg-[#070913]/75 border border-white/10 p-3.5">
                <div className="font-serif-romantic text-3xl font-bold text-[#FAF6F0] tabular-nums">
                  {String(cell.value).padStart(2, '0')}
                </div>
                <div className="text-[11px] uppercase tracking-wider text-[#C7B9A7] mt-0.5">
                  {cell.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 10. INTERACTIVE "WILL YOU MARRY ME?" CLIMAX */}
      <section id="prop-question" className="relative z-10 max-w-3xl mx-auto px-4 py-12 scroll-mt-16 text-center">
        <div className="rounded-3xl bg-gradient-to-br from-[#2A0A18] via-[#1B0D22] to-[#0D1328] border-2 border-[#F2D29B]/55 p-8 sm:p-14 shadow-[0_28px_90px_rgba(0,0,0,0.75)] space-y-7">
          <Heart className="w-10 h-10 text-[#E09F98] fill-[#E09F98] mx-auto" />

          <div className="space-y-3">
            <p className="text-xs uppercase tracking-[0.26em] text-[#F2D29B] font-semibold">
              With Every Beat Of My Heart
            </p>
            <h2 className="font-serif-romantic text-4xl sm:text-6xl font-bold text-[#FAF6F0] leading-tight text-balance">
              {exp.proposalQuestion || `${config.recipientName}, will you marry me?`}
            </h2>
          </div>

          {answerState === 'yes' ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              className="rounded-2xl bg-[#070913]/60 border border-[#F2D29B]/50 p-6 sm:p-8 space-y-3"
            >
              <div className="text-xs uppercase tracking-[0.22em] text-[#F2D29B] font-semibold">
                Forever Begins Now
              </div>
              <h3 className="font-serif-romantic text-3xl font-bold text-[#FAF6F0]">
                {exp.yesCelebrationTitle || 'She Said Yes — Forever Begins Tonight'}
              </h3>
              <p className="text-sm sm:text-base text-[#EADBC8] leading-relaxed max-w-lg mx-auto">
                {exp.yesCelebrationMessage ||
                  'Every sunset ahead, every quiet morning, and every dream we ever spoke about belongs to us now.'}
              </p>
            </motion.div>
          ) : (
            <div className="space-y-5">
              {answerState === 'thinking' && (
                <div className="rounded-2xl bg-black/35 border border-[#E09F98]/35 p-5 text-sm sm:text-base italic text-[#EADBC8] max-w-lg mx-auto">
                  "{gentleResponses[thinkingIdx]}"
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={handleSayYes}
                  className="w-full sm:w-auto px-9 py-4 rounded-full bg-gradient-to-r from-[#E09F98] via-[#F2D29B] to-[#D9A760] hover:brightness-105 text-[#0B1021] text-sm uppercase tracking-[0.16em] font-bold shadow-xl cursor-pointer min-h-[48px] whitespace-nowrap"
                >
                  Yes, Forever
                </button>
                <button
                  type="button"
                  onClick={handleNeedMoment}
                  className="w-full sm:w-auto px-6 py-4 rounded-full border border-[#F2D29B]/40 hover:bg-white/10 text-[#EADBC8] text-xs uppercase tracking-[0.14em] font-semibold cursor-pointer min-h-[48px] whitespace-nowrap"
                >
                  Need a Moment
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 11. PROPOSAL SONG DEDICATION + FINAL SCENE */}
      <section className="relative z-10 max-w-4xl mx-auto px-4 py-8 space-y-6">
        <div className="rounded-2xl bg-[#10172F]/90 border border-[#F2D29B]/30 p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4 text-center sm:text-left">
            <div className="w-12 h-12 rounded-full bg-[#2A0A18] border border-[#F2D29B]/40 flex items-center justify-center shrink-0 mx-auto sm:mx-0">
              <Music className="w-5 h-5 text-[#F2D29B]" />
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-[0.2em] text-[#E09F98] font-semibold">
                Tonight’s Song Dedication
              </div>
              <div className="font-serif-romantic text-2xl font-bold text-[#FAF6F0]">
                {exp.proposalSongTitle || 'Forever After Tonight'}
              </div>
              <div className="text-xs text-[#C7B9A7]">
                {exp.proposalSongArtist || `${config.senderName} & ${config.recipientName}`}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.setThemeAtmosphere('cinema');
              sound.toggleBackgroundMusic();
            }}
            className="px-5 py-2.5 rounded-full bg-[#F2D29B] hover:bg-[#FAF6F0] text-[#0B1021] text-xs font-bold cursor-pointer min-h-[42px] whitespace-nowrap"
          >
            Toggle Music
          </button>
        </div>

        <div className="rounded-2xl bg-[#0D1328]/90 border border-[#F2D29B]/30 p-8 sm:p-10 text-center space-y-5">
          <h2 className="font-serif-romantic text-3xl sm:text-4xl font-bold text-[#FAF6F0] text-balance">
            {config.finaleMessageTitle}
          </h2>
          <p className="text-sm sm:text-base text-[#DED2C4] max-w-xl mx-auto leading-relaxed">
            {config.finaleMessageBody}
          </p>
          <blockquote className="p-5 rounded-xl bg-black/30 border border-white/10 font-cormorant italic text-2xl text-[#F2D29B]">
            "{config.finalePromise}"
          </blockquote>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleCopyShare}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#F2D29B] hover:bg-[#FAF6F0] text-[#0B1021] text-xs font-bold cursor-pointer min-h-[44px]"
            >
              {copiedShare ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
              <span>{copiedShare ? 'Link Copied' : 'Share Keepsake Link'}</span>
            </button>
            <button
              type="button"
              onClick={() => setHasEntered(false)}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-full border border-[#F2D29B]/35 hover:bg-white/5 text-[#EADBC8] text-xs font-semibold cursor-pointer min-h-[44px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Replay Tonight’s Story</span>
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
            className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-w-3xl w-full bg-[#10172F] border border-[#F2D29B]/40 rounded-2xl p-4 space-y-3 relative"
            >
              <button
                type="button"
                onClick={() => setLightboxIdx(null)}
                aria-label="Close memory lightbox"
                className="absolute top-3 right-3 p-2 rounded-full bg-black/75 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <img
                src={photos[lightboxIdx].url}
                alt={photos[lightboxIdx].caption || 'Proposal memory'}
                referrerPolicy="no-referrer"
                className="w-full max-h-[70vh] object-contain rounded-xl bg-black"
              />
              {photos[lightboxIdx].caption && (
                <p className="font-cormorant italic text-2xl text-center text-[#F2D29B]">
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
            className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#F2D29B] text-[#0B1021] text-xs font-bold shadow-lg cursor-pointer min-h-[44px]"
          >
            <Wand2 className="w-4 h-4" />
            <span>Customize Proposal</span>
          </button>
        </div>
      )}

      <AudioController config={config} />
    </div>
  );
}

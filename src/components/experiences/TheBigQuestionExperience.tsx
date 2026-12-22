import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Calendar,
  Camera,
  Check,
  Heart,
  LockOpen,
  Maximize2,
  Music,
  RotateCcw,
  Share2,
  Sparkles,
  Stars,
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
import { RomanticEnvelopeOpening } from '../RomanticEnvelopeOpening';
import { copyTextToClipboard } from '../../utils/clipboard';
import {
  CinematicStoryScene,
  CinematicStoryStage,
  CinematicStoryStageChromeTone,
} from '../cinematic/CinematicStoryStage';
import { PaginatedMessageView } from '../cinematic/PaginatedMessageView';
import { MobileSlideDeck } from '../cinematic/MobileSlideDeck';

interface TheBigQuestionExperienceProps {
  config: SurpriseConfig;
  readOnlyRecipient?: boolean;
  shareId?: string;
  onSavePhotoBoothStrip?: (strip: { id: string; url: string; caption: string; createdAt: string }) => void;
  onAnswerProposal?: (answer: 'yes' | 'thinking') => void;
  onOpenCustomizer?: () => void;
  previewSkipIntro?: boolean;
  embedded?: boolean;
  disableHistorySync?: boolean;
  topBanner?: React.ReactNode;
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
  embedded = false,
  disableHistorySync = false,
  topBanner,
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
  const [copyError, setCopyError] = useState('');
  const fireworksTimerRef = useRef<number | null>(null);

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

  useEffect(() => {
    return () => {
      if (fireworksTimerRef.current) clearTimeout(fireworksTimerRef.current);
    };
  }, []);

  const handleSayYes = () => {
    if (answerState === 'yes') return;
    setAnswerState('yes');
    sound.playCelebrationPop();
    fireHeartConfetti();
    if (fireworksTimerRef.current) clearTimeout(fireworksTimerRef.current);
    fireworksTimerRef.current = window.setTimeout(() => fireFireworks(), 280);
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
    setTimeout(() => setCopiedShare(false), 2600);
  };

  const ringBoxStyle = RING_BOX_STYLES[exp.ringBoxStyle || 'midnight-sapphire'];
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

  const proposalTone: CinematicStoryStageChromeTone = useMemo(
    () => ({
      isDark: true,
      surfaceClass: 'bg-gradient-to-b from-[#04071A] via-[#110D33] to-[#07051C] text-[#F4F6FF]',
      borderClass: 'bg-[#080720]/88 border-[#C4B5FD]/22',
      titleClass: 'text-[#F2D29B] font-serif-romantic',
      mutedClass: 'text-[#A5B4FC]',
      progressFillClass: 'bg-gradient-to-r from-[#F472B6] via-[#F2D29B] to-[#C084FC]',
      primaryBtnClass: 'bg-gradient-to-r from-[#F2D29B] to-[#E9D5FF] text-[#090822] hover:brightness-105',
      secondaryBtnClass: 'bg-white/10 border border-[#C4B5FD]/35 text-[#E0E7FF] hover:bg-white/15',
      dotActiveClass: 'bg-[#F2D29B]',
      dotIdleClass: 'bg-[#C4B5FD]/30',
    }),
    []
  );

  // =========================================================================
  // 1. CLOSED MIDNIGHT VELVET & ROSE-GOLD PROPOSAL ENVELOPE
  // =========================================================================
  if (!hasEntered) {
    return (
      <div className={`${embedded ? 'h-full' : 'min-h-[100vh] supports-[height:100svh]:min-h-[100svh] supports-[height:100dvh]:min-h-[100dvh]'} relative flex flex-col bg-[#0B1021]`}>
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
            mood="romantic"
            category="proposal"
            eyebrowText="Under Tonight's Stars · Sealed Only For You"
            headlineText="For My Dearest"
            subtitleText={`${config.senderName} gathered tonight’s sky, our quietest whispers, and one life-changing promise inside this envelope.`}
            sealLabel="UNSEAL"
            ctaLabel="Tap Envelope To Reveal Tonight's Story"
            cardHeadline={`My Dearest ${config.recipientName},`}
            cardSubline="Every heartbeat and quiet moment has led me right here to you."
            onEnterExperience={(withMusic) => enterStory(withMusic)}
            onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
            readOnlyRecipient={readOnlyRecipient}
          />
        </div>
      </div>
    );
  }

  const proposalBackdrop = (
    <>
      <CinematicVideoBackdrop
        category="proposal"
        customVideoUrl={exp.cinematicVideoUrl}
        enabled={exp.cinematicBackdropEnabled !== false}
        intensity="rich"
      />
      <RomanticTouchOverlayCanvas
        category="proposal"
        enabled={effectsEnabled && exp.touchTrailsEnabled !== false}
        ambientEnabled={!prefersReducedMotion}
      />
      {effectsEnabled && !prefersReducedMotion && (
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none fixed inset-0 w-full h-full z-0 opacity-65"
        >
          {starSeeds.map((s) => (
            <circle key={s.id} cx={s.cx} cy={s.cy} r={s.r * 0.22} fill="#C4B5FD" opacity={s.opacity} />
          ))}
        </svg>
      )}
    </>
  );

  const storyScenes: CinematicStoryScene[] = [
    {
      id: 'prop-constellation',
      label: 'Sky',
      title: 'Constellation Of Us',
      render: () => (
        <SceneTransitionStage mode="light-burst">
          <section className="relative z-10 max-w-5xl mx-auto px-4 py-4 text-center space-y-6">
            <div className="space-y-2.5">
              <p className="text-xs uppercase tracking-[0.26em] text-[#C4B5FD] font-semibold">
                Written In Tonight’s Sky · {config.birthdayDate}
              </p>
              <h1 className="font-serif-romantic text-3xl sm:text-6xl font-bold text-[#F8FAFF] leading-tight text-balance">
                {(config.occasionHeadlinePrefix || 'My Dearest').replace(/,+$/, '')},{' '}
                <AnimatedRecipientName
                  name={config.recipientName}
                  styleMode={exp.cinematicTypographyStyle || 'cinematic'}
                  tone="starlight-gold"
                  className="italic"
                />
              </h1>
              <p className="text-sm sm:text-lg text-[#C7D2FE] max-w-2xl mx-auto leading-relaxed">
                {config.occasionSubheadline}
              </p>
            </div>

            <div className="max-w-3xl mx-auto rounded-2xl bg-[#121038]/88 border border-[#818CF8]/40 p-5 sm:p-8 shadow-xl space-y-3">
              <div className="flex items-center justify-center gap-2 text-xs uppercase tracking-[0.22em] text-[#F2D29B] font-semibold">
                <Stars className="w-4 h-4" />
                <span>Constellation Of Us</span>
              </div>
              <svg
                viewBox="0 0 600 130"
                className="w-full max-w-xl mx-auto h-24 sm:h-28"
                aria-label={`Constellation connecting ${config.senderName} and ${config.recipientName}`}
              >
                <motion.path
                  d="M70 85 L165 42 L255 72 L345 36 L440 74 L530 45"
                  fill="none"
                  stroke="rgba(196, 181, 253, 0.55)"
                  strokeWidth="1.4"
                  strokeDasharray="4 4"
                  initial={prefersReducedMotion ? false : { pathLength: 0 }}
                  animate={{ pathLength: 1 }}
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
                    <circle cx={node.x} cy={node.y} r={node.r + 4} fill="rgba(196,181,253,0.22)" />
                    <circle cx={node.x} cy={node.y} r={node.r} fill="#F2D29B" />
                    {node.label && (
                      <text
                        x={node.x}
                        y={node.y + 22}
                        textAnchor="middle"
                        fill="#E0E7FF"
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
            />
          </section>
        </SceneTransitionStage>
      ),
    },
    {
      id: 'prop-hints',
      label: 'Whispers',
      title: 'Whispers Along The Way',
      render: () => (
        <section className="relative z-10 max-w-4xl mx-auto px-4 py-2 space-y-5">
          <div className="text-center space-y-1.5">
            <p className="text-xs uppercase tracking-[0.24em] text-[#FDA4AF] font-semibold">
              Before You Reach The Final Surprise
            </p>
            <h2 className="font-serif-romantic text-2xl sm:text-4xl font-bold text-[#F8FAFF]">
              Whispers Along The Way
            </h2>
            <p className="text-xs sm:text-sm text-[#A5B4FC]">
              Tap each veil below to uncover what brought us to tonight.
            </p>
          </div>

          <div className="space-y-3.5" data-story-no-swipe="true">
            {hints.map((hint, idx) => {
              const isRevealed = idx < revealedCount;
              const isNext = idx === revealedCount - 1 && revealedCount < hints.length;
              return (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`rounded-2xl border p-4 sm:p-6 transition-all ${
                    isRevealed
                      ? 'bg-[#1B154A]/92 border-[#C4B5FD]/45'
                      : 'bg-[#0B0924]/75 border-indigo-400/20'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-[11px] uppercase tracking-[0.2em] text-[#FDA4AF] font-semibold tabular-nums">
                        Whisper 0{idx + 1}
                      </div>
                      {isRevealed ? (
                        <p className="font-cormorant italic text-lg sm:text-2xl text-[#F8FAFF] leading-relaxed">
                          "{hint}"
                        </p>
                      ) : (
                        <p className="text-sm text-[#818CF8] italic">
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
                        className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-gradient-to-r from-[#F2D29B] to-[#E9D5FF] hover:brightness-105 text-[#090822] text-xs font-bold cursor-pointer min-h-[44px] whitespace-nowrap"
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
      ),
    },
    {
      id: 'prop-ring',
      label: 'Ring Box',
      title: 'Velvet Keepsake Box',
      render: () => (
        <section className="relative z-10 max-w-4xl mx-auto px-4 py-2 text-center space-y-5">
          <div className="space-y-1.5">
            <p className="text-xs uppercase tracking-[0.24em] text-[#F2D29B] font-semibold">
              {ringBoxStyle.label}
            </p>
            <h2 className="font-serif-romantic text-3xl sm:text-5xl font-bold text-[#F8FAFF]">
              A Keepsake Held Inside
            </h2>
          </div>

          {!ringBoxOpen ? (
            <button
              type="button"
              onClick={handleOpenRingBox}
              className={`mx-auto max-w-sm w-full rounded-3xl bg-gradient-to-br ${ringBoxStyle.outerGradient} border ${ringBoxStyle.border} p-8 sm:p-10 shadow-[0_24px_70px_rgba(30,27,75,0.75)] hover:scale-[1.02] transition-transform cursor-pointer flex flex-col items-center gap-5`}
            >
              <div className="w-20 h-20 rounded-full border border-[#F2D29B]/50 bg-black/25 flex items-center justify-center">
                <Sparkles className="w-9 h-9 text-[#F2D29B]" />
              </div>
              <div className="space-y-1.5">
                <div className="font-serif-romantic text-2xl font-bold text-[#F8FAFF]">
                  Tap To Open Velvet Box
                </div>
                <p className="text-xs text-[#C7D2FE]">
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
              className={`rounded-3xl bg-gradient-to-b ${ringBoxStyle.innerCushion} border ${ringBoxStyle.border} p-6 sm:p-8 shadow-[0_24px_80px_rgba(0,0,0,0.65)] space-y-5`}
            >
              <div className="flex items-center justify-between border-b border-white/15 pb-3">
                <span className="text-xs uppercase tracking-[0.2em] text-[#F2D29B] font-semibold">
                  Forever Promise Ring
                </span>
                <button
                  type="button"
                  onClick={() => setRingBoxOpen(false)}
                  className="text-xs text-[#C7D2FE] hover:text-white cursor-pointer min-h-[36px] px-2"
                >
                  Close Lid
                </button>
              </div>

              <div className="flex justify-center py-1">
                <svg width="124" height="124" viewBox="0 0 132 132" fill="none" aria-label="Glowing engagement ring">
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
                    loading="lazy"
                    decoding="async"
                    src={resolveAssetUrl(config.surpriseBoxMediaUrl, DEFAULT_MEDIA_ASSETS.surpriseRosesImg)}
                    alt="Proposal keepsake memory"
                    referrerPolicy="no-referrer"
                    className="w-full max-h-[280px] object-cover"
                  />
                </div>
              )}

              {config.surpriseBoxMediaType === 'video' && config.surpriseBoxMediaUrl && !driveGiftUrl && (
                <video
                  src={dataUrlToBlobUrl(config.surpriseBoxMediaUrl)}
                  controls
                  playsInline
                  className="w-full max-w-xl mx-auto max-h-[280px] rounded-2xl bg-black"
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
                <p className="font-cormorant italic text-xl sm:text-2xl text-[#FAF6F0] max-w-xl mx-auto">
                  "{config.surpriseBoxMediaCaption}"
                </p>
              )}
            </motion.div>
          )}
        </section>
      ),
    },
    {
      id: 'prop-letter',
      label: 'Letter',
      title: 'Heartfelt Proposal Letter',
      render: () => (
        <section className="relative z-10 max-w-3xl mx-auto px-4 py-2">
          <article className="rounded-2xl bg-[#120F36]/95 border border-[#C4B5FD]/45 p-6 sm:p-10 shadow-[0_18px_50px_rgba(79,70,229,0.28)] space-y-5">
            <div className="space-y-1.5 border-b border-indigo-300/15 pb-4 text-center">
              <p className="text-xs uppercase tracking-[0.24em] text-[#FDA4AF] font-semibold">
                From My Heart To Yours
              </p>
              <h2 className="font-serif-romantic text-2xl sm:text-4xl font-bold text-[#F8FAFF]">
                {config.loveLetterTitle}
              </h2>
            </div>

            <PaginatedMessageView
              text={config.loveLetterBody}
              isDarkSurface={true}
              bodyClassName="font-cormorant text-xl sm:text-2xl leading-[1.8] text-[#E0E7FF]"
              accentDotClassName="bg-[#F2D29B]"
              controlClassName="inline-flex items-center gap-1 px-3.5 py-2 rounded-full border border-[#C4B5FD]/35 bg-white/10 hover:bg-white/15 text-xs font-semibold text-[#F2D29B] min-h-[44px] cursor-pointer disabled:opacity-35 disabled:cursor-default transition-colors"
            />

            <div className="pt-4 border-t border-indigo-300/15 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs uppercase tracking-widest text-[#A5B4FC]">With All My Love</span>
              <span className="font-serif-romantic italic text-3xl font-bold text-[#F2D29B]">
                {config.senderName}
              </span>
            </div>
          </article>
        </section>
      ),
    },
  ];

  if (exp.loveBookEnabled !== false) {
    storyScenes.push({
      id: 'prop-lovebook',
      label: 'Love Book',
      title: 'Living Love Book',
      transitionStyle: 'page-turn',
      render: () => <LivingLoveBook3D config={config} sectionId="prop-lovebook" />,
    });
  }

  storyScenes.push({
    id: 'prop-voice',
    label: 'Voice',
    title: 'Personal Voice Message',
    render: () => (
      <div className="relative z-10 px-4">
        <VinylVoiceNotePlayer
          config={config}
          onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
          readOnlyRecipient={readOnlyRecipient}
        />
      </div>
    ),
  });

  if (photos.length > 0 || savedStrips.length > 0 || !readOnlyRecipient) {
    storyScenes.push({
      id: 'prop-memories',
      label: 'Memories',
      title: 'Special Memories & Booth',
      render: () => (
        <section className="relative z-10 max-w-5xl mx-auto px-4 py-2 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-indigo-300/15 pb-3">
            <div>
              <p className="text-xs uppercase tracking-[0.24em] text-[#C4B5FD] font-semibold">
                Every Step Toward Tonight
              </p>
              <h2 className="font-serif-romantic text-2xl sm:text-4xl font-bold text-[#F8FAFF]">
                Our Special Memories
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setShowPhotoBooth((p) => !p)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#C4B5FD]/40 bg-[#1B154A] hover:bg-[#271F66] text-xs font-semibold text-[#F2D29B] cursor-pointer min-h-[44px]"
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
            <div className="space-y-6">
              {photos.length > 0 && (
                <MobileSlideDeck
                  items={photos}
                  itemLabel="Memory"
                  tone="dark"
                  desktopClassName="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
                  desktopMinWidthPx={640}
                  getKey={(photo, idx) => photo.id || idx}
                  renderItem={(photo, idx) => {
                    const isFlipped = Boolean(flippedPhotoIds[photo.id] && photo.noteOnBack);
                    return (
                      <div
                        key={photo.id || idx}
                        className="rounded-2xl bg-[#121038]/90 border border-[#818CF8]/35 p-3 space-y-2.5 group"
                      >
                        <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-[#0A0822]">
                          {isFlipped ? (
                            <div
                              onClick={() =>
                                setFlippedPhotoIds((p) => ({ ...p, [photo.id]: false }))
                              }
                              className="w-full h-full p-5 flex flex-col justify-center items-center text-center bg-[#1B154A] cursor-pointer"
                            >
                              <p className="font-cormorant italic text-lg sm:text-xl text-[#F8FAFF]">
                                "{photo.noteOnBack}"
                              </p>
                              <span className="text-[11px] text-[#F2D29B] mt-3">Tap to flip back</span>
                            </div>
                          ) : (
                            <>
                              <img
                                loading="lazy"
                                decoding="async"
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
                              <div className="font-cormorant text-lg font-bold text-[#F8FAFF]">
                                {photo.caption}
                              </div>
                            )}
                            {(photo.date || photo.location) && (
                              <div className="text-xs text-[#A5B4FC]">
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
                              className="text-[11px] font-semibold text-[#FDA4AF] hover:underline shrink-0 cursor-pointer min-h-[32px]"
                            >
                              {isFlipped ? 'Photo' : 'Read Note'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  }}
                />
              )}

              {savedStrips.length > 0 && (
                <div className="space-y-3 pt-2">
                  <h3 className="font-serif-romantic text-xl font-bold text-[#F2D29B]">
                    Saved Photo Booth Keepsake Strips
                  </h3>
                  <MobileSlideDeck
                    items={savedStrips}
                    itemLabel="Strip"
                    tone="dark"
                    desktopClassName="grid grid-cols-1 sm:grid-cols-3 gap-4"
                    desktopMinWidthPx={640}
                    getKey={(strip) => strip.id}
                    renderItem={(strip) => (
                      <div
                        key={strip.id}
                        className="rounded-xl bg-[#121038] border border-[#818CF8]/35 p-3 space-y-2 text-center"
                      >
                        <img
                          loading="lazy"
                          decoding="async"
                          src={strip.url}
                          alt={strip.caption || 'Saved photo booth strip'}
                          referrerPolicy="no-referrer"
                          className="w-full max-h-52 sm:max-h-60 object-contain rounded-lg bg-[#0A0822]"
                        />
                        <p className="text-xs text-[#C7D2FE]">{strip.caption}</p>
                      </div>
                    )}
                  />
                </div>
              )}
            </div>
          )}
        </section>
      ),
    });
  }

  storyScenes.push(
    {
      id: 'prop-countdown',
      label: 'Countdown',
      title: 'Counting Down To Tonight',
      render: () => (
        <section className="relative z-10 max-w-3xl mx-auto px-4 text-center">
          <div className="rounded-2xl bg-[#121038]/90 border border-[#C4B5FD]/35 p-6 sm:p-10 space-y-5">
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
                <div key={cell.label} className="rounded-xl bg-[#0A0822]/85 border border-indigo-400/25 p-4">
                  <div className="font-serif-romantic text-3xl sm:text-4xl font-bold text-[#F8FAFF] tabular-nums">
                    {String(cell.value).padStart(2, '0')}
                  </div>
                  <div className="text-[11px] uppercase tracking-wider text-[#A5B4FC] mt-0.5">
                    {cell.label}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      ),
    },
    {
      id: 'prop-question',
      label: 'Question',
      title: 'The Big Question',
      transitionStyle: 'heart-petal-drift',
      render: () => (
        <section className="relative z-10 max-w-3xl mx-auto px-4 text-center">
          <div className="rounded-3xl bg-gradient-to-br from-[#241254] via-[#170D3E] to-[#0B0726] border-2 border-[#C4B5FD]/55 p-6 sm:p-12 shadow-[0_28px_90px_rgba(79,70,229,0.45)] space-y-6">
            <Heart className="w-10 h-10 text-[#FDA4AF] fill-[#FDA4AF] mx-auto" />

            <div className="space-y-3">
              <p className="text-xs uppercase tracking-[0.26em] text-[#F2D29B] font-semibold">
                With Every Beat Of My Heart
              </p>
              <h2 className="font-serif-romantic text-3xl sm:text-6xl font-bold text-[#F8FAFF] leading-tight text-balance">
                {exp.proposalQuestion || `${config.recipientName}, will you marry me?`}
              </h2>
            </div>

            {answerState === 'yes' ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                className="rounded-2xl bg-[#0B0924]/70 border border-[#F2D29B]/55 p-6 sm:p-8 space-y-3"
              >
                <div className="text-xs uppercase tracking-[0.22em] text-[#F2D29B] font-semibold">
                  Forever Begins Now
                </div>
                <h3 className="font-serif-romantic text-2xl sm:text-3xl font-bold text-[#F8FAFF]">
                  {exp.yesCelebrationTitle || 'She Said Yes — Forever Begins Tonight'}
                </h3>
                <p className="text-sm sm:text-base text-[#E0E7FF] leading-relaxed max-w-lg mx-auto">
                  {exp.yesCelebrationMessage ||
                    'Every sunset ahead, every quiet morning, and every dream we ever spoke about belongs to us now.'}
                </p>
              </motion.div>
            ) : (
              <div className="space-y-5">
                {answerState === 'thinking' && (
                  <div className="rounded-2xl bg-black/35 border border-[#C4B5FD]/40 p-4 sm:p-5 text-sm sm:text-base italic text-[#E0E7FF] max-w-lg mx-auto">
                    "{gentleResponses[thinkingIdx]}"
                  </div>
                )}

                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2" data-story-no-swipe="true">
                  <button
                    type="button"
                    onClick={handleSayYes}
                    className="w-full sm:w-auto px-9 py-4 rounded-full bg-gradient-to-r from-[#F472B6] via-[#F2D29B] to-[#C084FC] hover:brightness-105 text-[#090822] text-sm uppercase tracking-[0.16em] font-bold shadow-xl cursor-pointer min-h-[48px] whitespace-nowrap"
                  >
                    Yes, Forever
                  </button>
                  <button
                    type="button"
                    onClick={handleNeedMoment}
                    className="w-full sm:w-auto px-6 py-4 rounded-full border border-[#C4B5FD]/45 hover:bg-white/10 text-[#E0E7FF] text-xs uppercase tracking-[0.14em] font-semibold cursor-pointer min-h-[48px] whitespace-nowrap"
                  >
                    Need a Moment
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      ),
    },
    {
      id: 'prop-finale',
      label: 'Finale',
      title: 'Song & Forever Promise',
      render: () => (
        <section className="relative z-10 max-w-4xl mx-auto px-4 space-y-5">
          <div className="rounded-2xl bg-[#121038]/90 border border-[#818CF8]/35 p-5 sm:p-7 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-4 text-center sm:text-left">
              <div className="w-12 h-12 rounded-full bg-[#1B154A] border border-[#C4B5FD]/45 flex items-center justify-center shrink-0 mx-auto sm:mx-0">
                <Music className="w-5 h-5 text-[#F2D29B]" />
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-[0.2em] text-[#C4B5FD] font-semibold">
                  Tonight’s Song Dedication
                </div>
                <div className="font-serif-romantic text-xl sm:text-2xl font-bold text-[#F8FAFF]">
                  {exp.proposalSongTitle || 'Forever After Tonight'}
                </div>
                <div className="text-xs text-[#A5B4FC]">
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
              className="px-5 py-2.5 rounded-full bg-gradient-to-r from-[#F2D29B] to-[#E9D5FF] hover:brightness-105 text-[#090822] text-xs font-bold cursor-pointer min-h-[44px] whitespace-nowrap"
            >
              Toggle Music
            </button>
          </div>

          <div className="rounded-2xl bg-[#121038]/92 border border-[#C4B5FD]/35 p-6 sm:p-10 text-center space-y-4">
            <h2 className="font-serif-romantic text-3xl sm:text-4xl font-bold text-[#F8FAFF] text-balance">
              {config.finaleMessageTitle}
            </h2>
            <p className="text-sm sm:text-base text-[#C7D2FE] max-w-xl mx-auto leading-relaxed">
              {config.finaleMessageBody}
            </p>
            <blockquote className="p-4 sm:p-5 rounded-xl bg-[#0A0822]/75 border border-indigo-400/25 font-cormorant italic text-xl sm:text-2xl text-[#F2D29B]">
              "{config.finalePromise}"
            </blockquote>

            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              {shareId && (
                <button
                  type="button"
                  onClick={handleCopyShare}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-gradient-to-r from-[#F2D29B] to-[#E9D5FF] hover:brightness-105 text-[#090822] text-xs font-bold cursor-pointer min-h-[44px]"
                >
                  {copiedShare ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
                  <span>{copiedShare ? 'Link Copied' : 'Share Keepsake Link'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setHasEntered(false)}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-full border border-[#C4B5FD]/40 hover:bg-white/5 text-[#E0E7FF] text-xs font-semibold cursor-pointer min-h-[44px]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Seal &amp; Replay Envelope</span>
              </button>
            </div>
            {copyError && <p className="text-xs text-rose-300 font-medium">{copyError}</p>}
          </div>
        </section>
      ),
    }
  );

  return (
    <div className="font-sans-clean text-[#F4F6FF]">
      <CinematicStoryStage
        theme="the-big-question"
        scenes={storyScenes}
        storyTitle={`${config.senderName} & ${config.recipientName}`}
        chromeTone={proposalTone}
        transitionStyle="magical-portal"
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
        backdrop={proposalBackdrop}
        headerActions={
          <>
            <button
              type="button"
              onClick={() => setEffectsEnabled((v) => !v)}
              aria-label={effectsEnabled ? 'Turn stars off' : 'Turn stars on'}
              className="hidden sm:inline-flex items-center px-3 h-9 rounded-full bg-stone-950/55 hover:bg-stone-900/75 backdrop-blur-xl shadow-[0_4px_14px_rgba(0,0,0,0.2)] text-xs font-medium text-[#C7D2FE] cursor-pointer whitespace-nowrap transition-colors"
            >
              {effectsEnabled ? 'Stars On' : 'Stars Off'}
            </button>
            <AudioController config={config} compact={true} />
          </>
        }
        ariaLabel={`The Big Question for ${config.recipientName}`}
      />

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
              className="max-w-3xl w-full bg-[#121038] border border-[#C4B5FD]/45 rounded-2xl p-4 space-y-3 relative"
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
                loading="lazy"
                decoding="async"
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
    </div>
  );
}

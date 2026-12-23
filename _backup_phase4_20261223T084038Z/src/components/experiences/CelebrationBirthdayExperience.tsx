import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { motion, AnimatePresence } from 'motion/react';
import {
  Sparkles,
  Flame,
  Mic,
  MicOff,
  RefreshCw,
  Heart,
  Camera,
  Ticket,
  Share2,
  Check,
  ArrowDown,
  RotateCcw,
  Film,
  Maximize2,
  X,
} from 'lucide-react';
import { LoveCoupon, SurpriseConfig } from '../../types';
import { sound, registerAudioCleanup } from '../../utils/audio';
import { fireFireworks, fireHeartConfetti } from '../../utils/confetti';
import { DEFAULT_MEDIA_ASSETS, resolveAssetUrl } from '../../utils/defaultAssets';
import { dataUrlToBlobUrl, getGoogleDriveEmbedUrl, isGoogleDriveUrl } from '../../utils/media';
import { AudioController } from '../AudioController';
import { PhotoBoothMode } from '../PhotoBoothMode';
import { VinylVoiceNotePlayer } from '../VoiceNoteStudio';
import { CelebrationVideoModal } from '../CelebrationVideoModal';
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
import { CelebrationGiftBox3D } from './CelebrationGiftBox3D';

interface CelebrationBirthdayExperienceProps {
  config: SurpriseConfig;
  readOnlyRecipient?: boolean;
  shareId?: string;
  onUpdateCoupons?: (coupons: LoveCoupon[]) => void;
  onSaveWish?: (wish: string) => void;
  onSavePhotoBoothStrip?: (strip: { id: string; url: string; caption: string; createdAt: string }) => void;
  onOpenCustomizer?: () => void;
  previewSkipIntro?: boolean;
  embedded?: boolean;
  disableHistorySync?: boolean;
  topBanner?: React.ReactNode;
}

interface BranchSeg {
  x1: number;
  y1: number;
  cx: number;
  cy: number;
  x2: number;
  y2: number;
  w0: number;
  w1: number;
  t0: number;
  dur: number;
  depth: number;
  grad: CanvasGradient;
}

interface CanopyHeart {
  x: number;
  y: number;
  idx: number;
  soft: boolean;
  box: number;
  rot: number;
  sway: number;
  t0: number;
}

interface FallingPetal {
  x: number;
  y: number;
  vy: number;
  vx: number;
  sway: number;
  phase: number;
  box: number;
  idx: number;
  rot: number;
  vrot: number;
  age: number;
  land: number;
}

interface RestedPetal {
  x: number;
  y: number;
  box: number;
  idx: number;
  rot: number;
  a: number;
}

interface BokehOrb {
  x: number;
  y: number;
  r: number;
  vy: number;
  drift: number;
  phase: number;
  alpha: number;
  sprite: HTMLCanvasElement;
}

interface FloaterPetal {
  x: number;
  y: number;
  depth: number;
  idx: number;
  box: number;
  vy: number;
  sway: number;
  phase: number;
  rot: number;
  vrot: number;
  baseA: number;
  soft: boolean;
}

interface TwinkleSparkle {
  x: number;
  y: number;
  size: number;
  age: number;
  life: number;
  rot: number;
}

declare global {
  interface Window {
    bdayCues?: Array<{ cue: string; t: number }>;
    bdayDone?: boolean;
    bdayAPI?: {
      start: () => void;
      replay: () => void;
    };
  }
}

let drawnPluginRegistered = false;
function ensureDrawnPlugin() {
  if (drawnPluginRegistered) return;
  drawnPluginRegistered = true;
  gsap.registerPlugin({
    name: 'drawn',
    init(target: SVGGeometryElement, value: number) {
      const len = typeof target.getTotalLength === 'function' ? target.getTotalLength() : 320;
      target.style.strokeDasharray = String(len);
      (this as unknown as { target: SVGGeometryElement; len: number; value: number }).target = target;
      (this as unknown as { len: number }).len = len;
      (this as unknown as { value: number }).value = value;
    },
    render(ratio: number, data: { target: SVGGeometryElement; len: number; value: number }) {
      data.target.style.strokeDashoffset = String(data.len * (1 - data.value * ratio));
    },
  });
}

const LEGACY_BADGE_DEFAULTS = new Set([
  'the celebration experience',
  'a celebration of you & our love',
  'a little something, for you',
]);
const LEGACY_CEREMONY_DEFAULTS = new Set([
  'blow out the candles 🎂',
  'blow out the candles',
  'make a wish…',
  'make a wish...',
]);
const LEGACY_SUBHEAD_DEFAULTS = new Set([
  'today the world is celebrating the most wonderful soul in it.',
  'today the world celebrates the light, warmth, and joy you bring into every room.',
  'to someone worth celebrating',
]);
const LEGACY_LETTER_TITLE_DEFAULTS = new Set([
  'to the one who holds my heart,',
  'to the one who makes every year brighter,',
  'and… make it count',
  'and... make it count',
]);

const CAKE_FLAVORS = [
  {
    id: 'strawberry-cream',
    label: 'Strawberry Blossom',
    frosting: 'from-[#FFE4EC] via-[#FFF6F8] to-[#FFD6E2]',
    drip: '#D4235C',
    accent: '#A80F43',
  },
  {
    id: 'confetti-vanilla',
    label: 'Vanilla Champagne',
    frosting: 'from-[#FFF9EC] via-[#FFFDF7] to-[#FFE8CC]',
    drip: '#E8A23D',
    accent: '#D4235C',
  },
  {
    id: 'chocolate-fudge',
    label: 'Dark Cocoa Truffle',
    frosting: 'from-[#5A2D38] via-[#3A1422] to-[#4A202D]',
    drip: '#260B15',
    accent: '#FFCF6A',
  },
  {
    id: 'blueberry-pastel',
    label: 'Rosewater Berry',
    frosting: 'from-[#FBE4EE] via-[#FDF2F8] to-[#F3E2F7]',
    drip: '#9D174D',
    accent: '#D4235C',
  },
] as const;

const BALLOON_PALETTES = [
  'from-[#FF4D8D] via-[#E11D62] to-[#9D174D] border-[#FFD1E3]',
  'from-[#FF9F43] via-[#F97316] to-[#C2410C] border-[#FFE4C4]',
  'from-[#FCD34D] via-[#F59E0B] to-[#B45309] border-[#FEF3C7]',
  'from-[#A855F7] via-[#7E22CE] to-[#581C87] border-[#E9D5FF]',
  'from-[#FB7185] via-[#FF5E7E] to-[#BE185D] border-[#FFE4E8]',
];

function extractConciseWish(rawBody?: string): string {
  const cleaned = (rawBody || '').replace(/\r\n/g, '\n').trim();
  if (!cleaned) return 'here’s to a year that blooms';
  if (cleaned.length <= 185) return cleaned.replace(/\n+/g, ' ');
  const paragraphs = cleaned
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const candidate =
    paragraphs.find((p) => /birthday|celebrate|bloom|wish|cherished|brighter/i.test(p)) ||
    paragraphs[0] ||
    cleaned;
  if (candidate.length <= 185) return candidate;
  const firstSentenceMatch = candidate.match(/^[^.!?\n]+[.!?]/);
  if (firstSentenceMatch && firstSentenceMatch[0].length <= 185) {
    return firstSentenceMatch[0].trim();
  }
  return `${candidate.slice(0, 175).trim().replace(/[,;:\s]+$/, '')}…`;
}

function extractYouTubeEmbed(url?: string): string | null {
  if (!url) return null;
  const m = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
  return m ? `https://www.youtube.com/embed/${m[1]}?autoplay=1&rel=0&modestbranding=1` : null;
}

function getCountdownParts(targetIso?: string, birthdayDate?: string) {
  const now = Date.now();
  let target = targetIso ? Date.parse(targetIso) : NaN;
  if (!Number.isFinite(target) && birthdayDate) {
    const parsed = new Date(`${birthdayDate}T00:00:00`);
    const candidate = new Date(new Date().getFullYear(), parsed.getMonth(), parsed.getDate()).getTime();
    target =
      candidate > now
        ? candidate
        : new Date(new Date().getFullYear() + 1, parsed.getMonth(), parsed.getDate()).getTime();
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

export function CelebrationBirthdayExperience({
  config,
  readOnlyRecipient = false,
  shareId,
  onUpdateCoupons,
  onSaveWish,
  onSavePhotoBoothStrip,
  onOpenCustomizer,
  previewSkipIntro = false,
  embedded = false,
  disableHistorySync = false,
  topBanner,
}: CelebrationBirthdayExperienceProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const configRef = useRef(config);
  configRef.current = config;

  const resetFilmRef = useRef<(() => void) | null>(null);
  const skipFilmRef = useRef<(() => void) | null>(null);
  const musicStartedRef = useRef(false);

  const [envelopeOpened, setEnvelopeOpened] = useState(previewSkipIntro);
  const [partyUnlocked, setPartyUnlocked] = useState(previewSkipIntro);
  const [showPartyStage, setShowPartyStage] = useState(previewSkipIntro);
  const [filmFired, setFilmFired] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const exp = config.experience || {};

  // Cake & Candles state
  const candleTotal = Math.max(3, Math.min(9, exp.candleCount || 5));
  const [selectedFlavor, setSelectedFlavor] = useState<string>(exp.cakeFlavor || 'strawberry-cream');
  const [litCandles, setLitCandles] = useState<boolean[]>(() => Array(candleTotal).fill(true));
  const [allCandlesBlown, setAllCandlesBlown] = useState(false);
  const [micListening, setMicListening] = useState(false);
  const [cakeSliced, setCakeSliced] = useState(false);
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);

  // Balloons state
  const balloonMessages = useMemo(() => {
    const list =
      exp.wishBalloonMessages && exp.wishBalloonMessages.length > 0
        ? exp.wishBalloonMessages
        : [
            'Endless laughter all year long',
            'Every secret dream comes true',
            'Spontaneous joy & cozy mornings',
            'Warm hugs whenever you need one',
            'Your happiest chapter starts today',
          ];
    return list;
  }, [exp.wishBalloonMessages]);
  const [poppedBalloons, setPoppedBalloons] = useState<number[]>([]);

  // Gift box, Letter wish & Photo lightbox state
  const [giftOpened, setGiftOpened] = useState(false);
  const [wishInput, setWishInput] = useState(config.sealedWish || '');
  const [wishSaved, setWishSaved] = useState(Boolean(config.sealedWish));
  const [wishError, setWishError] = useState('');
  const [micError, setMicError] = useState('');
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [showPhotoBooth, setShowPhotoBooth] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [copyError, setCopyError] = useState('');
  const [countdown, setCountdown] = useState(() =>
    getCountdownParts(exp.birthdayCountdownIso, config.birthdayDate)
  );

  // Mic & timer cleanup refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const fireworksTimerRef = useRef<number | null>(null);
  const replayTimerRef = useRef<number | null>(null);
  const enterMusicTimerRef = useRef<number | null>(null);

  const personalized = useMemo(() => {
    const recipient = config.recipientName?.trim() || 'you';
    const sender = config.senderName?.trim() || '';

    const rawBadge = config.occasionBadge?.trim() || '';
    const act1Eyebrow =
      rawBadge && !LEGACY_BADGE_DEFAULTS.has(rawBadge.toLowerCase())
        ? rawBadge
        : `a little something, for ${recipient}`;

    const rawCeremony = config.occasionCeremonyTitle?.trim() || '';
    const act3Eyebrow =
      rawCeremony && !LEGACY_CEREMONY_DEFAULTS.has(rawCeremony.toLowerCase())
        ? rawCeremony
        : recipient.toLowerCase() === 'you'
          ? 'make a wish…'
          : `make a wish, ${recipient}…`;

    const rawSub = config.occasionSubheadline?.trim() || '';
    const act3Sub =
      rawSub && !LEGACY_SUBHEAD_DEFAULTS.has(rawSub.toLowerCase())
        ? rawSub
        : sender
          ? `to someone worth celebrating · from ${sender}`
          : 'to someone worth celebrating';

    const rawWishEyebrow = config.loveLetterTitle?.trim() || '';
    const act4Eyebrow =
      rawWishEyebrow && !LEGACY_LETTER_TITLE_DEFAULTS.has(rawWishEyebrow.toLowerCase())
        ? rawWishEyebrow
        : recipient.toLowerCase() === 'you'
          ? 'and… make it count'
          : `for ${recipient}… make it count`;

    const explicitFilmWish = exp.birthdayWishMessage;
    const act4Message =
      typeof explicitFilmWish === 'string' && explicitFilmWish.trim()
        ? explicitFilmWish.trim()
        : extractConciseWish(config.loveLetterBody);

    return {
      recipient,
      sender,
      act1Eyebrow,
      act3Eyebrow,
      act3Sub,
      act4Eyebrow,
      act4Message,
    };
  }, [
    config.recipientName,
    config.senderName,
    config.occasionBadge,
    config.occasionCeremonyTitle,
    config.occasionSubheadline,
    config.loveLetterTitle,
    config.loveLetterBody,
    exp.birthdayWishMessage,
  ]);

  const startMusicOnInteraction = () => {
    const cfg = configRef.current;
    sound.primeAudio();
    if (cfg.bgMusicEnabled === false || musicStartedRef.current) return;
    musicStartedRef.current = true;
    sound.setThemeAtmosphere('lullaby');
    sound.setMusicMode(cfg.musicType || 'synth');
    if ((cfg.musicType === 'upload' || cfg.musicType === 'url') && cfg.musicAudioUrl) {
      sound.setCustomAudio(cfg.musicAudioUrl);
    }
    sound.startBackgroundMusic({
      startTime: cfg.bgMusicStartTime ?? 0,
      endTime: cfg.bgMusicEndTime ?? 0,
      loop: cfg.bgMusicLoop !== false,
    });
  };

  useEffect(() => {
    const suffix = personalized.recipient.toLowerCase() === 'you' ? '' : `, ${personalized.recipient}`;
    document.title = `Happy Birthday${suffix} · The Celebration Experience`;
  }, [personalized.recipient]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    if (mq.matches) setPartyUnlocked(true);
    const handler = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
      if (e.matches) setPartyUnlocked(true);
    };
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    setLitCandles(Array(candleTotal).fill(true));
    setAllCandlesBlown(false);
  }, [candleTotal]);

  useEffect(() => {
    if (exp.cakeFlavor) {
      setSelectedFlavor(exp.cakeFlavor);
    }
  }, [exp.cakeFlavor]);

  useEffect(() => {
    const t = window.setInterval(() => {
      setCountdown(getCountdownParts(exp.birthdayCountdownIso, config.birthdayDate));
    }, 1000);
    return () => clearInterval(t);
  }, [exp.birthdayCountdownIso, config.birthdayDate]);

  const stopMic = () => {
    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    micStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    micStreamRef.current = null;
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setMicListening(false);
  };

  useEffect(() => {
    const unregister = registerAudioCleanup(() => {
      stopMic();
      if (fireworksTimerRef.current) clearTimeout(fireworksTimerRef.current);
      if (replayTimerRef.current) clearTimeout(replayTimerRef.current);
      if (enterMusicTimerRef.current) clearTimeout(enterMusicTimerRef.current);
    });
    return () => {
      unregister();
      stopMic();
      if (fireworksTimerRef.current) clearTimeout(fireworksTimerRef.current);
      if (replayTimerRef.current) clearTimeout(replayTimerRef.current);
      if (enterMusicTimerRef.current) clearTimeout(enterMusicTimerRef.current);
      sound.stopAllThemeAudio();
    };
  }, []);

  useEffect(() => {
    if (litCandles.length > 0 && litCandles.every((lit) => !lit) && !allCandlesBlown) {
      setAllCandlesBlown(true);
      sound.playCelebrationPop();
      fireHeartConfetti();
      if (fireworksTimerRef.current) clearTimeout(fireworksTimerRef.current);
      fireworksTimerRef.current = window.setTimeout(() => fireFireworks(), 350);
      stopMic();
    }
  }, [litCandles, allCandlesBlown]);

  // =========================================================================
  // 4-ACT CUPID BOW & BLOSSOM TREE FILM ENGINE (100% PRESERVED)
  // =========================================================================
  useEffect(() => {
    if (!envelopeOpened || showPartyStage) return;
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ensureDrawnPlugin();

    const byId = <T extends HTMLElement | SVGElement>(id: string): T | null =>
      root.querySelector(`#${id}`) as T | null;

    const wishEl = byId<HTMLDivElement>('wish');
    const hero = byId<HTMLElement>('hero');
    const eyebrow = byId<HTMLParagraphElement>('eyebrow');
    const hint = byId<HTMLParagraphElement>('hint');
    const motes = byId<HTMLDivElement>('motes');
    const target = byId<HTMLDivElement>('target');
    const targetHeart = byId<HTMLSpanElement>('targetHeart');
    const heartGlow = target?.querySelector('.heart__glow') as HTMLSpanElement | null;
    const aim = byId<HTMLDivElement>('aim');

    const archery = byId<HTMLDivElement>('archery');
    const bow = byId<SVGSVGElement>('bow');
    const arrow = byId<SVGSVGElement>('arrow');
    const strL = byId<SVGLineElement>('strL');
    const strR = byId<SVGLineElement>('strR');
    const serving = byId<SVGCircleElement>('serving');
    const tip = byId<SVGCircleElement>('tip');

    const flood = byId<HTMLDivElement>('flood');
    const field = byId<HTMLDivElement>('field');
    const camera = byId<HTMLDivElement>('camera');
    const fgrid = byId<HTMLDivElement>('fgrid');
    const kEyebrow = byId<HTMLParagraphElement>('kEyebrow');
    const kSub = byId<HTMLParagraphElement>('kSub');
    const wLine1El = byId<HTMLSpanElement>('wLine1');
    const wLine2El = byId<HTMLSpanElement>('wLine2');
    const barTop = byId<HTMLDivElement>('barTop');
    const barBot = byId<HTMLDivElement>('barBot');
    const ulineWrap = byId<SVGSVGElement>('uline');
    const uline = ulineWrap?.querySelector('.uline__path') as SVGPathElement | null;
    const bloom = byId<HTMLDivElement>('bloom');
    const replay = byId<HTMLButtonElement>('replay');
    const exploreBtn = byId<HTMLButtonElement>('exploreCelebration');

    if (
      !wishEl ||
      !hero ||
      !eyebrow ||
      !hint ||
      !motes ||
      !target ||
      !targetHeart ||
      !heartGlow ||
      !aim ||
      !archery ||
      !bow ||
      !arrow ||
      !strL ||
      !strR ||
      !serving ||
      !tip ||
      !flood ||
      !field ||
      !camera ||
      !fgrid ||
      !kEyebrow ||
      !kSub ||
      !wLine1El ||
      !wLine2El ||
      !barTop ||
      !barBot ||
      !uline ||
      !bloom ||
      !replay ||
      !exploreBtn
    ) {
      return;
    }

    const blobs = Array.from(root.querySelectorAll('.blob'));

    let disposed = false;

    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isRecord =
      typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('record');

    if (isRecord) window.bdayCues = [];
    let recT0 = 0;
    function cue(name: string) {
      if (isRecord && recT0 && window.bdayCues) {
        window.bdayCues.push({ cue: name, t: (performance.now() - recT0) / 1000 });
      }
    }

    const rand = (a: number, b: number) => a + Math.random() * (b - a);
    const pick = <T,>(a: T[]): T => a[(Math.random() * a.length) | 0];
    const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
    const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
    const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
    const easeOutBack = (t: number) => {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    };

    function shade(hex: string, amt: number) {
      const n = parseInt(hex.slice(1), 16);
      const r = clamp((n >> 16) + amt, 0, 255);
      const g = clamp(((n >> 8) & 255) + amt, 0, 255);
      const b = clamp((n & 255) + amt, 0, 255);
      return `rgb(${r | 0},${g | 0},${b | 0})`;
    }

    /* TREE ENGINE (Act 4) */
    const BLOSSOM = [
      { c0: '#ffe1ec', c1: '#ff80aa' },
      { c0: '#ffd0e0', c1: '#f4577f' },
      { c0: '#ffc4d2', c1: '#e23b67' },
      { c0: '#ffd9c4', c1: '#ff8a5b' },
      { c0: '#ffeec2', c1: '#f6b13e' },
      { c0: '#ffd2e6', c1: '#e84d9a' },
    ];

    const T = {
      trunkStart: 0.1,
      branchSpan: 1.8,
      bloomT0: 1.25,
      bloomSpan: 2.0,
      petalT0: 2.45,
      noteStart: 0.45,
      done: 4.6,
    };

    const SS = 168;

    function heartShape(c: CanvasRenderingContext2D, x: number, top: number, w: number, h: number) {
      c.beginPath();
      c.moveTo(x, top + h * 0.28);
      c.bezierCurveTo(x, top, x - w * 0.5, top, x - w * 0.5, top + h * 0.28);
      c.bezierCurveTo(x - w * 0.5, top + h * 0.6, x - w * 0.16, top + h * 0.8, x, top + h);
      c.bezierCurveTo(x + w * 0.16, top + h * 0.8, x + w * 0.5, top + h * 0.6, x + w * 0.5, top + h * 0.28);
      c.bezierCurveTo(x + w * 0.5, top, x, top, x, top + h * 0.28);
      c.closePath();
    }

    function makeBlossom({ c0, c1 }: { c0: string; c1: string }, soft: boolean) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = SS;
      const c = cv.getContext('2d')!;
      const w = SS * 0.62;
      const h = SS * 0.58;
      const x = SS / 2;
      const top = SS * 0.17;

      c.save();
      c.shadowColor = 'rgba(150,38,72,0.32)';
      c.shadowBlur = SS * 0.085;
      c.shadowOffsetY = SS * 0.05;
      c.fillStyle = c1;
      heartShape(c, x, top, w, h);
      c.fill();
      c.restore();

      const g = c.createRadialGradient(x - w * 0.2, top + h * 0.2, h * 0.04, x, top + h * 0.42, h * 0.92);
      g.addColorStop(0, c0);
      g.addColorStop(0.55, c1);
      g.addColorStop(1, shade(c1, -26));
      heartShape(c, x, top, w, h);
      c.fillStyle = g;
      c.fill();

      c.save();
      heartShape(c, x, top, w, h);
      c.clip();
      const g2 = c.createLinearGradient(0, top, 0, top + h);
      g2.addColorStop(0, 'rgba(255,255,255,0)');
      g2.addColorStop(0.65, 'rgba(110,16,46,0)');
      g2.addColorStop(1, 'rgba(110,16,46,0.26)');
      c.fillStyle = g2;
      c.fillRect(0, 0, SS, SS);
      c.globalAlpha = 0.55;
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.ellipse(x - w * 0.15, top + h * 0.24, w * 0.17, h * 0.11, -0.5, 0, Math.PI * 2);
      c.fill();
      c.restore();

      if (!soft) return cv;

      const cv2 = document.createElement('canvas');
      cv2.width = cv2.height = SS;
      const c2 = cv2.getContext('2d')!;
      c2.filter = 'blur(2.6px)';
      c2.drawImage(cv, 0, 0);
      c2.filter = 'none';
      c2.globalCompositeOperation = 'source-atop';
      c2.globalAlpha = 0.42;
      c2.fillStyle = '#fff3ea';
      c2.fillRect(0, 0, SS, SS);
      return cv2;
    }

    function makeBokeh(rgb: string) {
      const S = 128;
      const cv = document.createElement('canvas');
      cv.width = cv.height = S;
      const c = cv.getContext('2d')!;
      const g = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
      g.addColorStop(0, `rgba(${rgb},0.9)`);
      g.addColorStop(0.45, `rgba(${rgb},0.22)`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = g;
      c.fillRect(0, 0, S, S);
      return cv;
    }

    function makeSparkle() {
      const S = 64;
      const cv = document.createElement('canvas');
      cv.width = cv.height = S;
      const c = cv.getContext('2d')!;
      const m = S / 2;
      const g = c.createRadialGradient(m, m, 0, m, m, m);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.25, 'rgba(255,236,200,0.5)');
      g.addColorStop(1, 'rgba(255,236,200,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(m, m, m, 0, 6.2832);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.95)';
      c.translate(m, m);
      for (let k = 0; k < 2; k++) {
        c.beginPath();
        c.moveTo(0, -m);
        c.quadraticCurveTo(0, 0, m, 0);
        c.quadraticCurveTo(0, 0, 0, m);
        c.quadraticCurveTo(0, 0, -m, 0);
        c.quadraticCurveTo(0, 0, 0, -m);
        c.fill();
        c.rotate(Math.PI / 4);
        c.scale(0.5, 0.5);
      }
      return cv;
    }

    let SPR: { crisp: HTMLCanvasElement[]; soft: HTMLCanvasElement[] } = { crisp: [], soft: [] };
    let BOKEH: HTMLCanvasElement[] = [];
    let SPARKLE: HTMLCanvasElement | null = null;
    function buildSprites() {
      SPR = {
        crisp: BLOSSOM.map((b) => makeBlossom(b, false)),
        soft: BLOSSOM.map((b) => makeBlossom(b, true)),
      };
      BOKEH = [makeBokeh('255,224,188'), makeBokeh('255,196,214'), makeBokeh('255,238,210')];
      SPARKLE = makeSparkle();
    }

    function drawSprite(
      sprite: HTMLCanvasElement | null,
      x: number,
      y: number,
      size: number,
      rot: number,
      alpha: number
    ) {
      if (!sprite || !ctx) return;
      ctx.save();
      ctx.translate(x, y);
      if (rot) ctx.rotate(rot);
      ctx.globalAlpha = alpha;
      ctx.drawImage(sprite, -size * 0.5, -size * 0.47, size, size);
      ctx.restore();
    }

    let heartPoly: Array<[number, number]> = [];
    function buildHeartPoly() {
      const raw: Array<[number, number]> = [];
      let minX = 1e9;
      let maxX = -1e9;
      let minY = 1e9;
      let maxY = -1e9;
      for (let i = 0; i <= 160; i++) {
        const t = (i / 160) * Math.PI * 2;
        const x = 16 * Math.pow(Math.sin(t), 3);
        const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        raw.push([x, y]);
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      const midX = (minX + maxX) / 2;
      const midY = (minY + maxY) / 2;
      const hw = (maxX - minX) / 2;
      const hh = (maxY - minY) / 2;
      heartPoly = raw.map(([x, y]) => [(x - midX) / hw, (y - midY) / hh]);
    }

    function pointInPoly(x: number, y: number) {
      let inside = false;
      const p = heartPoly;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const xi = p[i][0];
        const yi = p[i][1];
        const xj = p[j][0];
        const yj = p[j][1];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
          inside = !inside;
        }
      }
      return inside;
    }

    let W = 0;
    let H = 0;
    let dpr = 1;
    let cx = 0;
    let cy = 0;
    let rx = 0;
    let ry = 0;
    let groundY = 0;
    let branches: BranchSeg[] = [];
    let hearts: CanopyHeart[] = [];
    let petals: FallingPetal[] = [];
    let rested: RestedPetal[] = [];
    let orbs: BokehOrb[] = [];
    let floaters: FloaterPetal[] = [];
    let twinkles: TwinkleSparkle[] = [];
    let bgGrad: CanvasGradient | null = null;
    let glowGrad: CanvasGradient | null = null;
    let groundGrad: CanvasGradient | null = null;

    const quad = (b: BranchSeg, t: number) => {
      const m = 1 - t;
      const a = m * m;
      const k = 2 * m * t;
      const d = t * t;
      return {
        x: a * b.x1 + k * b.cx + d * b.x2,
        y: a * b.y1 + k * b.cy + d * b.y2,
      };
    };

    function barkGrad(x1: number, y1: number, x2: number, y2: number, depth: number) {
      const g = ctx!.createLinearGradient(x1, y1, x2, y2);
      g.addColorStop(0, `hsl(348 26% ${26 + depth * 3}%)`);
      g.addColorStop(1, `hsl(346 24% ${40 + depth * 5}%)`);
      return g;
    }

    function buildScene() {
      branches = [];
      hearts = [];
      petals = [];
      rested = [];
      twinkles = [];
      orbs = [];
      floaters = [];
      buildHeartPoly();
      if (!W || !H || !ctx) return;

      const wide = W / H > 1.2;
      cx = W * (wide ? 0.57 : 0.5);
      cy = H * (wide ? 0.37 : 0.38);
      ry = Math.min(H * (wide ? 0.33 : 0.33), W * 0.34);
      rx = ry * 1.16;
      groundY = H * 0.93;

      bgGrad = ctx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, '#fff3e9');
      bgGrad.addColorStop(0.46, '#ffe7d6');
      bgGrad.addColorStop(0.78, '#fcd9c4');
      bgGrad.addColorStop(1, '#f3c4b5');

      glowGrad = ctx.createRadialGradient(cx, cy, ry * 0.1, cx, cy, ry * 1.55);
      glowGrad.addColorStop(0, 'rgba(255,219,170,0.6)');
      glowGrad.addColorStop(0.5, 'rgba(255,170,150,0.2)');
      glowGrad.addColorStop(1, 'rgba(255,170,150,0)');

      groundGrad = ctx.createRadialGradient(cx, H * 1.02, ry * 0.2, cx, H * 1.02, ry * 1.6);
      groundGrad.addColorStop(0, 'rgba(255,205,165,0.5)');
      groundGrad.addColorStop(1, 'rgba(255,205,165,0)');

      for (let i = 0; i < 11; i++) {
        orbs.push({
          x: rand(0, W),
          y: rand(0, H),
          r: rand(W * 0.05, W * 0.17),
          vy: rand(-6, -16),
          drift: rand(-0.3, 0.3),
          phase: rand(0, 6.28),
          alpha: rand(0.05, 0.13),
          sprite: pick(BOKEH),
        });
      }

      const FN = wide ? 18 : 15;
      for (let i = 0; i < FN; i++) {
        const depth = Math.random();
        floaters.push({
          x: rand(0, W),
          y: rand(-H * 0.1, H * 1.1),
          depth,
          idx: (Math.random() * BLOSSOM.length) | 0,
          box: lerp(Math.min(W, H) * 0.025, Math.min(W, H) * 0.075, depth),
          vy: lerp(7, 20, depth),
          sway: rand(8, 22),
          phase: rand(0, 6.28),
          rot: rand(-0.4, 0.4),
          vrot: rand(-0.5, 0.5),
          baseA: lerp(0.16, 0.5, depth),
          soft: depth < 0.45,
        });
      }

      const baseX = cx;
      const baseY = H * 1.0;
      const trunkTopY = cy + ry * 0.62;
      const trunkW = Math.max(9, W * 0.024);
      const limbLen = ry * 0.6;
      const insidePx = (x: number, y: number, m = 0.9) =>
        pointInPoly((x - cx) / (rx * m), (cy - y) / (ry * m));

      function addBranch(
        x: number,
        y: number,
        ang: number,
        len: number,
        w0: number,
        depth: number,
        t0: number
      ) {
        let ex = x + Math.cos(ang) * len;
        let ey = y + Math.sin(ang) * len;
        let clipped = false;
        if (!insidePx(ex, ey)) {
          let lo = 0;
          let hi = 1;
          for (let k = 0; k < 12; k++) {
            const mid = (lo + hi) / 2;
            if (insidePx(x + Math.cos(ang) * len * mid, y + Math.sin(ang) * len * mid)) {
              lo = mid;
            } else {
              hi = mid;
            }
          }
          ex = x + Math.cos(ang) * len * lo;
          ey = y + Math.sin(ang) * len * lo;
          clipped = true;
        }
        const mx = (x + ex) / 2;
        const my = (y + ey) / 2;
        const perp = ang + Math.PI / 2;
        const bend = rand(-1, 1) * len * 0.12;
        const w1 = w0 * 0.66;
        branches.push({
          x1: x,
          y1: y,
          cx: mx + Math.cos(perp) * bend,
          cy: my + Math.sin(perp) * bend,
          x2: ex,
          y2: ey,
          w0,
          w1,
          t0,
          dur: Math.max(0.14, 0.32 - depth * 0.03),
          depth,
          grad: barkGrad(x, y, ex, ey, depth),
        });
        return { ex, ey, w1, clipped };
      }

      function grow(
        x: number,
        y: number,
        ang: number,
        len: number,
        w: number,
        depth: number,
        t0: number
      ) {
        const r = addBranch(x, y, ang, len, w, depth, t0);
        if (r.clipped || depth >= 6 || len < ry * 0.06) return;
        const childT0 = t0 + (0.32 - depth * 0.03) * 0.6;
        const n = Math.random() < 0.55 ? 2 : 3;
        for (let i = 0; i < n; i++) {
          const spread = 0.6 * (i - (n - 1) / 2) + rand(-0.22, 0.22);
          const lift = -0.06 + rand(-0.05, 0.05);
          grow(r.ex, r.ey, ang + spread + lift, len * rand(0.74, 0.84), r.w1, depth + 1, childT0 + i * 0.03);
        }
      }

      addBranch(baseX, baseY, -Math.PI / 2, baseY - trunkTopY, trunkW, 0, T.trunkStart);
      branches[0].dur = 0.55;
      const limbT0 = T.trunkStart + 0.36;
      const L = 3;
      for (let i = 0; i < L; i++) {
        const ang = -Math.PI / 2 + 0.62 * (i - (L - 1) / 2) + rand(-0.12, 0.12);
        grow(baseX, trunkTopY, ang, limbLen, trunkW * 0.7, 1, limbT0 + i * 0.05);
      }
      const maxT0 = branches.reduce((m, b) => Math.max(m, b.t0 + b.dur), 0);
      const sc = (T.branchSpan - T.trunkStart) / (maxT0 - T.trunkStart);
      for (const b of branches) b.t0 = T.trunkStart + (b.t0 - T.trunkStart) * sc;

      const COUNT = Math.round(clamp((rx * ry) / 56, 250, 440));
      const baseBox = clamp(Math.min(W, H) * 0.115, 30, 74);
      let guard = 0;
      while (hearts.length < COUNT && guard < COUNT * 50) {
        guard++;
        const u = rand(-1.06, 1.06);
        const v = rand(-1.06, 1.06);
        if (!pointInPoly(u, v)) continue;
        const x = cx + u * rx;
        const y = cy - v * ry;
        const d = clamp01(Math.hypot(u, v + 1) / 2.4);
        const t0 = T.bloomT0 + d * (T.bloomSpan * 0.82) + rand(0, T.bloomSpan * 0.18);
        const soft = Math.random() < 0.42;
        hearts.push({
          x,
          y,
          idx: (Math.random() * BLOSSOM.length) | 0,
          soft,
          box: baseBox * (soft ? rand(0.6, 0.85) : rand(0.78, 1.12)),
          rot: rand(-0.55, 0.55),
          sway: rand(0, 6.28),
          t0,
        });
      }
      hearts.sort((a, b) => (a.soft === b.soft ? a.y - b.y : a.soft ? -1 : 1));
    }

    function drawBackground() {
      if (!ctx || !bgGrad || !groundGrad) return;
      ctx.globalAlpha = 1;
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 1;
      ctx.fillStyle = groundGrad;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    function drawGodRays(t: number, intensity: number) {
      if (intensity <= 0 || !ctx) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const ox = cx;
      const oy = cy - ry * 0.35;
      const R = Math.hypot(W, H) * 1.1;
      const rays = 9;
      const sweep = Math.sin(t * 0.07) * 0.18;
      for (let i = 0; i < rays; i++) {
        const a = -Math.PI / 2 + sweep + (i - (rays - 1) / 2) * 0.2;
        const hw = 0.035 + 0.02 * (0.5 + 0.5 * Math.sin(t * 0.5 + i * 1.7));
        const a1 = a - hw;
        const a2 = a + hw;
        const g = ctx.createLinearGradient(ox, oy, ox + Math.cos(a) * R, oy + Math.sin(a) * R);
        g.addColorStop(0, `rgba(255,232,190,${0.1 * intensity})`);
        g.addColorStop(0.5, `rgba(255,214,170,${0.05 * intensity})`);
        g.addColorStop(1, 'rgba(255,214,170,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(ox + Math.cos(a1) * R, oy + Math.sin(a1) * R);
        ctx.lineTo(ox + Math.cos(a2) * R, oy + Math.sin(a2) * R);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    function drawGlow(t: number) {
      const gi = clamp01((t - T.bloomT0) / (T.bloomSpan * 0.9));
      if (gi <= 0 || !ctx || !glowGrad) return;
      ctx.save();
      ctx.globalAlpha = gi;
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = glowGrad;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    function drawBokeh(t: number, dt: number) {
      if (!ctx) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const o of orbs) {
        o.y += o.vy * dt;
        o.x += Math.sin(t * 0.3 + o.phase) * o.drift;
        if (o.y < -o.r) {
          o.y = H + o.r;
          o.x = rand(0, W);
        }
        ctx.globalAlpha = o.alpha;
        ctx.drawImage(o.sprite, o.x - o.r, o.y - o.r, o.r * 2, o.r * 2);
      }
      ctx.restore();
    }

    function drawFloaters(t: number, dt: number, front: boolean) {
      const appear = clamp01((t - 0.2) / 1.4);
      if (appear <= 0) return;
      for (const f of floaters) {
        if ((f.depth >= 0.6) !== front) continue;
        f.y -= f.vy * dt;
        f.x += Math.sin(t * 0.5 + f.phase) * f.sway * dt;
        f.rot += f.vrot * dt;
        if (f.y < -f.box) {
          f.y = H + f.box;
          f.x = rand(0, W);
        }
        drawSprite((f.soft ? SPR.soft : SPR.crisp)[f.idx], f.x, f.y, f.box, f.rot, f.baseA * appear);
      }
    }

    function drawBranches(t: number) {
      if (!ctx) return;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const b of branches) {
        const f = clamp01((t - b.t0) / b.dur);
        if (f <= 0) continue;
        const e = easeOutCubic(f);
        ctx.strokeStyle = b.grad;
        const steps = 12;
        const last = Math.max(1, Math.ceil(steps * e));
        let prev = quad(b, 0);
        for (let i = 1; i <= last; i++) {
          const tt = Math.min(e, i / steps);
          const p = quad(b, tt);
          ctx.lineWidth = lerp(b.w0, b.w1, tt);
          ctx.beginPath();
          ctx.moveTo(prev.x, prev.y);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
          prev = p;
        }
      }
    }

    function drawHearts(t: number) {
      const breathe = 1 + Math.sin(t * 0.8) * 0.012;
      for (const h of hearts) {
        const p = clamp01((t - h.t0) / 0.6);
        if (p <= 0) continue;
        const scale = Math.max(0, easeOutBack(p));
        let alpha = clamp01(p * 1.7);
        if (h.soft) alpha *= 0.8;
        const settled = clamp01((t - h.t0 - 0.6) / 0.7);
        const sway = settled * Math.sin(t * 1.5 + h.sway) * (h.box * 0.05);
        const rise = (1 - easeOutCubic(p)) * h.box * 0.45;
        const hx = cx + (h.x - cx) * breathe + sway;
        const hy = cy + (h.y - cy) * breathe - rise;
        drawSprite((h.soft ? SPR.soft : SPR.crisp)[h.idx], hx, hy, h.box * scale, h.rot + sway * 0.012, alpha);
      }
    }

    function updateTwinkles(t: number, dt: number) {
      if (!ctx) return;
      const active = t > T.bloomT0 + T.bloomSpan * 0.45;
      if (active && twinkles.length < 9 && Math.random() < 0.5) {
        const h = hearts[(Math.random() * hearts.length) | 0];
        if (h) {
          twinkles.push({
            x: h.x,
            y: h.y,
            size: rand(0.6, 1.3) * (Math.min(W, H) * 0.05),
            age: 0,
            life: rand(0.7, 1.2),
            rot: rand(0, 6.28),
          });
        }
      }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = twinkles.length - 1; i >= 0; i--) {
        const s = twinkles[i];
        s.age += dt;
        const k = s.age / s.life;
        if (k >= 1) {
          twinkles.splice(i, 1);
          continue;
        }
        const a = Math.sin(k * Math.PI);
        drawSprite(SPARKLE, s.x, s.y, s.size * (0.6 + 0.4 * a), s.rot + k * 1.2, a);
      }
      ctx.restore();
    }

    function spawnPetal() {
      const h = hearts[(Math.random() * hearts.length) | 0];
      if (!h) return;
      petals.push({
        x: h.x + rand(-8, 8),
        y: h.y + rand(-8, 8),
        vy: rand(14, 30),
        vx: rand(-8, 8),
        sway: rand(0.6, 1.4),
        phase: rand(0, 6.28),
        box: h.box * rand(0.34, 0.6),
        idx: h.idx,
        rot: rand(0, 6.28),
        vrot: rand(-1.4, 1.4),
        age: 0,
        land: groundY + rand(-6, H * 0.05),
      });
    }

    function drawPetals(t: number, dt: number) {
      for (let i = petals.length - 1; i >= 0; i--) {
        const p = petals[i];
        p.age += dt;
        p.vy += 8 * dt;
        p.x += (p.vx + Math.sin(t * p.sway + p.phase) * 16) * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
        if (p.y >= p.land) {
          rested.push({
            x: clamp(p.x, 6, W - 6),
            y: p.land,
            box: p.box,
            idx: p.idx,
            rot: p.rot,
            a: rand(0.7, 0.95),
          });
          if (rested.length > 90) rested.shift();
          petals.splice(i, 1);
          continue;
        }
        const a = p.age < 0.3 ? p.age / 0.3 : 1;
        drawSprite(SPR.crisp[p.idx], p.x, p.y, p.box, p.rot, a);
      }
    }

    function drawRested() {
      for (const r of rested) drawSprite(SPR.crisp[r.idx], r.x, r.y, r.box, r.rot, r.a);
    }

    function showWish(on: boolean) {
      wishEl?.classList.toggle('is-in', on);
    }

    let treeStartT = 0;
    let treeLastT = 0;
    let treeRAF = 0;
    let lastPetal = 0;
    let replayArmed = false;
    window.bdayDone = false;

    function armReplay() {
      if (replay) {
        replay.hidden = false;
      }
      if (exploreBtn) {
        exploreBtn.hidden = false;
      }
      requestAnimationFrame(() => {
        if (!disposed) {
          replay?.classList.add('is-shown');
          exploreBtn?.classList.add('is-shown');
          setPartyUnlocked(true);
        }
      });
    }

    function treeFrame(now: number) {
      if (disposed) return;
      if (!treeStartT) {
        treeStartT = now;
        treeLastT = now;
      }
      const t = (now - treeStartT) / 1000;
      const dt = Math.min(0.05, (now - treeLastT) / 1000);
      treeLastT = now;

      const rays = clamp01((t - T.bloomT0) / T.bloomSpan);

      drawBackground();
      drawGodRays(t, rays);
      drawGlow(t);
      drawBokeh(t, dt);
      drawFloaters(t, dt, false);
      drawBranches(t);
      drawHearts(t);
      updateTwinkles(t, dt);
      if (t > T.petalT0 && now - lastPetal > 150) {
        spawnPetal();
        spawnPetal();
        lastPetal = now;
      }
      drawPetals(t, dt);
      drawRested();
      drawFloaters(t, dt, true);

      showWish(t >= T.noteStart);

      if (!window.bdayDone && t >= T.done) {
        window.bdayDone = true;
        fireHeartConfetti();
      }
      if (!replayArmed && t >= T.done + 0.8) {
        replayArmed = true;
        armReplay();
      }

      treeRAF = requestAnimationFrame(treeFrame);
    }

    function treeStart() {
      treeStartT = 0;
      treeLastT = 0;
      lastPetal = 0;
      replayArmed = false;
      window.bdayDone = false;
      cue('grow');
      buildScene();
      if (!treeRAF) treeRAF = requestAnimationFrame(treeFrame);
    }

    function treeStop() {
      if (treeRAF) {
        cancelAnimationFrame(treeRAF);
        treeRAF = 0;
      }
      ctx?.clearRect(0, 0, W, H);
    }

    function drawFinal() {
      buildScene();
      drawBackground();
      drawGodRays(0, 1);
      drawGlow(T.done);
      drawBokeh(0, 0);
      drawFloaters(99, 0, false);
      drawBranches(99);
      drawHearts(99);
      for (let i = 0; i < 40; i++) {
        const h = hearts[(Math.random() * hearts.length) | 0];
        if (h) {
          rested.push({
            x: clamp(h.x + rand(-W * 0.3, W * 0.3), 6, W - 6),
            y: groundY + rand(-6, H * 0.05),
            box: h.box * 0.5,
            idx: h.idx,
            rot: rand(0, 6.28),
            a: 0.85,
          });
        }
      }
      drawRested();
      drawFloaters(99, 0, true);
      showWish(true);
      window.bdayDone = true;
    }

    /* ACTS 1–3 (GSAP) */
    function splitWord(el: HTMLElement, text: string) {
      const chars = [...text];
      el.textContent = '';
      return chars.map((c) => {
        const s = document.createElement('span');
        s.className = 'hl__ch';
        s.textContent = c === ' ' ? ' ' : c;
        el.appendChild(s);
        return s;
      });
    }

    const line1Chars = splitWord(wLine1El, 'Happy');
    const line2Chars = splitWord(wLine2El, 'Birthday');
    const kChars = [...line1Chars, ...line2Chars];

    function buildMotes() {
      if (!motes) return;
      motes.innerHTML = '';
      for (let i = 0; i < 12; i++) {
        const m = document.createElement('span');
        m.className = 'mote';
        const s = rand(4, 12);
        m.style.width = m.style.height = `${s}px`;
        m.style.left = `${rand(4, 96)}%`;
        m.style.top = `${rand(10, 96)}%`;
        motes.appendChild(m);
        gsap.set(m, { opacity: rand(0.25, 0.7) });
        gsap.to(m, {
          y: -rand(40, 140),
          x: rand(-30, 30),
          duration: rand(7, 14),
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
          delay: -rand(0, 8),
        });
        gsap.to(m, {
          opacity: rand(0.1, 0.5),
          duration: rand(2.5, 5),
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        });
      }
    }

    let svgScale = 1;
    let arrowBaseX = 0;
    let arrowBaseY = 0;
    let maxDraw = 120;
    let curDraw = 0;
    let pullUX = 0;
    let pullUY = 1;
    const REST_NOCK = 96;
    const nockProxy = { val: REST_NOCK };

    function applyNock() {
      const y = String(nockProxy.val);
      strL?.setAttribute('y2', y);
      strR?.setAttribute('y2', y);
      serving?.setAttribute('cy', y);
    }

    function refreshRig() {
      if (!archery || !bow || !serving || !arrow || !W || !H) return;
      const gripX = W * 0.24;
      const gripY = H * 0.76;
      const heartX = W * 0.5;
      const heartY = H * 0.33;
      const aimRad = Math.atan2(heartX - gripX, gripY - heartY);
      pullUX = -Math.sin(aimRad);
      pullUY = Math.cos(aimRad);

      nockProxy.val = REST_NOCK;
      applyNock();
      gsap.set(archery, { rotation: 0, scale: 1, x: 0, y: 0 });
      archery.style.left = '0px';
      archery.style.top = '0px';
      gsap.set(arrow, { x: 0, y: 0 });

      const aR = archery.getBoundingClientRect();
      const bR = bow.getBoundingClientRect();
      const sR = serving.getBoundingClientRect();
      const rR = arrow.getBoundingClientRect();
      svgScale = bR.width / 460 || 1;

      const gripLX = bR.left - aR.left + 0.5 * bR.width;
      const gripLY = bR.top - aR.top + (240 / 300) * bR.height;
      const nockLX = sR.left - aR.left + 0.5 * sR.width;
      const nockLY = sR.top - aR.top + 0.5 * sR.height;
      arrowBaseX = nockLX - (rR.left - aR.left + 0.5 * rR.width);
      arrowBaseY = nockLY - (rR.top - aR.top + (205 / 220) * rR.height);

      archery.style.left = `${gripX - gripLX}px`;
      archery.style.top = `${gripY - gripLY}px`;
      gsap.set(archery, {
        transformOrigin: `${gripLX}px ${gripLY}px`,
        rotation: (aimRad * 180) / Math.PI,
      });
      gsap.set(arrow, { x: arrowBaseX, y: arrowBaseY });
      maxDraw = Math.min(bR.height * 0.72, H * 0.16, 132);
      curDraw = 0;
    }

    function setDraw(d: number) {
      curDraw = clamp(d, 0, maxDraw);
      gsap.set(arrow, { x: arrowBaseX, y: arrowBaseY + curDraw });
      nockProxy.val = REST_NOCK + curDraw / svgScale;
      applyNock();
      gsap.set(aim, { opacity: 0.55 * (curDraw / (maxDraw || 1)) });
    }

    let beatTL: gsap.core.Timeline | null = null;
    function startBeat() {
      if (disposed) return;
      beatTL?.kill();
      gsap.set(targetHeart, { scale: 1 });
      gsap.set(heartGlow, { scale: 1, opacity: 0.7 });
      beatTL = gsap.timeline({ repeat: -1, repeatDelay: 0.5 });
      beatTL
        .to(targetHeart, { scale: 1.07, duration: 0.13, ease: 'power2.out' }, 0)
        .to(heartGlow, { scale: 1.15, opacity: 0.9, duration: 0.13, ease: 'power2.out' }, 0)
        .to(targetHeart, { scale: 1.0, duration: 0.2, ease: 'power2.in' }, 0.13)
        .to(targetHeart, { scale: 1.05, duration: 0.12, ease: 'power2.out' }, 0.3)
        .to(targetHeart, { scale: 1.0, duration: 0.5, ease: 'power2.inOut' }, 0.42)
        .to(heartGlow, { scale: 1.0, opacity: 0.7, duration: 0.7, ease: 'power2.inOut' }, 0.3);
    }

    function stopBeat() {
      if (beatTL) {
        beatTL.kill();
        beatTL = null;
      }
      gsap.set(targetHeart, { scale: 1 });
    }

    function miniHeartSVG(fill: string) {
      return `<svg viewBox="0 0 24 22" width="100%" height="100%"><path d="M12 20C5.5 15 1.5 11.4 1.5 6.9 1.5 3.6 4 1.5 7 1.5c2 0 3.4 1.1 5 3 1.6-1.9 3-3 5-3 3 0 5.5 2.1 5.5 5.4C23.5 11.4 19.5 15 12 20Z" fill="${fill}"/></svg>`;
    }

    function burstHearts() {
      if (!target || !hero) return;
      sound.playSparkleChime();
      const r = target.getBoundingClientRect();
      const hr = hero.getBoundingClientRect();
      const ox = r.left - hr.left + r.width / 2;
      const oy = r.top - hr.top + r.height * 0.42;
      const cols = ['#ff6f97', '#ffb14e', '#ff8fae', '#ffd36a', '#e23b67'];
      const frag = document.createDocumentFragment();
      const nodes: Array<{ el: HTMLSpanElement; heart: boolean }> = [];
      for (let i = 0; i < 12; i++) {
        const heart = i < 8;
        const el = document.createElement('span');
        el.className = 'burst';
        const s = heart ? rand(12, 22) : rand(4, 8);
        el.style.cssText = `position:absolute;left:${ox}px;top:${oy}px;width:${s}px;height:${s}px;margin:${-s / 2}px 0 0 ${-s / 2}px;pointer-events:none;z-index:4;`;
        if (heart) {
          el.innerHTML = miniHeartSVG(pick(cols));
        } else {
          el.style.borderRadius = '50%';
          el.style.background = 'radial-gradient(circle,#fff,rgba(255,210,150,0) 70%)';
        }
        frag.appendChild(el);
        nodes.push({ el, heart });
      }
      hero.appendChild(frag);
      nodes.forEach(({ el, heart }) => {
        const ang = rand(-Math.PI, 0);
        const dist = rand(heart ? 70 : 40, heart ? 190 : 120);
        gsap.to(el, {
          x: Math.cos(ang) * dist,
          y: Math.sin(ang) * dist - rand(10, 50),
          rotation: rand(-120, 120),
          scale: heart ? rand(0.7, 1.2) : rand(0.4, 1),
          duration: rand(0.7, 1.15),
          ease: 'power2.out',
        });
        gsap.to(el, {
          opacity: 0,
          duration: 0.5,
          delay: rand(0.35, 0.6),
          ease: 'power1.in',
          onComplete: () => el.remove(),
        });
      });
    }

    function shotGeom() {
      const tipR = tip!.getBoundingClientRect();
      const tRect = target!.getBoundingClientRect();
      const hr = hero!.getBoundingClientRect();
      const tipX = tipR.left + tipR.width / 2;
      const tipY = tipR.top + tipR.height / 2;
      const tcxScreen = tRect.left + tRect.width / 2;
      const tcyScreen = tRect.top + tRect.height / 2;
      const flightDist = Math.hypot(tcxScreen - tipX, tcyScreen - tipY);

      const tcxLocal = tcxScreen - hr.left;
      const tcyLocal = tcyScreen - hr.top;
      const fallPx = Math.min(H * 0.26, H - tcyLocal - tRect.height * 0.4);
      const impactX = tcxLocal;
      const impactY = tcyLocal + fallPx;
      const distC = Math.hypot(Math.max(impactX, W - impactX), Math.max(impactY, H - impactY));
      const reach = Math.hypot(W / 2, H / 2);

      return {
        arrowStartY: arrowBaseY + curDraw,
        arrowFlyY: arrowBaseY + curDraw - flightDist,
        drawnNock: REST_NOCK + curDraw / svgScale,
        fallPx,
        fx: impactX - W / 2,
        fy: impactY - H / 2,
        floodScale: (distC * 1.12) / 70,
        bloomScale: (reach * 1.2) / 30,
      };
    }

    let filmTL: gsap.core.Timeline | null = null;
    let enterTL: gsap.core.Timeline | null = null;
    let springTween: gsap.core.Tween | null = null;
    let autoFireTween: gsap.core.Tween | null = null;
    let autoFireDelay: gsap.core.Tween | null = null;

    function buildFilm(m: ReturnType<typeof shotGeom>) {
      const t = gsap.timeline({
        paused: true,
        onComplete: () => {
          if (disposed) return;
          gsap.set(field, { autoAlpha: 0 });
          treeStart();
          gsap.to(bloom, { autoAlpha: 0, duration: 1.15, ease: 'power2.out' });
        },
      });

      t.set(target, { y: 0, scaleX: 1, scaleY: 1, opacity: 1 })
        .set(arrow, { opacity: 1, x: arrowBaseX, y: m.arrowStartY, scaleY: 1 })
        .set([flood, bloom], { autoAlpha: 0, scale: 0.001, x: 0, y: 0 })
        .set(flood, { x: m.fx, y: m.fy })
        .set(field, { autoAlpha: 0 })
        .set(blobs, { opacity: 0 })
        .set(camera, { scale: 1, yPercent: 0 })
        .set(fgrid, { xPercent: 0, yPercent: 0 })
        .set(barTop, { yPercent: -100 })
        .set(barBot, { yPercent: 100 })
        .set(kEyebrow, { opacity: 0, y: 12 })
        .set(kSub, { opacity: 0, y: 12 })
        .set(kChars, { transformPerspective: 620, transformOrigin: '50% 100%', yPercent: 135, rotationX: -82 })
        .set(uline, { drawn: 0 });

      t.fromTo(
        nockProxy,
        { val: m.drawnNock },
        { val: REST_NOCK, duration: 0.5, ease: 'elastic.out(1,0.34)', onUpdate: applyNock },
        0
      )
        .to(arrow, { y: m.arrowFlyY, duration: 0.26, ease: 'power2.in' }, 0)
        .to(arrow, { scaleY: 1.16, duration: 0.14, ease: 'power2.in' }, 0)
        .to(arrow, { scaleY: 1.0, duration: 0.1, ease: 'power1.out' }, 0.16)
        .to(aim, { opacity: 0, duration: 0.18 }, 0)
        .to([eyebrow, hint], { opacity: 0, duration: 0.2, ease: 'power1.out' }, 0);

      t.add(burstHearts, 0.26)
        .to(target, { x: 7, y: -9, duration: 0.06, ease: 'power2.out' }, 0.26)
        .to(target, { x: 0, y: 0, duration: 0.32, ease: 'power2.out' }, 0.32)
        .to(target, { scale: 1.14, duration: 0.06, ease: 'power2.out' }, 0.26)
        .to(target, { scale: 1.0, duration: 0.26, ease: 'power2.inOut' }, 0.32)
        .to(arrow, { rotation: '+=4', duration: 0.05, yoyo: true, repeat: 4, ease: 'sine.inOut' }, 0.27)
        .set(arrow, { rotation: 0 }, 0.52)
        .to(arrow, { opacity: 0, duration: 0.16, ease: 'power1.out' }, 0.56);

      t.to(target, { y: m.fallPx, scaleX: 0.84, scaleY: 1.3, duration: 0.34, ease: 'power1.in' }, 0.64)
        .to(target, { scaleX: 1.4, scaleY: 0.6, duration: 0.07, ease: 'power2.out' }, 0.98)
        .set(flood, { autoAlpha: 1 }, 1.0)
        .fromTo(flood, { scale: 0.02 }, { scale: m.floodScale, duration: 0.34, ease: 'power2.in' }, 1.0)
        .to(target, { opacity: 0, duration: 0.12, ease: 'power1.out' }, 1.06);

      t.set(field, { autoAlpha: 1 }, 1.32)
        .set(hero, { autoAlpha: 0 }, 1.33)
        .to(blobs, { opacity: 1, duration: 0.6, ease: 'power2.out' }, 1.34)
        .set(flood, { autoAlpha: 0 }, 1.36);

      t.fromTo(camera, { scale: 1.0, yPercent: 0 }, { scale: 1.07, yPercent: -1.3, duration: 2.6, ease: 'none' }, 1.38)
        .fromTo(fgrid, { xPercent: 0, yPercent: 0 }, { xPercent: -1.5, yPercent: -1.0, duration: 2.6, ease: 'none' }, 1.38);

      t.call(cue, ['hit'], 0.26)
        .call(cue, ['flood'], 1.0)
        .call(cue, ['wish'], 1.68)
        .call(cue, ['wish2'], 2.06)
        .call(cue, ['bloom'], 3.42);

      t.to(barTop, { yPercent: 0, duration: 0.6, ease: 'power2.out' }, 1.5).to(
        barBot,
        { yPercent: 0, duration: 0.6, ease: 'power2.out' },
        1.5
      );

      t.to(kEyebrow, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' }, 1.54)
        .to(line1Chars, { yPercent: 0, rotationX: 0, duration: 0.55, ease: 'power3.out', stagger: 0.033 }, 1.68)
        .to(line2Chars, { yPercent: 0, rotationX: 0, duration: 0.55, ease: 'power3.out', stagger: 0.033 }, 2.06)
        .to(uline, { drawn: 1, duration: 0.45, ease: 'power2.inOut' }, 2.54)
        .to(kSub, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' }, 2.74);

      t.to(barTop, { yPercent: -100, duration: 0.5, ease: 'power2.in' }, 3.32)
        .to(barBot, { yPercent: 100, duration: 0.5, ease: 'power2.in' }, 3.32)
        .set(bloom, { autoAlpha: 1 }, 3.42)
        .fromTo(bloom, { scale: 0.02 }, { scale: m.bloomScale, duration: 0.58, ease: 'power2.in' }, 3.42);

      return t;
    }

    let played = false;
    let drawing = false;
    let startPX = 0;
    let startPY = 0;
    let startDraw = 0;

    function fire() {
      if (played || disposed) return;
      played = true;
      setFilmFired(true);
      drawing = false;
      stopBeat();
      cue('release');
      cue('whoosh');
      startMusicOnInteraction();
      filmTL?.kill();
      filmTL = buildFilm(shotGeom());
      filmTL.play(0);
    }

    function springBack() {
      const from = curDraw;
      springTween?.kill();
      const proxy = { d: from };
      springTween = gsap.to(proxy, {
        d: 0,
        duration: 0.55,
        ease: 'elastic.out(1,0.4)',
        onUpdate: () => setDraw(proxy.d),
      });
    }

    function autoFire() {
      if (played || disposed) return;
      recT0 = performance.now();
      cue('draw');
      autoFireTween?.kill();
      autoFireDelay?.kill();
      const proxy = { d: curDraw };
      autoFireTween = gsap.to(proxy, {
        d: maxDraw * 0.94,
        duration: 0.62,
        ease: 'power2.inOut',
        onUpdate: () => setDraw(proxy.d),
        onComplete: () => {
          autoFireDelay = gsap.delayedCall(0.16, fire);
        },
      });
    }

    const onPointerDown = (e: PointerEvent) => {
      if (played || disposed) return;
      springTween?.kill();
      drawing = true;
      try {
        archery.setPointerCapture(e.pointerId);
      } catch {
        // ignore pointer capture issues
      }
      startPX = e.clientX;
      startPY = e.clientY;
      startDraw = curDraw;
      e.preventDefault();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!drawing || disposed) return;
      const proj = (e.clientX - startPX) * pullUX + (e.clientY - startPY) * pullUY;
      setDraw(startDraw + proj);
    };

    const endDraw = () => {
      if (!drawing || disposed) return;
      drawing = false;
      if (curDraw > maxDraw * 0.26) fire();
      else springBack();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (played || disposed) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        autoFire();
      }
    };

    archery.addEventListener('pointerdown', onPointerDown);
    archery.addEventListener('pointermove', onPointerMove);
    archery.addEventListener('pointerup', endDraw);
    archery.addEventListener('pointercancel', endDraw);
    archery.addEventListener('keydown', onKeyDown);

    function enter() {
      if (disposed) return;
      enterTL?.kill();
      gsap.set(hero, { autoAlpha: 1 });
      refreshRig();
      setDraw(0);
      gsap.set([eyebrow, hint], { opacity: 0, y: 14 });
      gsap.set(target, { opacity: 0, y: 10, scaleX: 0.9, scaleY: 0.9, x: 0 });
      gsap.set(archery, { opacity: 0, scale: 0.85 });
      gsap.set(heartGlow, { opacity: 0, scale: 1 });
      gsap.set(arrow, { opacity: 1 });

      enterTL = gsap.timeline({ onComplete: startBeat });
      enterTL
        .to(target, { opacity: 1, y: 0, scaleX: 1, scaleY: 1, duration: 0.8, ease: 'power3.out' }, 0.1)
        .to(heartGlow, { opacity: 0.7, duration: 0.8, ease: 'power2.out' }, 0.2)
        .to(archery, { opacity: 1, scale: 1, duration: 0.8, ease: 'power3.out' }, 0.28)
        .to(eyebrow, { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out' }, 0.4)
        .to(hint, { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out' }, 0.7);
    }

    function resetAll() {
      if (disposed) return;
      treeStop();
      showWish(false);
      window.bdayDone = false;
      replayArmed = false;
      setFilmFired(false);
      replay!.classList.remove('is-shown');
      replay!.hidden = true;
      exploreBtn!.classList.remove('is-shown');
      exploreBtn!.hidden = true;
      if (filmTL) {
        filmTL.pause(0);
        filmTL.kill();
        filmTL = null;
      }
      gsap.set([flood, bloom], { autoAlpha: 0 });
      gsap.set(field, { autoAlpha: 0 });
      gsap.set(arrow, { opacity: 1, scaleY: 1 });
      played = false;
      enter();
    }

    function skipToTreeAndParty() {
      if (disposed) return;
      startMusicOnInteraction();
      played = true;
      setFilmFired(true);
      stopBeat();
      enterTL?.kill();
      filmTL?.kill();
      gsap.set(hero, { autoAlpha: 0 });
      gsap.set([flood, bloom, field], { autoAlpha: 0 });
      drawFinal();
      armReplay();
      setPartyUnlocked(true);
      setShowPartyStage(true);
    }

    resetFilmRef.current = resetAll;
    skipFilmRef.current = skipToTreeAndParty;

    function resize() {
      if (disposed || !canvas || !ctx) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      if (!W || !H) return;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildSprites();
      buildScene();
      if (reduceMotion) {
        drawFinal();
        armReplay();
        return;
      }
      if (played && filmTL) {
        const at = filmTL.time();
        const active = filmTL.isActive();
        filmTL.kill();
        filmTL = buildFilm(shotGeom());
        filmTL.pause(at);
        if (active) filmTL.play(at);
      } else if (played && !filmTL) {
        drawFinal();
      } else {
        refreshRig();
        setDraw(0);
      }
    }

    let resizeRAF = 0;
    const onResize = () => {
      if (resizeRAF || disposed) return;
      resizeRAF = requestAnimationFrame(() => {
        resizeRAF = 0;
        resize();
      });
    };

    window.addEventListener('resize', onResize);
    resize();

    const onReplayClick = () => resetAll();

    if (reduceMotion) {
      drawFinal();
      armReplay();
    } else {
      buildMotes();
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => {
          if (disposed || played) return;
          refreshRig();
          setDraw(0);
        });
      }
      enter();
      replay.addEventListener('click', onReplayClick);
    }

    if (isRecord) {
      window.bdayAPI = {
        start: () => autoFire(),
        replay: () => resetAll(),
      };
    }

    return () => {
      disposed = true;
      resetFilmRef.current = null;
      skipFilmRef.current = null;
      window.removeEventListener('resize', onResize);
      archery.removeEventListener('pointerdown', onPointerDown);
      archery.removeEventListener('pointermove', onPointerMove);
      archery.removeEventListener('pointerup', endDraw);
      archery.removeEventListener('pointercancel', endDraw);
      archery.removeEventListener('keydown', onKeyDown);
      replay.removeEventListener('click', onReplayClick);

      if (resizeRAF) cancelAnimationFrame(resizeRAF);
      treeStop();
      stopBeat();
      enterTL?.kill();
      filmTL?.kill();
      springTween?.kill();
      autoFireTween?.kill();
      autoFireDelay?.kill();

      root.querySelectorAll('.burst').forEach((n) => n.remove());
      motes.innerHTML = '';
      wLine1El.textContent = 'Happy';
      wLine2El.textContent = 'Birthday';
      if (isRecord) {
        delete window.bdayAPI;
      }
    };
  }, [envelopeOpened, showPartyStage]);

  const toggleCandle = (idx: number) => {
    startMusicOnInteraction();
    setLitCandles((prev) => {
      const next = [...prev];
      if (next[idx]) sound.playBlowCandle();
      else sound.playSparkleChime();
      next[idx] = !next[idx];
      return next;
    });
  };

  const blowAllCandles = () => {
    startMusicOnInteraction();
    sound.playBlowCandle();
    setLitCandles(Array(candleTotal).fill(false));
  };

  const relightCandles = () => {
    sound.playSparkleChime();
    setLitCandles(Array(candleTotal).fill(true));
    setAllCandlesBlown(false);
  };

  const toggleMicBlow = async () => {
    sound.primeAudio();
    setMicError('');
    if (micListening) {
      stopMic();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError('Microphone detection is not supported in this browser. Tap candles or Blow All instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      ctx.createMediaStreamSource(stream).connect(analyser);
      setMicListening(true);
      const buffer = new Uint8Array(analyser.frequencyBinCount);
      const scan = () => {
        analyser.getByteFrequencyData(buffer);
        const avg = buffer.reduce((a, b) => a + b, 0) / buffer.length;
        if (avg > 44) {
          blowAllCandles();
          stopMic();
          return;
        }
        animFrameRef.current = requestAnimationFrame(scan);
      };
      scan();
    } catch {
      setMicListening(false);
      setMicError('Microphone permission denied or unavailable. Tap candles or Blow All instead.');
    }
  };

  const popBalloon = (idx: number) => {
    if (poppedBalloons.includes(idx)) return;
    startMusicOnInteraction();
    sound.playBalloonPop();
    fireHeartConfetti();
    setPoppedBalloons((prev) => [...prev, idx]);
  };

  const handleSaveWishSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = wishInput.trim();
    if (!cleaned) {
      setWishError('Please write your birthday wish before saving.');
      return;
    }
    setWishError('');
    setWishSaved(true);
    sound.playSparkleChime();
    onSaveWish?.(cleaned);
  };

  const handleRedeemCoupon = (id: string) => {
    if (!onUpdateCoupons) return;
    const target = (config.coupons || []).find((c) => c.id === id);
    if (!target || target.redeemed) return;
    sound.playCelebrationPop();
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
      setCopyError('Clipboard copy was blocked. Please copy the link from your browser address bar.');
      return;
    }
    setCopiedShare(true);
    sound.playSparkleChime();
    setTimeout(() => setCopiedShare(false), 2600);
  };

  const handleReplayCupidFilm = () => {
    setShowPartyStage(false);
    setFilmFired(false);
    if (replayTimerRef.current) clearTimeout(replayTimerRef.current);
    replayTimerRef.current = window.setTimeout(() => {
      resetFilmRef.current?.();
    }, 120);
  };

  const celebrationTone: CinematicStoryStageChromeTone = useMemo(
    () => ({
      isDark: false,
      surfaceClass: 'bg-gradient-to-b from-[#FFF6EB] via-[#FFEFE2] to-[#FFE5D6] text-[#3D0A24]',
      borderClass: 'bg-[#FFF8F0]/90 border-[#F97316]/22',
      titleClass: 'text-[#C2410C] font-handwriting',
      mutedClass: 'text-[#9A3412]',
      progressFillClass: 'bg-gradient-to-r from-[#FF2E63] via-[#F97316] to-[#F59E0B]',
      primaryBtnClass: 'bg-gradient-to-r from-[#FF2E63] via-[#F97316] to-[#F59E0B] text-white hover:opacity-95',
      secondaryBtnClass: 'bg-white border border-[#F97316]/28 text-[#7C2D12] hover:bg-[#FFF3EB]',
      dotActiveClass: 'bg-[#E11D48]',
      dotIdleClass: 'bg-[#F97316]/30',
    }),
    []
  );

  const flavorMeta = CAKE_FLAVORS.find((f) => f.id === selectedFlavor) || CAKE_FLAVORS[0];
  const photos = (config.polaroids || []).filter((p) => Boolean(p.url?.trim()));
  const ytGiftUrl =
    config.surpriseBoxMediaType === 'youtube'
      ? extractYouTubeEmbed(config.surpriseBoxYoutubeUrl || config.surpriseBoxMediaUrl)
      : null;
  const driveGiftUrl =
    config.surpriseBoxMediaType === 'drive' || isGoogleDriveUrl(config.surpriseBoxMediaUrl || '')
      ? getGoogleDriveEmbedUrl(config.surpriseBoxMediaUrl || '')
      : null;

  if (!envelopeOpened) {
    return (
      <div className={`${embedded ? 'h-full' : 'min-h-[100vh] supports-[height:100svh]:min-h-[100svh] supports-[height:100dvh]:min-h-[100dvh]'} relative flex flex-col bg-[#FFF2F5]`}>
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
            mood="surprise"
            category="birthday"
            eyebrowText="A Birthday Surprise Sealed Just For You"
            headlineText="Happy Birthday,"
            subtitleText={
              config.occasionSubheadline ||
              'Open this sealed surprise envelope to awaken the roses, candles, and birthday celebration.'
            }
            sealLabel="OPEN"
            ctaLabel="Tap Envelope To Open Surprise"
            cardHeadline={`Happy Birthday, ${config.recipientName}!`}
            cardSubline={config.loveLetterTitle || 'Your personalized blossom tree & birthday celebration awaits.'}
            onEnterExperience={(withMusic) => {
              setEnvelopeOpened(true);
              if (withMusic) {
                if (enterMusicTimerRef.current) clearTimeout(enterMusicTimerRef.current);
                enterMusicTimerRef.current = window.setTimeout(() => startMusicOnInteraction(), 80);
              }
            }}
            onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
            readOnlyRecipient={readOnlyRecipient}
          />
        </div>
      </div>
    );
  }

  // =====================================================================
  // STAGE 1: EXACT 4-ACT CUPID BOW, ROSE FLOOD & BLOSSOM TREE FILM
  // =====================================================================
  if (!showPartyStage) {
    return (
      <div className={`${embedded ? 'h-full' : 'min-h-[100vh] supports-[height:100svh]:min-h-[100svh] supports-[height:100dvh]:min-h-[100dvh]'} relative flex flex-col overflow-hidden bg-gradient-to-b from-[#FFF2F5] via-[#FFF6F8] to-[#FFEAF0] text-[#3A1422]`}>
        {topBanner && (
          <div
            className="absolute inset-x-0 top-0 z-50 pointer-events-none px-2.5 sm:px-4 flex items-center"
            style={{ paddingTop: embedded ? '0.5rem' : 'max(0.5rem, env(safe-area-inset-top, 0px))' }}
          >
            {topBanner}
          </div>
        )}
        <div id="bday-film" ref={rootRef} className="bday-film-root flex-1 min-h-0">
        <main className="scene">
          <canvas
            ref={canvasRef}
            id="tree"
            className="tree"
            aria-label="A blossom tree grows and blooms into a heart made of petals"
            role="img"
          />

          {/* ACT 1 — THE INVITATION */}
          <section className="hero" id="hero" aria-label="Draw the bow to open your card">
            <div className="hero__bg" aria-hidden="true" />
            <div className="hero__motes" id="motes" aria-hidden="true" />

            <p className="hero__eyebrow" id="eyebrow">
              {personalized.act1Eyebrow}
            </p>

            <div className="targetWrap" aria-hidden="true">
              <div className="target" id="target">
                <span className="heart__glow" aria-hidden="true" />
                <span className="target__heart" id="targetHeart">
                  <svg className="heart__svg" viewBox="0 0 100 92" aria-hidden="true">
                    <defs>
                      <radialGradient id="hg" cx="38%" cy="30%" r="80%">
                        <stop offset="0%" stopColor="#ffd9e4" />
                        <stop offset="42%" stopColor="#ff6f97" />
                        <stop offset="82%" stopColor="#d81e57" />
                        <stop offset="100%" stopColor="#9d0f3e" />
                      </radialGradient>
                      <linearGradient id="hsheen" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="rgba(255,255,255,.85)" />
                        <stop offset="34%" stopColor="rgba(255,255,255,0)" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M50 86.5C26 68 10.5 53.6 10.5 34.6 10.5 20.4 21 11 33.2 11c8.6 0 14.2 4.7 16.8 11.4C52.6 15.7 58.2 11 66.8 11 79 11 89.5 20.4 89.5 34.6 89.5 53.6 74 68 50 86.5Z"
                      fill="url(#hg)"
                    />
                    <path
                      d="M50 86.5C26 68 10.5 53.6 10.5 34.6 10.5 20.4 21 11 33.2 11c8.6 0 14.2 4.7 16.8 11.4C52.6 15.7 58.2 11 66.8 11 79 11 89.5 20.4 89.5 34.6 89.5 53.6 74 68 50 86.5Z"
                      fill="url(#hsheen)"
                      opacity=".7"
                    />
                    <ellipse
                      cx="34"
                      cy="30"
                      rx="8.5"
                      ry="5.4"
                      fill="#fff"
                      opacity=".72"
                      style={{ mixBlendMode: 'screen' }}
                    />
                  </svg>
                </span>
              </div>
            </div>

            <div
              className="archery"
              id="archery"
              role="button"
              tabIndex={0}
              aria-label="Draw the bow and release to send the arrow to the heart"
            >
              <div className="aim" id="aim" aria-hidden="true" />

              <svg className="bow" id="bow" viewBox="0 0 460 300" aria-hidden="true">
                <defs>
                  <linearGradient id="limb" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0" stopColor="#4a2a1a" />
                    <stop offset=".18" stopColor="#6b3f24" />
                    <stop offset=".5" stopColor="#8a5127" />
                    <stop offset=".82" stopColor="#6b3f24" />
                    <stop offset="1" stopColor="#4a2a1a" />
                  </linearGradient>
                  <linearGradient id="limbHi" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="rgba(255,214,160,.8)" />
                    <stop offset="1" stopColor="rgba(255,214,160,0)" />
                  </linearGradient>
                  <linearGradient id="grip" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0" stopColor="#2a1a10" />
                    <stop offset=".5" stopColor="#5a3822" />
                    <stop offset="1" stopColor="#2a1a10" />
                  </linearGradient>
                </defs>
                <path
                  className="bow__limb"
                  d="M34 96 C 118 168, 168 240, 230 252 C 292 240, 342 168, 426 96"
                  fill="none"
                  stroke="url(#limb)"
                  strokeWidth="13"
                  strokeLinecap="round"
                />
                <path
                  className="bow__limbHi"
                  d="M34 96 C 118 168, 168 240, 230 252 C 292 240, 342 168, 426 96"
                  fill="none"
                  stroke="url(#limbHi)"
                  strokeWidth="3"
                  strokeLinecap="round"
                  opacity=".7"
                />
                <path
                  d="M34 96 C 22 82, 26 70, 40 66"
                  fill="none"
                  stroke="url(#limb)"
                  strokeWidth="8"
                  strokeLinecap="round"
                />
                <path
                  d="M426 96 C 438 82, 434 70, 420 66"
                  fill="none"
                  stroke="url(#limb)"
                  strokeWidth="8"
                  strokeLinecap="round"
                />
                <rect x="216" y="206" width="28" height="70" rx="9" fill="url(#grip)" />
                <path d="M219 220h22 M219 236h22 M219 252h22" stroke="rgba(0,0,0,.35)" strokeWidth="2" />
                <line
                  className="bow__str"
                  id="strL"
                  x1="40"
                  y1="70"
                  x2="230"
                  y2="96"
                  stroke="#9a8068"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <line
                  className="bow__str"
                  id="strR"
                  x1="420"
                  y1="70"
                  x2="230"
                  y2="96"
                  stroke="#9a8068"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <circle className="bow__serving" id="serving" cx="230" cy="96" r="4.5" fill="#6f5137" />
              </svg>

              <svg className="arrow" id="arrow" viewBox="0 0 64 220" aria-hidden="true">
                <defs>
                  <linearGradient id="shaft" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0" stopColor="#4a2c14" />
                    <stop offset=".5" stopColor="#8a5a2c" />
                    <stop offset="1" stopColor="#3e2410" />
                  </linearGradient>
                  <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#ffe38c" />
                    <stop offset=".45" stopColor="#f4a626" />
                    <stop offset="1" stopColor="#a85f0e" />
                  </linearGradient>
                  <linearGradient id="feath" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#ff7f9c" />
                    <stop offset=".5" stopColor="#e6396a" />
                    <stop offset="1" stopColor="#a8154a" />
                  </linearGradient>
                  <linearGradient id="wing" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#ffffff" />
                    <stop offset="1" stopColor="#ffe0c4" />
                  </linearGradient>
                </defs>
                <rect x="29.4" y="30" width="5.2" height="168" rx="2.6" fill="url(#shaft)" />
                <g className="arrow__wings">
                  <path
                    className="wingL"
                    d="M31 30 C 10 16, 2 20, 4 34 C 12 30, 20 32, 31 40 Z"
                    fill="url(#wing)"
                    stroke="rgba(196,132,58,.72)"
                    strokeWidth="1.2"
                  />
                  <path
                    className="wingR"
                    d="M33 30 C 54 16, 62 20, 60 34 C 52 30, 44 32, 33 40 Z"
                    fill="url(#wing)"
                    stroke="rgba(196,132,58,.72)"
                    strokeWidth="1.2"
                  />
                </g>
                <path
                  className="arrow__head"
                  d="M32 12 C 30 7, 22 6.5, 21.5 13 C 21 18, 27 22, 32 27 C 37 22, 43 18, 42.5 13 C 42 6.5, 34 7, 32 12 Z"
                  fill="url(#gold)"
                  stroke="#a5701a"
                  strokeWidth=".8"
                />
                <ellipse
                  cx="27"
                  cy="13"
                  rx="2.6"
                  ry="1.7"
                  fill="#fff"
                  opacity=".8"
                  style={{ mixBlendMode: 'screen' }}
                />
                <g className="arrow__fletch">
                  <path
                    d="M32 150 C 16 156, 10 178, 15 200 C 24 194, 30 184, 32 176 Z"
                    fill="url(#feath)"
                  />
                  <path
                    d="M32 150 C 48 156, 54 178, 49 200 C 40 194, 34 184, 32 176 Z"
                    fill="url(#feath)"
                    opacity=".92"
                  />
                  <path
                    d="M28 160l4 3 M26 170l6 3 M25 180l7 3"
                    stroke="rgba(130,12,48,.45)"
                    strokeWidth="1"
                  />
                  <path
                    d="M36 160l-4 3 M38 170l-6 3 M39 180l-7 3"
                    stroke="rgba(130,12,48,.45)"
                    strokeWidth="1"
                  />
                </g>
                <path
                  d="M29 200 L32 205 L35 200"
                  fill="none"
                  stroke="#c9a25a"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <circle id="tip" cx="32" cy="9" r="0.6" fill="none" />
              </svg>
            </div>
            <p className="hero__hint" id="hint">
              pull &amp; release
            </p>
          </section>

          {/* Discreet skip button during Act 1 */}
          {!filmFired && (
            <button
              type="button"
              onClick={() => skipFilmRef.current?.()}
              className="film-skip"
            >
              <span>Skip to Party</span>
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
          )}

          {/* ACT 2 — THE FLOOD */}
          <div className="flood" id="flood" aria-hidden="true" />

          {/* ACT 3 — THE WISH */}
          <div className="field" id="field" aria-hidden="true">
            <div className="blob blob--1" />
            <div className="blob blob--2" />
            <div className="blob blob--3" />
            <div className="fgrid" id="fgrid" />
            <div className="fvignette" />
            <div className="camera" id="camera">
              <p className="kEyebrow" id="kEyebrow">
                {personalized.act3Eyebrow}
              </p>
              <h2 className="headline" id="headline">
                <span className="hl__line">
                  <span className="mask">
                    <span className="hl__word" id="wLine1" />
                  </span>
                </span>
                <span className="hl__line">
                  <span className="mask">
                    <span className="hl__word" id="wLine2" />
                  </span>
                </span>
              </h2>
              <svg className="uline" id="uline" viewBox="0 0 300 26" fill="none" aria-hidden="true">
                <path
                  className="uline__path"
                  d="M8 16C56 7 132 4 178 6c30 1 78 5 114 12-40 3-108 4-176 3"
                  stroke="currentColor"
                  strokeWidth="3.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <p className="kSub" id="kSub">
                {personalized.act3Sub}
              </p>
            </div>
            <div className="bar bar--top" id="barTop" />
            <div className="bar bar--bot" id="barBot" />
          </div>

          {/* HANDOFF BLOOM */}
          <div className="bloom" id="bloom" aria-hidden="true" />

          {/* ACT 4 — THE HAND-LETTERED WISH (over the tree) */}
          <div className="wish" id="wish" aria-hidden="true">
            <p className="wish__eyebrow" id="wEyebrow">
              {personalized.act4Eyebrow}
            </p>
            <div className="wish__heroWrap">
              <h1 className="wish__hero" id="wHero">
                Happy Birthday
              </h1>
            </div>
            <span className="wish__rule" id="wRule" />
            <p className="wish__sub" id="wSub">
              {personalized.act4Message}
              {personalized.sender ? <span className="wish__from">— {personalized.sender}</span> : null}
            </p>
          </div>

          {/* EXPLORE PARTY CTA (unlocks right above Again when blossom tree finishes) */}
          <button
            id="exploreCelebration"
            type="button"
            hidden={!partyUnlocked}
            onClick={() => {
              startMusicOnInteraction();
              setShowPartyStage(true);
            }}
            className={`film-explore ${partyUnlocked ? 'is-shown' : ''}`}
          >
            <span>Open Your Celebration</span>
            <ArrowDown className="w-4 h-4" />
          </button>

          {/* REPLAY */}
          <button className="replay" id="replay" type="button" hidden>
            <svg viewBox="0 0 24 24" aria-hidden="true" width="15" height="15">
              <path
                d="M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z"
                fill="currentColor"
              />
            </svg>
            Again
          </button>

          {/* THE LENS */}
          <div className="grade" aria-hidden="true">
            <div className="grade__vignette" />
            <div className="grade__grain" />
          </div>
        </main>
        </div>
      </div>
    );
  }

  // =====================================================================
  // STAGE 2: FULL-SCREEN CINEMATIC CELEBRATION STORY STAGE
  // =====================================================================
  const celebrationBackdrop = (
    <>
      <CinematicVideoBackdrop
        category="birthday"
        customVideoUrl={exp.cinematicVideoUrl}
        enabled={exp.cinematicBackdropEnabled !== false}
        intensity="soft"
      />
      <RomanticTouchOverlayCanvas
        category="birthday"
        enabled={exp.touchTrailsEnabled !== false}
        ambientEnabled={!prefersReducedMotion}
      />
    </>
  );

  const partyScenes: CinematicStoryScene[] = [
    {
      id: 'bday-milestone',
      label: 'Welcome',
      title: 'Celebration Milestone',
      musicAtmosphere: 'lullaby',
      render: () => (
        <SceneTransitionStage mode="zoom-reveal">
          <section className="relative z-10 max-w-4xl mx-auto px-4 py-1 text-center space-y-3 sm:space-y-4">
            {/* Festive SVG Party Bunting Garland */}
            <svg
              aria-hidden="true"
              viewBox="0 0 360 34"
              className="w-full max-w-md mx-auto h-7 sm:h-9 overflow-visible"
            >
              <path d="M0 4 Q180 28 360 4" fill="none" stroke="#BE123C" strokeWidth="1.4" strokeOpacity="0.45" />
              {[
                { x: 24, y: 9, c: '#FF2E63' },
                { x: 64, y: 14, c: '#F59E0B' },
                { x: 108, y: 17, c: '#EC4899' },
                { x: 156, y: 19, c: '#F97316' },
                { x: 204, y: 19, c: '#FB7185' },
                { x: 252, y: 17, c: '#FBBF24' },
                { x: 296, y: 14, c: '#E11D48' },
                { x: 336, y: 9, c: '#F97316' },
              ].map((flag, i) => (
                <polygon
                  key={i}
                  points={`${flag.x - 12},${flag.y - 3} ${flag.x + 12},${flag.y - 3} ${flag.x},${flag.y + 18}`}
                  fill={flag.c}
                  fillOpacity="0.88"
                />
              ))}
            </svg>

            <div className="inline-flex items-center gap-2 -rotate-1 px-3 py-1 rounded-sm bg-[#FCD34D] text-[#3D0A24] text-[10.5px] sm:text-xs font-extrabold uppercase tracking-[0.14em] shadow-sm">
              <span>{exp.birthdayAgeOrMilestone || 'Birthday Bash'}</span>
              <span>·</span>
              <span>{config.birthdayDate}</span>
            </div>

            <h2
              className="text-3xl sm:text-6xl font-black text-[#3D0A24] leading-[1.03] text-balance"
              style={{ fontFamily: '"Fraunces", Georgia, serif' }}
            >
              {(config.occasionHeadlinePrefix || 'Happy Birthday,').replace(/,+$/, '')}{' '}
              <AnimatedRecipientName
                name={personalized.recipient}
                styleMode={exp.cinematicTypographyStyle || 'gradient-sweep'}
                tone="sunset-coral"
              />
            </h2>

            <p className="text-xs sm:text-base text-[#7C2D12] max-w-lg mx-auto leading-snug sm:leading-relaxed">
              {config.occasionSubheadline ||
                'Today the world celebrates the light, warmth, and joy you bring into every room.'}
            </p>

            {/* Festival Ticket Countdown Strip (no generic boxed white card) */}
            <div className="relative max-w-md mx-auto rounded-lg bg-[#3D0A24] text-[#FFF8F0] px-3 sm:px-5 py-3 sm:py-4 border-2 border-dashed border-[#FCD34D]/65 shadow-[0_16px_38px_rgba(61,10,36,0.28)]">
              <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#FCD34D] mb-2">
                {countdown.arrived ? 'Party Time Is Officially Here!' : 'Countdown To Confetti'}
              </div>
              <div className="grid grid-cols-4 divide-x divide-white/15">
                {[
                  { label: 'Days', value: countdown.days },
                  { label: 'Hrs', value: countdown.hours },
                  { label: 'Min', value: countdown.mins },
                  { label: 'Sec', value: countdown.secs },
                ].map((cell) => (
                  <div key={cell.label} className="px-1">
                    <div
                      className="text-xl sm:text-3xl font-black text-[#FFCF6A] tabular-nums leading-none"
                      style={{ fontFamily: '"Fraunces", Georgia, serif' }}
                    >
                      {String(cell.value).padStart(2, '0')}
                    </div>
                    <div className="text-[9.5px] sm:text-[10.5px] text-[#FFE8DF]/80 uppercase tracking-wider mt-1 font-semibold">
                      {cell.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-0.5 flex items-center justify-center">
              <button
                type="button"
                onClick={() => {
                  startMusicOnInteraction();
                  sound.playCelebrationPop();
                  fireFireworks();
                }}
                className="px-6 py-2.5 rounded-full bg-gradient-to-r from-[#FF2E63] via-[#F97316] to-[#F59E0B] hover:brightness-105 text-white text-xs sm:text-sm font-bold shadow-[0_10px_26px_rgba(225,29,72,0.34)] cursor-pointer min-h-[42px] active:scale-95 transition-transform"
              >
                Launch Fireworks
              </button>
            </div>
          </section>
        </SceneTransitionStage>
      ),
    },
  ];

  if (config.showCakeSection !== false) {
    partyScenes.push({
      id: 'bday-cake',
      label: 'Cake',
      title: 'Make A Wish & Cake',
      musicAtmosphere: 'acoustic',
      render: () => (
        <section className="relative z-10 max-w-4xl mx-auto px-4 py-1 text-center space-y-3 sm:space-y-4">
          <div className="space-y-0.5 sm:space-y-1">
            <p className="text-[11px] uppercase tracking-[0.2em] font-bold text-[#C2410C]">
              Make A Birthday Wish
            </p>
            <h3
              className="text-2xl sm:text-4xl font-black text-[#3D0A24]"
              style={{ fontFamily: '"Fraunces", Georgia, serif' }}
            >
              Blow Out Your Cake Candles
            </h3>
            <p className="hidden sm:block text-xs sm:text-sm text-[#7C2D12]">
              Tap individual candles, press Blow All, or use your microphone to extinguish the flames.
            </p>
          </div>
          <div className="space-y-3 sm:space-y-4">

            <div className="flex flex-wrap items-center justify-center gap-2" data-story-no-swipe="true">
              {CAKE_FLAVORS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setSelectedFlavor(f.id);
                    sound.playSparkleChime();
                  }}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap min-h-[40px] ${
                    selectedFlavor === f.id
                      ? 'bg-gradient-to-r from-[#FF2E63] to-[#F97316] text-white shadow-sm'
                      : 'bg-[#FFF3E0] text-[#9A3412] border border-[#F97316]/25 hover:bg-[#FFE6D5]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="pt-2 flex flex-col items-center" data-story-no-swipe="true">
              <div className="flex items-end justify-center gap-3 sm:gap-5 h-22 mb-[-8px] z-10">
                {litCandles.map((isLit, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => toggleCandle(idx)}
                    aria-label={isLit ? `Blow out candle ${idx + 1}` : `Relight candle ${idx + 1}`}
                    className="flex flex-col items-center cursor-pointer group"
                  >
                    <div className="h-8 flex items-center justify-center">
                      {isLit ? (
                        <div className="w-3.5 h-7 rounded-full bg-gradient-to-t from-[#E85D04] via-[#FFCF6A] to-[#FFFBEB] shadow-[0_0_16px_#F59E0B] animate-pulse" />
                      ) : (
                        <span className="text-xs text-[#A9808A]">~</span>
                      )}
                    </div>
                    <div className="w-0.5 h-2 bg-[#3D0A24]" />
                    <div className="w-3.5 h-10 rounded-t-sm bg-gradient-to-b from-[#FF2E63] via-[#F97316] to-[#FCD34D] border border-white/70 shadow-sm" />
                  </button>
                ))}
              </div>

              <div
                className={`w-52 max-w-full sm:w-64 h-16 rounded-t-2xl bg-gradient-to-r ${flavorMeta.frosting} border-t-4 border-white shadow-md relative flex items-center justify-center`}
              >
                <svg
                  className="absolute -top-1 left-0 right-0 w-full h-5"
                  viewBox="0 0 240 20"
                  preserveAspectRatio="none"
                >
                  <path
                    d="M0 0 Q15 16 30 6 Q45 18 60 6 Q75 16 90 6 Q105 18 120 6 Q135 16 150 6 Q165 18 180 6 Q195 16 210 6 Q225 16 240 0 Z"
                    fill={flavorMeta.drip}
                    opacity="0.88"
                  />
                </svg>
                <span className="font-handwriting text-2xl font-bold text-[#3D0A24] bg-white/80 px-3.5 py-0.5 rounded-lg shadow-xs">
                  {personalized.recipient}
                </span>
              </div>

              <div
                className={`w-64 max-w-full sm:w-80 h-20 rounded-t-xl bg-gradient-to-r ${flavorMeta.frosting} border-t-2 border-white shadow-lg flex items-center justify-center`}
              >
                <span
                  className="text-sm font-bold text-[#3D0A24] bg-white/85 px-4 py-1 rounded-xl"
                  style={{ fontFamily: '"Fraunces", Georgia, serif' }}
                >
                  {cakeSliced ? 'Sweet First Slice Served!' : 'Make A Wish & Celebrate'}
                </span>
              </div>

              <div className="w-72 max-w-full sm:w-96 h-4 rounded-full bg-gradient-to-r from-[#E8A23D] via-[#FFECBA] to-[#E8A23D] border border-[#D4912A] shadow-md" />
              <div className="w-24 h-4 bg-gradient-to-b from-[#E8A23D] to-[#C88424] rounded-b-lg border-x border-b border-[#B5741B]" />
            </div>

            {allCandlesBlown && (
              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#FF2E63] via-[#F97316] to-[#F59E0B] text-white font-semibold text-sm shadow-md">
                All {candleTotal} candles blown out! Every birthday wish is sealed!
              </div>
            )}

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-center gap-2 sm:gap-2.5" data-story-no-swipe="true">
              {!allCandlesBlown ? (
                <button
                  type="button"
                  onClick={blowAllCandles}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FF2E63] to-[#F97316] hover:opacity-95 text-white text-xs sm:text-sm font-semibold cursor-pointer min-h-[44px]"
                >
                  <Flame className="w-4 h-4" />
                  <span>Blow All Candles</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={relightCandles}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3D0A24] hover:bg-[#5B1136] text-white text-xs sm:text-sm font-semibold cursor-pointer min-h-[44px]"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Relight Candles</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  startMusicOnInteraction();
                  setCakeSliced(true);
                  sound.playCelebrationPop();
                  fireHeartConfetti();
                }}
                className="px-5 py-2.5 rounded-xl bg-[#FCD34D] hover:bg-[#FBBF24] text-[#3D0A24] text-xs sm:text-sm font-bold cursor-pointer min-h-[44px]"
              >
                Cut Birthday Cake
              </button>

              <button
                type="button"
                onClick={toggleMicBlow}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold cursor-pointer min-h-[44px] ${
                  micListening
                    ? 'bg-[#A80F43] text-white border-[#A80F43]'
                    : 'bg-white text-[#3A1422] border-[#D4235C]/25 hover:bg-[#FFF3EB]'
                }`}
              >
                {micListening ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                <span>{micListening ? 'Listening... Blow!' : 'Mic Blow'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsVideoModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#E8A23D]/40 bg-[#FFF8EA] hover:bg-[#FFF0D1] text-[#6E3F10] text-xs sm:text-sm font-semibold cursor-pointer min-h-[44px]"
              >
                <Film className="w-4 h-4" />
                <span>Birthday Video</span>
              </button>
            </div>
            {micError && (
              <p className="text-xs font-medium text-[#A80F43]">{micError}</p>
            )}
          </div>
        </section>
      ),
    });
  }

  partyScenes.push(
    {
      id: 'bday-balloons',
      label: 'Balloons',
      title: 'Wish Balloons',
      musicAtmosphere: 'lullaby',
      render: () => (
        <section className="relative z-10 max-w-5xl mx-auto px-3 sm:px-4 py-1 text-center space-y-2.5 sm:space-y-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] font-bold text-[#A80F43]">
              Tap To Pop Each Wish
            </p>
            <h3
              className="text-2xl sm:text-4xl font-black text-[#3A1422]"
              style={{ fontFamily: '"Fraunces", Georgia, serif' }}
            >
              Floating Wish Balloons
            </h3>
            <p className="text-[11px] sm:text-xs text-[#7A4A55] tabular-nums font-medium">
              {poppedBalloons.length} of {balloonMessages.length} popped
            </p>
          </div>

          {/* Open-air floating balloon sky (zero boxy white card wrappers) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-2 gap-y-2 sm:gap-4" data-story-no-swipe="true">
            {balloonMessages.map((msg, idx) => {
              const popped = poppedBalloons.includes(idx);
              const grad = BALLOON_PALETTES[idx % BALLOON_PALETTES.length];
              return (
                <div
                  key={idx}
                  className={`flex flex-col items-center justify-center min-h-[112px] sm:min-h-[158px] transition-all ${
                    popped ? 'rounded-2xl bg-[#FFFDF9]/85 backdrop-blur-xs border border-[#F97316]/25 p-2.5 shadow-sm' : 'p-1'
                  }`}
                >
                  {!popped ? (
                    <motion.button
                      type="button"
                      onClick={() => popBalloon(idx)}
                      animate={{ y: [0, -6 - (idx % 3) * 2, 0] }}
                      transition={{
                        duration: 3 + (idx % 3) * 0.55,
                        repeat: Infinity,
                        ease: 'easeInOut',
                        delay: idx * 0.25,
                      }}
                      whileTap={{ scale: 0.9 }}
                      className="flex flex-col items-center cursor-pointer group focus-visible:outline-none"
                    >
                      <div
                        className={`relative w-[60px] h-[72px] sm:w-[78px] sm:h-[94px] rounded-[50%_50%_46%_46%] bg-gradient-to-br ${grad} border border-white/40 shadow-[inset_-8px_-10px_18px_rgba(0,0,0,0.18),0_14px_26px_rgba(168,15,67,0.24)] flex items-center justify-center text-white font-black text-base sm:text-lg group-hover:scale-105 transition-transform`}
                        style={{ fontFamily: '"Fraunces", Georgia, serif' }}
                      >
                        <span
                          aria-hidden="true"
                          className="absolute top-2 left-2.5 w-3 h-5 rounded-full bg-white/45 blur-[1px] -rotate-24"
                        />
                        <span className="relative z-10">#{idx + 1}</span>
                      </div>
                      <span className="w-2.5 h-1.5 rounded-b-sm bg-[#BE123C]/80 -mt-0.5" />
                      <svg width="16" height="18" viewBox="0 0 16 18" fill="none" aria-hidden="true" className="opacity-55">
                        <path d="M8 0 Q12 5 8 10 T8 18" stroke="#9F1239" strokeWidth="1.2" strokeLinecap="round" />
                      </svg>
                    </motion.button>
                  ) : (
                    <motion.div
                      initial={{ scale: 0.8, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 320, damping: 20 }}
                      className="space-y-1 text-center px-1"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#E8A23D] mx-auto" />
                      <p className="font-handwriting text-base sm:text-xl text-[#3A1422] font-bold leading-snug">
                        “{msg}”
                      </p>
                    </motion.div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ),
    },
    {
      id: 'bday-gift',
      label: 'Gift Box',
      title: 'Birthday Gift Reveal',
      sfx: 'gift',
      render: () => (
        <section className="relative z-10 max-w-4xl mx-auto px-4 py-1 text-center space-y-4">
          <div>
            <p className="font-serif-romantic italic text-sm sm:text-base text-[#A80F43]">
              Unwrap Your Birthday Present
            </p>
            <h3
              className="text-2xl sm:text-4xl font-bold text-[#3A1422]"
              style={{ fontFamily: '"Fraunces", Georgia, serif' }}
            >
              Interactive Gift Box Reveal
            </h3>
          </div>

          <CelebrationGiftBox3D
            isOpen={giftOpened}
            recipientName={personalized.recipient}
            onOpen={() => {
              startMusicOnInteraction();
              setGiftOpened(true);
              sound.playGiftUnwrap();
              fireHeartConfetti();
              setTimeout(() => fireFireworks(), 300);
            }}
            onClose={() => setGiftOpened(false)}
          >
            {config.surpriseBoxMediaType === 'image' && config.surpriseBoxMediaUrl && (
              <div className="rounded-2xl overflow-hidden bg-[#FFF3EB]">
                <img
                  loading="lazy"
                  decoding="async"
                  src={resolveAssetUrl(
                    config.surpriseBoxMediaUrl,
                    DEFAULT_MEDIA_ASSETS.surpriseRosesImg
                  )}
                  alt="Birthday gift surprise"
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[260px] sm:max-h-[320px] object-cover"
                />
              </div>
            )}

            {config.surpriseBoxMediaType === 'video' &&
              config.surpriseBoxMediaUrl &&
              !driveGiftUrl && (
                <video
                  src={dataUrlToBlobUrl(config.surpriseBoxMediaUrl)}
                  controls
                  playsInline
                  className="w-full max-h-[260px] sm:max-h-[320px] rounded-2xl bg-black"
                />
              )}

            {ytGiftUrl && (
              <div className="aspect-video rounded-2xl overflow-hidden bg-black">
                <iframe
                  src={ytGiftUrl}
                  title="Birthday Gift Video"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              </div>
            )}

            {driveGiftUrl && (
              <div className="aspect-video rounded-2xl overflow-hidden bg-black">
                <iframe
                  src={driveGiftUrl}
                  title="Birthday Gift Drive Video"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              </div>
            )}

            <p className="font-serif-romantic text-base sm:text-lg text-[#3A1422] leading-relaxed">
              {exp.giftBoxSurpriseNote || config.surpriseBoxMediaCaption}
            </p>
          </CelebrationGiftBox3D>
        </section>
      ),
    },
    {
      id: 'bday-letter',
      label: 'Letter',
      title: 'Personalised Birthday Letter',
      render: () => (
        <section className="relative z-10 max-w-3xl mx-auto px-3 sm:px-4 py-1">
          <div className="rounded-2xl bg-[#FFFCF9] border border-[#D4235C]/20 shadow-lg p-4 sm:p-8 space-y-3 sm:space-y-4">
            <div className="space-y-1">
              <p className="font-serif-romantic italic text-base text-[#A80F43]">
                Personalised Birthday Letter
              </p>
              <h3
                className="text-2xl sm:text-3xl font-bold text-[#3A1422]"
                style={{ fontFamily: '"Fraunces", Georgia, serif' }}
              >
                {config.loveLetterTitle}
              </h3>
            </div>

            <div className="h-0.5 w-20 bg-gradient-to-r from-[#E8A23D] to-transparent" />

            <PaginatedMessageView
              text={config.loveLetterBody}
              isDarkSurface={false}
              bodyClassName="text-base sm:text-lg leading-[1.82] text-[#4A202D]"
              accentDotClassName="bg-[#D4235C]"
              controlClassName="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-[#D4235C]/25 bg-[#FFF3EB] hover:bg-[#FFE6D5] text-xs font-semibold text-[#A80F43] min-h-[44px] cursor-pointer disabled:opacity-35 disabled:cursor-default transition-colors"
            />

            <div className="pt-3 border-t border-[#D4235C]/15 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="text-[#7A4A55]">With birthday warmth,</span>
              <span className="font-handwriting text-3xl text-[#A80F43]">
                {personalized.sender || 'With Love'}
              </span>
            </div>

            <div className="pt-3 border-t border-[#D4235C]/15 space-y-2" data-story-no-swipe="true">
              <div className="text-xs font-semibold text-[#A80F43]">
                Seal Your Birthday Wish
              </div>
              {!wishSaved ? (
                <div className="space-y-2">
                  <form onSubmit={handleSaveWishSubmit} className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={wishInput}
                      onChange={(e) => {
                        setWishInput(e.target.value);
                        if (wishError) setWishError('');
                      }}
                      placeholder={config.secretWishPrompt || 'Write your birthday wish here...'}
                      className="flex-1 px-4 py-2.5 rounded-xl border border-[#D4235C]/25 bg-[#FFF6EE]/60 text-sm text-[#3A1422] focus:outline-none focus:ring-2 focus:ring-[#D4235C]"
                    />
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-xl bg-[#D4235C] hover:bg-[#A80F43] text-white text-xs font-semibold cursor-pointer min-h-[44px]"
                    >
                      Save Wish
                    </button>
                  </form>
                  {wishError && <p className="text-xs font-medium text-[#A80F43]">{wishError}</p>}
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-[#FFF3EB] border border-[#D4235C]/20 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 text-sm text-[#3A1422]">
                  <span className="break-words min-w-0">
                    Wish sealed: <strong className="italic">“{wishInput}”</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setWishSaved(false)}
                    className="text-xs font-semibold underline text-[#A80F43] cursor-pointer shrink-0 min-h-[36px]"
                  >
                    Edit
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>
      ),
    }
  );

  if (exp.loveBookEnabled !== false) {
    partyScenes.push({
      id: 'bday-lovebook',
      label: 'Love Book',
      title: 'Living Love Book',
      transitionStyle: 'page-turn',
      render: () => <LivingLoveBook3D config={config} sectionId="bday-lovebook" />,
    });
  }

  if (photos.length > 0) {
    partyScenes.push({
      id: 'bday-memories',
      label: 'Memories',
      title: 'Birthday Photo Memories',
      render: () => (
        <section className="relative z-10 max-w-5xl mx-auto px-4 py-2 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="font-serif-romantic italic text-base text-[#A80F43]">
                Captured Snapshots
              </p>
              <h3
                className="text-2xl sm:text-4xl font-bold text-[#3A1422]"
                style={{ fontFamily: '"Fraunces", Georgia, serif' }}
              >
                Birthday Photo Memories
              </h3>
            </div>

            <button
              type="button"
              onClick={() => setShowPhotoBooth((p) => !p)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#D4235C]/25 bg-[#FFFCF9] hover:bg-[#FFF3EB] text-xs font-semibold text-[#A80F43] cursor-pointer min-h-[44px]"
            >
              <Camera className="w-4 h-4" />
              <span>{showPhotoBooth ? 'View Memory Grid' : 'Open Birthday Photo Booth'}</span>
            </button>
          </div>

          {showPhotoBooth ? (
            <PhotoBoothMode
              config={config}
              onSavePhotoBoothStrip={onSavePhotoBoothStrip}
              readOnlyRecipient={readOnlyRecipient}
            />
          ) : (
            <MobileSlideDeck
              items={photos}
              itemLabel="Memory"
              tone="light"
              desktopClassName="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
              desktopMinWidthPx={640}
              getKey={(photo, idx) => photo.id || idx}
              renderItem={(photo, idx) => (
                <div
                  key={photo.id || idx}
                  className="rounded-2xl bg-[#FFFCF9] border border-[#D4235C]/20 shadow-xs p-3 space-y-2.5 group"
                >
                  <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-[#FFF3EB]">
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
                      aria-label="Zoom memory"
                      className="absolute top-2.5 right-2.5 p-2 rounded-full bg-black/60 text-white cursor-pointer"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="px-1 space-y-0.5">
                    {photo.caption && (
                      <p className="font-handwriting text-xl sm:text-2xl font-bold text-[#3A1422]">
                        {photo.caption}
                      </p>
                    )}
                    <p className="text-xs text-[#7A4A55]">
                      {[photo.date, photo.location].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                </div>
              )}
            />
          )}
        </section>
      ),
    });
  }

  partyScenes.push(
    {
      id: 'bday-wishes',
      label: 'Wishes',
      title: 'Voice Note & Birthday Wishes',
      render: () => (
        <section className="relative z-10 max-w-5xl mx-auto px-4 py-2 space-y-4">
          <VinylVoiceNotePlayer
            config={config}
            onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
            readOnlyRecipient={readOnlyRecipient}
          />

          {config.reasons && config.reasons.length > 0 && (
            <div className="space-y-3">
              <h3
                className="text-xl sm:text-3xl font-bold text-[#3A1422] text-center"
                style={{ fontFamily: '"Fraunces", Georgia, serif' }}
              >
                Birthday Wishes &amp; Reasons To Celebrate You
              </h3>
              <MobileSlideDeck
                items={config.reasons}
                itemLabel="Wish"
                tone="light"
                desktopClassName="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
                desktopMinWidthPx={640}
                getKey={(r) => r.id}
                renderItem={(r) => (
                  <div
                    key={r.id}
                    className="rounded-2xl bg-[#FFFCF9] border border-[#D4235C]/20 p-4 sm:p-5 space-y-1.5 shadow-xs"
                  >
                    <div
                      className="flex items-center gap-2 text-[#A80F43] font-bold text-base"
                      style={{ fontFamily: '"Fraunces", Georgia, serif' }}
                    >
                      <Heart className="w-4 h-4 fill-[#D4235C] shrink-0" />
                      <span>{r.title}</span>
                    </div>
                    <p className="text-sm text-[#6E3F4A] leading-relaxed">{r.message}</p>
                  </div>
                )}
              />
            </div>
          )}
        </section>
      ),
    },
    ...(config.coupons && config.coupons.length > 0
      ? [
          {
            id: 'bday-vouchers',
            label: 'Treats',
            title: config.occasionVoucherLabel || 'Birthday Treat Vouchers',
            render: () => (
              <section className="relative z-10 max-w-5xl mx-auto px-4 py-2 space-y-4">
                <h3
                  className="text-2xl sm:text-3xl font-bold text-[#3A1422] text-center"
                  style={{ fontFamily: '"Fraunces", Georgia, serif' }}
                >
                  {config.occasionVoucherLabel || 'Birthday Treat Vouchers'}
                </h3>
                <div data-story-no-swipe="true">
                  <MobileSlideDeck
                    items={config.coupons}
                    itemLabel="Voucher"
                    tone="light"
                    desktopClassName="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
                    desktopMinWidthPx={640}
                    getKey={(c) => c.id}
                    renderItem={(c) => (
                      <div
                        key={c.id}
                        className="rounded-2xl bg-[#FFFCF9] border-2 border-dashed border-[#E8A23D]/60 p-4 sm:p-5 flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs font-semibold text-[#9C5C14]">
                            <span className="inline-flex items-center gap-1">
                              <Ticket className="w-3.5 h-3.5" />
                              {c.code}
                            </span>
                            {c.redeemed && <span className="text-emerald-700">Claimed</span>}
                          </div>
                          <h4
                            className="text-lg font-bold text-[#3A1422]"
                            style={{ fontFamily: '"Fraunces", Georgia, serif' }}
                          >
                            {c.title}
                          </h4>
                          <p className="text-xs sm:text-sm text-[#6E3F4A] leading-relaxed">{c.description}</p>
                        </div>
                        <button
                          type="button"
                          disabled={c.redeemed}
                          onClick={() => handleRedeemCoupon(c.id)}
                          className={`w-full py-2.5 rounded-xl text-xs font-bold cursor-pointer min-h-[44px] ${
                            c.redeemed
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                              : 'bg-gradient-to-r from-[#D4235C] to-[#A80F43] text-white hover:opacity-95'
                          }`}
                        >
                          {c.redeemed ? 'Voucher Claimed' : 'Claim Birthday Treat'}
                        </button>
                      </div>
                    )}
                  />
                </div>
              </section>
            ),
          },
        ]
      : []),
    {
      id: 'bday-finale',
      label: 'Finale',
      title: 'Grand Finale Celebration',
      render: () => (
        <section className="relative z-10 max-w-3xl mx-auto px-3 sm:px-4 py-1 text-center">
          <div className="relative rounded-2xl bg-gradient-to-br from-[#9D174D] via-[#E11D48] to-[#F97316] text-[#FFF8F0] p-5 sm:p-10 shadow-2xl space-y-3.5 sm:space-y-5 border-2 border-dashed border-[#FCD34D]/70 overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-[380px] h-[380px] rounded-full opacity-25"
              style={{
                background: 'repeating-conic-gradient(from 0deg, #FCD34D 0deg 10deg, transparent 10deg 26deg)',
              }}
            />
            <p className="relative z-10 text-[11px] uppercase tracking-[0.26em] font-extrabold text-[#FDE68A]">
              Grand Finale Celebration
            </p>
            <h3
              className="relative z-10 text-2xl sm:text-5xl font-black text-balance"
              style={{ fontFamily: '"Fraunces", Georgia, serif' }}
            >
              {config.finaleMessageTitle}
            </h3>
            <p className="text-sm sm:text-base text-[#FFE8DF] max-w-xl mx-auto leading-relaxed">
              {config.finaleMessageBody}
            </p>
            <div className="p-4 rounded-2xl bg-white/10 border border-[#FFCF6A]/30 font-serif-romantic italic text-lg">
              “{config.finalePromise}”
            </div>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  startMusicOnInteraction();
                  sound.playCelebrationPop();
                  fireFireworks();
                }}
                className="px-5 py-2.5 rounded-xl bg-[#FFCF6A] hover:bg-[#F7BE49] text-[#3A1422] text-xs sm:text-sm font-bold cursor-pointer min-h-[44px]"
              >
                Celebrate Again
              </button>
              {shareId && (
                <button
                  type="button"
                  onClick={handleCopyShare}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-semibold cursor-pointer min-h-[44px]"
                >
                  {copiedShare ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
                  <span>{copiedShare ? 'Link Copied' : 'Share Birthday Link'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleReplayCupidFilm}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer min-h-[44px]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Replay Cupid Film</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPartyStage(false);
                  setEnvelopeOpened(false);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer min-h-[44px]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Seal &amp; Replay Envelope</span>
              </button>
            </div>
            {copyError && <p className="text-xs text-[#FDE68A] font-medium">{copyError}</p>}
          </div>
        </section>
      ),
    }
  );

  return (
    <div className="text-[#3D0A24]">
      <CinematicStoryStage
        theme="celebration-experience"
        scenes={partyScenes}
        storyTitle={`Happy Birthday, ${personalized.recipient}`}
        chromeTone={celebrationTone}
        transitionStyle="zoom-reveal"
        onReplay={handleReplayCupidFilm}
        replayLabel="Cupid Film"
        onShare={shareId ? handleCopyShare : undefined}
        shareCopied={copiedShare}
        onOpenCustomizer={!readOnlyRecipient ? onOpenCustomizer : undefined}
        topBanner={topBanner}
        embedded={embedded}
        disableHistorySync={disableHistorySync}
        historyParam="scene"
        reserveAudioCorner={false}
        backdrop={celebrationBackdrop}
        headerActions={
          <>
            <button
              type="button"
              onClick={() => {
                startMusicOnInteraction();
                sound.playCelebrationPop();
                fireFireworks();
              }}
              className="hidden sm:inline-flex items-center px-3 h-9 rounded-full bg-gradient-to-r from-[#FF2E63] via-[#F97316] to-[#F59E0B] hover:opacity-95 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 shadow-[0_4px_14px_rgba(249,115,22,0.3)]"
            >
              Fireworks
            </button>
            <AudioController config={config} compact={true} />
          </>
        }
        ariaLabel={`Birthday Celebration for ${personalized.recipient}`}
      />

      {/* Lightbox */}
      <AnimatePresence>
        {lightboxIdx !== null && photos[lightboxIdx] && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxIdx(null)}
            className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-w-3xl w-full bg-[#FFFCF9] rounded-2xl p-4 space-y-3 relative"
            >
              <button
                type="button"
                onClick={() => setLightboxIdx(null)}
                aria-label="Close photo"
                className="absolute top-3 right-3 p-2 rounded-full bg-[#3A1422] text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <img
                loading="lazy"
                decoding="async"
                src={photos[lightboxIdx].url}
                alt={photos[lightboxIdx].caption || 'Birthday Memory'}
                referrerPolicy="no-referrer"
                className="w-full max-h-[70vh] object-contain rounded-xl bg-[#FFF3EB]"
              />
              {photos[lightboxIdx].caption && (
                <p className="font-handwriting text-3xl text-center text-[#3A1422]">
                  {photos[lightboxIdx].caption}
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <CelebrationVideoModal
        isOpen={isVideoModalOpen}
        onClose={() => setIsVideoModalOpen(false)}
        config={config}
        onRelightCandles={relightCandles}
      />
    </div>
  );
}


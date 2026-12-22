import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Crown, FastForward, Gift, Heart, Sparkles } from 'lucide-react';
import { SurpriseConfig } from '../types';
import { sound } from '../utils/audio';
import { fireHeartConfetti, fireMultiColorConfetti } from '../utils/confetti';
import { CinematicVideoBackdrop } from './cinematic/CinematicVideoBackdrop';
import { RomanticTouchOverlayCanvas } from './cinematic/RomanticTouchOverlayCanvas';
import { AnimatedRecipientName } from './cinematic/LiveAnimatedTypography';

export type EnvelopeMood = 'surprise' | 'sensual' | 'love' | 'romantic';

interface RomanticEnvelopeOpeningProps {
  config: SurpriseConfig;
  mood: EnvelopeMood;
  category: 'birthday' | 'valentine' | 'marriage-anniversary' | 'proposal';
  eyebrowText: string;
  headlineText: string;
  subtitleText: string;
  sealLabel?: string;
  ctaLabel?: string;
  cardHeadline?: string;
  cardSubline?: string;
  onEnterExperience: (withMusic: boolean) => void;
  onOpenCustomizer?: () => void;
  readOnlyRecipient?: boolean;
}

const MOOD_PALETTES: Record<
  EnvelopeMood,
  {
    bg: string;
    aura: string;
    envOuter: string;
    envBorder: string;
    envInnerGlow: string;
    envFlap: string;
    pocketFill: string;
    pocketStroke: string;
    sealOuter: string;
    sealInner: string;
    sealText: string;
    cardBg: string;
    cardBorder: string;
    cardText: string;
    cardSubText: string;
    headingColor: string;
    subtitleColor: string;
    nameTone: 'sunset-coral' | 'rose-gold' | 'emerald-gold' | 'starlight-gold';
    ctaClass: string;
    confetti: string[];
    isDarkEnvelope: boolean;
    eyebrowColor: string;
    stampClass: string;
    addressColor: string;
    subInkColor: string;
  }
> = {
  surprise: {
    bg: 'bg-gradient-to-b from-[#330824] via-[#591134] to-[#1C0412] text-[#FFF7F2]',
    aura:
      'radial-gradient(circle at 20% 18%, rgba(255,46,99,0.34), transparent 46%), radial-gradient(circle at 82% 76%, rgba(249,115,22,0.28), transparent 50%)',
    envOuter: 'bg-gradient-to-br from-[#FFF9F2] via-[#FFE5D9] to-[#FFD2E0]',
    envBorder: 'border-[#FB7185]/70 shadow-[0_28px_70px_rgba(255,46,99,0.45)]',
    envInnerGlow: 'from-[#FED7AA]/55 via-[#FFF8F4] to-[#FBCFE8]/55',
    envFlap: 'from-[#FFF4EB] via-[#FFDAD1] to-[#FBB6CE] border-[#FB7185]/55',
    pocketFill: 'rgba(251, 182, 206, 0.42)',
    pocketStroke: 'rgba(225, 29, 72, 0.30)',
    sealOuter: 'from-[#F97316] via-[#E11D48] to-[#BE185D] border-[#FEF08A]/90',
    sealInner: 'from-[#FB7185] to-[#BE123C]',
    sealText: 'text-[#FEF08A]',
    cardBg: 'bg-gradient-to-b from-[#FFFDF9] to-[#FFF0EC]',
    cardBorder: 'border-[#FDBA74]',
    cardText: 'text-[#B91C1C]',
    cardSubText: 'text-[#C2410C]',
    headingColor: 'text-[#FFF7F2]',
    subtitleColor: 'text-[#FFD6C2]',
    nameTone: 'sunset-coral',
    ctaClass:
      'bg-gradient-to-r from-[#FF2E63] via-[#F97316] to-[#F59E0B] text-white shadow-[0_14px_34px_rgba(249,115,22,0.5)]',
    confetti: ['#ff2e63', '#f97316', '#fbbf24', '#ec4899', '#fff1f2'],
    isDarkEnvelope: false,
    eyebrowColor: 'text-[#FDBA74]',
    stampClass: 'border-[#F97316]/60 bg-white/85 text-[#E11D48]',
    addressColor: 'text-[#BE185D]',
    subInkColor: 'text-[#9A3412]',
  },
  sensual: {
    bg: 'bg-gradient-to-b from-[#1A020A] via-[#340516] to-[#0D0004] text-[#FFF4F6]',
    aura:
      'radial-gradient(circle at 25% 20%, rgba(225,29,72,0.32), transparent 48%), radial-gradient(circle at 75% 80%, rgba(212,175,55,0.18), transparent 50%)',
    envOuter: 'bg-gradient-to-br from-[#FFF9F6] via-[#F7E6DF] to-[#EAC9BE]',
    envBorder: 'border-[#D4AF37]/65 shadow-[0_28px_70px_rgba(136,19,55,0.55)]',
    envInnerGlow: 'from-[#9F1239]/25 via-[#FFF8F6] to-[#FDE68A]/35',
    envFlap: 'from-[#FAF0EA] via-[#F1DCD3] to-[#E2BFB2] border-[#C9A66B]/60',
    pocketFill: 'rgba(234, 201, 190, 0.42)',
    pocketStroke: 'rgba(136, 19, 55, 0.3)',
    sealOuter: 'from-[#9F1239] via-[#7F1D3A] to-[#4A0E22] border-[#D4AF37]/85',
    sealInner: 'from-[#BE123C] to-[#4A0E22]',
    sealText: 'text-[#FDE68A]',
    cardBg: 'bg-gradient-to-b from-[#FFFDFB] to-[#FDF2EE]',
    cardBorder: 'border-[#DFC9A6]',
    cardText: 'text-[#5B0E24]',
    cardSubText: 'text-[#7F1D3A]/85',
    headingColor: 'text-[#FFF4F6]',
    subtitleColor: 'text-[#F5CBD6]',
    nameTone: 'rose-gold',
    ctaClass:
      'bg-gradient-to-r from-[#9F1239] via-[#881337] to-[#B45309] text-white shadow-[0_14px_34px_rgba(159,18,57,0.55)]',
    confetti: ['#881337', '#e11d48', '#d4af37', '#fda4af'],
    isDarkEnvelope: false,
    eyebrowColor: 'text-[#FDE68A]',
    stampClass: 'border-[#B45309]/50 bg-white/80 text-[#9F1239]',
    addressColor: 'text-[#881337]',
    subInkColor: 'text-[#7C5248]',
  },
  love: {
    bg: 'bg-gradient-to-b from-[#04231B] via-[#093A2E] to-[#02120E] text-[#F4FBF8]',
    aura:
      'radial-gradient(circle at 20% 18%, rgba(16,185,129,0.28), transparent 46%), radial-gradient(circle at 80% 78%, rgba(212,175,55,0.24), transparent 50%)',
    envOuter: 'bg-gradient-to-br from-[#FFFDF7] via-[#EEF7F2] to-[#D4E9DC]',
    envBorder: 'border-[#D4AF37]/75 shadow-[0_28px_70px_rgba(4,120,87,0.48)]',
    envInnerGlow: 'from-[#FDE68A]/35 via-[#FFFDF7] to-[#6EE7B7]/30',
    envFlap: 'from-[#FBFDFB] via-[#E5F2EA] to-[#CBE3D4] border-[#C9A66B]/65',
    pocketFill: 'rgba(187, 224, 203, 0.44)',
    pocketStroke: 'rgba(6, 95, 70, 0.34)',
    sealOuter: 'from-[#D97706] via-[#047857] to-[#064E3B] border-[#FDE68A]/90',
    sealInner: 'from-[#059669] to-[#064E3B]',
    sealText: 'text-[#FEF3C7]',
    cardBg: 'bg-gradient-to-b from-[#FFFDF8] to-[#ECF7F1]',
    cardBorder: 'border-[#D4AF37]/65',
    cardText: 'text-[#065F46]',
    cardSubText: 'text-[#92400E]',
    headingColor: 'text-[#F4FBF8]',
    subtitleColor: 'text-[#C6EFE0]',
    nameTone: 'emerald-gold',
    ctaClass:
      'bg-gradient-to-r from-[#047857] via-[#0D9488] to-[#B45309] text-[#FFFDF9] shadow-[0_14px_34px_rgba(16,185,129,0.45)]',
    confetti: ['#10b981', '#d4af37', '#fde68a', '#6ee7b7'],
    isDarkEnvelope: false,
    eyebrowColor: 'text-[#FDE68A]',
    stampClass: 'border-[#047857]/55 bg-white/85 text-[#065F46]',
    addressColor: 'text-[#065F46]',
    subInkColor: 'text-[#047857]/85',
  },
  romantic: {
    bg: 'bg-gradient-to-b from-[#06091E] via-[#191145] to-[#070516] text-[#F8F6FF]',
    aura:
      'radial-gradient(circle at 50% 15%, rgba(167,139,250,0.28), transparent 50%), radial-gradient(circle at 22% 78%, rgba(242,210,155,0.22), transparent 50%)',
    envOuter: 'bg-gradient-to-br from-[#12163F] via-[#1F144A] to-[#0C0E2B]',
    envBorder: 'border-[#C4B5FD]/60 shadow-[0_28px_75px_rgba(124,58,237,0.42)]',
    envInnerGlow: 'from-[#7C3AED]/35 via-[#1C1442] to-[#F2D29B]/25',
    envFlap: 'from-[#1D1B52] via-[#16133D] to-[#261859] border-[#F2D29B]/55',
    pocketFill: 'rgba(55, 38, 114, 0.56)',
    pocketStroke: 'rgba(196, 181, 253, 0.35)',
    sealOuter: 'from-[#F2D29B] via-[#7C3AED] to-[#3B0764] border-[#FEF08A]/90',
    sealInner: 'from-[#6D28D9] to-[#2E1065]',
    sealText: 'text-[#FEF08A]',
    cardBg: 'bg-gradient-to-b from-[#16123B] to-[#251654]',
    cardBorder: 'border-[#C4B5FD]/55',
    cardText: 'text-[#FDE68A]',
    cardSubText: 'text-[#DDD6FE]',
    headingColor: 'text-[#F8F6FF]',
    subtitleColor: 'text-[#DDD6FE]',
    nameTone: 'starlight-gold',
    ctaClass:
      'bg-gradient-to-r from-[#C4B5FD] via-[#F2D29B] to-[#F472B6] text-[#150833] shadow-[0_14px_34px_rgba(196,181,253,0.4)]',
    confetti: ['#c4b5fd', '#f2d29b', '#f472b6', '#ffffff'],
    isDarkEnvelope: true,
    eyebrowColor: 'text-[#DDD6FE]',
    stampClass: 'border-[#C4B5FD]/55 bg-[#231955]/85 text-[#FDE68A]',
    addressColor: 'text-[#FAF5FF]',
    subInkColor: 'text-[#C4B5FD]',
  },
};

export function RomanticEnvelopeOpening({
  config,
  mood,
  category,
  eyebrowText,
  headlineText,
  subtitleText,
  sealLabel = 'OPEN',
  ctaLabel = 'Tap Envelope To Open',
  cardHeadline,
  cardSubline,
  onEnterExperience,
  onOpenCustomizer,
  readOnlyRecipient = false,
}: RomanticEnvelopeOpeningProps) {
  const palette = MOOD_PALETTES[mood];
  const [stage, setStage] = useState<'sealed' | 'cracking' | 'emerging'>('sealed');
  const [countdownLeft, setCountdownLeft] = useState<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const emergeRef = useRef<number | null>(null);
  const advanceRef = useRef<number | null>(null);
  const completedRef = useRef(false);

  const exp = config.experience || {};

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (emergeRef.current) clearTimeout(emergeRef.current);
      if (advanceRef.current) clearTimeout(advanceRef.current);
    };
  }, []);

  const finishOpening = (withMusic = true) => {
    if (completedRef.current) return;
    completedRef.current = true;
    if (timerRef.current) clearInterval(timerRef.current);
    if (emergeRef.current) clearTimeout(emergeRef.current);
    if (advanceRef.current) clearTimeout(advanceRef.current);
    sound.stopIntroMusic();
    onEnterExperience(withMusic);
  };

  const handleOpenEnvelope = () => {
    if (stage !== 'sealed') return;
    completedRef.current = false;
    setStage('cracking');
    sound.primeAudio();
    sound.playWaxSealCrack();
    fireHeartConfetti();
    fireMultiColorConfetti(palette.confetti);

    if (emergeRef.current) clearTimeout(emergeRef.current);
    emergeRef.current = window.setTimeout(() => {
      setStage('emerging');
      sound.playSparkleChime();
    }, 480);

    const introEnabled = config.introMusicEnabled !== false && config.introMusicType !== 'none';
    const isCustomIntro =
      (config.introMusicType === 'upload' || config.introMusicType === 'url') &&
      Boolean(config.introMusicAudioUrl);

    if (introEnabled && isCustomIntro) {
      const introStartTime = Math.max(0, config.introMusicStartTime ?? 0);
      const configuredDuration =
        config.introMusicDuration && config.introMusicDuration > 0 ? config.introMusicDuration : 6;
      const introEndTime =
        config.introMusicEndTime && config.introMusicEndTime > introStartTime
          ? config.introMusicEndTime
          : introStartTime + configuredDuration;
      const duration = Math.max(1, introEndTime - introStartTime);

      setCountdownLeft(Math.round(duration));
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = window.setInterval(() => {
        setCountdownLeft((prev) => (prev && prev > 1 ? prev - 1 : 0));
      }, 1000);

      sound.playIntroMusic(
        {
          type: config.introMusicType,
          startTime: introStartTime,
          endTime: introEndTime,
          duration,
          audioUrl: config.introMusicAudioUrl,
          autoMute: config.introMusicAutoMute !== false,
        },
        () => finishOpening(true)
      );
    } else {
      advanceRef.current = window.setTimeout(() => {
        finishOpening(true);
      }, 1850);
    }
  };

  const renderSealEmblem = () => {
    if (mood === 'romantic') {
      return <Crown className="w-7 h-7 text-[#FDE68A] group-hover:scale-110 transition-transform" />;
    }
    if (mood === 'surprise') {
      return <Gift className="w-7 h-7 text-[#FEF08A] group-hover:scale-110 transition-transform" />;
    }
    if (mood === 'love') {
      return (
        <svg viewBox="0 0 36 22" className="w-8 h-5 text-[#FDE68A] group-hover:scale-110 transition-transform" fill="none">
          <circle cx="13" cy="11" r="7.5" stroke="currentColor" strokeWidth="2.2" />
          <circle cx="23" cy="11" r="7.5" stroke="currentColor" strokeWidth="2.2" />
        </svg>
      );
    }
    return <Heart className="w-7 h-7 text-[#FDE68A] fill-[#FCE7F3] group-hover:scale-110 transition-transform" />;
  };

  return (
    <div
      className={`min-h-[100vh] supports-[height:100svh]:min-h-[100svh] supports-[height:100dvh]:min-h-[100dvh] relative flex items-center justify-center px-4 py-6 sm:py-12 overflow-x-hidden overflow-y-auto ${palette.bg}`}
    >
      <CinematicVideoBackdrop
        category={category}
        customVideoUrl={exp.cinematicVideoUrl}
        enabled={exp.cinematicBackdropEnabled !== false}
        position="absolute"
        intensity="rich"
      />
      <RomanticTouchOverlayCanvas
        category={category}
        enabled={exp.touchTrailsEnabled !== false}
        ambientEnabled={true}
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[1]"
        style={{ backgroundImage: palette.aura }}
      />

      <div className="relative z-20 max-w-lg w-full text-center space-y-7">
        {/* Top Romantic Header */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65 }}
          className="space-y-2.5"
        >
          <p className={`inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.26em] font-semibold ${palette.eyebrowColor}`}>
            <Sparkles className="w-3.5 h-3.5 text-[#FDA4AF]" />
            <span>{eyebrowText}</span>
          </p>

          <h1
            className={`font-cormorant text-4xl sm:text-5xl font-bold tracking-tight leading-tight text-balance ${palette.headingColor}`}
          >
            {headlineText}{' '}
            <AnimatedRecipientName
              name={config.recipientName}
              styleMode={exp.cinematicTypographyStyle || 'calligraphy'}
              tone={palette.nameTone}
              className="italic"
            />
          </h1>

          <p className={`font-lora italic text-sm sm:text-base max-w-md mx-auto ${palette.subtitleColor}`}>
            {subtitleText}
          </p>
        </motion.div>

        {/* Closed 3D Interactive Envelope */}
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 18 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          whileHover={stage === 'sealed' ? { y: -5, scale: 1.015 } : undefined}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          onClick={stage === 'sealed' ? handleOpenEnvelope : undefined}
          role={stage === 'sealed' ? 'button' : undefined}
          tabIndex={stage === 'sealed' ? 0 : undefined}
          onKeyDown={
            stage === 'sealed'
              ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenEnvelope();
                  }
                }
              : undefined
          }
          aria-label={stage === 'sealed' ? 'Click closed envelope to open your surprise' : undefined}
          className={`relative mx-auto w-full max-w-[400px] h-[248px] sm:h-[296px] select-none ${
            stage === 'sealed' ? 'cursor-pointer' : ''
          }`}
          style={{ perspective: '1400px' }}
        >
          {/* Ambient Luminous Shadow */}
          <div className="absolute -bottom-6 inset-x-8 h-10 rounded-full bg-rose-500/35 blur-2xl pointer-events-none" />

          {/* Envelope Outer Shell */}
          <div
            className={`relative w-full h-full rounded-2xl border ${palette.envOuter} ${palette.envBorder} overflow-visible`}
          >
            {/* Inner Satin Foil Glow */}
            <div
              className={`absolute inset-1.5 rounded-xl bg-gradient-to-br ${palette.envInnerGlow} opacity-45 pointer-events-none`}
            />
            <div
              className={`absolute inset-2.5 rounded-xl border ${
                palette.isDarkEnvelope ? 'border-[#F2D29B]/35' : 'border-[#D4AF37]/40'
              } pointer-events-none`}
            />

            {/* Emerging Letter Card Inside Envelope */}
            <AnimatePresence>
              {stage === 'emerging' && (
                <motion.div
                  initial={{ y: 42, opacity: 0, scale: 0.92 }}
                  animate={{ y: -64, opacity: 1, scale: 1 }}
                  transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
                  className={`absolute inset-x-4 top-4 bottom-4 rounded-xl border shadow-[0_24px_55px_rgba(0,0,0,0.35)] p-5 flex flex-col justify-between text-center z-20 ${palette.cardBg} ${palette.cardBorder}`}
                >
                  <div className={`flex items-center justify-between text-[10px] uppercase tracking-[0.22em] font-semibold ${palette.cardSubText}`}>
                    <span>Unsealed With Love</span>
                    <span>{config.occasionTitle || 'LoveWish'}</span>
                  </div>

                  <div className="my-auto space-y-1.5">
                    <p className={`font-handwriting text-3xl font-bold ${palette.cardText}`}>
                      {cardHeadline || `For You, ${config.recipientName}`}
                    </p>
                    <p className={`font-lora text-xs sm:text-sm italic line-clamp-2 ${palette.cardSubText}`}>
                      “{cardSubline || config.loveLetterTitle || 'Something heartfelt awaits inside...'}”
                    </p>
                    {countdownLeft !== null && countdownLeft > 0 && (
                      <p className={`text-[11px] font-semibold pt-1 ${palette.cardText}`}>
                        Unwrapping with music ({countdownLeft}s)...
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-center">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        finishOpening(true);
                      }}
                      className={`inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-xs font-bold cursor-pointer transition-transform hover:scale-105 ${palette.ctaClass}`}
                    >
                      <span>Reveal Full Surprise</span>
                      <FastForward className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Front Envelope Crease Geometry */}
            <div className="absolute inset-0 rounded-2xl overflow-hidden pointer-events-none">
              <svg viewBox="0 0 400 296" className="w-full h-full" preserveAspectRatio="none">
                <path
                  d="M0,296 L200,150 L400,296 Z"
                  fill={palette.pocketFill}
                  stroke={palette.pocketStroke}
                  strokeWidth="1.2"
                />
                <path d="M0,0 L200,154 L0,296" fill="none" stroke={palette.pocketStroke} strokeWidth="1" />
                <path d="M400,0 L200,154 L400,296" fill="none" stroke={palette.pocketStroke} strokeWidth="1" />
              </svg>
            </div>

            {/* Address Faceplate */}
            <div
              className={`relative z-10 h-full flex flex-col justify-between p-6 transition-opacity duration-300 ${
                stage === 'emerging' ? 'opacity-15' : 'opacity-100'
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="text-left">
                  <div className={`text-[10px] uppercase tracking-[0.22em] font-semibold ${palette.subInkColor}`}>
                    Private Dispatch
                  </div>
                  <div className={`font-cormorant italic text-sm font-semibold ${palette.addressColor}`}>
                    Sealed For {config.recipientName}
                  </div>
                </div>
                <div className={`w-11 h-14 border border-dashed rounded flex flex-col items-center justify-center shadow-inner ${palette.stampClass}`}>
                  <Heart className="w-4 h-4 fill-current" />
                  <span className="text-[8px] font-bold tracking-wider uppercase mt-0.5">LOVE</span>
                </div>
              </div>

              <div className="pt-11 pb-1 text-center space-y-0.5">
                <p className={`text-[10px] uppercase tracking-[0.24em] font-semibold ${palette.subInkColor}`}>
                  Delivered With Love To
                </p>
                <p className={`font-handwriting text-3xl sm:text-4xl font-bold ${palette.addressColor}`}>
                  {config.recipientName}
                </p>
                <p className={`text-[10px] uppercase tracking-[0.2em] pt-0.5 ${palette.subInkColor}`}>
                  From {config.senderName}
                </p>
              </div>
            </div>

            {/* 3D Animated Top Envelope Flap */}
            <motion.div
              initial={false}
              animate={{
                rotateX: stage === 'sealed' ? 0 : -174,
                opacity: stage === 'emerging' ? 0 : 1,
              }}
              transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
              style={{
                transformOrigin: 'top center',
                transformStyle: 'preserve-3d',
                clipPath: 'polygon(0% 0%, 100% 0%, 50% 100%)',
              }}
              className={`absolute top-0 inset-x-0 h-[158px] bg-gradient-to-b border-b shadow-lg z-10 pointer-events-none ${palette.envFlap}`}
            />

            {/* Glowing Wax Seal Button */}
            <AnimatePresence>
              {stage === 'sealed' && (
                <motion.button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenEnvelope();
                  }}
                  aria-label="Tap wax seal to open closed envelope"
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.92 }}
                  exit={{ scale: 1.35, opacity: 0, rotate: 20, transition: { duration: 0.42 } }}
                  className="absolute left-1/2 top-[51%] -translate-x-1/2 -translate-y-1/2 z-30 cursor-pointer focus:outline-none group"
                >
                  <div
                    className={`relative w-20 h-20 rounded-full bg-gradient-to-br p-1.5 border-2 flex items-center justify-center shadow-[0_14px_34px_rgba(0,0,0,0.45)] ${palette.sealOuter}`}
                  >
                    <div
                      className={`w-full h-full rounded-full border border-white/30 bg-gradient-to-br flex flex-col items-center justify-center shadow-inner ${palette.sealInner}`}
                    >
                      {renderSealEmblem()}
                      <span className={`text-[9px] font-bold uppercase tracking-[0.2em] mt-0.5 ${palette.sealText}`}>
                        {sealLabel}
                      </span>
                    </div>
                    <span className="absolute -inset-2 rounded-full border border-[#FDE68A]/45 animate-ping opacity-60 pointer-events-none" />
                  </div>
                </motion.button>
              )}
            </AnimatePresence>
          </div>
        </motion.div>

        {/* Bottom Primary CTA */}
        <div className="pt-4 flex flex-wrap items-center justify-center gap-3">
          {stage === 'sealed' ? (
            <button
              type="button"
              onClick={handleOpenEnvelope}
              className={`inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full font-semibold text-sm transition-all hover:scale-[1.03] active:scale-[0.98] cursor-pointer min-h-[44px] ${palette.ctaClass}`}
            >
              <Sparkles className="w-4 h-4" />
              <span>{ctaLabel}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => finishOpening(true)}
              className={`inline-flex items-center gap-2 px-7 py-3 rounded-full font-semibold text-xs sm:text-sm cursor-pointer min-h-[44px] ${palette.ctaClass}`}
            >
              <span>Enter Experience Now</span>
              <FastForward className="w-3.5 h-3.5" />
            </button>
          )}

          {!readOnlyRecipient && (
            <button
              type="button"
              onClick={() => finishOpening(false)}
              className="px-4 py-2.5 rounded-full border border-white/25 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer min-h-[44px]"
            >
              Skip Envelope (Studio)
            </button>
          )}

          {onOpenCustomizer && !readOnlyRecipient && (
            <button
              type="button"
              onClick={onOpenCustomizer}
              className="px-4 py-2.5 rounded-full border border-white/25 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer min-h-[44px]"
            >
              Customize Theme
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

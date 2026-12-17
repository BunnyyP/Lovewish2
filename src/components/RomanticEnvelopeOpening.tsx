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
    nameTone: 'rose-gold' | 'burgundy-gold' | 'champagne-gold' | 'blossom-crimson';
    ctaClass: string;
    confetti: string[];
    isDarkEnvelope: boolean;
  }
> = {
  surprise: {
    bg: 'bg-gradient-to-b from-[#2A0513] via-[#450A22] to-[#17020A] text-[#FFF5F7]',
    aura:
      'radial-gradient(circle at 22% 18%, rgba(244,63,94,0.30), transparent 46%), radial-gradient(circle at 80% 78%, rgba(251,191,36,0.20), transparent 50%)',
    envOuter: 'bg-gradient-to-br from-[#FFF7F8] via-[#FFE5EC] to-[#F9C6D6]',
    envBorder: 'border-[#F472B6]/60 shadow-[0_28px_70px_rgba(225,29,72,0.45)]',
    envInnerGlow: 'from-[#FFE4EC] via-[#FFF8FA] to-[#FDE68A]/45',
    envFlap: 'from-[#FFF1F4] via-[#FFD8E4] to-[#F4B8CA] border-[#F472B6]/50',
    pocketFill: 'rgba(249, 198, 214, 0.45)',
    pocketStroke: 'rgba(190, 24, 93, 0.28)',
    sealOuter: 'from-[#E11D48] via-[#BE123C] to-[#881337] border-[#FDE68A]/85',
    sealInner: 'from-[#F43F5E] to-[#881337]',
    sealText: 'text-[#FEF08A]',
    cardBg: 'bg-gradient-to-b from-[#FFFDFD] to-[#FFF2F5]',
    cardBorder: 'border-[#FDA4AF]',
    cardText: 'text-[#6B0F2B]',
    cardSubText: 'text-[#881337]/80',
    headingColor: 'text-[#FFF5F7]',
    subtitleColor: 'text-[#FFD6E2]',
    nameTone: 'blossom-crimson',
    ctaClass:
      'bg-gradient-to-r from-[#E11D48] via-[#BE123C] to-[#D97706] text-white shadow-[0_14px_34px_rgba(225,29,72,0.5)]',
    confetti: ['#e11d48', '#fb7185', '#fbbf24', '#f472b6', '#fff1f2'],
    isDarkEnvelope: false,
  },
  sensual: {
    bg: 'bg-gradient-to-b from-[#1A020A] via-[#340516] to-[#0D0004] text-[#FFF4F6]',
    aura:
      'radial-gradient(circle at 25% 20%, rgba(225,29,72,0.28), transparent 48%), radial-gradient(circle at 75% 80%, rgba(212,175,55,0.16), transparent 50%)',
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
    cardSubText: 'text-[#7F1D3A]/80',
    headingColor: 'text-[#FFF4F6]',
    subtitleColor: 'text-[#F5CBD6]',
    nameTone: 'rose-gold',
    ctaClass:
      'bg-gradient-to-r from-[#9F1239] via-[#881337] to-[#B45309] text-white shadow-[0_14px_34px_rgba(159,18,57,0.55)]',
    confetti: ['#881337', '#e11d48', '#d4af37', '#fda4af'],
    isDarkEnvelope: false,
  },
  love: {
    bg: 'bg-gradient-to-b from-[#230612] via-[#3A0C20] to-[#120309] text-[#FAF5F0]',
    aura:
      'radial-gradient(circle at 20% 18%, rgba(212,175,55,0.22), transparent 45%), radial-gradient(circle at 78% 78%, rgba(159,18,57,0.28), transparent 50%)',
    envOuter: 'bg-gradient-to-br from-[#FFFDF9] via-[#F7EBDC] to-[#EAD2B2]',
    envBorder: 'border-[#D4AF37]/75 shadow-[0_28px_70px_rgba(74,14,34,0.5)]',
    envInnerGlow: 'from-[#FDE68A]/35 via-[#FFFDF9] to-[#FDA4AF]/25',
    envFlap: 'from-[#FBF4E9] via-[#F1E0C8] to-[#E2C59B] border-[#C9A66B]/65',
    pocketFill: 'rgba(234, 210, 178, 0.44)',
    pocketStroke: 'rgba(180, 130, 62, 0.34)',
    sealOuter: 'from-[#B45309] via-[#9F1239] to-[#5B0E24] border-[#FDE68A]/90',
    sealInner: 'from-[#9F1239] to-[#5B0E24]',
    sealText: 'text-[#FEF3C7]',
    cardBg: 'bg-gradient-to-b from-[#FFFDF9] to-[#FAF2E8]',
    cardBorder: 'border-[#D4AF37]/65',
    cardText: 'text-[#4A0E22]',
    cardSubText: 'text-[#7C4A3A]',
    headingColor: 'text-[#FFFDF9]',
    subtitleColor: 'text-[#F5DCC8]',
    nameTone: 'champagne-gold',
    ctaClass:
      'bg-gradient-to-r from-[#881337] via-[#9F1239] to-[#B45309] text-[#FFFDF9] shadow-[0_14px_34px_rgba(136,19,55,0.5)]',
    confetti: ['#d4af37', '#fde68a', '#9f1239', '#fda4af'],
    isDarkEnvelope: false,
  },
  romantic: {
    bg: 'bg-gradient-to-b from-[#090414] via-[#26071A] to-[#06030E] text-[#FAF6F0]',
    aura:
      'radial-gradient(circle at 50% 15%, rgba(242,210,155,0.22), transparent 50%), radial-gradient(circle at 22% 75%, rgba(190,18,60,0.28), transparent 50%)',
    envOuter: 'bg-gradient-to-br from-[#240B1D] via-[#17091B] to-[#2F0D22]',
    envBorder: 'border-[#F2D29B]/60 shadow-[0_28px_75px_rgba(225,29,72,0.38)]',
    envInnerGlow: 'from-[#9F1239]/35 via-[#2A0A1E] to-[#F2D29B]/25',
    envFlap: 'from-[#2C0E23] via-[#1F091A] to-[#3B1028] border-[#F2D29B]/55',
    pocketFill: 'rgba(65, 16, 44, 0.58)',
    pocketStroke: 'rgba(242, 210, 155, 0.35)',
    sealOuter: 'from-[#E09F98] via-[#9F1239] to-[#5B0E24] border-[#F2D29B]/90',
    sealInner: 'from-[#9F1239] to-[#4A0E22]',
    sealText: 'text-[#FDE68A]',
    cardBg: 'bg-gradient-to-b from-[#1B0B1D] to-[#2A0B1E]',
    cardBorder: 'border-[#F2D29B]/60',
    cardText: 'text-[#FFF7ED]',
    cardSubText: 'text-[#F2D29B]',
    headingColor: 'text-[#FAF6F0]',
    subtitleColor: 'text-[#EAD3C8]',
    nameTone: 'rose-gold',
    ctaClass:
      'bg-gradient-to-r from-[#E09F98] via-[#F2D29B] to-[#D4AF37] text-[#1A0513] shadow-[0_14px_34px_rgba(242,210,155,0.38)]',
    confetti: ['#f2d29b', '#e09f98', '#e11d48', '#fff8f0'],
    isDarkEnvelope: true,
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
  const advanceRef = useRef<number | null>(null);
  const completedRef = useRef(false);

  const exp = config.experience || {};

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (advanceRef.current) clearTimeout(advanceRef.current);
    };
  }, []);

  const finishOpening = (withMusic = true) => {
    if (completedRef.current) return;
    completedRef.current = true;
    if (timerRef.current) clearInterval(timerRef.current);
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

    setTimeout(() => {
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
      className={`min-h-screen relative flex items-center justify-center px-4 py-12 overflow-hidden ${palette.bg}`}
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
          <p className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.26em] font-semibold text-[#FDE68A]">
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
              tone="rose-gold"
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
          className={`relative mx-auto w-full max-w-[400px] h-[272px] sm:h-[296px] select-none ${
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
                  <div
                    className={`text-[10px] uppercase tracking-[0.22em] font-semibold ${
                      palette.isDarkEnvelope ? 'text-[#F2D29B]/80' : 'text-[#881337]/75'
                    }`}
                  >
                    Private Dispatch
                  </div>
                  <div
                    className={`font-cormorant italic text-sm font-semibold ${
                      palette.isDarkEnvelope ? 'text-[#EAD3C8]' : 'text-[#5C3D31]'
                    }`}
                  >
                    Sealed For {config.recipientName}
                  </div>
                </div>
                <div
                  className={`w-11 h-14 border border-dashed rounded flex flex-col items-center justify-center shadow-inner ${
                    palette.isDarkEnvelope
                      ? 'border-[#F2D29B]/55 bg-[#2D0E23]/80 text-[#F2D29B]'
                      : 'border-[#B45309]/50 bg-white/80 text-[#9F1239]'
                  }`}
                >
                  <Heart
                    className={`w-4 h-4 ${
                      palette.isDarkEnvelope ? 'fill-[#E09F98] text-[#E09F98]' : 'fill-[#9F1239]'
                    }`}
                  />
                  <span className="text-[8px] font-bold tracking-wider uppercase mt-0.5">LOVE</span>
                </div>
              </div>

              <div className="pt-11 pb-1 text-center space-y-0.5">
                <p
                  className={`text-[10px] uppercase tracking-[0.24em] font-semibold ${
                    palette.isDarkEnvelope ? 'text-[#F2D29B]/75' : 'text-[#7C5248]'
                  }`}
                >
                  Delivered With Love To
                </p>
                <p
                  className={`font-handwriting text-3xl sm:text-4xl font-bold ${
                    palette.isDarkEnvelope ? 'text-[#FAF6F0]' : 'text-[#881337]'
                  }`}
                >
                  {config.recipientName}
                </p>
                <p
                  className={`text-[10px] uppercase tracking-[0.2em] pt-0.5 ${
                    palette.isDarkEnvelope ? 'text-[#EAD3C8]/80' : 'text-[#7C5248]'
                  }`}
                >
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

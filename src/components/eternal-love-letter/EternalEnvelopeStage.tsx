import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Feather, FastForward, Heart, RotateCcw, Sparkles } from 'lucide-react';
import { SurpriseConfig } from '../../types';
import { sound } from '../../utils/audio';
import { fireMultiColorConfetti } from '../../utils/confetti';
import { CinematicVideoBackdrop } from '../cinematic/CinematicVideoBackdrop';
import { RomanticTouchOverlayCanvas } from '../cinematic/RomanticTouchOverlayCanvas';
import { AnimatedRecipientName } from '../cinematic/LiveAnimatedTypography';

interface EternalEnvelopeStageProps {
  config: SurpriseConfig;
  onEnterExperience: (startMusic: boolean) => void;
  onOpenCustomizer?: () => void;
  readOnlyRecipient?: boolean;
}

export function EternalEnvelopeStage({
  config,
  onEnterExperience,
  onOpenCustomizer,
  readOnlyRecipient = false,
}: EternalEnvelopeStageProps) {
  const [stage, setStage] = useState<'sealed' | 'cracking' | 'emerging'>('sealed');
  const [introSecondsLeft, setIntroSecondsLeft] = useState<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const emergeTimerRef = useRef<number | null>(null);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const completedRef = useRef(false);

  const exp = config.experience || {};
  const subtitle = exp.loveLetterSubtitle || 'A Special Letter Written From The Heart';

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (emergeTimerRef.current) clearTimeout(emergeTimerRef.current);
      if (autoAdvanceTimerRef.current) clearTimeout(autoAdvanceTimerRef.current);
    };
  }, []);

  const finishOpening = (withMusic = true) => {
    if (completedRef.current) return;
    completedRef.current = true;
    if (timerRef.current) clearInterval(timerRef.current);
    if (emergeTimerRef.current) clearTimeout(emergeTimerRef.current);
    if (autoAdvanceTimerRef.current) clearTimeout(autoAdvanceTimerRef.current);
    sound.stopIntroMusic();
    onEnterExperience(withMusic);
  };

  const handleBreakSeal = () => {
    if (stage !== 'sealed') return;
    completedRef.current = false;
    setStage('cracking');
    sound.primeAudio();
    sound.playWaxSealCrack();
    fireMultiColorConfetti(['#881337', '#be123c', '#d4af37', '#fda4af']);

    if (emergeTimerRef.current) clearTimeout(emergeTimerRef.current);
    emergeTimerRef.current = window.setTimeout(() => {
      setStage('emerging');
    }, 520);

    // Respect configured 6s intro-to-BG music sequence if enabled, or transition smoothly after letter emerges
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

      setIntroSecondsLeft(Math.round(duration));
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = window.setInterval(() => {
        setIntroSecondsLeft((prev) => (prev && prev > 1 ? prev - 1 : 0));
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
      sound.playSparkleChime();
      if (autoAdvanceTimerRef.current) clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = window.setTimeout(() => {
        finishOpening(true);
      }, 2100);
    }
  };

  const handleReplay = () => {
    completedRef.current = false;
    if (timerRef.current) clearInterval(timerRef.current);
    if (emergeTimerRef.current) clearTimeout(emergeTimerRef.current);
    if (autoAdvanceTimerRef.current) clearTimeout(autoAdvanceTimerRef.current);
    sound.stopIntroMusic();
    setIntroSecondsLeft(null);
    setStage('sealed');
  };

  return (
    <div
      className="min-h-[100vh] supports-[height:100svh]:min-h-[100svh] supports-[height:100dvh]:min-h-[100dvh] relative flex items-center justify-center px-4 py-12 bg-gradient-to-b from-[#1A020A] via-[#340516] to-[#0E0105] text-[#FFF5F7] overflow-hidden"
      style={{
        paddingTop: 'max(2.5rem, env(safe-area-inset-top, 0px))',
        paddingBottom: 'max(2.5rem, env(safe-area-inset-bottom, 0px))',
      }}
    >
      <CinematicVideoBackdrop
        category="valentine"
        customVideoUrl={exp.cinematicVideoUrl}
        enabled={exp.cinematicBackdropEnabled !== false}
        position="absolute"
        intensity="rich"
      />
      <RomanticTouchOverlayCanvas
        category="valentine"
        enabled={exp.touchTrailsEnabled !== false}
        ambientEnabled={true}
      />

      {/* Sensual velvet glow & warm gold vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-75 z-[1]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 22% 18%, rgba(225,29,72,0.28), transparent 46%), radial-gradient(circle at 80% 82%, rgba(212,175,55,0.18), transparent 48%)',
        }}
      />

      {/* Delicate botanical corner flourishes */}
      <svg
        aria-hidden="true"
        viewBox="0 0 120 120"
        className="pointer-events-none absolute top-4 left-4 w-24 h-24 text-[#FDA4AF]/20 hidden sm:block"
      >
        <path d="M12,108 C14,58 46,24 108,14" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M24,80 C36,68 42,56 40,42 C28,50 22,62 24,80 Z" fill="currentColor" />
        <path d="M46,54 C62,48 74,38 78,24 C64,26 52,36 46,54 Z" fill="currentColor" />
      </svg>
      <svg
        aria-hidden="true"
        viewBox="0 0 120 120"
        className="pointer-events-none absolute bottom-4 right-4 w-24 h-24 text-[#FDE68A]/20 rotate-180 hidden sm:block"
      >
        <path d="M12,108 C14,58 46,24 108,14" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M24,80 C36,68 42,56 40,42 C28,50 22,62 24,80 Z" fill="currentColor" />
        <path d="M46,54 C62,48 74,38 78,24 C64,26 52,36 46,54 Z" fill="currentColor" />
      </svg>

      <div className="relative z-10 max-w-lg w-full text-center space-y-7">
        {/* Editorial Heading */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
          className="space-y-2.5"
        >
          <p className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.26em] font-semibold text-[#FDE68A]">
            <Feather className="w-3.5 h-3.5 text-[#FDA4AF]" />
            <span>A Sensual Love Letter Sealed For You</span>
          </p>

          <h1 className="font-cormorant text-4xl sm:text-5xl font-bold tracking-tight text-[#FFF5F7] leading-tight">
            For{' '}
            <AnimatedRecipientName
              name={config.recipientName}
              styleMode={exp.cinematicTypographyStyle || 'calligraphy'}
              tone="rose-gold"
              className="italic"
            />
          </h1>

          <p className="font-lora italic text-sm sm:text-base text-[#F5CBD6] max-w-md mx-auto">
            {subtitle}
          </p>
        </motion.div>

        {/* 3D Paper Envelope Assembly — Click Anywhere to Open */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          whileHover={stage === 'sealed' ? { y: -5, scale: 1.015 } : undefined}
          transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
          onClick={stage === 'sealed' ? handleBreakSeal : undefined}
          role={stage === 'sealed' ? 'button' : undefined}
          tabIndex={stage === 'sealed' ? 0 : undefined}
          onKeyDown={
            stage === 'sealed'
              ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleBreakSeal();
                  }
                }
              : undefined
          }
          className={`relative mx-auto w-full max-w-[390px] h-[270px] sm:h-[290px] select-none ${
            stage === 'sealed' ? 'cursor-pointer' : ''
          }`}
          style={{ perspective: '1300px' }}
        >
          {/* Ambient soft ground shadow */}
          <div className="absolute -bottom-5 inset-x-8 h-8 rounded-full bg-rose-500/35 blur-xl pointer-events-none" />

          {/* Envelope Outer Body */}
          <div className="relative w-full h-full rounded-2xl bg-gradient-to-br from-[#FFFDF9] via-[#F7ECDA] to-[#ECD9BC] border border-[#D4B88C] shadow-[0_24px_55px_rgba(74,14,34,0.16)] overflow-visible">
            {/* Subtle paper grain & double-hairline frame */}
            <div className="absolute inset-2.5 rounded-xl border border-[#C9A66B]/35 pointer-events-none" />

            {/* Emerging Love Letter Card */}
            <AnimatePresence>
              {stage === 'emerging' && (
                <motion.div
                  initial={{ y: 36, opacity: 0, scale: 0.94 }}
                  animate={{ y: -56, opacity: 1, scale: 1 }}
                  transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute inset-x-4 top-4 bottom-4 rounded-xl bg-[#FFFDF9] border border-[#DFC9A6] shadow-[0_20px_45px_rgba(74,14,34,0.22)] p-5 flex flex-col justify-between text-center z-20"
                >
                  <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.2em] text-[#881337]/75 font-semibold">
                    <span>Heirloom Post</span>
                    <span>{config.relationshipStartDate ? `Since ${config.relationshipStartDate.slice(0, 4)}` : 'Always'}</span>
                  </div>

                  <div className="my-auto space-y-1.5">
                    <p className="font-handwriting text-2xl sm:text-3xl text-[#881337]">
                      Dearest {config.recipientName},
                    </p>
                    <p className="font-lora text-xs sm:text-sm text-[#4A2E23] line-clamp-2 italic">
                      "{config.loveLetterTitle || 'A story written only for your eyes...'}"
                    </p>
                    {introSecondsLeft !== null && introSecondsLeft > 0 && (
                      <p className="text-[11px] font-medium text-[#9F1239] pt-1">
                        Playing your opening melody ({introSecondsLeft}s)...
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => finishOpening(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#881337] hover:bg-[#9F1239] text-white text-xs font-semibold cursor-pointer shadow-sm transition-colors"
                    >
                      <span>Read Full Letter</span>
                      <FastForward className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Front Envelope Pocket Creases */}
            <div className="absolute inset-0 rounded-2xl overflow-hidden pointer-events-none">
              <svg viewBox="0 0 390 290" className="w-full h-full" preserveAspectRatio="none">
                <path
                  d="M0,290 L195,148 L390,290 Z"
                  fill="rgba(236, 217, 188, 0.42)"
                  stroke="rgba(180, 140, 82, 0.35)"
                  strokeWidth="1"
                />
                <path
                  d="M0,0 L195,152 L0,290"
                  fill="none"
                  stroke="rgba(180, 140, 82, 0.25)"
                  strokeWidth="1"
                />
                <path
                  d="M390,0 L195,152 L390,290"
                  fill="none"
                  stroke="rgba(180, 140, 82, 0.25)"
                  strokeWidth="1"
                />
              </svg>
            </div>

            {/* Sealed Letter Address Display (visible before emerging) */}
            <div
              className={`relative z-10 h-full flex flex-col justify-between p-6 transition-opacity duration-300 ${
                stage === 'emerging' ? 'opacity-20' : 'opacity-100'
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="text-left">
                  <div className="text-[10px] uppercase tracking-[0.22em] font-semibold text-[#881337]/70">
                    Keepsake Dispatch
                  </div>
                  <div className="font-cormorant italic text-sm font-semibold text-[#5C3D31]">
                    Private &amp; Hand-Sealed
                  </div>
                </div>
                <div className="w-11 h-14 border border-dashed border-[#B45309]/50 bg-[#FFFDF9]/75 rounded flex flex-col items-center justify-center text-[#881337] shadow-inner">
                  <Heart className="w-4 h-4 fill-[#881337]" />
                  <span className="text-[8px] font-bold tracking-wider uppercase mt-0.5">ETERNAL</span>
                </div>
              </div>

              <div className="pt-10 pb-1 text-center space-y-0.5">
                <p className="text-[10px] uppercase tracking-[0.24em] text-[#7C6356] font-semibold">
                  Delivered With Love To
                </p>
                <p className="font-handwriting text-3xl sm:text-4xl font-bold text-[#7F1D3A]">
                  {config.recipientName}
                </p>
                {config.recipientNickname && (
                  <p className="font-lora italic text-xs text-[#6B4E42]">"{config.recipientNickname}"</p>
                )}
                <p className="text-[10px] uppercase tracking-[0.2em] text-[#7C6356] pt-1">
                  From {config.senderName}
                </p>
              </div>
            </div>

            {/* 3D Animated Top Envelope Flap */}
            <motion.div
              initial={false}
              animate={{
                rotateX: stage === 'sealed' ? 0 : -172,
                opacity: stage === 'emerging' ? 0 : 1,
              }}
              transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
              style={{
                transformOrigin: 'top center',
                transformStyle: 'preserve-3d',
                clipPath: 'polygon(0% 0%, 100% 0%, 50% 100%)',
              }}
              className="absolute top-0 inset-x-0 h-[155px] bg-gradient-to-b from-[#F9F0E2] via-[#F2E2C9] to-[#E9D1AE] border-b border-[#C9A66B]/60 shadow-md z-10 pointer-events-none"
            />

            {/* Crimson Heart Wax Seal */}
            <AnimatePresence>
              {stage === 'sealed' && (
                <motion.button
                  type="button"
                  onClick={handleBreakSeal}
                  aria-label="Tap wax seal to open love letter"
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.92 }}
                  exit={{ scale: 1.25, opacity: 0, rotate: 18, transition: { duration: 0.45 } }}
                  className="absolute left-1/2 top-[52%] -translate-x-1/2 -translate-y-1/2 z-30 cursor-pointer focus:outline-none group"
                >
                  <div className="relative w-20 h-20 rounded-full bg-gradient-to-br from-[#9F1239] via-[#7F1D3A] to-[#4A0E22] p-1.5 shadow-[0_12px_28px_rgba(74,14,34,0.45)] border-2 border-[#D4AF37]/70 flex items-center justify-center">
                    <div className="w-full h-full rounded-full border border-rose-200/35 bg-radial from-[#9F1239] to-[#5B0E24] flex flex-col items-center justify-center shadow-inner">
                      <Heart className="w-7 h-7 text-[#FDE68A] fill-[#FCE7F3] group-hover:scale-110 transition-transform" />
                      <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#FDE68A] mt-0.5">
                        Open
                      </span>
                    </div>
                    <span className="absolute -inset-1.5 rounded-full border border-[#881337]/40 animate-ping opacity-55 pointer-events-none" />
                  </div>
                </motion.button>
              )}
            </AnimatePresence>
          </div>
        </motion.div>

        {/* Actions */}
        <div className="pt-4 flex flex-wrap items-center justify-center gap-3">
          {stage === 'sealed' ? (
            <button
              type="button"
              onClick={handleBreakSeal}
              className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-gradient-to-r from-[#881337] via-[#9F1239] to-[#7F1D3A] hover:brightness-110 text-[#FFFDF9] font-semibold text-sm shadow-[0_12px_30px_rgba(136,19,55,0.3)] transition-all hover:scale-[1.03] active:scale-[0.98] cursor-pointer min-h-[44px]"
            >
              <Sparkles className="w-4 h-4 text-[#FDE68A]" />
              <span>Tap To Break Seal &amp; Open Letter</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleReplay}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-[#C9A66B] bg-[#FFFDF9] hover:bg-[#FAF2E6] text-[#5B0E24] text-xs font-semibold cursor-pointer min-h-[44px]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Replay Animation</span>
              </button>
              <button
                type="button"
                onClick={() => finishOpening(true)}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#881337] hover:bg-[#9F1239] text-white text-xs sm:text-sm font-semibold shadow-sm cursor-pointer min-h-[44px]"
              >
                <span>Enter Keepsake</span>
                <FastForward className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          {onOpenCustomizer && !readOnlyRecipient && (
            <button
              type="button"
              onClick={onOpenCustomizer}
              className="px-4 py-2.5 rounded-full border border-[#D4B88C] bg-white/80 hover:bg-white text-[#6B4E42] text-xs font-semibold cursor-pointer min-h-[44px]"
            >
              Customize Theme
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

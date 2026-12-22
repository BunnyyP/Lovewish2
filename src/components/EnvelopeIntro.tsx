import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Sparkles, Heart, ArrowRight, Music, FastForward, Crown, Flower2, Gem } from 'lucide-react';
import { BirthdayConfig, EntranceStyle } from '../types';
import { sound } from '../utils/audio';
import { fireHeartConfetti } from '../utils/confetti';
import { getThemeStyles } from '../utils/themeStyles';

interface EnvelopeIntroProps {
  config: BirthdayConfig;
  onOpen: () => void;
  onOpenCustomizer?: () => void;
  readOnlyRecipient?: boolean;
}

export const ENTRANCE_STYLES_CATALOG: Array<{
  id: EntranceStyle;
  name: string;
  description: string;
}> = [
  { id: 'classic-wax-seal', name: 'Classic Wax Seal', description: 'Crimson wax seal over heirloom cream envelope' },
  { id: 'floral-ribbon', name: 'Floral Silk Ribbon', description: 'Soft blush envelope tied with satin ribbon & blossom bow' },
  { id: 'royal-gold-envelope', name: 'Royal Gold Seal', description: 'Midnight obsidian envelope trimmed in 24k champagne gold' },
  { id: 'velvet-box', name: 'Luxury Velvet Box', description: 'Crimson velvet keepsake box glowing open on touch' },
  { id: 'floating-letter', name: 'Floating Starlight Letter', description: 'Levitating luminous parchment suspended in moonlight' },
];

export function EnvelopeIntro({ config, onOpen, onOpenCustomizer, readOnlyRecipient = false }: EnvelopeIntroProps) {
  const themeStyles = getThemeStyles(config.theme);
  const entranceStyle: EntranceStyle = config.experience?.entranceStyle || 'classic-wax-seal';

  const [isOpening, setIsOpening] = useState(false);
  const [hasCrackedSeal, setHasCrackedSeal] = useState(false);
  const [secondsRemaining, setSecondsRemaining] = useState(6);
  const countdownIntervalRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
      }
    };
  }, []);

  const handleOpenEnvelope = () => {
    if (isOpening) return;
    setIsOpening(true);
    setHasCrackedSeal(true);
    sound.primeAudio();
    sound.playWaxSealCrack();
    fireHeartConfetti();

    // Intro duration defaults strictly to 6 seconds
    const introStartTime = Math.max(0, config.introMusicStartTime ?? 0);
    const configuredDuration =
      config.introMusicDuration && config.introMusicDuration > 0 ? config.introMusicDuration : 6;
    const introEndTime =
      config.introMusicEndTime && config.introMusicEndTime > introStartTime
        ? config.introMusicEndTime
        : introStartTime + configuredDuration;
    const introDuration = Math.max(1, introEndTime - introStartTime);
    const autoMute = config.introMusicAutoMute !== false;
    const introDelayMs = Math.max(0, (config.introMusicAutoPlayDelay ?? 0) * 1000);

    setSecondsRemaining(Math.round(introDuration));
    if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
    countdownIntervalRef.current = window.setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    const startBgMusicAndOpen = () => {
      if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
      sound.stopIntroMusic();

      sound.startBackgroundMusic({
        startTime: config.bgMusicStartTime ?? 0,
        endTime: config.bgMusicEndTime ?? 0,
        loop: config.bgMusicLoop !== false,
      });

      onOpen();
    };

    const isCustomIntro =
      (config.introMusicType === 'upload' || config.introMusicType === 'url') &&
      Boolean(config.introMusicAudioUrl);
    const resolvedIntroType = isCustomIntro ? config.introMusicType : 'happy_birthday_chime';

    const playIntroAction = () => {
      sound.playIntroMusic(
        {
          type: resolvedIntroType,
          startTime: introStartTime,
          endTime: introEndTime,
          duration: introDuration,
          audioUrl: config.introMusicAudioUrl,
          autoMute,
        },
        () => {
          startBgMusicAndOpen();
        }
      );
    };

    if (introDelayMs > 0) {
      setTimeout(playIntroAction, introDelayMs);
    } else {
      playIntroAction();
    }
  };

  const handleDirectEnter = () => {
    if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
    sound.stopIntroMusic();
    sound.startBackgroundMusic({
      startTime: config.bgMusicStartTime ?? 0,
      endTime: config.bgMusicEndTime ?? 0,
      loop: config.bgMusicLoop !== false,
    });
    onOpen();
  };

  // Visual theme tokens per Entrance Style
  const shellStyles = (() => {
    switch (entranceStyle) {
      case 'royal-gold-envelope':
        return {
          body: 'bg-gradient-to-br from-[#1b1236] via-[#130c28] to-[#0a0616] border-2 border-amber-400/55 text-amber-100',
          flap: 'from-[#25184a] to-[#170e32] border-amber-400/45',
          crease: '#d4af37',
          sealBg: 'from-amber-400 via-yellow-500 to-amber-700 border-amber-200',
          sealInner: 'from-amber-300 to-amber-700',
          labelColor: 'text-amber-200/80',
          nameColor: 'text-amber-200',
          subColor: 'text-purple-200',
          promptLabel: 'Tap the royal crest seal to unseal your surprise',
        };
      case 'floral-ribbon':
        return {
          body: 'bg-gradient-to-br from-[#fff5f8] via-[#ffe6ef] to-[#ffd8e7] border border-pink-300 text-rose-950',
          flap: 'from-[#ffeef4] to-[#ffdde9] border-pink-300',
          crease: '#db2777',
          sealBg: 'from-pink-500 via-rose-500 to-pink-700 border-pink-200',
          sealInner: 'from-pink-400 to-rose-700',
          labelColor: 'text-pink-700',
          nameColor: 'text-rose-900',
          subColor: 'text-pink-800',
          promptLabel: 'Untie the silk floral ribbon to open your keepsake',
        };
      case 'velvet-box':
        return {
          body: 'bg-gradient-to-b from-[#3d0611] via-[#270209] to-[#130004] border-2 border-amber-400/40 text-rose-100',
          flap: 'from-[#520817] to-[#2e030c] border-amber-400/40',
          crease: '#fbbf24',
          sealBg: 'from-amber-300 via-amber-500 to-yellow-600 border-amber-100',
          sealInner: 'from-rose-700 to-rose-950',
          labelColor: 'text-amber-200/80',
          nameColor: 'text-rose-100',
          subColor: 'text-amber-200',
          promptLabel: 'Open the velvet keepsake box to reveal what awaits',
        };
      case 'floating-letter':
        return {
          body: 'bg-gradient-to-br from-slate-900/95 via-indigo-950/90 to-slate-950/95 border border-cyan-300/40 text-sky-50 backdrop-blur-xl',
          flap: 'from-indigo-900/90 to-slate-900/95 border-cyan-300/35',
          crease: '#7dd3fc',
          sealBg: 'from-cyan-400 via-indigo-500 to-purple-600 border-cyan-200',
          sealInner: 'from-indigo-600 to-slate-900',
          labelColor: 'text-sky-200/80',
          nameColor: 'text-amber-100',
          subColor: 'text-sky-200',
          promptLabel: 'Touch the luminous seal to unfurl the floating letter',
        };
      default:
        return {
          body: 'bg-gradient-to-br from-[#f8ece6] to-[#edd6cb] border border-amber-900/20 text-stone-900',
          flap: 'from-[#f2ded3] to-[#edd4c7] border-amber-900/20',
          crease: '#78350f',
          sealBg: 'from-rose-700 via-rose-800 to-rose-950 border-rose-400/40',
          sealInner: 'from-rose-600 to-rose-900',
          labelColor: 'text-stone-600',
          nameColor: 'text-rose-900',
          subColor: 'text-stone-700',
          promptLabel: 'Tap the wax seal below to unlock your keepsake',
        };
    }
  })();

  return (
    <div
      className={`relative min-h-[100vh] supports-[height:100svh]:min-h-[100svh] supports-[height:100dvh]:min-h-[100dvh] flex items-center justify-center ${themeStyles.canvasBg} ${
        themeStyles.isDark ? 'text-stone-100' : 'text-stone-900'
      } backdrop-blur-md px-4 pt-16 pb-8 sm:py-8 overflow-y-auto`}
    >
      {themeStyles.worldAtmosphereStyle && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0"
          style={{ backgroundImage: themeStyles.worldAtmosphereStyle }}
        />
      )}
      <div className="relative max-w-md w-full flex flex-col items-center">
        <div
          className="absolute -inset-6 rounded-3xl blur-2xl pointer-events-none opacity-45"
          style={{
            background: `radial-gradient(circle, ${themeStyles.glowColor}, transparent 70%)`,
          }}
        />

        <motion.div
          initial={{ opacity: 0, y: 30, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
          className="relative w-full text-center"
        >
          <div className="mb-4 sm:mb-6 space-y-1.5 sm:space-y-2">
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.2, type: 'spring' }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full ${themeStyles.badgeBg} border ${themeStyles.badgeBorder} ${themeStyles.badgeText} text-xs font-semibold tracking-wide shadow-sm`}
            >
              <Sparkles className="w-3.5 h-3.5 star-sparkle-anim" style={{ color: themeStyles.sparkleColor }} />
              <span>CONFIDENTIAL • FOR YOUR EYES ONLY</span>
            </motion.div>
            <h1 className={`${themeStyles.displayFontClass} text-3xl sm:text-4xl font-bold tracking-tight`}>
              <span
                className={`bg-clip-text text-transparent bg-gradient-to-r ${themeStyles.heroTitleGradient} ${themeStyles.nameGlowClass}`}
              >
                A Special Delivery ✨
              </span>
            </h1>
            <p className={`text-sm ${themeStyles.bodyFontClass} ${themeStyles.subtitleColor}`}>{shellStyles.promptLabel}</p>
          </div>

          {/* Interactive Entrance Vessel — Click anywhere on closed envelope to open */}
          <motion.div
            animate={
              entranceStyle === 'floating-letter' && !hasCrackedSeal
                ? { y: [0, -8, 0] }
                : undefined
            }
            whileHover={!isOpening ? { y: -4, scale: 1.015 } : undefined}
            transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
            onClick={!isOpening ? handleOpenEnvelope : undefined}
            role={!isOpening ? 'button' : undefined}
            tabIndex={!isOpening ? 0 : undefined}
            onKeyDown={
              !isOpening
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleOpenEnvelope();
                    }
                  }
                : undefined
            }
            className={`relative w-full max-w-[340px] sm:max-w-[360px] mx-auto h-[225px] sm:h-[275px] perspective-1000 select-none ${
              !isOpening ? 'cursor-pointer' : ''
            }`}
          >
            <div
              className={`absolute inset-0 ${shellStyles.body} ${
                entranceStyle === 'velvet-box' ? 'rounded-3xl' : 'rounded-2xl'
              } shadow-[0_22px_55px_rgba(0,0,0,0.65)] overflow-hidden flex flex-col justify-between p-5`}
            >
              {/* Velvet Box Inner Gold Cushion Trim */}
              {entranceStyle === 'velvet-box' && (
                <div className="absolute inset-2.5 rounded-2xl border border-amber-300/35 pointer-events-none" />
              )}

              {/* Floral Ribbon Cross-Band */}
              {entranceStyle === 'floral-ribbon' && !hasCrackedSeal && (
                <>
                  <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-8 bg-gradient-to-r from-pink-400/70 via-rose-300/90 to-pink-400/70 shadow-sm pointer-events-none z-10" />
                  <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-7 bg-gradient-to-b from-pink-400/70 via-rose-300/90 to-pink-400/70 shadow-sm pointer-events-none z-10" />
                </>
              )}

              {/* Top Stamp / Seal Metadata */}
              <div className="flex justify-between items-start relative z-10">
                <div className="text-left space-y-0.5">
                  <div className={`text-[10px] uppercase font-bold tracking-widest ${shellStyles.labelColor}`}>
                    {entranceStyle === 'velvet-box' ? 'Private Keepsake' : 'Air Mail'}
                  </div>
                  <div className={`text-xs font-serif-romantic italic font-semibold ${shellStyles.subColor}`}>
                    Priority Delivery of Love
                  </div>
                </div>
                <div className="w-11 h-14 border-2 border-dashed border-rose-300/60 bg-rose-500/10 rounded flex flex-col items-center justify-center text-rose-400 shadow-inner">
                  <Heart className="w-4 h-4 fill-rose-500 text-rose-500" />
                  <span className="text-[8px] font-bold mt-0.5 tracking-tighter">LOVE 100¢</span>
                </div>
              </div>

              {/* Recipient Details */}
              <div className="my-auto py-2 text-center relative z-10">
                <div className={`text-[11px] uppercase tracking-wider font-semibold ${shellStyles.labelColor}`}>
                  Deliver to:
                </div>
                <div className={`font-handwriting text-3xl sm:text-4xl font-bold tracking-wide drop-shadow-sm ${shellStyles.nameColor}`}>
                  {config.recipientName}
                </div>
                <div className={`font-casual text-base font-medium ${shellStyles.subColor}`}>
                  "{config.recipientNickname}"
                </div>
                <div className={`text-[10px] font-mono mt-1 tracking-wider ${shellStyles.labelColor}`}>
                  FROM: {config.senderName.toUpperCase()} WITH ALL MY HEART
                </div>
              </div>

              {/* Crease / Filigree lines */}
              {entranceStyle !== 'velvet-box' && (
                <div className="absolute inset-0 pointer-events-none opacity-30">
                  <svg className="w-full h-full" viewBox="0 0 360 260" preserveAspectRatio="none">
                    <path d="M0,0 L180,130 L360,0" fill="none" stroke={shellStyles.crease} strokeWidth="1.5" />
                    <path d="M0,260 L140,110" fill="none" stroke={shellStyles.crease} strokeWidth="1" />
                    <path d="M360,260 L220,110" fill="none" stroke={shellStyles.crease} strokeWidth="1" />
                  </svg>
                </div>
              )}

              {/* Lifting Flap / Velvet Lid */}
              <AnimatePresence>
                {!hasCrackedSeal && (
                  <motion.div
                    exit={{ rotateX: 180, opacity: 0, transition: { duration: 0.65 } }}
                    className={`absolute top-0 left-0 right-0 h-[132px] bg-gradient-to-b ${shellStyles.flap} border-b origin-top shadow-md`}
                    style={
                      entranceStyle === 'velvet-box'
                        ? undefined
                        : { clipPath: 'polygon(0% 0%, 100% 0%, 50% 100%)' }
                    }
                  />
                )}
              </AnimatePresence>

              {/* Emerging Letter & Live 6s Intro Music Card */}
              {isOpening && (
                <motion.div
                  initial={{ y: 80, opacity: 0, scale: 0.8 }}
                  animate={{ y: -62, opacity: 1, scale: 1 }}
                  transition={{ duration: 0.8, delay: 0.2 }}
                  className={`absolute inset-x-3 top-3 bottom-3 ${themeStyles.letterPaperBg} rounded-xl shadow-2xl p-4 border ${themeStyles.letterPaperBorder} flex flex-col items-center justify-center text-center z-20`}
                >
                  <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r ${themeStyles.accentBtnGradient} text-white text-[11px] font-bold shadow-xs animate-pulse mb-2`}>
                    <Music className="w-3.5 h-3.5 animate-bounce" />
                    <span>Intro Melody Playing ({secondsRemaining}s)</span>
                  </div>

                  <h3 className={`${themeStyles.displayFontClass} ${themeStyles.letterTitleColor} font-bold text-lg sm:text-xl leading-tight`}>
                    {config.occasionHeadlinePrefix || 'Happy Birthday,'} {config.recipientName}! ✨
                  </h3>
                  <p className={`text-xs ${themeStyles.cardMutedColor} ${themeStyles.bodyFontClass} mt-1`}>
                    Playing {Math.round(config.introMusicDuration || 6)}-second sweet melody, then background music starts ✨
                  </p>

                  <div className="flex items-center gap-1 mt-2.5 h-4">
                    <span className="w-1 bg-rose-500 rounded-full animate-[pulse_0.6s_ease-in-out_infinite] h-3" />
                    <span className="w-1 bg-amber-400 rounded-full animate-[pulse_0.4s_ease-in-out_infinite_0.1s] h-4" />
                    <span className="w-1 bg-fuchsia-400 rounded-full animate-[pulse_0.8s_ease-in-out_infinite_0.2s] h-2.5" />
                    <span className="w-1 bg-emerald-400 rounded-full animate-[pulse_0.5s_ease-in-out_infinite_0.3s] h-4" />
                    <span className="w-1 bg-cyan-400 rounded-full animate-[pulse_0.7s_ease-in-out_infinite_0.15s] h-3" />
                  </div>

                  <button
                    type="button"
                    onClick={handleDirectEnter}
                    className={`mt-3 text-[11px] ${themeStyles.letterSignatureColor} font-semibold underline inline-flex items-center gap-1 cursor-pointer`}
                  >
                    <span>Enter Directly Now</span>
                    <FastForward className="w-3 h-3" />
                  </button>
                </motion.div>
              )}
            </div>

            {/* Interactive Seal / Clasp */}
            <AnimatePresence>
              {!hasCrackedSeal && (
                <motion.button
                  id="open-envelope-wax-seal"
                  onClick={handleOpenEnvelope}
                  whileHover={{ scale: 1.12 }}
                  whileTap={{ scale: 0.92 }}
                  exit={{ scale: 0, opacity: 0, rotate: 45 }}
                  className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 cursor-pointer group focus:outline-none"
                >
                  <div
                    className={`relative w-18 h-18 sm:w-20 sm:h-20 rounded-full bg-gradient-to-br ${shellStyles.sealBg} p-1 shadow-[0_10px_25px_rgba(0,0,0,0.45)] border-2 flex items-center justify-center transition-all`}
                  >
                    <div
                      className={`w-full h-full rounded-full border border-white/30 flex flex-col items-center justify-center bg-radial ${shellStyles.sealInner} shadow-inner`}
                    >
                      {entranceStyle === 'royal-gold-envelope' ? (
                        <Crown className="w-7 h-7 text-amber-100 drop-shadow-md" />
                      ) : entranceStyle === 'floral-ribbon' ? (
                        <Flower2 className="w-7 h-7 text-pink-100 drop-shadow-md" />
                      ) : entranceStyle === 'velvet-box' ? (
                        <Gem className="w-7 h-7 text-amber-200 drop-shadow-md" />
                      ) : (
                        <Heart className="w-7 h-7 text-rose-100 fill-rose-200 drop-shadow-md group-hover:scale-110 transition-transform" />
                      )}
                      <span className="text-[9px] font-bold text-white tracking-wider uppercase font-serif-romantic mt-0.5">
                        {entranceStyle === 'velvet-box' ? 'OPEN' : 'SEAL'}
                      </span>
                    </div>

                    <span className="absolute -inset-1 rounded-full border-2 border-white/40 animate-ping opacity-60 pointer-events-none" />
                  </div>
                </motion.button>
              )}
            </AnimatePresence>
          </motion.div>

          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              id="envelope-open-button"
              onClick={handleOpenEnvelope}
              disabled={isOpening}
              className={`inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-gradient-to-r ${themeStyles.accentBtnGradient} hover:brightness-110 text-white font-semibold text-sm sm:text-base shadow-xl transition-all hover:scale-105 active:scale-95 disabled:opacity-50 cursor-pointer min-h-[44px]`}
            >
              <Heart className="w-4 h-4 fill-white animate-pulse" />
              <span>
                {isOpening
                  ? `Playing Intro Song (${secondsRemaining}s)...`
                  : `Open ${config.occasionTitle || 'Birthday Surprise'} ✨`}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {onOpenCustomizer && !readOnlyRecipient && (
              <button
                type="button"
                onClick={onOpenCustomizer}
                className={`px-4 py-2 text-xs font-semibold rounded-full border transition-colors cursor-pointer min-h-[40px] ${themeStyles.badgeBg} ${themeStyles.badgeBorder} ${themeStyles.badgeText}`}
              >
                Customization Studio
              </button>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  );
}

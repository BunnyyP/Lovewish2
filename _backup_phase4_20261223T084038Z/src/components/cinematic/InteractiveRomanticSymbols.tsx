import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CanonicalOccasionSlug } from '../../types';
import { sound } from '../../utils/audio';

export interface InteractiveRomanticSymbolsProps {
  category: CanonicalOccasionSlug;
  recipientName?: string;
  senderName?: string;
  enabled?: boolean;
  className?: string;
}

type SymbolId = 'heart' | 'rose' | 'butterfly' | 'star' | 'infinity' | 'emblem';

const WHISPERS: Record<CanonicalOccasionSlug, Record<SymbolId, string>> = {
  birthday: {
    heart: 'A joyful heart beating with birthday love for {recipient}.',
    rose: 'May every petal bring brightness to your year ahead.',
    butterfly: 'Wishes taking flight like sunlit butterflies.',
    star: 'Make a birthday wish under this golden sparkle.',
    infinity: 'Boundless laughter and cherished memories together.',
    emblem: 'A ribboned celebration charm sealed by {sender}.',
  },
  valentine: {
    heart: 'Every heartbeat whispers your name, {recipient}.',
    rose: 'Petals blooming softly for my forever Valentine.',
    butterfly: 'Gentle butterflies that flutter whenever you smile.',
    star: 'You outshine every star in my evening sky.',
    infinity: 'Always and endlessly yours — {sender}.',
    emblem: 'A wax-sealed love letter written from the heart.',
  },
  'marriage-anniversary': {
    heart: 'Two hearts keeping steady time across every season.',
    rose: 'Timeless grace blossoming stronger year after year.',
    butterfly: 'Sweet moments drifting softly through our story.',
    star: 'Our guiding light from the first hello to forever.',
    infinity: 'An unbroken circle of devotion between {sender} & {recipient}.',
    emblem: 'Twin champagne bands intertwined for eternity.',
  },
  proposal: {
    heart: 'My heart has already chosen yours, {recipient}.',
    rose: 'Moonlit petals opening to our brightest chapter.',
    butterfly: 'Hopeful wings lifting us toward forever.',
    star: 'Shoot a wish across the midnight constellations.',
    infinity: 'One lifetime, one promise, endless tomorrows.',
    emblem: 'A starlight ring holding a timeless question from {sender}.',
  },
};

export const InteractiveRomanticSymbols: React.FC<InteractiveRomanticSymbolsProps> = ({
  category,
  recipientName = 'My Love',
  senderName = 'Me',
  enabled = true,
  className = '',
}) => {
  const [activeNote, setActiveNote] = useState<string | null>(null);
  const [heartBeatCount, setHeartBeatCount] = useState(0);
  const [roseBloomed, setRoseBloomed] = useState(false);
  const [butterflyFlying, setButterflyFlying] = useState(false);
  const [starBurstCount, setStarBurstCount] = useState(0);
  const [infinityGlow, setInfinityGlow] = useState(false);
  const [emblemSpinCount, setEmblemSpinCount] = useState(0);

  if (!enabled) return null;

  const isDark = category === 'proposal';
  const shellClass = isDark
    ? 'bg-[#0D1328]/82 border-amber-300/25 text-amber-50 shadow-[0_18px_46px_rgba(0,0,0,0.45)]'
    : category === 'marriage-anniversary'
    ? 'bg-[#FFFDF9]/92 border-[#E2D6BE] text-stone-800 shadow-[0_14px_38px_rgba(120,90,40,0.10)]'
    : category === 'birthday'
    ? 'bg-[#FFFDF9]/92 border-rose-200 text-rose-950 shadow-[0_14px_38px_rgba(225,29,72,0.09)]'
    : 'bg-[#FFFCF9]/92 border-rose-200/80 text-stone-800 shadow-[0_14px_38px_rgba(136,19,55,0.09)]';

  const tileClass = isDark
    ? 'bg-white/6 hover:bg-amber-400/12 border-amber-300/20 text-amber-100'
    : 'bg-white/85 hover:bg-rose-50/70 border-stone-200/80 text-stone-800';

  const mutedTextClass = isDark ? 'text-amber-200/75' : 'text-stone-600';

  const formatNote = (id: SymbolId) => {
    const raw = WHISPERS[category]?.[id] || WHISPERS.valentine[id];
    return raw
      .replace(/\{recipient\}/g, recipientName || 'My Love')
      .replace(/\{sender\}/g, senderName || 'Me');
  };

  const handleHeart = () => {
    sound.playSparkleChime();
    setHeartBeatCount((c) => c + 1);
    setActiveNote(formatNote('heart'));
  };

  const handleRose = () => {
    sound.playPetalRustle();
    setRoseBloomed((prev) => !prev);
    setActiveNote(formatNote('rose'));
  };

  const handleButterfly = () => {
    sound.playButterflyFlutter();
    setButterflyFlying(true);
    setActiveNote(formatNote('butterfly'));
    window.setTimeout(() => setButterflyFlying(false), 1250);
  };

  const handleStar = () => {
    sound.playStarBurst();
    setStarBurstCount((c) => c + 1);
    setActiveNote(formatNote('star'));
  };

  const handleInfinity = () => {
    sound.playSparkleChime();
    setInfinityGlow(true);
    setActiveNote(formatNote('infinity'));
    window.setTimeout(() => setInfinityGlow(false), 1100);
  };

  const handleEmblem = () => {
    sound.playCelebrationPop();
    setEmblemSpinCount((c) => c + 1);
    setActiveNote(formatNote('emblem'));
  };

  const emblemLabel =
    category === 'marriage-anniversary'
      ? 'Wedding Rings'
      : category === 'proposal'
      ? 'Promise Ring'
      : category === 'valentine'
      ? 'Sealed Letter'
      : 'Celebration Charm';

  return (
    <section
      aria-label="Interactive Romantic Symbols"
      className={`relative z-30 mx-auto max-w-3xl rounded-2xl border backdrop-blur-md px-3 py-3.5 sm:px-6 sm:py-6 mb-2 transition-colors ${shellClass} ${className}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 mb-3 sm:mb-4">
        <div>
          <p
            className={`text-[10.5px] sm:text-[11px] uppercase tracking-[0.2em] font-semibold ${
              isDark ? 'text-amber-300' : category === 'marriage-anniversary' ? 'text-amber-800' : 'text-rose-700'
            }`}
          >
            Touch to awaken
          </p>
          <h3 className="font-serif text-base sm:text-xl font-medium">
            Interactive Keepsake Symbols
          </h3>
        </div>
        <p className={`text-[11px] sm:text-xs ${mutedTextClass}`}>
          Tap any symbol to release its motion & whisper
        </p>
      </div>

      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 sm:gap-3">
        {/* 1. Beating Heart */}
        <button
          type="button"
          onClick={handleHeart}
          aria-label="Activate beating heart symbol"
          className={`group relative flex flex-col items-center justify-center min-h-[68px] sm:min-h-[78px] rounded-xl border p-2 sm:p-2.5 transition-all cursor-pointer active:scale-95 ${tileClass}`}
        >
          <motion.div
            key={heartBeatCount}
            animate={heartBeatCount > 0 ? { scale: [1, 1.38, 0.96, 1.24, 1] } : undefined}
            transition={{ duration: 0.7 }}
            className="lw-heartbeat-glow relative"
          >
            <svg viewBox="0 0 32 32" className="w-8 h-8 text-rose-500 drop-shadow-sm" fill="currentColor">
              <path d="M16 28.4l-2-1.8C6.9 20.1 2.2 15.8 2.2 10.6 2.2 6.3 5.5 3 9.8 3c2.4 0 4.7 1.1 6.2 2.9C17.5 4.1 19.8 3 22.2 3c4.3 0 7.6 3.3 7.6 7.6 0 5.2-4.7 9.5-11.8 16l-2 1.8z" />
            </svg>
          </motion.div>
          <span className="mt-1 text-[10.5px] sm:text-[11px] font-medium leading-tight text-center">Heartbeat</span>
        </button>

        {/* 2. Blooming Rose */}
        <button
          type="button"
          onClick={handleRose}
          aria-label="Bloom romantic rose and scatter petals"
          className={`group relative flex flex-col items-center justify-center min-h-[68px] sm:min-h-[78px] rounded-xl border p-2 sm:p-2.5 transition-all cursor-pointer active:scale-95 overflow-hidden ${tileClass}`}
        >
          <motion.div
            animate={{ scale: roseBloomed ? 1.16 : 1, rotate: roseBloomed ? 8 : 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 16 }}
            className="relative"
          >
            <svg viewBox="0 0 36 36" className="w-8 h-8">
              <circle cx="18" cy="16" r={roseBloomed ? '11' : '8.5'} fill="#e11d48" opacity="0.26" />
              <path
                d="M18 7c-4.4 0-7.5 3.1-7.5 7 0 4.4 3.4 7.7 7.5 7.7s7.5-3.3 7.5-7.7c0-3.9-3.1-7-7.5-7z"
                fill="#be123c"
              />
              <path
                d="M18 9.2c-2.6 0-4.6 1.8-4.6 4.4 0 2.5 2 4.6 4.6 4.6s4.6-2.1 4.6-4.6c0-2.6-2-4.4-4.6-4.4z"
                fill="#f43f5e"
              />
              <path d="M18 21.5v9.5" stroke="#15803d" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M18 26c3-1.8 5.2-1.2 5.8.6-1.8 1.5-4.1 1.3-5.8-.6z" fill="#16a34a" />
            </svg>
          </motion.div>
          <span className="mt-1 text-[10.5px] sm:text-[11px] font-medium leading-tight text-center">
            {roseBloomed ? 'Bloomed' : 'Rose Bloom'}
          </span>
        </button>

        {/* 3. Flying Butterfly */}
        <button
          type="button"
          onClick={handleButterfly}
          aria-label="Send butterfly into gentle flight"
          className={`group relative flex flex-col items-center justify-center min-h-[68px] sm:min-h-[78px] rounded-xl border p-2 sm:p-2.5 transition-all cursor-pointer active:scale-95 ${tileClass}`}
        >
          <motion.div
            animate={
              butterflyFlying
                ? {
                    y: [0, -24, -34, -14, 0],
                    x: [0, 12, -10, 6, 0],
                    rotate: [0, 12, -10, 6, 0],
                    scale: [1, 1.2, 1.15, 1.05, 1],
                  }
                : { y: 0, x: 0, rotate: 0, scale: 1 }
            }
            transition={{ duration: 1.2, ease: 'easeInOut' }}
          >
            <svg viewBox="0 0 36 36" className="w-8 h-8 lw-wing-flutter">
              <path
                d="M17.5 17C12 8 4 8.5 4.5 15.5c.4 4.2 5.5 6.1 12.6 4.2"
                fill={isDark ? '#c4b5fd' : '#f472b6'}
                opacity="0.88"
              />
              <path
                d="M18.5 17C24 8 32 8.5 31.5 15.5c-.4 4.2-5.5 6.1-12.6 4.2"
                fill={isDark ? '#fcd34d' : '#fb7185'}
                opacity="0.92"
              />
              <path d="M17.2 20.2c-4.8 1.5-8 5.2-6.2 8.1 1.6 2.5 5.4.5 6.5-5" fill="#ec4899" opacity="0.72" />
              <path d="M18.8 20.2c4.8 1.5 8 5.2 6.2 8.1-1.6 2.5-5.4.5-6.5-5" fill="#f59e0b" opacity="0.72" />
              <line x1="18" y1="11" x2="18" y2="27" stroke={isDark ? '#fef3c7' : '#701a75'} strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </motion.div>
          <span className="mt-1 text-[10.5px] sm:text-[11px] font-medium leading-tight text-center">Butterfly</span>
        </button>

        {/* 4. Wishing / Shooting Star */}
        <button
          type="button"
          onClick={handleStar}
          aria-label="Send wishing star burst"
          className={`group relative flex flex-col items-center justify-center min-h-[68px] sm:min-h-[78px] rounded-xl border p-2 sm:p-2.5 transition-all cursor-pointer active:scale-95 ${tileClass}`}
        >
          <motion.div
            key={starBurstCount}
            animate={starBurstCount > 0 ? { rotate: [0, 180], scale: [1, 1.32, 1] } : undefined}
            transition={{ duration: 0.7 }}
          >
            <svg viewBox="0 0 36 36" className="w-8 h-8 text-amber-400 drop-shadow-sm" fill="currentColor">
              <path d="M18 3l3.6 10.4L32 17l-10.4 3.6L18 31l-3.6-10.4L4 17l10.4-3.6L18 3z" />
            </svg>
          </motion.div>
          <span className="mt-1 text-[10.5px] sm:text-[11px] font-medium leading-tight text-center">Wishing Star</span>
        </button>

        {/* 5. Glowing Infinity Loop */}
        <button
          type="button"
          onClick={handleInfinity}
          aria-label="Pulse glowing infinity eternity symbol"
          className={`group relative flex flex-col items-center justify-center min-h-[68px] sm:min-h-[78px] rounded-xl border p-2 sm:p-2.5 transition-all cursor-pointer active:scale-95 ${tileClass}`}
        >
          <motion.div
            animate={infinityGlow ? { scale: [1, 1.2, 1] } : undefined}
            transition={{ duration: 0.7 }}
          >
            <svg viewBox="0 0 42 24" className="w-9 h-7" fill="none">
              <path
                d="M11 6c-3.8 0-6.5 2.6-6.5 6s2.7 6 6.5 6c4.5 0 7.5-4.5 10-6 2.5-1.5 5.5-6 10-6 3.8 0 6.5 2.6 6.5 6s-2.7 6-6.5 6c-4.5 0-7.5-4.5-10-6-2.5-1.5-5.5-6-10-6z"
                stroke={isDark ? '#fcd34d' : '#b45309'}
                strokeWidth="2.6"
                strokeLinecap="round"
              />
            </svg>
          </motion.div>
          <span className="mt-1 text-[10.5px] sm:text-[11px] font-medium leading-tight text-center">Forever</span>
        </button>

        {/* 6. Category Heirloom Emblem */}
        <button
          type="button"
          onClick={handleEmblem}
          aria-label={`Activate ${emblemLabel} symbol`}
          className={`group relative flex flex-col items-center justify-center min-h-[68px] sm:min-h-[78px] rounded-xl border p-2 sm:p-2.5 transition-all cursor-pointer active:scale-95 ${tileClass}`}
        >
          <motion.div
            key={emblemSpinCount}
            animate={emblemSpinCount > 0 ? { rotateY: [0, 360], scale: [1, 1.15, 1] } : undefined}
            transition={{ duration: 0.85 }}
            className="lw-ring-spin"
          >
            {category === 'marriage-anniversary' && (
              <svg viewBox="0 0 38 30" className="w-8 h-8" fill="none">
                <circle cx="14" cy="16" r="8" stroke="#d4af37" strokeWidth="2.6" />
                <circle cx="24" cy="16" r="8" stroke="#b45309" strokeWidth="2.6" />
                <path d="M19 6l1.2 2.4L22.6 9.6l-2.4 1.2L19 13.2l-1.2-2.4-2.4-1.2 2.4-1.2L19 6z" fill="#f59e0b" />
              </svg>
            )}
            {category === 'proposal' && (
              <svg viewBox="0 0 36 36" className="w-8 h-8" fill="none">
                <circle cx="18" cy="21" r="8.5" stroke="#fcd34d" strokeWidth="2.4" />
                <polygon points="18,4 24,10 18,14 12,10" fill="#bae6fd" stroke="#fef08a" strokeWidth="1.4" />
              </svg>
            )}
            {category === 'valentine' && (
              <svg viewBox="0 0 36 36" className="w-8 h-8" fill="none">
                <rect x="5" y="9" width="26" height="18" rx="3" fill="#fff1f2" stroke="#be123c" strokeWidth="1.8" />
                <path d="M6 10l12 9 12-9" stroke="#be123c" strokeWidth="1.8" strokeLinecap="round" />
                <circle cx="18" cy="19" r="3.2" fill="#9f1239" />
              </svg>
            )}
            {category === 'birthday' && (
              <svg viewBox="0 0 36 36" className="w-8 h-8" fill="none">
                <rect x="7" y="14" width="22" height="15" rx="2.5" fill="#fda4af" stroke="#be123c" strokeWidth="1.7" />
                <rect x="5.5" y="10" width="25" height="5" rx="1.5" fill="#fb7185" stroke="#be123c" strokeWidth="1.7" />
                <line x1="18" y1="10" x2="18" y2="29" stroke="#fef08a" strokeWidth="2.6" />
              </svg>
            )}
          </motion.div>
          <span className="mt-1 text-[10.5px] sm:text-[11px] font-medium leading-tight text-center">{emblemLabel}</span>
        </button>
      </div>

      {/* Whisper Toast Area */}
      <AnimatePresence mode="wait">
        {activeNote && (
          <motion.div
            key={activeNote}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.3 }}
            className={`mt-4 rounded-xl px-4 py-2.5 text-center font-serif italic text-sm sm:text-base border ${
              isDark
                ? 'bg-amber-400/10 border-amber-300/25 text-amber-100'
                : 'bg-rose-50/75 border-rose-200/70 text-stone-800'
            }`}
          >
            “{activeNote}”
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};

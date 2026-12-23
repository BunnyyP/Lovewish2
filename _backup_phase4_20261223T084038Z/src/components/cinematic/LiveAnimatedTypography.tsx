import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { sound } from '../../utils/audio';

export type TypographyAnimationStyle =
  | 'calligraphy'
  | 'gradient-sweep'
  | 'particle-assemble'
  | 'wave'
  | 'cinematic';

export type TypographyTone =
  | 'rose-gold'
  | 'burgundy-gold'
  | 'champagne-gold'
  | 'starlight-gold'
  | 'sunset-coral'
  | 'emerald-gold'
  | 'celestial-violet';

interface BurstHeart {
  id: number;
  dx: number;
  dy: number;
  scale: number;
  rotate: number;
}

const TONE_GRADIENTS: Record<TypographyTone, string> = {
  'rose-gold': 'linear-gradient(115deg, #db2777 0%, #f43f5e 32%, #f59e0b 65%, #e11d48 100%)',
  'burgundy-gold': 'linear-gradient(115deg, #881337 0%, #be123c 35%, #b45309 65%, #881337 100%)',
  'champagne-gold': 'linear-gradient(115deg, #92400e 0%, #d97706 38%, #f59e0b 65%, #78350f 100%)',
  'starlight-gold': 'linear-gradient(115deg, #fef08a 0%, #f2d29b 35%, #f9a8d4 68%, #c4b5fd 100%)',
  'sunset-coral': 'linear-gradient(115deg, #ff2e63 0%, #f97316 36%, #f59e0b 68%, #ec4899 100%)',
  'emerald-gold': 'linear-gradient(115deg, #065f46 0%, #0d9488 38%, #d97706 70%, #047857 100%)',
  'celestial-violet': 'linear-gradient(115deg, #e879f9 0%, #a78bfa 38%, #fde047 72%, #38bdf8 100%)',
};

const TONE_SOLID: Record<TypographyTone, string> = {
  'rose-gold': 'text-rose-600',
  'burgundy-gold': 'text-rose-900',
  'champagne-gold': 'text-amber-800',
  'starlight-gold': 'text-amber-200',
  'sunset-coral': 'text-orange-600',
  'emerald-gold': 'text-emerald-800',
  'celestial-violet': 'text-violet-300',
};

export interface AnimatedRecipientNameProps {
  name: string;
  styleMode?: TypographyAnimationStyle;
  tone?: TypographyTone;
  className?: string;
  interactive?: boolean;
}

export const AnimatedRecipientName: React.FC<AnimatedRecipientNameProps> = ({
  name,
  styleMode = 'gradient-sweep',
  tone = 'rose-gold',
  className = '',
  interactive = true,
}) => {
  const [burstHearts, setBurstHearts] = useState<BurstHeart[]>([]);
  const [hovered, setHovered] = useState(false);

  const chars = Array.from(name || '');

  const triggerHeartOrbit = (e?: React.MouseEvent | React.KeyboardEvent) => {
    if (!interactive) return;
    if (e && 'stopPropagation' in e) e.stopPropagation();
    sound.playSparkleChime();
    const next: BurstHeart[] = Array.from({ length: 7 }).map((_, i) => {
      const angle = (i / 7) * Math.PI * 2;
      return {
        id: Date.now() + i,
        dx: Math.cos(angle) * (28 + (i % 3) * 14),
        dy: Math.sin(angle) * 20 - 26,
        scale: 0.75 + (i % 3) * 0.2,
        rotate: (i % 2 === 0 ? 1 : -1) * (12 + i * 5),
      };
    });
    setBurstHearts(next);
    window.setTimeout(() => setBurstHearts([]), 1050);
  };

  const renderContent = () => {
    if (styleMode === 'wave') {
      return (
        <span className={`inline-flex flex-wrap items-baseline justify-center ${TONE_SOLID[tone]}`}>
          {chars.map((ch, idx) => (
            <span
              key={`${idx}-${ch}`}
              className="lw-letter-wave"
              style={{ animationDelay: `${(idx % 10) * 0.08}s` }}
            >
              {ch === ' ' ? '\u00A0' : ch}
            </span>
          ))}
        </span>
      );
    }

    if (styleMode === 'particle-assemble') {
      return (
        <span className={`inline-flex flex-wrap items-baseline justify-center ${TONE_SOLID[tone]}`}>
          {chars.map((ch, idx) => (
            <motion.span
              key={`${idx}-${ch}`}
              initial={{ opacity: 0, y: idx % 2 === 0 ? -14 : 14, filter: 'blur(6px)', scale: 0.8 }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)', scale: 1 }}
              transition={{ duration: 0.55, delay: Math.min(idx * 0.045, 0.9), ease: [0.22, 1, 0.36, 1] }}
              className="inline-block"
            >
              {ch === ' ' ? '\u00A0' : ch}
            </motion.span>
          ))}
        </span>
      );
    }

    if (styleMode === 'calligraphy') {
      return (
        <span
          className="lw-calligraphy-reveal lw-gradient-sweep inline-block"
          style={{ backgroundImage: TONE_GRADIENTS[tone] }}
        >
          {name}
        </span>
      );
    }

    if (styleMode === 'cinematic') {
      return (
        <motion.span
          initial={{ opacity: 0, letterSpacing: '0.09em', filter: 'blur(4px)' }}
          animate={{ opacity: 1, letterSpacing: '0em', filter: 'blur(0px)' }}
          transition={{ duration: 1.05, ease: [0.22, 1, 0.36, 1] }}
          className="lw-breath-glow lw-gradient-sweep inline-block"
          style={{ backgroundImage: TONE_GRADIENTS[tone] }}
        >
          {name}
        </motion.span>
      );
    }

    // Default: gradient-sweep
    return (
      <span
        className="lw-gradient-sweep lw-breath-glow inline-block"
        style={{ backgroundImage: TONE_GRADIENTS[tone] }}
      >
        {name}
      </span>
    );
  };

  return (
    <span
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      title={interactive ? 'Tap for a romantic sparkle' : undefined}
      onClick={triggerHeartOrbit}
      onKeyDown={(e) => {
        if (interactive && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          triggerHeartOrbit(e);
        }
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`relative inline-block ${
        interactive ? 'cursor-pointer select-none focus:outline-none' : ''
      } ${className}`}
    >
      {renderContent()}

      {/* Gentle shimmer stars on hover */}
      {interactive && hovered && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-2 -right-3 text-amber-400 text-xs animate-pulse"
        >
          ✦
        </span>
      )}

      {/* Orbiting heart burst on click/tap */}
      {burstHearts.map((b) => (
        <motion.svg
          key={b.id}
          viewBox="0 0 24 24"
          aria-hidden="true"
          initial={{ opacity: 1, x: 0, y: 0, scale: 0.4, rotate: 0 }}
          animate={{ opacity: 0, x: b.dx, y: b.dy, scale: b.scale, rotate: b.rotate }}
          transition={{ duration: 0.95, ease: 'easeOut' }}
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 text-rose-500 drop-shadow-sm z-30"
          fill="currentColor"
        >
          <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
        </motion.svg>
      ))}
    </span>
  );
};

export interface CinematicRevealTextProps {
  text: string;
  mode?: 'typewriter' | 'word-by-word' | 'fade-blur';
  className?: string;
  delayMs?: number;
}

export const CinematicRevealText: React.FC<CinematicRevealTextProps> = ({
  text,
  mode = 'word-by-word',
  className = '',
  delayMs = 0,
}) => {
  const [typedCount, setTypedCount] = useState(mode === 'typewriter' ? 0 : text.length);

  useEffect(() => {
    if (mode !== 'typewriter') return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setTypedCount(text.length);
      return;
    }
    setTypedCount(0);
    let intervalId = 0;
    const startTimer = window.setTimeout(() => {
      intervalId = window.setInterval(() => {
        setTypedCount((prev) => {
          if (prev >= text.length) {
            window.clearInterval(intervalId);
            return prev;
          }
          return prev + 1;
        });
      }, 24);
    }, delayMs);

    return () => {
      window.clearTimeout(startTimer);
      if (intervalId) window.clearInterval(intervalId);
    };
  }, [text, mode, delayMs]);

  if (mode === 'typewriter') {
    return (
      <span className={className}>
        {text.slice(0, typedCount)}
        {typedCount < text.length && (
          <span aria-hidden="true" className="inline-block w-[2px] h-[0.95em] bg-current ml-0.5 align-middle animate-pulse" />
        )}
      </span>
    );
  }

  if (mode === 'word-by-word') {
    const words = text.split(' ');
    return (
      <span className={className}>
        {words.map((word, idx) => (
          <motion.span
            key={`${idx}-${word}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: delayMs / 1000 + Math.min(idx * 0.04, 0.8), ease: 'easeOut' }}
            className="inline-block mr-[0.26em]"
          >
            {word}
          </motion.span>
        ))}
      </span>
    );
  }

  return (
    <motion.span
      initial={{ opacity: 0, filter: 'blur(6px)', y: 6 }}
      animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }}
      transition={{ duration: 0.8, delay: delayMs / 1000, ease: [0.22, 1, 0.36, 1] }}
      className={`inline-block ${className}`}
    >
      {text}
    </motion.span>
  );
};

export interface SceneTransitionStageProps {
  mode?: 'fade-blur' | 'zoom-reveal' | 'petal-veil' | 'light-burst';
  children: React.ReactNode;
  className?: string;
}

export const SceneTransitionStage: React.FC<SceneTransitionStageProps> = ({
  mode = 'fade-blur',
  children,
  className = '',
}) => {
  const initialMap = {
    'fade-blur': { opacity: 0, filter: 'blur(8px)', y: 12 },
    'zoom-reveal': { opacity: 0, scale: 0.96, filter: 'blur(6px)' },
    'petal-veil': { opacity: 0, y: 18, scale: 0.985 },
    'light-burst': { opacity: 0, scale: 1.03, filter: 'brightness(1.2) blur(6px)' },
  };

  return (
    <motion.div
      initial={initialMap[mode]}
      animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px) brightness(1)' }}
      transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

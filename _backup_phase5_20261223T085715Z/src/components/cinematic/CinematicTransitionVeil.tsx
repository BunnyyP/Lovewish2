import { motion } from 'motion/react';
import { CinematicTransitionPreset } from './cinematicTransitions';

interface CinematicTransitionVeilProps {
  preset: CinematicTransitionPreset;
  direction: 1 | -1;
  isDark: boolean;
}

const PORTAL_MOTES = [
  { x: '-26vw', y: '-18vh', size: 6, delay: 0.04 },
  { x: '24vw', y: '-22vh', size: 5, delay: 0.08 },
  { x: '-30vw', y: '16vh', size: 5, delay: 0.1 },
  { x: '28vw', y: '18vh', size: 7, delay: 0.06 },
  { x: '0vw', y: '-30vh', size: 4, delay: 0.12 },
  { x: '8vw', y: '28vh', size: 5, delay: 0.14 },
];

const PETAL_SLOTS = [
  { top: '14%', left: '12%', rot: 24, size: 'text-xl', delay: 0.0 },
  { top: '28%', left: '78%', rot: -32, size: 'text-2xl', delay: 0.05 },
  { top: '52%', left: '22%', rot: 18, size: 'text-lg', delay: 0.09 },
  { top: '64%', left: '72%', rot: -20, size: 'text-2xl', delay: 0.04 },
  { top: '78%', left: '38%', rot: 36, size: 'text-xl', delay: 0.08 },
  { top: '38%', left: '48%', rot: -12, size: 'text-lg', delay: 0.02 },
];

const STAR_MOTES = [
  { top: '18%', left: '20%', size: 6, delay: 0.02 },
  { top: '24%', left: '74%', size: 8, delay: 0.07 },
  { top: '42%', left: '34%', size: 5, delay: 0.04 },
  { top: '46%', left: '66%', size: 7, delay: 0.1 },
  { top: '62%', left: '18%', size: 6, delay: 0.08 },
  { top: '68%', left: '80%', size: 8, delay: 0.03 },
  { top: '76%', left: '48%', size: 5, delay: 0.11 },
  { top: '30%', left: '52%', size: 6, delay: 0.06 },
];

/**
 * Lightweight GPU-composited per-style transition overlay rendered briefly
 * during scene handoffs. Strictly capped to <= 8 animated nodes for smooth
 * 60fps performance on mid-range Android devices.
 */
export function CinematicTransitionVeil({
  preset,
  direction,
  isDark,
}: CinematicTransitionVeilProps) {
  const duration = Math.max(0.7, preset.durationSec);
  const accentColor = isDark ? 'rgba(253, 230, 138, 0.72)' : 'rgba(225, 29, 72, 0.55)';
  const ringBorder = isDark ? 'border-amber-200/50' : 'border-rose-400/50';

  return (
    <motion.div
      aria-hidden="true"
      initial={{ opacity: 0 }}
      animate={{ opacity: [0, 1, 0] }}
      exit={{ opacity: 0 }}
      transition={{ duration, ease: 'easeOut' }}
      className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
    >
      {/* Subtle full-frame atmospheric wash */}
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: [0, 0.85, 0], scale: [0.96, 1.03, 1.08] }}
        transition={{ duration, ease: 'easeOut' }}
        className="absolute inset-0"
        style={{ background: preset.veilGradient }}
      />

      {preset.style === 'magical-portal' && (
        <div className="absolute inset-0 flex items-center justify-center">
          <motion.div
            initial={{ scale: 0.25, opacity: 0 }}
            animate={{ scale: [0.25, 1.15, 1.85], opacity: [0, 0.75, 0] }}
            transition={{ duration, ease: [0.16, 1, 0.3, 1] }}
            className={`w-44 h-44 sm:w-64 sm:h-64 rounded-full border-2 ${ringBorder}`}
            style={{
              boxShadow: isDark
                ? '0 0 42px rgba(196,181,253,0.45), inset 0 0 28px rgba(167,139,250,0.3)'
                : '0 0 36px rgba(244,114,182,0.38)',
            }}
          />
          {PORTAL_MOTES.map((mote, i) => (
            <motion.span
              key={i}
              initial={{ opacity: 0, scale: 0.4, x: 0, y: 0 }}
              animate={{
                opacity: [0, 0.95, 0],
                scale: [0.4, 1.25, 0.3],
                x: mote.x,
                y: mote.y,
              }}
              transition={{ duration: duration * 0.92, delay: mote.delay, ease: 'easeOut' }}
              className="absolute rounded-full"
              style={{
                width: mote.size,
                height: mote.size,
                background: accentColor,
                boxShadow: `0 0 10px ${accentColor}`,
              }}
            />
          ))}
        </div>
      )}

      {preset.style === 'heart-petal-drift' &&
        PETAL_SLOTS.map((p, i) => (
          <motion.span
            key={i}
            initial={{
              opacity: 0,
              x: direction * -54,
              y: -24,
              rotate: p.rot - 25,
              scale: 0.7,
            }}
            animate={{
              opacity: [0, 0.78, 0],
              x: [direction * -54, direction * 18, direction * 78],
              y: [-24, 10, 42],
              rotate: [p.rot - 25, p.rot, p.rot + 35],
              scale: [0.7, 1.05, 0.85],
            }}
            transition={{ duration: duration * 0.95, delay: p.delay, ease: 'easeOut' }}
            className={`absolute select-none ${p.size} ${
              isDark ? 'text-rose-200/70' : 'text-rose-500/60'
            }`}
            style={{ top: p.top, left: p.left }}
          >
            {i % 2 === 0 ? '❀' : '♥'}
          </motion.span>
        ))}

      {preset.style === 'light-sweep' && (
        <motion.div
          initial={{ x: direction > 0 ? '-115%' : '115%', opacity: 0 }}
          animate={{
            x: direction > 0 ? ['-115%', '10%', '120%'] : ['115%', '-10%', '-120%'],
            opacity: [0, 0.85, 0],
          }}
          transition={{ duration: duration * 0.95, ease: [0.22, 1, 0.36, 1] }}
          className="absolute -inset-y-12 w-[55%] skew-x-[-18deg]"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, rgba(254,243,199,0.42) 48%, rgba(251,191,36,0.28) 54%, transparent 100%)',
          }}
        />
      )}

      {preset.style === 'page-turn' && (
        <motion.div
          initial={{ x: direction > 0 ? '100%' : '-100%', opacity: 0 }}
          animate={{
            x: direction > 0 ? ['100%', '0%', '-100%'] : ['-100%', '0%', '100%'],
            opacity: [0, 0.65, 0],
          }}
          transition={{ duration: duration * 0.95, ease: [0.25, 0.9, 0.28, 1] }}
          className="absolute inset-y-0 w-[34%]"
          style={{
            background:
              direction > 0
                ? 'linear-gradient(90deg, transparent, rgba(28,16,8,0.28) 45%, rgba(255,250,235,0.34) 55%, transparent)'
                : 'linear-gradient(270deg, transparent, rgba(28,16,8,0.28) 45%, rgba(255,250,235,0.34) 55%, transparent)',
          }}
        />
      )}

      {preset.style === 'envelope-3d' && (
        <motion.div
          initial={{ y: direction > 0 ? '-100%' : '100%', opacity: 0 }}
          animate={{
            y: direction > 0 ? ['-100%', '-15%', '-100%'] : ['100%', '15%', '100%'],
            opacity: [0, 0.72, 0],
          }}
          transition={{ duration: duration * 0.95, ease: [0.16, 1, 0.3, 1] }}
          className="absolute inset-x-0 h-[42%]"
          style={{
            top: direction > 0 ? 0 : undefined,
            bottom: direction > 0 ? undefined : 0,
            background:
              'linear-gradient(180deg, rgba(212,175,55,0.26) 0%, rgba(136,19,55,0.16) 55%, transparent 100%)',
          }}
        />
      )}

      {preset.style === 'particle-dissolve' &&
        STAR_MOTES.map((m, i) => (
          <motion.span
            key={i}
            initial={{ opacity: 0, scale: 0.2, y: 12 }}
            animate={{
              opacity: [0, 0.95, 0],
              scale: [0.2, 1.35, 0.2],
              y: [12, -10, -28],
            }}
            transition={{ duration: duration * 0.92, delay: m.delay, ease: 'easeOut' }}
            className="absolute rounded-full"
            style={{
              top: m.top,
              left: m.left,
              width: m.size,
              height: m.size,
              background: isDark ? '#FDE68A' : '#F43F5E',
              boxShadow: isDark
                ? '0 0 12px rgba(253,230,138,0.85)'
                : '0 0 10px rgba(244,63,94,0.55)',
            }}
          />
        ))}

      {preset.style === 'zoom-reveal' && (
        <div className="absolute inset-0 flex items-center justify-center">
          <motion.div
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: [0.4, 1.3, 1.9], opacity: [0, 0.55, 0] }}
            transition={{ duration, ease: [0.16, 1, 0.3, 1] }}
            className={`w-48 h-48 sm:w-72 sm:h-72 rounded-full border ${ringBorder}`}
          />
          <motion.div
            initial={{ scale: 0.2, opacity: 0 }}
            animate={{ scale: [0.2, 1.05, 1.45], opacity: [0, 0.45, 0] }}
            transition={{ duration: duration * 0.86, delay: 0.06, ease: 'easeOut' }}
            className={`absolute w-32 h-32 sm:w-48 sm:h-48 rounded-full border ${ringBorder}`}
          />
        </div>
      )}

      {preset.style === 'cinema-replace' && (
        <>
          <motion.div
            initial={{ scaleY: 0, opacity: 0 }}
            animate={{ scaleY: [0, 1, 0], opacity: [0, 0.9, 0] }}
            transition={{ duration: duration * 0.95, ease: [0.32, 0, 0.2, 1] }}
            style={{ transformOrigin: 'top center' }}
            className="absolute top-0 inset-x-0 h-[11%] bg-black/75"
          />
          <motion.div
            initial={{ scaleY: 0, opacity: 0 }}
            animate={{ scaleY: [0, 1, 0], opacity: [0, 0.9, 0] }}
            transition={{ duration: duration * 0.95, ease: [0.32, 0, 0.2, 1] }}
            style={{ transformOrigin: 'bottom center' }}
            className="absolute bottom-0 inset-x-0 h-[11%] bg-black/75"
          />
        </>
      )}

      {(preset.style === 'blur-focus' || preset.style === 'fade-depth') && (
        <div className="absolute inset-0 flex items-center justify-center">
          <motion.div
            initial={{ scale: 0.72, opacity: 0 }}
            animate={{ scale: [0.72, 1.15, 1.4], opacity: [0, 0.5, 0] }}
            transition={{ duration, ease: 'easeOut' }}
            className="w-60 h-60 sm:w-80 sm:h-80 rounded-full"
            style={{
              background: isDark
                ? 'radial-gradient(circle, rgba(255,255,255,0.22), transparent 68%)'
                : 'radial-gradient(circle, rgba(251,113,133,0.18), transparent 68%)',
            }}
          />
        </div>
      )}
    </motion.div>
  );
}

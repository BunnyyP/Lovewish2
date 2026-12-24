import { motion, useReducedMotion } from 'motion/react';
import { Sparkles } from 'lucide-react';

interface ProposalRingBox3DProps {
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  recipientName: string;
  outerGradient: string;
  borderClass: string;
  innerCushion: string;
  claspClass: string;
  boxLabel: string;
  children?: React.ReactNode;
}

export function ProposalRingBox3D({
  isOpen,
  onOpen,
  onClose,
  recipientName,
  outerGradient,
  borderClass,
  innerCushion,
  claspClass,
  boxLabel,
  children,
}: ProposalRingBox3DProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());

  return (
    <div className="relative flex flex-col items-center gap-4 w-full" data-story-no-swipe="true">
      {/* Overhead theatrical spotlight cone */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-[300px] sm:w-[420px] h-[280px] sm:h-[340px] blur-2xl transition-opacity duration-700 ${
          isOpen ? 'opacity-90' : 'opacity-35'
        }`}
        style={{
          background:
            'radial-gradient(ellipse at 50% 0%, rgba(242,210,155,0.45) 0%, rgba(196,181,253,0.18) 48%, transparent 78%)',
        }}
      />

      {/* 3D Hinged Velvet Box Stage */}
      <div
        className="relative w-full max-w-[300px] sm:max-w-[340px] flex flex-col items-center"
        style={{ perspective: '1200px' }}
      >
        {/* Hinged Lid */}
        <motion.div
          animate={
            isOpen
              ? { rotateX: prefersReducedMotion ? 0 : -118, y: prefersReducedMotion ? -8 : -22, opacity: prefersReducedMotion ? 0 : 0.96 }
              : { rotateX: 0, y: 0, opacity: 1 }
          }
          transition={{ duration: prefersReducedMotion ? 0.2 : 0.85, ease: [0.22, 1, 0.36, 1] }}
          onClick={!isOpen ? onOpen : undefined}
          className={`relative z-30 w-full rounded-t-3xl rounded-b-xl bg-gradient-to-br ${outerGradient} border ${borderClass} px-5 py-6 sm:py-7 shadow-[0_20px_55px_rgba(10,7,32,0.72)] flex flex-col items-center justify-center gap-2 ${
            !isOpen ? 'cursor-pointer hover:brightness-110' : 'pointer-events-none'
          }`}
          style={{
            transformOrigin: '50% 100%',
            transformStyle: 'preserve-3d',
            backfaceVisibility: 'visible',
          }}
        >
          <span className="text-[10.5px] uppercase tracking-[0.26em] text-[#F2D29B] font-semibold">
            {boxLabel}
          </span>
          <div className="w-14 h-14 rounded-full border border-[#F2D29B]/45 bg-black/25 flex items-center justify-center">
            <Sparkles className="w-6 h-6 text-[#F2D29B]" />
          </div>
          <p className="font-serif-romantic text-lg sm:text-xl font-bold text-[#F8FAFF] text-center">
            For {recipientName}
          </p>
        </motion.div>

        {/* Velvet Cushion Base & Rising Solitaire Ring */}
        <div
          className={`relative z-20 -mt-2 w-full rounded-b-3xl rounded-t-xl bg-gradient-to-b ${innerCushion} border ${borderClass} px-5 pb-6 pt-5 shadow-[0_24px_75px_rgba(0,0,0,0.68)] flex flex-col items-center justify-center gap-3`}
        >
          {/* Brass front clasp button */}
          <button
            type="button"
            onClick={isOpen ? onClose : onOpen}
            aria-label={isOpen ? 'Close ring box lid' : 'Open velvet ring box'}
            className={`px-5 py-2 rounded-full text-xs font-bold cursor-pointer min-h-[40px] transition-transform active:scale-95 ${claspClass}`}
          >
            {isOpen ? 'Close Velvet Lid' : 'Unclasp Box'}
          </button>

          {/* Animated Engagement Ring Reveal */}
          <motion.div
            initial={false}
            animate={
              isOpen
                ? { opacity: 1, y: 0, scale: 1 }
                : { opacity: 0.14, y: 12, scale: 0.76 }
            }
            transition={{ duration: prefersReducedMotion ? 0.2 : 0.72, delay: isOpen ? 0.18 : 0, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center will-change-transform"
          >
            <motion.svg
              width="132"
              height="122"
              viewBox="0 0 132 126"
              fill="none"
              aria-label="Solitaire engagement ring"
              animate={
                isOpen && !prefersReducedMotion
                  ? { y: [0, -5, 0], rotate: [-1.5, 1.5, -1.5] }
                  : undefined
              }
              transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
            >
              <defs>
                <radialGradient id="ringSpotHalo" cx="50%" cy="32%" r="55%">
                  <stop offset="0%" stopColor="rgba(255,244,214,0.62)" />
                  <stop offset="55%" stopColor="rgba(242,210,155,0.22)" />
                  <stop offset="100%" stopColor="rgba(242,210,155,0)" />
                </radialGradient>
                <linearGradient id="solitaireBand" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#FFF5D6" />
                  <stop offset="42%" stopColor="#E6B87A" />
                  <stop offset="72%" stopColor="#D69F8F" />
                  <stop offset="100%" stopColor="#B87E6E" />
                </linearGradient>
                <linearGradient id="diamondFacet" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#FFFFFF" />
                  <stop offset="55%" stopColor="#E0F2FE" />
                  <stop offset="100%" stopColor="#FEF3C7" />
                </linearGradient>
              </defs>

              <circle cx="66" cy="48" r="48" fill="url(#ringSpotHalo)" />
              {/* Velvet ring slot shadow */}
              <ellipse cx="66" cy="108" rx="34" ry="7" fill="rgba(0,0,0,0.48)" />
              {/* Rose-gold & champagne band */}
              <circle cx="66" cy="76" r="30" stroke="url(#solitaireBand)" strokeWidth="8" />
              <circle cx="66" cy="76" r="25.5" stroke="rgba(255,255,255,0.35)" strokeWidth="1.2" />
              {/* Prongs */}
              <path d="M52 50 L56 40 M80 50 L76 40" stroke="#F2D29B" strokeWidth="2.4" strokeLinecap="round" />
              {/* Solitaire Diamond */}
              <polygon
                points="66,18 85,35 76,50 56,50 47,35"
                fill="url(#diamondFacet)"
                stroke="#FDE68A"
                strokeWidth="1.8"
              />
              <polyline points="47,35 85,35" stroke="#CBD5E1" strokeWidth="1.2" />
              <polyline points="66,18 59,35 66,50 73,35 66,18" stroke="#F59E0B" strokeWidth="1" fill="none" />
              {/* Twinkle gleam */}
              <motion.path
                d="M84 18 L86 24 L92 26 L86 28 L84 34 L82 28 L76 26 L82 24 Z"
                fill="#FFFFFF"
                animate={isOpen && !prefersReducedMotion ? { scale: [0.6, 1.15, 0.6], opacity: [0.4, 1, 0.4] } : { opacity: 0.7 }}
                transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                style={{ transformOrigin: '84px 26px' }}
              />
            </motion.svg>
          </motion.div>
        </div>
      </div>

      {/* Optional Revealed Keepsake Media & Caption */}
      {isOpen && children && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="w-full max-w-xl space-y-3"
        >
          {children}
        </motion.div>
      )}
    </div>
  );
}

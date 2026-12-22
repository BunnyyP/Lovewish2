import { motion, useReducedMotion } from 'motion/react';
import { Gift } from 'lucide-react';

interface CelebrationGiftBox3DProps {
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  recipientName: string;
  children?: React.ReactNode;
}

export function CelebrationGiftBox3D({
  isOpen,
  onOpen,
  onClose,
  recipientName,
  children,
}: CelebrationGiftBox3DProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());

  return (
    <div className="w-full flex flex-col items-center gap-4" data-story-no-swipe="true">
      {!isOpen ? (
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Unwrap birthday gift for ${recipientName}`}
          className="group relative flex flex-col items-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E11D48] rounded-3xl p-2"
          style={{ perspective: '1100px' }}
        >
          {/* Radiant golden glow behind box */}
          <div
            aria-hidden="true"
            className="absolute inset-0 rounded-full blur-2xl opacity-65 group-hover:opacity-95 transition-opacity"
            style={{
              background:
                'radial-gradient(circle, rgba(251,191,36,0.48) 0%, rgba(255,46,99,0.24) 55%, transparent 78%)',
            }}
          />

          <motion.div
            animate={prefersReducedMotion ? undefined : { y: [0, -6, 0], rotateZ: [-0.8, 0.8, -0.8] }}
            transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
            className="relative w-56 sm:w-64 flex flex-col items-center will-change-transform"
          >
            {/* Satin Bow */}
            <div className="relative z-30 flex items-end justify-center -mb-2.5">
              <span className="w-10 h-6 rounded-full border-4 border-[#FDE68A] bg-[#F59E0B]/85 -rotate-24 shadow-md" />
              <span className="w-5 h-5 rounded-full bg-[#FEF08A] border-2 border-[#D97706] -mx-2 z-10 shadow-sm" />
              <span className="w-10 h-6 rounded-full border-4 border-[#FDE68A] bg-[#F59E0B]/85 rotate-24 shadow-md" />
            </div>

            {/* Lid */}
            <div className="relative z-20 w-full h-11 rounded-2xl bg-gradient-to-r from-[#BE123C] via-[#F43F5E] to-[#E11D48] border border-[#FDE68A]/55 shadow-lg flex items-center justify-center transition-transform duration-300 group-hover:-translate-y-1.5 group-hover:-rotate-2">
              <div className="w-8 h-full bg-gradient-to-b from-[#FEF08A] via-[#F59E0B] to-[#D97706] shadow-inner" />
            </div>

            {/* Box Body */}
            <div className="relative -mt-1 w-[90%] rounded-b-3xl bg-gradient-to-br from-[#FF2E63] via-[#F97316] to-[#F59E0B] border-x border-b border-[#FDE68A]/45 px-5 py-7 shadow-[0_24px_48px_rgba(225,29,72,0.34)] flex flex-col items-center gap-2 overflow-hidden">
              <div className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-8 bg-gradient-to-b from-[#FEF08A]/95 via-[#F59E0B]/95 to-[#D97706]/95" />
              <div className="relative z-10 w-12 h-12 rounded-2xl bg-white/25 backdrop-blur-xs flex items-center justify-center text-white shadow-sm">
                <Gift className="w-6 h-6" />
              </div>
              <span
                className="relative z-10 text-xl font-bold text-white drop-shadow-sm"
                style={{ fontFamily: '"Fraunces", Georgia, serif' }}
              >
                Tap To Unwrap
              </span>
            </div>
          </motion.div>

          <span className="mt-3 text-xs font-semibold text-[#9A3412]">
            A surprise sealed for {recipientName}
          </span>
        </button>
      ) : (
        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 18 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full rounded-3xl bg-[#FFFCF9] border border-[#E8A23D]/50 shadow-[0_20px_52px_rgba(225,29,72,0.16)] p-4 sm:p-7 text-left space-y-4 overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D4235C]/15 pb-3">
            <span
              className="text-lg sm:text-xl font-bold text-[#A80F43]"
              style={{ fontFamily: '"Fraunces", Georgia, serif' }}
            >
              Surprise Unlocked For {recipientName}!
            </span>
            <button
              type="button"
              onClick={onClose}
              className="text-xs font-semibold text-[#7A4A55] hover:text-[#3A1422] cursor-pointer min-h-[36px] px-2 shrink-0"
            >
              Wrap Again
            </button>
          </div>
          {children}
        </motion.div>
      )}
    </div>
  );
}

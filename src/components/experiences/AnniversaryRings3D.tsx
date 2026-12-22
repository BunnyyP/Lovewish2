import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { sound } from '../../utils/audio';

interface AnniversaryRings3DProps {
  monogram: string;
  weddingDate: string;
  senderName: string;
  recipientName: string;
}

export function AnniversaryRings3D({
  monogram,
  weddingDate,
  senderName,
  recipientName,
}: AnniversaryRings3DProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [spinCount, setSpinCount] = useState(0);
  const [showWhisper, setShowWhisper] = useState(false);

  const handleTapRings = () => {
    sound.playRingBoxOpen();
    setSpinCount((c) => c + 1);
    setShowWhisper(true);
  };

  return (
    <div className="flex flex-col items-center gap-2 select-none" data-story-no-swipe="true">
      <button
        type="button"
        onClick={handleTapRings}
        aria-label={`Spin interlocking wedding rings for ${senderName} and ${recipientName}`}
        className="group relative flex items-center justify-center w-[210px] h-[126px] sm:w-[260px] sm:h-[146px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B48A3E] rounded-full"
        style={{ perspective: '1000px' }}
      >
        {/* Soft champagne ambient halo */}
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-full blur-2xl opacity-70 transition-opacity duration-500 group-hover:opacity-100"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(212,175,55,0.38) 0%, rgba(242,218,160,0.18) 48%, transparent 74%)',
          }}
        />

        {/* Interlocking 3D metallic rings */}
        <motion.div
          key={spinCount}
          initial={prefersReducedMotion ? false : undefined}
          animate={
            prefersReducedMotion
              ? undefined
              : spinCount > 0
                ? { rotateY: [0, 360], scale: [1, 1.07, 1] }
                : { y: [0, -4, 0] }
          }
          transition={
            spinCount > 0
              ? { duration: 1.05, ease: [0.22, 1, 0.36, 1] }
              : { duration: 4.6, repeat: Infinity, ease: 'easeInOut' }
          }
          className="relative w-full h-full flex items-center justify-center will-change-transform"
          style={{ transformStyle: 'preserve-3d' }}
        >
          <svg
            viewBox="0 0 280 156"
            className="w-full h-full drop-shadow-[0_14px_24px_rgba(120,86,28,0.28)]"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="champagneGoldRingA" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFF7DC" />
                <stop offset="22%" stopColor="#E6C26D" />
                <stop offset="52%" stopColor="#B8892D" />
                <stop offset="78%" stopColor="#F5DEA0" />
                <stop offset="100%" stopColor="#8F6720" />
              </linearGradient>
              <linearGradient id="ivoryGoldRingB" x1="100%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="25%" stopColor="#EFE3C6" />
                <stop offset="54%" stopColor="#C8A253" />
                <stop offset="80%" stopColor="#FCF4DF" />
                <stop offset="100%" stopColor="#9A7228" />
              </linearGradient>
              <radialGradient id="diamondSpark" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="45%" stopColor="#FEF3C7" />
                <stop offset="100%" stopColor="rgba(255,255,255,0)" />
              </radialGradient>
            </defs>

            {/* Ground reflection ellipse */}
            <ellipse cx="140" cy="138" rx="88" ry="8" fill="rgba(124,92,32,0.14)" />

            {/* Left Band (Back arc) */}
            <path
              d="M 110 34 A 46 46 0 1 1 109.9 34"
              fill="none"
              stroke="url(#champagneGoldRingA)"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <path
              d="M 110 39 A 41 41 0 1 1 109.9 39"
              fill="none"
              stroke="rgba(255,252,240,0.65)"
              strokeWidth="1.5"
            />

            {/* Right Band (Interlocked) */}
            <path
              d="M 170 34 A 46 46 0 1 1 169.9 34"
              fill="none"
              stroke="url(#ivoryGoldRingB)"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <path
              d="M 170 39 A 41 41 0 1 1 169.9 39"
              fill="none"
              stroke="rgba(255,255,255,0.85)"
              strokeWidth="1.5"
            />

            {/* Overpass segment so bands physically interlock */}
            <path
              d="M 134 40 A 46 46 0 0 1 156 82"
              fill="none"
              stroke="url(#champagneGoldRingA)"
              strokeWidth="12"
              strokeLinecap="round"
            />

            {/* Crown solitaire diamond accent */}
            <g transform="translate(140, 26)">
              <circle cx="0" cy="0" r="14" fill="url(#diamondSpark)" opacity="0.85" />
              <polygon
                points="0,-10 8,-2 0,8 -8,-2"
                fill="#FFFFFF"
                stroke="#C9A24B"
                strokeWidth="1.2"
              />
              <polyline points="-8,-2 8,-2" stroke="#E5C97B" strokeWidth="0.9" />
              <line x1="0" y1="-10" x2="0" y2="8" stroke="#F0DFA8" strokeWidth="0.9" />
            </g>

            {/* Engraved monogram */}
            <text
              x="140"
              y="130"
              textAnchor="middle"
              fill="#6E5019"
              fontSize="11"
              fontFamily="Cormorant Garamond, Georgia, serif"
              fontWeight="700"
              letterSpacing="2.4"
            >
              {monogram}
            </text>
          </svg>
        </motion.div>
      </button>

      <p className="text-[11px] font-medium tracking-wide text-[#7C5C20] min-h-[18px] text-center">
        {showWhisper
          ? `Two vows, one eternal circle since ${weddingDate}`
          : 'Tap the rings to turn them'}
      </p>
    </div>
  );
}

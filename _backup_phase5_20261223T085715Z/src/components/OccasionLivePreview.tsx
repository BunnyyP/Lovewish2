import { memo } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { getCanonicalSpec } from '../utils/catalogLock';

interface OccasionLivePreviewProps {
  slug: string;
}

const BLOSSOM_PETALS = [
  { id: 1, x: '12%', delay: 0, dur: 6.5, size: 11, drift: 18 },
  { id: 2, x: '24%', delay: 1.2, dur: 7.4, size: 9, drift: -16 },
  { id: 3, x: '38%', delay: 0.5, dur: 5.8, size: 12, drift: 22 },
  { id: 4, x: '54%', delay: 2.1, dur: 6.9, size: 10, drift: -18 },
  { id: 5, x: '68%', delay: 0.9, dur: 7.2, size: 11, drift: 15 },
  { id: 6, x: '82%', delay: 1.7, dur: 6.1, size: 9, drift: -20 },
  { id: 7, x: '90%', delay: 2.8, dur: 6.8, size: 10, drift: 14 },
];

const STAR_POINTS = [
  { id: 1, left: '14%', top: '18%', size: 3, delay: 0 },
  { id: 2, left: '26%', top: '34%', size: 2, delay: 0.6 },
  { id: 3, left: '35%', top: '14%', size: 4, delay: 1.1 },
  { id: 4, left: '62%', top: '20%', size: 3, delay: 0.4 },
  { id: 5, left: '74%', top: '32%', size: 2, delay: 1.5 },
  { id: 6, left: '84%', top: '16%', size: 4, delay: 0.9 },
  { id: 7, left: '20%', top: '62%', size: 2.5, delay: 1.3 },
  { id: 8, left: '79%', top: '58%', size: 3, delay: 0.2 },
  { id: 9, left: '48%', top: '12%', size: 2.5, delay: 1.8 },
];

const GOLDEN_EMBERS = [
  { id: 1, left: '18%', delay: 0, dur: 5.4, size: 5 },
  { id: 2, left: '32%', delay: 1.4, dur: 6.2, size: 4 },
  { id: 3, left: '46%', delay: 0.7, dur: 5.0, size: 6 },
  { id: 4, left: '58%', delay: 2.0, dur: 5.8, size: 4 },
  { id: 5, left: '72%', delay: 0.4, dur: 6.4, size: 5 },
  { id: 6, left: '84%', delay: 1.7, dur: 5.2, size: 4 },
];

export const OccasionLivePreview = memo(function OccasionLivePreview({ slug }: OccasionLivePreviewProps) {
  const reducedMotion = useReducedMotion();
  const spec = getCanonicalSpec(slug);

  if (spec.slug === 'birthday') {
    return (
      <div
        className="relative w-full h-full overflow-hidden select-none"
        style={{
          background:
            'radial-gradient(circle at 50% 35%, #881337 0%, #4C0B23 48%, #1C0611 100%)',
        }}
      >
        {/* Ambient golden-rose aura */}
        <motion.div
          animate={reducedMotion ? undefined : { scale: [1, 1.14, 1], opacity: [0.45, 0.75, 0.45] }}
          transition={{ duration: 4.6, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(251, 191, 36, 0.28), rgba(244, 63, 94, 0.14) 45%, transparent 72%)',
          }}
        />

        {/* Floating Blossom Petals */}
        {BLOSSOM_PETALS.map((petal) => (
          <motion.div
            key={petal.id}
            initial={{ y: -24, x: 0, opacity: 0, rotate: 0 }}
            animate={
              reducedMotion
                ? { opacity: 0.65, y: 120 }
                : {
                    y: [-20, 260],
                    x: [0, petal.drift, -petal.drift * 0.6, petal.drift * 0.4],
                    opacity: [0, 0.9, 0.85, 0],
                    rotate: [0, 140, 290],
                  }
            }
            transition={{
              duration: petal.dur,
              delay: petal.delay,
              repeat: Infinity,
              ease: 'linear',
            }}
            style={{ left: petal.x, width: petal.size, height: petal.size * 1.35 }}
            className="absolute top-0 rounded-tl-full rounded-br-full bg-gradient-to-br from-rose-200 via-pink-300 to-amber-200 shadow-sm pointer-events-none"
          />
        ))}

        {/* Centerpiece: Blooming Blossom Crown & Glowing Candle Cake */}
        <div className="absolute inset-0 flex items-center justify-center pb-10">
          <motion.div
            animate={reducedMotion ? undefined : { y: [-3, 4, -3] }}
            transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
            className="relative flex flex-col items-center"
          >
            <svg
              viewBox="0 0 220 175"
              className="w-52 h-42 drop-shadow-[0_12px_28px_rgba(251,113,133,0.35)]"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="bdayCakeTop" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#FFF1F2" />
                  <stop offset="100%" stopColor="#FBCFE8" />
                </linearGradient>
                <linearGradient id="bdayCakeBody" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#F43F5E" />
                  <stop offset="100%" stopColor="#9F1239" />
                </linearGradient>
                <linearGradient id="bdayGold" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#FDE68A" />
                  <stop offset="50%" stopColor="#F59E0B" />
                  <stop offset="100%" stopColor="#FEF3C7" />
                </linearGradient>
              </defs>

              {/* Soft heart blossom halo */}
              <path
                d="M110 132 C62 104 38 72 48 44 C56 22 85 20 110 42 C135 20 164 22 172 44 C182 72 158 104 110 132 Z"
                fill="rgba(251, 113, 133, 0.16)"
                stroke="rgba(253, 224, 71, 0.35)"
                strokeWidth="1.2"
              />

              {/* Cake Stand */}
              <ellipse cx="110" cy="146" rx="64" ry="9" fill="url(#bdayGold)" opacity="0.9" />
              <rect x="103" y="146" width="14" height="14" rx="4" fill="#D97706" />
              <ellipse cx="110" cy="161" rx="28" ry="4.5" fill="url(#bdayGold)" />

              {/* Bottom Tier */}
              <rect x="60" y="106" width="100" height="38" rx="10" fill="url(#bdayCakeBody)" />
              <path
                d="M60 116 Q72 126 84 116 T108 116 T132 116 T160 116 L160 108 Q160 106 152 106 L68 106 Q60 106 60 108 Z"
                fill="url(#bdayCakeTop)"
              />

              {/* Top Tier */}
              <rect x="76" y="74" width="68" height="32" rx="8" fill="#BE123C" />
              <path
                d="M76 83 Q86 92 96 83 T116 83 T144 83 L144 76 Q144 74 138 74 L82 74 Q76 74 76 76 Z"
                fill="#FFF5F7"
              />

              {/* Three Candles */}
              <rect x="89" y="53" width="6" height="21" rx="2" fill="#FDE68A" />
              <rect x="107" y="48" width="6" height="26" rx="2" fill="#FDE68A" />
              <rect x="125" y="53" width="6" height="21" rx="2" fill="#FDE68A" />

              {/* Animated Candle Flames */}
              {[92, 110, 128].map((cx, i) => (
                <motion.g
                  key={cx}
                  animate={
                    reducedMotion
                      ? undefined
                      : { scale: [1, 1.16, 0.94, 1.1, 1], opacity: [0.9, 1, 0.85, 1, 0.9] }
                  }
                  transition={{ duration: 1.4 + i * 0.25, repeat: Infinity, ease: 'easeInOut' }}
                  style={{ transformOrigin: `${cx}px ${i === 1 ? 42 : 47}px` }}
                >
                  <circle
                    cx={cx}
                    cy={i === 1 ? 40 : 45}
                    r="10"
                    fill="rgba(251, 191, 36, 0.35)"
                  />
                  <path
                    d={`M${cx} ${i === 1 ? 32 : 37} C${cx + 5} ${i === 1 ? 40 : 45}, ${cx + 4} ${i === 1 ? 46 : 51}, ${cx} ${i === 1 ? 47 : 52} C${cx - 4} ${i === 1 ? 46 : 51}, ${cx - 5} ${i === 1 ? 40 : 45}, ${cx} ${i === 1 ? 32 : 37} Z`}
                    fill="#FCD34D"
                  />
                </motion.g>
              ))}
            </svg>
          </motion.div>
        </div>
      </div>
    );
  }

  if (spec.slug === 'valentine') {
    return (
      <div
        className="relative w-full h-full overflow-hidden select-none"
        style={{
          background:
            'radial-gradient(circle at 50% 38%, #881337 0%, #4C0519 52%, #1B040C 100%)',
        }}
      >
        <motion.div
          animate={reducedMotion ? undefined : { opacity: [0.35, 0.65, 0.35], scale: [1, 1.08, 1] }}
          transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 45%, rgba(244, 63, 94, 0.3), transparent 65%)',
          }}
        />

        {/* Floating Velvet Hearts */}
        {GOLDEN_EMBERS.map((ember) => (
          <motion.div
            key={ember.id}
            animate={
              reducedMotion
                ? undefined
                : { y: [220, -30], opacity: [0, 0.85, 0], scale: [0.8, 1.15, 0.9] }
            }
            transition={{
              duration: ember.dur,
              delay: ember.delay,
              repeat: Infinity,
              ease: 'easeOut',
            }}
            style={{ left: ember.left }}
            className="absolute top-0 text-rose-300/75 text-xs pointer-events-none"
          >
            ♥
          </motion.div>
        ))}

        {/* Centerpiece: Floating Luxury Wax-Sealed Envelope */}
        <div className="absolute inset-0 flex items-center justify-center pb-10">
          <motion.div
            animate={
              reducedMotion
                ? undefined
                : { y: [-5, 5, -5], rotate: [-1.5, 1.5, -1.5] }
            }
            transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut' }}
            className="relative"
          >
            <svg
              viewBox="0 0 220 160"
              className="w-52 h-40 drop-shadow-[0_18px_36px_rgba(0,0,0,0.48)]"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="envPaper" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#FFF7ED" />
                  <stop offset="100%" stopColor="#FDE2E4" />
                </linearGradient>
                <linearGradient id="waxSeal" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#E11D48" />
                  <stop offset="100%" stopColor="#881337" />
                </linearGradient>
              </defs>

              {/* Glowing Letter Peeking Out */}
              <motion.g
                animate={reducedMotion ? undefined : { y: [0, -8, 0] }}
                transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
              >
                <rect x="46" y="22" width="128" height="72" rx="8" fill="#FFFDF9" stroke="#F5D0C5" />
                <line x1="66" y1="40" x2="154" y2="40" stroke="#F43F5E" strokeOpacity="0.35" strokeWidth="2.5" strokeLinecap="round" />
                <line x1="66" y1="52" x2="140" y2="52" stroke="#9F1239" strokeOpacity="0.25" strokeWidth="2" strokeLinecap="round" />
              </motion.g>

              {/* Envelope Body */}
              <rect x="34" y="48" width="152" height="92" rx="12" fill="url(#envPaper)" />
              <path d="M34 52 L110 104 L186 52" fill="none" stroke="#E2B4B8" strokeWidth="2" />
              <path d="M34 138 L88 94 M186 138 L132 94" stroke="#E7C2C6" strokeWidth="1.5" />

              {/* Wax Seal */}
              <motion.g
                animate={reducedMotion ? undefined : { scale: [1, 1.08, 1] }}
                transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
                style={{ transformOrigin: '110px 98px' }}
              >
                <circle cx="110" cy="98" r="18" fill="url(#waxSeal)" stroke="#FBBF24" strokeWidth="1.5" />
                <path
                  d="M110 107 C102 101 99 96 102 92 C104 89 108 90 110 93 C112 90 116 89 118 92 C121 96 118 101 110 107 Z"
                  fill="#FDE68A"
                />
              </motion.g>
            </svg>
          </motion.div>
        </div>
      </div>
    );
  }

  if (spec.slug === 'marriage-anniversary') {
    return (
      <div
        className="relative w-full h-full overflow-hidden select-none"
        style={{
          background:
            'radial-gradient(circle at 50% 38%, #5B4323 0%, #2C1F12 52%, #130D07 100%)',
        }}
      >
        <motion.div
          animate={reducedMotion ? undefined : { opacity: [0.35, 0.7, 0.35], scale: [0.96, 1.08, 0.96] }}
          transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 44%, rgba(245, 196, 105, 0.28), transparent 64%)',
          }}
        />

        {/* Golden Bokeh Embers */}
        {GOLDEN_EMBERS.map((ember) => (
          <motion.div
            key={ember.id}
            animate={
              reducedMotion
                ? undefined
                : { y: [220, -24], opacity: [0, 0.9, 0] }
            }
            transition={{
              duration: ember.dur,
              delay: ember.delay,
              repeat: Infinity,
              ease: 'easeOut',
            }}
            style={{
              left: ember.left,
              width: ember.size,
              height: ember.size,
            }}
            className="absolute top-0 rounded-full bg-amber-300 shadow-[0_0_10px_rgba(252,211,77,0.8)] pointer-events-none"
          />
        ))}

        {/* Centerpiece: Interlocking Champagne Gold Rings */}
        <div className="absolute inset-0 flex items-center justify-center pb-10">
          <motion.div
            animate={reducedMotion ? undefined : { y: [-4, 4, -4] }}
            transition={{ duration: 5.2, repeat: Infinity, ease: 'easeInOut' }}
            className="relative"
          >
            <svg
              viewBox="0 0 220 150"
              className="w-56 h-40 drop-shadow-[0_12px_30px_rgba(234,179,8,0.3)]"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="goldRingA" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#FEF3C7" />
                  <stop offset="50%" stopColor="#F59E0B" />
                  <stop offset="100%" stopColor="#B45309" />
                </linearGradient>
                <linearGradient id="goldRingB" x1="1" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FFFBEB" />
                  <stop offset="45%" stopColor="#FBBF24" />
                  <stop offset="100%" stopColor="#92400E" />
                </linearGradient>
              </defs>

              {/* Soft infinity shimmer behind rings */}
              <path
                d="M46 76 C46 46, 92 46, 110 76 C128 106, 174 106, 174 76 C174 46, 128 46, 110 76 C92 106, 46 106, 46 76 Z"
                fill="none"
                stroke="rgba(253, 224, 71, 0.22)"
                strokeWidth="2"
              />

              {/* Left Ring */}
              <motion.g
                animate={reducedMotion ? undefined : { rotate: [-4, 4, -4] }}
                transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
                style={{ transformOrigin: '86px 76px' }}
              >
                <circle
                  cx="86"
                  cy="76"
                  r="34"
                  fill="none"
                  stroke="url(#goldRingA)"
                  strokeWidth="8.5"
                />
                <circle
                  cx="86"
                  cy="76"
                  r="34"
                  fill="none"
                  stroke="#FFFBEB"
                  strokeOpacity="0.45"
                  strokeWidth="1.5"
                />
              </motion.g>

              {/* Right Ring */}
              <motion.g
                animate={reducedMotion ? undefined : { rotate: [4, -4, 4] }}
                transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
                style={{ transformOrigin: '134px 76px' }}
              >
                <circle
                  cx="134"
                  cy="76"
                  r="34"
                  fill="none"
                  stroke="url(#goldRingB)"
                  strokeWidth="8.5"
                />
                {/* Diamond Crown on Ring */}
                <polygon
                  points="134,30 144,40 134,48 124,40"
                  fill="#FFFBEB"
                  stroke="#FDE68A"
                  strokeWidth="1.2"
                />
              </motion.g>

              {/* Sparkle Glint */}
              <motion.path
                d="M134 20 L136 27 L143 29 L136 31 L134 38 L132 31 L125 29 L132 27 Z"
                fill="#FEF9C3"
                animate={
                  reducedMotion ? undefined : { scale: [0.7, 1.25, 0.7], opacity: [0.5, 1, 0.5] }
                }
                transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                style={{ transformOrigin: '134px 29px' }}
              />
            </svg>
          </motion.div>
        </div>
      </div>
    );
  }

  // Proposal ('proposal') & fallback celestial starlight experience
  return (
    <div
      className="relative w-full h-full overflow-hidden select-none"
      style={{
        background:
          'radial-gradient(circle at 50% 35%, #2D1B54 0%, #13183D 52%, #070A1B 100%)',
      }}
    >
      {/* Twinkling Starfield */}
      {STAR_POINTS.map((star) => (
        <motion.div
          key={star.id}
          animate={
            reducedMotion
              ? undefined
              : { opacity: [0.25, 1, 0.25], scale: [0.85, 1.25, 0.85] }
          }
          transition={{
            duration: 2.8,
            delay: star.delay,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
          style={{
            left: star.left,
            top: star.top,
            width: star.size,
            height: star.size,
          }}
          className="absolute rounded-full bg-amber-100 shadow-[0_0_8px_rgba(255,255,255,0.9)] pointer-events-none"
        />
      ))}

      {/* Shooting Star Streak */}
      {!reducedMotion && (
        <motion.div
          animate={{
            x: [-80, 320],
            y: [15, 125],
            opacity: [0, 1, 0],
          }}
          transition={{
            duration: 2.4,
            repeat: Infinity,
            repeatDelay: 3.4,
            ease: 'easeOut',
          }}
          className="absolute top-2 left-0 w-16 h-[2px] rotate-[18deg] bg-gradient-to-r from-transparent via-amber-200 to-white rounded-full pointer-events-none"
        />
      )}

      {/* Centerpiece: Luminous Velvet Ring Box & Radiant Diamond */}
      <div className="absolute inset-0 flex items-center justify-center pb-10">
        <motion.div
          animate={reducedMotion ? undefined : { y: [-4, 4, -4] }}
          transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
          className="relative"
        >
          <svg
            viewBox="0 0 220 165"
            className="w-52 h-40 drop-shadow-[0_14px_34px_rgba(167,139,250,0.35)]"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="velvetBox" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#6D28D9" />
                <stop offset="100%" stopColor="#3B0764" />
              </linearGradient>
              <linearGradient id="diamondShine" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="55%" stopColor="#BAE6FD" />
                <stop offset="100%" stopColor="#E9D5FF" />
              </linearGradient>
            </defs>

            {/* Starlight Halo */}
            <motion.circle
              cx="110"
              cy="64"
              r="42"
              fill="rgba(224, 231, 255, 0.14)"
              animate={reducedMotion ? undefined : { r: [36, 46, 36], opacity: [0.2, 0.45, 0.2] }}
              transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
            />

            {/* Ring Box Base */}
            <rect x="64" y="88" width="92" height="44" rx="12" fill="url(#velvetBox)" stroke="#A78BFA" strokeOpacity="0.45" />
            <rect x="74" y="92" width="72" height="10" rx="5" fill="#F5F3FF" opacity="0.2" />

            {/* Solitaire Ring */}
            <circle cx="110" cy="82" r="18" fill="none" stroke="#FDE68A" strokeWidth="4.5" />

            {/* Diamond */}
            <motion.g
              animate={reducedMotion ? undefined : { scale: [1, 1.09, 1] }}
              transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: '110px 56px' }}
            >
              <polygon
                points="98,54 105,45 115,45 122,54 110,68"
                fill="url(#diamondShine)"
                stroke="#FFFFFF"
                strokeWidth="1.2"
              />
              <line x1="98" y1="54" x2="122" y2="54" stroke="#7DD3FC" strokeWidth="1" />
              <line x1="105" y1="45" x2="110" y2="68" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="1" />
              <line x1="115" y1="45" x2="110" y2="68" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="1" />
            </motion.g>

            {/* Four-point Star Sparkles */}
            <motion.path
              d="M78 44 L80 50 L86 52 L80 54 L78 60 L76 54 L70 52 L76 50 Z"
              fill="#FDE68A"
              animate={reducedMotion ? undefined : { opacity: [0.3, 1, 0.3], scale: [0.8, 1.2, 0.8] }}
              transition={{ duration: 2.1, repeat: Infinity }}
              style={{ transformOrigin: '78px 52px' }}
            />
            <motion.path
              d="M144 38 L146 44 L152 46 L146 48 L144 54 L142 48 L136 46 L142 44 Z"
              fill="#E0F2FE"
              animate={reducedMotion ? undefined : { opacity: [1, 0.3, 1], scale: [1.1, 0.8, 1.1] }}
              transition={{ duration: 2.4, repeat: Infinity }}
              style={{ transformOrigin: '144px 46px' }}
            />
          </svg>
        </motion.div>
      </div>
    </div>
  );
});

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronLeft, ChevronRight, Feather, Flower2, Heart, Sparkles, Type } from 'lucide-react';
import { LoveReason, ReasonsDisplayStyle, SurpriseConfig } from '../../types';
import { getLetterFontClass, getPaperToneClasses } from './loveLetterHelpers';
import { sound } from '../../utils/audio';
import { PaginatedMessageView } from '../cinematic/PaginatedMessageView';
import { MobileSlideDeck } from '../cinematic/MobileSlideDeck';

interface EternalLetterSectionProps {
  config: SurpriseConfig;
}

export function EternalLetterSection({ config }: EternalLetterSectionProps) {
  const exp = config.experience || {};
  const fontClass = getLetterFontClass(exp.letterFontStyle);
  const paper = getPaperToneClasses(exp.letterPaperTone);
  const typewriterDefault = Boolean(exp.letterTypewriterEnabled);

  const [animateTypewriter, setAnimateTypewriter] = useState(typewriterDefault);
  const fullBody = config.loveLetterBody || '';
  const [typedCount, setTypedCount] = useState(typewriterDefault ? 0 : fullBody.length);

  useEffect(() => {
    setAnimateTypewriter(typewriterDefault);
    setTypedCount(typewriterDefault ? 0 : fullBody.length);
  }, [typewriterDefault, fullBody]);

  useEffect(() => {
    if (!animateTypewriter) {
      setTypedCount(fullBody.length);
      return;
    }
    if (typedCount >= fullBody.length) return;
    const t = window.setTimeout(() => {
      setTypedCount((prev) => Math.min(fullBody.length, prev + 3));
    }, 22);
    return () => clearTimeout(t);
  }, [animateTypewriter, typedCount, fullBody]);

  const visibleText = animateTypewriter ? fullBody.slice(0, typedCount) : fullBody;

  return (
    <section id="ell-letter" className="py-12 sm:py-16 px-4 scroll-mt-24">
      <div className="max-w-3xl mx-auto">
        {/* Section Heading */}
        <div className="text-center mb-8 space-y-2">
          <div className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.25em] font-semibold text-[#881337]">
            <Feather className="w-3.5 h-3.5 text-[#B45309]" />
            <span>{exp.letterHeading || 'Personal Love Letter'}</span>
          </div>
          <h2 className="font-cormorant text-3xl sm:text-4xl font-bold text-[#3E0D1D]">
            Words Held Close To My Heart
          </h2>
        </div>

        {/* Physical Stationery Sheet */}
        <motion.article
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.7 }}
          className={`relative rounded-2xl ${paper.sheetBg} border border-[#DFC9A6] shadow-[0_24px_60px_rgba(74,14,34,0.12)] p-6 sm:p-12 overflow-hidden`}
          style={{
            backgroundImage: `repeating-linear-gradient(transparent, transparent 33px, ${paper.lineRule} 33px, ${paper.lineRule} 34px)`,
          }}
        >
          {/* Inner 1px champagne hairline border */}
          <div className={`pointer-events-none absolute inset-3 sm:inset-4 rounded-xl border ${paper.innerBorder}`} />

          {/* Header inside Letter */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 pb-6 mb-6 border-b border-[#DFC9A6]/70">
            <div>
              <p className="text-[10px] uppercase tracking-[0.22em] text-[#7C6356] font-semibold">
                Addressed To
              </p>
              <p className="font-handwriting text-2xl sm:text-3xl text-[#881337]">
                {config.recipientName}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (animateTypewriter && typedCount < fullBody.length) {
                    setTypedCount(fullBody.length);
                    setAnimateTypewriter(false);
                  } else {
                    setTypedCount(0);
                    setAnimateTypewriter(true);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#DFC9A6] bg-white/70 hover:bg-white text-[11px] font-semibold text-[#5B0E24] cursor-pointer transition-colors"
                title="Replay handwritten letter reveal"
              >
                <Type className="w-3 h-3 text-[#B45309]" />
                <span>{animateTypewriter && typedCount < fullBody.length ? 'Show Full Letter' : 'Animate Reveal'}</span>
              </button>
            </div>
          </div>

          {/* Salutation / Title */}
          {config.loveLetterTitle && (
            <h3 className={`relative z-10 ${fontClass} text-2xl sm:text-3xl font-bold text-[#4A0E22] mb-5 leading-snug`}>
              {config.loveLetterTitle}
            </h3>
          )}

          {/* Wrapped Prose Body (Auto-paginated for long letters) */}
          <div className="relative z-10 max-w-[68ch]">
            <PaginatedMessageView
              text={visibleText}
              isDarkSurface={false}
              showCaret={animateTypewriter && typedCount < fullBody.length}
              bodyClassName={`${fontClass} text-lg sm:text-[21px] leading-[1.82] text-[#3A231B]`}
              accentDotClassName="bg-[#881337]"
              controlClassName="inline-flex items-center gap-1 px-3.5 py-2 rounded-full border border-[#DFC9A6] bg-[#FFFDF9] hover:bg-[#FAF2E6] text-xs font-semibold text-[#5B0E24] min-h-[44px] cursor-pointer disabled:opacity-35 disabled:cursor-default transition-colors"
            />
          </div>

          {/* Ornamental Heart Divider & Sender Signature */}
          <div className="relative z-10 mt-10 pt-6 border-t border-[#DFC9A6]/70 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="flex items-center gap-2 text-[#881337]/75">
              <Heart className="w-4 h-4 fill-[#881337] text-[#881337]" />
              <span className="h-px w-10 bg-[#C9A66B]" />
              <Sparkles className="w-3.5 h-3.5 text-[#B45309]" />
            </div>
            <div className="sm:text-right">
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#7C6356] font-semibold">
                Forever Yours,
              </p>
              <p className="font-sacramento text-4xl sm:text-5xl text-[#881337] leading-none mt-1">
                {config.senderName}
              </p>
            </div>
          </div>
        </motion.article>
      </div>
    </section>
  );
}

interface EternalReasonsSectionProps {
  config: SurpriseConfig;
}

const BLOSSOM_POSITIONS = [
  { x: 180, y: 74, petal: '#9F1239', core: '#FDE68A', scale: 1.06, stemEnd: '180,220' },
  { x: 112, y: 108, petal: '#BE123C', core: '#FEF08A', scale: 0.96, stemEnd: '174,230' },
  { x: 248, y: 106, petal: '#E11D48', core: '#FDE68A', scale: 0.96, stemEnd: '186,230' },
  { x: 74, y: 158, petal: '#DB2777', core: '#FDE68A', scale: 0.88, stemEnd: '170,240' },
  { x: 286, y: 158, petal: '#F43F5E', core: '#FEF08A', scale: 0.88, stemEnd: '190,240' },
  { x: 146, y: 154, petal: '#881337', core: '#FDE68A', scale: 0.94, stemEnd: '177,235' },
  { x: 214, y: 154, petal: '#9F1239', core: '#FDE68A', scale: 0.94, stemEnd: '183,235' },
  { x: 180, y: 196, petal: '#E11D48', core: '#FEF08A', scale: 0.9, stemEnd: '180,245' },
];

export function EternalReasonsSection({ config }: EternalReasonsSectionProps) {
  const reasons: LoveReason[] = (config.reasons || []).filter(
    (r) => Boolean(r.title?.trim()) || Boolean(r.message?.trim())
  );
  const exp = config.experience || {};
  const style: ReasonsDisplayStyle = exp.reasonsDisplayStyle || 'rose-bouquet';

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [revealedSet, setRevealedSet] = useState<Set<number>>(() => new Set([0]));

  if (reasons.length === 0) return null;

  const safeIndex = Math.min(selectedIndex, reasons.length - 1);
  const activeReason = reasons[safeIndex];

  const handleSelectReason = (idx: number) => {
    setSelectedIndex(idx);
    setRevealedSet((prev) => {
      const next = new Set(prev);
      next.add(idx);
      return next;
    });
    sound.playSparkleChime();
  };

  return (
    <section id="ell-reasons" className="py-12 sm:py-16 px-4 scroll-mt-24">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Heading */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.25em] font-semibold text-[#881337]">
            <Flower2 className="w-3.5 h-3.5 text-[#B45309]" />
            <span>What I Love About You</span>
          </div>
          <h2 className="font-cormorant text-3xl sm:text-4xl font-bold text-[#3E0D1D]">
            {reasons.length} Reasons My Heart Chooses You
          </h2>
          <p className="font-lora text-sm text-[#6B4E42]">
            {style === 'sequential-cards'
              ? 'Step through each heartfelt note card below'
              : style === 'glowing-hearts'
              ? 'Tap any crimson heart to reveal what makes you unforgettable'
              : 'Tap each blossom in the bouquet to read why I adore you'}
          </p>
        </div>

        {/* Display Style: Rose Bouquet / Wildflower Blossoms */}
        {(style === 'rose-bouquet' || style === 'wildflower-blossoms') && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Interactive SVG Bouquet Stage */}
            <div className="lg:col-span-6 rounded-3xl bg-[#FFFDF9] border border-[#DFC9A6] shadow-[0_18px_45px_rgba(74,14,34,0.09)] p-3 sm:p-5 lg:p-6 flex flex-col items-center">
              <svg viewBox="0 0 360 330" className="w-full max-w-[195px] sm:max-w-[260px] lg:max-w-[360px] h-auto overflow-visible">
                {/* Kraft / Cream Paper Cone Wrap */}
                <path
                  d="M112,212 L248,212 L195,316 C188,324 172,324 165,316 Z"
                  fill={style === 'wildflower-blossoms' ? '#EFE4D2' : '#EAD7BD'}
                  stroke="#C9A66B"
                  strokeWidth="1.5"
                />
                {/* Ribbon Bow */}
                <path
                  d="M156,246 Q180,256 204,246"
                  fill="none"
                  stroke="#881337"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                <circle cx="180" cy="249" r="6" fill="#9F1239" stroke="#FDE68A" strokeWidth="1.5" />

                {/* Foliage & Stems */}
                {reasons.map((_, idx) => {
                  const pos = BLOSSOM_POSITIONS[idx % BLOSSOM_POSITIONS.length];
                  const offsetX = idx >= BLOSSOM_POSITIONS.length ? ((idx % 3) - 1) * 18 : 0;
                  const offsetY = idx >= BLOSSOM_POSITIONS.length ? -16 : 0;
                  const bx = pos.x + offsetX;
                  const by = pos.y + offsetY;
                  return (
                    <g key={`stem-${idx}`}>
                      <path
                        d={`M${bx},${by + 16} Q${(bx + 180) / 2},195 180,235`}
                        fill="none"
                        stroke={style === 'wildflower-blossoms' ? '#4D7C5D' : '#3F6E4E'}
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                      <ellipse
                        cx={(bx + 180) / 2 - 8}
                        cy={(by + 220) / 2}
                        rx="9"
                        ry="4"
                        transform={`rotate(-28 ${(bx + 180) / 2 - 8} ${(by + 220) / 2})`}
                        fill="#5B8C6B"
                        opacity="0.7"
                      />
                    </g>
                  );
                })}

                {/* Interactive Blooms */}
                {reasons.map((reason, idx) => {
                  const pos = BLOSSOM_POSITIONS[idx % BLOSSOM_POSITIONS.length];
                  const offsetX = idx >= BLOSSOM_POSITIONS.length ? ((idx % 3) - 1) * 18 : 0;
                  const offsetY = idx >= BLOSSOM_POSITIONS.length ? -16 : 0;
                  const bx = pos.x + offsetX;
                  const by = pos.y + offsetY;
                  const isActive = idx === safeIndex;
                  const isSeen = revealedSet.has(idx);
                  const petalFill =
                    style === 'wildflower-blossoms'
                      ? idx % 2 === 0
                        ? '#D97706'
                        : '#BE123C'
                      : pos.petal;

                  return (
                    <g
                      key={reason.id || idx}
                      transform={`translate(${bx}, ${by}) scale(${isActive ? pos.scale * 1.16 : pos.scale})`}
                      onClick={() => handleSelectReason(idx)}
                      role="button"
                      tabIndex={0}
                      aria-label={`Read reason ${idx + 1}: ${reason.title}`}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleSelectReason(idx);
                        }
                      }}
                      className="cursor-pointer transition-transform duration-300 focus:outline-none"
                    >
                      {isActive && (
                        <circle
                          r="30"
                          fill="none"
                          stroke="#D4AF37"
                          strokeWidth="2"
                          strokeDasharray="4 3"
                        />
                      )}
                      {/* 5 layered petals */}
                      {[0, 72, 144, 216, 288].map((deg) => (
                        <ellipse
                          key={deg}
                          cx="0"
                          cy="-12"
                          rx={style === 'wildflower-blossoms' ? '8' : '11'}
                          ry="13"
                          transform={`rotate(${deg})`}
                          fill={petalFill}
                          opacity={isActive ? 1 : isSeen ? 0.9 : 0.78}
                          stroke="#FFFDF9"
                          strokeWidth="1"
                        />
                      ))}
                      <circle r="8.5" fill={pos.core} stroke="#881337" strokeWidth="1" />
                      <text
                        x="0"
                        y="3.5"
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fill="#4A0E22"
                      >
                        {idx + 1}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* Quick numbered blossom pills (tablet/desktop; mobile taps bouquet or Prev/Next) */}
              <div className="hidden sm:flex flex-wrap justify-center gap-1.5 pt-2">
                {reasons.map((r, idx) => (
                  <button
                    key={r.id || idx}
                    type="button"
                    onClick={() => handleSelectReason(idx)}
                    className={`min-w-[36px] min-h-[36px] px-2.5 rounded-full text-xs font-semibold transition-all cursor-pointer border ${
                      idx === safeIndex
                        ? 'bg-[#881337] text-white border-[#881337] shadow-xs'
                        : revealedSet.has(idx)
                        ? 'bg-[#FBF3E8] text-[#7F1D3A] border-[#C9A66B]'
                        : 'bg-white text-[#6B4E42] border-[#E6D7C3] hover:border-[#881337]'
                    }`}
                  >
                    #{idx + 1}
                  </button>
                ))}
              </div>
            </div>

            {/* Revealed Reason Card */}
            <div className="lg:col-span-6">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeReason.id || safeIndex}
                  initial={{ opacity: 0, x: 14 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -14 }}
                  transition={{ duration: 0.3 }}
                  className="rounded-3xl bg-[#FFFDF9] border border-[#DFC9A6] shadow-[0_20px_50px_rgba(74,14,34,0.1)] p-4 sm:p-6 lg:p-9 space-y-3 sm:space-y-4 relative overflow-hidden"
                >
                  <div className="flex items-center justify-between border-b border-[#E6D7C3] pb-2 sm:pb-3">
                    <span className="text-[11px] uppercase tracking-[0.22em] font-semibold text-[#881337]">
                      Blossom {safeIndex + 1} of {reasons.length}
                    </span>
                    <span className="text-[11px] text-[#7C6356] font-medium">
                      {revealedSet.size}/{reasons.length} opened
                    </span>
                  </div>

                  <div className="space-y-2 sm:space-y-3 min-h-[96px] sm:min-h-[140px]">
                    <h3 className="font-cormorant text-xl sm:text-2xl lg:text-3xl font-bold text-[#3E0D1D] leading-snug">
                      {activeReason.title}
                    </h3>
                    <p className="font-lora text-sm sm:text-base lg:text-lg text-[#442C22] leading-relaxed">
                      {activeReason.message}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-[#E6D7C3]">
                    <button
                      type="button"
                      onClick={() => handleSelectReason((safeIndex - 1 + reasons.length) % reasons.length)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#DFC9A6] bg-[#FAF6F0] hover:bg-[#F3E8D8] text-xs font-semibold text-[#5B0E24] cursor-pointer min-h-[44px]"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>Previous</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectReason((safeIndex + 1) % reasons.length)}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#881337] hover:bg-[#9F1239] text-white text-xs font-semibold cursor-pointer min-h-[44px]"
                    >
                      <span>Next Blossom</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        )}

        {/* Display Style: Glowing Hearts */}
        {style === 'glowing-hearts' && (
          <MobileSlideDeck
            items={reasons}
            itemLabel="Reason"
            tone="burgundy"
            desktopClassName="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
            getKey={(reason, idx) => reason.id || idx}
            renderItem={(reason, idx) => {
              const isOpen = revealedSet.has(idx);
              return (
                <motion.button
                  key={reason.id || idx}
                  type="button"
                  onClick={() => handleSelectReason(idx)}
                  whileHover={{ y: -3 }}
                  className={`w-full p-5 sm:p-6 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between min-h-[165px] ${
                    isOpen
                      ? 'bg-[#FFFDF9] border-[#C9A66B] shadow-[0_14px_34px_rgba(136,19,55,0.1)]'
                      : 'bg-[#F8EFE2] border-[#DFC9A6] hover:border-[#881337]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-[11px] uppercase tracking-[0.2em] font-semibold text-[#881337]">
                      Reason #{idx + 1}
                    </span>
                    <Heart
                      className={`w-5 h-5 transition-transform ${
                        isOpen ? 'fill-[#881337] text-[#881337] scale-110' : 'text-[#9F1239]/50'
                      }`}
                    />
                  </div>
                  {isOpen ? (
                    <div className="space-y-1.5">
                      <h3 className="font-cormorant text-xl font-bold text-[#3E0D1D]">{reason.title}</h3>
                      <p className="font-lora text-sm text-[#442C22] leading-relaxed">{reason.message}</p>
                    </div>
                  ) : (
                    <div className="my-auto text-center py-4">
                      <p className="font-cormorant italic text-lg text-[#7F1D3A]">
                        Tap heart to reveal...
                      </p>
                    </div>
                  )}
                </motion.button>
              );
            }}
          />
        )}

        {/* Display Style: Sequential One-by-One Cards */}
        {style === 'sequential-cards' && (
          <div className="max-w-2xl mx-auto">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeReason.id || safeIndex}
                initial={{ opacity: 0, y: 12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -12, scale: 0.98 }}
                transition={{ duration: 0.35 }}
                className="rounded-3xl bg-[#FFFDF9] border border-[#DFC9A6] shadow-[0_22px_50px_rgba(74,14,34,0.12)] p-8 sm:p-10 text-center space-y-5"
              >
                <div className="w-12 h-12 rounded-full bg-[#F6E9D8] border border-[#DFC9A6] flex items-center justify-center mx-auto text-[#881337]">
                  <Heart className="w-5 h-5 fill-[#881337]" />
                </div>
                <div className="text-[11px] uppercase tracking-[0.24em] font-semibold text-[#881337]">
                  Reason {safeIndex + 1} of {reasons.length}
                </div>
                <h3 className="font-cormorant text-3xl sm:text-4xl font-bold text-[#3E0D1D]">
                  {activeReason.title}
                </h3>
                <p className="font-lora text-base sm:text-lg text-[#442C22] leading-relaxed max-w-xl mx-auto">
                  {activeReason.message}
                </p>

                <div className="flex items-center justify-center gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => handleSelectReason((safeIndex - 1 + reasons.length) % reasons.length)}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full border border-[#DFC9A6] bg-[#FAF6F0] hover:bg-[#F3E8D8] text-xs font-semibold text-[#5B0E24] cursor-pointer min-h-[44px]"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Previous</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectReason((safeIndex + 1) % reasons.length)}
                    className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full bg-[#881337] hover:bg-[#9F1239] text-white text-xs font-semibold cursor-pointer min-h-[44px]"
                  >
                    <span>Next Reason</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        )}
      </div>
    </section>
  );
}

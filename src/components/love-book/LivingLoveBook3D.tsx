import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FastForward,
  Heart,
  MapPin,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { SurpriseConfig } from '../../types';
import { sound } from '../../utils/audio';
import {
  BookAmbientMotif,
  CompiledLoveBook,
  LoveBookHighlight,
  LoveBookPage,
  LoveBookThemeSpec,
  buildLoveBookData,
} from './loveBookThemes';

interface LivingLoveBook3DProps {
  config: SurpriseConfig;
  sectionId?: string;
  className?: string;
}

type BookPhase = 'closed' | 'opening' | 'open' | 'closing';

interface TurnAnimationState {
  dir: 1 | -1;
  progress: number; // 0 -> 1
  isDragging: boolean;
}

interface SlicedPageText {
  title: string;
  subtitle: string;
  body: string;
  highlights: LoveBookHighlight[];
  quote: string;
  signature: string;
  activeSegment:
    | 'title'
    | 'subtitle'
    | 'body'
    | 'highlights'
    | 'quote'
    | 'signature'
    | 'done';
  isComplete: boolean;
}

function getPageTotalChars(page: LoveBookPage): number {
  let total = 0;
  total += page.title.length;
  if (page.subtitle) total += page.subtitle.length;
  total += page.body.length;
  if (page.highlights) {
    for (const h of page.highlights) {
      total += h.title.length + h.text.length;
    }
  }
  if (page.quote) total += page.quote.length;
  if (page.signature) total += page.signature.length;
  return total;
}

function slicePageText(page: LoveBookPage, charBudget: number): SlicedPageText {
  let rem = Math.max(0, Math.floor(charBudget));

  const take = (str: string | undefined): { text: string; active: boolean } => {
    if (!str) return { text: '', active: false };
    if (rem <= 0) return { text: '', active: false };
    if (rem >= str.length) {
      rem -= str.length;
      return { text: str, active: false };
    }
    const partial = str.slice(0, rem);
    rem = 0;
    return { text: partial, active: true };
  };

  let activeSegment: SlicedPageText['activeSegment'] = 'done';

  const t = take(page.title);
  if (t.active) activeSegment = 'title';

  const sub = take(page.subtitle);
  if (sub.active && activeSegment === 'done') activeSegment = 'subtitle';

  const b = take(page.body);
  if (b.active && activeSegment === 'done') activeSegment = 'body';

  const highlights: LoveBookHighlight[] = [];
  if (page.highlights) {
    for (const item of page.highlights) {
      const ht = take(item.title);
      if (ht.active && activeSegment === 'done') activeSegment = 'highlights';
      const hx = take(item.text);
      if (hx.active && activeSegment === 'done') activeSegment = 'highlights';
      if (ht.text || hx.text) {
        highlights.push({ title: ht.text, text: hx.text });
      }
    }
  }

  const q = take(page.quote);
  if (q.active && activeSegment === 'done') activeSegment = 'quote';

  const sig = take(page.signature);
  if (sig.active && activeSegment === 'done') activeSegment = 'signature';

  const totalChars = getPageTotalChars(page);
  const isComplete = charBudget >= totalChars;

  return {
    title: t.text,
    subtitle: sub.text,
    body: b.text,
    highlights,
    quote: q.text,
    signature: sig.text,
    activeSegment: isComplete ? 'done' : activeSegment,
    isComplete,
  };
}

function CoverCornerFiligree({ color, className = '' }: { color: string; className?: string }) {
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M2 22V6C2 3.79 3.79 2 6 2H22"
        stroke={color}
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M6 15V7.5C6 6.67 6.67 6 7.5 6H15"
        stroke={color}
        strokeWidth="0.9"
        strokeOpacity="0.7"
        strokeLinecap="round"
      />
      <circle cx="9.5" cy="9.5" r="1.4" fill={color} fillOpacity="0.85" />
    </svg>
  );
}

function CategoryFinaleEmblem({ occasion }: { occasion: LoveBookThemeSpec['occasion'] }) {
  if (occasion === 'proposal') {
    return (
      <div className="flex justify-center py-2">
        <svg width="84" height="58" viewBox="0 0 84 58" fill="none" aria-label="Glowing diamond ring emblem">
          <circle cx="42" cy="35" r="16" stroke="#B45309" strokeWidth="2.8" />
          <circle cx="42" cy="35" r="13.5" stroke="#F2D29B" strokeWidth="1" strokeDasharray="3 3" />
          <polygon points="42,7 51,16 42,24 33,16" fill="#FAF6F0" stroke="#7C3AED" strokeWidth="1.5" />
          <path d="M16 14L18 19L23 21L18 23L16 28L14 23L9 21L14 19Z" fill="#D4AF37" fillOpacity="0.7" />
          <path d="M68 12L69.5 16L73.5 17.5L69.5 19L68 23L66.5 19L62.5 17.5L66.5 16Z" fill="#D4AF37" fillOpacity="0.7" />
        </svg>
      </div>
    );
  }
  if (occasion === 'marriage-anniversary') {
    return (
      <div className="flex justify-center py-2">
        <svg width="96" height="52" viewBox="0 0 96 52" fill="none" aria-label="Interlocking wedding rings">
          <circle cx="38" cy="26" r="16" stroke="#B8924A" strokeWidth="3.2" />
          <circle cx="58" cy="26" r="16" stroke="#8F6B29" strokeWidth="3.2" />
          <path d="M48 6L50 11L55 13L50 15L48 20L46 15L41 13L46 11Z" fill="#D4AF37" fillOpacity="0.75" />
        </svg>
      </div>
    );
  }
  if (occasion === 'birthday') {
    return (
      <div className="flex justify-center py-2">
        <svg width="88" height="52" viewBox="0 0 88 52" fill="none" aria-label="Birthday celebration emblem">
          <path
            d="M44 8L47.5 19.5L59 23L47.5 26.5L44 38L40.5 26.5L29 23L40.5 19.5Z"
            fill="#D4235C"
            fillOpacity="0.88"
          />
          <circle cx="20" cy="18" r="2.6" fill="#E8A23D" />
          <circle cx="68" cy="18" r="2.6" fill="#E8A23D" />
          <circle cx="26" cy="39" r="2" fill="#D4235C" fillOpacity="0.6" />
          <circle cx="62" cy="39" r="2" fill="#D4235C" fillOpacity="0.6" />
        </svg>
      </div>
    );
  }
  return (
    <div className="flex justify-center py-2">
      <svg width="82" height="52" viewBox="0 0 82 52" fill="none" aria-label="Crimson heart seal emblem">
        <circle cx="41" cy="26" r="20" fill="#881337" fillOpacity="0.12" stroke="#D4AF37" strokeWidth="1.2" />
        <path
          d="M41 37.5C41 37.5 26 28.4 26 19.8C26 15.6 29.3 12.5 33.4 12.5C36.4 12.5 39.2 14.3 41 16.9C42.8 14.3 45.6 12.5 48.6 12.5C52.7 12.5 56 15.6 56 19.8C56 28.4 41 37.5 41 37.5Z"
          fill="#881337"
        />
      </svg>
    </div>
  );
}

function BookAmbientParticles({
  motif,
  enabled,
}: {
  motif: BookAmbientMotif;
  enabled: boolean;
}) {
  const seeds = useMemo(
    () =>
      Array.from({ length: 10 }, (_, idx) => ({
        id: idx,
        left: `${6 + ((idx * 17) % 88)}%`,
        top: `${4 + ((idx * 13) % 58)}%`,
        delay: `${(idx * 0.7) % 5.5}s`,
      })),
    []
  );

  if (!enabled) return null;

  const symbol =
    motif === 'petals' ? '❀' : motif === 'stars' ? '✦' : motif === 'floral' ? '❦' : '✧';
  const colorClass =
    motif === 'petals'
      ? 'text-[#9F1239]/45'
      : motif === 'stars'
        ? 'text-[#F2D29B]/55'
        : motif === 'floral'
          ? 'text-[#B8924A]/45'
          : 'text-[#D4235C]/45';

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {seeds.map((s) => (
        <span
          key={s.id}
          className={`lovebook-ambient-particle absolute text-sm select-none ${colorClass}`}
          style={{ left: s.left, top: s.top, animationDelay: s.delay }}
        >
          {symbol}
        </span>
      ))}
    </div>
  );
}

interface PageSurfaceProps {
  page: LoveBookPage;
  pageNumber: number;
  totalPages: number;
  theme: LoveBookThemeSpec;
  side: 'left' | 'right' | 'single';
  charBudget: number;
  isFinalePage: boolean;
  onCloseBook?: () => void;
  onReplayBook?: () => void;
}

function BookPageSurface({
  page,
  pageNumber,
  totalPages,
  theme,
  side,
  charBudget,
  isFinalePage,
  onCloseBook,
  onReplayBook,
}: PageSurfaceProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [page.photoUrl]);

  const sliced = useMemo(() => slicePageText(page, charBudget), [page, charBudget]);
  const isHandwritingPage = page.fontMode === 'handwriting';
  const showPhoto = Boolean(page.photoUrl) && charBudget > Math.min(8, page.title.length);

  const gutterShadowStyle =
    side === 'left'
      ? 'inset -18px 0 28px -18px rgba(44, 24, 16, 0.22)'
      : side === 'right'
        ? 'inset 18px 0 28px -18px rgba(44, 24, 16, 0.24)'
        : 'inset 14px 0 22px -16px rgba(44, 24, 16, 0.20)';

  const inkCursorColor =
    theme.occasion === 'proposal'
      ? 'bg-[#6D28D9]'
      : theme.occasion === 'marriage-anniversary'
        ? 'bg-[#9A742B]'
        : 'bg-[#9F1239]';

  return (
    <div
      className={`relative w-full h-full flex flex-col justify-between p-3 sm:p-6 md:p-7 overflow-hidden select-none ${
        side === 'left' ? theme.paperAltBgClass : theme.paperBgClass
      } ${theme.inkClass}`}
      style={{
        boxShadow: gutterShadowStyle,
        borderColor: theme.paperBorderColor,
      }}
    >
      {/* Subtle Paper Grain & Optional Ruled Lines */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 lovebook-paper-grain opacity-[0.045]" />
      {page.sideRole === 'letter' && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-3.5 sm:inset-5 lovebook-ruled-paper opacity-65" />
      )}

      {/* Subtle Inner Ornamental Border */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-1.5 sm:inset-3 border rounded-sm"
        style={{ borderColor: theme.paperBorderColor }}
      />

      {/* Top Meta Row */}
      <div className="relative z-10 flex items-center justify-between gap-2 pb-1.5 sm:pb-2 border-b border-black/10 shrink-0">
        <span className={`text-[9.5px] sm:text-[11px] uppercase tracking-[0.18em] font-semibold truncate ${theme.accentTextClass}`}>
          {page.chapterTag}
        </span>
        {page.dateLabel && (
          <span className={`text-[9.5px] sm:text-[11px] font-medium tabular-nums-clean shrink-0 ${theme.inkMutedClass}`}>
            {page.dateLabel}
          </span>
        )}
      </div>

      {/* Main Page Content (Initially Blank -> Live Printed) */}
      <div className="relative z-10 flex-1 min-h-0 py-2 sm:py-3 flex flex-col justify-center space-y-1.5 sm:space-y-2.5 overflow-y-auto no-scrollbar">
        {charBudget === 0 ? (
          <div className="min-h-[100px] sm:min-h-[160px] flex items-center justify-center">
            <span className={`text-xs italic opacity-45 ${theme.inkMutedClass}`}>
              Writing your page...
            </span>
          </div>
        ) : (
          <>
            {isFinalePage && <CategoryFinaleEmblem occasion={theme.occasion} />}

            {/* Title */}
            {(sliced.title || sliced.activeSegment === 'title') && (
              <div className="space-y-1">
                <h3
                  className={`${
                    isHandwritingPage ? theme.scriptFontClass : theme.headingFontClass
                  } text-lg sm:text-2xl md:text-[26px] font-bold leading-snug ${theme.inkClass}`}
                >
                  {sliced.title}
                  {sliced.activeSegment === 'title' && (
                    <span className={`lovebook-ink-caret ${inkCursorColor}`} aria-hidden="true" />
                  )}
                </h3>

                {(sliced.subtitle || sliced.activeSegment === 'subtitle') && (
                  <p className={`text-[11px] sm:text-sm italic ${theme.accentTextClass}`}>
                    {sliced.subtitle}
                    {sliced.activeSegment === 'subtitle' && (
                      <span className={`lovebook-ink-caret ${inkCursorColor}`} aria-hidden="true" />
                    )}
                  </p>
                )}
              </div>
            )}

            {/* Archival Memory Photograph Frame */}
            {page.photoUrl && (
              <div
                className={`transition-all duration-500 ${
                  showPhoto ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2 pointer-events-none'
                }`}
              >
                <div className="mx-auto max-w-[180px] sm:max-w-[245px] bg-white p-1.5 pb-2 sm:p-2 sm:pb-3 rounded-sm shadow-[0_6px_18px_rgba(28,25,23,0.12)] border border-black/10 -rotate-[0.8deg]">
                  {!imgFailed ? (
                    <img
                      loading="lazy"
                      decoding="async"
                      src={page.photoUrl}
                      alt={page.photoCaption || page.title}
                      referrerPolicy="no-referrer"
                      onError={() => setImgFailed(true)}
                      className="w-full h-24 sm:h-32 md:h-36 object-cover rounded-[2px]"
                    />
                  ) : (
                    <div className="w-full h-24 sm:h-32 md:h-36 bg-[#FAF3EB] flex flex-col items-center justify-center gap-1 text-center px-2">
                      <Heart className={`w-4 h-4 sm:w-5 sm:h-5 ${theme.accentTextClass}`} />
                      <span className={`text-[11px] font-medium ${theme.inkMutedClass}`}>
                        {page.photoCaption || page.title}
                      </span>
                    </div>
                  )}
                  {(page.photoCaption || page.locationLabel) && (
                    <div className="pt-1 flex items-center justify-between gap-1.5 text-[9.5px] sm:text-[10px] text-[#574A3E]">
                      <span className="truncate font-medium italic">
                        {page.photoCaption}
                      </span>
                      {page.locationLabel && (
                        <span className="inline-flex items-center gap-0.5 shrink-0 opacity-80">
                          <MapPin className="w-2.5 h-2.5" />
                          {page.locationLabel}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Prose Body */}
            {(sliced.body || sliced.activeSegment === 'body') && (
              <p
                className={`${theme.bodyFontClass} text-[12px] sm:text-[14px] md:text-[14.5px] leading-[1.52] sm:leading-[1.68] whitespace-pre-line ${theme.inkClass}`}
              >
                {sliced.body}
                {sliced.activeSegment === 'body' && (
                  <span className={`lovebook-ink-caret ${inkCursorColor}`} aria-hidden="true" />
                )}
              </p>
            )}

            {/* Highlights List (Reasons / Wishes / Promises) */}
            {sliced.highlights.length > 0 && (
              <div className="space-y-1.5 sm:space-y-2 pt-0.5">
                {sliced.highlights.map((h, i) => (
                  <div
                    key={`${page.id}-hl-${i}`}
                    className="rounded-lg bg-white/60 border border-black/8 px-2.5 py-1.5 sm:px-3 sm:py-2 space-y-0.5"
                  >
                    <p className={`text-[11.5px] sm:text-[13px] font-bold flex items-center gap-1.5 ${theme.accentTextClass}`}>
                      <Sparkles className="w-3 h-3 shrink-0" />
                      <span>{h.title}</span>
                    </p>
                    {h.text && (
                      <p className={`text-[11px] sm:text-xs leading-snug sm:leading-relaxed ${theme.inkMutedClass}`}>
                        {h.text}
                      </p>
                    )}
                  </div>
                ))}
                {sliced.activeSegment === 'highlights' && (
                  <span className={`lovebook-ink-caret ${inkCursorColor}`} aria-hidden="true" />
                )}
              </div>
            )}

            {/* Script Quote */}
            {(sliced.quote || sliced.activeSegment === 'quote') && (
              <p
                className={`${theme.scriptFontClass} text-base sm:text-xl leading-snug pt-0.5 ${theme.accentTextClass}`}
              >
                “{sliced.quote}”
                {sliced.activeSegment === 'quote' && (
                  <span className={`lovebook-ink-caret ${inkCursorColor}`} aria-hidden="true" />
                )}
              </p>
            )}

            {/* Signature */}
            {(sliced.signature || sliced.activeSegment === 'signature') && (
              <div className="pt-1 text-right">
                <span className={`${theme.scriptFontClass} text-xl sm:text-2xl ${theme.inkClass}`}>
                  — {sliced.signature}
                </span>
                {sliced.activeSegment === 'signature' && (
                  <span className={`lovebook-ink-caret ${inkCursorColor}`} aria-hidden="true" />
                )}
              </div>
            )}

            {/* Subtle Final Page Close & Replay Actions */}
            {isFinalePage && sliced.isComplete && (onCloseBook || onReplayBook) && (
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                {onCloseBook && (
                  <button
                    type="button"
                    data-book-control="true"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseBook();
                    }}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer min-h-[40px] transition ${theme.ctaBgClass} ${theme.ctaTextClass} shadow-sm`}
                  >
                    <X className="w-3.5 h-3.5" />
                    <span className="whitespace-nowrap">Close Book</span>
                  </button>
                )}
                {onReplayBook && (
                  <button
                    type="button"
                    data-book-control="true"
                    onClick={(e) => {
                      e.stopPropagation();
                      onReplayBook();
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-black/15 bg-white/80 hover:bg-white text-xs font-semibold text-stone-800 cursor-pointer min-h-[40px] transition"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span className="whitespace-nowrap">Replay Book</span>
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Page Footer */}
      <div className="relative z-10 flex items-center justify-between pt-1.5 sm:pt-2 border-t border-black/10 text-[9.5px] sm:text-[11px] shrink-0">
        <span className={`inline-flex items-center gap-1 ${theme.inkMutedClass}`}>
          {sliced.isComplete ? (
            <>
              <Heart className={`w-3 h-3 fill-current ${theme.accentTextClass}`} />
              <span>Page complete</span>
            </>
          ) : (
            <span>Inscribing...</span>
          )}
        </span>
        <span className={`font-medium tabular-nums-clean ${theme.inkMutedClass}`}>
          {pageNumber} / {totalPages}
        </span>
      </div>
    </div>
  );
}

export function LivingLoveBook3D({
  config,
  sectionId = 'living-love-book',
  className = '',
}: LivingLoveBook3DProps) {
  const compiled: CompiledLoveBook = useMemo(() => buildLoveBookData(config), [config]);
  const { theme, pages } = compiled;

  const [isMobileSingle, setIsMobileSingle] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [isLowMemory, setIsLowMemory] = useState(false);

  const [bookPhase, setBookPhase] = useState<BookPhase>('closed');
  const [activeStep, setActiveStep] = useState(0); // desktop: spreadIdx; mobile: pageIdx
  const [turnAnim, setTurnAnim] = useState<TurnAnimationState | null>(null);
  const [skippedSteps, setSkippedSteps] = useState<Record<number, boolean>>({});
  const [printedCount, setPrintedCount] = useState(0);
  const [replaySeed, setReplaySeed] = useState(0);

  const bookStageRef = useRef<HTMLDivElement | null>(null);
  const rafTurnRef = useRef<number | null>(null);
  const rafPrintRef = useRef<number | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const dragInfoRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startTime: number;
    bookWidth: number;
    direction: 1 | -1;
    canTurn: boolean;
    activeDrag: boolean;
    verticalScroll: boolean;
  } | null>(null);

  // Respect mobile viewport, reduced motion & low memory heuristics
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mqMobile = window.matchMedia('(max-width: 767px)');
    const syncMobile = () => {
      setIsMobileSingle(mqMobile.matches);
    };
    syncMobile();
    mqMobile.addEventListener('change', syncMobile);

    const mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setPrefersReducedMotion(mqMotion.matches);
    syncMotion();
    mqMotion.addEventListener('change', syncMotion);

    const navMem = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
    if (typeof navMem === 'number' && navMem <= 2) {
      setIsLowMemory(true);
    }

    return () => {
      mqMobile.removeEventListener('change', syncMobile);
      mqMotion.removeEventListener('change', syncMotion);
    };
  }, []);

  const totalSteps = isMobileSingle ? pages.length : Math.ceil(pages.length / 2);
  const safeStep = Math.min(activeStep, Math.max(0, totalSteps - 1));
  const hasPrev = safeStep > 0;
  const hasNext = safeStep < totalSteps - 1;

  // Keep activeStep bounded when viewport flips between desktop & mobile
  useEffect(() => {
    setActiveStep((prev) => Math.min(prev, Math.max(0, totalSteps - 1)));
  }, [totalSteps]);

  // Cleanup animations & timers on unmount
  useEffect(() => {
    return () => {
      if (rafTurnRef.current) cancelAnimationFrame(rafTurnRef.current);
      if (rafPrintRef.current) cancelAnimationFrame(rafPrintRef.current);
      if (openTimerRef.current) clearTimeout(openTimerRef.current);
    };
  }, []);

  const getSpreadPages = useCallback(
    (stepIdx: number): { left: LoveBookPage | null; right: LoveBookPage | null } => {
      if (isMobileSingle) {
        return { left: null, right: pages[stepIdx] || null };
      }
      const left = pages[stepIdx * 2] || null;
      const right = pages[stepIdx * 2 + 1] || null;
      return { left, right };
    },
    [isMobileSingle, pages]
  );

  const visibleNow = useMemo(() => getSpreadPages(safeStep), [getSpreadPages, safeStep]);
  const leftCharsTotal = visibleNow.left ? getPageTotalChars(visibleNow.left) : 0;
  const rightCharsTotal = visibleNow.right ? getPageTotalChars(visibleNow.right) : 0;
  const combinedStepChars = leftCharsTotal + rightCharsTotal;

  // Live Character-by-Character Ink Printing Effect
  useEffect(() => {
    if (rafPrintRef.current) {
      cancelAnimationFrame(rafPrintRef.current);
      rafPrintRef.current = null;
    }

    if (bookPhase !== 'open' || turnAnim !== null) {
      return;
    }

    if (prefersReducedMotion || skippedSteps[safeStep]) {
      setPrintedCount(combinedStepChars);
      return;
    }

    setPrintedCount(0);
    let current = 0;
    let lastTs = performance.now();
    let accum = 0;

    const fullTextStream = [
      visibleNow.left?.title || '',
      visibleNow.left?.subtitle || '',
      visibleNow.left?.body || '',
      ...(visibleNow.left?.highlights?.map((h) => h.title + h.text) || []),
      visibleNow.left?.quote || '',
      visibleNow.left?.signature || '',
      visibleNow.right?.title || '',
      visibleNow.right?.subtitle || '',
      visibleNow.right?.body || '',
      ...(visibleNow.right?.highlights?.map((h) => h.title + h.text) || []),
      visibleNow.right?.quote || '',
      visibleNow.right?.signature || '',
    ].join('');

    const stepLoop = (now: number) => {
      const dt = Math.min(80, now - lastTs);
      lastTs = now;
      accum += dt;

      const ch = fullTextStream[current] || '';
      const stepDelay = ch === '\n' ? 75 : ch === '.' || ch === '!' || ch === '?' ? 55 : 24;

      if (accum >= stepDelay) {
        const charsToAdvance = Math.max(1, Math.floor(accum / stepDelay));
        accum = accum % stepDelay;
        current = Math.min(combinedStepChars, current + charsToAdvance);
        setPrintedCount(current);
      }

      if (current < combinedStepChars) {
        rafPrintRef.current = requestAnimationFrame(stepLoop);
      } else {
        rafPrintRef.current = null;
      }
    };

    rafPrintRef.current = requestAnimationFrame(stepLoop);

    return () => {
      if (rafPrintRef.current) {
        cancelAnimationFrame(rafPrintRef.current);
        rafPrintRef.current = null;
      }
    };
  }, [
    bookPhase,
    turnAnim,
    safeStep,
    replaySeed,
    skippedSteps,
    prefersReducedMotion,
    combinedStepChars,
    visibleNow.left,
    visibleNow.right,
  ]);

  const handleOpenBook = () => {
    if (bookPhase !== 'closed') return;
    sound.primeAudio();
    sound.playPageTurn();
    setTimeout(() => sound.playSparkleChime(), 160);
    setActiveStep(0);
    setSkippedSteps({});
    setPrintedCount(0);

    if (prefersReducedMotion) {
      setBookPhase('open');
      return;
    }

    if (openTimerRef.current) clearTimeout(openTimerRef.current);
    setBookPhase('opening');
    openTimerRef.current = window.setTimeout(() => {
      setBookPhase('open');
      openTimerRef.current = null;
    }, 620);
  };

  const handleCloseBook = () => {
    if (bookPhase !== 'open' || turnAnim) return;
    sound.playPageTurn();
    if (prefersReducedMotion) {
      setBookPhase('closed');
      return;
    }
    if (openTimerRef.current) clearTimeout(openTimerRef.current);
    setBookPhase('closing');
    openTimerRef.current = window.setTimeout(() => {
      setBookPhase('closed');
      setActiveStep(0);
      setSkippedSteps({});
      openTimerRef.current = null;
    }, 580);
  };

  const handleReplayBook = () => {
    sound.playSparkleChime();
    setSkippedSteps({});
    setPrintedCount(0);
    setActiveStep(0);
    setReplaySeed((s) => s + 1);
  };

  const handleSkipAnimation = () => {
    setSkippedSteps((prev) => ({ ...prev, [safeStep]: true }));
    setPrintedCount(combinedStepChars);
    sound.playPop();
  };

  const animateTurnTo = useCallback(
    (dir: 1 | -1, startProgress = 0, complete: boolean) => {
      if (rafTurnRef.current) cancelAnimationFrame(rafTurnRef.current);

      if (prefersReducedMotion) {
        setTurnAnim(null);
        if (complete) {
          sound.playPageTurn();
          setActiveStep((s) => Math.max(0, Math.min(totalSteps - 1, s + dir)));
        }
        return;
      }

      const target = complete ? 1 : 0;
      const duration = Math.max(180, Math.abs(target - startProgress) * 460);
      const t0 = performance.now();

      if (complete) {
        sound.playPageTurn();
      }

      const tick = (now: number) => {
        const rawT = Math.min(1, (now - t0) / duration);
        // Smooth ease-out cubic
        const eased = 1 - Math.pow(1 - rawT, 3);
        const curProgress = startProgress + (target - startProgress) * eased;

        if (rawT < 1) {
          setTurnAnim({ dir, progress: curProgress, isDragging: false });
          rafTurnRef.current = requestAnimationFrame(tick);
        } else {
          if (complete) {
            setActiveStep((s) => Math.max(0, Math.min(totalSteps - 1, s + dir)));
          }
          setTurnAnim(null);
          rafTurnRef.current = null;
        }
      };

      setTurnAnim({ dir, progress: startProgress, isDragging: false });
      rafTurnRef.current = requestAnimationFrame(tick);
    },
    [prefersReducedMotion, totalSteps]
  );

  const triggerStepTurn = useCallback(
    (dir: 1 | -1) => {
      if (bookPhase !== 'open' || turnAnim) return;
      if (dir === 1 && !hasNext) return;
      if (dir === -1 && !hasPrev) return;
      animateTurnTo(dir, 0, true);
    },
    [bookPhase, turnAnim, hasNext, hasPrev, animateTurnTo]
  );

  // Pointer Drag + Swipe + Tap Page Engine
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (bookPhase !== 'open' || turnAnim) return;
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('button, a, input, [data-book-control="true"]')) return;

    const rect = bookStageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;

    const relX = (e.clientX - rect.left) / rect.width;
    const initialDir: 1 | -1 = relX >= 0.45 ? 1 : -1;
    const canTurn = initialDir === 1 ? hasNext : hasPrev;

    dragInfoRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      bookWidth: rect.width,
      direction: initialDir,
      canTurn,
      activeDrag: false,
      verticalScroll: false,
    };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const info = dragInfoRef.current;
    if (!info || info.pointerId !== e.pointerId) return;

    const dx = e.clientX - info.startX;
    const dy = e.clientY - info.startY;
    if (!info.activeDrag && Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
      info.verticalScroll = true;
      return;
    }
    if (info.verticalScroll) return;

    if (!info.activeDrag && Math.abs(dx) > 8) {
      const dirFromSwipe: 1 | -1 = dx < 0 ? 1 : -1;
      const eligible = dirFromSwipe === 1 ? hasNext : hasPrev;
      if (!eligible) {
        dragInfoRef.current = null;
        return;
      }
      info.direction = dirFromSwipe;
      info.canTurn = true;
      info.activeDrag = true;
    }

    if (info.activeDrag) {
      const span = Math.max(140, info.bookWidth * (isMobileSingle ? 0.72 : 0.48));
      const rawP =
        info.direction === 1
          ? Math.max(0, -dx) / span
          : Math.max(0, dx) / span;
      const clamped = Math.max(0.01, Math.min(0.98, rawP));
      setTurnAnim({ dir: info.direction, progress: clamped, isDragging: true });
    }
  };

  const finishPointerInteraction = (e: React.PointerEvent<HTMLDivElement>) => {
    const info = dragInfoRef.current;
    if (!info || info.pointerId !== e.pointerId) return;
    dragInfoRef.current = null;

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}

    if (info.verticalScroll) return;

    const rect = bookStageRef.current?.getBoundingClientRect();
    const dx = e.clientX - info.startX;
    const elapsed = Math.max(1, performance.now() - info.startTime);
    const velocity = Math.abs(dx) / elapsed;

    if (info.activeDrag) {
      const span = Math.max(140, info.bookWidth * (isMobileSingle ? 0.72 : 0.48));
      const currentProgress = Math.max(0, Math.min(0.98, Math.abs(dx) / span));
      const shouldCommit = currentProgress > 0.22 || velocity > 0.45;
      animateTurnTo(info.direction, currentProgress, shouldCommit);
      return;
    }

    // Tap/Click fallback on page halves
    if (rect && rect.width > 0) {
      const tapRatio = (e.clientX - rect.left) / rect.width;
      const tapDir: 1 | -1 = tapRatio >= (isMobileSingle ? 0.35 : 0.5) ? 1 : -1;
      if (tapDir === 1 && hasNext) {
        triggerStepTurn(1);
      } else if (tapDir === -1 && hasPrev) {
        triggerStepTurn(-1);
      }
    }
  };

  // Compute Base & Turning Leaf Spreads cleanly
  const isTurningForward = turnAnim?.dir === 1;
  const isTurningBackward = turnAnim?.dir === -1;

  const nextStepPages = getSpreadPages(Math.min(totalSteps - 1, safeStep + 1));
  const prevStepPages = getSpreadPages(Math.max(0, safeStep - 1));

  // Underneath pages stay synchronized so zero flicker occurs during 3D curl
  const staticLeftPage = isTurningBackward ? prevStepPages.left : visibleNow.left;
  const staticRightPage = isTurningForward ? nextStepPages.right : visibleNow.right;

  // Turning leaf faces (Desktop 2-page curl)
  const leafFrontPage = isTurningForward ? visibleNow.right : prevStepPages.right;
  const leafBackPage = isTurningForward ? nextStepPages.left : visibleNow.left;

  const turnAngleDeg = turnAnim
    ? isTurningForward
      ? -180 * turnAnim.progress
      : -180 * (1 - turnAnim.progress)
    : 0;

  const curlArcFactor = turnAnim ? Math.sin(turnAnim.progress * Math.PI) : 0;

  const isPrintPending = bookPhase === 'open' && !turnAnim && printedCount < combinedStepChars;
  const currentStepLeftIdx = isMobileSingle ? -1 : safeStep * 2;
  const currentStepRightIdx = isMobileSingle ? safeStep : safeStep * 2 + 1;

  const isLeftFinale =
    visibleNow.left?.sideRole === 'finale' || visibleNow.left?.sideRole === 'proposal';
  const isRightFinale =
    visibleNow.right?.sideRole === 'finale' || visibleNow.right?.sideRole === 'proposal';

  return (
    <section
      id={sectionId}
      className={`relative z-10 max-w-5xl mx-auto px-2.5 sm:px-4 py-1 sm:py-3 ${className}`}
    >
      <div
        className={`relative rounded-2xl sm:rounded-3xl border ${theme.stageBorderClass} ${theme.stageBgClass} px-3 sm:px-7 py-3 sm:py-6 shadow-lg overflow-hidden`}
      >
        <BookAmbientParticles
          motif={theme.ambientMotif}
          enabled={!prefersReducedMotion && !isLowMemory}
        />

        {/* Compact Section Header */}
        <div className="relative z-10 text-center space-y-0.5 sm:space-y-1.5 mb-2.5 sm:mb-5">
          <p className={`text-[10px] sm:text-[11px] uppercase tracking-[0.2em] font-semibold ${theme.accentTextClass}`}>
            Interactive 3D Keepsake Edition
          </p>
          <h2 className={`${theme.headingFontClass} text-xl sm:text-3xl font-bold leading-tight ${theme.stageHeadingClass}`}>
            {compiled.coverTitle}
          </h2>
          <p className={`hidden sm:block text-xs max-w-xl mx-auto ${theme.occasion === 'proposal' ? 'text-[#C7B9A7]' : theme.inkMutedClass}`}>
            {bookPhase === 'closed'
              ? 'Tap the embossed cover to open the book and read every page written live for you.'
              : 'Tap page edges, drag across a corner, or swipe inside the book to turn each physical page.'}
          </p>
          <p className={`sm:hidden text-[11px] ${theme.occasion === 'proposal' ? 'text-[#C7B9A7]' : theme.inkMutedClass}`}>
            {bookPhase === 'closed'
              ? 'Tap cover to open keepsake book'
              : 'Tap or drag page edge to turn'}
          </p>
        </div>

        {/* 3D BOOK PERSPECTIVE VIEWPORT */}
        <div
          className="relative z-10 lovebook-perspective flex flex-col items-center"
          tabIndex={0}
          onKeyDown={(e) => {
            if (bookPhase !== 'open') return;
            if (e.key === 'ArrowRight') {
              e.preventDefault();
              triggerStepTurn(1);
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              triggerStepTurn(-1);
            }
          }}
        >
          {/* CLOSED / OPENING / CLOSING 3D BOOK */}
          {bookPhase !== 'open' ? (
            <div className="relative py-2 sm:py-4 flex justify-center w-full">
              {/* Soft Tabletop Drop Shadow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-1 w-[210px] sm:w-[310px] h-6 rounded-full bg-black/30 blur-xl"
              />

              <div
                role="button"
                tabIndex={0}
                aria-label={`${compiled.coverTitle} — ${compiled.coverPrompt}`}
                onClick={handleOpenBook}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenBook();
                  }
                }}
                className="relative w-[min(228px,64vw)] sm:w-[320px] h-[min(300px,46vh)] supports-[height:100dvh]:h-[min(300px,46dvh)] sm:h-[min(430px,62dvh)] lovebook-preserve-3d cursor-pointer group select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-r-2xl transition-transform duration-500 ease-out hover:-translate-y-1.5"
                style={{
                  transform:
                    bookPhase === 'opening'
                      ? 'rotateY(-6deg) rotateX(2deg) scale(1.03)'
                      : 'rotateY(-10deg) rotateX(4deg)',
                }}
              >
                {/* Back Hardcover */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 rounded-r-2xl rounded-l-md shadow-[0_26px_55px_rgba(0,0,0,0.34)]"
                  style={{
                    background: theme.backCoverBgStyle,
                    transform: 'translateZ(-16px) translateX(6px) translateY(5px)',
                  }}
                />

                {/* Visible Multi-Page Stack Thickness (Right + Bottom Edges) */}
                <div
                  aria-hidden="true"
                  className="absolute top-2 bottom-1.5 right-0 w-[14px] lovebook-page-edges-x rounded-r-sm shadow-inner"
                  style={{
                    transform: 'rotateY(90deg) translateZ(7px) translateX(7px)',
                  }}
                />
                <div
                  aria-hidden="true"
                  className="absolute left-3 right-1 bottom-0 h-[13px] lovebook-page-edges-y rounded-b-sm"
                  style={{
                    transform: 'rotateX(-90deg) translateZ(6px) translateY(7px)',
                  }}
                />
                {/* Visible Front-Facing Side Stack Lip */}
                <div
                  aria-hidden="true"
                  className="absolute top-2.5 bottom-2.5 -right-2 w-2.5 lovebook-page-edges-x rounded-r-sm border-y border-black/15"
                  style={{ transform: 'translateZ(-8px)' }}
                />

                {/* Silk Bookmark Ribbon */}
                <div
                  aria-hidden="true"
                  className="absolute -bottom-5 right-10 w-4 h-8 rounded-b-sm shadow-md"
                  style={{
                    backgroundColor: theme.ribbonColor,
                    clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)',
                    transform: 'translateZ(-9px)',
                  }}
                />

                {/* Rounded Spine on Left */}
                <div
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 left-0 w-7 rounded-l-lg shadow-inner flex flex-col justify-between py-8 items-center"
                  style={{
                    background: theme.spineBgStyle,
                    transform: 'translateZ(-1px)',
                  }}
                >
                  <span className="w-4 h-0.5 opacity-60" style={{ backgroundColor: theme.foilColor }} />
                  <span className="w-4 h-0.5 opacity-60" style={{ backgroundColor: theme.foilColor }} />
                  <span className="w-4 h-0.5 opacity-60" style={{ backgroundColor: theme.foilColor }} />
                  <span className="w-4 h-0.5 opacity-60" style={{ backgroundColor: theme.foilColor }} />
                </div>

                {/* First Interior Sheet Preview (Revealed as Cover Swings Open) */}
                <div
                  aria-hidden="true"
                  className={`absolute inset-y-2 left-5 right-1.5 rounded-r-xl ${theme.paperBgClass} border border-black/10 p-6 flex items-center justify-center`}
                  style={{ transform: 'translateZ(-2px)' }}
                >
                  <p className={`${theme.scriptFontClass} text-2xl ${theme.inkMutedClass}`}>
                    Opening...
                  </p>
                </div>

                {/* Hinged Front Cover (Swings open in 3D!) */}
                <div
                  className="absolute inset-0 rounded-r-2xl rounded-l-md overflow-hidden lovebook-backface-hidden transition-transform duration-600 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    background: theme.coverBgStyle,
                    transformOrigin: '14px center',
                    transform:
                      bookPhase === 'opening'
                        ? 'rotateY(-158deg) translateZ(2px)'
                        : 'rotateY(0deg) translateZ(2px)',
                    boxShadow: 'inset 8px 0 18px rgba(0,0,0,0.22), 0 18px 40px rgba(0,0,0,0.28)',
                  }}
                >
                  {/* Grain Finish */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 lovebook-paper-grain opacity-[0.07]"
                  />

                  {/* Ornate Double Filigree Frame */}
                  <div
                    className="relative h-full p-4 sm:p-7 pl-7 sm:pl-10 flex flex-col justify-between text-center"
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-2.5 left-6 sm:inset-3.5 sm:left-8 border rounded-r-xl rounded-l-sm"
                      style={{ borderColor: theme.coverBorderColor }}
                    />
                    <CoverCornerFiligree color={theme.foilColor} className="absolute top-3.5 left-7 sm:top-5 sm:left-9 w-6 h-6 sm:w-8 sm:h-8" />
                    <CoverCornerFiligree
                      color={theme.foilColor}
                      className="absolute top-3.5 right-3.5 sm:top-5 sm:right-5 rotate-90 w-6 h-6 sm:w-8 sm:h-8"
                    />
                    <CoverCornerFiligree
                      color={theme.foilColor}
                      className="absolute bottom-3.5 left-7 sm:bottom-5 sm:left-9 -rotate-90 w-6 h-6 sm:w-8 sm:h-8"
                    />
                    <CoverCornerFiligree
                      color={theme.foilColor}
                      className="absolute bottom-3.5 right-3.5 sm:bottom-5 sm:right-5 rotate-180 w-6 h-6 sm:w-8 sm:h-8"
                    />

                    {/* Personalized Cover Copy */}
                    <p
                      className={`relative z-10 text-[9px] sm:text-[11px] uppercase tracking-[0.22em] font-semibold pt-1.5 ${theme.foilTextClass}`}
                    >
                      {compiled.coverEdition}
                    </p>

                    <div className="relative z-10 space-y-2 sm:space-y-2.5 my-auto px-1">
                      <h3
                        className={`${theme.headingFontClass} text-xl sm:text-3xl font-bold leading-tight ${theme.coverTextClass}`}
                      >
                        {compiled.coverTitle}
                      </h3>

                      <div
                        className="w-12 sm:w-16 h-px mx-auto opacity-75"
                        style={{ backgroundColor: theme.foilColor }}
                      />

                      <p className={`${theme.scriptFontClass} text-lg sm:text-2xl ${theme.coverSubTextClass}`}>
                        {compiled.coverSubtitle}
                      </p>

                      <p className={`text-[11px] sm:text-xs font-medium opacity-85 ${theme.coverSubTextClass}`}>
                        {compiled.coverAuthor}
                      </p>
                    </div>

                    <div className="relative z-10 pb-1">
                      <span
                        className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-full text-[11px] sm:text-xs font-bold shadow-md transition-transform group-hover:scale-105 ${theme.ctaBgClass} ${theme.ctaTextClass}`}
                      >
                        <BookOpen className="w-3.5 h-3.5 shrink-0" />
                        <span className="whitespace-nowrap">{compiled.coverPrompt}</span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* OPEN 3D LIVING LOVE BOOK */
            <div className="w-full space-y-2.5 sm:space-y-4">
              <div
                ref={bookStageRef}
                onPointerDown={handleStagePointerDown}
                onPointerMove={handleStagePointerMove}
                onPointerUp={finishPointerInteraction}
                onPointerCancel={finishPointerInteraction}
                className={`relative mx-auto lovebook-preserve-3d touch-pan-y select-none ${
                  isMobileSingle
                    ? 'w-full max-w-[360px] h-[min(395px,56vh)] supports-[height:100dvh]:h-[min(395px,56dvh)]'
                    : 'w-full max-w-[860px] h-[min(490px,64vh)] supports-[height:100dvh]:h-[min(490px,64dvh)]'
                }`}
              >
                {/* Hardcover Outer Board Rim Underneath Open Pages */}
                <div
                  aria-hidden="true"
                  className="absolute -inset-2 sm:-inset-3 rounded-2xl shadow-[0_26px_65px_rgba(0,0,0,0.28)]"
                  style={{
                    background: theme.backCoverBgStyle,
                    border: `1.5px solid ${theme.coverBorderColor}`,
                    transform: 'translateZ(-10px)',
                  }}
                />

                {/* Layered Left & Right Paper Stack Borders */}
                {!isMobileSingle && (
                  <>
                    <div
                      aria-hidden="true"
                      className="absolute inset-y-0 -left-1.5 w-2 lovebook-page-edges-x rounded-l-sm border-y border-black/15"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-y-0 -right-1.5 w-2 lovebook-page-edges-x rounded-r-sm border-y border-black/15"
                    />
                  </>
                )}

                {/* OPEN BOOK INTERIOR */}
                {!isMobileSingle ? (
                  /* DESKTOP / TABLET TWO-PAGE SPREAD */
                  <div className="relative w-full h-full grid grid-cols-2 rounded-xl overflow-hidden bg-[#F5EBDC] border border-black/15 lovebook-preserve-3d">
                    {/* Center Spine Valley Shadow */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-8 z-20"
                      style={{
                        background:
                          'linear-gradient(90deg, transparent 0%, rgba(28,18,12,0.16) 44%, rgba(28,18,12,0.28) 50%, rgba(28,18,12,0.16) 56%, transparent 100%)',
                      }}
                    />

                    {/* Static Underneath Left Page */}
                    <div
                      className="relative h-full overflow-hidden border-r border-black/10"
                      title={hasPrev ? 'Click or drag right to turn back' : undefined}
                    >
                      {staticLeftPage && (
                        <BookPageSurface
                          page={staticLeftPage}
                          pageNumber={
                            isTurningBackward
                              ? Math.max(1, safeStep * 2 - 1)
                              : currentStepLeftIdx + 1
                          }
                          totalPages={pages.length}
                          theme={theme}
                          side="left"
                          charBudget={
                            isTurningBackward
                              ? getPageTotalChars(staticLeftPage)
                              : Math.min(leftCharsTotal, printedCount)
                          }
                          isFinalePage={
                            !isTurningBackward && isLeftFinale
                          }
                          onCloseBook={handleCloseBook}
                          onReplayBook={handleReplayBook}
                        />
                      )}
                      {hasPrev && !turnAnim && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute bottom-3 left-3 text-[10px] opacity-40"
                        >
                          ← Prev
                        </span>
                      )}
                    </div>

                    {/* Static Underneath Right Page */}
                    <div
                      className="relative h-full overflow-hidden"
                      title={hasNext ? 'Click or drag left to turn page' : undefined}
                    >
                      {staticRightPage && (
                        <BookPageSurface
                          page={staticRightPage}
                          pageNumber={
                            isTurningForward
                              ? Math.min(pages.length, (safeStep + 1) * 2 + 2)
                              : currentStepRightIdx + 1
                          }
                          totalPages={pages.length}
                          theme={theme}
                          side="right"
                          charBudget={
                            isTurningForward
                              ? 0 // Next page starts blank until settled!
                              : Math.max(0, printedCount - leftCharsTotal)
                          }
                          isFinalePage={
                            isTurningForward
                              ? staticRightPage.sideRole === 'finale' ||
                                staticRightPage.sideRole === 'proposal'
                              : isRightFinale
                          }
                          onCloseBook={handleCloseBook}
                          onReplayBook={handleReplayBook}
                        />
                      )}
                      {hasNext && !turnAnim && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute bottom-3 right-3 text-[10px] opacity-45"
                        >
                          Flip →
                        </span>
                      )}
                    </div>

                    {/* Dynamic Curl Shadow Cast Onto Underlying Sheet During Flip */}
                    {turnAnim && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 z-25"
                        style={{
                          left: turnAngleDeg > -90 ? '50%' : '0%',
                          width: '50%',
                          background:
                            turnAngleDeg > -90
                              ? 'linear-gradient(90deg, rgba(20,10,6,0.34) 0%, rgba(20,10,6,0.08) 45%, transparent 100%)'
                              : 'linear-gradient(270deg, rgba(20,10,6,0.34) 0%, rgba(20,10,6,0.08) 45%, transparent 100%)',
                          opacity: curlArcFactor,
                        }}
                      />
                    )}

                    {/* 3D Turning Page Leaf Hinged at Spine (Desktop) */}
                    {turnAnim && leafFrontPage && leafBackPage && (
                      <div
                        className="pointer-events-none absolute top-0 bottom-0 left-1/2 w-1/2 z-30 lovebook-preserve-3d"
                        style={{
                          transformOrigin: 'left center',
                          transform: `rotateY(${turnAngleDeg}deg) skewY(${
                            (isTurningForward ? -2.4 : 2.4) * curlArcFactor
                          }deg)`,
                          boxShadow:
                            '0 18px 40px rgba(20, 10, 6, 0.25)',
                        }}
                      >
                        {/* Leaf Front Face (Right-side sheet turning leftward) */}
                        <div className="absolute inset-0 lovebook-backface-hidden overflow-hidden border-l border-black/10">
                          <BookPageSurface
                            page={leafFrontPage}
                            pageNumber={
                              isTurningForward
                                ? safeStep * 2 + 2
                                : Math.max(2, safeStep * 2)
                            }
                            totalPages={pages.length}
                            theme={theme}
                            side="right"
                            charBudget={
                              isTurningForward
                                ? Math.max(0, printedCount - leftCharsTotal)
                                : 0
                            }
                            isFinalePage={
                              leafFrontPage.sideRole === 'finale' ||
                              leafFrontPage.sideRole === 'proposal'
                            }
                          />
                          {/* Rolling Specular Bend Highlight */}
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0"
                            style={{
                              background:
                                'linear-gradient(90deg, rgba(0,0,0,0.14) 0%, rgba(255,255,255,0.22) 32%, transparent 72%)',
                              opacity: curlArcFactor,
                            }}
                          />
                        </div>

                        {/* Leaf Back Face (Becomes New Left Page when flipped past 90deg) */}
                        <div
                          className="absolute inset-0 lovebook-backface-hidden overflow-hidden border-r border-black/10"
                          style={{ transform: 'rotateY(180deg)' }}
                        >
                          <BookPageSurface
                            page={leafBackPage}
                            pageNumber={
                              isTurningForward
                                ? (safeStep + 1) * 2 + 1
                                : safeStep * 2 + 1
                            }
                            totalPages={pages.length}
                            theme={theme}
                            side="left"
                            charBudget={
                              isTurningBackward
                                ? Math.min(leftCharsTotal, printedCount)
                                : 0
                            }
                            isFinalePage={false}
                          />
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0"
                            style={{
                              background:
                                'linear-gradient(270deg, rgba(0,0,0,0.14) 0%, rgba(255,255,255,0.2) 35%, transparent 75%)',
                              opacity: curlArcFactor,
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  /* MOBILE SINGLE CURLED-PAGE BOOK */
                  <div className="relative w-full h-full rounded-r-xl rounded-l-md overflow-hidden bg-[#F5EBDC] border border-black/15 lovebook-preserve-3d">
                    {/* Left Spine Crease */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-0 w-4 z-20"
                      style={{
                        background:
                          'linear-gradient(90deg, rgba(28,18,12,0.22) 0%, transparent 100%)',
                      }}
                    />

                    {/* Base Mobile Page */}
                    {visibleNow.right && (
                      <BookPageSurface
                        page={
                          isTurningForward && nextStepPages.right
                            ? nextStepPages.right
                            : visibleNow.right
                        }
                        pageNumber={
                          isTurningForward
                            ? Math.min(pages.length, safeStep + 2)
                            : safeStep + 1
                        }
                        totalPages={pages.length}
                        theme={theme}
                        side="single"
                        charBudget={isTurningForward ? 0 : printedCount}
                        isFinalePage={!isTurningForward && isRightFinale}
                        onCloseBook={handleCloseBook}
                        onReplayBook={handleReplayBook}
                      />
                    )}

                    {/* Mobile Peel / Curl Sheet Overlay */}
                    {turnAnim && (
                      <div
                        className="pointer-events-none absolute inset-0 z-30 origin-left overflow-hidden"
                        style={{
                          transform: isTurningForward
                            ? `rotateY(${-118 * turnAnim.progress}deg) skewY(${-3 * curlArcFactor}deg)`
                            : `rotateY(${-118 * (1 - turnAnim.progress)}deg) skewY(${3 * curlArcFactor}deg)`,
                          opacity: isTurningForward
                            ? Math.max(0, 1 - Math.max(0, turnAnim.progress - 0.55) * 2.1)
                            : Math.min(1, turnAnim.progress * 1.45),
                          boxShadow: '12px 10px 30px rgba(20, 10, 6, 0.28)',
                        }}
                      >
                        {(isTurningForward ? visibleNow.right : prevStepPages.right) && (
                          <BookPageSurface
                            page={(isTurningForward ? visibleNow.right : prevStepPages.right)!}
                            pageNumber={isTurningForward ? safeStep + 1 : Math.max(1, safeStep)}
                            totalPages={pages.length}
                            theme={theme}
                            side="single"
                            charBudget={
                              isTurningForward
                                ? printedCount
                                : getPageTotalChars(prevStepPages.right!)
                            }
                            isFinalePage={false}
                          />
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* SLIM BOOK-PAGE TURN STRIP (non-redundant with global scene dock) */}
              <div
                className="flex flex-nowrap items-center justify-center gap-1.5 sm:gap-2.5 pt-0.5"
                role="group"
                aria-label="Book page controls"
              >
                <button
                  type="button"
                  disabled={!hasPrev || Boolean(turnAnim)}
                  onClick={() => triggerStepTurn(-1)}
                  aria-label="Flip to previous book page"
                  className={`inline-flex items-center justify-center gap-1 px-2.5 sm:px-3.5 h-8 sm:h-9 min-w-[34px] rounded-full border text-xs font-semibold transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed shrink-0 ${
                    theme.occasion === 'proposal'
                      ? 'bg-[#121933] border-[#F2D29B]/35 text-[#FAF6F0] hover:bg-[#1C254B]'
                      : 'bg-white/90 border-black/12 text-stone-800 hover:bg-white'
                  }`}
                >
                  <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
                  <span className="whitespace-nowrap hidden sm:inline">Prev Page</span>
                </button>

                <span
                  className={`px-2 text-[11px] font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                    theme.occasion === 'proposal' ? 'text-[#DDD1EC]' : theme.inkMutedClass
                  }`}
                >
                  {isMobileSingle ? `Page ${safeStep + 1} / ${pages.length}` : `Spread ${safeStep + 1} / ${totalSteps}`}
                </span>

                {isPrintPending && (
                  <button
                    type="button"
                    onClick={handleSkipAnimation}
                    aria-label="Finish writing page immediately"
                    title="Skip typing animation"
                    className={`inline-flex items-center justify-center gap-1 px-2.5 h-8 sm:h-9 rounded-full text-[11px] font-semibold transition cursor-pointer shadow-xs shrink-0 ${theme.ctaBgClass} ${theme.ctaTextClass}`}
                  >
                    <FastForward className="w-3 h-3 shrink-0" />
                    <span className="whitespace-nowrap">Skip</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={!hasNext || Boolean(turnAnim)}
                  onClick={() => triggerStepTurn(1)}
                  aria-label="Flip to next book page"
                  className={`inline-flex items-center justify-center gap-1 px-2.5 sm:px-3.5 h-8 sm:h-9 min-w-[34px] rounded-full border text-xs font-semibold transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed shrink-0 ${
                    theme.occasion === 'proposal'
                      ? 'bg-[#121933] border-[#F2D29B]/35 text-[#FAF6F0] hover:bg-[#1C254B]'
                      : 'bg-white/90 border-black/12 text-stone-800 hover:bg-white'
                  }`}
                >
                  <span className="whitespace-nowrap hidden sm:inline">Next Page</span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={handleCloseBook}
                  aria-label="Close book"
                  title="Close book"
                  className={`inline-flex items-center justify-center gap-1 px-2.5 h-8 sm:h-9 min-w-[34px] rounded-full border text-[11px] font-semibold transition cursor-pointer shrink-0 ${
                    theme.occasion === 'proposal'
                      ? 'bg-transparent border-white/20 text-[#DDD1EC] hover:bg-white/10'
                      : 'bg-white/75 border-black/12 text-stone-700 hover:bg-white'
                  }`}
                >
                  <X className="w-3.5 h-3.5 shrink-0" />
                  <span className="whitespace-nowrap hidden sm:inline">Close</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

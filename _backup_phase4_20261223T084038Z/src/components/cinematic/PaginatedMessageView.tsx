import { useMemo, useState, useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginatedMessageViewProps {
  /** Exact personalized message text — preserved verbatim without truncation */
  text: string;
  /** Target character ceiling per page (auto-tightened on short mobile screens) */
  maxCharsPerPage?: number;
  /** Styling class for the message text body */
  bodyClassName?: string;
  /** Dark vs light surface styling for inline pagination controls */
  isDarkSurface?: boolean;
  /** Accent class for the active page indicator */
  accentDotClassName?: string;
  /** Optional callback whenever the reader changes letter page */
  onPageChange?: (pageIndex: number, totalPages: number) => void;
  /** Show subtle blinking typewriter caret while revealing */
  showCaret?: boolean;
  /** Optional class applied to each paragraph */
  paragraphClassName?: string;
  /** Override control button text color class */
  controlClassName?: string;
}

/**
 * Splits long customer text into balanced, sentence- and paragraph-aware pages
 * so every single word remains visible without clipping or long webpage scrolling.
 */
export function splitMessageIntoPages(rawText: string, maxChars: number): string[] {
  const normalized = (rawText || '').replace(/\r\n/g, '\n');
  if (!normalized.trim()) return [''];
  if (normalized.length <= maxChars) return [normalized];

  const blocks = normalized.split(/\n{2,}/);
  const pages: string[] = [];
  let current = '';

  const pushChunk = (chunk: string) => {
    const trimmed = chunk.trim();
    if (!trimmed) return;
    if (!current) {
      current = trimmed;
      return;
    }
    if (current.length + 2 + trimmed.length <= maxChars) {
      current = `${current}\n\n${trimmed}`;
    } else {
      pages.push(current);
      current = trimmed;
    }
  };

  for (const rawBlock of blocks) {
    const block = rawBlock.trim();
    if (!block) continue;

    if (block.length <= maxChars) {
      pushChunk(block);
      continue;
    }

    // Preserve single-line breaks inside long stanzas before splitting by sentences
    const lines = block.split('\n');
    for (const line of lines) {
      const cleaned = line.trim();
      if (!cleaned) continue;
      if (cleaned.length <= maxChars) {
        if (!current) {
          current = cleaned;
        } else if (current.length + 1 + cleaned.length <= maxChars) {
          current = `${current}\n${cleaned}`;
        } else {
          pages.push(current);
          current = cleaned;
        }
        continue;
      }

      // Split overly long paragraphs cleanly on sentence boundaries
      const sentences = cleaned.match(/[^.!?\u0964]+[.!?\u0964]*\s*/g) || [cleaned];
      let sentenceBuf = '';
      for (const sentence of sentences) {
        if (sentence.length > maxChars) {
          if (sentenceBuf.trim()) {
            pushChunk(sentenceBuf);
            sentenceBuf = '';
          }
          // Last-resort word boundary split for giant run-on text
          const words = sentence.split(/\s+/).filter(Boolean);
          let wordBuf = '';
          for (const w of words) {
            if (!wordBuf) {
              wordBuf = w;
            } else if (wordBuf.length + 1 + w.length <= maxChars) {
              wordBuf = `${wordBuf} ${w}`;
            } else {
              pushChunk(wordBuf);
              wordBuf = w;
            }
          }
          if (wordBuf) pushChunk(wordBuf);
        } else if (!sentenceBuf) {
          sentenceBuf = sentence;
        } else if (sentenceBuf.length + sentence.length <= maxChars) {
          sentenceBuf += sentence;
        } else {
          pushChunk(sentenceBuf);
          sentenceBuf = sentence;
        }
      }
      if (sentenceBuf.trim()) {
        pushChunk(sentenceBuf);
      }
    }
  }

  if (current.trim()) {
    pages.push(current);
  }

  return pages.length > 0 ? pages : [normalized];
}

export function PaginatedMessageView({
  text,
  maxCharsPerPage,
  bodyClassName = '',
  isDarkSurface = false,
  accentDotClassName = 'bg-rose-500',
  onPageChange,
  showCaret = false,
  paragraphClassName = '',
  controlClassName,
}: PaginatedMessageViewProps) {
  const prefersReducedMotion = useReducedMotion();
  const [viewportBudget, setViewportBudget] = useState<number>(() => {
    if (maxCharsPerPage) return maxCharsPerPage;
    if (typeof window === 'undefined') return 460;
    if (window.innerHeight < 700 || window.innerWidth < 400) return 320;
    if (window.innerWidth < 768) return 420;
    return 560;
  });

  useEffect(() => {
    if (maxCharsPerPage) {
      setViewportBudget(maxCharsPerPage);
      return;
    }
    const updateBudget = () => {
      if (window.innerHeight < 700 || window.innerWidth < 400) {
        setViewportBudget(320);
      } else if (window.innerWidth < 768) {
        setViewportBudget(420);
      } else {
        setViewportBudget(560);
      }
    };
    window.addEventListener('resize', updateBudget);
    return () => window.removeEventListener('resize', updateBudget);
  }, [maxCharsPerPage]);

  const pages = useMemo(
    () => splitMessageIntoPages(text, viewportBudget),
    [text, viewportBudget]
  );
  const [pageIdx, setPageIdx] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);

  const safeIdx = Math.min(pageIdx, Math.max(0, pages.length - 1));

  useEffect(() => {
    if (pageIdx !== safeIdx) setPageIdx(safeIdx);
  }, [pageIdx, safeIdx]);

  const goToPage = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(pages.length - 1, nextIdx));
    if (clamped === safeIdx) return;
    setDir(clamped > safeIdx ? 1 : -1);
    setPageIdx(clamped);
    onPageChange?.(clamped, pages.length);
  };

  const currentPageText = pages[safeIdx] || '';
  const paragraphs = currentPageText.split(/\n{2,}/);

  return (
    <div className="space-y-4 w-full" data-story-no-swipe={pages.length > 1 ? 'true' : undefined}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`page-${safeIdx}-${pages.length}`}
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: dir * 16 }}
          animate={{ opacity: 1, x: 0 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: dir * -16 }}
          transition={{ duration: prefersReducedMotion ? 0.16 : 0.28, ease: [0.22, 1, 0.36, 1] }}
          className={`${bodyClassName} space-y-3 break-words`}
        >
          {paragraphs.map((para, i) => (
            <p key={i} className={`whitespace-pre-line ${paragraphClassName}`}>
              {para}
              {showCaret && i === paragraphs.length - 1 && (
                <span className="inline-block w-0.5 h-5 bg-rose-500 ml-0.5 animate-pulse align-middle" />
              )}
            </p>
          ))}
        </motion.div>
      </AnimatePresence>

      {pages.length > 1 && (
        <div
          className={`flex items-center justify-between gap-2 pt-3 border-t ${
            isDarkSurface ? 'border-white/15' : 'border-stone-400/25'
          }`}
          data-story-no-swipe="true"
        >
          <button
            type="button"
            disabled={safeIdx === 0}
            onClick={() => goToPage(safeIdx - 1)}
            aria-label="Previous letter page"
            className={
              controlClassName ||
              `inline-flex items-center gap-1 px-3 py-2 rounded-full text-xs font-semibold min-h-[44px] transition-opacity cursor-pointer disabled:opacity-35 disabled:cursor-default ${
                isDarkSurface
                  ? 'border border-white/20 text-white hover:bg-white/10'
                  : 'border border-stone-400/35 text-stone-800 hover:bg-stone-500/10'
              }`
            }
          >
            <ChevronLeft className="w-4 h-4 shrink-0" />
            <span>Prev</span>
          </button>

          <div className="flex flex-col items-center gap-1">
            <span
              className={`text-[11px] font-semibold tabular-nums ${
                isDarkSurface ? 'text-white/75' : 'text-stone-600'
              }`}
            >
              Part {safeIdx + 1} of {pages.length}
            </span>
            <div className="flex items-center gap-1.5" role="tablist" aria-label="Letter pages">
              {pages.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  role="tab"
                  aria-selected={idx === safeIdx}
                  aria-label={`Read part ${idx + 1}`}
                  onClick={() => goToPage(idx)}
                  className="p-1 cursor-pointer"
                >
                  <span
                    className={`block h-1.5 rounded-full transition-all duration-300 ${
                      idx === safeIdx
                        ? `w-5 ${accentDotClassName}`
                        : isDarkSurface
                          ? 'w-1.5 bg-white/30'
                          : 'w-1.5 bg-stone-400/45'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={safeIdx >= pages.length - 1}
            onClick={() => goToPage(safeIdx + 1)}
            aria-label="Next letter page"
            className={
              controlClassName ||
              `inline-flex items-center gap-1 px-3 py-2 rounded-full text-xs font-semibold min-h-[44px] transition-opacity cursor-pointer disabled:opacity-35 disabled:cursor-default ${
                isDarkSurface
                  ? 'border border-white/20 text-white hover:bg-white/10'
                  : 'border border-stone-400/35 text-stone-800 hover:bg-stone-500/10'
              }`
            }
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      )}
    </div>
  );
}

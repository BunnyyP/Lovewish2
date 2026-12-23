import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface MobileSlideDeckProps<T> {
  items: T[];
  renderItem: (item: T, index: number) => React.ReactNode;
  getKey: (item: T, index: number) => React.Key;
  /** Tailwind grid/flex classes used on desktop/tablet (>= breakpoint). */
  desktopClassName: string;
  /** Optional breakpoint px where desktop grid kicks in (default 768 = md). */
  desktopMinWidthPx?: number;
  /** Optional label for accessibility and compact indicator (e.g. "Memory", "Dream"). */
  itemLabel?: string;
  /** Styling theme for compact mobile navigation buttons */
  tone?: 'light' | 'dark' | 'burgundy';
  /** Optional class on mobile card wrapper */
  mobileCardClassName?: string;
}

/**
 * Prevents tall multi-row vertical card grids on mobile viewports by turning
 * items into a swipeable single-card deck on narrow screens while preserving
 * the original multi-column layout on tablet/desktop.
 * Isolated from CinematicStoryStage horizontal swipes via data-story-no-swipe.
 */
export function MobileSlideDeck<T>({
  items,
  renderItem,
  getKey,
  desktopClassName,
  desktopMinWidthPx = 768,
  itemLabel = 'Item',
  tone = 'light',
  mobileCardClassName = '',
}: MobileSlideDeckProps<T>) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= desktopMinWidthPx : true
  );
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const touchRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia(`(min-width: ${desktopMinWidthPx}px)`);
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [desktopMinWidthPx]);

  useEffect(() => {
    if (index >= items.length && items.length > 0) {
      setIndex(items.length - 1);
    }
  }, [index, items.length]);

  if (items.length === 0) return null;

  // Desktop/tablet or single item: preserve exact original layout
  if (isDesktop || items.length === 1) {
    return (
      <div className={desktopClassName}>
        {items.map((item, idx) => (
          <React.Fragment key={getKey(item, idx)}>{renderItem(item, idx)}</React.Fragment>
        ))}
      </div>
    );
  }

  const safeIdx = Math.min(index, items.length - 1);
  const activeItem = items[safeIdx];

  const goPrev = () => {
    setDir(-1);
    setIndex((prev) => (prev - 1 + items.length) % items.length);
  };
  const goNext = () => {
    setDir(1);
    setIndex((prev) => (prev + 1) % items.length);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    touchRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchRef.current;
    touchRef.current = null;
    if (!start || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
    if (dx < 0) goNext();
    else goPrev();
  };

  const navBtnClass =
    tone === 'dark'
      ? 'border-white/20 bg-white/10 hover:bg-white/15 text-white'
      : tone === 'burgundy'
        ? 'border-[#DFC9A6] bg-[#FFFDF9] hover:bg-[#FAF2E6] text-[#5B0E24]'
        : 'border-stone-300 bg-white/90 hover:bg-stone-50 text-stone-800';

  const counterClass =
    tone === 'dark'
      ? 'text-white/75'
      : tone === 'burgundy'
        ? 'text-[#7C6356]'
        : 'text-stone-600';

  const dotActive =
    tone === 'dark'
      ? 'bg-amber-300'
      : tone === 'burgundy'
        ? 'bg-[#881337]'
        : 'bg-rose-600';

  const dotIdle =
    tone === 'dark'
      ? 'bg-white/25'
      : tone === 'burgundy'
        ? 'bg-[#C9A66B]/45'
        : 'bg-stone-300';

  return (
    <div
      data-story-no-swipe="true"
      className="w-full space-y-2.5"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="relative w-full overflow-x-clip">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={getKey(activeItem, safeIdx)}
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, x: dir * 28, scale: 0.97 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 1, x: 0, scale: 1 }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, x: dir * -28, scale: 0.97 }
            }
            transition={{ duration: prefersReducedMotion ? 0.16 : 0.28, ease: [0.22, 1, 0.36, 1] }}
            className={`w-full ${mobileCardClassName}`}
          >
            {renderItem(activeItem, safeIdx)}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Compact single-row mobile deck pager */}
      <div className="flex items-center justify-between gap-2 px-1">
        <button
          type="button"
          onClick={goPrev}
          aria-label={`Previous ${itemLabel}`}
          className={`inline-flex items-center justify-center gap-1 px-3 min-h-[38px] min-w-[38px] rounded-full border text-xs font-semibold cursor-pointer transition-colors shrink-0 ${navBtnClass}`}
        >
          <ChevronLeft className="w-4 h-4" />
          <span className="hidden min-[400px]:inline">Prev</span>
        </button>

        <div className="flex flex-col items-center gap-1 min-w-0">
          <div className="flex items-center gap-1">
            {items.slice(0, 8).map((_, i) => (
              <span
                key={i}
                className={`block h-1.5 rounded-full transition-all duration-200 ${
                  i === safeIdx ? `w-4 ${dotActive}` : `w-1.5 ${dotIdle}`
                }`}
              />
            ))}
          </div>
          <span className={`text-[10px] font-semibold uppercase tracking-wider tabular-nums ${counterClass}`}>
            {itemLabel} {safeIdx + 1} / {items.length}
          </span>
        </div>

        <button
          type="button"
          onClick={goNext}
          aria-label={`Next ${itemLabel}`}
          className={`inline-flex items-center justify-center gap-1 px-3 min-h-[38px] min-w-[38px] rounded-full border text-xs font-semibold cursor-pointer transition-colors shrink-0 ${navBtnClass}`}
        >
          <span className="hidden min-[400px]:inline">Next</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

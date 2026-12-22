import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Share2,
  Check,
  SkipForward,
  Wand2,
  X,
} from 'lucide-react';
import { ThemeType } from '../../types';
import { sound } from '../../utils/audio';
import { getHistoryState, mergeHistoryState, pushHistoryState } from '../../utils/router';
import {
  CinematicTransitionPreset,
  CinematicTransitionStyle,
  buildSceneMotionSpec,
  getCinematicTransitionPreset,
} from './cinematicTransitions';
import { CinematicTransitionVeil } from './CinematicTransitionVeil';
import { useCinematicBodyLock, useDocumentHidden } from './useCinematicBodyLock';

export interface CinematicStoryScene {
  id: string;
  label: string;
  title?: string;
  /** Optional scene-specific transition override */
  transitionStyle?: CinematicTransitionStyle;
  /** Content is mounted ONLY when this scene is active (prevents hidden animation waste) */
  render: (ctx: {
    isActive: boolean;
    goNext: () => void;
    goPrev: () => void;
    goToScene: (sceneId: string) => void;
    replay: () => void;
    isDocumentHidden: boolean;
  }) => React.ReactNode;
}

export interface CinematicStoryStageChromeTone {
  isDark: boolean;
  surfaceClass: string;
  borderClass: string;
  titleClass: string;
  mutedClass: string;
  progressFillClass: string;
  primaryBtnClass: string;
  secondaryBtnClass: string;
  dotActiveClass: string;
  dotIdleClass: string;
}

interface CinematicStoryStageProps {
  theme: ThemeType;
  scenes: CinematicStoryScene[];
  /** Controlled active scene ID (optional) */
  activeSceneId?: string;
  /** Controlled scene change callback (optional) */
  onSceneChange?: (sceneId: string, direction: 1 | -1) => void;
  /** Initial scene ID when uncontrolled */
  initialSceneId?: string;
  /** Short header title shown in compact story bar */
  storyTitle?: string;
  /** Tone styling matching the current theme identity */
  chromeTone: CinematicStoryStageChromeTone;
  /** Optional override transition style for all scenes */
  transitionStyle?: CinematicTransitionStyle;
  /** Replay callback (e.g., seal envelope again or jump to scene 0) */
  onReplay?: () => void;
  replayLabel?: string;
  /** Optional Skip handler (defaults to jumping directly to the final scene) */
  onSkip?: () => void;
  skipLabel?: string;
  /** Share callback rendered on compact top bar & finale */
  onShare?: () => void;
  shareCopied?: boolean;
  /** Customize callback for owner/demo preview */
  onOpenCustomizer?: () => void;
  /** Close/Exit callback (optional, e.g. back to studio) */
  onClose?: () => void;
  closeLabel?: string;
  /** Compact banner rendered above top bar (e.g., owner preview strip) */
  topBanner?: React.ReactNode;
  /** Disable window history pushState (e.g. inside customizer embedded preview) */
  disableHistorySync?: boolean;
  /** URL query parameter name used for logical back-button sync */
  historyParam?: string;
  /** When true, fills parent container instead of fixed full viewport & body lock */
  embedded?: boolean;
  /** Enable keyboard ArrowLeft/ArrowRight navigation */
  enableKeyboard?: boolean;
  /** Enable touch swipe navigation between scenes (disabled by default across all themes) */
  enableSwipe?: boolean;
  /** Play subtle sound effects on manual transitions */
  enableSfx?: boolean;
  /** Optional ambient backdrop layers rendered inside stage */
  backdrop?: React.ReactNode;
  /** Extra right-hand header controls (e.g., Effects toggle) */
  headerActions?: React.ReactNode;
  /** Optional persistent mini player or floating slot (kept clear of bottom nav) */
  bottomAccessory?: React.ReactNode;
  /** Extra bottom-left clearance so owner customize / audio button never overlaps */
  reserveAudioCorner?: boolean;
  /** Custom footer action buttons for the final scene */
  finaleActions?: React.ReactNode;
  /** Optional scene-change audio callback */
  onBeforeExit?: () => void;
  /** Lock document scrolling when active (defaults to !embedded) */
  lockBodyScroll?: boolean;
  /** Test/accessibility ID */
  ariaLabel?: string;
}

const INTERACTIVE_SWIPE_IGNORE_SELECTOR = [
  'button',
  'a',
  'input',
  'textarea',
  'select',
  'option',
  'label',
  'iframe',
  'video',
  'audio',
  'canvas',
  '[contenteditable="true"]',
  '[role="slider"]',
  '[role="dialog"]',
  '[data-story-no-swipe]',
  '.lovebook-root',
  '.lovebook-stage',
  '.no-story-swipe',
].join(',');

function shouldIgnoreSwipeTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest(INTERACTIVE_SWIPE_IGNORE_SELECTOR)) return true;

  // Also ignore swipe gestures starting inside horizontally scrollable tracks (filmstrips, navs)
  let node: Element | null = target;
  while (node && node !== document.body) {
    if (node instanceof HTMLElement) {
      const style = window.getComputedStyle(node);
      const overflowX = style.overflowX;
      if (
        (overflowX === 'auto' || overflowX === 'scroll') &&
        node.scrollWidth > node.clientWidth + 6
      ) {
        return true;
      }
    }
    node = node.parentElement;
  }
  return false;
}

export function CinematicStoryStage({
  theme,
  scenes,
  activeSceneId: controlledSceneId,
  onSceneChange,
  initialSceneId,
  storyTitle,
  chromeTone,
  transitionStyle,
  onReplay,
  replayLabel = 'Replay',
  onSkip,
  skipLabel = 'Skip',
  onShare,
  shareCopied = false,
  onOpenCustomizer,
  onClose,
  closeLabel = 'Exit',
  topBanner,
  disableHistorySync = false,
  historyParam = 'scene',
  embedded = false,
  enableKeyboard = true,
  enableSwipe = false,
  enableSfx = true,
  backdrop,
  headerActions,
  bottomAccessory,
  reserveAudioCorner = true,
  finaleActions,
  lockBodyScroll,
  ariaLabel = 'Interactive greeting story',
}: CinematicStoryStageProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const isDocumentHidden = useDocumentHidden();
  const shouldLockScroll = lockBodyScroll ?? !embedded;
  useCinematicBodyLock(shouldLockScroll);

  const readInitialScene = (): string => {
    if (controlledSceneId && scenes.some((s) => s.id === controlledSceneId)) {
      return controlledSceneId;
    }
    if (!disableHistorySync && typeof window !== 'undefined') {
      const fromUrl = new URLSearchParams(window.location.search).get(historyParam);
      if (fromUrl && scenes.some((s) => s.id === fromUrl)) {
        return fromUrl;
      }
    }
    if (initialSceneId && scenes.some((s) => s.id === initialSceneId)) {
      return initialSceneId;
    }
    return scenes[0]?.id || 'scene-0';
  };

  const [internalSceneId, setInternalSceneId] = useState<string>(readInitialScene);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [isLocked, setIsLocked] = useState(false);
  const [veilKey, setVeilKey] = useState(0);
  const [showVeil, setShowVeil] = useState(false);
  const [veilPreset, setVeilPreset] = useState<CinematicTransitionPreset | null>(null);
  const [compactTight, setCompactTight] = useState(false);
  const [hasSceneOverflow, setHasSceneOverflow] = useState(false);
  const [sceneMetrics, setSceneMetrics] = useState<{ scrollH: number; clientH: number }>({
    scrollH: 0,
    clientH: 0,
  });

  const lockTimerRef = useRef<number | null>(null);
  const veilTimerRef = useRef<number | null>(null);
  const scrollViewportRef = useRef<HTMLDivElement | null>(null);
  const sceneContentRef = useRef<HTMLDivElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number; ignored: boolean } | null>(null);
  const scenesRef = useRef(scenes);
  scenesRef.current = scenes;
  const mountPathRef = useRef<string>(
    typeof window !== 'undefined' ? window.location.pathname : ''
  );

  const activeId = useMemo(() => {
    const candidate = controlledSceneId ?? internalSceneId;
    if (scenes.some((s) => s.id === candidate)) return candidate;
    return scenes[0]?.id || 'scene-0';
  }, [controlledSceneId, internalSceneId, scenes]);

  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;

  const currentIdx = Math.max(
    0,
    scenes.findIndex((s) => s.id === activeId)
  );
  const activeScene = scenes[currentIdx] || scenes[0];
  const isFirst = currentIdx === 0;
  const isLast = currentIdx >= scenes.length - 1;
  const progressPct = scenes.length > 0 ? ((currentIdx + 1) / scenes.length) * 100 : 100;

  const preset = useMemo(
    () => getCinematicTransitionPreset(theme, activeScene?.transitionStyle ?? transitionStyle),
    [theme, activeScene?.transitionStyle, transitionStyle]
  );

  const motionSpec = useMemo(
    () => buildSceneMotionSpec(preset, direction, prefersReducedMotion),
    [preset, direction, prefersReducedMotion]
  );

  // Clean up any active transition timers on unmount
  useEffect(() => {
    return () => {
      if (lockTimerRef.current) window.clearTimeout(lockTimerRef.current);
      if (veilTimerRef.current) window.clearTimeout(veilTimerRef.current);
    };
  }, []);

  // Reset internal scroll & compact mode whenever active scene changes
  useEffect(() => {
    setCompactTight(false);
    setHasSceneOverflow(false);
    if (scrollViewportRef.current) {
      scrollViewportRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [activeId]);

  // Measure actual rendered scene height vs available viewport height.
  // Automatically enables compactTight density before allowing any fallback scroll.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const viewport = scrollViewportRef.current;
    const content = sceneContentRef.current;
    if (!viewport || !content) return;

    let rafId = 0;
    const measure = () => {
      cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        const clientH = viewport.clientHeight;
        const scrollH = Math.max(content.scrollHeight, viewport.scrollHeight);
        setSceneMetrics((prev) =>
          prev.scrollH === Math.round(scrollH) && prev.clientH === Math.round(clientH)
            ? prev
            : { scrollH: Math.round(scrollH), clientH: Math.round(clientH) }
        );
        const overflowing = clientH > 0 && scrollH > clientH + 6;
        if (overflowing && !compactTight) {
          setCompactTight(true);
          return;
        }
        setHasSceneOverflow(overflowing);
      });
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(viewport);
    ro.observe(content);
    window.addEventListener('resize', measure);

    // Re-check once transitions settle so images/fonts are accounted for
    const settleId = window.setTimeout(measure, 420);
    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(settleId);
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [activeId, compactTight, isLocked]);

  const navigateScene = useCallback(
    (targetId: string, opts?: { fromHistory?: boolean; forcedDir?: 1 | -1; silent?: boolean }) => {
      if (isLocked && !opts?.fromHistory) return;
      const list = scenesRef.current;
      const nextIdx = list.findIndex((s) => s.id === targetId);
      if (nextIdx === -1) return;
      const prevIdx = list.findIndex((s) => s.id === activeIdRef.current);
      if (nextIdx === prevIdx) return;

      const dir: 1 | -1 = opts?.forcedDir ?? (nextIdx >= prevIdx ? 1 : -1);
      setDirection(dir);

      const targetPreset = getCinematicTransitionPreset(
        theme,
        list[nextIdx]?.transitionStyle ?? transitionStyle
      );

      if (!opts?.silent && enableSfx) {
        if (targetPreset.sfx === 'chime') sound.playSparkleChime();
        else if (targetPreset.sfx === 'page') sound.playPageTurn();
        else if (targetPreset.sfx === 'petal') sound.playPetalRustle();
        else sound.playPop();
      }

      if (!prefersReducedMotion) {
        setVeilPreset(targetPreset);
        setShowVeil(true);
        setVeilKey((k) => k + 1);
        if (veilTimerRef.current) window.clearTimeout(veilTimerRef.current);
        veilTimerRef.current = window.setTimeout(() => setShowVeil(false), targetPreset.lockMs);
      }

      setIsLocked(true);
      if (lockTimerRef.current) window.clearTimeout(lockTimerRef.current);
      lockTimerRef.current = window.setTimeout(
        () => setIsLocked(false),
        prefersReducedMotion ? 200 : targetPreset.lockMs
      );

      if (controlledSceneId === undefined) {
        setInternalSceneId(targetId);
      }
      onSceneChange?.(targetId, dir);

      if (!disableHistorySync && !opts?.fromHistory && typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        if (params.get(historyParam) !== targetId) {
          const prevSt = getHistoryState();
          const returnTo =
            typeof prevSt.lovewishReturnTo === 'string'
              ? prevSt.lovewishReturnTo
              : typeof prevSt.lovewishFrom === 'string' && prevSt.lovewishFrom.startsWith('/')
                ? prevSt.lovewishFrom
                : '/';
          params.set(historyParam, targetId);
          const nextUrl = `${window.location.pathname}?${params.toString()}${window.location.hash || ''}`;
          pushHistoryState({ lovewishSceneId: targetId, historyParam, lovewishReturnTo: returnTo }, nextUrl);
        }
      }
    },
    [
      isLocked,
      theme,
      transitionStyle,
      enableSfx,
      prefersReducedMotion,
      controlledSceneId,
      onSceneChange,
      disableHistorySync,
      historyParam,
    ]
  );

  const goNext = useCallback(() => {
    const list = scenesRef.current;
    const idx = list.findIndex((s) => s.id === activeIdRef.current);
    if (idx >= 0 && idx < list.length - 1) {
      navigateScene(list[idx + 1].id, { forcedDir: 1 });
    }
  }, [navigateScene]);

  const goPrev = useCallback(() => {
    const list = scenesRef.current;
    const idx = list.findIndex((s) => s.id === activeIdRef.current);
    if (idx > 0) {
      navigateScene(list[idx - 1].id, { forcedDir: -1 });
    }
  }, [navigateScene]);

  const handleReplay = useCallback(() => {
    if (onReplay) {
      onReplay();
      return;
    }
    const first = scenesRef.current[0];
    if (first) {
      navigateScene(first.id, { forcedDir: -1 });
    }
  }, [onReplay, navigateScene]);

  const handleSkip = useCallback(() => {
    if (onSkip) {
      onSkip();
      return;
    }
    const list = scenesRef.current;
    const last = list[list.length - 1];
    if (last && last.id !== activeIdRef.current) {
      navigateScene(last.id, { forcedDir: 1 });
    }
  }, [onSkip, navigateScene]);

  // Stamp initial scene on current history entry without pushing duplicates
  useEffect(() => {
    if (disableHistorySync || typeof window === 'undefined') return;
    if (window.location.pathname !== mountPathRef.current) return;
    const prevSt = getHistoryState();
    const returnTo =
      typeof prevSt.lovewishReturnTo === 'string'
        ? prevSt.lovewishReturnTo
        : typeof prevSt.lovewishFrom === 'string' &&
            prevSt.lovewishFrom.startsWith('/') &&
            !prevSt.lovewishFrom.startsWith(window.location.pathname)
          ? prevSt.lovewishFrom
          : undefined;
    mergeHistoryState({
      lovewishSceneId: activeIdRef.current,
      historyParam,
      ...(returnTo ? { lovewishReturnTo: returnTo } : {}),
    });
  }, [disableHistorySync, historyParam]);

  // Browser back/forward button integration (strictly scoped to this stage's mount route)
  useEffect(() => {
    if (disableHistorySync || typeof window === 'undefined') return;
    const onPopState = (e: PopStateEvent) => {
      if (window.location.pathname !== mountPathRef.current) return;
      const list = scenesRef.current;
      const stateScene = e.state?.lovewishSceneId as string | undefined;
      const queryScene = new URLSearchParams(window.location.search).get(historyParam);
      const target = stateScene || queryScene;
      if (target && list.some((s) => s.id === target)) {
        navigateScene(target, { fromHistory: true, silent: true });
      } else if (list[0]) {
        navigateScene(list[0].id, { fromHistory: true, silent: true, forcedDir: -1 });
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [disableHistorySync, historyParam, navigateScene]);

  // Desktop keyboard navigation
  useEffect(() => {
    if (!enableKeyboard || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          target.closest('[role="dialog"]'))
      ) {
        return;
      }
      if (e.key === 'ArrowRight' || (e.key === 'PageDown' && !e.shiftKey)) {
        if (!isLast) {
          e.preventDefault();
          goNext();
        }
      } else if (e.key === 'ArrowLeft' || (e.key === 'PageUp' && !e.shiftKey)) {
        if (!isFirst) {
          e.preventDefault();
          goPrev();
        }
      } else if (e.key === 'Escape' && onClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enableKeyboard, isFirst, isLast, goNext, goPrev, onClose]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!enableSwipe || e.touches.length !== 1) {
      touchStartRef.current = null;
      return;
    }
    const touch = e.touches[0];
    touchStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      ignored: shouldIgnoreSwipeTarget(e.target),
    };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!enableSwipe || !start || start.ignored || e.changedTouches.length !== 1) return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;

    // Require clear horizontal intent so vertical scrolling inside dense cards never triggers scene jumps
    if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.45) return;
    if (dx < 0 && !isLast) {
      goNext();
    } else if (dx > 0 && !isFirst) {
      goPrev();
    }
  };

  if (!activeScene) return null;

  return (
    <section
      aria-label={ariaLabel}
      data-story-stage="true"
      data-story-theme={theme}
      data-story-scene={activeScene.id}
      data-story-transition={preset.style}
      data-story-compact={compactTight ? 'tight' : 'normal'}
      data-story-overflow={hasSceneOverflow ? 'true' : 'false'}
      data-story-scroll-h={sceneMetrics.scrollH}
      data-story-client-h={sceneMetrics.clientH}
      data-tab-hidden={isDocumentHidden ? 'true' : 'false'}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={`${
        embedded
          ? 'relative h-full min-h-[540px]'
          : 'fixed inset-0 h-[100vh] supports-[height:100svh]:h-[100svh] supports-[height:100dvh]:h-[100dvh]'
      } w-full overflow-hidden overscroll-x-none flex flex-col z-20 ${chromeTone.surfaceClass}`}
      style={{
        perspective: '1400px',
      }}
    >
      {/* Optional theme ambient backdrop */}
      {backdrop}

      {/* Lightweight GPU-composited per-style cinematic transition overlay */}
      <AnimatePresence>
        {showVeil && !prefersReducedMotion && veilPreset && (
          <CinematicTransitionVeil
            key={`veil-${veilKey}`}
            preset={veilPreset}
            direction={direction}
            isDark={chromeTone.isDark}
          />
        )}
      </AnimatePresence>

      {/* Optional compact owner preview / studio banner */}
      {topBanner && (
        <div
          className="relative z-40 shrink-0"
          style={{ paddingTop: embedded ? undefined : 'env(safe-area-inset-top, 0px)' }}
        >
          {topBanner}
        </div>
      )}

      {/* Minimal Universal Story Header (compact 44-48px mobile height, safe-area aware) */}
      <header
        className={`relative z-30 shrink-0 backdrop-blur-md border-b ${chromeTone.borderClass}`}
        style={{
          paddingTop: embedded || topBanner ? undefined : 'env(safe-area-inset-top, 0px)',
        }}
      >
        <div className="h-11 sm:h-12 max-w-6xl mx-auto px-2.5 sm:px-5 flex items-center justify-between gap-2">
          {/* Left: Story Title / Exit */}
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label={closeLabel}
                className={`inline-flex items-center justify-center w-9 h-9 min-w-[36px] min-h-[36px] rounded-full cursor-pointer transition-colors shrink-0 ${chromeTone.secondaryBtnClass}`}
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0 leading-tight">
              {storyTitle && (
                <div className={`text-xs sm:text-sm font-semibold truncate ${chromeTone.titleClass}`}>
                  {storyTitle}
                </div>
              )}
              <div className={`text-[10.5px] sm:text-[11px] font-medium truncate tabular-nums ${chromeTone.mutedClass}`}>
                {currentIdx + 1} / {scenes.length}
                {activeScene.title ? ` · ${activeScene.title}` : ` · ${activeScene.label}`}
              </div>
            </div>
          </div>

          {/* Right: Compact Actions (Skip + Share/Edit) */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {headerActions}
            {!isLast && (scenes.length > 2 || onSkip) && (
              <button
                type="button"
                disabled={isLocked}
                onClick={handleSkip}
                aria-label={`${skipLabel} to finale`}
                title={`${skipLabel} to finale`}
                className={`inline-flex items-center justify-center gap-1 px-2.5 h-9 min-w-[36px] rounded-full text-[11px] font-semibold cursor-pointer transition-all disabled:opacity-40 shrink-0 ${chromeTone.secondaryBtnClass}`}
              >
                <span className="hidden min-[390px]:inline">{skipLabel}</span>
                <SkipForward className="w-3.5 h-3.5 shrink-0" />
              </button>
            )}
            {onShare && (
              <button
                type="button"
                onClick={onShare}
                aria-label={shareCopied ? 'Link copied' : 'Share surprise'}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 h-9 min-w-[36px] rounded-full text-xs font-semibold cursor-pointer transition-all shrink-0 ${chromeTone.secondaryBtnClass}`}
              >
                {shareCopied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                ) : (
                  <Share2 className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="hidden sm:inline">{shareCopied ? 'Copied' : 'Share'}</span>
              </button>
            )}
            {onOpenCustomizer && (
              <button
                type="button"
                onClick={onOpenCustomizer}
                aria-label="Customize surprise"
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 h-9 min-w-[36px] rounded-full text-xs font-semibold cursor-pointer transition-all shrink-0 ${chromeTone.primaryBtnClass}`}
              >
                <Wand2 className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Edit</span>
              </button>
            )}
          </div>
        </div>

        {/* Hairline Cinematic Progress Rail */}
        <div className="h-[2px] w-full bg-current/10 overflow-hidden" aria-hidden="true">
          <div
            className={`h-full transition-all duration-500 ease-out ${chromeTone.progressFillClass}`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* Main Single-Scene Viewport (scroll-free when fitted; safety scroll only if overflowing) */}
      <div
        ref={scrollViewportRef}
        className={`relative z-20 flex-1 min-h-0 overflow-x-clip overscroll-contain ${
          isLocked || !hasSceneOverflow ? 'overflow-y-hidden' : 'overflow-y-auto scroll-smooth'
        }`}
      >
        <div
          className="min-h-full w-full flex flex-col justify-center py-1.5 sm:py-4 px-0"
          style={{ perspective: '1400px' }}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeScene.id}
              initial={motionSpec.initial}
              animate={motionSpec.animate}
              exit={motionSpec.exit}
              className="w-full will-change-transform"
              style={{
                transformStyle: 'preserve-3d',
                transformOrigin: motionSpec.transformOrigin,
              }}
            >
              <div ref={sceneContentRef} className="story-scene-content w-full">
                {activeScene.render({
                  isActive: true,
                  goNext,
                  goPrev,
                  goToScene: (id) => navigateScene(id),
                  replay: handleReplay,
                  isDocumentHidden,
                })}

                {/* Finale Actions appended cleanly inside the last scene */}
                {isLast && finaleActions && (
                  <div className="max-w-3xl mx-auto px-4 pt-3 pb-1">{finaleActions}</div>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Optional compact floating accessory (e.g., Mini vinyl bar) */}
      {bottomAccessory && (
        <div className="relative z-30 shrink-0 px-3 pt-1">{bottomAccessory}</div>
      )}

      {/* Slim Bottom Story Navigation Dock (~58px excluding safe-area inset, centered indicators) */}
      <footer
        className={`relative z-30 shrink-0 backdrop-blur-md border-t shadow-[0_-4px_20px_rgba(0,0,0,0.08)] ${chromeTone.borderClass}`}
        style={{
          paddingBottom: embedded ? '0px' : 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        <div
          className={`max-w-5xl mx-auto px-3 sm:px-5 h-[58px] sm:h-[60px] grid grid-cols-[1fr_auto_1fr] items-center gap-2 ${
            reserveAudioCorner ? 'pr-16 sm:pr-20' : ''
          }`}
        >
          {/* Previous Button */}
          <div className="flex items-center justify-start">
            <button
              type="button"
              disabled={isFirst || isLocked}
              onClick={goPrev}
              aria-label="Previous scene"
              className={`inline-flex items-center justify-center gap-1 px-2.5 sm:px-4 h-[38px] sm:h-[40px] min-w-[40px] rounded-full text-xs sm:text-sm font-semibold transition-all cursor-pointer disabled:opacity-30 disabled:cursor-default shrink-0 ${chromeTone.secondaryBtnClass}`}
            >
              <ChevronLeft className="w-4 h-4 shrink-0" />
              <span className="hidden min-[400px]:inline">Prev</span>
            </button>
          </div>

          {/* Centered Scene Dots / Step Indicator */}
          <div
            className="flex items-center justify-center gap-0.5 sm:gap-1 overflow-x-auto no-scrollbar max-w-[175px] sm:max-w-[380px] px-1"
            role="tablist"
            aria-label="Story scenes"
          >
            {scenes.map((scene, idx) => {
              const active = idx === currentIdx;
              const visited = idx < currentIdx;
              return (
                <button
                  key={scene.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`${idx + 1}. ${scene.label}`}
                  title={`${idx + 1}. ${scene.label}`}
                  disabled={isLocked}
                  onClick={() => navigateScene(scene.id)}
                  className="py-2 px-0.5 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded-full shrink-0"
                >
                  <span
                    className={`block h-1.5 rounded-full transition-all duration-300 ${
                      active
                        ? `w-5 sm:w-6 ${chromeTone.dotActiveClass}`
                        : visited
                          ? `w-2 opacity-75 ${chromeTone.dotActiveClass}`
                          : `w-1.5 ${chromeTone.dotIdleClass}`
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Primary Next / Replay Action */}
          <div className="flex items-center justify-end">
            {!isLast ? (
              <button
                type="button"
                disabled={isLocked}
                onClick={goNext}
                aria-label={`Next: ${scenes[currentIdx + 1]?.label || 'Continue'}`}
                className={`inline-flex items-center justify-center gap-1 px-3 sm:px-5 h-[38px] sm:h-[40px] rounded-full text-xs sm:text-sm font-semibold shadow-sm transition-all cursor-pointer active:scale-[0.98] disabled:opacity-60 shrink-0 ${chromeTone.primaryBtnClass}`}
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                disabled={isLocked}
                onClick={handleReplay}
                aria-label={replayLabel}
                className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 h-[38px] sm:h-[40px] rounded-full text-xs sm:text-sm font-semibold shadow-sm transition-all cursor-pointer active:scale-[0.98] shrink-0 ${chromeTone.primaryBtnClass}`}
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate max-w-[92px] sm:max-w-none">{replayLabel}</span>
              </button>
            )}
          </div>
        </div>
      </footer>
    </section>
  );
}

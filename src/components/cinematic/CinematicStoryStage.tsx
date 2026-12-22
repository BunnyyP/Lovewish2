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
import { MusicAtmosphereProfile } from '../../utils/themeStyles';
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
  /** Optional scene-specific background synth music mood (smoothly updates active loop with no duplicates) */
  musicAtmosphere?: MusicAtmosphereProfile;
  /** Optional scene-specific entry SFX override */
  sfx?: 'chime' | 'page' | 'petal' | 'pop' | 'ring' | 'gift' | 'balloon';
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

      const targetScene = list[nextIdx];
      if (targetScene?.musicAtmosphere) {
        sound.setThemeAtmosphere(targetScene.musicAtmosphere);
      }

      if (!opts?.silent && enableSfx) {
        const sfxType = targetScene?.sfx ?? targetPreset.sfx;
        if (sfxType === 'ring') sound.playRingBoxOpen();
        else if (sfxType === 'gift') sound.playGiftUnwrap();
        else if (sfxType === 'balloon') sound.playBalloonPop();
        else if (sfxType === 'chime') sound.playSparkleChime();
        else if (sfxType === 'page') sound.playPageTurn();
        else if (sfxType === 'petal') sound.playPetalRustle();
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

      {/* Full-Bleed Edge-to-Edge Scene Viewport (theme artwork continues behind floating overlays) */}
      <div
        ref={scrollViewportRef}
        className={`absolute inset-0 z-20 overflow-x-clip overscroll-contain ${
          isLocked || !hasSceneOverflow ? 'overflow-y-hidden' : 'overflow-y-auto scroll-smooth'
        }`}
      >
        <div
          className="min-h-full w-full flex flex-col justify-center px-0"
          style={{
            perspective: '1400px',
            paddingTop: embedded
              ? '3.85rem'
              : 'max(4.15rem, calc(env(safe-area-inset-top, 0px) + 3.65rem))',
            paddingBottom: embedded
              ? bottomAccessory
                ? '6.6rem'
                : '4.5rem'
              : bottomAccessory
                ? 'max(6.6rem, calc(env(safe-area-inset-bottom, 0px) + 6rem))'
                : 'max(4.7rem, calc(env(safe-area-inset-bottom, 0px) + 4.2rem))',
          }}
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

      {/* Single Borderless Floating Top Overlay (zero black bar, zero divider lines, zero double headers) */}
      <div
        className="absolute inset-x-0 top-0 z-40 pointer-events-none px-2.5 sm:px-4"
        style={{
          paddingTop: embedded ? '0.5rem' : 'max(0.5rem, env(safe-area-inset-top, 0px))',
        }}
      >
        <div className="max-w-6xl mx-auto flex flex-nowrap items-center justify-between gap-1.5 min-w-0">
          {topBanner ? (
            /* Preview mode: single compact floating row merging Home / Step / Audio / Order */
            <>
              <div className="flex items-center gap-1.5 min-w-0 flex-1 pointer-events-none">
                {topBanner}
                <span
                  aria-label={`Scene ${currentIdx + 1} of ${scenes.length}`}
                  className={`inline-flex items-center px-2 h-8 rounded-full text-[10.5px] font-semibold tabular-nums backdrop-blur-xl shadow-[0_4px_14px_rgba(0,0,0,0.14)] pointer-events-auto shrink-0 ${
                    chromeTone.isDark
                      ? 'bg-stone-950/55 text-stone-100'
                      : 'bg-white/62 text-stone-800'
                  }`}
                >
                  {currentIdx + 1}/{scenes.length}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 pointer-events-auto">
                {headerActions}
              </div>
            </>
          ) : (
            /* Shared live / owner mode: floating scene chip on left + floating icon pills on right */
            <>
              <div className="flex items-center gap-1.5 min-w-0 flex-1 pointer-events-none">
                {onClose && (
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label={closeLabel}
                    className={`pointer-events-auto inline-flex items-center justify-center w-9 h-9 rounded-full backdrop-blur-xl shadow-[0_4px_14px_rgba(0,0,0,0.16)] cursor-pointer transition-colors shrink-0 ${
                      chromeTone.isDark
                        ? 'bg-stone-950/55 text-stone-100 hover:bg-stone-900/75'
                        : 'bg-white/68 text-stone-800 hover:bg-white/85'
                    }`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
                <div
                  className={`pointer-events-auto inline-flex items-center gap-1.5 px-2.5 h-8 max-w-[60vw] sm:max-w-[340px] rounded-full backdrop-blur-xl shadow-[0_4px_14px_rgba(0,0,0,0.14)] min-w-0 ${
                    chromeTone.isDark
                      ? 'bg-stone-950/52 text-stone-100'
                      : 'bg-white/64 text-stone-850'
                  }`}
                >
                  <span className="text-[10.5px] sm:text-[11px] font-bold tabular-nums shrink-0 opacity-90">
                    {currentIdx + 1}/{scenes.length}
                  </span>
                  {(activeScene.title || activeScene.label || storyTitle) && (
                    <span className="hidden min-[380px]:inline text-[11px] font-medium truncate opacity-85">
                      {activeScene.title || activeScene.label || storyTitle}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 pointer-events-auto">
                {headerActions}
                {!isLast && (scenes.length > 2 || onSkip) && (
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={handleSkip}
                    aria-label={`${skipLabel} to finale`}
                    title={`${skipLabel} to finale`}
                    className={`inline-flex items-center justify-center gap-1 px-2.5 h-9 min-w-[36px] rounded-full text-[11px] font-semibold backdrop-blur-xl shadow-[0_4px_14px_rgba(0,0,0,0.14)] cursor-pointer transition-all disabled:opacity-40 shrink-0 ${
                      chromeTone.isDark
                        ? 'bg-stone-950/55 text-stone-100 hover:bg-stone-900/75'
                        : 'bg-white/68 text-stone-800 hover:bg-white/85'
                    }`}
                  >
                    <span className="hidden sm:inline">{skipLabel}</span>
                    <SkipForward className="w-3.5 h-3.5 shrink-0" />
                  </button>
                )}
                {onShare && (
                  <button
                    type="button"
                    onClick={onShare}
                    aria-label={shareCopied ? 'Link copied' : 'Share surprise'}
                    className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 h-9 min-w-[36px] rounded-full text-xs font-semibold backdrop-blur-xl shadow-[0_4px_14px_rgba(0,0,0,0.14)] cursor-pointer transition-all shrink-0 ${
                      chromeTone.isDark
                        ? 'bg-stone-950/55 text-stone-100 hover:bg-stone-900/75'
                        : 'bg-white/68 text-stone-800 hover:bg-white/85'
                    }`}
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
                    className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 h-9 min-w-[36px] rounded-full text-xs font-semibold shadow-[0_4px_14px_rgba(0,0,0,0.18)] cursor-pointer transition-all shrink-0 ${chromeTone.primaryBtnClass}`}
                  >
                    <Wand2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">Edit</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Borderless Floating Bottom Navigation Capsule (no footer slab, no horizontal divider) */}
      <div
        className="absolute inset-x-0 bottom-0 z-40 pointer-events-none flex flex-col items-center gap-1.5 px-3"
        style={{
          paddingBottom: embedded ? '0.6rem' : 'max(0.6rem, env(safe-area-inset-bottom, 0px))',
        }}
      >
        {bottomAccessory && (
          <div className="pointer-events-auto w-full max-w-md">{bottomAccessory}</div>
        )}

        <nav
          aria-label="Scene navigation"
          className={`pointer-events-auto inline-flex items-center justify-center gap-1 sm:gap-2 p-1.5 rounded-full backdrop-blur-xl max-w-full ${
            chromeTone.isDark
              ? 'bg-stone-950/58 shadow-[0_8px_28px_rgba(0,0,0,0.42)]'
              : 'bg-white/64 shadow-[0_8px_28px_rgba(30,15,20,0.16)]'
          } ${reserveAudioCorner ? 'mr-12 sm:mr-14' : ''}`}
        >
          {/* Previous Button */}
          <button
            type="button"
            disabled={isFirst || isLocked}
            onClick={goPrev}
            aria-label="Previous scene"
            className={`inline-flex items-center justify-center gap-1 h-[38px] min-w-[38px] px-2.5 sm:px-3.5 rounded-full text-xs font-semibold transition-all cursor-pointer disabled:opacity-30 disabled:cursor-default shrink-0 ${
              chromeTone.isDark
                ? 'bg-white/12 text-white hover:bg-white/20'
                : 'bg-stone-900/7 text-stone-800 hover:bg-stone-900/12'
            }`}
          >
            <ChevronLeft className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Prev</span>
          </button>

          {/* Centered Scene Progress Dots */}
          <div
            className="flex items-center justify-center gap-0.5 sm:gap-1 overflow-x-auto no-scrollbar max-w-[155px] sm:max-w-[340px] px-1"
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
                        ? `w-4 sm:w-6 ${chromeTone.dotActiveClass}`
                        : visited
                          ? `w-1.5 opacity-70 ${chromeTone.dotActiveClass}`
                          : `w-1.5 ${chromeTone.dotIdleClass}`
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Primary Next / Replay Action */}
          {!isLast ? (
            <button
              type="button"
              disabled={isLocked}
              onClick={goNext}
              aria-label={`Next: ${scenes[currentIdx + 1]?.label || 'Continue'}`}
              className={`inline-flex items-center justify-center gap-0.5 px-3.5 sm:px-4 h-[38px] rounded-full text-xs font-semibold shadow-sm transition-all cursor-pointer active:scale-[0.98] disabled:opacity-60 shrink-0 ${chromeTone.primaryBtnClass}`}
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
              className={`inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 h-[38px] rounded-full text-xs font-semibold shadow-sm transition-all cursor-pointer active:scale-[0.98] shrink-0 ${chromeTone.primaryBtnClass}`}
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate max-w-[84px] sm:max-w-none">{replayLabel}</span>
            </button>
          )}
        </nav>
      </div>
    </section>
  );
}

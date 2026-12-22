import type { TargetAndTransition, Transition } from 'motion/react';
import { ThemeType } from '../../types';
import { getThemeStyles } from '../../utils/themeStyles';

/**
 * Ten distinct GPU-composited 3D cinematic transition styles supported
 * across Lovewish's 33 greeting themes.
 */
export type CinematicTransitionStyle =
  | 'fade-depth'
  | 'zoom-reveal'
  | 'magical-portal'
  | 'heart-petal-drift'
  | 'envelope-3d'
  | 'page-turn'
  | 'blur-focus'
  | 'particle-dissolve'
  | 'light-sweep'
  | 'cinema-replace';

export interface CinematicTransitionPreset {
  style: CinematicTransitionStyle;
  label: string;
  /** Outgoing scene duration (seconds). Exit + Enter totals ~760-1120ms. */
  exitDurationSec: number;
  /** Incoming scene duration (seconds). Exit + Enter totals ~760-1120ms. */
  enterDurationSec: number;
  /** Total combined choreography duration (seconds) */
  durationSec: number;
  ease: [number, number, number, number];
  exitEase: [number, number, number, number];
  /** Optional accent gradient rendered briefly during scene handoff */
  veilGradient: string;
  /** Optional subtle motif glyph shown briefly on veil handoff */
  veilGlyph?: string;
  /** Lock duration in ms synced to full exit+enter choreography to prevent double transitions */
  lockMs: number;
  /** Soft audio cue profile on manual scene navigation */
  sfx: 'chime' | 'page' | 'petal' | 'pop';
}

const DEFAULT_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const CINEMA_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const EXIT_EASE: [number, number, number, number] = [0.4, 0, 0.85, 0.25];
const PAGE_EASE: [number, number, number, number] = [0.25, 0.9, 0.28, 1];

function makePreset(
  style: CinematicTransitionStyle,
  label: string,
  exitDurationSec: number,
  enterDurationSec: number,
  ease: [number, number, number, number],
  exitEase: [number, number, number, number],
  veilGradient: string,
  sfx: 'chime' | 'page' | 'petal' | 'pop',
  veilGlyph?: string
): CinematicTransitionPreset {
  const durationSec = Number((exitDurationSec + enterDurationSec).toFixed(2));
  return {
    style,
    label,
    exitDurationSec,
    enterDurationSec,
    durationSec,
    ease,
    exitEase,
    veilGradient,
    veilGlyph,
    lockMs: Math.round(durationSec * 1000),
    sfx,
  };
}

export const TRANSITION_STYLE_LIBRARY: Record<
  CinematicTransitionStyle,
  CinematicTransitionPreset
> = {
  'fade-depth': makePreset(
    'fade-depth',
    '3D Fade & Depth Drift',
    0.32,
    0.48,
    DEFAULT_EASE,
    EXIT_EASE,
    'linear-gradient(125deg, rgba(255,255,255,0.08), rgba(244,63,94,0.10))',
    'pop'
  ),
  'zoom-reveal': makePreset(
    'zoom-reveal',
    '3D Camera Zoom Reveal',
    0.34,
    0.54,
    CINEMA_EASE,
    EXIT_EASE,
    'radial-gradient(circle at 50% 46%, rgba(251,191,36,0.20), rgba(244,63,94,0.08) 45%, transparent 70%)',
    'chime'
  ),
  'magical-portal': makePreset(
    'magical-portal',
    'Magical 3D Portal Reveal',
    0.4,
    0.68,
    CINEMA_EASE,
    EXIT_EASE,
    'radial-gradient(circle at 50% 50%, rgba(196,181,253,0.28), rgba(56,189,248,0.12) 40%, rgba(15,23,42,0.18) 65%, transparent 82%)',
    'chime',
    '✦'
  ),
  'heart-petal-drift': makePreset(
    'heart-petal-drift',
    'Heart & Petal Drift',
    0.36,
    0.58,
    DEFAULT_EASE,
    EXIT_EASE,
    'linear-gradient(135deg, rgba(244,114,182,0.22), rgba(251,113,133,0.12), transparent 72%)',
    'petal',
    '❀'
  ),
  'envelope-3d': makePreset(
    'envelope-3d',
    '3D Envelope Lift',
    0.38,
    0.62,
    CINEMA_EASE,
    EXIT_EASE,
    'linear-gradient(180deg, rgba(212,175,55,0.20), rgba(136,19,55,0.12), transparent 74%)',
    'page'
  ),
  'page-turn': makePreset(
    'page-turn',
    '3D Heirloom Page Turn',
    0.38,
    0.6,
    PAGE_EASE,
    EXIT_EASE,
    'linear-gradient(90deg, rgba(212,175,55,0.16), transparent 36%, rgba(255,253,245,0.18) 100%)',
    'page'
  ),
  'blur-focus': makePreset(
    'blur-focus',
    'Optical Depth Focus',
    0.34,
    0.52,
    DEFAULT_EASE,
    EXIT_EASE,
    'radial-gradient(circle at 50% 45%, rgba(255,255,255,0.18), transparent 68%)',
    'pop'
  ),
  'particle-dissolve': makePreset(
    'particle-dissolve',
    'Starlight Shimmer Dissolve',
    0.38,
    0.6,
    CINEMA_EASE,
    EXIT_EASE,
    'radial-gradient(circle at 50% 42%, rgba(253,224,71,0.20), rgba(99,102,241,0.14) 48%, transparent 74%)',
    'chime',
    '✧'
  ),
  'light-sweep': makePreset(
    'light-sweep',
    'Golden Cinema Light Sweep',
    0.36,
    0.56,
    CINEMA_EASE,
    EXIT_EASE,
    'linear-gradient(108deg, transparent 20%, rgba(253,230,138,0.28) 50%, transparent 80%)',
    'chime'
  ),
  'cinema-replace': makePreset(
    'cinema-replace',
    'Anamorphic Cinema Cut',
    0.32,
    0.5,
    [0.32, 0, 0.2, 1],
    EXIT_EASE,
    'linear-gradient(180deg, rgba(0,0,0,0.32), transparent 32%, transparent 68%, rgba(0,0,0,0.32))',
    'pop'
  ),
};

/**
 * Explicit creative-direction mapping for every single one of Lovewish's
 * 33 theme IDs so each theme feels alive with its own distinct storytelling rhythm.
 */
export const THEME_TRANSITION_MAP: Record<ThemeType, CinematicTransitionStyle> = {
  // 4 Canonical Exclusive World Themes
  'celebration-experience': 'zoom-reveal',
  'eternal-love-letter': 'envelope-3d',
  'our-forever-story': 'page-turn',
  'the-big-question': 'magical-portal',

  // 15 Additional World Themes
  'midnight-rose': 'heart-petal-drift',
  'royal-romance': 'light-sweep',
  'golden-hour': 'light-sweep',
  'lavender-galaxy': 'magical-portal',
  'ocean-dream': 'blur-focus',
  'vintage-love': 'page-turn',
  'cherry-blossom': 'heart-petal-drift',
  'dreamy-aurora': 'particle-dissolve',
  'eternal-white': 'blur-focus',
  'red-velvet': 'envelope-3d',
  'starlight-romance': 'particle-dissolve',
  'paris-love': 'page-turn',
  'moonlight-garden': 'fade-depth',
  'pink-paradise': 'zoom-reveal',
  'cinematic-memories': 'cinema-replace',

  // 14 Legacy Themes
  rose: 'heart-petal-drift',
  'couple-love': 'envelope-3d',
  'celestial-stardust': 'particle-dissolve',
  surprise: 'zoom-reveal',
  midnight: 'magical-portal',
  'sensual-passion': 'blur-focus',
  sunset: 'light-sweep',
  crimson: 'cinema-replace',
  emerald: 'fade-depth',
  sakura: 'heart-petal-drift',
  lavender: 'blur-focus',
  candyland: 'zoom-reveal',
  vintage: 'page-turn',
  peach: 'fade-depth',
};

const MOOD_FALLBACK_STYLE: Record<string, CinematicTransitionStyle> = {
  velvet: 'heart-petal-drift',
  breeze: 'fade-depth',
  celestial: 'magical-portal',
  cinema: 'cinema-replace',
  playful: 'zoom-reveal',
};

export function getCinematicTransitionPreset(
  theme: ThemeType,
  overrideStyle?: CinematicTransitionStyle
): CinematicTransitionPreset {
  if (overrideStyle && TRANSITION_STYLE_LIBRARY[overrideStyle]) {
    return TRANSITION_STYLE_LIBRARY[overrideStyle];
  }
  const mapped = THEME_TRANSITION_MAP[theme];
  if (mapped && TRANSITION_STYLE_LIBRARY[mapped]) {
    return TRANSITION_STYLE_LIBRARY[mapped];
  }
  const styles = getThemeStyles(theme);
  const moodStyle = MOOD_FALLBACK_STYLE[styles.transitionMood] || 'fade-depth';
  return TRANSITION_STYLE_LIBRARY[moodStyle];
}

export interface SceneMotionSpec {
  initial: TargetAndTransition;
  animate: TargetAndTransition;
  exit: TargetAndTransition;
  transformOrigin: string;
}

/**
 * Computes GPU-composited 3D enter/exit motion keyframes for the active scene.
 * Exit + Enter durations total ~760-1080ms inside AnimatePresence mode="wait".
 * Strictly honors prefers-reduced-motion by collapsing to calm opacity crossfades.
 */
export function buildSceneMotionSpec(
  preset: CinematicTransitionPreset,
  direction: 1 | -1,
  reducedMotion: boolean
): SceneMotionSpec {
  if (reducedMotion) {
    const fadeTransition: Transition = { duration: 0.18, ease: 'easeOut' };
    return {
      initial: { opacity: 0 },
      animate: { opacity: 1, transition: fadeTransition },
      exit: { opacity: 0, transition: { duration: 0.14, ease: 'easeIn' } },
      transformOrigin: 'center center',
    };
  }

  const enterTx: Transition = {
    duration: preset.enterDurationSec,
    ease: preset.ease,
  };
  const exitTx: Transition = {
    duration: preset.exitDurationSec,
    ease: preset.exitEase,
  };

  switch (preset.style) {
    case 'zoom-reveal':
      return {
        initial: {
          opacity: 0,
          scale: direction > 0 ? 0.88 : 1.1,
          y: direction * 18,
          z: direction > 0 ? -90 : 70,
          rotateX: direction * 4,
        },
        animate: {
          opacity: 1,
          scale: 1,
          y: 0,
          z: 0,
          rotateX: 0,
          transition: enterTx,
        },
        exit: {
          opacity: 0,
          scale: direction > 0 ? 1.07 : 0.91,
          y: direction * -14,
          z: direction > 0 ? 60 : -75,
          rotateX: direction * -3,
          transition: exitTx,
        },
        transformOrigin: 'center 48%',
      };

    case 'magical-portal':
      return {
        initial: {
          opacity: 0,
          scale: direction > 0 ? 0.82 : 1.16,
          z: direction > 0 ? -160 : 120,
          rotateX: direction * 6,
          filter: 'blur(9px)',
        },
        animate: {
          opacity: 1,
          scale: 1,
          z: 0,
          rotateX: 0,
          filter: 'blur(0px)',
          transition: enterTx,
        },
        exit: {
          opacity: 0,
          scale: direction > 0 ? 1.14 : 0.84,
          z: direction > 0 ? 110 : -140,
          rotateX: direction * -5,
          filter: 'blur(8px)',
          transition: exitTx,
        },
        transformOrigin: 'center center',
      };

    case 'heart-petal-drift':
      return {
        initial: {
          opacity: 0,
          x: direction * 48,
          y: 22,
          z: -60,
          rotateY: direction * -9,
          rotateZ: direction * 1.1,
          scale: 0.96,
        },
        animate: {
          opacity: 1,
          x: 0,
          y: 0,
          z: 0,
          rotateY: 0,
          rotateZ: 0,
          scale: 1,
          transition: enterTx,
        },
        exit: {
          opacity: 0,
          x: direction * -42,
          y: -18,
          z: -45,
          rotateY: direction * 8,
          rotateZ: direction * -0.9,
          scale: 0.97,
          transition: exitTx,
        },
        transformOrigin: 'center center',
      };

    case 'envelope-3d':
      return {
        initial: {
          opacity: 0,
          y: direction * 34,
          z: -100,
          rotateX: direction * 16,
          scale: 0.94,
        },
        animate: {
          opacity: 1,
          y: 0,
          z: 0,
          rotateX: 0,
          scale: 1,
          transition: enterTx,
        },
        exit: {
          opacity: 0,
          y: direction * -28,
          z: -80,
          rotateX: direction * -13,
          scale: 0.95,
          transition: exitTx,
        },
        transformOrigin: direction > 0 ? 'center 18%' : 'center 82%',
      };

    case 'page-turn':
      return {
        initial: {
          opacity: 0,
          x: direction * 46,
          z: -70,
          rotateY: direction * -20,
          scale: 0.95,
        },
        animate: {
          opacity: 1,
          x: 0,
          z: 0,
          rotateY: 0,
          scale: 1,
          transition: enterTx,
        },
        exit: {
          opacity: 0,
          x: direction * -46,
          z: -70,
          rotateY: direction * 18,
          scale: 0.95,
          transition: exitTx,
        },
        transformOrigin: direction > 0 ? '18% center' : '82% center',
      };

    case 'blur-focus':
      return {
        initial: {
          opacity: 0,
          scale: 1.05,
          z: 55,
          filter: 'blur(11px)',
        },
        animate: {
          opacity: 1,
          scale: 1,
          z: 0,
          filter: 'blur(0px)',
          transition: enterTx,
        },
        exit: {
          opacity: 0,
          scale: 0.95,
          z: -60,
          filter: 'blur(9px)',
          transition: exitTx,
        },
        transformOrigin: 'center center',
      };

    case 'particle-dissolve':
      return {
        initial: {
          opacity: 0,
          scale: 0.92,
          y: direction * 16,
          z: -90,
          rotateX: direction * 5,
          filter: 'blur(7px)',
        },
        animate: {
          opacity: 1,
          scale: 1,
          y: 0,
          z: 0,
          rotateX: 0,
          filter: 'blur(0px)',
          transition: enterTx,
        },
        exit: {
          opacity: 0,
          scale: 1.06,
          y: direction * -16,
          z: 65,
          rotateX: direction * -4,
          filter: 'blur(7px)',
          transition: exitTx,
        },
        transformOrigin: 'center center',
      };

    case 'light-sweep':
      return {
        initial: {
          opacity: 0,
          x: direction * 38,
          z: -75,
          rotateY: direction * -10,
          scale: 0.96,
        },
        animate: {
          opacity: 1,
          x: 0,
          z: 0,
          rotateY: 0,
          scale: 1,
          transition: enterTx,
        },
        exit: {
          opacity: 0,
          x: direction * -32,
          z: -55,
          rotateY: direction * 8,
          scale: 0.97,
          transition: exitTx,
        },
        transformOrigin: 'center center',
      };

    case 'cinema-replace':
      return {
        initial: {
          opacity: 0,
          x: direction * 34,
          z: -55,
          scale: 1.045,
          rotateY: direction * -5,
        },
        animate: {
          opacity: 1,
          x: 0,
          z: 0,
          scale: 1,
          rotateY: 0,
          transition: enterTx,
        },
        exit: {
          opacity: 0,
          x: direction * -30,
          z: -55,
          scale: 0.965,
          rotateY: direction * 4,
          transition: exitTx,
        },
        transformOrigin: 'center center',
      };

    case 'fade-depth':
    default:
      return {
        initial: {
          opacity: 0,
          y: direction * 26,
          z: -85,
          rotateX: direction * 6,
          scale: 0.96,
        },
        animate: {
          opacity: 1,
          y: 0,
          z: 0,
          rotateX: 0,
          scale: 1,
          transition: enterTx,
        },
        exit: {
          opacity: 0,
          y: direction * -22,
          z: -65,
          rotateX: direction * -4,
          scale: 0.97,
          transition: exitTx,
        },
        transformOrigin: 'center center',
      };
  }
}

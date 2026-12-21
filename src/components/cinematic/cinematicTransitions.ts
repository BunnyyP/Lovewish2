import type { Transition, TargetAndTransition } from 'motion/react';
import { ThemeType } from '../../types';
import { getThemeStyles } from '../../utils/themeStyles';

/**
 * Ten distinct compositor-friendly cinematic transition styles supported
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
  durationSec: number;
  ease: [number, number, number, number];
  /** Optional accent gradient rendered briefly during scene handoff */
  veilGradient: string;
  /** Optional subtle motif glyph shown briefly on veil handoff */
  veilGlyph?: string;
  /** Lock duration in ms to avoid double-tap overlap */
  lockMs: number;
  /** Soft audio cue profile on manual scene navigation */
  sfx: 'chime' | 'page' | 'petal' | 'pop';
}

const DEFAULT_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const CINEMA_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const TRANSITION_STYLE_LIBRARY: Record<
  CinematicTransitionStyle,
  CinematicTransitionPreset
> = {
  'fade-depth': {
    style: 'fade-depth',
    label: 'Fade & Depth Drift',
    durationSec: 0.42,
    ease: DEFAULT_EASE,
    veilGradient: 'linear-gradient(120deg, rgba(255,255,255,0.06), rgba(244,63,94,0.08))',
    lockMs: 420,
    sfx: 'pop',
  },
  'zoom-reveal': {
    style: 'zoom-reveal',
    label: 'Soft Zoom Reveal',
    durationSec: 0.48,
    ease: CINEMA_EASE,
    veilGradient: 'radial-gradient(circle at 50% 45%, rgba(251,191,36,0.16), transparent 65%)',
    lockMs: 480,
    sfx: 'chime',
  },
  'magical-portal': {
    style: 'magical-portal',
    label: 'Magical Portal Reveal',
    durationSec: 0.56,
    ease: CINEMA_EASE,
    veilGradient: 'radial-gradient(circle at 50% 50%, rgba(167,139,250,0.22), rgba(15,23,42,0.14) 55%, transparent 78%)',
    veilGlyph: '✦',
    lockMs: 560,
    sfx: 'chime',
  },
  'heart-petal-drift': {
    style: 'heart-petal-drift',
    label: 'Heart & Petal Drift',
    durationSec: 0.5,
    ease: DEFAULT_EASE,
    veilGradient: 'linear-gradient(135deg, rgba(244,114,182,0.18), rgba(251,113,133,0.10), transparent 70%)',
    veilGlyph: '❀',
    lockMs: 500,
    sfx: 'petal',
  },
  'envelope-3d': {
    style: 'envelope-3d',
    label: '3D Envelope Lift',
    durationSec: 0.52,
    ease: CINEMA_EASE,
    veilGradient: 'linear-gradient(180deg, rgba(212,175,55,0.14), rgba(136,19,55,0.08), transparent 72%)',
    lockMs: 520,
    sfx: 'page',
  },
  'page-turn': {
    style: 'page-turn',
    label: 'Heirloom Page Turn',
    durationSec: 0.5,
    ease: [0.25, 0.9, 0.3, 1],
    veilGradient: 'linear-gradient(90deg, rgba(212,175,55,0.12), transparent 35%, rgba(255,253,245,0.14) 100%)',
    lockMs: 500,
    sfx: 'page',
  },
  'blur-focus': {
    style: 'blur-focus',
    label: 'Optical Blur-to-Focus',
    durationSec: 0.46,
    ease: DEFAULT_EASE,
    veilGradient: 'radial-gradient(circle at 50% 45%, rgba(255,255,255,0.12), transparent 68%)',
    lockMs: 460,
    sfx: 'pop',
  },
  'particle-dissolve': {
    style: 'particle-dissolve',
    label: 'Starlight Shimmer Dissolve',
    durationSec: 0.52,
    ease: CINEMA_EASE,
    veilGradient: 'radial-gradient(circle at 50% 40%, rgba(253,224,71,0.16), rgba(99,102,241,0.12) 48%, transparent 74%)',
    veilGlyph: '✧',
    lockMs: 520,
    sfx: 'chime',
  },
  'light-sweep': {
    style: 'light-sweep',
    label: 'Golden Light Sweep',
    durationSec: 0.5,
    ease: CINEMA_EASE,
    veilGradient: 'linear-gradient(108deg, transparent 22%, rgba(253,230,138,0.22) 50%, transparent 78%)',
    lockMs: 500,
    sfx: 'chime',
  },
  'cinema-replace': {
    style: 'cinema-replace',
    label: 'Widescreen Cinema Cut',
    durationSec: 0.44,
    ease: [0.4, 0, 0.2, 1],
    veilGradient: 'linear-gradient(180deg, rgba(0,0,0,0.22), transparent 35%, transparent 65%, rgba(0,0,0,0.22))',
    lockMs: 440,
    sfx: 'pop',
  },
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
  transition: Transition;
}

/**
 * Computes GPU-composited enter/exit motion keyframes for the active scene.
 * Strictly honors prefers-reduced-motion by collapsing to calm opacity crossfades.
 */
export function buildSceneMotionSpec(
  preset: CinematicTransitionPreset,
  direction: 1 | -1,
  reducedMotion: boolean
): SceneMotionSpec {
  if (reducedMotion) {
    return {
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
      transition: { duration: 0.2, ease: 'easeOut' },
    };
  }

  const transition: Transition = {
    duration: preset.durationSec,
    ease: preset.ease,
  };

  switch (preset.style) {
    case 'zoom-reveal':
      return {
        initial: { opacity: 0, scale: direction > 0 ? 0.94 : 1.05, y: direction * 14 },
        animate: { opacity: 1, scale: 1, y: 0 },
        exit: { opacity: 0, scale: direction > 0 ? 1.04 : 0.95, y: direction * -10 },
        transition,
      };
    case 'magical-portal':
      return {
        initial: { opacity: 0, scale: direction > 0 ? 0.88 : 1.1, filter: 'blur(8px)' },
        animate: { opacity: 1, scale: 1, filter: 'blur(0px)' },
        exit: { opacity: 0, scale: direction > 0 ? 1.08 : 0.9, filter: 'blur(6px)' },
        transition,
      };
    case 'heart-petal-drift':
      return {
        initial: { opacity: 0, x: direction * 34, y: 18, rotate: direction * 0.6 },
        animate: { opacity: 1, x: 0, y: 0, rotate: 0 },
        exit: { opacity: 0, x: direction * -30, y: -14, rotate: direction * -0.5 },
        transition,
      };
    case 'envelope-3d':
      return {
        initial: { opacity: 0, y: direction * 28, rotateX: direction * 9, scale: 0.97 },
        animate: { opacity: 1, y: 0, rotateX: 0, scale: 1 },
        exit: { opacity: 0, y: direction * -22, rotateX: direction * -6, scale: 0.98 },
        transition,
      };
    case 'page-turn':
      return {
        initial: { opacity: 0, x: direction * 44, rotateY: direction * -11, scale: 0.98 },
        animate: { opacity: 1, x: 0, rotateY: 0, scale: 1 },
        exit: { opacity: 0, x: direction * -44, rotateY: direction * 11, scale: 0.98 },
        transition,
      };
    case 'blur-focus':
      return {
        initial: { opacity: 0, scale: 1.02, filter: 'blur(10px)' },
        animate: { opacity: 1, scale: 1, filter: 'blur(0px)' },
        exit: { opacity: 0, scale: 0.98, filter: 'blur(8px)' },
        transition,
      };
    case 'particle-dissolve':
      return {
        initial: { opacity: 0, scale: 0.95, y: direction * 12, filter: 'blur(6px)' },
        animate: { opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' },
        exit: { opacity: 0, scale: 1.03, y: direction * -12, filter: 'blur(6px)' },
        transition,
      };
    case 'light-sweep':
      return {
        initial: { opacity: 0, x: direction * 26, scale: 0.98 },
        animate: { opacity: 1, x: 0, scale: 1 },
        exit: { opacity: 0, x: direction * -22, scale: 0.99 },
        transition,
      };
    case 'cinema-replace':
      return {
        initial: { opacity: 0, x: direction * 20, scale: 1.025 },
        animate: { opacity: 1, x: 0, scale: 1 },
        exit: { opacity: 0, x: direction * -20, scale: 0.985 },
        transition,
      };
    case 'fade-depth':
    default:
      return {
        initial: { opacity: 0, y: direction * 22, scale: 0.985 },
        animate: { opacity: 1, y: 0, scale: 1 },
        exit: { opacity: 0, y: direction * -18, scale: 0.985 },
        transition,
      };
  }
}

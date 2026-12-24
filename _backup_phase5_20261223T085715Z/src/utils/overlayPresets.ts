import {
  AmbientSoundType,
  EntranceStyle,
  ExperienceEngineConfig,
  OverlayId,
  OverlayLayerConfig,
  PhotoPresentationMode,
  ThemeType,
} from '../types';
import { getThemeStyles } from './themeStyles';

export interface OverlayMeta {
  id: OverlayId;
  name: string;
  category: 'romantic' | 'celestial' | 'celebration' | 'cinema';
  description: string;
  badgeColor: string;
}

export const OVERLAY_CATALOG: OverlayMeta[] = [
  { id: 'floating-3d-hearts', name: 'Floating 3D Hearts', category: 'romantic', description: 'Depth-shaded floating crimson & rose hearts', badgeColor: 'bg-rose-500' },
  { id: 'falling-rose-petals', name: 'Falling Rose Petals', category: 'romantic', description: 'Tumbling silk petals drifting in gentle breeze', badgeColor: 'bg-pink-600' },
  { id: 'floating-flowers', name: 'Floating Flowers', category: 'romantic', description: 'Delicate blossoms gliding softly across screen', badgeColor: 'bg-pink-400' },
  { id: 'golden-dust', name: 'Golden Dust', category: 'romantic', description: 'Warm sunlit champagne flecks shimmering slowly', badgeColor: 'bg-amber-500' },
  { id: 'fairy-dust', name: 'Fairy Dust', category: 'celestial', description: 'Iridescent sparkling pixie trails & glimmer', badgeColor: 'bg-fuchsia-400' },
  { id: 'sparkling-stars', name: 'Sparkling Stars', category: 'celestial', description: 'Twinkling four-point stars in night & dusk', badgeColor: 'bg-yellow-400' },
  { id: 'fireflies', name: 'Fireflies', category: 'celestial', description: 'Warm wandering bioluminescent garden lights', badgeColor: 'bg-emerald-400' },
  { id: 'glowing-particles', name: 'Glowing Particles', category: 'celestial', description: 'Weightless ambient orbs rising cleanly', badgeColor: 'bg-cyan-400' },
  { id: 'floating-balloons', name: 'Floating Balloons', category: 'celebration', description: 'Glossy festive balloons drifting skyward', badgeColor: 'bg-pink-500' },
  { id: 'confetti-rain', name: 'Confetti Rain', category: 'celebration', description: 'Tumbling foil confetti ribbons & celebration flutter', badgeColor: 'bg-indigo-500' },
  { id: 'snowfall', name: 'Snowfall', category: 'celestial', description: 'Quiet winter flakes drifting across moonlight', badgeColor: 'bg-sky-200' },
  { id: 'romantic-bokeh', name: 'Romantic Bokeh', category: 'cinema', description: 'Soft out-of-focus camera light circles', badgeColor: 'bg-amber-400' },
  { id: 'aurora-glow', name: 'Aurora Glow', category: 'celestial', description: 'Flowing polar light ribbons across canvas', badgeColor: 'bg-teal-400' },
  { id: 'cinematic-film-grain', name: 'Cinematic Film Grain', category: 'cinema', description: 'Subtle 35mm analog grain & warm vignette', badgeColor: 'bg-stone-500' },
  { id: 'light-leaks', name: 'Light Leaks', category: 'cinema', description: 'Warm golden-rose film exposure washes', badgeColor: 'bg-orange-400' },
  { id: 'soft-lens-flare', name: 'Soft Lens Flare', category: 'cinema', description: 'Delicate anamorphic prism shimmer', badgeColor: 'bg-amber-300' },
  { id: 'heartbeat-glow', name: 'Heartbeat Glow', category: 'romantic', description: 'Rhythmic warm vignette pulse synced to music', badgeColor: 'bg-red-500' },
  { id: 'fireworks', name: 'Fireworks', category: 'celebration', description: 'Blooming celebratory sparks in upper sky', badgeColor: 'bg-violet-500' },
  { id: 'shooting-stars', name: 'Shooting Stars', category: 'celestial', description: 'Rare luminous wishing meteors streaking past', badgeColor: 'bg-sky-400' },
  { id: 'floating-memory-photos', name: 'Floating Memory Photos', category: 'cinema', description: 'Mini polaroids from your gallery drifting softly', badgeColor: 'bg-rose-400' },
];

export function createDefaultLayer(id: OverlayId, enabled = false): OverlayLayerConfig {
  const isAmbientShader =
    id === 'aurora-glow' ||
    id === 'cinematic-film-grain' ||
    id === 'light-leaks' ||
    id === 'soft-lens-flare' ||
    id === 'heartbeat-glow';

  return {
    id,
    enabled,
    intensity: isAmbientShader ? 0.55 : 0.7,
    speed: 1.0,
    opacity: isAmbientShader ? 0.5 : 0.75,
    density: 0.75,
    size: 1.0,
  };
}

export function buildOverlaysForTheme(theme?: ThemeType): OverlayLayerConfig[] {
  const defaults = getThemeStyles(theme).defaultOverlays || ['floating-3d-hearts', 'fairy-dust'];
  return OVERLAY_CATALOG.map((meta) => createDefaultLayer(meta.id, defaults.includes(meta.id)));
}

export function resolveActiveOverlays(
  overlays: OverlayLayerConfig[] | undefined,
  theme?: ThemeType,
  maxAllowed?: number
): OverlayLayerConfig[] {
  const base = overlays && overlays.length > 0 ? overlays : buildOverlaysForTheme(theme);
  const byId = new Map<OverlayId, OverlayLayerConfig>();
  for (const item of base) {
    byId.set(item.id, item);
  }
  const merged = OVERLAY_CATALOG.map((meta) => byId.get(meta.id) || createDefaultLayer(meta.id, false));
  if (typeof maxAllowed === 'number' && maxAllowed >= 0) {
    let enabledCount = 0;
    return merged.map((layer) => {
      if (!layer.enabled) return layer;
      enabledCount += 1;
      return enabledCount <= maxAllowed ? layer : { ...layer, enabled: false };
    });
  }
  return merged;
}

export interface RomanticExperiencePreset {
  id: string;
  name: string;
  subtitle: string;
  theme: ThemeType;
  entranceStyle: EntranceStyle;
  photoMode: PhotoPresentationMode;
  ambientSound: AmbientSoundType;
  overlayIds: OverlayId[];
}

export const ROMANTIC_EXPERIENCE_PRESETS: RomanticExperiencePreset[] = [
  {
    id: 'eternal-love-letter-keepsake',
    name: 'Eternal Love Letter',
    subtitle: 'Wax seal envelope, ivory parchment letter, flower bouquet & memory map',
    theme: 'eternal-love-letter',
    entranceStyle: 'classic-wax-seal',
    photoMode: 'scrapbook-album',
    ambientSound: 'none',
    overlayIds: ['falling-rose-petals', 'golden-dust', 'soft-lens-flare'],
  },
  {
    id: 'midnight-cinema',
    name: 'Midnight Velvet Premiere',
    subtitle: 'Crimson rose petals, 35mm film grain & candlelight romance',
    theme: 'midnight-rose',
    entranceStyle: 'velvet-box',
    photoMode: 'ken-burns-slideshow',
    ambientSound: 'warm-fireplace',
    overlayIds: ['falling-rose-petals', 'heartbeat-glow', 'cinematic-film-grain'],
  },
  {
    id: 'sakura-daydream',
    name: 'Kyoto Sakura Daydream',
    subtitle: 'Drifting cherry blossoms, ribbon wax seal & scrapbook pages',
    theme: 'cherry-blossom',
    entranceStyle: 'floral-ribbon',
    photoMode: 'scrapbook-album',
    ambientSound: 'wind-chimes',
    overlayIds: ['falling-rose-petals', 'floating-flowers', 'fairy-dust'],
  },
  {
    id: 'royal-gilded',
    name: 'Royal Champagne Gala',
    subtitle: 'Deep plum gold seal, 3D carousel & crown fireworks',
    theme: 'royal-romance',
    entranceStyle: 'royal-gold-envelope',
    photoMode: 'carousel-3d',
    ambientSound: 'none',
    overlayIds: ['golden-dust', 'romantic-bokeh', 'fireworks'],
  },
  {
    id: 'starlight-observatory',
    name: 'Starlight Wishing Night',
    subtitle: 'Meteor showers, aurora ribbons & floating wish bubbles',
    theme: 'starlight-romance',
    entranceStyle: 'floating-letter',
    photoMode: 'floating-bubbles',
    ambientSound: 'soft-rain',
    overlayIds: ['sparkling-stars', 'shooting-stars', 'aurora-glow'],
  },
  {
    id: 'golden-sunset',
    name: 'Golden Hour Keepsake',
    subtitle: 'Sunlit apricot glow, lens flare & photo booth memories',
    theme: 'golden-hour',
    entranceStyle: 'classic-wax-seal',
    photoMode: 'photo-booth',
    ambientSound: 'ocean-waves',
    overlayIds: ['golden-dust', 'soft-lens-flare', 'light-leaks'],
  },
  {
    id: 'paris-postcard',
    name: 'Parisian Love Letter',
    subtitle: 'Heirloom parchment chapters, blossoms & warm bokeh',
    theme: 'paris-love',
    entranceStyle: 'floral-ribbon',
    photoMode: 'story-chapters',
    ambientSound: 'none',
    overlayIds: ['floating-flowers', 'romantic-bokeh', 'golden-dust'],
  },
];

export function applyPresetToExperience(
  preset: RomanticExperiencePreset,
  prev?: ExperienceEngineConfig
): ExperienceEngineConfig {
  const overlays = OVERLAY_CATALOG.map((meta) =>
    createDefaultLayer(meta.id, preset.overlayIds.includes(meta.id))
  );
  return {
    ...prev,
    entranceStyle: preset.entranceStyle,
    photoMode: preset.photoMode,
    ambientSoundType: preset.ambientSound,
    overlays,
  };
}

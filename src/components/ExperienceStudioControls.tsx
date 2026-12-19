import { useState } from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Crown,
  Eraser,
  Film,
  Flame,
  Gift,
  Heart,
  HelpCircle,
  Lock,
  Music,
  Palette,
  PartyPopper,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  Wind,
} from 'lucide-react';
import {
  AmbientSoundType,
  BirthdayConfig,
  EntranceStyle,
  ExperienceEngineConfig,
  ExperienceSectionId,
  OverlayId,
  OverlayLayerConfig,
  PhotoPresentationMode,
  QuizQuestionItem,
  SpinWheelOption,
  StoryPageItem,
  ThemeType,
  TimelineMemoryItem,
} from '../types';
import { EXCLUSIVE_THEMES_CATALOG, ThemeCatalogEntry } from '../utils/themeStyles';
import { getCanonicalSpec, isCanonicalOccasionSlug } from '../utils/catalogLock';
import { uploadMediaToCloudStorage } from '../services/mediaCloudService';
import { compressBase64Image } from '../utils/imageCompressor';
import {
  applyPresetToExperience,
  buildOverlaysForTheme,
  createDefaultLayer,
  OVERLAY_CATALOG,
  resolveActiveOverlays,
  ROMANTIC_EXPERIENCE_PRESETS,
} from '../utils/overlayPresets';
import { ENTRANCE_STYLES_CATALOG } from './EnvelopeIntro';
import { PHOTO_MODES_CATALOG } from './MemoryPolaroids';
import { VoiceNoteRecorderControl } from './VoiceNoteStudio';
import { sound } from '../utils/audio';
import { validateFileUpload } from '../utils/validation';

export const DEFAULT_EXPERIENCE_SECTION_ORDER: ExperienceSectionId[] = [
  'hero-letter',
  'live-countdown',
  'voice-note',
  'storybook-flip',
  'love-timeline',
  'interactive-cake',
  'three-d-heart',
  'photo-memories',
  'scratch-reveal',
  'foggy-reveal',
  'love-jar',
  'mini-quiz',
  'spin-wheel',
  'proposal-question',
  'wish-balloons',
  'love-coupons',
  'gift-reveal',
];

export const EXPERIENCE_SECTION_LABELS: Record<
  ExperienceSectionId,
  { label: string; description: string; defaultEnabled: boolean }
> = {
  'hero-letter': { label: 'Hero & Love Letter', description: 'Opening headline, relationship timer & main letter', defaultEnabled: true },
  'live-countdown': { label: 'Live Countdown Clock', description: 'Real-time days/hours/minutes/seconds countdown', defaultEnabled: false },
  'voice-note': { label: 'Vinyl Voice Note Player', description: 'Spinning record player for your recorded voice note', defaultEnabled: true },
  'storybook-flip': { label: 'Interactive Love Storybook', description: 'Turnable multi-chapter romantic story pages', defaultEnabled: false },
  'love-timeline': { label: 'Our Journey Timeline', description: 'Animated milestone chronicle of your memories', defaultEnabled: false },
  'interactive-cake': { label: 'Celebration Cake & Video', description: 'Blowable candles, flavors, sparklers & celebration video', defaultEnabled: true },
  'three-d-heart': { label: '3D Crystal Heart / Globe', description: 'Interactive 3D rotatable centerpiece stage', defaultEnabled: true },
  'photo-memories': { label: 'Photo Gallery Showcase', description: 'Your photos in any of 9 presentation modes', defaultEnabled: true },
  'scratch-reveal': { label: 'Scratch-to-Reveal Card', description: 'Foil scratch card hiding a secret romantic message', defaultEnabled: false },
  'foggy-reveal': { label: 'Foggy Window Wipe', description: 'Misty glass canvas recipient wipes clean with finger/mouse', defaultEnabled: false },
  'love-jar': { label: 'Fairy Light Love Jar', description: 'Interactive glowing jar of reasons you love them', defaultEnabled: true },
  'mini-quiz': { label: 'Couple Mini-Quiz', description: 'Playful multiple-choice trivia about your relationship', defaultEnabled: false },
  'spin-wheel': { label: 'Spin-to-Win Date Roulette', description: 'Prize wheel spinning for romantic date treats', defaultEnabled: false },
  'proposal-question': { label: 'Special Yes/No Question', description: 'Playful dodging No button & celebratory Yes moment', defaultEnabled: false },
  'wish-balloons': { label: 'Sky Wish Balloons', description: 'Tap glowing wish balloons to send wishes skyward', defaultEnabled: false },
  'love-coupons': { label: 'Redeemable Love Coupons', description: 'Vouchers your partner can claim with coupon codes', defaultEnabled: true },
  'gift-reveal': { label: 'Grand Finale Gift Box', description: '3D wrapped treasure box with final vows & media reveal', defaultEnabled: true },
};

function updateExp(
  formData: BirthdayConfig,
  patch: Partial<ExperienceEngineConfig>
): BirthdayConfig {
  return {
    ...formData,
    experience: {
      ...(formData.experience || {}),
      ...patch,
    },
  };
}

// =========================================================================
// 1. 29-THEME VISUAL WORLD GALLERY + ONE-CLICK PRESETS
// =========================================================================
interface ThemeGalleryTabPanelProps {
  formData: BirthdayConfig;
  setFormData: (next: BirthdayConfig) => void;
  disabledThemes?: ThemeType[];
  allowedThemes?: ThemeType[];
  onGoIntroMusic: () => void;
  onGoBgMusic: () => void;
  onOpenLoveLetterStudio?: () => void;
}

export function ThemeGalleryTabPanel({
  formData,
  setFormData,
  disabledThemes = [],
  allowedThemes,
  onGoIntroMusic,
  onGoBgMusic,
  onOpenLoveLetterStudio,
}: ThemeGalleryTabPanelProps) {
  const [syncOverlaysOnPick, setSyncOverlaysOnPick] = useState(true);
  const canonicalSpec = isCanonicalOccasionSlug(formData.occasionCategory)
    ? getCanonicalSpec(formData.occasionCategory)
    : null;

  const visibleThemes: ThemeCatalogEntry[] = EXCLUSIVE_THEMES_CATALOG.filter((th) => {
    if (canonicalSpec && th.id !== canonicalSpec.themeId) return false;
    if (disabledThemes.includes(th.id) && formData.theme !== th.id) return false;
    if (allowedThemes && allowedThemes.length > 0 && !allowedThemes.includes(th.id) && formData.theme !== th.id) {
      return false;
    }
    return true;
  });

  const handleSelectTheme = (themeId: ThemeType) => {
    sound.playSparkleChime();
    if (syncOverlaysOnPick) {
      setFormData({
        ...formData,
        theme: themeId,
        experience: {
          ...(formData.experience || {}),
          overlays: buildOverlaysForTheme(themeId),
        },
      });
    } else {
      setFormData({ ...formData, theme: themeId });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-gradient-to-r from-purple-500/10 via-pink-500/10 to-rose-500/10 border border-purple-500/30">
        <div className="w-9 h-9 rounded-xl bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0">
          <Palette className="w-4 h-4" />
        </div>
        <div className="text-xs min-w-0">
          <p className="font-bold text-stone-900 dark:text-stone-100">
            {canonicalSpec
              ? `${canonicalSpec.name} · Exclusive Theme: ${canonicalSpec.themeName}`
              : '4 Category-Exclusive Signature Themes'}
          </p>
          <p className="text-[11px] text-stone-600 dark:text-stone-300 mt-0.5">
            Each LoveWish category runs its own dedicated design system, interactive ritual, music mood, and memory gallery.
          </p>
        </div>
      </div>

      {formData.theme === 'eternal-love-letter' && onOpenLoveLetterStudio && (
        <div className="p-3.5 rounded-2xl border border-[#DFC9A6] bg-[#FAF6F0] flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#3E0D1D]">
            <strong className="font-bold">Eternal Love Letter Active.</strong>{' '}
            <span>Configure your Story Book, Rose Bouquet Reasons, Places Atlas, Future Dreams &amp; Our Song.</span>
          </div>
          <button
            type="button"
            onClick={onOpenLoveLetterStudio}
            className="px-3.5 py-1.5 rounded-xl bg-[#881337] hover:bg-[#9F1239] text-white text-xs font-semibold cursor-pointer"
          >
            Open Love Letter Studio →
          </button>
        </div>
      )}

      {/* Curated Presets scoped to exclusive themes */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wider text-stone-700 dark:text-stone-200 flex items-center gap-1.5">
            <Wand2 className="w-3.5 h-3.5 text-rose-500" />
            <span>Mood &amp; Overlay Presets</span>
          </h4>
          <label className="flex items-center gap-1.5 text-[11px] font-medium text-stone-600 dark:text-stone-300 cursor-pointer">
            <input
              type="checkbox"
              checked={syncOverlaysOnPick}
              onChange={(e) => setSyncOverlaysOnPick(e.target.checked)}
              className="rounded border-stone-300 text-rose-600"
            />
            <span>Auto-match theme overlays</span>
          </label>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {ROMANTIC_EXPERIENCE_PRESETS.filter(
            (preset) => !canonicalSpec || preset.theme === canonicalSpec.themeId
          ).map((preset) => {
            const isDisabled = disabledThemes.includes(preset.theme);
            if (isDisabled) return null;
            const active =
              formData.theme === preset.theme &&
              formData.experience?.entranceStyle === preset.entranceStyle;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  sound.playCelebrationPop();
                  setFormData({
                    ...formData,
                    theme: canonicalSpec ? canonicalSpec.themeId : preset.theme,
                    experience: applyPresetToExperience(preset, formData.experience),
                  });
                }}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  active
                    ? 'border-rose-500 bg-rose-50/70 dark:bg-rose-950/30 ring-1 ring-rose-400'
                    : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-850 hover:border-rose-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-stone-900 dark:text-stone-100">{preset.name}</span>
                  {active && <Check className="w-3.5 h-3.5 text-rose-600 shrink-0" />}
                </div>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-1 line-clamp-2">
                  {preset.subtitle}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Exclusive Theme Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {visibleThemes.map((th) => {
          const isSelected = formData.theme === th.id;
          return (
            <button
              key={th.id}
              type="button"
              onClick={() => handleSelectTheme(th.id)}
              className={`relative p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                isSelected
                  ? 'border-rose-500 ring-2 ring-rose-400 shadow-md bg-rose-50/60 dark:bg-stone-800'
                  : 'border-stone-200 dark:border-stone-700 hover:border-stone-300 bg-white dark:bg-stone-850'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-1.5 mb-1">
                  <span className="text-xs font-bold text-stone-900 dark:text-stone-100 truncate">
                    {th.name}
                  </span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold shrink-0 ${
                      th.tier === 'world'
                        ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                        : 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {th.tier === 'world' ? 'World' : 'Classic'}
                  </span>
                </div>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed mb-2">
                  {th.tagline}
                </p>
                <div className="text-[10px] text-stone-500 dark:text-stone-400 space-y-0.5 mb-2">
                  <div>Fonts: {th.fontPairLabel}</div>
                  <div>Mood: {th.musicLabel} • {th.celebrationLabel}</div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-stone-100 dark:border-stone-800">
                <div className="flex items-center -space-x-1">
                  {th.swatches.map((c, idx) => (
                    <span
                      key={idx}
                      className="w-4 h-4 rounded-full border border-white dark:border-stone-900 shadow-xs"
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                {isSelected && (
                  <span className="text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> Selected
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Quick Audio Links */}
      <div className="pt-2 border-t border-stone-200 dark:border-stone-800 flex flex-col sm:flex-row gap-2">
        <div className="flex-1 flex items-center justify-between p-3 rounded-xl bg-stone-50 dark:bg-stone-850 border border-stone-200 dark:border-stone-700">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-rose-500" />
            <div>
              <div className="text-xs font-bold text-stone-900 dark:text-stone-100">Intro Music & Timers</div>
              <div className="text-[10px] text-stone-500">6s envelope music handover</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onGoIntroMusic}
            className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold cursor-pointer"
          >
            Intro Controls
          </button>
        </div>
        <div className="flex-1 flex items-center justify-between p-3 rounded-xl bg-stone-50 dark:bg-stone-850 border border-stone-200 dark:border-stone-700">
          <div className="flex items-center gap-2">
            <Music className="w-4 h-4 text-purple-500" />
            <div>
              <div className="text-xs font-bold text-stone-900 dark:text-stone-100">Background Music</div>
              <div className="text-[10px] text-stone-500">YouTube, vault songs & loop</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onGoBgMusic}
            className="px-2.5 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-semibold cursor-pointer"
          >
            Song Controls
          </button>
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 2. 20-EFFECT ADVANCED OVERLAY ENGINE STUDIO PANEL
// =========================================================================
interface OverlaysTabPanelProps {
  formData: BirthdayConfig;
  setFormData: (next: BirthdayConfig) => void;
}

export function OverlaysTabPanel({ formData, setFormData }: OverlaysTabPanelProps) {
  const [catFilter, setCatFilter] = useState<'all' | 'romantic' | 'celestial' | 'celebration' | 'cinema'>('all');
  const layers = resolveActiveOverlays(formData.experience?.overlays, formData.theme);
  const enabledCount = layers.filter((l) => l.enabled).length;

  const updateLayer = (id: OverlayId, patch: Partial<OverlayLayerConfig>) => {
    const nextLayers = layers.map((l) => (l.id === id ? { ...l, ...patch } : l));
    setFormData(updateExp(formData, { overlays: nextLayers }));
  };

  const filteredMeta = OVERLAY_CATALOG.filter((m) => catFilter === 'all' || m.category === catFilter);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-2xl bg-rose-50/70 dark:bg-stone-850 border border-rose-200 dark:border-stone-700">
        <div>
          <h4 className="text-xs sm:text-sm font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-rose-500" />
            <span>Overlay Effects Studio ({enabledCount} active of 20)</span>
          </h4>
          <p className="text-[11px] text-stone-500 dark:text-stone-400">
            Mix petals, 3D hearts, aurora glow, lens flares, fireworks & floating polaroid photos with full slider control.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              sound.playSparkleChime();
              setFormData(updateExp(formData, { overlays: buildOverlaysForTheme(formData.theme) }));
            }}
            className="px-3 py-1.5 rounded-lg bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs font-semibold cursor-pointer hover:bg-stone-50"
          >
            Theme Defaults
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playPop();
              setFormData(
                updateExp(formData, {
                  overlays: OVERLAY_CATALOG.map((m) => createDefaultLayer(m.id, false)),
                })
              );
            }}
            className="px-3 py-1.5 rounded-lg bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-xs font-semibold text-rose-600 cursor-pointer hover:bg-rose-50"
          >
            Clear All
          </button>
        </div>
      </div>

      {/* Sound Reactive Pulse + Category Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all' as const, label: 'All (20)' },
            { id: 'romantic' as const, label: 'Romantic' },
            { id: 'celestial' as const, label: 'Celestial' },
            { id: 'celebration' as const, label: 'Celebration' },
            { id: 'cinema' as const, label: 'Cinema' },
          ].map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCatFilter(c.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                catFilter === c.id
                  ? 'bg-rose-600 text-white'
                  : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2 text-xs font-medium text-stone-700 dark:text-stone-200 cursor-pointer">
          <input
            type="checkbox"
            checked={formData.experience?.soundReactiveGlow !== false}
            onChange={(e) => setFormData(updateExp(formData, { soundReactiveGlow: e.target.checked }))}
            className="rounded border-stone-300 text-rose-600"
          />
          <span>Sound-Reactive Heartbeat Glow</span>
        </label>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filteredMeta.map((meta) => {
          const layer = layers.find((l) => l.id === meta.id) || createDefaultLayer(meta.id, false);
          return (
            <div
              key={meta.id}
              className={`p-3.5 rounded-2xl border transition-all space-y-3 ${
                layer.enabled
                  ? 'border-rose-400 bg-rose-50/40 dark:bg-stone-800/80 shadow-xs'
                  : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${meta.badgeColor}`} />
                    <span className="text-xs font-bold text-stone-900 dark:text-stone-100">{meta.name}</span>
                  </div>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">{meta.description}</p>
                </div>

                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={layer.enabled}
                    onChange={(e) => {
                      updateLayer(meta.id, { enabled: e.target.checked });
                      sound.playPop();
                    }}
                    className="sr-only peer"
                  />
                  <div className="w-10 h-5 bg-stone-300 rounded-full peer dark:bg-stone-700 peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-rose-600" />
                </label>
              </div>

              {layer.enabled && (
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 pt-2 border-t border-stone-200/70 dark:border-stone-700 text-[11px]">
                  <label className="space-y-1">
                    <div className="flex justify-between font-medium text-stone-600 dark:text-stone-300">
                      <span>Intensity</span>
                      <span>{Math.round(layer.intensity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={layer.intensity}
                      onChange={(e) => updateLayer(meta.id, { intensity: Number(e.target.value) })}
                      className="w-full accent-rose-600"
                    />
                  </label>
                  <label className="space-y-1">
                    <div className="flex justify-between font-medium text-stone-600 dark:text-stone-300">
                      <span>Speed</span>
                      <span>{layer.speed.toFixed(1)}x</span>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={2}
                      step={0.1}
                      value={layer.speed}
                      onChange={(e) => updateLayer(meta.id, { speed: Number(e.target.value) })}
                      className="w-full accent-rose-600"
                    />
                  </label>
                  <label className="space-y-1">
                    <div className="flex justify-between font-medium text-stone-600 dark:text-stone-300">
                      <span>Opacity</span>
                      <span>{Math.round(layer.opacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={layer.opacity}
                      onChange={(e) => updateLayer(meta.id, { opacity: Number(e.target.value) })}
                      className="w-full accent-rose-600"
                    />
                  </label>
                  <label className="space-y-1">
                    <div className="flex justify-between font-medium text-stone-600 dark:text-stone-300">
                      <span>Density</span>
                      <span>{layer.density.toFixed(1)}x</span>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={1.5}
                      step={0.1}
                      value={layer.density}
                      onChange={(e) => updateLayer(meta.id, { density: Number(e.target.value) })}
                      className="w-full accent-rose-600"
                    />
                  </label>
                  <label className="space-y-1 col-span-2">
                    <div className="flex justify-between font-medium text-stone-600 dark:text-stone-300">
                      <span>Particle Size</span>
                      <span>{layer.size.toFixed(1)}x</span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={2}
                      step={0.1}
                      value={layer.size}
                      onChange={(e) => updateLayer(meta.id, { size: Number(e.target.value) })}
                      className="w-full accent-rose-600"
                    />
                  </label>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// =========================================================================
// 3. ENTRANCE RITUALS, 9 PHOTO MODES, VOICE STUDIO & INTERACTIVE MODULES
// =========================================================================
interface ExperienceModulesTabPanelProps {
  formData: BirthdayConfig;
  setFormData: (next: BirthdayConfig) => void;
}

export function ExperienceModulesTabPanel({
  formData,
  setFormData,
}: ExperienceModulesTabPanelProps) {
  const exp = formData.experience || {};
  const sectionOrder: ExperienceSectionId[] =
    exp.sectionOrder && exp.sectionOrder.length > 0
      ? [
          ...exp.sectionOrder,
          ...DEFAULT_EXPERIENCE_SECTION_ORDER.filter((id) => !exp.sectionOrder?.includes(id)),
        ]
      : DEFAULT_EXPERIENCE_SECTION_ORDER;

  const isSectionEnabled = (id: ExperienceSectionId) => {
    const val = exp.enabledSections?.[id];
    if (typeof val === 'boolean') return val;
    return EXPERIENCE_SECTION_LABELS[id].defaultEnabled;
  };

  const toggleSection = (id: ExperienceSectionId, nextVal: boolean) => {
    setFormData(
      updateExp(formData, {
        enabledSections: {
          ...(exp.enabledSections || {}),
          [id]: nextVal,
        },
      })
    );
    sound.playPop();
  };

  const moveSection = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= sectionOrder.length) return;
    const nextOrder = [...sectionOrder];
    const [removed] = nextOrder.splice(index, 1);
    nextOrder.splice(target, 0, removed);
    setFormData(updateExp(formData, { sectionOrder: nextOrder }));
    sound.playPop();
  };

  const timelineEvents: TimelineMemoryItem[] = exp.timelineEvents || [
    {
      id: 'tl-1',
      date: 'Day One',
      title: 'The Spark That Started Everything',
      description: 'The unforgettable moment our paths crossed and everything quietly shifted.',
      location: 'Where we met',
    },
  ];

  const storyPages: StoryPageItem[] = exp.storyPages || [
    {
      id: 'sp-1',
      chapterLabel: 'Chapter I',
      title: 'Before You Arrived',
      body: 'Days moved quietly until your smile turned ordinary afternoons into poetry.',
    },
  ];

  const quizQuestions: QuizQuestionItem[] = exp.quizQuestions || [
    {
      id: 'qz-1',
      question: 'What is my absolute favorite thing about us?',
      options: ['How effortlessly we laugh', 'Our late-night talks', 'Everything about you', 'All of the above'],
      correctIndex: 3,
      sweetNote: 'Honestly, every tiny piece of our story is my favorite.',
    },
  ];

  const spinOptions: SpinWheelOption[] = exp.spinWheelOptions || [
    { id: 'sw-1', label: 'Candlelight Dinner', emoji: '🕯️', rewardNote: 'Dress up — dinner is on me!' },
    { id: 'sw-2', label: 'Movie & Cuddles', emoji: '🎬', rewardNote: 'Your favorite snacks & movie choice.' },
    { id: 'sw-3', label: '100 Warm Hugs', emoji: '🤗', rewardNote: 'Redeemable immediately!' },
    { id: 'sw-4', label: 'Sunset Long Drive', emoji: '🌅', rewardNote: 'Favorite playlist & nowhere to rush.' },
  ];

  return (
    <div className="space-y-6">
      {/* A. 5 ENTRANCE RITUALS */}
      <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-3">
        <div>
          <h4 className="text-xs sm:text-sm font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
            <Heart className="w-4 h-4 text-rose-500" />
            <span>1. Opening Envelope & Gift Box Ritual (5 Styles)</span>
          </h4>
          <p className="text-[11px] text-stone-500">
            Preserves your 6-second intro music handover into background music automatically.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {ENTRANCE_STYLES_CATALOG.map((st) => {
            const active = (exp.entranceStyle || 'classic-wax-seal') === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  sound.playSparkleChime();
                  setFormData(updateExp(formData, { entranceStyle: st.id as EntranceStyle }));
                }}
                className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                  active
                    ? 'border-rose-500 bg-rose-50/70 dark:bg-rose-950/30 ring-1 ring-rose-400'
                    : 'border-stone-200 dark:border-stone-700 hover:border-rose-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-900 dark:text-stone-100">{st.name}</span>
                  {active && <Check className="w-3.5 h-3.5 text-rose-600" />}
                </div>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-1">{st.description}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* B. 9 PHOTO PRESENTATION MODES */}
      <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-3">
        <div>
          <h4 className="text-xs sm:text-sm font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
            <Film className="w-4 h-4 text-rose-500" />
            <span>2. Photo Memory Showcase Mode (9 Styles)</span>
          </h4>
          <p className="text-[11px] text-stone-500">
            Choose how your Photos Clothesline memories appear to your partner — including Live Photo Booth strips!
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {PHOTO_MODES_CATALOG.map((pm) => {
            const active = (exp.photoMode || 'polaroid-clothesline') === pm.id;
            return (
              <button
                key={pm.id}
                type="button"
                onClick={() => {
                  sound.playSparkleChime();
                  setFormData(updateExp(formData, { photoMode: pm.id as PhotoPresentationMode }));
                }}
                className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                  active
                    ? 'border-rose-500 bg-rose-50/70 dark:bg-rose-950/30 ring-1 ring-rose-400'
                    : 'border-stone-200 dark:border-stone-700 hover:border-rose-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-900 dark:text-stone-100">{pm.name}</span>
                  {active && <Check className="w-3.5 h-3.5 text-rose-600" />}
                </div>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-1">{pm.description}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* C. VOICE NOTE STUDIO & AMBIENT SOUNDSCAPE */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <VoiceNoteRecorderControl
          currentUrl={exp.voiceNoteUrl}
          currentTitle={exp.voiceNoteTitle}
          onChange={(payload) => setFormData(updateExp(formData, payload))}
        />

        <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-900/70 space-y-3">
          <h4 className="font-bold text-sm text-stone-800 dark:text-stone-100 flex items-center gap-1.5">
            <Wind className="w-4 h-4 text-teal-500" />
            <span>Ambient Soundscape & Smooth Audio Fades</span>
          </h4>
          <div>
            <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
              Atmospheric Background Texture
            </label>
            <select
              value={exp.ambientSoundType || 'none'}
              onChange={(e) =>
                setFormData(updateExp(formData, { ambientSoundType: e.target.value as AmbientSoundType }))
              }
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-xs"
            >
              <option value="none">None (Music Only)</option>
              <option value="soft-rain">Soft Romantic Rain</option>
              <option value="warm-fireplace">Warm Fireplace Crackle</option>
              <option value="ocean-waves">Ocean Waves Tide</option>
              <option value="wind-chimes">Gentle Wind Chimes</option>
            </select>
          </div>

          <label className="block space-y-1 text-xs">
            <div className="flex justify-between font-medium text-stone-700 dark:text-stone-300">
              <span>Ambient Texture Volume</span>
              <span>{Math.round((exp.ambientSoundVolume ?? 0.35) * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.05}
              value={exp.ambientSoundVolume ?? 0.35}
              onChange={(e) => setFormData(updateExp(formData, { ambientSoundVolume: Number(e.target.value) }))}
              className="w-full accent-teal-600"
            />
          </label>

          <label className="flex items-center gap-2 text-xs font-medium text-stone-700 dark:text-stone-300 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={exp.audioFadeTransitions !== false}
              onChange={(e) => setFormData(updateExp(formData, { audioFadeTransitions: e.target.checked }))}
              className="rounded border-stone-300 text-rose-600"
            />
            <span>Smooth volume fade in/out during music transitions</span>
          </label>
        </div>
      </div>

      {/* D. 3D CRYSTAL STAGE + COUNTDOWN + SCRATCH + FOGGY + PROPOSAL */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-3">
          <h4 className="text-xs font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>3D Interactive Centerpiece</span>
          </h4>
          <div className="grid grid-cols-3 gap-2 text-xs">
            {[
              { id: 'crystal-heart' as const, label: 'Crystal Heart' },
              { id: 'starlight-globe' as const, label: 'Starlight Globe' },
              { id: 'none' as const, label: 'Hidden' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setFormData(updateExp(formData, { threeDMode: m.id }))}
                className={`py-2 px-2 rounded-xl border font-semibold cursor-pointer ${
                  (exp.threeDMode || 'crystal-heart') === m.id
                    ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                    : 'border-stone-200 dark:border-stone-700'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={exp.threeDHeartDedication || ''}
            onChange={(e) => setFormData(updateExp(formData, { threeDHeartDedication: e.target.value }))}
            placeholder={`Dedication caption (e.g. Forever yours, ${formData.recipientName})`}
            className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-xs"
          />
        </div>

        <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-3">
          <h4 className="text-xs font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-rose-500" />
            <span>Live Countdown & Secret Unlock</span>
          </h4>
          <input
            type="text"
            value={exp.countdownLabel || ''}
            onChange={(e) => setFormData(updateExp(formData, { countdownLabel: e.target.value }))}
            placeholder="Countdown heading (e.g. Counting down to midnight!)"
            className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-xs"
          />
          <input
            type="datetime-local"
            value={(exp.countdownTargetIso || '').slice(0, 16)}
            onChange={(e) => setFormData(updateExp(formData, { countdownTargetIso: e.target.value }))}
            className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-xs"
          />
          <label className="flex items-center gap-2 text-[11px] font-medium text-stone-700 dark:text-stone-300 cursor-pointer">
            <Lock className="w-3.5 h-3.5 text-amber-600" />
            <input
              type="checkbox"
              checked={Boolean(exp.countdownLockUntilTarget)}
              onChange={(e) => setFormData(updateExp(formData, { countdownLockUntilTarget: e.target.checked }))}
              className="rounded border-stone-300 text-rose-600"
            />
            <span>Lock recipient sections until countdown hits zero</span>
          </label>
        </div>
      </div>

      {/* E. SCRATCH CARD, FOGGY WIPE, PROPOSAL */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-2.5 text-xs">
          <div className="font-bold flex items-center gap-1.5">
            <Eraser className="w-3.5 h-3.5 text-rose-500" />
            <span>Scratch Card Note</span>
          </div>
          <input
            type="text"
            value={exp.scratchCardTitle || ''}
            onChange={(e) => setFormData(updateExp(formData, { scratchCardTitle: e.target.value }))}
            placeholder="Scratch to Reveal Secret"
            className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
          />
          <textarea
            rows={2}
            value={exp.scratchCardSecret || ''}
            onChange={(e) => setFormData(updateExp(formData, { scratchCardSecret: e.target.value }))}
            placeholder="Hidden message revealed after scratching..."
            className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
          />
        </div>

        <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-2.5 text-xs">
          <div className="font-bold flex items-center gap-1.5">
            <Wind className="w-3.5 h-3.5 text-sky-500" />
            <span>Foggy Window Surprise</span>
          </div>
          <input
            type="text"
            value={exp.foggyPrompt || ''}
            onChange={(e) => setFormData(updateExp(formData, { foggyPrompt: e.target.value }))}
            placeholder="Wipe the misty glass..."
            className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
          />
          <textarea
            rows={2}
            value={exp.foggyRevealMessage || ''}
            onChange={(e) => setFormData(updateExp(formData, { foggyRevealMessage: e.target.value }))}
            placeholder="Hidden note beneath the mist..."
            className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
          />
        </div>

        <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-2.5 text-xs">
          <div className="font-bold flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-rose-500" />
            <span>Proposal Yes/No Question</span>
          </div>
          <input
            type="text"
            value={exp.proposalQuestion || ''}
            onChange={(e) => setFormData(updateExp(formData, { proposalQuestion: e.target.value }))}
            placeholder="Will you stay my forever?"
            className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
          />
          <textarea
            rows={2}
            value={exp.proposalYesMessage || ''}
            onChange={(e) => setFormData(updateExp(formData, { proposalYesMessage: e.target.value }))}
            placeholder="Celebration message after clicking Yes!"
            className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
          />
        </div>
      </div>

      {/* F. TIMELINE, STORYBOOK, QUIZ, SPIN WHEEL QUICK EDITORS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        {/* Timeline Milestones */}
        <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-bold">Timeline Milestones ({timelineEvents.length})</span>
            <button
              type="button"
              onClick={() =>
                setFormData(
                  updateExp(formData, {
                    timelineEvents: [
                      ...timelineEvents,
                      {
                        id: `tl-${Date.now()}`,
                        date: 'Special Day',
                        title: 'New Memory Milestone',
                        description: 'Write what made this moment unforgettable.',
                      },
                    ],
                  })
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 font-semibold cursor-pointer"
            >
              <Plus className="w-3 h-3" /> Add
            </button>
          </div>
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {timelineEvents.map((ev, idx) => (
              <div key={ev.id} className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-850 border border-stone-200 dark:border-stone-700 space-y-1.5">
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={ev.date}
                    onChange={(e) => {
                      const next = [...timelineEvents];
                      next[idx] = { ...ev, date: e.target.value };
                      setFormData(updateExp(formData, { timelineEvents: next }));
                    }}
                    placeholder="Date"
                    className="w-24 px-2 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
                  />
                  <input
                    type="text"
                    value={ev.title}
                    onChange={(e) => {
                      const next = [...timelineEvents];
                      next[idx] = { ...ev, title: e.target.value };
                      setFormData(updateExp(formData, { timelineEvents: next }));
                    }}
                    placeholder="Milestone title"
                    className="flex-1 px-2 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setFormData(
                        updateExp(formData, {
                          timelineEvents: timelineEvents.filter((_, i) => i !== idx),
                        })
                      )
                    }
                    className="p-1 text-stone-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  value={ev.description}
                  onChange={(e) => {
                    const next = [...timelineEvents];
                    next[idx] = { ...ev, description: e.target.value };
                    setFormData(updateExp(formData, { timelineEvents: next }));
                  }}
                  placeholder="Memory description"
                  className="w-full px-2 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Storybook Pages */}
        <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-bold flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-rose-500" />
              <span>Storybook Pages ({storyPages.length})</span>
            </span>
            <button
              type="button"
              onClick={() =>
                setFormData(
                  updateExp(formData, {
                    storyPages: [
                      ...storyPages,
                      {
                        id: `sp-${Date.now()}`,
                        chapterLabel: `Chapter ${storyPages.length + 1}`,
                        title: 'Another Chapter of Us',
                        body: 'Write a tender paragraph for this page.',
                      },
                    ],
                  })
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 font-semibold cursor-pointer"
            >
              <Plus className="w-3 h-3" /> Add Page
            </button>
          </div>
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {storyPages.map((pg, idx) => (
              <div key={pg.id} className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-850 border border-stone-200 dark:border-stone-700 space-y-1.5">
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={pg.chapterLabel}
                    onChange={(e) => {
                      const next = [...storyPages];
                      next[idx] = { ...pg, chapterLabel: e.target.value };
                      setFormData(updateExp(formData, { storyPages: next }));
                    }}
                    className="w-24 px-2 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
                  />
                  <input
                    type="text"
                    value={pg.title}
                    onChange={(e) => {
                      const next = [...storyPages];
                      next[idx] = { ...pg, title: e.target.value };
                      setFormData(updateExp(formData, { storyPages: next }));
                    }}
                    className="flex-1 px-2 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setFormData(
                        updateExp(formData, {
                          storyPages: storyPages.filter((_, i) => i !== idx),
                        })
                      )
                    }
                    className="p-1 text-stone-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={pg.body}
                  onChange={(e) => {
                    const next = [...storyPages];
                    next[idx] = { ...pg, body: e.target.value };
                    setFormData(updateExp(formData, { storyPages: next }));
                  }}
                  className="w-full px-2 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Spin Wheel Rewards */}
        <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-bold flex items-center gap-1.5">
              <Gift className="w-3.5 h-3.5 text-amber-500" />
              <span>Spin-to-Win Wheel Slices ({spinOptions.length})</span>
            </span>
            <button
              type="button"
              onClick={() =>
                setFormData(
                  updateExp(formData, {
                    spinWheelOptions: [
                      ...spinOptions,
                      { id: `sw-${Date.now()}`, label: 'Sweet Surprise', emoji: '💝', rewardNote: 'Redeem tonight!' },
                    ],
                  })
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 font-semibold cursor-pointer"
            >
              <Plus className="w-3 h-3" /> Add Slice
            </button>
          </div>
          <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
            {spinOptions.map((opt, idx) => (
              <div key={opt.id} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={opt.emoji}
                  onChange={(e) => {
                    const next = [...spinOptions];
                    next[idx] = { ...opt, emoji: e.target.value };
                    setFormData(updateExp(formData, { spinWheelOptions: next }));
                  }}
                  className="w-10 text-center px-1 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
                />
                <input
                  type="text"
                  value={opt.label}
                  onChange={(e) => {
                    const next = [...spinOptions];
                    next[idx] = { ...opt, label: e.target.value };
                    setFormData(updateExp(formData, { spinWheelOptions: next }));
                  }}
                  placeholder="Reward label"
                  className="w-32 px-2 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
                />
                <input
                  type="text"
                  value={opt.rewardNote}
                  onChange={(e) => {
                    const next = [...spinOptions];
                    next[idx] = { ...opt, rewardNote: e.target.value };
                    setFormData(updateExp(formData, { spinWheelOptions: next }));
                  }}
                  placeholder="Reward note"
                  className="flex-1 px-2 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
                />
                <button
                  type="button"
                  onClick={() =>
                    setFormData(
                      updateExp(formData, {
                        spinWheelOptions: spinOptions.filter((_, i) => i !== idx),
                      })
                    )
                  }
                  className="p-1 text-stone-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Couple Quiz & Wish Balloons */}
        <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-bold flex items-center gap-1.5">
              <HelpCircle className="w-3.5 h-3.5 text-purple-500" />
              <span>Couple Trivia Questions ({quizQuestions.length})</span>
            </span>
            <button
              type="button"
              onClick={() =>
                setFormData(
                  updateExp(formData, {
                    quizQuestions: [
                      ...quizQuestions,
                      {
                        id: `qz-${Date.now()}`,
                        question: 'Where did we share our favorite laugh?',
                        options: ['First coffee date', 'Long drive', 'Rainy walk', 'Everywhere'],
                        correctIndex: 3,
                        sweetNote: 'Everywhere beside you is magical!',
                      },
                    ],
                  })
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 font-semibold cursor-pointer"
            >
              <Plus className="w-3 h-3" /> Add Q
            </button>
          </div>
          <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
            {quizQuestions.map((q, idx) => (
              <div key={q.id} className="p-2 rounded-xl bg-stone-50 dark:bg-stone-850 border border-stone-200 dark:border-stone-700 space-y-1">
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={q.question}
                    onChange={(e) => {
                      const next = [...quizQuestions];
                      next[idx] = { ...q, question: e.target.value };
                      setFormData(updateExp(formData, { quizQuestions: next }));
                    }}
                    className="flex-1 px-2 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setFormData(
                        updateExp(formData, {
                          quizQuestions: quizQuestions.filter((_, i) => i !== idx),
                        })
                      )
                    }
                    className="p-1 text-stone-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  value={q.sweetNote}
                  onChange={(e) => {
                    const next = [...quizQuestions];
                    next[idx] = { ...q, sweetNote: e.target.value };
                    setFormData(updateExp(formData, { quizQuestions: next }));
                  }}
                  placeholder="Sweet reveal note"
                  className="w-full px-2 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
                />
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-stone-200 dark:border-stone-800">
            <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
              Wish Balloons (one wish per line)
            </label>
            <textarea
              rows={2}
              value={(exp.wishBalloonPrompts || ['Endless Laughter Together', 'Dream Vacation Soon', 'Good Health & Peace', 'Always Holding Hands']).join('\n')}
              onChange={(e) =>
                setFormData(
                  updateExp(formData, {
                    wishBalloonPrompts: e.target.value
                      .split('\n')
                      .map((line) => line.trim())
                      .filter(Boolean)
                      .slice(0, 8),
                  })
                )
              }
              className="w-full px-2.5 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
        </div>
      </div>

      {/* G. EXPERIENCE SECTION VISIBILITY & ORDER */}
      <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs sm:text-sm font-bold text-stone-900 dark:text-stone-100">
              3. Surprise Chapters — Enable / Disable & Reorder Flow
            </h4>
            <p className="text-[11px] text-stone-500">
              Toggle which interactive surprises appear on your recipient&apos;s page and arrange their exact order.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.playPop();
              setFormData(updateExp(formData, { sectionOrder: DEFAULT_EXPERIENCE_SECTION_ORDER }));
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-semibold cursor-pointer hover:bg-stone-50"
          >
            <RotateCcw className="w-3 h-3" /> Reset Order
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {sectionOrder.map((secId, idx) => {
            const meta = EXPERIENCE_SECTION_LABELS[secId];
            if (!meta) return null;
            const enabled = isSectionEnabled(secId);
            return (
              <div
                key={secId}
                className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs ${
                  enabled
                    ? 'border-rose-300 bg-rose-50/40 dark:bg-stone-800/70'
                    : 'border-stone-200 dark:border-stone-800 opacity-75'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(e) => toggleSection(secId, e.target.checked)}
                    className="rounded border-stone-300 text-rose-600 cursor-pointer shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-bold text-stone-900 dark:text-stone-100 truncate">{meta.label}</div>
                    <div className="text-[10px] text-stone-500 truncate">{meta.description}</div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveSection(idx, -1)}
                    className="p-1 rounded-lg border border-stone-200 dark:border-stone-700 disabled:opacity-30 cursor-pointer"
                    aria-label={`Move ${meta.label} up`}
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === sectionOrder.length - 1}
                    onClick={() => moveSection(idx, 1)}
                    className="p-1 rounded-lg border border-stone-200 dark:border-stone-700 disabled:opacity-30 cursor-pointer"
                    aria-label={`Move ${meta.label} down`}
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 4. CATEGORY-EXCLUSIVE STUDIO PANELS (BIRTHDAY, ANNIVERSARY, PROPOSAL)
// =========================================================================

interface CategoryStudioPanelProps {
  formData: BirthdayConfig;
  setFormData: (next: BirthdayConfig) => void;
  onGoBgMusic: () => void;
  onGoPhotos: () => void;
  onGoLetter: () => void;
}

function LoveBookSettingsCard({
  formData,
  setFormData,
}: {
  formData: BirthdayConfig;
  setFormData: (next: BirthdayConfig) => void;
}) {
  const exp = formData.experience || {};
  const enabled = exp.loveBookEnabled !== false;
  const recipient = formData.recipientName || 'Recipient';

  return (
    <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h5 className="font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
          <BookOpen className="w-4 h-4 text-rose-500" />
          <span>3D Living Love Book Personalization</span>
        </h5>
        <label className="inline-flex items-center gap-2 font-semibold text-stone-700 dark:text-stone-300 cursor-pointer">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setFormData(updateExp(formData, { loveBookEnabled: e.target.checked }))}
            className="rounded border-stone-300 text-rose-600 focus:ring-rose-500"
          />
          <span>Show 3D Love Book</span>
        </label>
      </div>

      {enabled && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
              Cover Subtitle
            </label>
            <input
              type="text"
              value={exp.loveBookCoverSubtitle || ''}
              onChange={(e) =>
                setFormData(updateExp(formData, { loveBookCoverSubtitle: e.target.value }))
              }
              placeholder={`Made Especially for ${recipient}`}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
          <div>
            <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
              Final Page Closing Note
            </label>
            <input
              type="text"
              value={exp.loveBookClosingNote || ''}
              onChange={(e) =>
                setFormData(updateExp(formData, { loveBookClosingNote: e.target.value }))
              }
              placeholder="Optional custom note printed on the last page..."
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export function CinematicEngineSettingsCard({
  formData,
  setFormData,
}: {
  formData: BirthdayConfig;
  setFormData: (next: BirthdayConfig) => void;
}) {
  const exp = formData.experience || {};
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [videoNotice, setVideoNotice] = useState<string | null>(null);

  const backdropOn = exp.cinematicBackdropEnabled !== false;
  const symbolsOn = exp.interactiveSymbolsEnabled !== false;
  const touchOn = exp.touchTrailsEnabled !== false;
  const typoStyle = exp.cinematicTypographyStyle || 'gradient-sweep';

  const styleOptions: Array<{
    id: NonNullable<ExperienceEngineConfig['cinematicTypographyStyle']>;
    label: string;
  }> = [
    { id: 'gradient-sweep', label: 'Shimmer Gradient' },
    { id: 'calligraphy', label: 'Calligraphy Reveal' },
    { id: 'particle-assemble', label: 'Sparkle Assemble' },
    { id: 'wave', label: 'Gentle Wave' },
    { id: 'cinematic', label: 'Cinema Breath' },
  ];

  const handleVideoFile = async (file: File) => {
    setVideoNotice(null);
    const check = validateFileUpload(file, { accept: 'video', maxBytes: 15 * 1024 * 1024 });
    if (!check.valid) {
      setVideoNotice(check.error || 'Please choose an MP4/WebM loop under 15 MB or paste a direct video URL.');
      return;
    }
    setUploadingVideo(true);
    try {
      const res = await uploadMediaToCloudStorage(file, file.name || `backdrop_${Date.now()}.mp4`, file.type);
      if (res?.url && res.provider !== 'local') {
        setFormData(updateExp(formData, { cinematicVideoUrl: res.url }));
        setVideoNotice('Custom backdrop video saved.');
      } else {
        setVideoNotice('Video upload unavailable; paste a hosted MP4 URL instead.');
      }
    } catch {
      setVideoNotice('Could not upload video; paste a hosted MP4 URL instead.');
    } finally {
      setUploadingVideo(false);
    }
  };

  return (
    <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h5 className="font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
          <Film className="w-4 h-4 text-rose-500" />
          <span>Cinematic Visual &amp; Interactive Engine</span>
        </h5>
      </div>

      {/* Layer Toggles */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <label className="flex items-center gap-2 p-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/60 cursor-pointer font-medium">
          <input
            type="checkbox"
            checked={backdropOn}
            onChange={(e) => setFormData(updateExp(formData, { cinematicBackdropEnabled: e.target.checked }))}
            className="rounded border-stone-300 text-rose-600 focus:ring-rose-500"
          />
          <span>Live Video Backdrop</span>
        </label>
        <label className="flex items-center gap-2 p-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/60 cursor-pointer font-medium">
          <input
            type="checkbox"
            checked={symbolsOn}
            onChange={(e) => setFormData(updateExp(formData, { interactiveSymbolsEnabled: e.target.checked }))}
            className="rounded border-stone-300 text-rose-600 focus:ring-rose-500"
          />
          <span>Interactive Symbols</span>
        </label>
        <label className="flex items-center gap-2 p-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/60 cursor-pointer font-medium">
          <input
            type="checkbox"
            checked={touchOn}
            onChange={(e) => setFormData(updateExp(formData, { touchTrailsEnabled: e.target.checked }))}
            className="rounded border-stone-300 text-rose-600 focus:ring-rose-500"
          />
          <span>Touch Sparkle Trails</span>
        </label>
      </div>

      {/* Animated Typography Style */}
      <div className="space-y-1.5">
        <label className="block font-semibold text-stone-700 dark:text-stone-300">
          Recipient Name Typography Animation
        </label>
        <div className="flex flex-wrap gap-1.5">
          {styleOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFormData(updateExp(formData, { cinematicTypographyStyle: opt.id }))}
              className={`px-3 py-1.5 rounded-lg border font-medium cursor-pointer transition-colors ${
                typoStyle === opt.id
                  ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-200'
                  : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-300'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Optional Custom Background Video URL / Upload */}
      {backdropOn && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label className="font-semibold text-stone-700 dark:text-stone-300">
              Custom Backdrop Video Loop (Optional)
            </label>
            {exp.cinematicVideoUrl && (
              <button
                type="button"
                onClick={() => {
                  setFormData(updateExp(formData, { cinematicVideoUrl: '' }));
                  setVideoNotice('Reverted to built-in category video loop.');
                }}
                className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
              >
                Use Default Loop
              </button>
            )}
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={exp.cinematicVideoUrl || ''}
              onChange={(e) => setFormData(updateExp(formData, { cinematicVideoUrl: e.target.value }))}
              placeholder="Leave blank for curated category video, or paste MP4 URL..."
              className="flex-1 px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
            <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 hover:bg-stone-100 cursor-pointer font-semibold whitespace-nowrap">
              <Upload className="w-3.5 h-3.5 text-rose-500" />
              <span>{uploadingVideo ? 'Uploading...' : 'Upload MP4'}</span>
              <input
                type="file"
                accept="video/mp4,video/webm"
                className="hidden"
                disabled={uploadingVideo}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.currentTarget.value = '';
                  if (f) handleVideoFile(f);
                }}
              />
            </label>
          </div>
          {videoNotice && (
            <p className="text-[11px] text-stone-500 dark:text-stone-400">{videoNotice}</p>
          )}
        </div>
      )}
    </div>
  );
}

export function BirthdayExperienceStudioPanel({
  formData,
  setFormData,
  onGoBgMusic,
  onGoPhotos,
  onGoLetter,
}: CategoryStudioPanelProps) {
  const exp = formData.experience || {};
  const recipient = formData.recipientName || 'Recipient';
  const sender = formData.senderName || 'Sender';
  const currentFlavor = exp.cakeFlavor || 'strawberry-cream';
  const candleCount = Math.max(3, Math.min(9, exp.candleCount || 5));

  const cakeFlavorOptions = [
    {
      id: 'strawberry-cream' as const,
      label: 'Strawberry Blossom',
      swatch: 'bg-gradient-to-br from-[#FFE4EC] to-[#D4235C]',
    },
    {
      id: 'confetti-vanilla' as const,
      label: 'Vanilla Champagne',
      swatch: 'bg-gradient-to-br from-[#FFF9EC] to-[#E8A23D]',
    },
    {
      id: 'chocolate-fudge' as const,
      label: 'Dark Cocoa Truffle',
      swatch: 'bg-gradient-to-br from-[#5A2D38] to-[#3A1422]',
    },
    {
      id: 'blueberry-pastel' as const,
      label: 'Rosewater Berry',
      swatch: 'bg-gradient-to-br from-[#FBE4EE] to-[#9D174D]',
    },
  ];

  const [balloonsDraft, setBalloonsDraft] = useState(() =>
    (
      exp.wishBalloonMessages && exp.wishBalloonMessages.length > 0
        ? exp.wishBalloonMessages
        : [
            'Endless laughter all year long',
            'Every secret dream comes true',
            'Spontaneous joy & cozy mornings',
            'Warm hugs whenever you need one',
            'Your happiest chapter starts today',
          ]
    ).join('\n')
  );

  return (
    <div className="space-y-5">
      {/* Studio Header */}
      <div className="p-4 rounded-2xl border border-rose-200 dark:border-rose-900/40 bg-gradient-to-r from-[#fff6ee] via-[#ffe7d6] to-[#fff0f3] dark:from-stone-850 dark:to-stone-900 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#d4235c] to-[#a80f43] text-white flex items-center justify-center shrink-0">
            <PartyPopper className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-stone-900 dark:text-stone-100">
              Blossom &amp; Celebration Studio — Merged Birthday Experience
            </h4>
            <p className="text-[11px] text-stone-600 dark:text-stone-400">
              Customize both the 4-act Cupid Bow &amp; Blossom Tree opening film and the full interactive party below it.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onGoPhotos}
            className="px-3 py-1.5 rounded-lg bg-white dark:bg-stone-800 border border-rose-200 dark:border-stone-700 text-xs font-semibold text-stone-800 dark:text-stone-100 cursor-pointer"
          >
            Photos ({formData.polaroids.length})
          </button>
          <button
            type="button"
            onClick={onGoBgMusic}
            className="px-3 py-1.5 rounded-lg bg-[#d4235c] hover:bg-[#a80f43] text-white text-xs font-semibold cursor-pointer"
          >
            Birthday Music
          </button>
          <button
            type="button"
            onClick={onGoLetter}
            className="px-3 py-1.5 rounded-lg bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs font-semibold cursor-pointer"
          >
            Full Letter Tab →
          </button>
        </div>
      </div>

      {/* 1. Cupid Bow & Blossom Tree Opening Film */}
      <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-4 text-xs">
        <h5 className="font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
          <Heart className="w-4 h-4 text-rose-500" />
          <span>1. Cupid Bow &amp; Blossom Tree Film (Opening Acts 1–4)</span>
        </h5>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
              Recipient Name (Acts 1, 3, 4 &amp; Party Hero)
            </label>
            <input
              type="text"
              value={formData.recipientName}
              onChange={(e) => setFormData({ ...formData, recipientName: e.target.value })}
              placeholder="e.g. Aarav"
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
          <div>
            <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
              Sender Name (Signature in Act 3, 4 &amp; Letter)
            </label>
            <input
              type="text"
              value={formData.senderName}
              onChange={(e) => setFormData({ ...formData, senderName: e.target.value })}
              placeholder="e.g. Meera"
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
        </div>

        <div>
          <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
            Short Blossom Tree Film Wish (Act 4 — separate from full party letter)
          </label>
          <textarea
            rows={2}
            maxLength={190}
            value={exp.birthdayWishMessage || ''}
            onChange={(e) => setFormData(updateExp(formData, { birthdayWishMessage: e.target.value }))}
            placeholder={`Happy Birthday, ${recipient}. Here’s to a year that blooms with warmth and joy.`}
            className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 leading-relaxed"
          />
          <div className="flex justify-between text-[11px] text-stone-500 mt-1">
            <span>Shown beside the blooming heart tree (keep concise; write your full letter in the Birthday Message tab).</span>
            <span>{(exp.birthdayWishMessage || '').length}/190</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div>
            <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
              Act 1 Invitation Line
            </label>
            <input
              type="text"
              value={formData.occasionBadge || ''}
              onChange={(e) => setFormData({ ...formData, occasionBadge: e.target.value })}
              placeholder={`a little something, for ${recipient}`}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
          <div>
            <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
              Act 3 Rose Flood Eyebrow
            </label>
            <input
              type="text"
              value={formData.occasionCeremonyTitle || ''}
              onChange={(e) => setFormData({ ...formData, occasionCeremonyTitle: e.target.value })}
              placeholder={`make a wish, ${recipient}…`}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
          <div>
            <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
              Act 3 &amp; Party Subheadline
            </label>
            <input
              type="text"
              value={formData.occasionSubheadline || ''}
              onChange={(e) => setFormData({ ...formData, occasionSubheadline: e.target.value })}
              placeholder={`to someone worth celebrating · from ${sender}`}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
          <div>
            <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
              Act 4 &amp; Letter Heading Eyebrow
            </label>
            <input
              type="text"
              value={formData.loveLetterTitle || ''}
              onChange={(e) => setFormData({ ...formData, loveLetterTitle: e.target.value })}
              placeholder={`for ${recipient}… make it count`}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
        </div>
      </div>

      {/* 2. Interactive Cake & Candles */}
      <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h5 className="font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
            <Flame className="w-4 h-4 text-amber-500" />
            <span>2. Interactive Birthday Cake &amp; Blow-Out Candles</span>
          </h5>
          <label className="inline-flex items-center gap-2 font-semibold text-stone-700 dark:text-stone-300 cursor-pointer">
            <input
              type="checkbox"
              checked={formData.showCakeSection !== false}
              onChange={(e) => setFormData({ ...formData, showCakeSection: e.target.checked })}
              className="rounded border-stone-300 text-rose-600 focus:ring-rose-500"
            />
            <span>Show Cake Ceremony</span>
          </label>
        </div>

        <div>
          <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-2">
            Signature Cake Flavor
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {cakeFlavorOptions.map((fl) => {
              const selected = currentFlavor === fl.id;
              return (
                <button
                  key={fl.id}
                  type="button"
                  onClick={() => setFormData(updateExp(formData, { cakeFlavor: fl.id }))}
                  className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                    selected
                      ? 'border-rose-500 bg-rose-50/70 dark:bg-rose-950/30 ring-1 ring-rose-500'
                      : 'border-stone-200 dark:border-stone-700 hover:border-rose-300'
                  }`}
                >
                  <div className={`w-full h-5 rounded-md mb-1.5 ${fl.swatch}`} />
                  <p className="font-semibold text-stone-900 dark:text-stone-100 leading-tight">{fl.label}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="font-semibold text-stone-700 dark:text-stone-300">
              Number of Interactive Candles (Tap or Blow with Microphone)
            </label>
            <span className="font-bold text-rose-600">{candleCount} Candles</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={3}
              max={9}
              step={1}
              value={candleCount}
              onChange={(e) => setFormData(updateExp(formData, { candleCount: Number(e.target.value) }))}
              className="w-full accent-rose-600 cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* 3. Milestone & Live Countdown */}
      <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-3 text-xs">
        <h5 className="font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
          <Clock className="w-4 h-4 text-rose-500" />
          <span>3. Birthday Milestone &amp; Live Countdown</span>
        </h5>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
              Milestone Label (e.g. Turning 24, Another Radiant Year)
            </label>
            <input
              type="text"
              value={exp.birthdayAgeOrMilestone || ''}
              onChange={(e) => setFormData(updateExp(formData, { birthdayAgeOrMilestone: e.target.value }))}
              placeholder="Another Radiant Year"
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
          <div>
            <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
              Optional Exact Countdown Date &amp; Time
            </label>
            <input
              type="datetime-local"
              value={(exp.birthdayCountdownIso || '').slice(0, 16)}
              onChange={(e) => setFormData(updateExp(formData, { birthdayCountdownIso: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
        </div>
      </div>

      {/* 4. Poppable Wish Balloons & Gift Box Note */}
      <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-3 text-xs">
        <h5 className="font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
          <Gift className="w-4 h-4 text-rose-500" />
          <span>4. Poppable Wish Balloons &amp; Surprise Gift Box Note</span>
        </h5>
        <div>
          <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
            Balloon Wishes (One wish per line — popped one by one by {recipient})
          </label>
          <textarea
            rows={4}
            value={balloonsDraft}
            onChange={(e) => {
              const raw = e.target.value;
              setBalloonsDraft(raw);
              setFormData(
                updateExp(formData, {
                  wishBalloonMessages: raw
                    .split('\n')
                    .map((line) => line.trim())
                    .filter(Boolean),
                })
              );
            }}
            placeholder="Endless laughter all year long"
            className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 leading-relaxed"
          />
        </div>
        <div>
          <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
            Unwrapped Gift Box Note
          </label>
          <input
            type="text"
            value={exp.giftBoxSurpriseNote || ''}
            onChange={(e) => setFormData(updateExp(formData, { giftBoxSurpriseNote: e.target.value }))}
            placeholder="Every moment with you feels like unwrapping magic."
            className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
          />
        </div>
      </div>

      {/* 5. 3D Living Love Book & Cinematic Visual Engine */}
      <LoveBookSettingsCard formData={formData} setFormData={setFormData} />
      <CinematicEngineSettingsCard formData={formData} setFormData={setFormData} />

      {/* 6. Voice Note Dedication */}
      <VoiceNoteRecorderControl
        currentUrl={exp.voiceNoteUrl}
        currentTitle={exp.voiceNoteTitle}
        onChange={(payload) => setFormData(updateExp(formData, payload))}
      />
    </div>
  );
}

export function AnniversaryExperienceStudioPanel({
  formData,
  setFormData,
  onGoBgMusic,
  onGoPhotos,
  onGoLetter,
}: CategoryStudioPanelProps) {
  const exp = formData.experience || {};
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [timelineUploadError, setTimelineUploadError] = useState<string | null>(null);
  const timeline = exp.journeyTimeline || [];

  const handleTimelinePhoto = async (idx: number, file: File) => {
    setTimelineUploadError(null);
    const check = validateFileUpload(file, { accept: 'image', maxBytes: 15 * 1024 * 1024 });
    if (!check.valid) {
      setTimelineUploadError(check.error || 'Please select a valid image under 15 MB.');
      return;
    }
    const itemId = timeline[idx]?.id || String(idx);
    setUploadingId(itemId);
    try {
      const reader = new FileReader();
      const rawUrl = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Read failed'));
        reader.readAsDataURL(file);
      });
      const compressed = await compressBase64Image(rawUrl, 800, 0.76);
      const uploaded = await uploadMediaToCloudStorage(
        compressed,
        file.name || `timeline_${Date.now()}.jpg`,
        'image/jpeg'
      ).catch(() => null);
      const finalUrl =
        uploaded?.url && !uploaded.url.startsWith('blob:') ? uploaded.url : compressed;
      const next = [...timeline];
      if (next[idx]) {
        next[idx] = { ...next[idx], imageUrl: finalUrl };
        setFormData(updateExp(formData, { journeyTimeline: next }));
      }
      sound.playSparkleChime();
    } catch {
      setTimelineUploadError('Could not process that chapter photo. Try a smaller JPG/PNG.');
    } finally {
      setUploadingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="p-4 rounded-2xl border border-[#DFC9A6] bg-[#FAF7F2] dark:bg-stone-900 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#1C1917] text-[#B8924A] flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-[#1C1917] dark:text-stone-100">
              Our Forever Story · Marriage Anniversary Studio
            </h4>
            <p className="text-[11px] text-stone-600 dark:text-stone-400">
              Configure your wedding date rings reveal, couple monogram, visual journey timeline &amp; heirloom vows.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onGoPhotos}
            className="px-3 py-1.5 rounded-lg bg-white border border-[#DFC9A6] text-xs font-semibold text-stone-800 cursor-pointer"
          >
            Heirloom Album ({formData.polaroids.length})
          </button>
          <button
            type="button"
            onClick={onGoBgMusic}
            className="px-3 py-1.5 rounded-lg bg-[#1C1917] text-[#FAF7F2] text-xs font-semibold cursor-pointer"
          >
            Wedding Song
          </button>
        </div>
      </div>

      {/* Wedding Crest & Dates */}
      <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-3 text-xs">
        <h5 className="font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
          <Calendar className="w-4 h-4 text-[#B8924A]" />
          <span>Wedding Crest, Anniversary Date &amp; How We Met</span>
        </h5>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
              Wedding Date
            </label>
            <input
              type="date"
              value={exp.weddingDate || formData.birthdayDate || ''}
              onChange={(e) => setFormData(updateExp(formData, { weddingDate: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
          <div>
            <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
              Anniversary Milestone
            </label>
            <input
              type="text"
              value={exp.anniversaryNumber || ''}
              onChange={(e) => setFormData(updateExp(formData, { anniversaryNumber: e.target.value }))}
              placeholder="e.g. 5th Wedding Anniversary"
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
          <div>
            <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
              Couple Monogram
            </label>
            <input
              type="text"
              value={exp.coupleMonogram || ''}
              onChange={(e) => setFormData(updateExp(formData, { coupleMonogram: e.target.value }))}
              placeholder="e.g. A & R"
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
          <div>
            <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
              First Meeting Date / Era
            </label>
            <input
              type="text"
              value={exp.firstMeetingDate || ''}
              onChange={(e) => setFormData(updateExp(formData, { firstMeetingDate: e.target.value }))}
              placeholder="e.g. Autumn 2019"
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
              First Meeting Place
            </label>
            <input
              type="text"
              value={exp.firstMeetingLocation || ''}
              onChange={(e) => setFormData(updateExp(formData, { firstMeetingLocation: e.target.value }))}
              placeholder="e.g. Corner Bookshop Cafe"
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
        </div>
        <div>
          <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
            How We Met Story
          </label>
          <textarea
            rows={3}
            value={exp.firstMeetingStory || ''}
            onChange={(e) => setFormData(updateExp(formData, { firstMeetingStory: e.target.value }))}
            className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 leading-relaxed"
          />
        </div>
      </div>

      {/* Visual Our Journey Timeline */}
      <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-3 text-xs">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h5 className="font-bold text-stone-900 dark:text-stone-100">
              Visual Our Journey Timeline ({timeline.length} Chapters)
            </h5>
            <p className="text-[11px] text-stone-500">
              Recipients browse these chapters side-by-side in the interactive wedding storybook.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setFormData(
                updateExp(formData, {
                  journeyTimeline: [
                    ...timeline,
                    {
                      id: `jt-${Date.now()}`,
                      date: 'New Milestone',
                      milestoneStage: `Chapter 0${timeline.length + 1}`,
                      title: 'Cherished Milestone',
                      location: 'Together',
                      description: 'Describe what made this chapter unforgettable.',
                    },
                  ],
                })
              )
            }
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FAF7F2] border border-[#DFC9A6] text-[#8B6A2E] font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Milestone
          </button>
        </div>

        {timelineUploadError && (
          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium">
            {timelineUploadError}
          </div>
        )}

        <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
          {timeline.map((item, idx) => (
            <div
              key={item.id}
              className="p-3 rounded-xl bg-stone-50 dark:bg-stone-850 border border-stone-200 dark:border-stone-700 space-y-2"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={item.milestoneStage}
                  onChange={(e) => {
                    const next = [...timeline];
                    next[idx] = { ...item, milestoneStage: e.target.value };
                    setFormData(updateExp(formData, { journeyTimeline: next }));
                  }}
                  placeholder="Stage (e.g. Our Wedding Day)"
                  className="px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
                />
                <input
                  type="text"
                  value={item.date}
                  onChange={(e) => {
                    const next = [...timeline];
                    next[idx] = { ...item, date: e.target.value };
                    setFormData(updateExp(formData, { journeyTimeline: next }));
                  }}
                  placeholder="Date"
                  className="px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
                />
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={item.location || ''}
                    onChange={(e) => {
                      const next = [...timeline];
                      next[idx] = { ...item, location: e.target.value };
                      setFormData(updateExp(formData, { journeyTimeline: next }));
                    }}
                    placeholder="Location"
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setFormData(
                        updateExp(formData, {
                          journeyTimeline: timeline.filter((_, i) => i !== idx),
                        })
                      )
                    }
                    className="p-1.5 text-stone-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <input
                type="text"
                value={item.title}
                onChange={(e) => {
                  const next = [...timeline];
                  next[idx] = { ...item, title: e.target.value };
                  setFormData(updateExp(formData, { journeyTimeline: next }));
                }}
                placeholder="Chapter title"
                className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 font-semibold"
              />
              <textarea
                rows={2}
                value={item.description}
                onChange={(e) => {
                  const next = [...timeline];
                  next[idx] = { ...item, description: e.target.value };
                  setFormData(updateExp(formData, { journeyTimeline: next }));
                }}
                placeholder="Chapter memory narrative"
                className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
              />
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 cursor-pointer font-semibold">
                  <Upload className="w-3 h-3 text-[#B8924A]" />
                  <span>{uploadingId === item.id ? 'Uploading...' : item.imageUrl ? 'Replace Photo' : 'Upload Chapter Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.currentTarget.value = '';
                      if (f) handleTimelinePhoto(idx, f);
                    }}
                  />
                </label>
                {item.imageUrl && (
                  <span className="text-[10px] text-emerald-700 font-medium">Photo attached</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Future Vision, Song & Closing */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-3">
          <div>
            <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
              Future Vision Heading
            </label>
            <input
              type="text"
              value={exp.futureTogetherTitle || ''}
              onChange={(e) => setFormData(updateExp(formData, { futureTogetherTitle: e.target.value }))}
              placeholder="Our Next Chapters Ahead"
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
          <div>
            <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
              Future Together Vision
            </label>
            <textarea
              rows={3}
              value={exp.futureTogetherVision || ''}
              onChange={(e) => setFormData(updateExp(formData, { futureTogetherVision: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
          <div>
            <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
              Eternity Closing Quote
            </label>
            <input
              type="text"
              value={exp.eternityClosingQuote || ''}
              onChange={(e) => setFormData(updateExp(formData, { eternityClosingQuote: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
        </div>

        <div className="space-y-4">
          <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-3">
            <div className="font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
              <Music className="w-4 h-4 text-[#B8924A]" />
              <span>Anniversary Song Display</span>
            </div>
            <input
              type="text"
              value={exp.anniversarySongTitle || ''}
              onChange={(e) => setFormData(updateExp(formData, { anniversarySongTitle: e.target.value }))}
              placeholder="Song title (e.g. Our Wedding Waltz)"
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
            <input
              type="text"
              value={exp.anniversarySongArtist || ''}
              onChange={(e) => setFormData(updateExp(formData, { anniversarySongArtist: e.target.value }))}
              placeholder="Artist / Dedication"
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
            <button
              type="button"
              onClick={onGoLetter}
              className="text-xs font-semibold text-[#8B6A2E] hover:underline cursor-pointer"
            >
              Edit Anniversary Letter &amp; Vows →
            </button>
          </div>
          <VoiceNoteRecorderControl
            currentUrl={exp.voiceNoteUrl}
            currentTitle={exp.voiceNoteTitle}
            onChange={(payload) => setFormData(updateExp(formData, payload))}
          />
        </div>
      </div>
      <LoveBookSettingsCard formData={formData} setFormData={setFormData} />
      <CinematicEngineSettingsCard formData={formData} setFormData={setFormData} />
    </div>
  );
}

export function ProposalExperienceStudioPanel({
  formData,
  setFormData,
  onGoBgMusic,
  onGoPhotos,
  onGoLetter,
}: CategoryStudioPanelProps) {
  const exp = formData.experience || {};
  const hints = exp.mysteryHints || [
    'Think back to the very first night we lost track of time talking...',
    'Every ordinary day since then has quietly led me to tonight.',
    'There is one question I have been carrying in my heart for you.',
  ];
  const ringBoxes: Array<{
    id: NonNullable<ExperienceEngineConfig['ringBoxStyle']>;
    label: string;
    swatch: string;
  }> = [
    { id: 'velvet-burgundy', label: 'Velvet Burgundy Box', swatch: '#5B0E24' },
    { id: 'midnight-sapphire', label: 'Midnight Sapphire Box', swatch: '#0B1021' },
    { id: 'champagne-gold', label: 'Champagne Velvet Box', swatch: '#5C4426' },
  ];

  return (
    <div className="space-y-5">
      <div className="p-4 rounded-2xl border border-[#E09F98]/40 bg-[#0B1021] text-[#FAF6F0] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#5B0E24] text-[#F2D29B] flex items-center justify-center shrink-0">
            <Crown className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-[#FAF6F0]">
              The Big Question · Proposal Studio
            </h4>
            <p className="text-[11px] text-[#E6DDD3]">
              Craft the mystery whispers, velvet ring box reveal, heartfelt letter &amp; the Yes/No finale.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onGoPhotos}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
          >
            Memories ({formData.polaroids.length})
          </button>
          <button
            type="button"
            onClick={onGoBgMusic}
            className="px-3 py-1.5 rounded-lg bg-[#E09F98] text-[#0B1021] text-xs font-semibold cursor-pointer"
          >
            Proposal Score
          </button>
        </div>
      </div>

      {/* Ring Box Style & Countdown */}
      <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-4 text-xs">
        <h5 className="font-bold text-stone-900 dark:text-stone-100">
          Velvet Ring Box &amp; Moment Countdown
        </h5>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {ringBoxes.map((rb) => {
            const active = (exp.ringBoxStyle || 'velvet-burgundy') === rb.id;
            return (
              <button
                key={rb.id}
                type="button"
                onClick={() => {
                  sound.playSparkleChime();
                  setFormData(updateExp(formData, { ringBoxStyle: rb.id }));
                }}
                className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                  active
                    ? 'border-rose-500 bg-rose-50/70 dark:bg-rose-950/30 ring-1 ring-rose-400'
                    : 'border-stone-200 dark:border-stone-700 hover:border-rose-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className="w-3.5 h-3.5 rounded-full shrink-0 border border-white shadow-xs"
                    style={{ backgroundColor: rb.swatch }}
                  />
                  <span className="font-bold text-stone-900 dark:text-stone-100">{rb.label}</span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
              Target Proposal Date &amp; Time
            </label>
            <input
              type="datetime-local"
              value={(exp.proposalCountdownIso || '').slice(0, 16)}
              onChange={(e) => setFormData(updateExp(formData, { proposalCountdownIso: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
          <div>
            <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
              Partner Response Status
            </label>
            <div className="flex items-center justify-between px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-850">
              <span className="font-semibold text-stone-700 dark:text-stone-200">
                {exp.proposalAnswered === 'yes'
                  ? `Answered YES${exp.proposalAnsweredAt ? ` · ${new Date(exp.proposalAnsweredAt).toLocaleDateString()}` : ''}`
                  : exp.proposalAnswered === 'thinking'
                    ? 'Taking a Moment'
                    : 'Awaiting Partner Response'}
              </span>
              {exp.proposalAnswered && (
                <button
                  type="button"
                  onClick={() =>
                    setFormData(updateExp(formData, { proposalAnswered: null, proposalAnsweredAt: undefined }))
                  }
                  className="text-rose-600 font-semibold hover:underline cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Mystery Whispers */}
      <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <h5 className="font-bold text-stone-900 dark:text-stone-100">
            Sequential Mystery Whispers ({hints.length})
          </h5>
          <button
            type="button"
            onClick={() =>
              setFormData(
                updateExp(formData, {
                  mysteryHints: [...hints, 'Every piece of my heart leads straight to you.'],
                })
              )
            }
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 font-semibold cursor-pointer"
          >
            <Plus className="w-3 h-3" /> Add Hint
          </button>
        </div>
        <div className="space-y-2">
          {hints.map((hint, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <span className="text-[11px] font-mono text-stone-400 w-5">{idx + 1}.</span>
              <input
                type="text"
                value={hint}
                onChange={(e) => {
                  const next = [...hints];
                  next[idx] = e.target.value;
                  setFormData(updateExp(formData, { mysteryHints: next }));
                }}
                className="flex-1 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
              />
              {hints.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setFormData(
                      updateExp(formData, { mysteryHints: hints.filter((_, i) => i !== idx) })
                    )
                  }
                  className="p-1 text-stone-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Big Question & Celebration */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-3">
          <div>
            <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
              The Big Question Heading
            </label>
            <input
              type="text"
              value={exp.proposalQuestion || ''}
              onChange={(e) => setFormData(updateExp(formData, { proposalQuestion: e.target.value }))}
              placeholder={`Will You Marry Me, ${formData.recipientName}?`}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 font-semibold"
            />
          </div>
          <div>
            <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
              Yes Celebration Headline
            </label>
            <input
              type="text"
              value={exp.yesCelebrationTitle || ''}
              onChange={(e) => setFormData(updateExp(formData, { yesCelebrationTitle: e.target.value }))}
              placeholder="You Said YES!"
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
          <div>
            <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
              Yes Celebration Message
            </label>
            <textarea
              rows={3}
              value={exp.yesCelebrationMessage || ''}
              onChange={(e) => setFormData(updateExp(formData, { yesCelebrationMessage: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
        </div>

        <div className="space-y-4">
          <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-3">
            <label className="block font-semibold text-stone-700 dark:text-stone-300">
              Calm Responses When Partner Taps &ldquo;Need a Moment&rdquo; (one per line)
            </label>
            <textarea
              rows={3}
              value={(
                exp.noGentleResponses || [
                  'Take all the time you need—would you like to re-read our memories first?',
                  'My heart is patient for you. Look up at our stars whenever you are ready.',
                ]
              ).join('\n')}
              onChange={(e) =>
                setFormData(
                  updateExp(formData, {
                    noGentleResponses: e.target.value
                      .split('\n')
                      .map((line) => line.trim())
                      .filter(Boolean)
                      .slice(0, 6),
                  })
                )
              }
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={exp.proposalSongTitle || ''}
                onChange={(e) => setFormData(updateExp(formData, { proposalSongTitle: e.target.value }))}
                placeholder="Song title"
                className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
              />
              <input
                type="text"
                value={exp.proposalSongArtist || ''}
                onChange={(e) => setFormData(updateExp(formData, { proposalSongArtist: e.target.value }))}
                placeholder="Song dedication"
                className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
              />
            </div>
            <button
              type="button"
              onClick={onGoLetter}
              className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
            >
              Edit Proposal Love Letter →
            </button>
          </div>
          <VoiceNoteRecorderControl
            currentUrl={exp.voiceNoteUrl}
            currentTitle={exp.voiceNoteTitle}
            onChange={(payload) => setFormData(updateExp(formData, payload))}
          />
        </div>
      </div>
      <LoveBookSettingsCard formData={formData} setFormData={setFormData} />
      <CinematicEngineSettingsCard formData={formData} setFormData={setFormData} />
    </div>
  );
}


import { useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Compass,
  Feather,
  Flower2,
  Heart,
  Image as ImageIcon,
  Music,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  BirthdayConfig,
  ExperienceEngineConfig,
  FutureDreamItem,
  LoveLetterEffectMode,
  LoveLetterGalleryStyle,
  LoveLetterSectionToggles,
  MemoryPlaceItem,
  ReasonsDisplayStyle,
  StoryPageItem,
} from '../../types';
import { compressBase64Image } from '../../utils/imageCompressor';
import { uploadMediaToCloudStorage } from '../../services/mediaCloudService';
import { sound } from '../../utils/audio';
import {
  DEFAULT_FUTURE_DREAMS,
  DEFAULT_MEMORY_PLACES,
  DEFAULT_STORY_BOOK_PAGES,
  EternalSectionKey,
  PRESET_MAP_CITIES,
} from './loveLetterHelpers';
import { CinematicEngineSettingsCard } from '../ExperienceStudioControls';
import { isCanonicalOccasionSlug } from '../../utils/catalogLock';
import { validateFileUpload } from '../../utils/validation';

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read file'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

interface EternalLoveLetterStudioPanelProps {
  formData: BirthdayConfig;
  setFormData: (next: BirthdayConfig) => void;
  onGoBgMusic: () => void;
  onGoPhotos: () => void;
  onGoLetter: () => void;
}

function patchExp(formData: BirthdayConfig, patch: Partial<ExperienceEngineConfig>): BirthdayConfig {
  return {
    ...formData,
    experience: {
      ...(formData.experience || {}),
      ...patch,
    },
  };
}

export function EternalLoveLetterStudioPanel({
  formData,
  setFormData,
  onGoBgMusic,
  onGoPhotos,
  onGoLetter,
}: EternalLoveLetterStudioPanelProps) {
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);

  const exp = formData.experience || {};
  const storyPages: StoryPageItem[] = exp.storyPages || [];
  const places: MemoryPlaceItem[] = exp.places || [];
  const dreams: FutureDreamItem[] = exp.dreams || [];
  const toggles: LoveLetterSectionToggles = exp.loveLetterEnabledSections || {};

  const isLoveLetterThemeActive = formData.theme === 'eternal-love-letter';

  const isLockedToOtherCategory =
    isCanonicalOccasionSlug(formData.occasionCategory) && formData.occasionCategory !== 'valentine';

  const handleImageUpload = async (
    file: File,
    uploadId: string,
    onDone: (url: string) => void
  ) => {
    setUploadNotice(null);
    const check = validateFileUpload(file, { accept: 'image', maxBytes: 15 * 1024 * 1024 });
    if (!check.valid) {
      setUploadNotice(check.error || 'Please choose a valid JPG/PNG image under 15 MB.');
      return;
    }
    setUploadingKey(uploadId);
    try {
      const dataUrl = await fileToDataUrl(file);
      const compressed = await compressBase64Image(dataUrl, 760, 0.76);
      const res = await uploadMediaToCloudStorage(compressed, file.name, 'image/jpeg').catch(() => null);
      const finalUrl = res?.url && !res.url.startsWith('blob:') ? res.url : compressed;
      onDone(finalUrl);
      sound.playSparkleChime();
    } catch {
      setUploadNotice('Could not process that image file. Try a smaller JPG/PNG.');
    } finally {
      setUploadingKey(null);
    }
  };

  const handleSeedModulesIfDesired = () => {
    sound.playCelebrationPop();
    setFormData({
      ...formData,
      theme: isLockedToOtherCategory ? formData.theme : 'eternal-love-letter',
      experience: {
        ...(formData.experience || {}),
        loveLetterSubtitle: exp.loveLetterSubtitle || 'A Special Letter Written From The Heart',
        letterHeading: exp.letterHeading || 'Written Exclusively For You',
        letterPaperTone: exp.letterPaperTone || 'ivory-cotton',
        reasonsDisplayStyle: exp.reasonsDisplayStyle || 'rose-bouquet',
        loveLetterGalleryStyle: exp.loveLetterGalleryStyle || 'polaroid-grid',
        loveLetterEffectMode: exp.loveLetterEffectMode || 'rose-petals',
        songTitle: exp.songTitle || 'Our Keepsake Melody',
        songArtist: exp.songArtist || `Chosen by ${formData.senderName}`,
        storyPages: storyPages.length > 0 ? storyPages : DEFAULT_STORY_BOOK_PAGES,
        places: places.length > 0 ? places : DEFAULT_MEMORY_PLACES,
        dreams: dreams.length > 0 ? dreams : DEFAULT_FUTURE_DREAMS,
      },
    });
  };

  const moveReason = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= formData.reasons.length) return;
    const next = [...formData.reasons];
    [next[idx], next[target]] = [next[target], next[idx]];
    setFormData({ ...formData, reasons: next });
    sound.playPop();
  };

  const sectionToggleMeta: Array<{ key: EternalSectionKey; label: string }> = [
    { key: 'letter', label: 'Love Letter' },
    { key: 'reasons', label: 'What I Love' },
    { key: 'story', label: 'Memory Book' },
    { key: 'photos', label: 'Photo Gallery' },
    { key: 'dateCounter', label: 'Our Date Timer' },
    { key: 'places', label: 'Places Atlas' },
    { key: 'dreams', label: 'Future Dreams' },
    { key: 'song', label: 'Our Song' },
    { key: 'finale', label: 'Ending Scene' },
  ];

  return (
    <div className="space-y-5 text-xs">
      {/* Top Activation & Seed Banner */}
      <div className="p-4 rounded-2xl border border-[#DFC9A6] bg-gradient-to-r from-[#FAF6F0] via-[#FBF3E8] to-[#F6E9D8] text-[#3E0D1D] flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1 max-w-xl">
          <div className="flex items-center gap-2">
            <Feather className="w-4 h-4 text-[#881337]" />
            <h4 className="font-cormorant text-lg font-bold text-[#3E0D1D]">
              Eternal Love Letter Studio
            </h4>
            <span
              className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                isLoveLetterThemeActive
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-900'
              }`}
            >
              {isLoveLetterThemeActive ? 'Active Theme' : 'Theme Not Active'}
            </span>
          </div>
          <p className="text-[11px] text-[#6B4E42]">
            Customize every keepsake section below. Empty or toggled-off sections automatically stay hidden from your recipient.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isLoveLetterThemeActive && !isLockedToOtherCategory && (
            <button
              type="button"
              onClick={() => {
                setFormData({ ...formData, theme: 'eternal-love-letter' });
                sound.playSparkleChime();
              }}
              className="px-3.5 py-2 rounded-xl bg-[#881337] hover:bg-[#9F1239] text-white font-semibold cursor-pointer"
            >
              Activate Eternal Love Letter
            </button>
          )}
          <button
            type="button"
            onClick={handleSeedModulesIfDesired}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#C9A66B] bg-white hover:bg-[#FAF2E6] text-[#5B0E24] font-semibold cursor-pointer"
          >
            <Wand2 className="w-3.5 h-3.5 text-[#B45309]" />
            <span>Fill Empty Modules With Starter Ideas</span>
          </button>
        </div>
      </div>

      {uploadNotice && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium">
          {uploadNotice}
        </div>
      )}

      {/* 1. Stationery, Display Styles & Section Visibility */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-3">
          <div className="flex items-center justify-between">
            <h5 className="font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
              <Feather className="w-3.5 h-3.5 text-rose-600" />
              <span>Stationery &amp; Visual Styles</span>
            </h5>
            <button
              type="button"
              onClick={onGoLetter}
              className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
            >
              Edit Full Letter Text →
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                Envelope Screen Subtitle
              </label>
              <input
                type="text"
                value={exp.loveLetterSubtitle || ''}
                onChange={(e) => setFormData(patchExp(formData, { loveLetterSubtitle: e.target.value }))}
                placeholder="A Special Letter Written From The Heart"
                className="w-full px-3 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
              />
            </div>
            <div>
              <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                Letter Section Heading
              </label>
              <input
                type="text"
                value={exp.letterHeading || ''}
                onChange={(e) => setFormData(patchExp(formData, { letterHeading: e.target.value }))}
                placeholder="Written Exclusively For You"
                className="w-full px-3 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
              />
            </div>
            <div>
              <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                Stationery Paper Tone
              </label>
              <select
                value={exp.letterPaperTone || 'ivory-cotton'}
                onChange={(e) =>
                  setFormData(
                    patchExp(formData, {
                      letterPaperTone: e.target.value as ExperienceEngineConfig['letterPaperTone'],
                    })
                  )
                }
                className="w-full px-3 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
              >
                <option value="ivory-cotton">Ivory Cotton Paper</option>
                <option value="warm-parchment">Warm Cream Parchment</option>
                <option value="aged-vellum">Heirloom Aged Vellum</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                Romantic Background Effect
              </label>
              <select
                value={exp.loveLetterEffectMode || 'rose-petals'}
                onChange={(e) =>
                  setFormData(
                    patchExp(formData, {
                      loveLetterEffectMode: e.target.value as LoveLetterEffectMode,
                    })
                  )
                }
                className="w-full px-3 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
              >
                <option value="rose-petals">Subtle Rose Petals</option>
                <option value="floating-hearts">Soft Floating Hearts</option>
                <option value="golden-sparkles">Champagne Gold Sparkles</option>
                <option value="romantic-mix">Petals, Hearts &amp; Gold Mix</option>
                <option value="minimal">Minimal (Effects Off)</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                "What I Love" Interactive Style
              </label>
              <select
                value={exp.reasonsDisplayStyle || 'rose-bouquet'}
                onChange={(e) =>
                  setFormData(
                    patchExp(formData, {
                      reasonsDisplayStyle: e.target.value as ReasonsDisplayStyle,
                    })
                  )
                }
                className="w-full px-3 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
              >
                <option value="rose-bouquet">Interactive Rose Bouquet</option>
                <option value="wildflower-blossoms">Pressed Wildflower Blossoms</option>
                <option value="glowing-hearts">Glowing Hearts Grid</option>
                <option value="sequential-cards">One-by-One Card Reveal</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                Default Photo Gallery Layout
              </label>
              <select
                value={exp.loveLetterGalleryStyle || 'polaroid-grid'}
                onChange={(e) =>
                  setFormData(
                    patchExp(formData, {
                      loveLetterGalleryStyle: e.target.value as LoveLetterGalleryStyle,
                    })
                  )
                }
                className="w-full px-3 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
              >
                <option value="polaroid-grid">Polaroid Grid (3D Live Album)</option>
                <option value="stacked-cards">Stacked Swipeable Deck</option>
                <option value="editorial-filmstrip">Editorial Filmstrip Reel</option>
              </select>
            </div>
          </div>
        </div>

        {/* Section Toggles + Our Song Metadata */}
        <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-4">
          <div>
            <h5 className="font-bold text-stone-900 dark:text-stone-100 mb-2">
              Visible Sections (Recipient View)
            </h5>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {sectionToggleMeta.map((sec) => {
                const checked = toggles[sec.key] !== false;
                return (
                  <label
                    key={sec.key}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border cursor-pointer text-[11px] font-medium ${
                      checked
                        ? 'border-rose-300 bg-rose-50/50 dark:bg-stone-800 text-stone-900 dark:text-stone-100'
                        : 'border-stone-200 dark:border-stone-700 text-stone-500'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setFormData(
                          patchExp(formData, {
                            loveLetterEnabledSections: {
                              ...toggles,
                              [sec.key]: e.target.checked,
                            },
                          })
                        )
                      }
                      className="rounded border-stone-300 text-rose-600"
                    />
                    <span className="truncate">{sec.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-stone-200 dark:border-stone-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <h5 className="font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                <Music className="w-3.5 h-3.5 text-rose-600" />
                <span>Our Song Metadata &amp; Cover</span>
              </h5>
              <button
                type="button"
                onClick={onGoBgMusic}
                className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
              >
                Upload MP3 / Audio Source →
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={exp.songTitle || ''}
                onChange={(e) => setFormData(patchExp(formData, { songTitle: e.target.value }))}
                placeholder="Song Title (e.g. Perfect — Acoustic)"
                className="px-3 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
              />
              <input
                type="text"
                value={exp.songArtist || ''}
                onChange={(e) => setFormData(patchExp(formData, { songArtist: e.target.value }))}
                placeholder="Artist / Dedication Note"
                className="px-3 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
              />
            </div>
            <div className="flex items-center gap-2.5">
              {exp.songArtworkUrl && (
                <img
                  loading="lazy"
                  decoding="async"
                  src={exp.songArtworkUrl}
                  alt="Song artwork"
                  className="w-10 h-10 rounded-lg object-cover border border-stone-300 shrink-0"
                />
              )}
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 hover:bg-stone-100 cursor-pointer font-semibold">
                <Upload className="w-3.5 h-3.5 text-rose-600" />
                <span>
                  {uploadingKey === 'song-art' ? 'Uploading...' : 'Upload Album Art'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.currentTarget.value = '';
                    if (f) {
                      handleImageUpload(f, 'song-art', (url) =>
                        setFormData(patchExp(formData, { songArtworkUrl: url }))
                      );
                    }
                  }}
                />
              </label>
              {exp.songArtworkUrl && (
                <button
                  type="button"
                  onClick={() => setFormData(patchExp(formData, { songArtworkUrl: '' }))}
                  className="text-stone-500 hover:text-rose-600 cursor-pointer"
                >
                  Clear Art
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 2. What I Love Reasons (Add / Edit / Reorder / Delete) */}
      <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h5 className="font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
            <Flower2 className="w-4 h-4 text-rose-600" />
            <span>What I Love About You — Reasons ({formData.reasons.length})</span>
          </h5>
          <button
            type="button"
            onClick={() => {
              sound.playSparkleChime();
              setFormData({
                ...formData,
                reasons: [
                  ...formData.reasons,
                  {
                    id: `r-${Date.now()}`,
                    title: 'Another Little Thing I Adore',
                    message: 'Write a heartfelt note for this blossom.',
                    icon: 'Heart',
                  },
                ],
              });
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 font-semibold border border-rose-200 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Reason</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
          {formData.reasons.map((reason, idx) => (
            <div
              key={reason.id || idx}
              className="p-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-850 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-rose-700 dark:text-rose-400">
                  Blossom #{idx + 1}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveReason(idx, -1)}
                    aria-label="Move reason up"
                    className="p-1 rounded border border-stone-300 dark:border-stone-600 disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === formData.reasons.length - 1}
                    onClick={() => moveReason(idx, 1)}
                    aria-label="Move reason down"
                    className="p-1 rounded border border-stone-300 dark:border-stone-600 disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFormData({
                        ...formData,
                        reasons: formData.reasons.filter((_, i) => i !== idx),
                      });
                    }}
                    aria-label="Delete reason"
                    className="p-1 text-stone-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <input
                type="text"
                value={reason.title}
                onChange={(e) => {
                  const next = [...formData.reasons];
                  next[idx] = { ...reason, title: e.target.value };
                  setFormData({ ...formData, reasons: next });
                }}
                placeholder="Reason title"
                className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 font-semibold"
              />
              <textarea
                rows={2}
                value={reason.message}
                onChange={(e) => {
                  const next = [...formData.reasons];
                  next[idx] = { ...reason, message: e.target.value };
                  setFormData({ ...formData, reasons: next });
                }}
                placeholder="Why this means so much..."
                className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
              />
            </div>
          ))}
        </div>
      </div>

      {/* 3. Our Story — Memory Book Pages (With Photo Upload) */}
      <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-rose-600" />
            <h5 className="font-bold text-stone-900 dark:text-stone-100">
              Our Story — Interactive Memory Book Pages ({storyPages.length})
            </h5>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onGoPhotos}
              className="text-[11px] font-semibold text-stone-600 hover:text-rose-600 cursor-pointer"
            >
              Manage Photo Gallery ({formData.polaroids.length})
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playSparkleChime();
                setFormData(
                  patchExp(formData, {
                    storyPages: [
                      ...storyPages,
                      {
                        id: `sp-${Date.now()}`,
                        chapterLabel: `Chapter ${storyPages.length + 1}`,
                        title: 'A New Chapter Together',
                        body: 'Write the story behind this page of your journey.',
                      },
                    ],
                  })
                );
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 font-semibold border border-rose-200 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Book Page</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-1">
          <div>
            <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
              3D Love Book Cover Subtitle
            </label>
            <input
              type="text"
              value={exp.loveBookCoverSubtitle || ''}
              onChange={(e) =>
                setFormData(patchExp(formData, { loveBookCoverSubtitle: e.target.value }))
              }
              placeholder={`Made Especially for ${formData.recipientName || 'You'}`}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
          <div>
            <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
              3D Book Final Page Closing Note
            </label>
            <input
              type="text"
              value={exp.loveBookClosingNote || ''}
              onChange={(e) =>
                setFormData(patchExp(formData, { loveBookClosingNote: e.target.value }))
              }
              placeholder="Optional vow printed on the closing page..."
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-80 overflow-y-auto pr-1">
          {storyPages.map((pg, idx) => (
            <div
              key={pg.id || idx}
              className="p-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-850 space-y-2"
            >
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={pg.chapterLabel}
                  onChange={(e) => {
                    const next = [...storyPages];
                    next[idx] = { ...pg, chapterLabel: e.target.value };
                    setFormData(patchExp(formData, { storyPages: next }));
                  }}
                  placeholder="Chapter label"
                  className="w-32 px-2 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
                />
                <input
                  type="text"
                  value={pg.title}
                  onChange={(e) => {
                    const next = [...storyPages];
                    next[idx] = { ...pg, title: e.target.value };
                    setFormData(patchExp(formData, { storyPages: next }));
                  }}
                  placeholder="Page heading"
                  className="flex-1 px-2 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 font-semibold"
                />
                <button
                  type="button"
                  onClick={() =>
                    setFormData(
                      patchExp(formData, {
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
                  setFormData(patchExp(formData, { storyPages: next }));
                }}
                placeholder="Write chapter narrative..."
                className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
              />
              <div className="flex items-center gap-2">
                {pg.imageUrl && (
                  <img
                    loading="lazy"
                    decoding="async"
                    src={pg.imageUrl}
                    alt={pg.title}
                    className="w-10 h-10 rounded-lg object-cover border border-stone-300 shrink-0"
                  />
                )}
                <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 cursor-pointer font-medium">
                  <ImageIcon className="w-3 h-3 text-rose-500" />
                  <span>{uploadingKey === `sp-${idx}` ? 'Uploading...' : pg.imageUrl ? 'Change Photo' : 'Add Page Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.currentTarget.value = '';
                      if (f) {
                        handleImageUpload(f, `sp-${idx}`, (url) => {
                          const next = [...storyPages];
                          next[idx] = { ...pg, imageUrl: url };
                          setFormData(patchExp(formData, { storyPages: next }));
                        });
                      }
                    }}
                  />
                </label>
                {pg.imageUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = [...storyPages];
                      next[idx] = { ...pg, imageUrl: '' };
                      setFormData(patchExp(formData, { storyPages: next }));
                    }}
                    className="text-[11px] text-stone-500 hover:text-rose-600 cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. Our Places — Memory Map Pins */}
      <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h5 className="font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
            <Compass className="w-4 h-4 text-rose-600" />
            <span>Our Places — Memory Map Pins ({places.length})</span>
          </h5>
          <button
            type="button"
            onClick={() => {
              sound.playSparkleChime();
              setFormData(
                patchExp(formData, {
                  places: [
                    ...places,
                    {
                      id: `pl-${Date.now()}`,
                      name: 'Special Place',
                      countryOrArea: 'India',
                      date: 'Unforgettable Day',
                      description: 'What happened when we stood right here.',
                      lat: 20.5937,
                      lng: 78.9629,
                    },
                  ],
                })
              );
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 font-semibold border border-rose-200 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Map Pin</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-80 overflow-y-auto pr-1">
          {places.map((place, idx) => (
            <div
              key={place.id || idx}
              className="p-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-850 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <select
                  value=""
                  onChange={(e) => {
                    const preset = PRESET_MAP_CITIES.find((c) => c.label === e.target.value);
                    if (!preset) return;
                    const next = [...places];
                    next[idx] = {
                      ...place,
                      name: preset.label,
                      countryOrArea: preset.area,
                      lat: preset.lat,
                      lng: preset.lng,
                    };
                    setFormData(patchExp(formData, { places: next }));
                  }}
                  className="px-2 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-[11px]"
                >
                  <option value="">Quick Pick City Coordinates...</option>
                  {PRESET_MAP_CITIES.map((city) => (
                    <option key={city.label} value={city.label}>
                      {city.label} ({city.area})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    setFormData(
                      patchExp(formData, {
                        places: places.filter((_, i) => i !== idx),
                      })
                    )
                  }
                  className="p-1 text-stone-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={place.name}
                  onChange={(e) => {
                    const next = [...places];
                    next[idx] = { ...place, name: e.target.value };
                    setFormData(patchExp(formData, { places: next }));
                  }}
                  placeholder="Place name"
                  className="px-2 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 font-semibold"
                />
                <input
                  type="text"
                  value={place.countryOrArea || ''}
                  onChange={(e) => {
                    const next = [...places];
                    next[idx] = { ...place, countryOrArea: e.target.value };
                    setFormData(patchExp(formData, { places: next }));
                  }}
                  placeholder="City / Country"
                  className="px-2 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
                />
                <input
                  type="text"
                  value={place.date || ''}
                  onChange={(e) => {
                    const next = [...places];
                    next[idx] = { ...place, date: e.target.value };
                    setFormData(patchExp(formData, { places: next }));
                  }}
                  placeholder="Date (e.g. Oct 2023)"
                  className="px-2 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
                />
                <div className="grid grid-cols-2 gap-1">
                  <input
                    type="number"
                    step="0.01"
                    min="-85"
                    max="85"
                    value={place.lat}
                    onChange={(e) => {
                      const next = [...places];
                      next[idx] = { ...place, lat: Number(e.target.value) || 0 };
                      setFormData(patchExp(formData, { places: next }));
                    }}
                    placeholder="Lat"
                    className="px-2 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="-180"
                    max="180"
                    value={place.lng}
                    onChange={(e) => {
                      const next = [...places];
                      next[idx] = { ...place, lng: Number(e.target.value) || 0 };
                      setFormData(patchExp(formData, { places: next }));
                    }}
                    placeholder="Lng"
                    className="px-2 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
                  />
                </div>
              </div>

              <textarea
                rows={2}
                value={place.description}
                onChange={(e) => {
                  const next = [...places];
                  next[idx] = { ...place, description: e.target.value };
                  setFormData(patchExp(formData, { places: next }));
                }}
                placeholder="Memory at this location..."
                className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
              />

              <div className="flex items-center gap-2">
                {place.imageUrl && (
                  <img
                    loading="lazy"
                    decoding="async"
                    src={place.imageUrl}
                    alt={place.name}
                    className="w-9 h-9 rounded-lg object-cover border border-stone-300 shrink-0"
                  />
                )}
                <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 cursor-pointer font-medium">
                  <ImageIcon className="w-3 h-3 text-rose-500" />
                  <span>{uploadingKey === `pl-${idx}` ? 'Uploading...' : place.imageUrl ? 'Change Photo' : 'Add Pin Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.currentTarget.value = '';
                      if (f) {
                        handleImageUpload(f, `pl-${idx}`, (url) => {
                          const next = [...places];
                          next[idx] = { ...place, imageUrl: url };
                          setFormData(patchExp(formData, { places: next }));
                        });
                      }
                    }}
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 5. Our Dreams — Future Together */}
      <div className="p-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h5 className="font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-rose-600" />
            <span>Our Dreams — Future Together ({dreams.length})</span>
          </h5>
          <button
            type="button"
            onClick={() => {
              sound.playSparkleChime();
              setFormData(
                patchExp(formData, {
                  dreams: [
                    ...dreams,
                    {
                      id: `dr-${Date.now()}`,
                      title: 'Our Next Big Adventure',
                      destination: 'Anywhere With You',
                      timeframe: 'Coming Soon',
                      category: 'travel',
                      description: 'Describe a future trip, home ritual, or promise together.',
                      achieved: false,
                    },
                  ],
                })
              );
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 font-semibold border border-rose-200 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Future Dream</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-80 overflow-y-auto pr-1">
          {dreams.map((dream, idx) => (
            <div
              key={dream.id || idx}
              className="p-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-850 space-y-2"
            >
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={dream.title}
                  onChange={(e) => {
                    const next = [...dreams];
                    next[idx] = { ...dream, title: e.target.value };
                    setFormData(patchExp(formData, { dreams: next }));
                  }}
                  placeholder="Dream title"
                  className="flex-1 px-2 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 font-semibold"
                />
                <button
                  type="button"
                  onClick={() =>
                    setFormData(
                      patchExp(formData, {
                        dreams: dreams.filter((_, i) => i !== idx),
                      })
                    )
                  }
                  className="p-1 text-stone-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <select
                  value={dream.category || 'travel'}
                  onChange={(e) => {
                    const next = [...dreams];
                    next[idx] = {
                      ...dream,
                      category: e.target.value as FutureDreamItem['category'],
                    };
                    setFormData(patchExp(formData, { dreams: next }));
                  }}
                  className="px-2 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
                >
                  <option value="travel">Travel</option>
                  <option value="home">Home</option>
                  <option value="adventure">Adventure</option>
                  <option value="milestone">Milestone</option>
                  <option value="promise">Promise</option>
                </select>
                <input
                  type="text"
                  value={dream.destination || ''}
                  onChange={(e) => {
                    const next = [...dreams];
                    next[idx] = { ...dream, destination: e.target.value };
                    setFormData(patchExp(formData, { dreams: next }));
                  }}
                  placeholder="Destination"
                  className="px-2 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
                />
                <input
                  type="text"
                  value={dream.timeframe || ''}
                  onChange={(e) => {
                    const next = [...dreams];
                    next[idx] = { ...dream, timeframe: e.target.value };
                    setFormData(patchExp(formData, { dreams: next }));
                  }}
                  placeholder="Timeframe"
                  className="px-2 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
                />
              </div>

              <textarea
                rows={2}
                value={dream.description}
                onChange={(e) => {
                  const next = [...dreams];
                  next[idx] = { ...dream, description: e.target.value };
                  setFormData(patchExp(formData, { dreams: next }));
                }}
                placeholder="Describe this shared dream..."
                className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800"
              />

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {dream.imageUrl && (
                    <img
                      loading="lazy"
                      decoding="async"
                      src={dream.imageUrl}
                      alt={dream.title}
                      className="w-8 h-8 rounded-lg object-cover border border-stone-300 shrink-0"
                    />
                  )}
                  <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 cursor-pointer font-medium">
                    <ImageIcon className="w-3 h-3 text-rose-500" />
                    <span>{uploadingKey === `dr-${idx}` ? 'Uploading...' : dream.imageUrl ? 'Change Photo' : 'Add Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.currentTarget.value = '';
                        if (f) {
                          handleImageUpload(f, `dr-${idx}`, (url) => {
                            const next = [...dreams];
                            next[idx] = { ...dream, imageUrl: url };
                            setFormData(patchExp(formData, { dreams: next }));
                          });
                        }
                      }}
                    />
                  </label>
                </div>

                <label className="inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer">
                  <Heart className={`w-3.5 h-3.5 ${dream.achieved ? 'fill-rose-600 text-rose-600' : 'text-stone-400'}`} />
                  <input
                    type="checkbox"
                    checked={Boolean(dream.achieved)}
                    onChange={(e) => {
                      const next = [...dreams];
                      next[idx] = { ...dream, achieved: e.target.checked };
                      setFormData(patchExp(formData, { dreams: next }));
                    }}
                    className="rounded border-stone-300 text-rose-600"
                  />
                  <span>Wished / Done</span>
                </label>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Cinematic Visual & Interactive Engine Controls */}
      <CinematicEngineSettingsCard formData={formData} setFormData={setFormData} />
    </div>
  );
}

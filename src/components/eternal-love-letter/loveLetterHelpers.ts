import {
  ExperienceEngineConfig,
  FutureDreamItem,
  LetterFontStyle,
  LoveLetterSectionToggles,
  MemoryPlaceItem,
  StoryPageItem,
  SurpriseConfig,
} from '../../types';
import { DEFAULT_MEDIA_ASSETS } from '../../utils/defaultAssets';
import { buildSurpriseConfigForOccasion } from '../../utils/occasionTemplates';

export type EternalSectionKey = keyof LoveLetterSectionToggles;

export interface EternalVisibleSections {
  letter: boolean;
  reasons: boolean;
  story: boolean;
  photos: boolean;
  dateCounter: boolean;
  places: boolean;
  dreams: boolean;
  song: boolean;
  finale: boolean;
}

export function getLetterFontClass(style?: LetterFontStyle): string {
  switch (style) {
    case 'handwriting':
      return 'font-handwriting';
    case 'sacramento':
      return 'font-sacramento';
    case 'cormorant':
      return 'font-cormorant italic';
    case 'serif':
      return 'font-lora';
    case 'casual':
    default:
      return 'font-casual';
  }
}

export function getPaperToneClasses(tone?: ExperienceEngineConfig['letterPaperTone']): {
  sheetBg: string;
  innerBorder: string;
  lineRule: string;
} {
  switch (tone) {
    case 'warm-parchment':
      return {
        sheetBg: 'bg-gradient-to-br from-[#FBF4E6] via-[#F7ECDA] to-[#F3E4CC]',
        innerBorder: 'border-[#C9A66B]/45',
        lineRule: 'rgba(136, 19, 55, 0.06)',
      };
    case 'aged-vellum':
      return {
        sheetBg: 'bg-gradient-to-br from-[#F6ECD9] via-[#EFE1C6] to-[#E8D5B3]',
        innerBorder: 'border-[#9F7A49]/45',
        lineRule: 'rgba(120, 53, 15, 0.08)',
      };
    case 'ivory-cotton':
    default:
      return {
        sheetBg: 'bg-gradient-to-br from-[#FFFDF9] via-[#FAF6F0] to-[#F6EFE3]',
        innerBorder: 'border-[#D4AF37]/40',
        lineRule: 'rgba(136, 19, 55, 0.05)',
      };
  }
}

/**
 * Evaluates which sections should be visible in Eternal Love Letter.
 * When readOnlyRecipient is true, any empty OR explicitly disabled section is strictly omitted.
 */
export function evaluateEternalVisibleSections(
  config: SurpriseConfig,
  readOnlyRecipient: boolean
): EternalVisibleSections {
  const exp = config.experience || {};
  const toggles = exp.loveLetterEnabledSections || {};

  const isToggled = (key: EternalSectionKey): boolean => {
    const val = toggles[key];
    return typeof val === 'boolean' ? val : true;
  };

  const hasLetter =
    Boolean(config.loveLetterBody && config.loveLetterBody.trim().length > 0) ||
    Boolean(config.loveLetterTitle && config.loveLetterTitle.trim().length > 0);

  const hasReasons =
    Array.isArray(config.reasons) &&
    config.reasons.some((r) => Boolean(r.title?.trim()) || Boolean(r.message?.trim()));

  const hasStory =
    exp.loveBookEnabled !== false ||
    (Array.isArray(exp.storyPages) &&
      exp.storyPages.some((p) => Boolean(p.title?.trim()) || Boolean(p.body?.trim()) || Boolean(p.imageUrl?.trim())));

  const hasPhotos =
    Array.isArray(config.polaroids) &&
    config.polaroids.some((p) => Boolean(p.url && p.url.trim().length > 0));

  const parsedStartTs = config.relationshipStartDate ? Date.parse(config.relationshipStartDate) : NaN;
  const hasDateCounter = Number.isFinite(parsedStartTs);

  const hasPlaces =
    Array.isArray(exp.places) &&
    exp.places.some((pl) => Boolean(pl.name?.trim()) && Number.isFinite(pl.lat) && Number.isFinite(pl.lng));

  const hasDreams =
    Array.isArray(exp.dreams) &&
    exp.dreams.some((dr) => Boolean(dr.title?.trim()) || Boolean(dr.description?.trim()));

  const hasSong =
    Boolean(
      exp.songTitle?.trim() ||
        config.musicAudioUrl?.trim() ||
        config.musicYoutubeUrl?.trim() ||
        (config.musicType && config.musicType !== 'none')
    ) && config.bgMusicEnabled !== false;

  const hasFinale =
    Boolean(config.finaleMessageTitle?.trim()) ||
    Boolean(config.finaleMessageBody?.trim()) ||
    Boolean(config.finalePromise?.trim());

  if (readOnlyRecipient) {
    return {
      letter: isToggled('letter') && hasLetter,
      reasons: isToggled('reasons') && hasReasons,
      story: isToggled('story') && hasStory,
      photos: isToggled('photos') && hasPhotos,
      dateCounter: isToggled('dateCounter') && hasDateCounter,
      places: isToggled('places') && hasPlaces,
      dreams: isToggled('dreams') && hasDreams,
      song: isToggled('song') && hasSong,
      finale: isToggled('finale') && hasFinale,
    };
  }

  return {
    letter: isToggled('letter') && hasLetter,
    reasons: isToggled('reasons') && hasReasons,
    story: isToggled('story') && hasStory,
    photos: isToggled('photos') && hasPhotos,
    dateCounter: isToggled('dateCounter') && hasDateCounter,
    places: isToggled('places') && hasPlaces,
    dreams: isToggled('dreams') && hasDreams,
    song: isToggled('song') && hasSong,
    finale: isToggled('finale') && hasFinale,
  };
}

export const DEFAULT_STORY_BOOK_PAGES: StoryPageItem[] = [
  {
    id: 'ell-sp-1',
    chapterLabel: 'Chapter I • First Spark',
    title: 'The Afternoon Everything Shifted',
    body: 'I still remember noticing the quiet ease between us before we even finished our first cup of coffee. Time slowed down, and the room felt softer just because you were sitting across from me.',
    imageUrl: DEFAULT_MEDIA_ASSETS.memoryCafeImg,
  },
  {
    id: 'ell-sp-2',
    chapterLabel: 'Chapter II • Late Night Skies',
    title: 'Talking Until The Stars Faded',
    body: 'Somewhere between effortless jokes and whispered dreams under an open sky, I stopped counting the hours. You listened in a way nobody else ever had.',
    imageUrl: DEFAULT_MEDIA_ASSETS.memoryStargazingImg,
  },
  {
    id: 'ell-sp-3',
    chapterLabel: 'Chapter III • Golden Horizons',
    title: 'Chasing Sunsets With The Windows Down',
    body: 'Every highway turn felt like an adventure when your hand rested near mine. Even getting slightly lost turned into my favorite memory because we were laughing through every mile.',
    imageUrl: DEFAULT_MEDIA_ASSETS.memoryRoadtripImg,
  },
  {
    id: 'ell-sp-4',
    chapterLabel: 'Chapter IV • Forever & Always',
    title: 'Choosing You In Every Season',
    body: 'Looking at where we stand today, my favorite part of our story is not just how it began—it is knowing how many unwritten pages still wait for us ahead.',
    imageUrl: DEFAULT_MEDIA_ASSETS.surpriseRosesImg,
  },
];

export const DEFAULT_MEMORY_PLACES: MemoryPlaceItem[] = [
  {
    id: 'ell-pl-1',
    name: 'First Coffee Table',
    countryOrArea: 'Mumbai, India',
    date: 'June 2022',
    description: 'Where nervous laughter turned into three hours of effortless conversation and the start of us.',
    imageUrl: DEFAULT_MEDIA_ASSETS.memoryCafeImg,
    lat: 19.076,
    lng: 72.8777,
  },
  {
    id: 'ell-pl-2',
    name: 'Sunrise Viewpoint Ridge',
    countryOrArea: 'Udaipur, India',
    date: 'November 2023',
    description: 'Wrapped in one shawl waiting for the golden morning light to paint the lakes below.',
    imageUrl: DEFAULT_MEDIA_ASSETS.memoryRoadtripImg,
    lat: 24.5854,
    lng: 73.7125,
  },
  {
    id: 'ell-pl-3',
    name: 'Stargazing Terrace',
    countryOrArea: 'Paris, France',
    date: 'Dream Escapade',
    description: 'Counting constellations and promising we would trace our footsteps together around the world.',
    imageUrl: DEFAULT_MEDIA_ASSETS.memoryStargazingImg,
    lat: 48.8566,
    lng: 2.3522,
  },
];

export const DEFAULT_FUTURE_DREAMS: FutureDreamItem[] = [
  {
    id: 'ell-dr-1',
    title: 'Lantern Festival & Slow Train Across Europe',
    destination: 'Switzerland & Northern Italy',
    timeframe: 'Next Autumn',
    category: 'travel',
    description: 'Watching alpine peaks drift past scenic windows while sharing warm croissants and zero alarms.',
    imageUrl: DEFAULT_MEDIA_ASSETS.memoryRoadtripImg,
    achieved: false,
  },
  {
    id: 'ell-dr-2',
    title: 'Our Sunlit Balcony & Weekend Vinyl Rituals',
    destination: 'Our Future Home',
    timeframe: 'Our Cozy Sanctuary',
    category: 'home',
    description: 'Shelves full of dog-eared books, fresh monsoon jasmine on the sill, and dancing barefoot in the kitchen.',
    imageUrl: DEFAULT_MEDIA_ASSETS.memoryCafeImg,
    achieved: false,
  },
  {
    id: 'ell-dr-3',
    title: 'Midnight Wishes Under Northern Lights',
    destination: 'Tromsø, Norway',
    timeframe: 'Bucket List',
    category: 'adventure',
    description: 'Standing hand-in-hand beneath emerald sky ribbons, sealing another decade of promises together.',
    imageUrl: DEFAULT_MEDIA_ASSETS.memoryStargazingImg,
    achieved: false,
  },
  {
    id: 'ell-dr-4',
    title: 'Never Stopping Our Little Date Nights',
    destination: 'Everywhere Beside You',
    timeframe: 'Every Year Ahead',
    category: 'promise',
    description: 'No matter how busy life gets, keeping our Friday walks, handwritten notes, and silly laughter alive.',
    imageUrl: DEFAULT_MEDIA_ASSETS.surpriseRosesImg,
    achieved: true,
  },
];

export const PRESET_MAP_CITIES: Array<{ label: string; area: string; lat: number; lng: number }> = [
  { label: 'Mumbai', area: 'Maharashtra, India', lat: 19.076, lng: 72.8777 },
  { label: 'New Delhi', area: 'Delhi, India', lat: 28.6139, lng: 77.209 },
  { label: 'Udaipur', area: 'Rajasthan, India', lat: 24.5854, lng: 73.7125 },
  { label: 'Goa', area: 'Goa Coast, India', lat: 15.2993, lng: 74.124 },
  { label: 'Bengaluru', area: 'Karnataka, India', lat: 12.9716, lng: 77.5946 },
  { label: 'Manali', area: 'Himachal Pradesh, India', lat: 32.2432, lng: 77.1892 },
  { label: 'Paris', area: 'Île-de-France, France', lat: 48.8566, lng: 2.3522 },
  { label: 'London', area: 'United Kingdom', lat: 51.5072, lng: -0.1276 },
  { label: 'Santorini', area: 'Cyclades, Greece', lat: 36.3932, lng: 25.4615 },
  { label: 'Tokyo', area: 'Japan', lat: 35.6762, lng: 139.6503 },
  { label: 'New York', area: 'United States', lat: 40.7128, lng: -74.006 },
  { label: 'Bali', area: 'Indonesia', lat: -8.3405, lng: 115.092 },
];

export function buildEternalLoveLetterDemoConfig(): SurpriseConfig {
  const base = buildSurpriseConfigForOccasion({
    occasionSlug: 'valentine',
    recipientName: 'Ananya',
    senderName: 'Kabir',
    relationshipStartDate: '2022-06-14',
  });

  return {
    ...base,
    theme: 'eternal-love-letter',
    occasionCategory: 'special-occasion',
    occasionTitle: 'Eternal Love Letter',
    occasionHeadlinePrefix: 'A Love Letter For',
    occasionBadge: 'Heirloom Love Letter Edition',
    occasionFooterQuote: 'Every word written here carries a piece of my heart across every mile.',
    showCakeSection: false,
    recipientNickname: 'My Heartbeat',
    loveLetterTitle: 'To the soul who feels like home,',
    loveLetterBody: `My Dearest Ananya,\n\nThere are so many quiet moments where I catch myself smiling just thinking about something you said days ago. Before you, love always sounded like poetry written for other people—never something woven into ordinary Tuesday evenings, warm chai, and long walks with nowhere to be.\n\nThank you for your patience, your radiant warmth, and the gentle courage with which you care for everyone around you. Every chapter in this keepsake holds a piece of how grateful I am to walk through life beside you.\n\nRead slowly, open every blossom, turn every page—and remember that wherever the road takes us, my hand is always reaching for yours.`,
    finaleMessageTitle: 'Sealed With Forever Devotion',
    finaleMessageBody:
      'Thank you for being my favorite story, my calmest harbor, and the brightest adventure of my life. Today and every tomorrow ahead belongs to us.',
    finalePromise:
      'I promise to keep writing you letters, listening with all my heart, and loving you endlessly through every season.',
    experience: {
      ...(base.experience || {}),
      entranceStyle: 'classic-wax-seal',
      letterFontStyle: 'handwriting',
      letterTypewriterEnabled: false,
      loveLetterSubtitle: 'A Special Letter Written From The Heart',
      letterHeading: 'Written Exclusively For You',
      letterPaperTone: 'ivory-cotton',
      reasonsDisplayStyle: 'rose-bouquet',
      loveLetterGalleryStyle: 'polaroid-grid',
      loveLetterEffectMode: 'rose-petals',
      songTitle: 'La Vie En Rose (Our Slow Dance)',
      songArtist: 'Acoustic Keepsake Arrangement',
      songArtworkUrl: DEFAULT_MEDIA_ASSETS.surpriseRosesImg,
      storyPages: DEFAULT_STORY_BOOK_PAGES,
      places: DEFAULT_MEMORY_PLACES,
      dreams: DEFAULT_FUTURE_DREAMS,
      timelineEvents: [
        {
          id: 'ell-tl-1',
          date: '14 Jun 2022',
          title: 'The Day We Met',
          description: 'One spilled coffee joke broke the ice forever.',
        },
        {
          id: 'ell-tl-2',
          date: '22 Dec 2022',
          title: 'First Winter Drive',
          description: 'Foggy windows, acoustic playlists, and endless warmth.',
        },
        {
          id: 'ell-tl-3',
          date: '14 Jun 2024',
          title: 'Two Years & Counting',
          description: 'Still falling more deeply in love with every laugh.',
        },
      ],
      loveLetterEnabledSections: {
        letter: true,
        reasons: true,
        story: true,
        photos: true,
        dateCounter: true,
        places: true,
        dreams: true,
        song: true,
        finale: true,
      },
    },
  };
}

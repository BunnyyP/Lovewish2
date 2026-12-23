import { BirthdayConfig, OccasionSlug } from '../types';
import { DEFAULT_MEDIA_ASSETS, hydrateSurpriseConfig } from './defaultAssets';
import { buildSurpriseConfigForOccasion } from './occasionTemplates';

export const DEFAULT_BIRTHDAY_CONFIG: BirthdayConfig = {
  occasionCategory: 'birthday',
  occasionTitle: 'Birthday Surprise',
  occasionBadge: 'A Little Something, For You',
  occasionHeadlinePrefix: 'Happy Birthday,',
  occasionSubheadline: 'Today the world celebrates the light, warmth, and joy you bring into every room.',
  occasionButtonLabel: 'Draw & Open Card',
  occasionCeremonyTitle: 'make a wish…',
  occasionCeremonySubtitle: 'Draw back the Cupid bow, watch the blossom tree bloom, then blow out your birthday candles!',
  occasionBannerText: 'HAPPY♥BIRTHDAY',
  occasionVoucherLabel: 'Birthday Love Coupons 🎟️',
  occasionVowLabel: 'My Birthday Wish For You:',
  occasionFooterQuote: 'Here’s to a year that blooms with laughter, warmth, and unforgettable moments.',
  showCakeSection: true,
  siteLockEnabled: false,
  siteLockPassword: '',
  recipientName: 'My Sweetheart',
  recipientNickname: 'My Cutie Pie ✨',
  senderName: 'Your Favorite Person',
  birthdayDate: new Date().toISOString().split('T')[0],
  relationshipStartDate: '2022-06-14',
  customizationPassword: '',
  theme: 'celebration-experience',
  viewMode: 'storybook',
  loveLetterTitle: 'To The One Who Makes Every Year Brighter,',
  loveLetterBody:
    'Happy Birthday!\n\nToday is all about celebrating your radiant smile, your gentle heart, and every little moment that makes life brighter simply because you are in it.\n\nMay this new year bring you slow, joyful mornings, dreams that unfold effortlessly, and endless reasons to laugh until your cheeks hurt.',
  secretWishPrompt: 'Close your eyes, make the sweetest wish in your heart, and blow out the candles...',
  finaleMessageTitle: 'Happy Birthday & Cheers To You ✨',
  finaleMessageBody: `May this year bring you all the endless happiness, gentle mornings, laughing fits, and dreams come true that your beautiful soul deserves. You are my favorite adventure and my safest haven.`,
  finalePromise: `I promise to always hold your hand, make you laugh on rainy days, steal your hoodies, and love you more with every sunrise. Happy Birthday! 🎂✨`,
  polaroids: [
    {
      id: 'p1',
      url: DEFAULT_MEDIA_ASSETS.memoryCafeImg,
      caption: 'Where our story first began ☕💫',
      date: 'Our First Date',
      location: 'Little Corner Cafe',
      noteOnBack: 'I was so nervous my hands were shaking, but the second you smiled, I felt like I was already home.',
    },
    {
      id: 'p2',
      url: DEFAULT_MEDIA_ASSETS.memoryStargazingImg,
      caption: 'Stargazing & late night talks 🌌',
      date: 'Summer Nights',
      location: 'Under the open sky',
      noteOnBack: 'We talked until 3 AM about everything and nothing. I realized then that I never wanted the night to end.',
    },
    {
      id: 'p3',
      url: DEFAULT_MEDIA_ASSETS.memoryRoadtripImg,
      caption: 'That spontaneous road trip 🚗💨',
      date: 'Golden Hour Memories',
      location: 'Coastline drive',
      noteOnBack: 'Singing out of tune with the windows down, wind in your hair. Pure happiness in one snapshot.',
    },
    {
      id: 'p4',
      url: DEFAULT_MEDIA_ASSETS.surpriseRosesImg,
      caption: 'Laughing until our stomachs hurt 😂❤️',
      date: 'Lazy Sunday Afternoon',
      location: 'Living room floor',
      noteOnBack: 'Your laugh is honestly my most favorite melody in the entire world.',
    },
  ],
  reasons: [
    {
      id: 'r1',
      title: 'Your Contagious Smile',
      message: 'The effortless way your whole face lights up whenever you get excited about something cute or delicious.',
      icon: 'Heart',
    },
    {
      id: 'r2',
      title: 'How Safe You Make Me Feel',
      message: 'Just hearing your voice or resting my head on your chest melts away all the chaos in the world.',
      icon: 'ShieldHeart',
    },
    {
      id: 'r3',
      title: 'Your Kind & Gentle Heart',
      message: 'The empathy and warmth you show to everyone around you inspires me to be a better person every day.',
      icon: 'Sparkles',
    },
    {
      id: 'r4',
      title: 'Our Silly Inside Jokes',
      message: 'We can just exchange one look across a crowded room and both burst out laughing.',
      icon: 'Smile',
    },
    {
      id: 'r5',
      title: 'Your Warmest Hugs',
      message: 'The kind of hugs where you squeeze a little tighter before letting go. Best feeling ever.',
      icon: 'Flame',
    },
    {
      id: 'r6',
      title: 'The Way You Love Me',
      message: 'Patiently, unconditionally, and with all your heart. I never take it for granted.',
      icon: 'Crown',
    },
  ],
  coupons: [
    {
      id: 'c1',
      title: 'Unlimited Free Cuddle Session',
      description: 'Redeemable anytime for endless warm hugs and snuggles. No expiration date!',
      icon: 'Heart',
      redeemed: false,
      code: 'LOVE-CUDDLE-99',
    },
    {
      id: 'c2',
      title: 'Midnight Sweet Treat / Ice Cream Run',
      description: 'Your choice of dessert or midnight snack, delivered with love and no questions asked.',
      icon: 'IceCream',
      redeemed: false,
      code: 'SWEET-TREAT-01',
    },
    {
      id: 'c3',
      title: 'Movie Night - Your Pick (No Complaining!)',
      description: 'You pick the movie, get the cozy blankets, and I make the popcorn.',
      icon: 'Film',
      redeemed: false,
      code: 'CINEMA-PASS-22',
    },
    {
      id: 'c4',
      title: '1-Hour Relaxation & Shoulder Massage',
      description: 'Full pampering session with gentle music and soothing essential oils.',
      icon: 'Sparkles',
      redeemed: false,
      code: 'MASSAGE-VIP-77',
    },
    {
      id: 'c5',
      title: 'One "You Win The Argument" Pass',
      description: 'Present this card and I instantly surrender with a kiss and apologies! 😉',
      icon: 'Award',
      redeemed: false,
      code: 'WIN-CARD-00',
    },
    {
      id: 'c6',
      title: 'Breakfast in Bed Deluxe',
      description: 'Fluffy pancakes, fresh coffee/tea, and your favorite fruits served in bed.',
      icon: 'Coffee',
      redeemed: false,
      code: 'BREAKFAST-BED-10',
    },
  ],
  bgMusicEnabled: true,
  bgMusicAutoPlay: true,
  musicType: 'synth',
  musicYoutubeUrl: '',
  musicAudioUrl: '',
  musicAudioName: '',
  bgMusicStartTime: 0,
  bgMusicEndTime: 0,
  bgMusicDuration: 0,
  bgMusicLoop: true,
  introMusicEnabled: true,
  introMusicType: 'happy_birthday_chime',
  introMusicStartTime: 0,
  introMusicEndTime: 6,
  introMusicDuration: 6,
  introMusicAutoPlayDelay: 0,
  introMusicAutoMute: true,
  introMusicAudioUrl: '',
  introMusicAudioName: '',
  introMusicYoutubeUrl: '',
  celebrationVideoType: 'default',
  celebrationVideoUrl: '',
  celebrationVideoName: '',
  celebrationVideoAutoplay: true,
  celebrationVideoDuration: 15,
  surpriseBoxMediaType: 'image',
  surpriseBoxMediaUrl: DEFAULT_MEDIA_ASSETS.surpriseRosesImg,
  surpriseBoxMediaName: 'Romantic Roses & Heart',
  surpriseBoxMediaCaption: 'You are the greatest gift I could ever ask for in this lifetime. ❤️✨',
  surpriseBoxYoutubeUrl: '',
  surpriseBoxAutoplayVideo: true,
  sealedWish: '',
  sealedWishDate: '',
  sealedWishesHistory: [],
  mediaLibrary: [],
};

const DRAFT_PREFIX = 'lovewish_project_draft_';

export function loadSavedConfig(projectId?: string): BirthdayConfig {
  if (typeof window !== 'undefined' && projectId) {
    try {
      const stored = localStorage.getItem(`${DRAFT_PREFIX}${projectId}`);
      if (stored) {
        return hydrateSurpriseConfig({
          ...DEFAULT_BIRTHDAY_CONFIG,
          ...JSON.parse(stored),
        });
      }
    } catch {
      // ignore parse errors
    }
  }
  return hydrateSurpriseConfig(DEFAULT_BIRTHDAY_CONFIG);
}

export function getDemoConfigForOccasion(slug: OccasionSlug): BirthdayConfig {
  return buildSurpriseConfigForOccasion({
    occasionSlug: slug,
    recipientName: 'Aarav',
    senderName: 'Meera',
  });
}

export function saveLocalDraftConfig(projectId: string, config: BirthdayConfig) {
  if (typeof window === 'undefined' || !projectId) return;
  try {
    localStorage.setItem(`${DRAFT_PREFIX}${projectId}`, JSON.stringify(config));
  } catch {
    // ignore quota errors for optional local draft cache
  }
}

export function generateProjectShareUrl(shareId: string): string {
  if (typeof window === 'undefined') return `/s/${shareId}`;
  return `${window.location.origin}/s/${shareId}`;
}

export interface CloudSyncResult {
  success: boolean;
  message: string;
}

export function saveConfig(config: BirthdayConfig, projectId?: string) {
  if (projectId) {
    saveLocalDraftConfig(projectId, config);
  }
}

export async function saveConfigAsync(config: BirthdayConfig, projectId?: string): Promise<CloudSyncResult> {
  if (projectId) {
    saveLocalDraftConfig(projectId, config);
  }
  return {
    success: true,
    message: 'Changes applied locally.',
  };
}

export function generateShareUrl(config: BirthdayConfig, shareId?: string): string {
  if (shareId) {
    return generateProjectShareUrl(shareId);
  }
  if (typeof window === 'undefined') return '/';
  return window.location.href;
}

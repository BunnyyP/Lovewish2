import { OccasionSlug, SurpriseConfig, ThemeType } from '../types';
import { DEFAULT_MEDIA_ASSETS } from './defaultAssets';

export interface OccasionTemplatePreset {
  slug: OccasionSlug;
  label: string;
  headlinePrefix: string;
  badgeText: string;
  subheadline: string;
  buttonLabel: string;
  ceremonyTitle: string;
  ceremonySubtitle: string;
  bannerText: string;
  voucherLabel: string;
  vowLabel: string;
  footerQuote: string;
  defaultTheme: ThemeType;
  loveLetterTitle: string;
  loveLetterBody: (recipient: string, sender: string) => string;
  finaleMessageTitle: string;
  finaleMessageBody: string;
  finalePromise: string;
  showCakeSection: boolean;
}

export const OCCASION_PRESETS: Record<OccasionSlug, OccasionTemplatePreset> = {
  birthday: {
    slug: 'birthday',
    label: 'Birthday Surprise',
    headlinePrefix: 'Happy Birthday,',
    badgeText: 'A Little Something, For You',
    subheadline: 'Today the world celebrates the light, warmth, and joy you bring into every room.',
    buttonLabel: 'Draw & Open Card',
    ceremonyTitle: 'make a wish…',
    ceremonySubtitle: 'Draw back the Cupid bow, watch the blossom tree bloom, then blow out your birthday candles!',
    bannerText: 'HAPPY♥BIRTHDAY',
    voucherLabel: 'Birthday Love Coupons 🎟️',
    vowLabel: 'My Birthday Wish For You:',
    footerQuote: 'Here’s to a year that blooms with laughter, warmth, and unforgettable moments.',
    defaultTheme: 'celebration-experience',
    loveLetterTitle: 'To The One Who Makes Every Year Brighter,',
    loveLetterBody: (recipient, sender) =>
      `Happy Birthday, ${recipient}!\n\nToday is all about celebrating your radiant smile, your gentle heart, and every little moment that makes life brighter simply because you are in it.\n\nMay this new year bring you slow, joyful mornings, dreams that unfold effortlessly, and endless reasons to laugh until your cheeks hurt.\n\nWith all my love,\n${sender}`,
    finaleMessageTitle: 'Happy Birthday & Cheers To You ✨',
    finaleMessageBody:
      'Here’s to a year that blooms with joy, spontaneous adventures, soft mornings, and every wish your heart holds close.',
    finalePromise:
      'Wishing you a year filled with warmth, light, and unforgettable celebrations.',
    showCakeSection: true,
  },
  valentine: {
    slug: 'valentine',
    label: "Valentine's Day Surprise",
    headlinePrefix: "Happy Valentine's Day,",
    badgeText: "Our Heartfelt Valentine's Keepsake",
    subheadline: 'Every heartbeat, every whispered wish, and every dream belongs to you.',
    buttonLabel: 'Send Valentine Kisses 💋',
    ceremonyTitle: 'Make Our Valentine Wish ✨',
    ceremonySubtitle: 'Light our romantic wishes together, ignite golden sparklers, and seal a secret note from your heart!',
    bannerText: 'BE♥MY♥VALENTINE',
    voucherLabel: 'Romantic Date Coupons 🎟️',
    vowLabel: "My Valentine's Promise:",
    footerQuote: 'You are my favorite love story, today and every Valentine to come.',
    defaultTheme: 'eternal-love-letter',
    loveLetterTitle: 'My Dearest Valentine,',
    loveLetterBody: (recipient) =>
      `Loving you is the easiest, sweetest thing my heart has ever known.\n\nWith you, ${recipient}, even quiet evenings feel like a romantic movie. Thank you for turning my world into warmth, laughter, and endless affection.\n\nToday is just another excuse to remind you that out of all the souls in the universe, my heart chose you—and it keeps choosing you every single day. ❤️🌹`,
    finaleMessageTitle: 'You Are My Forever Valentine 🌹',
    finaleMessageBody:
      'No bouquet of roses or box of chocolates could ever measure up to the joy you bring into my life. Thank you for being my partner in love and laughter.',
    finalePromise:
      'I promise to keep wooing you, holding you close under the stars, and writing new chapters of romance with you forever. ❤️',
    showCakeSection: true,
  },
  'marriage-anniversary': {
    slug: 'marriage-anniversary',
    label: 'Marriage Anniversary Surprise',
    headlinePrefix: 'Happy Anniversary,',
    badgeText: 'Celebrating Our Sacred Journey Together',
    subheadline: 'Another year of marriage, shared laughter, and growing deeper in love.',
    buttonLabel: 'Send Anniversary Love 💍',
    ceremonyTitle: 'Toast To Our Forever Years 🥂',
    ceremonySubtitle: 'Celebrate our anniversary milestone, seal a wish for our next year together, and watch our special surprise!',
    bannerText: 'HAPPY♥ANNIVERSARY',
    voucherLabel: 'Marriage Love Vouchers 🎟️',
    vowLabel: 'My Anniversary Vow:',
    footerQuote: 'Growing older beside you is the greatest blessing of my life.',
    defaultTheme: 'our-forever-story',
    loveLetterTitle: 'To My Beloved Spouse & Forever Partner,',
    loveLetterBody: (recipient) =>
      `Looking back at the day we said "I do," I never imagined how much richer, deeper, and sweeter life could become beside you.\n\n${recipient}, thank you for every shared cup of morning tea, every hand held through challenges, and every quiet smile across the room that still makes my heart skip.\n\nHappy Marriage Anniversary, my love. Here is to all the years behind us and a lifetime of grace ahead. 💍✨`,
    finaleMessageTitle: 'Still Choosing You Every Morning 💍',
    finaleMessageBody:
      'Through every season, our bond has grown stronger, kinder, and more radiant. You are my home, my peace, and my greatest joy.',
    finalePromise:
      'I promise to keep honoring our vows, cherishing the little moments, and loving you endlessly through every anniversary to come. 🥂❤️',
    showCakeSection: false,
  },
  'love-anniversary': {
    slug: 'love-anniversary',
    label: 'Love Anniversary Surprise',
    headlinePrefix: 'Happy Love Anniversary,',
    badgeText: 'Celebrating Our Beautiful Love Story',
    subheadline: 'Every month, every day, and every memory with you is pure magic.',
    buttonLabel: 'Send Endless Love 💖',
    ceremonyTitle: 'Celebrate Our Love Milestone ✨',
    ceremonySubtitle: 'Ignite sparklers for our journey, seal your secret wish for us, and unlock our celebration surprise!',
    bannerText: 'FOREVER♥TOGETHER',
    voucherLabel: 'Couple Date Coupons 🎟️',
    vowLabel: 'My Promise For Our Journey:',
    footerQuote: 'Every day since we met has been my favorite chapter.',
    defaultTheme: 'crimson',
    loveLetterTitle: 'To My Favorite Person in the World,',
    loveLetterBody: (recipient) =>
      `Time flies when I am busy falling more in love with you.\n\nFrom our very first conversation to this exact moment, ${recipient}, you have painted my life in the brightest colors. You understand me without words and make me feel cherished in ways I never dreamed possible.\n\nHappy Love Anniversary, sweetheart. Thank you for being mine. ❤️💫`,
    finaleMessageTitle: 'To Many More Adventures Together ✨',
    finaleMessageBody:
      'Every Polaroid, every late-night call, and every inside joke has woven a love story I would live a thousand times over.',
    finalePromise:
      'I promise to protect your smile, cheer loudest for your dreams, and love you deeper with each passing anniversary. 💖',
    showCakeSection: true,
  },
  proposal: {
    slug: 'proposal',
    label: 'Proposal Surprise',
    headlinePrefix: 'My Heart Has A Question,',
    badgeText: 'A Once-in-a-Lifetime Confession of Love',
    subheadline: 'Before you read the final surprise, take a journey through everything you mean to me.',
    buttonLabel: 'Send My Heartbeat 💓',
    ceremonyTitle: 'Seal Our Forever Promise 💍',
    ceremonySubtitle: 'Make a wish for our future together, spark the lights, and open the final treasure box at the end!',
    bannerText: 'WILL♥YOU♥BE♥MINE',
    voucherLabel: 'Forever Promises 🎟️',
    vowLabel: 'My Forever Question & Vow:',
    footerQuote: 'My heart knew it was you from the very beginning.',
    defaultTheme: 'the-big-question',
    loveLetterTitle: 'Read This Slowly With All My Heart,',
    loveLetterBody: (recipient) =>
      `I have tried a hundred times to put into words what you mean to me, yet every sentence feels too small for how completely you have captured my soul.\n\n${recipient}, with you I am brave, gentle, understood, and truly happy. When I picture my future—every sunrise, every milestone, every quiet Sunday—I only ever see you standing beside me.\n\nKeep scrolling to open the velvet ring box when you are ready... 💍✨`,
    finaleMessageTitle: 'Will You Marry Me? 💍',
    finaleMessageBody:
      'Every path I have walked led me straight to you. I want to build a lifetime of laughter, home, and unwavering devotion by your side.',
    finalePromise:
      'I promise to love you fiercely, listen gently, stand beside you in every storm, and cherish you forever. 💍❤️',
    showCakeSection: false,
  },
  'special-occasion': {
    slug: 'special-occasion',
    label: 'Special Occasion Surprise',
    headlinePrefix: 'Celebrating You,',
    badgeText: 'Crafted Exclusively With Love & Gratitude',
    subheadline: 'A dedicated keepsake created to celebrate how extraordinary you are.',
    buttonLabel: 'Send Warm Wishes ✨',
    ceremonyTitle: 'Make A Special Celebration Wish 🌟',
    ceremonySubtitle: 'Light the celebration sparklers, seal your heartfelt wish, and unlock the surprise treasure!',
    bannerText: 'CELEBRATE♥WITH♥LOVE',
    voucherLabel: 'Special Treat Vouchers 🎟️',
    vowLabel: 'My Heartfelt Dedication:',
    footerQuote: 'You deserve every bit of joy, magic, and celebration today.',
    defaultTheme: 'sunset',
    loveLetterTitle: 'For Someone Truly Unforgettable,',
    loveLetterBody: (recipient) =>
      `Some moments in life deserve more than a quick text—they deserve a whole world built just to make you smile.\n\n${recipient}, thank you for bringing light, kindness, and unforgettable memories into my life. Every memory in this keepsake was chosen to remind you how deeply appreciated you are.\n\nTake your time, enjoy the music, and unwrap every little surprise waiting for you. ✨💛`,
    finaleMessageTitle: 'Here Is To Your Brightest Chapter ✨',
    finaleMessageBody:
      'May every door open with grace, may every smile return to you tenfold, and may you always feel how loved you truly are.',
    finalePromise:
      'No matter the season or milestone, I will always be cheering for you with all my heart. 🌟❤️',
    showCakeSection: true,
  },
};

export function buildSurpriseConfigForOccasion(params: {
  occasionSlug: OccasionSlug;
  recipientName: string;
  senderName: string;
  occasionDate?: string;
  relationshipStartDate?: string;
  relationshipNote?: string;
}): SurpriseConfig {
  const preset = OCCASION_PRESETS[params.occasionSlug] || OCCASION_PRESETS.birthday;
  const recipient = params.recipientName.trim() || 'My Sweetheart';
  const sender = params.senderName.trim() || 'Your Favorite Person';
  const occasionDate = params.occasionDate || new Date().toISOString().split('T')[0];

  const letterBody = params.relationshipNote?.trim()
    ? `${preset.loveLetterBody(recipient, sender)}\n\n${params.relationshipNote.trim()}`
    : preset.loveLetterBody(recipient, sender);

  return {
    occasionCategory: preset.slug,
    occasionTitle: preset.label,
    occasionBadge: preset.badgeText,
    occasionHeadlinePrefix: preset.headlinePrefix,
    occasionSubheadline: preset.subheadline,
    occasionButtonLabel: preset.buttonLabel,
    occasionCeremonyTitle: preset.ceremonyTitle,
    occasionCeremonySubtitle: preset.ceremonySubtitle,
    occasionBannerText: preset.bannerText,
    occasionVoucherLabel: preset.voucherLabel,
    occasionVowLabel: preset.vowLabel,
    occasionFooterQuote: preset.footerQuote,
    showCakeSection: preset.showCakeSection,
    siteLockEnabled: false,
    siteLockPassword: '',
    recipientName: recipient,
    recipientNickname: 'My Favorite Soul ✨',
    senderName: sender,
    birthdayDate: occasionDate,
    relationshipStartDate: params.relationshipStartDate || '2022-06-14',
    customizationPassword: '',
    theme: preset.defaultTheme,
    viewMode: preset.slug === 'birthday' ? 'storybook' : 'scroll',
    loveLetterTitle: preset.loveLetterTitle,
    loveLetterBody: letterBody,
    secretWishPrompt: 'Close your eyes, make a heartfelt wish, and seal it here...',
    finaleMessageTitle: preset.finaleMessageTitle,
    finaleMessageBody: preset.finaleMessageBody,
    finalePromise: preset.finalePromise,
    polaroids: [
      {
        id: 'p1',
        url: DEFAULT_MEDIA_ASSETS.memoryCafeImg,
        caption: 'Where our favorite memories began ☕💫',
        date: 'Sweet Beginning',
        location: 'Little Corner Cafe',
        noteOnBack: 'The second you smiled, I felt like I had found my favorite place in the world.',
      },
      {
        id: 'p2',
        url: DEFAULT_MEDIA_ASSETS.memoryStargazingImg,
        caption: 'Stargazing & late night talks 🌌',
        date: 'Starlit Night',
        location: 'Under the open sky',
        noteOnBack: 'We talked for hours about everything and nothing, and I never wanted the night to end.',
      },
      {
        id: 'p3',
        url: DEFAULT_MEDIA_ASSETS.memoryRoadtripImg,
        caption: 'Golden hour drive together 🌅',
        date: 'Golden Memories',
        location: 'Open road',
        noteOnBack: 'Singing our favorite songs with the windows down—pure magic in one frame.',
      },
      {
        id: 'p4',
        url: DEFAULT_MEDIA_ASSETS.surpriseRosesImg,
        caption: 'Always worth celebrating 🌹❤️',
        date: occasionDate,
        location: 'In my heart',
        noteOnBack: 'Every single moment beside you is a treasure I hold close.',
      },
    ],
    reasons: [
      {
        id: 'r1',
        title: 'Your Contagious Smile',
        message: 'The effortless way your whole face lights up whenever you get excited about something sweet.',
        icon: 'Heart',
      },
      {
        id: 'r2',
        title: 'How Safe You Make Me Feel',
        message: 'Just hearing your voice melts away all the noise in the world.',
        icon: 'ShieldHeart',
      },
      {
        id: 'r3',
        title: 'Your Kind & Gentle Heart',
        message: 'The warmth you show every day inspires me more than words can express.',
        icon: 'Sparkles',
      },
      {
        id: 'r4',
        title: 'Our Inside Jokes',
        message: 'We can exchange one look across a room and immediately burst out laughing.',
        icon: 'Smile',
      },
      {
        id: 'r5',
        title: 'Your Warmest Hugs',
        message: 'The kind of hugs where you squeeze a little tighter before letting go.',
        icon: 'Flame',
      },
      {
        id: 'r6',
        title: 'The Way You Care',
        message: 'Patiently, genuinely, and with all your heart. I never take it for granted.',
        icon: 'Crown',
      },
    ],
    coupons: [
      {
        id: 'c1',
        title: 'Unlimited Free Hugs & Cuddles',
        description: 'Redeemable anytime for endless warm hugs and cozy comfort. No expiration date!',
        icon: 'Heart',
        redeemed: false,
        code: 'LOVE-CUDDLE-99',
      },
      {
        id: 'c2',
        title: 'Dessert or Midnight Treat Run',
        description: 'Your favorite dessert or snack delivered with love and zero questions asked.',
        icon: 'IceCream',
        redeemed: false,
        code: 'SWEET-TREAT-01',
      },
      {
        id: 'c3',
        title: 'Movie & Cozy Night — Your Pick',
        description: 'You choose the film, grab the softest blanket, and snacks are on me.',
        icon: 'Film',
        redeemed: false,
        code: 'CINEMA-PASS-22',
      },
      {
        id: 'c4',
        title: '1-Hour Relaxation & Shoulder Massage',
        description: 'A calm pampering session with soothing music and total relaxation.',
        icon: 'Sparkles',
        redeemed: false,
        code: 'VIP-RELAX-77',
      },
      {
        id: 'c5',
        title: 'Dream Candlelight Dinner Date',
        description: 'Dressed up or casual—our table for two is yours to schedule anytime.',
        icon: 'Award',
        redeemed: false,
        code: 'DINNER-VIP-08',
      },
      {
        id: 'c6',
        title: 'Breakfast in Bed Deluxe',
        description: 'Warm coffee or tea and your favorite breakfast served right to you.',
        icon: 'Coffee',
        redeemed: false,
        code: 'MORNING-LOVE-10',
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
    surpriseBoxMediaName: 'Romantic Keepsake',
    surpriseBoxMediaCaption: `You are the greatest treasure in my life, ${recipient}. ❤️✨`,
    surpriseBoxYoutubeUrl: '',
    surpriseBoxAutoplayVideo: true,
    sealedWish: '',
    sealedWishDate: '',
    sealedWishesHistory: [],
    mediaLibrary: [],
    experience: buildExperienceDefaultsForOccasion(preset.slug, recipient, sender, occasionDate),
  };
}

export function buildExperienceDefaultsForOccasion(
  slug: OccasionSlug,
  recipient: string,
  sender: string,
  occasionDate: string
): NonNullable<SurpriseConfig['experience']> {
  if (slug === 'birthday') {
    const nextDayIso = new Date(Date.now() + 86400000).toISOString().slice(0, 16);
    return {
      cakeFlavor: 'strawberry-cream',
      candleCount: 5,
      birthdayCountdownIso: nextDayIso,
      birthdayAgeOrMilestone: 'Another Radiant Year',
      birthdayWishMessage: `Happy Birthday, ${recipient}. Here’s to a year that blooms with laughter, warm light, and every dream you hold close.`,
      giftBoxSurpriseNote: `Happy Birthday ${recipient}! Inside this box lives all the wishes I made for your brightest year yet. With love, ${sender}.`,
      wishBalloonMessages: [
        'Endless laughter that echoes all year',
        'Every dream you quietly hold comes true',
        'Slow cozy mornings & spontaneous adventures',
        'A lifetime of feeling deeply celebrated',
        'Health, radiance, and pure magic every day',
      ],
      fireworksColorScheme: 'pastel-party',
    };
  }

  if (slug === 'valentine') {
    return {
      loveLetterSubtitle: `Sealed in deep burgundy velvet & delivered with endless love from ${sender}`,
      letterHeading: `My Dearest ${recipient},`,
      letterPaperTone: 'ivory-cotton',
      reasonsDisplayStyle: 'rose-bouquet',
      loveLetterEffectMode: 'rose-petals',
      loveLetterGalleryStyle: 'polaroid-grid',
      songTitle: 'Our Favorite Love Song',
      songArtist: `${sender} & ${recipient}`,
      songArtworkUrl: DEFAULT_MEDIA_ASSETS.surpriseRosesImg,
      storyPages: [
        {
          id: 'sp1',
          chapterLabel: 'Chapter I',
          title: 'The Spark That Started Everything',
          body: 'I still remember the quiet nervous butterflies before our very first long conversation—and how effortless it felt minutes later.',
          imageUrl: DEFAULT_MEDIA_ASSETS.memoryCafeImg,
        },
        {
          id: 'sp2',
          chapterLabel: 'Chapter II',
          title: 'Starlit Talks & Shared Secrets',
          body: 'Somewhere between midnight playlists and whispered laughter, you became the person my heart reaches for first.',
          imageUrl: DEFAULT_MEDIA_ASSETS.memoryStargazingImg,
        },
        {
          id: 'sp3',
          chapterLabel: 'Chapter III',
          title: 'Today & Every Tomorrow',
          body: 'Every ordinary afternoon feels sacred simply because I get to walk through life beside you.',
          imageUrl: DEFAULT_MEDIA_ASSETS.memoryRoadtripImg,
        },
      ],
      places: [
        {
          id: 'pl1',
          name: 'Where We First Met',
          countryOrArea: 'Our Favorite Corner',
          date: 'Chapter One',
          description: 'The exact spot time slowed down and my heart recognized you.',
          imageUrl: DEFAULT_MEDIA_ASSETS.memoryCafeImg,
          lat: 19.076,
          lng: 72.877,
        },
        {
          id: 'pl2',
          name: 'Our Midnight Sky Overlook',
          countryOrArea: 'Under the Stars',
          date: 'Endless Talks',
          description: 'Hours felt like seconds watching city lights blur beside you.',
          imageUrl: DEFAULT_MEDIA_ASSETS.memoryStargazingImg,
          lat: 12.9716,
          lng: 77.5946,
        },
      ],
      dreams: [
        {
          id: 'dr1',
          title: 'Watch Sunrise Over Quiet Mountains',
          destination: 'Himalayan Ridge',
          timeframe: 'This Year',
          category: 'travel',
          description: 'Wrapped in one warm shawl with steaming coffee for two.',
          imageUrl: DEFAULT_MEDIA_ASSETS.memoryRoadtripImg,
          achieved: false,
        },
        {
          id: 'dr2',
          title: 'Build Our Cozy Sunday Rituals',
          destination: 'Home Together',
          timeframe: 'Forever',
          category: 'home',
          description: 'Slow playlists, handwritten notes on the fridge, and endless hugs.',
          imageUrl: DEFAULT_MEDIA_ASSETS.surpriseRosesImg,
          achieved: true,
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
    };
  }

  if (slug === 'marriage-anniversary') {
    const monograms = `${(sender[0] || 'M').toUpperCase()} & ${(recipient[0] || 'A').toUpperCase()}`;
    return {
      weddingDate: occasionDate,
      anniversaryNumber: 'Happy Anniversary',
      coupleMonogram: monograms,
      firstMeetingDate: 'Where It All Started',
      firstMeetingLocation: 'A Serendipitous Afternoon',
      firstMeetingStory:
        'Before wedding bands and shared homes, there was one quiet moment when our eyes met and everything quietly shifted into place.',
      journeyTimeline: [
        {
          id: 'jt1',
          date: 'Chapter 01',
          milestoneStage: 'First Meeting',
          title: 'The Day Our Paths Crossed',
          location: 'Corner Cafe',
          description: 'Neither of us knew that a simple hello was the first line of our forever story.',
          imageUrl: DEFAULT_MEDIA_ASSETS.memoryCafeImg,
        },
        {
          id: 'jt2',
          date: 'Chapter 02',
          milestoneStage: 'Falling In Love',
          title: 'Late Night Talks Under The Stars',
          location: 'Under Open Skies',
          description: 'We realized home was never an address—it was sitting beside one another.',
          imageUrl: DEFAULT_MEDIA_ASSETS.memoryStargazingImg,
        },
        {
          id: 'jt3',
          date: occasionDate,
          milestoneStage: 'Our Wedding Day',
          title: 'The Day We Said "I Do"',
          location: 'Surrounded By Love',
          description: 'Two families, timeless vows, and the beginning of our marriage.',
          imageUrl: DEFAULT_MEDIA_ASSETS.surpriseRosesImg,
        },
        {
          id: 'jt4',
          date: 'Present Day',
          milestoneStage: 'Growing Deeper',
          title: 'Still Choosing You Every Single Day',
          location: 'Our Home',
          description: 'Every season together has made our love steadier, warmer, and richer.',
          imageUrl: DEFAULT_MEDIA_ASSETS.memoryRoadtripImg,
        },
      ],
      futureTogetherTitle: 'Our Next Chapters Ahead',
      futureTogetherVision:
        'More quiet Sunday mornings, silver anniversaries, golden road trips, and growing gentler and prouder together with every passing decade.',
      anniversarySongTitle: 'Our Wedding Waltz',
      anniversarySongArtist: `${sender} & ${recipient}`,
      eternityClosingQuote: `Today, tomorrow, and through every anniversary yet to come — forever yours, ${sender}.`,
    };
  }

  if (slug === 'proposal') {
    return {
      mysteryHints: [
        `Step close, ${recipient}… I built a quiet corner of the night sky just for the two of us.`,
        'Every photograph, every late-night call, and every heartbeat brought me right here.',
        'Take a deep breath and unlock what my heart has waited so long to ask you.',
      ],
      ringBoxStyle: 'velvet-burgundy',
      proposalQuestion: `Will You Marry Me, ${recipient}?`,
      yesCelebrationTitle: 'You Said YES! 💍✨',
      yesCelebrationMessage: `Every star in tonight’s sky belongs to us, ${recipient}. Thank you for choosing forever with me—our greatest adventure begins right now.`,
      noGentleResponses: [
        'Take all the time you need—would you like to re-read our memories together first?',
        'My heart is patient for you. Whenever you’re ready, look at the stars beside me.',
        'I will always treasure you and honor your pace, today and always.',
      ],
      proposalCountdownIso: new Date(Date.now() + 3600000).toISOString(),
      proposalAnswered: null,
      proposalSongTitle: 'Under The Stars For Two',
      proposalSongArtist: `${sender} for ${recipient}`,
    };
  }

  return {};
}

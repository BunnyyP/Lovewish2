import {
  CanonicalOccasionSlug,
  CategoryItem,
  ExclusiveThemeType,
  OccasionSlug,
  ThemeType,
} from '../types';

export const CANONICAL_OCCASION_SLUGS: CanonicalOccasionSlug[] = [
  'birthday',
  'valentine',
  'marriage-anniversary',
  'proposal',
];

export const EXCLUSIVE_THEME_IDS: ExclusiveThemeType[] = [
  'celebration-experience',
  'eternal-love-letter',
  'our-forever-story',
  'the-big-question',
];

export interface CanonicalCategorySpec {
  id: string;
  slug: CanonicalOccasionSlug;
  name: string;
  themeId: ExclusiveThemeType;
  themeName: string;
  themeSubtitle: string;
  tagline: string;
  description: string;
  icon: string;
  defaultBasePrice: number;
  sortOrder: number;
  accentColor: string;
  paletteSwatches: [string, string, string];
  coverImagePath: string;
  features: string[];
}

export const CANONICAL_CATEGORY_SPECS: Record<CanonicalOccasionSlug, CanonicalCategorySpec> = {
  birthday: {
    id: 'cat_birthday',
    slug: 'birthday',
    name: 'Birthday Surprise',
    themeId: 'celebration-experience',
    themeName: 'Blossom & Celebration Experience',
    themeSubtitle: 'Cupid bow & blooming heart tree film unlocking an interactive cake, balloons & party',
    tagline: '4-act Cupid bow & blossom tree film + full interactive birthday party',
    description:
      'Draw the Cupid bow to strike a beating heart and bloom into a golden heart-shaped blossom tree—then step straight into an interactive celebration with a blow-out candle cake, wish balloons, gift box reveal, heartfelt letter, photo booth & treat vouchers.',
    icon: 'Cake',
    defaultBasePrice: 499,
    sortOrder: 1,
    accentColor: '#D4235C',
    paletteSwatches: ['#FFF6EE', '#D4235C', '#FFCF6A'],
    coverImagePath: '/assets/categories/birthday_celebration_cover.jpg',
    features: [
      '4-Act Cupid Bow, Rose Flood & Heart Blossom Tree Film',
      'Interactive 4-Flavor Cake & Microphone Candle Blowing',
      'Poppable Wish Balloons, Gift Box & Personal Birthday Letter',
      'Photo Gallery, Photo Booth Strips, Voice Note & Vouchers',
    ],
  },
  valentine: {
    id: 'cat_valentine',
    slug: 'valentine',
    name: "Valentine's Day Surprise",
    themeId: 'eternal-love-letter',
    themeName: 'Eternal Love Letter',
    themeSubtitle: '3D wax-sealed letter, interactive rose bouquet, story book & polaroids',
    tagline: 'Deep burgundy stationery, wax seal ritual & luxury love letter',
    description:
      'An editorial romantic keepsake featuring a 3D wax-sealed envelope, handwritten love letter, interactive flower bouquet, memory book, Polaroids, places & shared dreams.',
    icon: 'Heart',
    defaultBasePrice: 599,
    sortOrder: 2,
    accentColor: '#881337',
    paletteSwatches: ['#FAF6F0', '#881337', '#D4AF37'],
    coverImagePath: '/assets/categories/valentine_letter_cover.jpg',
    features: [
      '3D Wax-Sealed Envelope Opening',
      'Interactive Flower Bouquet & Love Notes',
      'Our Story Memory Book & Polaroid Gallery',
      'Our Places, Dreams & Vinyl Music Player',
    ],
  },
  'marriage-anniversary': {
    id: 'cat_marriage_anniv',
    slug: 'marriage-anniversary',
    name: 'Marriage Anniversary Surprise',
    themeId: 'our-forever-story',
    themeName: 'Our Forever Story',
    themeSubtitle: 'Gold wedding rings reveal, visual Our Journey timeline & heirloom album',
    tagline: 'Champagne gold memory book, rings reveal & visual timeline',
    description:
      'A refined editorial wedding memory book showcasing animated interlocking wedding rings, years-together counter, visual Our Journey timeline, heirloom album & vows.',
    icon: 'Gem',
    defaultBasePrice: 699,
    sortOrder: 3,
    accentColor: '#B8924A',
    paletteSwatches: ['#FAF7F2', '#1C1917', '#B8924A'],
    coverImagePath: '/assets/categories/anniversary_forever_cover.jpg',
    features: [
      'Animated Wedding Rings & Date Reveal',
      'Visual Our Journey Timeline & Milestones',
      'Heirloom Wedding Album & First Meeting Story',
      'Anniversary Letter, Music & Future Vision',
    ],
  },
  proposal: {
    id: 'cat_proposal',
    slug: 'proposal',
    name: 'Proposal Surprise',
    themeId: 'the-big-question',
    themeName: 'The Big Question',
    themeSubtitle: 'Cinematic midnight story, ring reveal & Will You Marry Me climax',
    tagline: 'Midnight rose-gold cinema, ring reveal & interactive proposal',
    description:
      'A breathtaking chapter-by-chapter proposal journey unfolding mystery whispers, a velvet gift box engagement ring reveal, heartfelt letter & an interactive Yes/No climax.',
    icon: 'Crown',
    defaultBasePrice: 799,
    sortOrder: 4,
    accentColor: '#E09F98',
    paletteSwatches: ['#0B1021', '#2A0A18', '#F2D29B'],
    coverImagePath: '/assets/categories/proposal_question_cover.jpg',
    features: [
      'Cinematic Intro & Mystery Message Reveal',
      'Velvet Box Engagement Ring Animation',
      'Special Memories & Romantic Countdown',
      'Interactive "Will You Marry Me?" Finale',
    ],
  },
};

export const CANONICAL_CATEGORIES_LIST: CanonicalCategorySpec[] = CANONICAL_OCCASION_SLUGS.map(
  (slug) => CANONICAL_CATEGORY_SPECS[slug]
);

export function isCanonicalOccasionSlug(slug: unknown): slug is CanonicalOccasionSlug {
  return (
    typeof slug === 'string' &&
    (CANONICAL_OCCASION_SLUGS as readonly string[]).includes(slug)
  );
}

export function isExclusiveTheme(theme: unknown): theme is ExclusiveThemeType {
  return (
    typeof theme === 'string' &&
    (EXCLUSIVE_THEME_IDS as readonly string[]).includes(theme)
  );
}

export function getLockedThemeForCategory(slug?: OccasionSlug | string): ExclusiveThemeType {
  if (isCanonicalOccasionSlug(slug)) {
    return CANONICAL_CATEGORY_SPECS[slug].themeId;
  }
  return 'eternal-love-letter';
}

export function getCanonicalSpec(slug?: OccasionSlug | string): CanonicalCategorySpec {
  if (isCanonicalOccasionSlug(slug)) {
    return CANONICAL_CATEGORY_SPECS[slug];
  }
  return CANONICAL_CATEGORY_SPECS.valentine;
}

export function filterAndNormalizeCanonicalCategories(rawCategories: CategoryItem[]): CategoryItem[] {
  const bySlug = new Map<string, CategoryItem>();
  for (const cat of rawCategories || []) {
    if (isCanonicalOccasionSlug(cat.slug)) {
      bySlug.set(cat.slug, cat);
    }
  }

  return CANONICAL_OCCASION_SLUGS.map((slug) => {
    const spec = CANONICAL_CATEGORY_SPECS[slug];
    const existing = bySlug.get(slug);
    if (existing) {
      return {
        ...existing,
        slug,
        defaultTheme: spec.themeId as ThemeType,
        sortOrder: existing.sortOrder || spec.sortOrder,
        features:
          Array.isArray(existing.features) && existing.features.length > 0
            ? existing.features
            : spec.features,
      };
    }
    return {
      id: spec.id,
      slug: spec.slug,
      name: spec.name,
      tagline: spec.tagline,
      description: spec.description,
      icon: spec.icon,
      basePrice: spec.defaultBasePrice,
      defaultTheme: spec.themeId,
      isActive: true,
      sortOrder: spec.sortOrder,
      features: spec.features,
      updatedAt: new Date().toISOString(),
    };
  })
    .filter((c) => c.isActive)
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
}

export type CanonicalOccasionSlug =
  | 'birthday'
  | 'valentine'
  | 'marriage-anniversary'
  | 'proposal';

export type LegacyOccasionSlug =
  | 'love-anniversary'
  | 'special-occasion';

export type OccasionSlug = CanonicalOccasionSlug | LegacyOccasionSlug;

export interface PolaroidPhoto {
  id: string;
  url: string;
  caption: string;
  date?: string;
  location?: string;
  noteOnBack?: string;
}

export interface LoveReason {
  id: string;
  title: string;
  message: string;
  icon?: string;
}

export interface LoveCoupon {
  id: string;
  title: string;
  description: string;
  icon: string;
  redeemed: boolean;
  redeemedDate?: string;
  code: string;
}

export type LegacyThemeType =
  | 'rose'
  | 'couple-love'
  | 'celestial-stardust'
  | 'surprise'
  | 'midnight'
  | 'sensual-passion'
  | 'sunset'
  | 'crimson'
  | 'emerald'
  | 'sakura'
  | 'lavender'
  | 'candyland'
  | 'vintage'
  | 'peach';

export type ExclusiveThemeType =
  | 'celebration-experience'
  | 'eternal-love-letter'
  | 'our-forever-story'
  | 'the-big-question';

export type WorldThemeType =
  | ExclusiveThemeType
  | 'midnight-rose'
  | 'royal-romance'
  | 'golden-hour'
  | 'lavender-galaxy'
  | 'ocean-dream'
  | 'vintage-love'
  | 'cherry-blossom'
  | 'dreamy-aurora'
  | 'eternal-white'
  | 'red-velvet'
  | 'starlight-romance'
  | 'paris-love'
  | 'moonlight-garden'
  | 'pink-paradise'
  | 'cinematic-memories';

export type ThemeType = ExclusiveThemeType | LegacyThemeType | WorldThemeType;

export type OverlayId =
  | 'floating-3d-hearts'
  | 'falling-rose-petals'
  | 'floating-flowers'
  | 'golden-dust'
  | 'fairy-dust'
  | 'sparkling-stars'
  | 'fireflies'
  | 'glowing-particles'
  | 'floating-balloons'
  | 'confetti-rain'
  | 'snowfall'
  | 'romantic-bokeh'
  | 'aurora-glow'
  | 'cinematic-film-grain'
  | 'light-leaks'
  | 'soft-lens-flare'
  | 'heartbeat-glow'
  | 'fireworks'
  | 'shooting-stars'
  | 'floating-memory-photos';

export interface OverlayLayerConfig {
  id: OverlayId;
  enabled: boolean;
  intensity: number; // 0.1 - 1.0
  speed: number; // 0.2 - 2.0
  opacity: number; // 0.1 - 1.0
  density: number; // 0.2 - 1.5
  size: number; // 0.5 - 2.0
}

export type EntranceStyle =
  | 'classic-wax-seal'
  | 'floral-ribbon'
  | 'royal-gold-envelope'
  | 'velvet-box'
  | 'floating-letter';

export type PhotoPresentationMode =
  | 'polaroid-clothesline'
  | 'carousel-3d'
  | 'scrapbook-album'
  | 'masonry-grid'
  | 'ken-burns-slideshow'
  | 'floating-bubbles'
  | 'flip-gallery'
  | 'story-chapters'
  | 'photo-booth';

export type LetterFontStyle = 'handwriting' | 'casual' | 'sacramento' | 'cormorant' | 'serif';

export type AmbientSoundType = 'none' | 'soft-rain' | 'warm-fireplace' | 'ocean-waves' | 'wind-chimes';

export type ExperienceSectionId =
  | 'hero-letter'
  | 'live-countdown'
  | 'voice-note'
  | 'storybook-flip'
  | 'love-timeline'
  | 'interactive-cake'
  | 'three-d-heart'
  | 'photo-memories'
  | 'scratch-reveal'
  | 'foggy-reveal'
  | 'love-jar'
  | 'mini-quiz'
  | 'spin-wheel'
  | 'proposal-question'
  | 'wish-balloons'
  | 'love-coupons'
  | 'gift-reveal';

export interface TimelineMemoryItem {
  id: string;
  date: string;
  title: string;
  description: string;
  location?: string;
  imageUrl?: string;
}

export interface QuizQuestionItem {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  sweetNote: string;
}

export interface SpinWheelOption {
  id: string;
  label: string;
  emoji: string;
  rewardNote: string;
}

export interface StoryPageItem {
  id: string;
  chapterLabel: string;
  title: string;
  body: string;
  imageUrl?: string;
}

export interface MemoryPlaceItem {
  id: string;
  name: string;
  countryOrArea?: string;
  date?: string;
  description: string;
  imageUrl?: string;
  lat: number;
  lng: number;
}

export interface FutureDreamItem {
  id: string;
  title: string;
  destination?: string;
  timeframe?: string;
  category?: 'travel' | 'milestone' | 'home' | 'adventure' | 'promise';
  description: string;
  imageUrl?: string;
  achieved?: boolean;
}

export type ReasonsDisplayStyle =
  | 'rose-bouquet'
  | 'wildflower-blossoms'
  | 'glowing-hearts'
  | 'sequential-cards';

export type LoveLetterEffectMode =
  | 'rose-petals'
  | 'floating-hearts'
  | 'golden-sparkles'
  | 'romantic-mix'
  | 'minimal';

export type LoveLetterGalleryStyle =
  | 'polaroid-grid'
  | 'stacked-cards'
  | 'editorial-filmstrip';

export interface LoveLetterSectionToggles {
  letter?: boolean;
  reasons?: boolean;
  story?: boolean;
  photos?: boolean;
  dateCounter?: boolean;
  places?: boolean;
  dreams?: boolean;
  song?: boolean;
  finale?: boolean;
}

export interface ExperienceEngineConfig {
  entranceStyle?: EntranceStyle;
  photoMode?: PhotoPresentationMode;
  letterFontStyle?: LetterFontStyle;
  letterTypewriterEnabled?: boolean;
  overlays?: OverlayLayerConfig[];
  sectionOrder?: ExperienceSectionId[];
  enabledSections?: Partial<Record<ExperienceSectionId, boolean>>;
  // Interactive Module Data
  countdownTargetIso?: string;
  countdownLabel?: string;
  countdownLockUntilTarget?: boolean;
  timelineEvents?: TimelineMemoryItem[];
  storyPages?: StoryPageItem[];
  scratchCardTitle?: string;
  scratchCardSecret?: string;
  foggyPrompt?: string;
  foggyRevealImageUrl?: string;
  foggyRevealMessage?: string;
  proposalQuestion?: string;
  proposalYesMessage?: string;
  proposalNoLabels?: string[];
  quizTitle?: string;
  quizQuestions?: QuizQuestionItem[];
  spinWheelTitle?: string;
  spinWheelOptions?: SpinWheelOption[];
  wishBalloonPrompts?: string[];
  threeDMode?: 'crystal-heart' | 'starlight-globe' | 'none';
  threeDHeartDedication?: string;
  // Photo Booth
  photoBoothStrips?: Array<{ id: string; url: string; caption: string; createdAt: string }>;
  // Voice Note & Ambient Audio
  voiceNoteUrl?: string;
  voiceNoteName?: string;
  voiceNoteDurationSec?: number;
  voiceNoteTitle?: string;
  ambientSoundType?: AmbientSoundType;
  ambientSoundVolume?: number; // 0 to 1
  audioFadeTransitions?: boolean;
  soundReactiveGlow?: boolean;
  // Eternal Love Letter Theme Modules
  loveLetterSubtitle?: string;
  letterHeading?: string;
  letterPaperTone?: 'ivory-cotton' | 'warm-parchment' | 'aged-vellum';
  reasonsDisplayStyle?: ReasonsDisplayStyle;
  places?: MemoryPlaceItem[];
  dreams?: FutureDreamItem[];
  songTitle?: string;
  songArtist?: string;
  songArtworkUrl?: string;
  loveLetterEffectMode?: LoveLetterEffectMode;
  loveLetterGalleryStyle?: LoveLetterGalleryStyle;
  loveLetterEnabledSections?: LoveLetterSectionToggles;
  // Theme 1: Birthday Surprise — The Celebration Experience
  cakeFlavor?:
    | 'strawberry-cream'
    | 'confetti-vanilla'
    | 'chocolate-fudge'
    | 'blueberry-pastel'
    | 'belgian-chocolate'
    | 'vanilla-confetti'
    | 'red-velvet';
  candleCount?: number;
  birthdayCountdownIso?: string;
  birthdayAgeOrMilestone?: string;
  birthdayWishMessage?: string;
  giftBoxSurpriseNote?: string;
  wishBalloonMessages?: string[];
  fireworksColorScheme?: 'pastel-party' | 'gold-berry' | 'rainbow-pop';
  // Theme 3: Marriage Anniversary Surprise — Our Forever Story
  weddingDate?: string;
  anniversaryNumber?: string;
  coupleMonogram?: string;
  firstMeetingStory?: string;
  firstMeetingDate?: string;
  firstMeetingLocation?: string;
  journeyTimeline?: Array<{
    id: string;
    date: string;
    milestoneStage: string;
    title: string;
    location?: string;
    description: string;
    imageUrl?: string;
  }>;
  futureTogetherTitle?: string;
  futureTogetherVision?: string;
  anniversarySongTitle?: string;
  anniversarySongArtist?: string;
  eternityClosingQuote?: string;
  // Theme 4: Proposal Surprise — The Big Question
  mysteryHints?: string[];
  ringBoxStyle?: 'velvet-burgundy' | 'midnight-sapphire' | 'champagne-gold';
  yesCelebrationTitle?: string;
  yesCelebrationMessage?: string;
  noGentleResponses?: string[];
  proposalCountdownIso?: string;
  proposalAnswered?: 'yes' | 'thinking' | null;
  proposalAnsweredAt?: string;
  proposalSongTitle?: string;
  proposalSongArtist?: string;
  // 3D Living Love Book (Shared Across All 4 Categories)
  loveBookEnabled?: boolean;
  loveBookCoverSubtitle?: string;
  loveBookClosingNote?: string;
  // Ultimate Cinematic Visual & Interactive Animation Engine (Shared Across All 4 Categories)
  cinematicBackdropEnabled?: boolean;
  cinematicVideoUrl?: string;
  cinematicTypographyStyle?: 'calligraphy' | 'gradient-sweep' | 'particle-assemble' | 'wave' | 'cinematic';
  interactiveSymbolsEnabled?: boolean;
  touchTrailsEnabled?: boolean;
}

export interface MediaLibraryItem {
  id: string;
  name: string;
  type: 'audio' | 'video' | 'image';
  mimeType?: string;
  url: string;
  size?: number;
  uploadedAt: string;
  storageProvider?: 'firebase' | 'firestore' | 'server' | 'local';
}

export interface SurpriseConfig {
  // Occasion Engine Metadata
  occasionCategory?: OccasionSlug;
  occasionTitle?: string;
  occasionBadge?: string;
  occasionHeadlinePrefix?: string;
  occasionSubheadline?: string;
  occasionButtonLabel?: string;
  occasionCeremonyTitle?: string;
  occasionCeremonySubtitle?: string;
  occasionBannerText?: string;
  occasionVoucherLabel?: string;
  occasionVowLabel?: string;
  occasionFooterQuote?: string;
  showCakeSection?: boolean;

  siteLockEnabled?: boolean;
  siteLockPassword?: string;
  recipientName: string;
  recipientNickname: string;
  senderName: string;
  birthdayDate: string; // YYYY-MM-DD (Occasion date)
  relationshipStartDate?: string; // YYYY-MM-DD
  customizationPassword?: string;
  theme: ThemeType;
  viewMode?: 'storybook' | 'scroll';
  loveLetterTitle: string;
  loveLetterBody: string;
  secretWishPrompt: string;
  finaleMessageTitle: string;
  finaleMessageBody: string;
  finalePromise: string;
  polaroids: PolaroidPhoto[];
  reasons: LoveReason[];
  coupons: LoveCoupon[];

  // Background Music Configuration (Main Website)
  bgMusicEnabled: boolean;
  bgMusicAutoPlay?: boolean;
  musicType?: 'synth' | 'youtube' | 'upload' | 'url' | 'none';
  musicYoutubeUrl?: string;
  musicAudioUrl?: string;
  musicAudioName?: string;
  bgMusicStartTime?: number;
  bgMusicEndTime?: number;
  bgMusicDuration?: number;
  bgMusicLoop?: boolean;

  // Intro Music Configuration (Envelope Opening)
  introMusicEnabled?: boolean;
  introMusicType?: 'happy_birthday_chime' | 'upload' | 'youtube' | 'url' | 'none';
  introMusicStartTime?: number;
  introMusicEndTime?: number;
  introMusicDuration?: number;
  introMusicAutoPlayDelay?: number;
  introMusicAutoMute?: boolean;
  introMusicAudioUrl?: string;
  introMusicAudioName?: string;
  introMusicYoutubeUrl?: string;

  // Celebration Video
  celebrationVideoType?: 'default' | 'upload' | 'youtube' | 'drive' | 'url';
  celebrationVideoUrl?: string;
  celebrationVideoName?: string;
  celebrationVideoAutoplay?: boolean;
  celebrationVideoDuration?: number;

  // Surprise Gift Box Media (Photo or Video on Opening Gift Box)
  surpriseBoxMediaType?: 'none' | 'image' | 'video' | 'youtube' | 'drive';
  surpriseBoxMediaUrl?: string;
  surpriseBoxMediaName?: string;
  surpriseBoxMediaCaption?: string;
  surpriseBoxYoutubeUrl?: string;
  surpriseBoxAutoplayVideo?: boolean;

  // Media Library / Vault
  mediaLibrary?: MediaLibraryItem[];

  // User Sealed Wish & Activity Tracking
  sealedWish?: string;
  sealedWishDate?: string;
  sealedWishesHistory?: Array<{ id: string; wish: string; date: string }>;
  savedWishesHistory?: Array<{ id: string; wish: string; date: string }>;

  // Premium Romantic Experience Engine Configuration
  experience?: ExperienceEngineConfig;

  // Monotonic server-incremented save counter to prevent stale cloud overwrites
  customizationVersion?: number;
}

// Backwards-compatible alias for all preserved components
export type BirthdayConfig = SurpriseConfig;

// ============================================================
// SAAS PLATFORM DOMAIN ENTITIES
// ============================================================

export type UserRole = 'customer' | 'super_admin';
export type AccountStatus = 'pending' | 'active' | 'suspended' | 'deactivated';

export interface PendingUidMigration {
  oldUid: string;
  newUid: string;
  verifiedEmail: string;
  requestedAt: string;
  source: 'setup' | 'exchange' | 'link' | 'admin_merge';
  firestoreVerified?: boolean;
  lastError?: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  fullName: string;
  mobile?: string;
  role: UserRole;
  status: AccountStatus;
  linkedFromUids?: string[];
  linkedAt?: string;
  firebaseLinked?: boolean;
  hasPasswordHash?: boolean;
  hasSyntheticEmail?: boolean;
  pendingUidMigration?: PendingUidMigration;
  createdAt: string;
  updatedAt: string;
}

export interface DuplicateCustomerSummary {
  uid: string;
  email: string;
  fullName: string;
  mobile?: string;
  status: AccountStatus;
  isLegacyGuestUid: boolean;
  firebaseLinked: boolean;
  hasPasswordHash: boolean;
  linkedFromUids: string[];
  ordersCount: number;
  paymentsCount: number;
  projectsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DuplicateEmailGroup {
  normalizedEmail: string;
  accounts: DuplicateCustomerSummary[];
}

export interface CategoryItem {
  id: string;
  slug: OccasionSlug;
  name: string;
  tagline: string;
  description: string;
  icon: string;
  basePrice: number;
  defaultTheme: ThemeType;
  isActive: boolean;
  sortOrder: number;
  features: string[];
  updatedAt: string;
}

export interface PackagePlan {
  id: string;
  categoryId?: string; // Optional scope; empty/null means available across categories
  name: string;
  description: string;
  price: number;
  maxPhotos: number;
  maxVideos: number;
  customAudio: boolean;
  validityDays: number;
  isActive: boolean;
  isPopular: boolean;
  features: string[];
  // Super Admin Experience Governance (optional so older plans stay valid)
  allowedThemes?: ThemeType[];
  maxOverlays?: number;
  enable3DScenes?: boolean;
  enableVoiceNotes?: boolean;
  enablePhotoBooth?: boolean;
  enableAllInteractiveModules?: boolean;
  updatedAt: string;
}

export type OrderStatus =
  | 'pending_payment'
  | 'payment_submitted'
  | 'approved'
  | 'rejected'
  | 'cancelled';

export type PaymentStatus =
  | 'pending'
  | 'submitted'
  | 'paid'
  | 'verified'
  | 'rejected'
  | 'refunded';

export interface OrderRecord {
  id: string;
  orderCode: string;
  customerUid: string;
  customerName: string;
  customerMobile: string;
  customerEmail?: string;
  partnerName: string;
  categoryId: string;
  categorySlug: OccasionSlug;
  categoryName: string;
  packageId: string;
  packageName: string;
  occasionDate?: string;
  relationshipNote?: string;
  amount: number;
  currency: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  projectId?: string;
  isGuestOrder?: boolean;
  orderAccessToken?: string;
  orderAccessTokenHash?: string;
  orderAccessTokenExpiresAt?: string;
  linkedFromUid?: string;
  createdAt: string;
  updatedAt: string;
}

export type CloudSyncStatus = 'synced' | 'pending' | 'local_only' | 'failed';

export interface PaymentRecord {
  id: string;
  orderId: string;
  orderCode: string;
  customerUid: string;
  customerName?: string;
  customerMobile?: string;
  amount: number;
  method: 'upi';
  upiId?: string;
  utrNumber?: string;
  screenshotUrl?: string;
  status: PaymentStatus;
  adminNote?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  setupToken?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EncryptedSurprisePayload {
  version: 1;
  alg: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
}

export interface SurpriseProject {
  id: string;
  shareId: string;
  ownerUid: string;
  orderId: string;
  categoryId: string;
  categorySlug: OccasionSlug;
  title: string;
  isPublic: boolean;
  isActive: boolean;
  hasCustomizationPassword?: boolean;
  hasSiteLockPassword?: boolean;
  lockedPayload?: EncryptedSurprisePayload;
  config: SurpriseConfig;
  viewCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformSettings {
  brandName: string;
  tagline: string;
  upiId: string;
  upiQrUrl?: string;
  upiMerchantName?: string;
  paymentInstructions?: string;
  supportEmail: string;
  supportPhone: string;
  whatsappNumber: string;
  heroBannerTitle: string;
  heroBannerSubtitle: string;
  disabledThemes?: ThemeType[];
  enableNewExperienceEngine?: boolean;
  updatedAt: string;
}

export interface ActivityLog {
  id: string;
  actorUid: string;
  actorEmail?: string;
  actorRole: string;
  action: string;
  targetType?: string;
  targetId?: string;
  details?: string;
  createdAt: string;
}

export interface AuthSessionUser {
  uid: string;
  email: string;
  fullName: string;
  mobile?: string;
  role: UserRole;
  status: AccountStatus;
  hasSyntheticEmail?: boolean;
  firebaseLinked?: boolean;
}

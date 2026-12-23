import { useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  Heart,
  Check,
  ArrowRight,
  ChevronDown,
  Mail,
  Phone,
  MessageCircle,
  ShieldCheck,
  Play,
  Music,
  Camera,
  Gift,
  Lock,
  AlertCircle,
  RefreshCw,
  PencilLine,
  Share2,
  EyeOff,
  CreditCard,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { PublicNavbar } from '../components/PublicNavbar';
import { OccasionLivePreview } from '../components/OccasionLivePreview';
import { usePlatform } from '../context/PlatformContext';
import type { EntitledProjectSummary } from '../services/apiClient';
import { DEFAULT_MEDIA_ASSETS, getCategoryCoverImage } from '../utils/defaultAssets';
import { getCanonicalSpec } from '../utils/catalogLock';
import { navigateTo } from '../utils/router';

const HERO_VIDEO_WORLDS = [
  {
    slug: 'birthday',
    label: 'Birthday',
    title: 'Blossom & Celebration',
    videoSrc: '/videos/birthday-celebration.mp4',
  },
  {
    slug: 'valentine',
    label: 'Valentine',
    title: 'Eternal Love Letter',
    videoSrc: '/videos/valentine-romance.mp4',
  },
  {
    slug: 'marriage-anniversary',
    label: 'Anniversary',
    title: 'Our Forever Story',
    videoSrc: '/videos/anniversary-forever.mp4',
  },
  {
    slug: 'proposal',
    label: 'Proposal',
    title: 'The Big Question',
    videoSrc: '/videos/proposal-starlight.mp4',
  },
] as const;

const OCCASION_CARD_META: Record<
  string,
  {
    shortTitle: string;
    shortDesc: string;
    accentText: string;
    accentBorder: string;
    buttonClass: string;
    fallbackBg: string;
  }
> = {
  birthday: {
    shortTitle: 'Birthday Surprise',
    shortDesc: 'Cupid bow reveal, interactive cake candles, balloons, gift box and photo booth.',
    accentText: 'text-[#A80F43]',
    accentBorder: 'border-rose-200 hover:border-[#D4235C]/60',
    buttonClass: 'bg-[#A80F43] hover:bg-[#8E0C38] text-white',
    fallbackBg: 'from-[#4A0E24] via-[#7A183B] to-[#C84A69]',
  },
  valentine: {
    shortTitle: "Valentine's Day",
    shortDesc: 'Wax-sealed envelope, love letter, bouquet, story book and Polaroid memories.',
    accentText: 'text-[#881337]',
    accentBorder: 'border-rose-200 hover:border-[#881337]/60',
    buttonClass: 'bg-[#881337] hover:bg-[#6D0F2C] text-white',
    fallbackBg: 'from-[#3B091A] via-[#6B122E] to-[#9F1D45]',
  },
  'marriage-anniversary': {
    shortTitle: 'Marriage Anniversary',
    shortDesc: 'Gold wedding rings reveal, years counter, journey timeline and heirloom album.',
    accentText: 'text-[#7C5C20]',
    accentBorder: 'border-amber-200/90 hover:border-[#B8924A]',
    buttonClass: 'bg-[#2D2318] hover:bg-[#423322] text-[#F5DEA0]',
    fallbackBg: 'from-[#2A2015] via-[#4D3B23] to-[#8F6E32]',
  },
  proposal: {
    shortTitle: 'Proposal Surprise',
    shortDesc: 'Starlit whispers, velvet ring box reveal, memories and interactive question.',
    accentText: 'text-[#312E81]',
    accentBorder: 'border-indigo-200/90 hover:border-[#4F46E5]/60',
    buttonClass: 'bg-[#121038] hover:bg-[#1E1B52] text-[#F2D29B]',
    fallbackBg: 'from-[#090822] via-[#1C164A] to-[#3B2668]',
  },
};

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Choose Occasion',
    description:
      'Pick Birthday Surprise, Valentine’s Day, Marriage Anniversary, or Proposal Surprise and preview its theme live.',
    icon: Gift,
  },
  {
    step: '02',
    title: 'Personalize Your Surprise',
    description:
      'Complete your order and add names, heartfelt messages, photos, voice notes, and music in your studio workspace.',
    icon: PencilLine,
  },
  {
    step: '03',
    title: 'Share Your Surprise',
    description:
      'Publish and send your generated private link. Your loved one opens it directly in any browser without logging in.',
    icon: Share2,
  },
];

const TRUST_ITEMS = [
  {
    icon: UserCheck,
    title: 'No recipient login needed',
    description:
      'Your partner opens your generated private link (/s/...) directly on phone or desktop with no app install or account required.',
  },
  {
    icon: EyeOff,
    title: 'Private links & optional passcode',
    description:
      'Published links are marked non-indexable for search engines. You can add a passcode lock, pause sharing, or regenerate the link from your dashboard.',
  },
  {
    icon: Lock,
    title: 'How photos & messages are used',
    description:
      'Your uploaded photos, audio, videos, and messages are stored on Google Firebase strictly to render your surprise. We do not sell or share them with advertisers.',
  },
  {
    icon: CreditCard,
    title: 'Simple order & UPI verification',
    description:
      'Orders are paid once in INR using the LoveWish UPI QR code. Our team manually checks your UTR reference or payment screenshot to activate your studio.',
  },
  {
    icon: Trash2,
    title: 'Delete media or request removal',
    description:
      'Remove uploaded files or pause your link anytime from your dashboard. Email our support team for full account or order record deletion requests.',
  },
];

const FAQS = [
  {
    q: 'Does my partner need an account or app to view the surprise?',
    a: 'No. Every published surprise generates one private link (such as /s/your-code). Your recipient simply opens it in any mobile or desktop browser—no login or download required.',
  },
  {
    q: 'How are my personal photos, voice notes, and messages used?',
    a: 'They are stored securely using Google Firebase strictly to build and display your personalized surprise. We do not sell or trade personal data or uploaded media to third parties.',
  },
  {
    q: 'Can I keep my surprise link private or lock it?',
    a: 'Yes. Surprise pages are marked non-indexable for search engines. Inside your dashboard, you can also enable a passcode lock, pause the link, or generate a new share link anytime.',
  },
  {
    q: 'How does the order and payment process work?',
    a: 'Choose your occasion and package, submit your order details, and pay once via the UPI QR code shown at checkout. After submitting your UTR reference or payment screenshot, our team manually verifies it and unlocks your private studio access.',
  },
  {
    q: 'Can I preview each theme before placing an order?',
    a: 'Yes. Tap any occasion card image or the Featured Themes preview links to try the interactive visuals, scenes, and audio live—then tap Customize Your Surprise to place your order.',
  },
];

export function LandingPage() {
  const {
    categories,
    packages,
    settings,
    bootstrapLoading,
    bootstrapError,
    refreshBootstrap,
    customerUser,
    customerEntitlements,
  } = usePlatform();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [activeHeroWorld, setActiveHeroWorld] = useState<number>(0);
  const [retryingCatalog, setRetryingCatalog] = useState(false);
  const [failedCovers, setFailedCovers] = useState<Record<string, boolean>>({});
  const [projectPicker, setProjectPicker] = useState<{
    label: string;
    projects: EntitledProjectSummary[];
    orderNewUrl: string;
  } | null>(null);
  const reducedMotion = useReducedMotion();

  const getApprovedProjectsForCategory = (categorySlug?: string, categoryId?: string): EntitledProjectSummary[] => {
    if (!customerUser || !customerEntitlements?.approvedProjects?.length) return [];
    const normSlug = String(categorySlug || '').trim().toLowerCase();
    const normId = String(categoryId || '').trim();
    return customerEntitlements.approvedProjects.filter(
      (p) =>
        (normSlug && String(p.categorySlug || '').trim().toLowerCase() === normSlug) ||
        (normId && String(p.categoryId || '').trim() === normId)
    );
  };

  const getPendingOrderForCategory = (categorySlug?: string, categoryId?: string) => {
    if (!customerUser || !customerEntitlements?.pendingOrders?.length) return null;
    const normSlug = String(categorySlug || '').trim().toLowerCase();
    const normId = String(categoryId || '').trim();
    return (
      customerEntitlements.pendingOrders.find(
        (o) =>
          (normSlug && String(o.categorySlug || '').trim().toLowerCase() === normSlug) ||
          (normId && String(o.categoryId || '').trim() === normId)
      ) || null
    );
  };

  const handleCustomizeCategory = (
    cat: { id: string; slug: string; name: string },
    fallbackOrderUrl: string
  ) => {
    const owned = getApprovedProjectsForCategory(cat.slug, cat.id);
    if (owned.length === 1) {
      navigateTo(`/customize/${encodeURIComponent(owned[0].id)}`);
      return;
    }
    if (owned.length > 1) {
      setProjectPicker({
        label: cat.name,
        projects: owned,
        orderNewUrl: fallbackOrderUrl,
      });
      return;
    }
    const pendingOrder = getPendingOrderForCategory(cat.slug, cat.id);
    if (pendingOrder) {
      navigateTo(`/pay/${encodeURIComponent(pendingOrder.id)}`);
      return;
    }
    navigateTo(fallbackOrderUrl);
  };

  const handleSelectPackage = (pkg: { id: string; name: string; categoryId?: string }) => {
    const fallbackOrderUrl = `/order?package=${encodeURIComponent(pkg.id)}`;
    if (customerUser && customerEntitlements?.approvedProjects?.length) {
      const matchedByPkg = customerEntitlements.approvedProjects.filter(
        (p) => p.packageId === pkg.id && (!pkg.categoryId || p.categoryId === pkg.categoryId)
      );
      if (matchedByPkg.length === 1) {
        navigateTo(`/customize/${encodeURIComponent(matchedByPkg[0].id)}`);
        return;
      }
      if (matchedByPkg.length > 1) {
        setProjectPicker({
          label: pkg.name,
          projects: matchedByPkg,
          orderNewUrl: fallbackOrderUrl,
        });
        return;
      }
    }
    navigateTo(fallbackOrderUrl);
  };

  const handleRetryCatalog = async () => {
    if (retryingCatalog) return;
    setRetryingCatalog(true);
    try {
      await refreshBootstrap();
    } finally {
      setRetryingCatalog(false);
    }
  };

  const brandName = settings?.brandName || 'LoveWish';
  const supportEmail = settings?.supportEmail || 'support@lovewish.in';
  const supportPhone = settings?.supportPhone || '+91 98765 43210';
  const rawWhatsappDigits = (settings?.whatsappNumber || '').replace(/[^\d]/g, '');
  const whatsappDigits =
    !rawWhatsappDigits || rawWhatsappDigits === '919876543210'
      ? '917753908364'
      : rawWhatsappDigits;

  const heroTitle =
    settings?.heroBannerTitle || 'Personalized digital surprises for life’s biggest moments';
  const heroSubtitle =
    settings?.heroBannerSubtitle ||
    'Pick an occasion, add your photos, letter, and music, then share one private link—no login needed for your loved one.';

  const currentHeroWorld = HERO_VIDEO_WORLDS[activeHeroWorld] || HERO_VIDEO_WORLDS[0];

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#FCF7F4] text-[#261119] font-dm-sans antialiased overflow-x-clip">
      <PublicNavbar />

      <main>
        {/* 1. COMPACT, CONVERSION-FOCUSED HERO SECTION */}
        <section id="home" className="relative overflow-hidden border-b border-rose-950/25 bg-[#14060C] text-white">
          {!reducedMotion ? (
            <video
              key={currentHeroWorld.videoSrc}
              src={currentHeroWorld.videoSrc}
              poster={DEFAULT_MEDIA_ASSETS.heroLoveWishImg}
              autoPlay
              loop
              muted
              playsInline
              preload="metadata"
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover opacity-50 scale-[1.03] transition-opacity duration-700"
            />
          ) : (
            <img
              src={DEFAULT_MEDIA_ASSETS.heroLoveWishImg}
              alt=""
              aria-hidden="true"
              decoding="async"
              fetchPriority="high"
              className="absolute inset-0 w-full h-full object-cover opacity-40"
            />
          )}

          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-[#14060C]/86 via-[#1C0811]/74 to-[#14060C]/92"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(circle_at_22%_28%,rgba(225,29,72,0.20),transparent_55%),radial-gradient(circle_at_82%_70%,rgba(245,158,11,0.14),transparent_50%)]"
          />

          <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-7 sm:py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch">
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 flex flex-col justify-center space-y-4 sm:space-y-5 min-w-0"
            >
              <h1 className="font-fraunces text-[clamp(1.85rem,5.2vw,3.15rem)] font-bold tracking-tight leading-[1.09] text-balance lw-hero-gradient-text">
                {heroTitle}
              </h1>

              <p className="text-sm sm:text-base text-rose-100/90 leading-relaxed max-w-xl">
                {heroSubtitle}
              </p>

              {/* Clear 3-step summary */}
              <div
                className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm font-medium text-amber-200/95"
                aria-label="How LoveWish works in three steps"
              >
                <span>Choose Occasion</span>
                <ArrowRight className="w-3.5 h-3.5 text-amber-300/75 shrink-0" aria-hidden="true" />
                <span>Personalize</span>
                <ArrowRight className="w-3.5 h-3.5 text-amber-300/75 shrink-0" aria-hidden="true" />
                <span>Share</span>
              </div>

              {/* Primary + Secondary CTA visible immediately above the fold */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => navigateTo('/order')}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-rose-600 via-rose-600 to-amber-600 hover:from-rose-500 hover:to-amber-500 text-white text-sm font-semibold shadow-lg shadow-rose-950/50 transition-all duration-200 cursor-pointer whitespace-nowrap min-h-[46px]"
                >
                  <span>Create Your Surprise</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('categories')}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-white/25 bg-white/10 hover:bg-white/18 backdrop-blur-md text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap min-h-[44px]"
                >
                  <Play className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
                  <span>Explore All Themes</span>
                </button>
              </div>
            </motion.div>

            {/* Right Column: Non-overflowing live video switcher stage */}
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 flex min-w-0"
            >
              <div className="relative rounded-2xl overflow-hidden border border-white/15 bg-[#1B0A12]/80 backdrop-blur-xl shadow-2xl flex flex-col w-full">
                {/* 4-column fixed grid — zero horizontal scrolling on narrow phones */}
                <div className="p-2 sm:p-2.5 border-b border-white/10 grid grid-cols-4 gap-1">
                  {HERO_VIDEO_WORLDS.map((world, index) => {
                    const active = index === activeHeroWorld;
                    return (
                      <button
                        key={world.slug}
                        type="button"
                        onClick={() => setActiveHeroWorld(index)}
                        className={`px-1 sm:px-2.5 py-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer truncate min-h-[36px] ${
                          active
                            ? 'bg-gradient-to-r from-rose-600 to-amber-600 text-white shadow-xs'
                            : 'text-rose-100/80 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        {world.label}
                      </button>
                    );
                  })}
                </div>

                <div className="relative h-[195px] sm:h-[265px] lg:flex-1 lg:min-h-[250px] overflow-hidden bg-black">
                  {!reducedMotion ? (
                    <video
                      key={`card-${currentHeroWorld.videoSrc}`}
                      src={currentHeroWorld.videoSrc}
                      poster={DEFAULT_MEDIA_ASSETS.heroLoveWishImg}
                      autoPlay
                      loop
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <img
                      src={DEFAULT_MEDIA_ASSETS.heroLoveWishImg}
                      alt={currentHeroWorld.title}
                      decoding="async"
                      fetchPriority="high"
                      className="w-full h-full object-cover"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#14060C]/90 via-transparent to-transparent" />
                  <div className="absolute bottom-3 left-3.5 right-3.5 sm:bottom-4 sm:left-5 sm:right-5 flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-amber-200/90">
                        Live preview reel
                      </div>
                      <div className="font-fraunces text-lg sm:text-2xl font-bold text-white truncate">
                        {currentHeroWorld.title}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateTo(`/demo/${encodeURIComponent(currentHeroWorld.slug)}`)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 text-white text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
                    >
                      <Play className="w-3.5 h-3.5 fill-amber-200 text-amber-200" />
                      <span>Open Demo</span>
                    </button>
                  </div>
                </div>

                <div className="px-3.5 py-2.5 sm:px-5 sm:py-3 bg-[#190810] border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-rose-100/85">
                  <div className="flex items-center gap-1.5 font-medium min-w-0">
                    <Music className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span className="truncate">Custom Music</span>
                  </div>
                  <div className="flex items-center gap-1.5 font-medium min-w-0">
                    <Camera className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span className="truncate">Photo Booth</span>
                  </div>
                  <div className="flex items-center gap-1.5 font-medium min-w-0">
                    <Gift className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span className="truncate">Interactive Scenes</span>
                  </div>
                  <div className="flex items-center gap-1.5 font-medium min-w-0">
                    <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span className="truncate">Private Link</span>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* 2. FOUR OCCASIONS — RESPONSIVE 2×2 GRID ON MOBILE */}
        <section id="categories" className="max-w-6xl mx-auto px-3 sm:px-6 py-10 sm:py-16">
          <div className="max-w-2xl mb-6 sm:mb-9">
            <p className="text-xs font-semibold tracking-[0.14em] uppercase text-rose-800 mb-1.5">
              Choose your occasion
            </p>
            <h2 className="font-fraunces text-2xl sm:text-4xl font-bold text-[#2B0D18] text-balance">
              Four occasions, each with its own dedicated experience
            </h2>
            <p className="text-sm sm:text-base text-[#5C444D] mt-1.5 leading-relaxed">
              Tap any occasion below to explore its live interactive theme before you order.
            </p>
          </div>

          {bootstrapLoading && categories.length === 0 ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-64 sm:h-80 rounded-2xl border border-rose-200/70 bg-white animate-pulse" />
              ))}
            </div>
          ) : categories.length === 0 ? (
            <div className="rounded-2xl border border-rose-200 bg-white p-6 sm:p-10 text-center space-y-4">
              <div className="w-11 h-11 rounded-2xl bg-rose-50 text-rose-700 flex items-center justify-center mx-auto">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-fraunces text-xl font-bold text-[#2B0D18]">
                  {bootstrapError ? 'Unable to load occasions' : 'No occasions available right now'}
                </h3>
                <p className="text-sm text-[#5C444D] max-w-md mx-auto">
                  {bootstrapError || 'Please check back in a moment or retry loading the catalog.'}
                </p>
              </div>
              <button
                type="button"
                disabled={retryingCatalog}
                onClick={handleRetryCatalog}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-rose-700 hover:bg-rose-600 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer transition-colors"
              >
                <RefreshCw className={`w-4 h-4 ${retryingCatalog ? 'animate-spin' : ''}`} />
                <span>{retryingCatalog ? 'Retrying...' : 'Try Again'}</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
              {categories.map((cat) => {
                const meta = OCCASION_CARD_META[cat.slug] || OCCASION_CARD_META.valentine;
                const coverSrc = getCategoryCoverImage(cat.slug);
                const imageFailed = Boolean(failedCovers[cat.slug]);
                const demoUrl = `/demo/${encodeURIComponent(cat.slug)}`;

                return (
                  <article
                    key={cat.id}
                    onClick={() => navigateTo(demoUrl)}
                    className={`group rounded-2xl border bg-white overflow-hidden flex flex-col justify-between shadow-xs hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 cursor-pointer h-full min-w-0 ${meta.accentBorder}`}
                  >
                    <div className="flex flex-col flex-1 min-w-0">
                      <div className={`relative aspect-[4/3] w-full overflow-hidden bg-gradient-to-br ${meta.fallbackBg}`}>
                        {!imageFailed ? (
                          <img
                            src={coverSrc}
                            alt={meta.shortTitle}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedCovers((prev) => ({ ...prev, [cat.slug]: true }))
                            }
                            className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center text-white/90">
                            <Heart className="w-7 h-7 mb-1.5 text-amber-200" />
                            <span className="font-fraunces text-sm font-bold">{meta.shortTitle}</span>
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent pointer-events-none" />
                        <span className="absolute bottom-2 left-2.5 text-[11px] font-semibold text-amber-200 tabular-nums">
                          From ₹{cat.basePrice}
                        </span>
                      </div>

                      <div className="p-3 sm:p-4 flex flex-col flex-1 space-y-1.5 min-w-0">
                        <h3 className={`font-fraunces text-[15px] sm:text-lg font-bold leading-snug ${meta.accentText}`}>
                          {meta.shortTitle}
                        </h3>
                        <p className="text-xs sm:text-[13px] text-[#5C444D] leading-snug line-clamp-3">
                          {meta.shortDesc}
                        </p>
                      </div>
                    </div>

                    <div className="px-2.5 pb-3 sm:px-4 sm:pb-4 pt-1">
                      {(() => {
                        const owned = getApprovedProjectsForCategory(cat.slug, cat.id);
                        const pending = owned.length === 0 ? getPendingOrderForCategory(cat.slug, cat.id) : null;
                        const label =
                          owned.length > 1
                            ? `Open Purchased (${owned.length})`
                            : owned.length === 1
                            ? 'Open Your Studio'
                            : pending
                            ? 'Complete Payment'
                            : 'Customize Your Surprise';
                        return (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCustomizeCategory(
                                cat,
                                `/order?category=${encodeURIComponent(cat.slug)}`
                              );
                            }}
                            className={`w-full min-h-[42px] px-2 py-2 sm:px-3 sm:py-2.5 rounded-xl text-[11px] sm:text-xs font-semibold leading-tight text-center flex items-center justify-center gap-1 cursor-pointer transition-colors ${meta.buttonClass}`}
                          >
                            <span>{label}</span>
                            <ArrowRight className="w-3.5 h-3.5 shrink-0 hidden sm:block" />
                          </button>
                        );
                      })()}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* 3. HOW IT WORKS — EXACT 3 CLEAR STEPS */}
        <section id="how-it-works" className="bg-gradient-to-b from-[#F6ECE7] to-[#FCF7F4] border-y border-rose-200/70 py-10 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="max-w-2xl mb-7 sm:mb-10">
              <p className="text-xs font-semibold tracking-[0.14em] uppercase text-rose-800 mb-1.5">
                How it works
              </p>
              <h2 className="font-fraunces text-2xl sm:text-4xl font-bold text-[#2B0D18] text-balance">
                Create and share your surprise in three simple steps
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
              {HOW_IT_WORKS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="rounded-2xl border border-rose-200/80 bg-white p-5 sm:p-6 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200/70 text-rose-800 flex items-center justify-center shrink-0">
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="font-fraunces text-2xl font-bold text-rose-700/80 tabular-nums">
                        {item.step}
                      </span>
                    </div>
                    <h3 className="font-fraunces text-lg sm:text-xl font-bold text-[#2B0D18]">
                      {item.title}
                    </h3>
                    <p className="text-sm text-[#5C444D] leading-relaxed">{item.description}</p>
                  </div>
                );
              })}
            </div>

            <div className="mt-7 sm:mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => navigateTo('/order')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded-xl bg-gradient-to-r from-rose-700 to-rose-600 hover:from-rose-600 hover:to-rose-500 text-white text-sm font-semibold cursor-pointer transition-colors"
              >
                <span>Create Your Surprise</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('pricing')}
                className="inline-flex items-center justify-center px-5 py-3 min-h-[44px] rounded-xl border border-rose-300/80 bg-white hover:bg-rose-50 text-[#2B0D18] text-sm font-semibold cursor-pointer transition-colors"
              >
                View Pricing
              </button>
            </div>
          </div>
        </section>

        {/* 4. FEATURED THEMES (INTERACTIVE PREVIEWS) */}
        {categories.length > 0 && (
          <section id="featured-themes" className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
            <div className="max-w-2xl mb-7 sm:mb-10">
              <p className="text-xs font-semibold tracking-[0.14em] uppercase text-rose-800 mb-1.5">
                Featured theme previews
              </p>
              <h2 className="font-fraunces text-2xl sm:text-4xl font-bold text-[#2B0D18] text-balance">
                See what your loved one opens
              </h2>
              <p className="text-sm sm:text-base text-[#5C444D] mt-1.5 leading-relaxed">
                Each occasion uses its own custom visual design, interactions, and music atmosphere.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
              {categories.map((cat) => {
                const spec = getCanonicalSpec(cat.slug);
                return (
                  <article
                    key={`preview-${cat.id}`}
                    className="rounded-2xl border border-rose-200/75 bg-white overflow-hidden flex flex-col justify-between shadow-xs hover:shadow-md transition-shadow"
                  >
                    <div>
                      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#1A0810]">
                        <OccasionLivePreview slug={cat.slug} />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent pointer-events-none" />
                        <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2 text-white">
                          <div className="min-w-0">
                            <div className="text-[11px] font-medium text-amber-200/95">
                              {cat.name}
                            </div>
                            <h3 className="font-fraunces text-lg sm:text-xl font-bold leading-tight truncate">
                              {spec.themeName}
                            </h3>
                          </div>
                          <span className="text-sm font-bold text-amber-200 tabular-nums shrink-0">
                            ₹{cat.basePrice}
                          </span>
                        </div>
                      </div>

                      <div className="p-4 sm:p-5 space-y-3">
                        <div className="flex items-center justify-between gap-3 text-xs text-[#6B5059] min-w-0">
                          <span className="truncate font-medium">{spec.themeSubtitle}</span>
                          <div className="flex items-center gap-1 shrink-0" aria-label="Theme color palette">
                            {spec.paletteSwatches.map((hex) => (
                              <span
                                key={hex}
                                className="w-3 h-3 rounded-full border border-stone-300"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                        </div>

                        {cat.features && cat.features.length > 0 && (
                          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1.5 pt-2 border-t border-rose-100 text-xs text-[#3C252D]">
                            {cat.features.slice(0, 4).map((feat) => (
                              <li key={feat} className="flex items-center gap-1.5 min-w-0">
                                <Check className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                                <span className="truncate">{feat}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>

                    <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-2 border-t border-rose-100 flex flex-col sm:flex-row gap-2.5">
                      {(() => {
                        const owned = getApprovedProjectsForCategory(cat.slug, cat.id);
                        const pending = owned.length === 0 ? getPendingOrderForCategory(cat.slug, cat.id) : null;
                        const label =
                          owned.length > 0
                            ? 'Open Purchased Studio'
                            : pending
                            ? 'Check Payment Status'
                            : 'Order This Theme';
                        return (
                          <button
                            type="button"
                            onClick={() =>
                              handleCustomizeCategory(
                                cat,
                                `/order?category=${encodeURIComponent(cat.id)}`
                              )
                            }
                            className="w-full sm:flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-rose-700 to-rose-600 hover:from-rose-600 hover:to-rose-500 text-white text-xs sm:text-sm font-semibold cursor-pointer transition-colors"
                          >
                            {label}
                          </button>
                        );
                      })()}
                      <button
                        type="button"
                        onClick={() => navigateTo(`/demo/${encodeURIComponent(cat.slug)}`)}
                        className="w-full sm:w-auto min-h-[44px] py-2.5 px-4 rounded-xl border border-rose-200 hover:bg-rose-50 text-[#2B0D18] text-xs sm:text-sm font-semibold cursor-pointer transition-colors inline-flex items-center justify-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5 text-rose-700 fill-rose-700" />
                        <span>Live Demo</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* PRICING PACKAGES */}
        <section id="pricing" className="bg-[#F6ECE7] border-y border-rose-200/70 py-10 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="max-w-2xl mb-7 sm:mb-10">
              <p className="text-xs font-semibold tracking-[0.14em] uppercase text-rose-800 mb-1.5">
                One-time pricing
              </p>
              <h2 className="font-fraunces text-2xl sm:text-4xl font-bold text-[#2B0D18] text-balance">
                Choose a package for your surprise
              </h2>
              <p className="text-sm sm:text-base text-[#5C444D] mt-1.5">
                One-time payment in INR via UPI. Every package includes customization for your selected occasion and a private sharing link.
              </p>
            </div>

            {bootstrapLoading && packages.length === 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-72 rounded-2xl border border-rose-200/70 bg-white animate-pulse" />
                ))}
              </div>
            ) : packages.length === 0 ? (
              <div className="rounded-2xl border border-rose-200 bg-white p-6 text-center space-y-3">
                <p className="text-sm font-semibold text-[#2B0D18]">
                  {bootstrapError ? 'Unable to load pricing packages.' : 'No pricing packages are currently published.'}
                </p>
                <button
                  type="button"
                  disabled={retryingCatalog}
                  onClick={handleRetryCatalog}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] rounded-xl bg-rose-700 hover:bg-rose-600 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${retryingCatalog ? 'animate-spin' : ''}`} />
                  <span>{retryingCatalog ? 'Retrying...' : 'Reload Pricing'}</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
                {packages.map((pkg) => (
                  <div
                    key={pkg.id}
                    className={`rounded-2xl p-5 sm:p-6 flex flex-col justify-between bg-white ${
                      pkg.isPopular
                        ? 'border-2 border-rose-700 shadow-lg shadow-rose-900/10'
                        : 'border border-rose-200/80 shadow-xs'
                    }`}
                  >
                    <div className="space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-fraunces text-xl font-bold text-[#2B0D18]">
                          {pkg.name}
                        </h3>
                        {pkg.isPopular && (
                          <span className="text-xs font-semibold text-amber-800 whitespace-nowrap">
                            Popular
                          </span>
                        )}
                      </div>

                      <p className="text-sm text-[#5C444D] leading-relaxed">{pkg.description}</p>

                      <div className="pt-1 pb-3 border-b border-rose-100 flex flex-wrap items-baseline gap-1.5">
                        <span className="font-fraunces text-3xl sm:text-4xl font-bold text-[#2B0D18] tabular-nums">
                          ₹{pkg.price}
                        </span>
                        <span className="text-xs text-[#6B5059] tabular-nums">
                          one-time · {pkg.validityDays} days hosting
                        </span>
                      </div>

                      <ul className="space-y-2 text-sm text-[#3C252D]">
                        <li className="flex items-center gap-2">
                          <Check className="w-4 h-4 text-rose-700 shrink-0" />
                          <span className="tabular-nums">Up to {pkg.maxPhotos} photos</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="w-4 h-4 text-rose-700 shrink-0" />
                          <span className="tabular-nums">Up to {pkg.maxVideos} videos</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="w-4 h-4 text-rose-700 shrink-0" />
                          <span>
                            {pkg.customAudio
                              ? 'Custom music + voice note studio'
                              : 'Built-in chime & melody audio'}
                          </span>
                        </li>
                        {pkg.features.map((feat) => (
                          <li key={feat} className="flex items-center gap-2">
                            <Check className="w-4 h-4 text-rose-700 shrink-0" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {(() => {
                      const hasPkgProject =
                        Boolean(customerUser) &&
                        Boolean(
                          customerEntitlements?.approvedProjects?.some(
                            (p) => p.packageId === pkg.id && (!pkg.categoryId || p.categoryId === pkg.categoryId)
                          )
                        );
                      return (
                        <button
                          type="button"
                          onClick={() => handleSelectPackage(pkg)}
                          className={`mt-6 w-full min-h-[44px] py-2.5 px-4 rounded-xl text-sm font-semibold cursor-pointer transition-colors ${
                            pkg.isPopular
                              ? 'bg-gradient-to-r from-rose-700 to-rose-600 hover:from-rose-600 hover:to-rose-500 text-white'
                              : 'bg-[#2B0D18] hover:bg-[#3F1324] text-white'
                          }`}
                        >
                          {hasPkgProject ? `Open ${pkg.name} Studio` : `Select ${pkg.name}`}
                        </button>
                      );
                    })()}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 5. VERIFIED TRUST & PRIVACY INFORMATION */}
        <section id="trust" className="bg-[#180810] text-stone-100 py-10 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="max-w-2xl mb-7 sm:mb-10">
              <p className="text-xs font-semibold tracking-[0.14em] uppercase text-amber-300/90 mb-1.5">
                Privacy, orders &amp; trust
              </p>
              <h2 className="font-fraunces text-2xl sm:text-4xl font-bold text-white text-balance">
                Clear details on how {brandName} handles your surprise
              </h2>
              <p className="text-sm sm:text-base text-rose-100/80 mt-1.5 leading-relaxed">
                Straightforward facts about recipient access, uploaded media, link controls, and UPI payment verification.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {TRUST_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-2xl border border-white/12 bg-white/[0.04] p-5 space-y-2.5"
                  >
                    <Icon className="w-5 h-5 text-amber-300 shrink-0" />
                    <h3 className="font-fraunces text-lg font-bold text-white">
                      {item.title}
                    </h3>
                    <p className="text-sm text-rose-100/80 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                );
              })}

              <div className="rounded-2xl border border-amber-300/25 bg-white/[0.06] p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <ShieldCheck className="w-5 h-5 text-amber-300 shrink-0" />
                  <h3 className="font-fraunces text-lg font-bold text-white">
                    Read our full policies
                  </h3>
                  <p className="text-sm text-rose-100/80 leading-relaxed">
                    Review how data, payments, and surprise hosting are handled before you place an order.
                  </p>
                </div>
                <div className="flex flex-wrap gap-4 text-xs font-semibold text-amber-200">
                  <button
                    type="button"
                    onClick={() => navigateTo('/privacy')}
                    className="underline underline-offset-4 hover:text-white cursor-pointer min-h-[36px]"
                  >
                    Privacy Policy
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('/terms')}
                    className="underline underline-offset-4 hover:text-white cursor-pointer min-h-[36px]"
                  >
                    Terms of Service
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 6. FAQs */}
        <section id="faq" className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
          <div className="max-w-2xl mb-6 sm:mb-9">
            <p className="text-xs font-semibold tracking-[0.14em] uppercase text-rose-800 mb-1.5">
              FAQs
            </p>
            <h2 className="font-fraunces text-2xl sm:text-4xl font-bold text-[#2B0D18]">
              Common questions
            </h2>
          </div>

          <div className="space-y-2.5 sm:space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="rounded-2xl border border-rose-200/75 bg-white overflow-hidden"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full px-4 sm:px-6 py-4 text-left flex items-center justify-between gap-4 cursor-pointer hover:bg-rose-50/45 transition-colors min-h-[52px]"
                  >
                    <span className="font-semibold text-sm sm:text-base text-[#2B0D18]">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-rose-700 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={reducedMotion ? false : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={reducedMotion ? undefined : { opacity: 0, height: 0 }}
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="px-4 sm:px-6 pb-4 sm:pb-5 text-sm text-[#5C444D] leading-relaxed border-t border-rose-100 pt-3">
                          {item.a}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </section>

        {/* 7. CONTACT / SUPPORT */}
        <section id="contact" className="max-w-4xl mx-auto px-4 sm:px-6 pb-12 sm:pb-16">
          <div className="rounded-2xl border border-rose-200/80 bg-white p-5 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-1.5 max-w-md">
              <p className="text-xs font-semibold tracking-[0.14em] uppercase text-rose-800">
                Contact &amp; Support
              </p>
              <h2 className="font-fraunces text-2xl sm:text-3xl font-bold text-[#2B0D18]">
                Need help with an order or surprise?
              </h2>
              <p className="text-sm text-[#5C444D] leading-relaxed">
                Reach out for help with UPI payment verification, customizing your surprise, or data deletion requests.
              </p>
            </div>

            <div className="flex flex-col gap-2.5 text-sm min-w-0">
              <a
                href={`mailto:${supportEmail}`}
                className="inline-flex items-center gap-2.5 px-4 py-2.5 min-h-[44px] rounded-xl border border-rose-200 hover:bg-rose-50 text-[#2B0D18] font-medium transition-colors"
              >
                <Mail className="w-4 h-4 text-rose-700 shrink-0" />
                <span className="break-all">{supportEmail}</span>
              </a>
              <a
                href={`tel:${supportPhone.replace(/\s+/g, '')}`}
                className="inline-flex items-center gap-2.5 px-4 py-2.5 min-h-[44px] rounded-xl border border-rose-200 hover:bg-rose-50 text-[#2B0D18] font-medium transition-colors"
              >
                <Phone className="w-4 h-4 text-rose-700 shrink-0" />
                <span className="tabular-nums">{supportPhone}</span>
              </a>
              {whatsappDigits && (
                <a
                  href={`https://wa.me/${whatsappDigits}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2.5 px-4 py-2.5 min-h-[44px] rounded-xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-900 font-medium transition-colors"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Chat on WhatsApp</span>
                </a>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* 8. FOOTER */}
      <footer className="border-t border-rose-200/80 bg-[#F6ECE7]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-8">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-rose-700 to-rose-900 text-white flex items-center justify-center">
                <Heart className="w-4 h-4 fill-amber-200 text-amber-200" />
              </div>
              <span className="font-fraunces text-xl font-bold text-[#2B0D18]">
                {brandName}
              </span>
            </div>
            <p className="text-sm text-[#5C444D] leading-relaxed">
              {settings?.tagline || 'Personalized Digital Surprises Crafted With Love.'}
            </p>
          </div>

          <div className="space-y-2 text-sm">
            <div className="font-semibold text-[#2B0D18]">Explore</div>
            <div className="flex flex-col items-start gap-1.5">
              <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="text-[#5C444D] hover:text-rose-800 cursor-pointer py-0.5">
                Home
              </button>
              <button type="button" onClick={() => scrollToSection('categories')} className="text-[#5C444D] hover:text-rose-800 cursor-pointer py-0.5">
                Explore Themes
              </button>
              <button type="button" onClick={() => scrollToSection('how-it-works')} className="text-[#5C444D] hover:text-rose-800 cursor-pointer py-0.5">
                How It Works
              </button>
              <button type="button" onClick={() => scrollToSection('pricing')} className="text-[#5C444D] hover:text-rose-800 cursor-pointer py-0.5">
                Pricing
              </button>
              <button type="button" onClick={() => scrollToSection('faq')} className="text-[#5C444D] hover:text-rose-800 cursor-pointer py-0.5">
                FAQs
              </button>
              <button type="button" onClick={() => scrollToSection('contact')} className="text-[#5C444D] hover:text-rose-800 cursor-pointer py-0.5">
                Contact
              </button>
            </div>
          </div>

          <div className="space-y-2 text-sm">
            <div className="font-semibold text-[#2B0D18]">Account &amp; Legal</div>
            <div className="flex flex-col items-start gap-1.5">
              <button type="button" onClick={() => navigateTo('/order')} className="text-[#5C444D] hover:text-rose-800 cursor-pointer py-0.5">
                Create Your Surprise
              </button>
              <button type="button" onClick={() => navigateTo('/login')} className="text-[#5C444D] hover:text-rose-800 cursor-pointer py-0.5">
                Customer Login
              </button>
              <button type="button" onClick={() => navigateTo('/privacy')} className="text-[#5C444D] hover:text-rose-800 cursor-pointer py-0.5">
                Privacy Policy
              </button>
              <button type="button" onClick={() => navigateTo('/terms')} className="text-[#5C444D] hover:text-rose-800 cursor-pointer py-0.5">
                Terms of Service
              </button>
              <button
                type="button"
                onClick={() => navigateTo('/admin/login')}
                className="inline-flex items-center gap-1.5 text-stone-600 hover:text-[#2B0D18] cursor-pointer text-xs pt-1"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Super Admin Portal</span>
              </button>
            </div>
          </div>
        </div>

        <div className="border-t border-rose-200/70 py-4 px-4 text-center text-xs text-[#6B5059]">
          © {new Date().getFullYear()} {brandName}. Personalized surprises are hosted on private, non-indexable share links.
        </div>
      </footer>

      {projectPicker && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setProjectPicker(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-rose-200 p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 className="font-fraunces text-xl font-bold text-[#2B0D18]">
                Choose Your {projectPicker.label} Project
              </h3>
              <p className="text-xs text-[#5C444D]">
                You already own {projectPicker.projects.length} purchased surprises in this category. Open one to continue customizing without paying again.
              </p>
            </div>

            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {projectPicker.projects.map((proj) => (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => {
                    setProjectPicker(null);
                    navigateTo(`/customize/${encodeURIComponent(proj.id)}`);
                  }}
                  className="w-full text-left p-3.5 rounded-xl border border-rose-200 hover:border-rose-500 hover:bg-rose-50/60 transition-colors cursor-pointer space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-[#2B0D18] truncate">
                      {proj.title}
                    </span>
                    <span className="text-[11px] font-semibold text-emerald-700 shrink-0">
                      PAID
                    </span>
                  </div>
                  <div className="text-xs text-[#5C444D]">
                    {proj.orderCode ? `${proj.orderCode} • ` : ''}
                    For {proj.partnerName || 'Loved One'}
                    {proj.packageName ? ` • ${proj.packageName}` : ''}
                  </div>
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-rose-100">
              <button
                type="button"
                onClick={() => {
                  const url = projectPicker.orderNewUrl;
                  setProjectPicker(null);
                  navigateTo(url);
                }}
                className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
              >
                + Order another new surprise
              </button>
              <button
                type="button"
                onClick={() => setProjectPicker(null)}
                className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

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
} from 'lucide-react';
import { PublicNavbar } from '../components/PublicNavbar';
import { OccasionLivePreview } from '../components/OccasionLivePreview';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { usePlatform } from '../context/PlatformContext';
import { DEFAULT_MEDIA_ASSETS } from '../utils/defaultAssets';
import { getCanonicalSpec } from '../utils/catalogLock';
import { navigateTo } from '../utils/router';

const HERO_VIDEO_WORLDS = [
  {
    slug: 'valentine',
    label: 'Valentine',
    title: 'Eternal Love Letter',
    videoSrc: '/videos/valentine-romance.mp4',
  },
  {
    slug: 'birthday',
    label: 'Birthday',
    title: 'Blossom & Celebration',
    videoSrc: '/videos/birthday-celebration.mp4',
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

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Pick One of Four Occasions',
    description:
      'Choose Birthday Surprise, Valentine’s Day Surprise, Marriage Anniversary Surprise, or Proposal Surprise—each paired with its own bespoke theme.',
  },
  {
    step: '02',
    title: 'Verify Payment via UPI QR',
    description:
      'Scan the verified LoveWish UPI QR code, complete payment in any UPI app, and submit your UTR reference or screenshot.',
  },
  {
    step: '03',
    title: 'Unlock Your Studio',
    description:
      'Once our team verifies your UPI payment, you receive a private setup link to activate your personal customization workspace.',
  },
  {
    step: '04',
    title: 'Personalize & Share Privately',
    description:
      'Add letters, photos, Photo Booth strips, voice notes, music, and interactive moments, then send one private link—zero recipient login.',
  },
];

const TESTIMONIALS = [
  {
    name: 'Aarav Sharma',
    city: 'Bengaluru · Birthday Surprise',
    occasion: 'Blossom & Celebration Experience',
    quote:
      'She pulled back the Cupid bow, watched the blooming heart blossom tree reveal her wish, and then blew out the candles on her cake and popped every balloon.',
  },
  {
    name: 'Meera Nair',
    city: 'Kochi · Marriage Anniversary',
    occasion: 'Our Forever Story',
    quote:
      'Opening directly to the interlocking gold wedding rings and walking through our journey timeline brought tears to both of us.',
  },
  {
    name: 'Rohan Kulkarni',
    city: 'Pune · Proposal Surprise',
    occasion: 'The Big Question',
    quote:
      'Every mystery whisper and starlit memory built up cleanly until the velvet ring box unlocked and she tapped Yes.',
  },
];

const FAQS = [
  {
    q: 'Why does LoveWish have exactly four categories and four themes?',
    a: 'Instead of recycling one generic card across twenty templates, we crafted four completely independent experiences—Blossom & Celebration Experience for Birthdays, Eternal Love Letter for Valentine’s Day, Our Forever Story for Marriage Anniversaries, and The Big Question for Proposals.',
  },
  {
    q: 'Does my partner need an account or app to view the surprise?',
    a: 'No. Every published surprise generates one private sharing URL (for example, /s/your-code). Your partner simply opens it on any phone or computer—no app download or login needed.',
  },
  {
    q: 'Can I customize photos, voice notes, music, and letters?',
    a: 'Yes. Your Studio is tailored specifically to your occasion and includes our Media Folder Vault for photos, Photo Booth snapshots, recorded voice messages, MP3 tracks, and videos.',
  },
  {
    q: 'How long does UPI payment verification take?',
    a: 'Payments are manually reviewed by our team to keep every order protected. Once your UTR or screenshot is submitted, approval unlocks your private password setup link right away.',
  },
  {
    q: 'Can I preview every experience before placing an order?',
    a: 'Yes. Click Preview Experience on any of the four signature categories above to explore its full interactive visuals, animations, audio, and recipient controls live.',
  },
];

export function LandingPage() {
  const { categories, packages, settings, bootstrapLoading, bootstrapError, refreshBootstrap } = usePlatform();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [activeHeroWorld, setActiveHeroWorld] = useState<number>(0);
  const [retryingCatalog, setRetryingCatalog] = useState(false);
  const reducedMotion = useReducedMotion();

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
  const heroTitle =
    settings?.heroBannerTitle || 'Four Unforgettable Worlds Crafted for Life’s Biggest Moments';
  const heroSubtitle =
    settings?.heroBannerSubtitle ||
    'Bespoke digital keepsakes tailored one-to-one for Birthdays, Valentine’s Day, Marriage Anniversaries, and Proposals—delivered in one private link.';

  const currentHeroWorld = HERO_VIDEO_WORLDS[activeHeroWorld] || HERO_VIDEO_WORLDS[0];

  return (
    <div className="min-h-screen bg-[#FCF7F4] text-[#261119] font-dm-sans antialiased">
      <PublicNavbar />

      {/* LIVE BACKGROUND VIDEO HERO SECTION */}
      <section className="relative overflow-hidden border-b border-rose-950/30 bg-[#14060C] text-white">
        {/* Live Full-Bleed Background Video */}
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
            className="absolute inset-0 w-full h-full object-cover opacity-55 scale-[1.03] transition-opacity duration-700"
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

        {/* Measured Velvet-Wine Scrim for Crisp Contrast */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#14060C]/85 via-[#1C0811]/72 to-[#14060C]/92"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_22%_28%,rgba(225,29,72,0.22),transparent_55%),radial-gradient(circle_at_82%_70%,rgba(245,158,11,0.16),transparent_50%)]"
        />

        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 flex flex-col justify-center space-y-6"
          >
            <p className="text-xs font-semibold tracking-[0.18em] uppercase text-amber-200/90">
              4 Occasions <span aria-hidden="true">·</span> 4 Exclusive Worlds <span aria-hidden="true">·</span> Zero Recipient Login
            </p>

            <h1 className="font-fraunces text-4xl sm:text-5xl lg:text-[52px] font-bold tracking-tight leading-[1.1] text-balance lw-hero-gradient-text">
              {heroTitle}
            </h1>

            <p className="text-base sm:text-lg text-rose-100/85 leading-relaxed max-w-xl">
              {heroSubtitle}
            </p>

            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
              <button
                type="button"
                onClick={() => navigateTo('/order')}
                className="inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-3.5 rounded-xl bg-gradient-to-r from-rose-600 via-rose-600 to-amber-600 hover:from-rose-500 hover:to-amber-500 text-white text-sm font-semibold shadow-lg shadow-rose-950/50 transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 active:scale-[0.99] w-full sm:w-auto min-h-[44px]"
              >
                <span>Create Your Surprise</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  document.getElementById('categories')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 backdrop-blur-md text-white text-sm font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 flex-1 sm:flex-none min-h-[44px]"
              >
                <Play className="w-4 h-4 text-amber-300 fill-amber-300" />
                <span>Explore the 4 Themes</span>
              </button>
              <PWAInstallButton variant="hero" />
            </div>

            <div className="pt-5 grid grid-cols-3 gap-2.5 sm:gap-4 border-t border-white/15 max-w-lg">
              <div className="min-w-0">
                <div className="font-fraunces text-xl sm:text-2xl font-bold text-amber-200 tabular-nums">4</div>
                <div className="text-[11px] sm:text-xs text-rose-100/75 mt-0.5">Core Categories</div>
              </div>
              <div className="min-w-0">
                <div className="font-fraunces text-xl sm:text-2xl font-bold text-amber-200 tabular-nums">4</div>
                <div className="text-[11px] sm:text-xs text-rose-100/75 mt-0.5">Animated Worlds</div>
              </div>
              <div className="min-w-0">
                <div className="font-fraunces text-xl sm:text-2xl font-bold text-amber-200 tabular-nums">100%</div>
                <div className="text-[11px] sm:text-xs text-rose-100/75 mt-0.5">Private Share Links</div>
              </div>
            </div>
          </motion.div>

          {/* Right Column: Live Interactive Video Showcase Stage */}
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 flex"
          >
            <div className="relative rounded-3xl overflow-hidden border border-white/15 bg-[#1B0A12]/80 backdrop-blur-xl shadow-2xl flex flex-col w-full">
              {/* Live World Switcher Bar */}
              <div className="px-3.5 sm:px-4 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar max-w-full">
                  {HERO_VIDEO_WORLDS.map((world, index) => {
                    const active = index === activeHeroWorld;
                    return (
                      <button
                        key={world.slug}
                        type="button"
                        onClick={() => setActiveHeroWorld(index)}
                        className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 min-h-[34px] ${
                          active
                            ? 'bg-gradient-to-r from-rose-600 to-amber-600 text-white shadow-sm'
                            : 'text-rose-100/75 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        {world.label}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo(`/demo/${encodeURIComponent(currentHeroWorld.slug)}`)}
                  className="text-xs font-semibold text-amber-200 hover:text-amber-100 whitespace-nowrap shrink-0 cursor-pointer ml-auto"
                >
                  Open Demo →
                </button>
              </div>

              {/* Synchronized Live Video Showcase */}
              <div className="relative h-[280px] sm:h-[340px] lg:flex-1 overflow-hidden bg-black">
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
                <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-medium uppercase tracking-wider text-amber-200/90">
                      Live Theme Reel
                    </div>
                    <div className="font-fraunces text-xl sm:text-2xl font-bold text-white">
                      {currentHeroWorld.title}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo(`/demo/${encodeURIComponent(currentHeroWorld.slug)}`)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 text-white text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  >
                    <Play className="w-3.5 h-3.5 fill-amber-200 text-amber-200" />
                    <span>Preview</span>
                  </button>
                </div>
              </div>

              {/* Feature Strip */}
              <div className="p-3.5 sm:p-5 bg-[#190810] border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 text-[11px] sm:text-xs text-rose-100/85">
                <div className="flex items-center gap-2 font-medium min-w-0">
                  <Music className="w-4 h-4 text-amber-300 shrink-0" />
                  <span className="truncate">Custom Music</span>
                </div>
                <div className="flex items-center gap-2 font-medium min-w-0">
                  <Camera className="w-4 h-4 text-amber-300 shrink-0" />
                  <span className="truncate">Photo Booth</span>
                </div>
                <div className="flex items-center gap-2 font-medium min-w-0">
                  <Gift className="w-4 h-4 text-amber-300 shrink-0" />
                  <span className="truncate">Bespoke Reveals</span>
                </div>
                <div className="flex items-center gap-2 font-medium min-w-0">
                  <Lock className="w-4 h-4 text-amber-300 shrink-0" />
                  <span className="truncate">Private Access</span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* THE FOUR SIGNATURE SURPRISE EXPERIENCES (ANIMATED CARDS) */}
      <section id="categories" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
        <div className="max-w-2xl mb-10">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rose-800 mb-2">
            Signature Collection <span aria-hidden="true">·</span> 4 Categories, 4 Animated Worlds
          </p>
          <h2 className="font-fraunces text-3xl sm:text-4xl font-bold text-[#2B0D18] text-balance">
            Every occasion opens its own dedicated digital world
          </h2>
          <p className="text-sm sm:text-base text-[#5C444D] mt-2 leading-relaxed">
            Each category comes exclusively paired with one original animated experience engineered from the ground up for that milestone. Preview any world live below.
          </p>
        </div>

        {bootstrapLoading && categories.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-96 rounded-2xl border border-rose-200/70 bg-white animate-pulse p-6" />
            ))}
          </div>
        ) : categories.length === 0 ? (
          <div className="rounded-2xl border border-rose-200 bg-white p-8 sm:p-10 text-center space-y-4">
            <div className="w-11 h-11 rounded-2xl bg-rose-50 text-rose-700 flex items-center justify-center mx-auto">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="font-fraunces text-xl font-bold text-[#2B0D18]">
                {bootstrapError ? 'Unable to load surprise themes' : 'No surprise categories available right now'}
              </h3>
              <p className="text-sm text-[#5C444D] max-w-md mx-auto">
                {bootstrapError || 'Please check back in a moment or refresh to see the latest themes.'}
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
          <div className="grid grid-cols-1 md:grid-cols-2 gap-7">
            {categories.map((cat, idx) => {
              const spec = getCanonicalSpec(cat.slug);

              return (
                <motion.article
                  key={cat.id}
                  initial={reducedMotion ? false : { opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{
                    duration: 0.5,
                    delay: idx * 0.06,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="group rounded-2xl border border-rose-200/70 bg-white overflow-hidden flex flex-col justify-between shadow-sm hover:shadow-xl hover:border-rose-300 hover:-translate-y-1 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
                >
                  <div>
                    {/* 4:3 Live Animated Scene (Replaces static image) */}
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#1A0810]">
                      <div className="w-full h-full transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]">
                        <OccasionLivePreview slug={cat.slug} />
                      </div>
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent pointer-events-none" />
                      <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-3 text-white">
                        <div>
                          <div className="text-xs text-amber-200/95 font-semibold tracking-wide">
                            0{idx + 1}. {cat.name}
                          </div>
                          <h3 className="font-fraunces text-2xl font-bold leading-tight text-white">
                            {spec.themeName}
                          </h3>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-[11px] text-rose-100/80">From</div>
                          <div className="text-lg font-bold text-amber-200 tabular-nums">
                            ₹{cat.basePrice}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Details */}
                    <div className="p-5 sm:p-6 space-y-4">
                      <div className="flex items-center justify-between gap-3 text-xs text-[#6B5059] min-w-0">
                        <span className="truncate min-w-0 font-medium">{spec.themeSubtitle}</span>
                        <div className="flex items-center gap-1.5 shrink-0" aria-label="Theme color palette">
                          {spec.paletteSwatches.map((hex) => (
                            <span
                              key={hex}
                              className="w-3.5 h-3.5 rounded-full border border-stone-300 shadow-xs"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                      </div>

                      <p className="text-sm text-[#4F3B42] leading-relaxed">{cat.description}</p>

                      {cat.features && cat.features.length > 0 && (
                        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 pt-3 border-t border-rose-100 text-xs text-[#3C252D]">
                          {cat.features.slice(0, 4).map((feat) => (
                            <li key={feat} className="flex items-center gap-2 min-w-0">
                              <Check className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                              <span className="truncate">{feat}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  <div className="px-5 sm:px-6 pb-5 sm:pb-6 pt-3 border-t border-rose-100/80 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
                    <button
                      type="button"
                      onClick={() => navigateTo(`/order?category=${encodeURIComponent(cat.id)}`)}
                      className="w-full sm:flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-rose-700 to-rose-600 hover:from-rose-600 hover:to-rose-500 text-white text-xs font-semibold cursor-pointer transition-all duration-200 shadow-xs text-center"
                    >
                      Order Surprise
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTo(`/demo/${encodeURIComponent(cat.slug)}`)}
                      className="w-full sm:w-auto min-h-[44px] py-2.5 px-4 rounded-xl border border-rose-200 hover:bg-rose-50 text-[#2B0D18] text-xs font-semibold cursor-pointer transition-colors inline-flex items-center justify-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5 text-rose-700 fill-rose-700" />
                      <span>Preview Experience</span>
                    </button>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </section>

      {/* PRICING PACKAGES */}
      <section id="pricing" className="bg-gradient-to-b from-[#F6ECE7] to-[#FCF7F4] border-y border-rose-200/70 py-16 sm:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rose-800 mb-2">
              Transparent One-Time Pricing
            </p>
            <h2 className="font-fraunces text-3xl sm:text-4xl font-bold text-[#2B0D18] text-balance">
              Choose the keepsake edition that fits your surprise
            </h2>
            <p className="text-sm sm:text-base text-[#5C444D] mt-2">
              Pay once via UPI. Every package includes full customization for your chosen occasion and your own private sharing link.
            </p>
          </div>

          {bootstrapLoading && packages.length === 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-80 rounded-2xl border border-rose-200/70 bg-white animate-pulse" />
              ))}
            </div>
          ) : packages.length === 0 ? (
            <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center space-y-3">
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
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {packages.map((pkg) => (
              <div
                key={pkg.id}
                className={`rounded-2xl p-7 flex flex-col justify-between bg-white transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1 ${
                  pkg.isPopular
                    ? 'border-2 border-rose-700 shadow-xl shadow-rose-900/10'
                    : 'border border-rose-200/80 shadow-sm hover:shadow-md'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-fraunces text-xl font-bold text-[#2B0D18]">
                      {pkg.name}
                    </h3>
                    {pkg.isPopular && (
                      <span className="text-xs font-semibold text-amber-800 whitespace-nowrap">
                        Most Chosen
                      </span>
                    )}
                  </div>

                  <p className="text-sm text-[#5C444D] leading-relaxed">{pkg.description}</p>

                  <div className="pt-2 pb-4 border-b border-rose-100 flex flex-wrap items-baseline gap-1.5">
                    <span className="font-fraunces text-4xl font-bold text-[#2B0D18] tabular-nums">
                      ₹{pkg.price}
                    </span>
                    <span className="text-xs text-[#6B5059] tabular-nums">
                      one-time · {pkg.validityDays} days hosting
                    </span>
                  </div>

                  <ul className="space-y-2.5 text-sm text-[#3C252D]">
                    <li className="flex items-center gap-2.5">
                      <Check className="w-4 h-4 text-rose-700 shrink-0" />
                      <span className="tabular-nums">Up to {pkg.maxPhotos} memory photos</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="w-4 h-4 text-rose-700 shrink-0" />
                      <span className="tabular-nums">Up to {pkg.maxVideos} celebration / gift videos</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="w-4 h-4 text-rose-700 shrink-0" />
                      <span>
                        {pkg.customAudio
                          ? 'Custom music + voice note studio'
                          : 'Built-in chime & melody audio'}
                      </span>
                    </li>
                    {pkg.features.map((feat) => (
                      <li key={feat} className="flex items-center gap-2.5">
                        <Check className="w-4 h-4 text-rose-700 shrink-0" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => navigateTo(`/order?package=${encodeURIComponent(pkg.id)}`)}
                  className={`mt-7 w-full min-h-[44px] py-3 px-4 rounded-xl text-sm font-semibold cursor-pointer transition-all duration-200 ${
                    pkg.isPopular
                      ? 'bg-gradient-to-r from-rose-700 to-rose-600 hover:from-rose-600 hover:to-rose-500 text-white shadow-sm'
                      : 'bg-[#2B0D18] hover:bg-[#3F1324] text-white'
                  }`}
                >
                  Select {pkg.name}
                </button>
              </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how-it-works" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
        <div className="max-w-2xl mb-12">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rose-800 mb-2">
            Simple & Secure Process
          </p>
          <h2 className="font-fraunces text-3xl sm:text-4xl font-bold text-[#2B0D18] text-balance">
            From order to surprise reveal in four clear steps
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {HOW_IT_WORKS.map((item) => (
            <div
              key={item.step}
              className="rounded-2xl border border-rose-200/70 bg-white p-6 space-y-3 hover:border-rose-300 hover:shadow-md transition-all duration-300"
            >
              <div className="font-fraunces text-3xl font-bold text-rose-700 tabular-nums">
                {item.step}
              </div>
              <h3 className="font-fraunces text-lg font-bold text-[#2B0D18]">
                {item.title}
              </h3>
              <p className="text-sm text-[#5C444D] leading-relaxed">{item.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* TESTIMONIALS */}
      <section className="bg-[#180810] text-stone-100 py-16 sm:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-300/90 mb-2">
              Real Celebrations
            </p>
            <h2 className="font-fraunces text-3xl sm:text-4xl font-bold text-white text-balance">
              Crafted for couples and loved ones across India
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {TESTIMONIALS.map((t) => (
              <div
                key={t.name}
                className="rounded-2xl border border-white/10 bg-white/5 p-6 flex flex-col justify-between space-y-5 hover:border-amber-200/30 transition-colors"
              >
                <p className="text-sm text-rose-100/90 leading-relaxed font-serif-romantic italic">
                  &ldquo;{t.quote}&rdquo;
                </p>
                <div className="pt-4 border-t border-white/10 flex items-center justify-between text-xs gap-2">
                  <div>
                    <div className="font-semibold text-white">{t.name}</div>
                    <div className="text-rose-200/70">{t.city}</div>
                  </div>
                  <div className="text-amber-200 font-medium text-right">{t.occasion}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="max-w-4xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
        <div className="text-center mb-10">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rose-800 mb-2">
            Frequently Asked Questions
          </p>
          <h2 className="font-fraunces text-3xl sm:text-4xl font-bold text-[#2B0D18]">
            Everything you might want to know
          </h2>
        </div>

        <div className="space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={item.q}
                className="rounded-2xl border border-rose-200/70 bg-white overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 cursor-pointer hover:bg-rose-50/50 transition-colors"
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
                      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="px-6 pb-5 text-sm text-[#5C444D] leading-relaxed border-t border-rose-100 pt-3">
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

      {/* FOOTER */}
      <footer className="border-t border-rose-200/80 bg-[#F6ECE7]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-rose-700 to-rose-900 text-white flex items-center justify-center">
                <Heart className="w-4 h-4 fill-amber-200 text-amber-200" />
              </div>
              <span className="font-fraunces text-xl font-bold text-[#2B0D18]">
                {brandName}
              </span>
            </div>
            <p className="text-sm text-[#5C444D] leading-relaxed">
              {settings?.tagline || 'Personalized Digital Surprises Crafted With Love.'}
            </p>
            <div className="pt-1">
              <PWAInstallButton variant="compact" />
            </div>
          </div>

          <div className="space-y-2.5 text-sm min-w-0">
            <div className="font-semibold text-[#2B0D18]">Customer Support</div>
            <div className="flex items-center gap-2 text-[#5C444D] min-w-0">
              <Mail className="w-4 h-4 text-rose-700 shrink-0" />
              <span className="break-all">{settings?.supportEmail || 'support@lovewish.in'}</span>
            </div>
            <div className="flex items-center gap-2 text-[#5C444D] min-w-0">
              <Phone className="w-4 h-4 text-rose-700 shrink-0" />
              <span className="tabular-nums break-words">{settings?.supportPhone || '+91 98765 43210'}</span>
            </div>
            {settings?.whatsappNumber && (
              <div className="flex items-center gap-2 text-[#5C444D] min-w-0">
                <MessageCircle className="w-4 h-4 text-emerald-700 shrink-0" />
                <span className="tabular-nums break-words">WhatsApp Support: +{settings.whatsappNumber}</span>
              </div>
            )}
          </div>

          <div className="space-y-2.5 text-sm">
            <div className="font-semibold text-[#2B0D18]">Platform Access</div>
            <div className="flex flex-col items-start gap-2">
              <button
                type="button"
                onClick={() => navigateTo('/order')}
                className="text-[#5C444D] hover:text-rose-800 cursor-pointer transition-colors"
              >
                Place a New Order
              </button>
              <button
                type="button"
                onClick={() => navigateTo('/login')}
                className="text-[#5C444D] hover:text-rose-800 cursor-pointer transition-colors"
              >
                Customer Login
              </button>
              <button
                type="button"
                onClick={() => navigateTo('/admin/login')}
                className="inline-flex items-center gap-1.5 text-stone-600 hover:text-[#2B0D18] cursor-pointer text-xs pt-1 transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Super Admin Portal</span>
              </button>
            </div>
          </div>
        </div>

        <div className="border-t border-rose-200/70 py-4 px-4 text-center text-xs text-[#6B5059] space-y-2">
          <div className="flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => navigateTo('/privacy')}
              className="hover:text-rose-800 underline underline-offset-2 cursor-pointer transition-colors"
            >
              Privacy Policy
            </button>
            <span aria-hidden="true" className="text-rose-300">·</span>
            <button
              type="button"
              onClick={() => navigateTo('/terms')}
              className="hover:text-rose-800 underline underline-offset-2 cursor-pointer transition-colors"
            >
              Terms of Service
            </button>
          </div>
          <div>
            © {new Date().getFullYear()} {brandName}. All personalized surprises remain private to their creators and recipients.
          </div>
        </div>
      </footer>
    </div>
  );
}

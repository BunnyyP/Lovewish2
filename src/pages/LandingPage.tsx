import { useState } from 'react';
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
} from 'lucide-react';
import { PublicNavbar } from '../components/PublicNavbar';
import { usePlatform } from '../context/PlatformContext';
import { DEFAULT_MEDIA_ASSETS, getCategoryCoverImage } from '../utils/defaultAssets';
import { getCanonicalSpec } from '../utils/catalogLock';
import { navigateTo } from '../utils/router';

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
  const { categories, packages, settings, bootstrapLoading } = usePlatform();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [failedCovers, setFailedCovers] = useState<Record<string, boolean>>({});

  const brandName = settings?.brandName || 'LoveWish';
  const heroTitle =
    settings?.heroBannerTitle || 'Four Unforgettable Worlds Crafted for Life’s Biggest Moments';
  const heroSubtitle =
    settings?.heroBannerSubtitle ||
    'Bespoke digital keepsakes tailored one-to-one for Birthdays, Valentine’s Day, Marriage Anniversaries, and Proposals—delivered in one private link.';

  return (
    <div className="min-h-screen bg-[#FFFDFB] text-stone-900 font-sans-clean">
      <PublicNavbar />

      {/* HERO SECTION */}
      <section className="relative overflow-hidden border-b border-stone-200/70 bg-gradient-to-b from-[#FFF8F6] via-[#FFFDFB] to-[#FFFDFB]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-xs font-medium tracking-wider uppercase text-rose-700">
              4 Occasions <span aria-hidden="true">·</span> 4 Exclusive Worlds <span aria-hidden="true">·</span> Zero Recipient Login
            </p>

            <h1 className="font-serif-romantic text-4xl sm:text-5xl lg:text-[52px] font-bold tracking-tight leading-[1.12] text-stone-950 text-balance">
              {heroTitle}
            </h1>

            <p className="text-base sm:text-lg text-stone-600 leading-relaxed max-w-xl">
              {heroSubtitle}
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <button
                type="button"
                onClick={() => navigateTo('/order')}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Create Your Surprise</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  document.getElementById('categories')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4 text-rose-700 fill-rose-700" />
                <span>Explore the 4 Themes</span>
              </button>
            </div>

            <div className="pt-5 grid grid-cols-3 gap-4 border-t border-stone-200/80 max-w-lg">
              <div>
                <div className="font-serif-romantic text-2xl font-bold text-stone-900 tabular-nums">4</div>
                <div className="text-xs text-stone-500 mt-0.5">Core Categories</div>
              </div>
              <div>
                <div className="font-serif-romantic text-2xl font-bold text-stone-900 tabular-nums">4</div>
                <div className="text-xs text-stone-500 mt-0.5">Unique Experiences</div>
              </div>
              <div>
                <div className="font-serif-romantic text-2xl font-bold text-stone-900 tabular-nums">100%</div>
                <div className="text-xs text-stone-500 mt-0.5">Private Share Links</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 flex">
            <div className="relative rounded-3xl overflow-hidden border border-stone-200 bg-white shadow-xl flex flex-col w-full">
              <img
                src={DEFAULT_MEDIA_ASSETS.heroLoveWishImg}
                alt="Romantic personalized keepsake celebration"
                referrerPolicy="no-referrer"
                className="w-full h-[320px] sm:h-[380px] lg:flex-1 object-cover"
              />
              <div className="p-5 sm:p-6 bg-white border-t border-stone-100 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs text-stone-700">
                <div className="flex items-center gap-2 font-medium whitespace-nowrap">
                  <Music className="w-4 h-4 text-rose-700 shrink-0" />
                  <span>Custom Music</span>
                </div>
                <div className="flex items-center gap-2 font-medium whitespace-nowrap">
                  <Camera className="w-4 h-4 text-rose-700 shrink-0" />
                  <span>Photo Booth</span>
                </div>
                <div className="flex items-center gap-2 font-medium whitespace-nowrap">
                  <Gift className="w-4 h-4 text-rose-700 shrink-0" />
                  <span>Bespoke Reveals</span>
                </div>
                <div className="flex items-center gap-2 font-medium whitespace-nowrap">
                  <Lock className="w-4 h-4 text-rose-700 shrink-0" />
                  <span>Private Access</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* THE FOUR SIGNATURE SURPRISE EXPERIENCES */}
      <section id="categories" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
        <div className="max-w-2xl mb-10">
          <p className="text-xs font-medium uppercase tracking-widest text-rose-700 mb-2">
            Signature Collection <span aria-hidden="true">·</span> 4 Categories, 4 Worlds
          </p>
          <h2 className="font-serif-romantic text-3xl sm:text-4xl font-bold text-stone-950 text-balance">
            Every occasion opens its own dedicated digital world
          </h2>
          <p className="text-sm sm:text-base text-stone-600 mt-2">
            Each category comes exclusively paired with one original experience engineered from the ground up for that milestone. Preview any world live below.
          </p>
        </div>

        {bootstrapLoading && categories.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-96 rounded-2xl border border-stone-200 bg-white animate-pulse p-6" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-7">
            {categories.map((cat, idx) => {
              const spec = getCanonicalSpec(cat.slug);
              const coverSrc = getCategoryCoverImage(cat.slug);
              const hasFailed = Boolean(failedCovers[cat.slug]);

              return (
                <article
                  key={cat.id}
                  className="rounded-2xl border border-stone-200 bg-white overflow-hidden flex flex-col justify-between hover:border-stone-300 hover:shadow-md transition-all"
                >
                  <div>
                    {/* 4:3 Cover Visual */}
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-stone-100">
                      {!hasFailed ? (
                        <img
                          src={coverSrc}
                          alt={`${cat.name} — ${spec.themeName}`}
                          referrerPolicy="no-referrer"
                          onError={() => setFailedCovers((prev) => ({ ...prev, [cat.slug]: true }))}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div
                          className="w-full h-full flex items-center justify-center p-6 text-center"
                          style={{
                            background: `linear-gradient(135deg, ${spec.paletteSwatches[0]}, ${spec.paletteSwatches[1]})`,
                          }}
                        >
                          <span className="font-serif-romantic text-2xl font-bold text-white">
                            {spec.themeName}
                          </span>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                      <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-3 text-white">
                        <div>
                          <div className="text-xs text-white/85 font-medium">
                            0{idx + 1}. {cat.name}
                          </div>
                          <h3 className="font-serif-romantic text-2xl font-bold leading-tight">
                            {spec.themeName}
                          </h3>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-[11px] text-white/80">From</div>
                          <div className="text-lg font-bold tabular-nums">₹{cat.basePrice}</div>
                        </div>
                      </div>
                    </div>

                    {/* Details */}
                    <div className="p-6 space-y-4">
                      <div className="flex items-center justify-between gap-3 text-xs text-stone-500">
                        <span className="truncate">{spec.themeSubtitle}</span>
                        <div className="flex items-center gap-1.5 shrink-0" aria-label="Theme color palette">
                          {spec.paletteSwatches.map((hex) => (
                            <span
                              key={hex}
                              className="w-3.5 h-3.5 rounded-full border border-stone-300"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                      </div>

                      <p className="text-sm text-stone-600 leading-relaxed">{cat.description}</p>

                      {cat.features && cat.features.length > 0 && (
                        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 pt-3 border-t border-stone-100 text-xs text-stone-700">
                          {cat.features.slice(0, 4).map((feat) => (
                            <li key={feat} className="flex items-center gap-2">
                              <Check className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                              <span className="truncate">{feat}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  <div className="px-6 pb-6 pt-3 border-t border-stone-100 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => navigateTo(`/order?category=${encodeURIComponent(cat.id)}`)}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0"
                    >
                      Order Surprise
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTo(`/demo/${encodeURIComponent(cat.slug)}`)}
                      className="py-2.5 px-4 rounded-xl border border-stone-200 hover:bg-stone-50 text-stone-800 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5 text-rose-700 fill-rose-700" />
                      <span>Preview Experience</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* PRICING PACKAGES */}
      <section id="pricing" className="bg-[#FFF8F6] border-y border-stone-200/80 py-16 sm:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <p className="text-xs font-medium uppercase tracking-widest text-rose-700 mb-2">
              Transparent One-Time Pricing
            </p>
            <h2 className="font-serif-romantic text-3xl sm:text-4xl font-bold text-stone-950 text-balance">
              Choose the keepsake edition that fits your surprise
            </h2>
            <p className="text-sm sm:text-base text-stone-600 mt-2">
              Pay once via UPI. Every package includes full customization for your chosen occasion and your own private sharing link.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {packages.map((pkg) => (
              <div
                key={pkg.id}
                className={`rounded-2xl p-7 flex flex-col justify-between bg-white transition-all ${
                  pkg.isPopular
                    ? 'border-2 border-rose-700 shadow-lg'
                    : 'border border-stone-200'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-serif-romantic text-xl font-bold text-stone-950">
                      {pkg.name}
                    </h3>
                    {pkg.isPopular && (
                      <span className="text-xs font-semibold text-rose-700 whitespace-nowrap">
                        Most Chosen
                      </span>
                    )}
                  </div>

                  <p className="text-sm text-stone-600 leading-relaxed">{pkg.description}</p>

                  <div className="pt-2 pb-4 border-b border-stone-100 flex items-baseline gap-1.5">
                    <span className="font-serif-romantic text-4xl font-bold text-stone-950 tabular-nums">
                      ₹{pkg.price}
                    </span>
                    <span className="text-xs text-stone-500 tabular-nums">
                      one-time · {pkg.validityDays} days hosting
                    </span>
                  </div>

                  <ul className="space-y-2.5 text-sm text-stone-700">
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
                  className={`mt-7 w-full py-3 rounded-xl text-sm font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    pkg.isPopular
                      ? 'bg-rose-700 hover:bg-rose-600 text-white'
                      : 'bg-stone-900 hover:bg-stone-800 text-white'
                  }`}
                >
                  Select {pkg.name}
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how-it-works" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
        <div className="max-w-2xl mb-12">
          <p className="text-xs font-medium uppercase tracking-widest text-rose-700 mb-2">
            Simple & Secure Process
          </p>
          <h2 className="font-serif-romantic text-3xl sm:text-4xl font-bold text-stone-950 text-balance">
            From order to surprise reveal in four clear steps
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {HOW_IT_WORKS.map((item) => (
            <div
              key={item.step}
              className="rounded-2xl border border-stone-200 bg-white p-6 space-y-3"
            >
              <div className="font-serif-romantic text-3xl font-bold text-rose-700 tabular-nums">
                {item.step}
              </div>
              <h3 className="font-serif-romantic text-lg font-bold text-stone-950">
                {item.title}
              </h3>
              <p className="text-sm text-stone-600 leading-relaxed">{item.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* TESTIMONIALS */}
      <section className="bg-stone-950 text-stone-100 py-16 sm:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-medium uppercase tracking-widest text-rose-400 mb-2">
              Real Celebrations
            </p>
            <h2 className="font-serif-romantic text-3xl sm:text-4xl font-bold text-white text-balance">
              Crafted for couples and loved ones across India
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {TESTIMONIALS.map((t) => (
              <div
                key={t.name}
                className="rounded-2xl border border-stone-800 bg-stone-900/70 p-6 flex flex-col justify-between space-y-5"
              >
                <p className="text-sm text-stone-300 leading-relaxed font-serif-romantic italic">
                  "{t.quote}"
                </p>
                <div className="pt-4 border-t border-stone-800 flex items-center justify-between text-xs gap-2">
                  <div>
                    <div className="font-semibold text-white">{t.name}</div>
                    <div className="text-stone-400">{t.city}</div>
                  </div>
                  <div className="text-rose-300 font-medium text-right">{t.occasion}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="max-w-4xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
        <div className="text-center mb-10">
          <p className="text-xs font-medium uppercase tracking-widest text-rose-700 mb-2">
            Frequently Asked Questions
          </p>
          <h2 className="font-serif-romantic text-3xl sm:text-4xl font-bold text-stone-950">
            Everything you might want to know
          </h2>
        </div>

        <div className="space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={item.q}
                className="rounded-2xl border border-stone-200 bg-white overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 cursor-pointer hover:bg-stone-50 transition-colors"
                >
                  <span className="font-semibold text-sm sm:text-base text-stone-900">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-stone-500 shrink-0 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-6 pb-5 text-sm text-stone-600 leading-relaxed border-t border-stone-100 pt-3">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-stone-200 bg-[#FFF8F6]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-rose-700 text-white flex items-center justify-center">
                <Heart className="w-4 h-4 fill-white" />
              </div>
              <span className="font-serif-romantic text-xl font-bold text-stone-950">
                {brandName}
              </span>
            </div>
            <p className="text-sm text-stone-600 leading-relaxed">
              {settings?.tagline || 'Personalized Digital Surprises Crafted With Love.'}
            </p>
          </div>

          <div className="space-y-2.5 text-sm">
            <div className="font-semibold text-stone-900">Customer Support</div>
            <div className="flex items-center gap-2 text-stone-600">
              <Mail className="w-4 h-4 text-rose-700" />
              <span>{settings?.supportEmail || 'support@lovewish.in'}</span>
            </div>
            <div className="flex items-center gap-2 text-stone-600">
              <Phone className="w-4 h-4 text-rose-700" />
              <span className="tabular-nums">{settings?.supportPhone || '+91 98765 43210'}</span>
            </div>
            {settings?.whatsappNumber && (
              <div className="flex items-center gap-2 text-stone-600">
                <MessageCircle className="w-4 h-4 text-emerald-700" />
                <span className="tabular-nums">WhatsApp Support: +{settings.whatsappNumber}</span>
              </div>
            )}
          </div>

          <div className="space-y-2.5 text-sm">
            <div className="font-semibold text-stone-900">Platform Access</div>
            <div className="flex flex-col items-start gap-2">
              <button
                type="button"
                onClick={() => navigateTo('/order')}
                className="text-stone-600 hover:text-rose-700 cursor-pointer"
              >
                Place a New Order
              </button>
              <button
                type="button"
                onClick={() => navigateTo('/login')}
                className="text-stone-600 hover:text-rose-700 cursor-pointer"
              >
                Customer Login
              </button>
              <button
                type="button"
                onClick={() => navigateTo('/admin/login')}
                className="inline-flex items-center gap-1.5 text-stone-500 hover:text-stone-900 cursor-pointer text-xs pt-1"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Super Admin Portal</span>
              </button>
            </div>
          </div>
        </div>

        <div className="border-t border-stone-200/80 py-4 px-4 text-center text-xs text-stone-500">
          © {new Date().getFullYear()} {brandName}. All personalized surprises remain private to their creators and recipients.
        </div>
      </footer>
    </div>
  );
}

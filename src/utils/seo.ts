export interface SeoRouteMeta {
  title: string;
  description: string;
  robots: 'index, follow' | 'noindex, nofollow, noarchive' | 'noindex, nofollow';
  canonicalPath?: string;
  ogType?: 'website';
  isPublicIndexable: boolean;
  breadcrumbName?: string;
  isHome?: boolean;
  isNotFound?: boolean;
}

export const BRAND_NAME = 'Lovewish';
export const DEFAULT_BRAND_TITLE = 'Lovewish | Make Every Wish Special';
export const DEFAULT_BRAND_DESCRIPTION =
  "Craft personalized interactive digital surprises for Birthdays, Valentine's Day, Anniversaries, and Proposals with Lovewish — make every wish special.";
export const OG_IMAGE_PATH = '/og-image.jpg';
export const OG_IMAGE_ALT = 'Lovewish — Make Every Wish Special';

export const HOME_FAQ_ITEMS = [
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
] as const;

export const SITEMAP_PUBLIC_PATHS = [
  '/',
  '/order',
  '/demo/birthday',
  '/demo/valentine',
  '/demo/marriage-anniversary',
  '/demo/proposal',
  '/privacy',
  '/terms',
] as const;

const DEMO_ROUTE_META: Record<string, SeoRouteMeta> = {
  birthday: {
    title: 'Birthday Surprise Interactive Demo | Lovewish',
    description:
      'Preview the interactive Birthday Surprise with Cupid bow blossom reveal, blow-out candle cake, wish balloons, photos, and music on Lovewish.',
    robots: 'index, follow',
    canonicalPath: '/demo/birthday',
    ogType: 'website',
    isPublicIndexable: true,
    breadcrumbName: 'Birthday Surprise Demo',
  },
  valentine: {
    title: "Valentine's Day Surprise Demo | Lovewish",
    description:
      "Preview the Eternal Love Letter Valentine's Day surprise featuring a wax-sealed envelope, flower bouquet, memory book, Polaroids, and music.",
    robots: 'index, follow',
    canonicalPath: '/demo/valentine',
    ogType: 'website',
    isPublicIndexable: true,
    breadcrumbName: "Valentine's Day Surprise Demo",
  },
  'marriage-anniversary': {
    title: 'Marriage Anniversary Surprise Demo | Lovewish',
    description:
      'Preview Our Forever Story marriage anniversary experience with interlocking gold rings, journey timeline, wedding album, vows, and music.',
    robots: 'index, follow',
    canonicalPath: '/demo/marriage-anniversary',
    ogType: 'website',
    isPublicIndexable: true,
    breadcrumbName: 'Marriage Anniversary Demo',
  },
  proposal: {
    title: 'Proposal Surprise Interactive Demo | Lovewish',
    description:
      'Preview The Big Question proposal experience with starlit mystery hints, velvet engagement ring box reveal, memories, and interactive finale.',
    robots: 'index, follow',
    canonicalPath: '/demo/proposal',
    ogType: 'website',
    isPublicIndexable: true,
    breadcrumbName: 'Proposal Surprise Demo',
  },
};

function resolveCanonicalDemoSlug(rawSlug: string): keyof typeof DEMO_ROUTE_META | null {
  const lower = rawSlug.toLowerCase();
  if (lower === 'birthday' || lower === 'celebration-experience') return 'birthday';
  if (lower === 'valentine' || lower === 'eternal-love-letter') return 'valentine';
  if (lower === 'marriage-anniversary' || lower === 'our-forever-story') return 'marriage-anniversary';
  if (lower === 'proposal' || lower === 'the-big-question') return 'proposal';
  return null;
}

export function normalizeSeoPathname(pathname: string): string {
  const raw = (pathname || '/').split('?')[0].split('#')[0] || '/';
  if (raw === '' || raw === '/') return '/';
  return raw.replace(/\/+$/, '') || '/';
}

export function getRouteSeoMeta(pathname: string): SeoRouteMeta {
  const path = normalizeSeoPathname(pathname);

  if (path === '/') {
    return {
      title: DEFAULT_BRAND_TITLE,
      description: DEFAULT_BRAND_DESCRIPTION,
      robots: 'index, follow',
      canonicalPath: '/',
      ogType: 'website',
      isPublicIndexable: true,
      isHome: true,
    };
  }

  if (path === '/order') {
    return {
      title: 'Order a Personalized Surprise | Lovewish',
      description:
        "Choose your occasion theme and package to create a private interactive digital surprise link for Birthdays, Valentine's, Anniversaries, or Proposals.",
      robots: 'index, follow',
      canonicalPath: '/order',
      ogType: 'website',
      isPublicIndexable: true,
      breadcrumbName: 'Order Surprise',
    };
  }

  if (path === '/privacy') {
    return {
      title: 'Privacy Policy | Lovewish',
      description:
        'Learn how Lovewish collects, protects, and uses your personal details, UPI verification records, and uploaded surprise memories.',
      robots: 'index, follow',
      canonicalPath: '/privacy',
      ogType: 'website',
      isPublicIndexable: true,
      breadcrumbName: 'Privacy Policy',
    };
  }

  if (path === '/terms') {
    return {
      title: 'Terms of Service | Lovewish',
      description:
        'Review Lovewish terms covering orders, UPI payment verification, refund eligibility, acceptable content, and surprise hosting.',
      robots: 'index, follow',
      canonicalPath: '/terms',
      ogType: 'website',
      isPublicIndexable: true,
      breadcrumbName: 'Terms of Service',
    };
  }

  if (path.startsWith('/demo/')) {
    const rawSlug = path.slice('/demo/'.length).split('/')[0] || '';
    const canonicalSlug = resolveCanonicalDemoSlug(rawSlug);
    if (canonicalSlug) {
      return DEMO_ROUTE_META[canonicalSlug];
    }
    return DEMO_ROUTE_META.birthday;
  }

  if (path === '/login') {
    return {
      title: 'Customer Login | Lovewish',
      description: 'Sign in to your private Lovewish customer studio to edit and share your personalized surprise.',
      robots: 'noindex, nofollow, noarchive',
      isPublicIndexable: false,
    };
  }

  if (path === '/setup-password') {
    return {
      title: 'Set Up Your Password | Lovewish',
      description: 'Create your private password to activate your Lovewish customer dashboard and surprise studio.',
      robots: 'noindex, nofollow, noarchive',
      isPublicIndexable: false,
    };
  }

  if (path === '/dashboard') {
    return {
      title: 'Customer Dashboard | Lovewish',
      description: 'Manage your private Lovewish orders, surprise projects, and sharing links.',
      robots: 'noindex, nofollow, noarchive',
      isPublicIndexable: false,
    };
  }

  if (path.startsWith('/customize/')) {
    return {
      title: 'Surprise Studio Customizer | Lovewish',
      description: 'Customize letters, photos, videos, and music inside your private Lovewish surprise studio.',
      robots: 'noindex, nofollow, noarchive',
      isPublicIndexable: false,
    };
  }

  if (path.startsWith('/pay/')) {
    return {
      title: 'Complete Order Payment | Lovewish',
      description: 'Complete and verify UPI payment for your Lovewish surprise order.',
      robots: 'noindex, nofollow, noarchive',
      isPublicIndexable: false,
    };
  }

  if (path === '/admin/login') {
    return {
      title: 'Admin Sign In | Lovewish',
      description: 'Restricted administrator sign-in for Lovewish platform management.',
      robots: 'noindex, nofollow, noarchive',
      isPublicIndexable: false,
    };
  }

  if (path === '/admin') {
    return {
      title: 'Super Admin Console | Lovewish',
      description: 'Private Lovewish platform administration console.',
      robots: 'noindex, nofollow, noarchive',
      isPublicIndexable: false,
    };
  }

  if (path.startsWith('/s/')) {
    return {
      title: 'A Special Surprise For You | Lovewish',
      description: 'Open your private personalized interactive digital surprise crafted on Lovewish.',
      robots: 'noindex, nofollow, noarchive',
      isPublicIndexable: false,
    };
  }

  return {
    title: 'Page Not Found | Lovewish',
    description: 'The page you are looking for could not be found. Return to Lovewish to explore our interactive digital surprises.',
    robots: 'noindex, nofollow',
    isPublicIndexable: false,
    isNotFound: true,
  };
}

export function buildJsonLdForRoute(meta: SeoRouteMeta, origin: string): Record<string, unknown> | null {
  if (!meta.isPublicIndexable) return null;

  const cleanOrigin = origin.replace(/\/+$/, '');
  const logoUrl = `${cleanOrigin}/pwa-512x512.png`;
  const ogImageUrl = `${cleanOrigin}${OG_IMAGE_PATH}`;

  if (meta.isHome) {
    return {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Organization',
          '@id': `${cleanOrigin}/#organization`,
          name: BRAND_NAME,
          url: `${cleanOrigin}/`,
          logo: {
            '@type': 'ImageObject',
            url: logoUrl,
            width: 512,
            height: 512,
          },
          description: DEFAULT_BRAND_DESCRIPTION,
        },
        {
          '@type': 'WebSite',
          '@id': `${cleanOrigin}/#website`,
          name: BRAND_NAME,
          alternateName: DEFAULT_BRAND_TITLE,
          url: `${cleanOrigin}/`,
          publisher: { '@id': `${cleanOrigin}/#organization` },
        },
        {
          '@type': 'WebApplication',
          '@id': `${cleanOrigin}/#webapp`,
          name: BRAND_NAME,
          alternateName: DEFAULT_BRAND_TITLE,
          url: `${cleanOrigin}/`,
          image: ogImageUrl,
          applicationCategory: 'LifestyleApplication',
          operatingSystem: 'All',
          description: DEFAULT_BRAND_DESCRIPTION,
          publisher: { '@id': `${cleanOrigin}/#organization` },
        },
        {
          '@type': 'FAQPage',
          '@id': `${cleanOrigin}/#faq`,
          mainEntity: HOME_FAQ_ITEMS.map((item) => ({
            '@type': 'Question',
            name: item.q,
            acceptedAnswer: {
              '@type': 'Answer',
              text: item.a,
            },
          })),
        },
      ],
    };
  }

  if (meta.canonicalPath && meta.breadcrumbName) {
    return {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            {
              '@type': 'ListItem',
              position: 1,
              name: BRAND_NAME,
              item: `${cleanOrigin}/`,
            },
            {
              '@type': 'ListItem',
              position: 2,
              name: meta.breadcrumbName,
              item: `${cleanOrigin}${meta.canonicalPath}`,
            },
          ],
        },
      ],
    };
  }

  return null;
}

function upsertMetaTag(attr: 'name' | 'property', key: string, content: string): void {
  const selector = `meta[${attr}="${key}"]`;
  let tag = document.head.querySelector(selector) as HTMLMetaElement | null;
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attr, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

function upsertCanonicalLink(href: string | null): void {
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!href) {
    if (link) link.remove();
    return;
  }
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function upsertJsonLd(data: Record<string, unknown> | null): void {
  const existingScripts = Array.from(
    document.head.querySelectorAll('script[type="application/ld+json"]')
  );
  if (!data) {
    existingScripts.forEach((s) => s.remove());
    return;
  }

  let primary = document.getElementById('lw-jsonld') as HTMLScriptElement | null;
  if (!primary) {
    primary = document.createElement('script');
    primary.type = 'application/ld+json';
    primary.id = 'lw-jsonld';
    document.head.appendChild(primary);
  }
  primary.textContent = JSON.stringify(data);

  for (const script of existingScripts) {
    if (script !== primary) {
      script.remove();
    }
  }
}

export function applyDocumentSeo(meta: SeoRouteMeta): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const origin = window.location.origin;
  const canonicalUrl = meta.canonicalPath ? `${origin}${meta.canonicalPath}` : null;
  const shareUrl = canonicalUrl || `${origin}${normalizeSeoPathname(window.location.pathname)}`;
  const ogImageUrl = `${origin}${OG_IMAGE_PATH}`;

  document.title = meta.title;
  upsertMetaTag('name', 'description', meta.description);
  upsertMetaTag('name', 'robots', meta.robots);

  upsertCanonicalLink(canonicalUrl);

  upsertMetaTag('property', 'og:type', meta.ogType || 'website');
  upsertMetaTag('property', 'og:site_name', BRAND_NAME);
  upsertMetaTag('property', 'og:locale', 'en_IN');
  upsertMetaTag('property', 'og:title', meta.title);
  upsertMetaTag('property', 'og:description', meta.description);
  upsertMetaTag('property', 'og:url', shareUrl);
  upsertMetaTag('property', 'og:image', ogImageUrl);
  upsertMetaTag('property', 'og:image:alt', OG_IMAGE_ALT);

  upsertMetaTag('name', 'twitter:card', 'summary_large_image');
  upsertMetaTag('name', 'twitter:title', meta.title);
  upsertMetaTag('name', 'twitter:description', meta.description);
  upsertMetaTag('name', 'twitter:image', ogImageUrl);
  upsertMetaTag('name', 'twitter:image:alt', OG_IMAGE_ALT);

  upsertJsonLd(buildJsonLdForRoute(meta, origin));
}

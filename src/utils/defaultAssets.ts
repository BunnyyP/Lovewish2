import heroLoveWishImg from '../assets/images/hero_lovewish_platform_1797354752097.jpg';
import memoryCafeImg from '../assets/images/memory_cafe_date_1797354751238.jpg';
import memoryStargazingImg from '../assets/images/memory_stargazing_night_1797354752502.jpg';
import memoryRoadtripImg from '../assets/images/memory_roadtrip_sunset_1797354752512.jpg';
import surpriseRosesImg from '../assets/images/surprise_roses_gift_1797354752313.jpg';
import birthdayCoverImg from '../assets/images/birthday_celebration_cover_1797419514314.jpg';
import valentineCoverImg from '../assets/images/valentine_letter_cover_1797419515067.jpg';
import anniversaryCoverImg from '../assets/images/anniversary_forever_cover_1797419515326.jpg';
import proposalCoverImg from '../assets/images/proposal_question_cover_1797419515660.jpg';
import { CanonicalOccasionSlug, SurpriseConfig } from '../types';

export const DEFAULT_MEDIA_ASSETS = {
  heroLoveWishImg,
  memoryCafeImg,
  memoryStargazingImg,
  memoryRoadtripImg,
  surpriseRosesImg,
  birthdayCoverImg,
  valentineCoverImg,
  anniversaryCoverImg,
  proposalCoverImg,
};

export const CATEGORY_COVER_IMAGES: Record<CanonicalOccasionSlug, string> = {
  birthday: birthdayCoverImg,
  valentine: valentineCoverImg,
  'marriage-anniversary': anniversaryCoverImg,
  proposal: proposalCoverImg,
};

export function getCategoryCoverImage(slug?: string): string {
  if (slug && slug in CATEGORY_COVER_IMAGES) {
    return CATEGORY_COVER_IMAGES[slug as CanonicalOccasionSlug];
  }
  return valentineCoverImg;
}

const ASSET_TOKEN_MAP: Record<string, string> = {
  'default:hero': heroLoveWishImg,
  'default:cafe': memoryCafeImg,
  'default:stargazing': memoryStargazingImg,
  'default:roadtrip': memoryRoadtripImg,
  'default:roses': surpriseRosesImg,
  'default:birthday-cover': birthdayCoverImg,
  'default:valentine-cover': valentineCoverImg,
  'default:anniversary-cover': anniversaryCoverImg,
  'default:proposal-cover': proposalCoverImg,
};

export function isSafeMediaUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('data:text/html') ||
    lower.startsWith('data:image/svg+xml')
  ) {
    return false;
  }
  return (
    trimmed.startsWith('/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('blob:') ||
    lower.startsWith('data:image/') ||
    lower.startsWith('data:audio/') ||
    lower.startsWith('data:video/')
  );
}

/**
 * Resolves internal default:* asset tokens (or empty defaults) to bundled local image URLs.
 * Passes through safe /api/media/, data:, blob:, and valid http/https URLs unchanged.
 */
export function resolveAssetUrl(url?: string, fallback: string = memoryCafeImg): string {
  if (!url) return fallback;
  if (ASSET_TOKEN_MAP[url]) return ASSET_TOKEN_MAP[url];
  if (!isSafeMediaUrl(url)) return fallback;
  return url;
}

/**
 * Hydrates a SurpriseConfig loaded from the server/DB so all default asset tokens resolve
 * cleanly to bundled static assets without external stock URLs.
 */
export function hydrateSurpriseConfig(cfg: SurpriseConfig): SurpriseConfig {
  const fallbacks = [memoryCafeImg, memoryStargazingImg, memoryRoadtripImg, surpriseRosesImg];
  const exp = cfg.experience
    ? {
        ...cfg.experience,
        songArtworkUrl: cfg.experience.songArtworkUrl
          ? resolveAssetUrl(cfg.experience.songArtworkUrl, surpriseRosesImg)
          : cfg.experience.songArtworkUrl,
        storyPages: cfg.experience.storyPages?.map((pg, idx) =>
          pg.imageUrl ? { ...pg, imageUrl: resolveAssetUrl(pg.imageUrl, fallbacks[idx % fallbacks.length]) } : pg
        ),
        places: cfg.experience.places?.map((pl, idx) =>
          pl.imageUrl ? { ...pl, imageUrl: resolveAssetUrl(pl.imageUrl, fallbacks[idx % fallbacks.length]) } : pl
        ),
        dreams: cfg.experience.dreams?.map((dr, idx) =>
          dr.imageUrl ? { ...dr, imageUrl: resolveAssetUrl(dr.imageUrl, fallbacks[idx % fallbacks.length]) } : dr
        ),
        journeyTimeline: cfg.experience.journeyTimeline?.map((jt, idx) =>
          jt.imageUrl ? { ...jt, imageUrl: resolveAssetUrl(jt.imageUrl, fallbacks[idx % fallbacks.length]) } : jt
        ),
      }
    : undefined;

  return {
    ...cfg,
    polaroids: (cfg.polaroids || []).map((p, idx) => ({
      ...p,
      url: resolveAssetUrl(p.url, fallbacks[idx % fallbacks.length]),
    })),
    surpriseBoxMediaUrl:
      cfg.surpriseBoxMediaType === 'image'
        ? resolveAssetUrl(cfg.surpriseBoxMediaUrl, surpriseRosesImg)
        : cfg.surpriseBoxMediaUrl,
    ...(exp ? { experience: exp } : {}),
  };
}

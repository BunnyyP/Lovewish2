import { CanonicalOccasionSlug, SurpriseConfig } from '../../types';
import { DEFAULT_MEDIA_ASSETS, resolveAssetUrl } from '../../utils/defaultAssets';

export type BookAmbientMotif = 'confetti' | 'petals' | 'floral' | 'stars';

export interface LoveBookThemeSpec {
  occasion: CanonicalOccasionSlug;
  editionLabel: string;
  defaultCoverTitle: string;
  coverPrompt: string;
  coverBgStyle: string;
  backCoverBgStyle: string;
  spineBgStyle: string;
  coverBorderColor: string;
  foilColor: string;
  foilTextClass: string;
  coverTextClass: string;
  coverSubTextClass: string;
  paperBgClass: string;
  paperAltBgClass: string;
  paperBorderColor: string;
  inkClass: string;
  inkMutedClass: string;
  accentTextClass: string;
  accentRuleClass: string;
  ctaBgClass: string;
  ctaTextClass: string;
  stageBgClass: string;
  stageBorderClass: string;
  stageHeadingClass: string;
  headingFontClass: string;
  scriptFontClass: string;
  bodyFontClass: string;
  ambientMotif: BookAmbientMotif;
  ribbonColor: string;
}

export interface LoveBookHighlight {
  title: string;
  text: string;
}

export interface LoveBookPage {
  id: string;
  sideRole:
    | 'dedication'
    | 'letter'
    | 'memory'
    | 'reasons'
    | 'milestone'
    | 'confession'
    | 'proposal'
    | 'finale';
  chapterTag: string;
  title: string;
  subtitle?: string;
  body: string;
  quote?: string;
  dateLabel?: string;
  locationLabel?: string;
  photoUrl?: string;
  photoCaption?: string;
  fontMode: 'handwriting' | 'serif';
  highlights?: LoveBookHighlight[];
  signature?: string;
}

export interface CompiledLoveBook {
  theme: LoveBookThemeSpec;
  recipient: string;
  sender: string;
  coverTitle: string;
  coverSubtitle: string;
  coverAuthor: string;
  coverEdition: string;
  coverPrompt: string;
  pages: LoveBookPage[];
}

export function normalizeBookOccasion(occasion?: string): CanonicalOccasionSlug {
  if (
    occasion === 'birthday' ||
    occasion === 'valentine' ||
    occasion === 'marriage-anniversary' ||
    occasion === 'proposal'
  ) {
    return occasion;
  }
  return 'valentine';
}

export function getLoveBookThemeSpec(occasion?: string): LoveBookThemeSpec {
  const key = normalizeBookOccasion(occasion);
  switch (key) {
    case 'birthday':
      return {
        occasion: 'birthday',
        editionLabel: 'Birthday Celebration Edition',
        defaultCoverTitle: 'A Little Book Full of Joy',
        coverPrompt: 'Tap to Open Your Birthday Book ❤️',
        coverBgStyle:
          'linear-gradient(145deg, #F6A5C0 0%, #D4235C 54%, #9E0F3E 100%)',
        backCoverBgStyle:
          'linear-gradient(145deg, #9E0F3E 0%, #7C0A30 100%)',
        spineBgStyle:
          'linear-gradient(90deg, #74082C 0%, #B81A4E 55%, #F08CAE 100%)',
        coverBorderColor: 'rgba(255, 224, 158, 0.72)',
        foilColor: '#FFE8B6',
        foilTextClass: 'text-[#FFE8B6]',
        coverTextClass: 'text-[#FFFDF9]',
        coverSubTextClass: 'text-[#FFE4EE]',
        paperBgClass: 'bg-gradient-to-br from-[#FFFCF9] via-[#FFF6EE] to-[#FFEFE4]',
        paperAltBgClass: 'bg-gradient-to-bl from-[#FFFCF9] via-[#FFF6EE] to-[#FDECE4]',
        paperBorderColor: 'rgba(212, 35, 92, 0.22)',
        inkClass: 'text-[#3A1422]',
        inkMutedClass: 'text-[#7A4A55]',
        accentTextClass: 'text-[#A80F43]',
        accentRuleClass: 'from-[#E8A23D] via-[#D4235C] to-transparent',
        ctaBgClass: 'bg-[#FFE8B6] hover:bg-[#FFF1CC]',
        ctaTextClass: 'text-[#5A0B26]',
        stageBgClass:
          'bg-gradient-to-b from-[#FFF3EA]/80 via-[#FFEBE3]/70 to-[#FFF6EE]/80',
        stageBorderClass: 'border-[#D4235C]/20',
        stageHeadingClass: 'text-[#3A1422]',
        headingFontClass: 'font-fraunces',
        scriptFontClass: 'font-handwriting',
        bodyFontClass: 'font-lora',
        ambientMotif: 'confetti',
        ribbonColor: '#E8A23D',
      };

    case 'marriage-anniversary':
      return {
        occasion: 'marriage-anniversary',
        editionLabel: 'Marriage Anniversary Heirloom',
        defaultCoverTitle: 'Our Forever Story',
        coverPrompt: 'Tap to Open Our Memory Book ❤️',
        coverBgStyle:
          'linear-gradient(145deg, #FBF6EC 0%, #EFE2C8 56%, #DEC79C 100%)',
        backCoverBgStyle:
          'linear-gradient(145deg, #D9C092 0%, #C3A46B 100%)',
        spineBgStyle:
          'linear-gradient(90deg, #9A742B 0%, #C8A45D 50%, #EAD8B1 100%)',
        coverBorderColor: 'rgba(154, 116, 43, 0.58)',
        foilColor: '#8B6520',
        foilTextClass: 'text-[#8B6520]',
        coverTextClass: 'text-[#1C1917]',
        coverSubTextClass: 'text-[#574A3E]',
        paperBgClass: 'bg-gradient-to-br from-[#FFFDF9] via-[#FAF6EE] to-[#F4EBDC]',
        paperAltBgClass: 'bg-gradient-to-bl from-[#FFFDF9] via-[#FAF6EE] to-[#F3E9D8]',
        paperBorderColor: 'rgba(184, 146, 74, 0.34)',
        inkClass: 'text-[#1C1917]',
        inkMutedClass: 'text-[#6B5D52]',
        accentTextClass: 'text-[#9A742B]',
        accentRuleClass: 'from-[#B8924A] via-[#DFC9A6] to-transparent',
        ctaBgClass: 'bg-[#1C1917] hover:bg-[#2E2926]',
        ctaTextClass: 'text-[#F3DC9E]',
        stageBgClass:
          'bg-gradient-to-b from-[#F8F2E7] via-[#F2E8D8] to-[#FAF7F2]',
        stageBorderClass: 'border-[#DFC9A6]',
        stageHeadingClass: 'text-[#1C1917]',
        headingFontClass: 'font-cinzel',
        scriptFontClass: 'font-cormorant italic',
        bodyFontClass: 'font-lora',
        ambientMotif: 'floral',
        ribbonColor: '#B8924A',
      };

    case 'proposal':
      return {
        occasion: 'proposal',
        editionLabel: 'Starlit Proposal Edition',
        defaultCoverTitle: 'Written Under The Stars',
        coverPrompt: 'Tap to Open Your Love Book ❤️',
        coverBgStyle:
          'linear-gradient(145deg, #2B174D 0%, #190D35 55%, #0D071E 100%)',
        backCoverBgStyle:
          'linear-gradient(145deg, #100824 0%, #070412 100%)',
        spineBgStyle:
          'linear-gradient(90deg, #070312 0%, #241345 55%, #46267A 100%)',
        coverBorderColor: 'rgba(242, 210, 155, 0.65)',
        foilColor: '#F2D29B',
        foilTextClass: 'text-[#F2D29B]',
        coverTextClass: 'text-[#FAF6F0]',
        coverSubTextClass: 'text-[#DDD1EC]',
        paperBgClass: 'bg-gradient-to-br from-[#FFFDF9] via-[#FAF6EE] to-[#F2ECF7]',
        paperAltBgClass: 'bg-gradient-to-bl from-[#FFFDF9] via-[#FAF6EE] to-[#EFE8F6]',
        paperBorderColor: 'rgba(136, 94, 189, 0.28)',
        inkClass: 'text-[#1E1433]',
        inkMutedClass: 'text-[#5C4B78]',
        accentTextClass: 'text-[#6D28D9]',
        accentRuleClass: 'from-[#D4AF37] via-[#7C3AED] to-transparent',
        ctaBgClass: 'bg-[#F2D29B] hover:bg-[#F7DFB3]',
        ctaTextClass: 'text-[#190D35]',
        stageBgClass:
          'bg-gradient-to-b from-[#0E132B]/90 via-[#151232]/90 to-[#0B1021]/95',
        stageBorderClass: 'border-[#F2D29B]/30',
        stageHeadingClass: 'text-[#FAF6F0]',
        headingFontClass: 'font-serif-romantic',
        scriptFontClass: 'font-handwriting',
        bodyFontClass: 'font-cormorant',
        ambientMotif: 'stars',
        ribbonColor: '#F2D29B',
      };

    case 'valentine':
    default:
      return {
        occasion: 'valentine',
        editionLabel: "Valentine's Keepsake Edition",
        defaultCoverTitle: 'A Little Book Full of Love',
        coverPrompt: 'Tap to Open Your Love Book ❤️',
        coverBgStyle:
          'linear-gradient(145deg, #881337 0%, #630C27 56%, #3D0617 100%)',
        backCoverBgStyle:
          'linear-gradient(145deg, #420719 0%, #2B0410 100%)',
        spineBgStyle:
          'linear-gradient(90deg, #27030E 0%, #5B0B23 55%, #8D1539 100%)',
        coverBorderColor: 'rgba(212, 175, 55, 0.68)',
        foilColor: '#FDE68A',
        foilTextClass: 'text-[#FDE68A]',
        coverTextClass: 'text-[#FFFDF9]',
        coverSubTextClass: 'text-rose-100/90',
        paperBgClass: 'bg-gradient-to-br from-[#FFFDF9] via-[#FAF5EC] to-[#F5EBDC]',
        paperAltBgClass: 'bg-gradient-to-bl from-[#FFFDF9] via-[#FAF5EC] to-[#F4E9DA]',
        paperBorderColor: 'rgba(180, 128, 70, 0.3)',
        inkClass: 'text-[#2C1810]',
        inkMutedClass: 'text-[#6E4F43]',
        accentTextClass: 'text-[#881337]',
        accentRuleClass: 'from-[#881337] via-[#D4AF37] to-transparent',
        ctaBgClass: 'bg-[#FDE68A] hover:bg-[#FEF08A]',
        ctaTextClass: 'text-[#3E0D1D]',
        stageBgClass:
          'bg-gradient-to-b from-[#FAF5EC] via-[#F4EADE] to-[#FAF6F0]',
        stageBorderClass: 'border-[#DFC9A6]',
        stageHeadingClass: 'text-[#3E0D1D]',
        headingFontClass: 'font-cormorant',
        scriptFontClass: 'font-handwriting',
        bodyFontClass: 'font-lora',
        ambientMotif: 'petals',
        ribbonColor: '#9F1239',
      };
  }
}

function shortenText(raw: string | undefined, maxChars: number, fallback: string): string {
  const cleaned = (raw || '').replace(/\r\n/g, '\n').trim();
  if (!cleaned) return fallback;
  if (cleaned.length <= maxChars) return cleaned;
  return `${cleaned.slice(0, maxChars - 3).trim().replace(/[,;:\s]+$/, '')}...`;
}

export function buildLoveBookData(config: SurpriseConfig): CompiledLoveBook {
  const occasion = normalizeBookOccasion(config.occasionCategory);
  const theme = getLoveBookThemeSpec(occasion);
  const exp = config.experience || {};

  const recipient = config.recipientName?.trim() || 'My Favorite Soul';
  const sender = config.senderName?.trim() || 'With Love';

  const validPhotos = (config.polaroids || []).filter((p) => Boolean(p.url?.trim()));
  const photo1 = validPhotos[0];
  const photo2 = validPhotos[1] || validPhotos[0];

  const reasons = (config.reasons || []).filter((r) => Boolean(r.title?.trim() || r.message?.trim()));

  const coverTitle =
    occasion === 'marriage-anniversary'
      ? `The Forever Book of ${sender} & ${recipient}`
      : occasion === 'proposal'
        ? `Written For ${recipient}`
        : theme.defaultCoverTitle;

  const coverSubtitle =
    exp.loveBookCoverSubtitle?.trim() || `Made Especially for ${recipient}`;

  const coverAuthor = `Sealed with love by ${sender}`;

  if (occasion === 'birthday') {
    const milestone = exp.birthdayAgeOrMilestone?.trim() || 'Another Radiant Year';
    const letterText = shortenText(
      config.loveLetterBody,
      440,
      `Happy Birthday, ${recipient}! Today is a celebration of the warmth, laughter, and quiet magic you carry into every room you enter.`
    );
    const shortWish =
      exp.birthdayWishMessage?.trim() ||
      `Here is to a year where every wish you make under candlelight turns into your favorite memory.`;

    const wishHighlights: LoveBookHighlight[] =
      reasons.length > 0
        ? reasons.slice(0, 3).map((r) => ({ title: r.title, text: shortenText(r.message, 95, '') }))
        : [
            { title: 'Endless Joy', text: 'Mornings filled with warmth and spontaneous laughter.' },
            { title: 'Bold Adventures', text: 'New horizons and stories worth remembering forever.' },
            { title: 'Soft Comfort', text: 'Knowing you are deeply cherished in every season.' },
          ];

    const pages: LoveBookPage[] = [
      {
        id: 'bday-p1',
        sideRole: 'dedication',
        chapterTag: 'Dedication',
        title: `For ${recipient}`,
        subtitle: milestone,
        body: `Open these pages slowly, ${recipient}. Inside lives a small collection of birthday wishes, captured moments, and gratitude written just for you on your special day.`,
        quote: shortWish,
        dateLabel: config.birthdayDate || undefined,
        fontMode: 'handwriting',
        signature: `Always cheering for you, ${sender}`,
      },
      {
        id: 'bday-p2',
        sideRole: 'letter',
        chapterTag: 'Chapter I • Birthday Letter',
        title: config.loveLetterTitle?.trim() || 'To The One Who Brightens Every Room',
        body: letterText,
        fontMode: 'serif',
        signature: sender,
      },
      {
        id: 'bday-p3',
        sideRole: 'memory',
        chapterTag: 'Chapter II • Captured Moment',
        title: photo1?.caption?.trim() || 'A Frame Worth Keeping',
        dateLabel: photo1?.date || undefined,
        locationLabel: photo1?.location || undefined,
        photoUrl: resolveAssetUrl(photo1?.url || DEFAULT_MEDIA_ASSETS.memoryCafeImg),
        photoCaption: photo1?.caption || 'Sunlit laughter together',
        body:
          photo1?.noteOnBack?.trim() ||
          `Out of all the days we have shared, memories like this remind me how effortless it feels whenever you are near.`,
        fontMode: 'serif',
      },
      {
        id: 'bday-p4',
        sideRole: 'reasons',
        chapterTag: 'Chapter III • Birthday Wishes',
        title: `What I Celebrate About You`,
        body: `Three wishes and truths I hope you carry into this bright new year:`,
        highlights: wishHighlights,
        fontMode: 'serif',
      },
      {
        id: 'bday-p5',
        sideRole: 'memory',
        chapterTag: 'Chapter IV • Looking Ahead',
        title: photo2?.caption?.trim() || 'For All The Chapters Still Unwritten',
        dateLabel: photo2?.date || undefined,
        locationLabel: photo2?.location || undefined,
        photoUrl: resolveAssetUrl(photo2?.url || DEFAULT_MEDIA_ASSETS.memoryRoadtripImg),
        photoCaption: photo2?.caption || 'Golden days waiting ahead',
        body:
          exp.giftBoxSurpriseNote?.trim() ||
          photo2?.noteOnBack?.trim() ||
          `May this year bring gentle mornings, unforgettable trips, and moments that make you smile just like this frame.`,
        fontMode: 'serif',
      },
      {
        id: 'bday-p6',
        sideRole: 'finale',
        chapterTag: 'Final Page • Make A Wish',
        title: config.finaleMessageTitle?.trim() || `Happy Birthday, ${recipient}`,
        body:
          exp.loveBookClosingNote?.trim() ||
          shortenText(
            config.finaleMessageBody,
            240,
            'Here is to a year that blooms with joy, soft mornings, and every dream worth celebrating.'
          ),
        quote: config.finalePromise?.trim() || 'Close your eyes, make your wish, and turn the page into your brightest year yet.',
        fontMode: 'handwriting',
        signature: `With all my love, ${sender}`,
      },
    ];

    return {
      theme,
      recipient,
      sender,
      coverTitle,
      coverSubtitle,
      coverAuthor,
      coverEdition: theme.editionLabel,
      coverPrompt: theme.coverPrompt,
      pages,
    };
  }

  if (occasion === 'marriage-anniversary') {
    const weddingDate = exp.weddingDate || config.birthdayDate;
    const monogram =
      exp.coupleMonogram?.trim() ||
      `${(sender[0] || 'A').toUpperCase()} & ${(recipient[0] || 'B').toUpperCase()}`;
    const timeline = (exp.journeyTimeline || []).filter((t) => Boolean(t.title?.trim() || t.description?.trim()));
    const firstChapter = timeline[0];
    const secondChapter = timeline[1];

    const annivHighlights: LoveBookHighlight[] =
      reasons.length > 0
        ? reasons.slice(0, 3).map((r) => ({ title: r.title, text: shortenText(r.message, 90, '') }))
        : [
            { title: 'Quiet Mornings', text: 'Shared coffee before the day wakes up.' },
            { title: 'Unwavering Grace', text: 'Choosing patience, kindness, and teamwork every season.' },
            { title: 'Our Shared Home', text: 'Building a sanctuary woven from ordinary magic.' },
          ];

    const pages: LoveBookPage[] = [
      {
        id: 'anniv-p1',
        sideRole: 'dedication',
        chapterTag: exp.anniversaryNumber?.trim() || 'Heirloom Dedication',
        title: `${monogram} · Forever & Always`,
        dateLabel: weddingDate,
        locationLabel: exp.firstMeetingLocation || undefined,
        body: `Dedicated to ${recipient}—my partner in every sunrise, quiet evening, and milestone along the road we chose together.`,
        quote:
          exp.firstMeetingDate
            ? `From ${exp.firstMeetingDate} through every anniversary yet to come.`
            : 'Hand in hand through every chapter of our marriage.',
        fontMode: 'handwriting',
        signature: sender,
      },
      {
        id: 'anniv-p2',
        sideRole: 'milestone',
        chapterTag: 'Chapter I • How We Met',
        title: firstChapter?.title || 'Where Our Forever Began',
        dateLabel: exp.firstMeetingDate || firstChapter?.date || undefined,
        locationLabel: exp.firstMeetingLocation || firstChapter?.location || undefined,
        body: shortenText(
          exp.firstMeetingStory || firstChapter?.description,
          380,
          `From the moment our paths crossed, ordinary days quietly turned into a story worth keeping in gold leaf.`
        ),
        fontMode: 'serif',
      },
      {
        id: 'anniv-p3',
        sideRole: 'memory',
        chapterTag: secondChapter?.milestoneStage || 'Chapter II • Our Journey',
        title: secondChapter?.title || photo1?.caption || 'Walking Side By Side',
        dateLabel: secondChapter?.date || photo1?.date || undefined,
        locationLabel: secondChapter?.location || photo1?.location || undefined,
        photoUrl: resolveAssetUrl(
          secondChapter?.imageUrl || photo1?.url || DEFAULT_MEDIA_ASSETS.surpriseRosesImg
        ),
        photoCaption: secondChapter?.title || photo1?.caption || 'Cherished milestone',
        body: shortenText(
          secondChapter?.description || photo1?.noteOnBack,
          260,
          'Through every turn of the calendar, looking beside me and seeing you has remained my greatest blessing.'
        ),
        fontMode: 'serif',
      },
      {
        id: 'anniv-p4',
        sideRole: 'letter',
        chapterTag: 'Chapter III • Anniversary Vows',
        title: config.loveLetterTitle?.trim() || 'To My Beloved Spouse',
        body: shortenText(
          config.loveLetterBody,
          440,
          `Looking back at the day we promised forever, ${recipient}, thank you for every shared laugh, gentle word, and steady hand.`
        ),
        fontMode: 'serif',
        signature: sender,
      },
      {
        id: 'anniv-p5',
        sideRole: 'reasons',
        chapterTag: 'Chapter IV • Pillars Of Us',
        title: 'Treasures Of Our Marriage',
        body: `Three timeless promises I honor again today:`,
        highlights: annivHighlights,
        fontMode: 'serif',
      },
      {
        id: 'anniv-p6',
        sideRole: 'finale',
        chapterTag: 'Final Page • Our Forever',
        title: exp.futureTogetherTitle?.trim() || 'Still Choosing You Every Morning',
        body:
          exp.loveBookClosingNote?.trim() ||
          shortenText(
            exp.futureTogetherVision || config.finaleMessageBody,
            240,
            'More silver anniversaries, golden mornings, and growing gentler and prouder beside one another.'
          ),
        quote:
          exp.eternityClosingQuote?.trim() ||
          config.finalePromise?.trim() ||
          'Every year with you is my favorite chapter yet.',
        fontMode: 'handwriting',
        signature: `Forever yours, ${sender}`,
      },
    ];

    return {
      theme,
      recipient,
      sender,
      coverTitle,
      coverSubtitle,
      coverAuthor,
      coverEdition: theme.editionLabel,
      coverPrompt: theme.coverPrompt,
      pages,
    };
  }

  if (occasion === 'proposal') {
    const hints = (exp.mysteryHints || []).filter((h) => Boolean(h.trim()));
    const hintText =
      hints.length > 0
        ? hints.slice(0, 3).map((h, i) => `${i + 1}. ${h}`).join('\n\n')
        : `Think back to the quiet evening we lost track of time talking—every ordinary day since then has led gently to tonight.`;

    const reasonHighlights: LoveBookHighlight[] =
      reasons.length > 0
        ? reasons.slice(0, 3).map((r) => ({ title: r.title, text: shortenText(r.message, 90, '') }))
        : [
            { title: 'My Safe Harbor', text: 'With you, even silence feels like home.' },
            { title: 'Every Small Detail', text: 'The way you laugh before finishing a story.' },
            { title: 'Every Tomorrow', text: 'I cannot picture a single sunrise without you.' },
          ];

    const pages: LoveBookPage[] = [
      {
        id: 'prop-p1',
        sideRole: 'dedication',
        chapterTag: 'Prologue • Beneath The Stars',
        title: `For ${recipient}`,
        dateLabel: config.birthdayDate || undefined,
        body: `Before I ask you the most important question of my life, turn through these pages slowly. Every word inside belongs only to you.`,
        quote: 'Every path I walked led me straight to your hand.',
        fontMode: 'handwriting',
        signature: sender,
      },
      {
        id: 'prop-p2',
        sideRole: 'confession',
        chapterTag: 'Chapter I • Quiet Signs',
        title: 'How Tonight Found Us',
        body: shortenText(hintText, 380, hintText),
        fontMode: 'serif',
      },
      {
        id: 'prop-p3',
        sideRole: 'memory',
        chapterTag: 'Chapter II • Written In Memory',
        title: photo1?.caption?.trim() || 'When I Knew It Was You',
        dateLabel: photo1?.date || undefined,
        locationLabel: photo1?.location || undefined,
        photoUrl: resolveAssetUrl(photo1?.url || DEFAULT_MEDIA_ASSETS.memoryStargazingImg),
        photoCaption: photo1?.caption || 'Beneath our open sky',
        body:
          photo1?.noteOnBack?.trim() ||
          `Right around this moment, I realized I did not just want a season with you—I wanted every season to come.`,
        fontMode: 'serif',
      },
      {
        id: 'prop-p4',
        sideRole: 'letter',
        chapterTag: 'Chapter III • My Confession',
        title: config.loveLetterTitle?.trim() || 'Read This With All My Heart',
        body: shortenText(
          config.loveLetterBody,
          430,
          `${recipient}, when I picture my future—every quiet Sunday morning and every grand adventure—I only ever see you standing beside me.`
        ),
        fontMode: 'serif',
        signature: sender,
      },
      {
        id: 'prop-p5',
        sideRole: 'reasons',
        chapterTag: 'Chapter IV • Forever Reasons',
        title: 'Why My Heart Chose You',
        body: `Three truths written into my heart:`,
        highlights: reasonHighlights,
        fontMode: 'serif',
      },
      {
        id: 'prop-p6',
        sideRole: 'proposal',
        chapterTag: 'Final Page • The Question',
        title: exp.proposalQuestion?.trim() || `Will You Marry Me, ${recipient}?`,
        body:
          exp.loveBookClosingNote?.trim() ||
          shortenText(
            config.finaleMessageBody,
            220,
            'I want to build a lifetime of gentle mornings, laughter, and unwavering devotion beside you.'
          ),
        quote:
          config.finalePromise?.trim() ||
          'Say yes to forever—whenever you are ready, my heart is yours.',
        fontMode: 'handwriting',
        signature: `Always & Forever, ${sender}`,
      },
    ];

    return {
      theme,
      recipient,
      sender,
      coverTitle,
      coverSubtitle,
      coverAuthor,
      coverEdition: theme.editionLabel,
      coverPrompt: theme.coverPrompt,
      pages,
    };
  }

  // Default: Valentine's Day — Eternal Love Letter
  const storyPages = (exp.storyPages || []).filter(
    (p) => Boolean(p.title?.trim() || p.body?.trim() || p.imageUrl?.trim())
  );
  const story1 = storyPages[0];
  const story2 = storyPages[1];

  const valHighlights: LoveBookHighlight[] =
    reasons.length > 0
      ? reasons.slice(0, 3).map((r) => ({ title: r.title, text: shortenText(r.message, 90, '') }))
      : [
          { title: 'Your Gentle Voice', text: 'The way one sentence from you calms my entire world.' },
          { title: 'Our Shared Glances', text: 'Finding laughter together even across a crowded room.' },
          { title: 'The Love We Tend', text: 'Patient, tender, and brighter with every passing month.' },
        ];

  const pages: LoveBookPage[] = [
    {
      id: 'val-p1',
      sideRole: 'dedication',
      chapterTag: 'Dedication',
      title: `Dearest ${recipient}`,
      subtitle: exp.loveLetterSubtitle?.trim() || 'Written Exclusively From My Heart',
      dateLabel: config.relationshipStartDate ? `Since ${config.relationshipStartDate}` : config.birthdayDate,
      body: `Every page in this crimson keepsake holds a piece of how deeply I adore you—from our quietest inside jokes to the future I dream of beside you.`,
      quote: 'You are my favorite hello and my hardest goodbye.',
      fontMode: 'handwriting',
      signature: sender,
    },
    {
      id: 'val-p2',
      sideRole: 'letter',
      chapterTag: 'Chapter I • Love Letter',
      title: config.loveLetterTitle?.trim() || 'To The One Who Holds My Heart',
      body: shortenText(
        config.loveLetterBody,
        440,
        `Every morning feels softer knowing you exist in my world, ${recipient}. Thank you for filling my ordinary hours with extraordinary love.`
      ),
      fontMode: 'serif',
      signature: sender,
    },
    {
      id: 'val-p3',
      sideRole: 'memory',
      chapterTag: story1?.chapterLabel || 'Chapter II • Our Story',
      title: story1?.title || photo1?.caption || 'Where My Heart Recognized Yours',
      dateLabel: photo1?.date || undefined,
      locationLabel: photo1?.location || undefined,
      photoUrl: resolveAssetUrl(story1?.imageUrl || photo1?.url || DEFAULT_MEDIA_ASSETS.memoryCafeImg),
      photoCaption: story1?.title || photo1?.caption || 'Our favorite beginning',
      body: shortenText(
        story1?.body || photo1?.noteOnBack,
        260,
        `Time seemed to slow down when you smiled across from me—that quiet afternoon still lives vividly in my heart.`
      ),
      fontMode: 'serif',
    },
    {
      id: 'val-p4',
      sideRole: 'reasons',
      chapterTag: 'Chapter III • What I Love',
      title: 'Why You Are My Everything',
      body: `Only a few of the endless reasons you have my whole heart:`,
      highlights: valHighlights,
      fontMode: 'serif',
    },
    {
      id: 'val-p5',
      sideRole: 'memory',
      chapterTag: story2?.chapterLabel || 'Chapter IV • Unforgettable Moments',
      title: story2?.title || photo2?.caption || 'Chasing Sunsets Together',
      dateLabel: photo2?.date || undefined,
      locationLabel: photo2?.location || undefined,
      photoUrl: resolveAssetUrl(story2?.imageUrl || photo2?.url || DEFAULT_MEDIA_ASSETS.memoryRoadtripImg),
      photoCaption: story2?.title || photo2?.caption || 'Moments I keep close',
      body: shortenText(
        story2?.body || photo2?.noteOnBack,
        260,
        `Even getting slightly lost turns into my favorite memory whenever your hand is resting near mine.`
      ),
      fontMode: 'serif',
    },
    {
      id: 'val-p6',
      sideRole: 'finale',
      chapterTag: 'Final Page • Eternal Vow',
      title: config.finaleMessageTitle?.trim() || 'Always & Forever Yours',
      body:
        exp.loveBookClosingNote?.trim() ||
        shortenText(
          config.finaleMessageBody,
          240,
          'No matter how many seasons turn, every chapter of my heart opens and ends with your name.'
        ),
      quote:
        config.finalePromise?.trim() ||
        'Here is to every love letter still waiting to be written together.',
      fontMode: 'handwriting',
      signature: `Eternally yours, ${sender}`,
    },
  ];

  return {
    theme,
    recipient,
    sender,
    coverTitle,
    coverSubtitle,
    coverAuthor,
    coverEdition: theme.editionLabel,
    coverPrompt: theme.coverPrompt,
    pages,
  };
}

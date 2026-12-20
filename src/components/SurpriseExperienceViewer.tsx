import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Heart, Lock, Settings, Wand2 } from 'lucide-react';
import {
  ExperienceSectionId,
  LoveCoupon,
  SurpriseConfig,
  SurpriseProject,
  ThemeType,
} from '../types';
import { FloatingParticles } from './FloatingParticles';
import { OverlayEngine } from './OverlayEngine';
import { SiteLockScreen } from './SiteLockScreen';
import { EnvelopeIntro } from './EnvelopeIntro';
import { ShareBar } from './ShareBar';
import { BirthdayJhalar } from './BirthdayJhalar';
import { BirthdayHero } from './BirthdayHero';
import { InteractiveCake } from './InteractiveCake';
import { MemoryPolaroids } from './MemoryPolaroids';
import { LoveJar } from './LoveJar';
import { LoveCoupons } from './LoveCoupons';
import { GiftBoxReveal } from './GiftBoxReveal';
import { AudioController } from './AudioController';
import { RomanticSensualOverlay } from './RomanticSensualOverlay';
import { VinylVoiceNotePlayer } from './VoiceNoteStudio';
const EternalLoveLetterExperience = lazy(() =>
  import('./eternal-love-letter/EternalLoveLetterExperience').then((m) => ({
    default: m.EternalLoveLetterExperience,
  }))
);
const CelebrationBirthdayExperience = lazy(() =>
  import('./experiences/CelebrationBirthdayExperience').then((m) => ({
    default: m.CelebrationBirthdayExperience,
  }))
);
const OurForeverStoryExperience = lazy(() =>
  import('./experiences/OurForeverStoryExperience').then((m) => ({
    default: m.OurForeverStoryExperience,
  }))
);
const TheBigQuestionExperience = lazy(() =>
  import('./experiences/TheBigQuestionExperience').then((m) => ({
    default: m.TheBigQuestionExperience,
  }))
);
import {
  BirthdayChapterExperience,
  BirthdayChapterId,
  buildBirthdayChapters,
} from './BirthdayChapterExperience';
import {
  FoggyRevealSection,
  LiveCountdownSection,
  LoveTimelineSection,
  MiniQuizSection,
  ProposalQuestionSection,
  ScratchRevealSection,
  SpinWheelSection,
  StorybookFlipSection,
  WishBalloonsSection,
} from './InteractiveExperiencesSuite';
import {
  DEFAULT_EXPERIENCE_SECTION_ORDER,
  EXPERIENCE_SECTION_LABELS,
} from './ExperienceStudioControls';
import { getThemeStyles } from '../utils/themeStyles';
import { hydrateSurpriseConfig } from '../utils/defaultAssets';
import { getLockedThemeForCategory, isCanonicalOccasionSlug, isExclusiveTheme } from '../utils/catalogLock';
import { useOptionalPlatform } from '../context/PlatformContext';
import { navigateTo } from '../utils/router';

const ThreeDRomanticStage = lazy(() =>
  import('./ThreeDRomanticStage').then((m) => ({ default: m.ThreeDRomanticStage }))
);

interface SurpriseExperienceViewerProps {
  config: SurpriseConfig;
  readOnlyRecipient?: boolean;
  shareId?: string;
  serverLocked?: boolean;
  hasSiteLockPassword?: boolean;
  encryptedPayload?: import('../types').EncryptedSurprisePayload;
  onRecipientUnlock?: (result?: {
    project?: SurpriseProject;
    decryptedConfig?: SurpriseConfig;
    unlockToken?: string;
  }) => void;
  onUpdateCoupons?: (coupons: LoveCoupon[]) => void;
  onSaveWish?: (wish: string) => void;
  onSavePhotoBoothStrip?: (strip: { id: string; url: string; caption: string; createdAt: string }) => void;
  onAnswerProposal?: (answer: 'yes' | 'thinking') => void;
  onOpenCustomizer?: () => void;
  onBackToStudio?: () => void;
  backButtonLabel?: string;
  onOrderDemo?: () => void;
  topBannerLabel?: string;
  disableHistorySync?: boolean;
}

export function SurpriseExperienceViewer({
  config,
  readOnlyRecipient = false,
  shareId,
  serverLocked,
  hasSiteLockPassword = true,
  encryptedPayload,
  onRecipientUnlock,
  onUpdateCoupons,
  onSaveWish,
  onSavePhotoBoothStrip,
  onAnswerProposal,
  onOpenCustomizer,
  onBackToStudio,
  backButtonLabel = 'Dashboard',
  onOrderDemo,
  topBannerLabel,
  disableHistorySync = false,
}: SurpriseExperienceViewerProps) {
  const platformCtx = useOptionalPlatform();
  const hydratedBase = useMemo(() => hydrateSurpriseConfig(config), [config]);

  const disabledThemes = platformCtx?.settings?.disabledThemes || [];
  const enableNewEngine = platformCtx?.settings?.enableNewExperienceEngine !== false;

  const resolvedTheme: ThemeType = useMemo(() => {
    if (isCanonicalOccasionSlug(hydratedBase.occasionCategory)) {
      return getLockedThemeForCategory(hydratedBase.occasionCategory);
    }
    if (disabledThemes.includes(hydratedBase.theme)) {
      return 'rose';
    }
    return hydratedBase.theme;
  }, [disabledThemes, hydratedBase.occasionCategory, hydratedBase.theme]);

  const hydratedConfig: SurpriseConfig = useMemo(
    () =>
      resolvedTheme === hydratedBase.theme
        ? hydratedBase
        : { ...hydratedBase, theme: resolvedTheme },
    [hydratedBase, resolvedTheme]
  );

  const isBirthdayExperience =
    !isExclusiveTheme(resolvedTheme) && (hydratedConfig.occasionCategory || 'birthday') === 'birthday';
  const isExclusive = isExclusiveTheme(resolvedTheme);

  const requiresSiteLock = Boolean(hydratedConfig.siteLockEnabled === true);
  const [isSiteUnlocked, setIsSiteUnlocked] = useState<boolean>(() => {
    if (!readOnlyRecipient) return true;
    if (typeof serverLocked === 'boolean') return !serverLocked;
    return !requiresSiteLock;
  });

  const [isEnvelopeOpen, setIsEnvelopeOpen] = useState(!readOnlyRecipient && Boolean(topBannerLabel));
  const [activeChapter, setActiveChapter] = useState('hero-letter');
  const [bypassCountdownLock, setBypassCountdownLock] = useState(false);

  const themeStyles = useMemo(() => getThemeStyles(hydratedConfig.theme), [hydratedConfig.theme]);
  const exp = hydratedConfig.experience;

  useEffect(() => {
    if (!shareId) return;
    const prefix = (hydratedConfig.occasionHeadlinePrefix || 'Special Surprise').replace(/,+$/, '');
    document.title = `${prefix} ${hydratedConfig.recipientName} ✨ Lovewish`;
  }, [shareId, hydratedConfig.occasionHeadlinePrefix, hydratedConfig.recipientName]);

  useEffect(() => {
    if (!readOnlyRecipient) {
      setIsSiteUnlocked(true);
    } else if (typeof serverLocked === 'boolean') {
      setIsSiteUnlocked(!serverLocked);
    } else if (!hydratedConfig.siteLockEnabled) {
      setIsSiteUnlocked(true);
    }
  }, [readOnlyRecipient, serverLocked, hydratedConfig.siteLockEnabled]);

  const isCountdownLocked = useMemo(() => {
    if (!enableNewEngine || !exp?.countdownLockUntilTarget || bypassCountdownLock) return false;
    const targetStr = exp.countdownTargetIso || `${hydratedConfig.birthdayDate}T00:00:00`;
    const ts = Date.parse(targetStr);
    return Number.isFinite(ts) && ts > Date.now();
  }, [enableNewEngine, exp?.countdownLockUntilTarget, exp?.countdownTargetIso, hydratedConfig.birthdayDate, bypassCountdownLock]);

  const scrollToSection = (id: string) => {
    setActiveChapter(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleUnlock = (result?: {
    project?: SurpriseProject;
    decryptedConfig?: SurpriseConfig;
    unlockToken?: string;
  }) => {
    setIsSiteUnlocked(true);
    onRecipientUnlock?.(result);
  };

  const orderedSections: ExperienceSectionId[] = useMemo(() => {
    if (!enableNewEngine) {
      return [
        'hero-letter',
        'interactive-cake',
        'photo-memories',
        'love-jar',
        'love-coupons',
        'gift-reveal',
      ];
    }
    const configured = exp?.sectionOrder && exp.sectionOrder.length > 0 ? exp.sectionOrder : [];
    const merged = [
      ...configured,
      ...DEFAULT_EXPERIENCE_SECTION_ORDER.filter((id) => !configured.includes(id)),
    ];
    return merged.filter((id) => {
      const explicit = exp?.enabledSections?.[id];
      if (typeof explicit === 'boolean') return explicit;
      return EXPERIENCE_SECTION_LABELS[id]?.defaultEnabled ?? false;
    });
  }, [enableNewEngine, exp?.sectionOrder, exp?.enabledSections]);

  const birthdayChapters = useMemo(
    () => buildBirthdayChapters(orderedSections, hydratedConfig, readOnlyRecipient),
    [orderedSections, hydratedConfig, readOnlyRecipient]
  );

  const readChapterIdFromUrl = useCallback(
    (validList: typeof birthdayChapters): BirthdayChapterId => {
      if (disableHistorySync || typeof window === 'undefined') {
        return validList[0]?.id || 'welcome';
      }
      const param = new URLSearchParams(window.location.search).get('chapter');
      if (param && validList.some((c) => c.id === param)) {
        return param as BirthdayChapterId;
      }
      return validList[0]?.id || 'welcome';
    },
    [disableHistorySync]
  );

  const [activeBirthdayChapterId, setActiveBirthdayChapterId] = useState<BirthdayChapterId>(() =>
    readChapterIdFromUrl(birthdayChapters)
  );
  const [chapterTransitionDir, setChapterTransitionDir] = useState<1 | -1>(1);
  const birthdayChaptersRef = useRef(birthdayChapters);
  birthdayChaptersRef.current = birthdayChapters;
  const activeBirthdayChapterRef = useRef(activeBirthdayChapterId);
  activeBirthdayChapterRef.current = activeBirthdayChapterId;
  const mainContainerRef = useRef<HTMLElement | null>(null);

  // Keep active chapter valid if sections change dynamically (e.g. inside customizer)
  useEffect(() => {
    if (!isBirthdayExperience) return;
    if (!birthdayChapters.some((c) => c.id === activeBirthdayChapterId)) {
      setActiveBirthdayChapterId(birthdayChapters[0]?.id || 'welcome');
    }
  }, [isBirthdayExperience, birthdayChapters, activeBirthdayChapterId]);

  // Listen to browser Back / Forward buttons within the same tab
  useEffect(() => {
    if (!isBirthdayExperience || disableHistorySync || typeof window === 'undefined') return;
    const handlePopState = (e: PopStateEvent) => {
      const chaptersList = birthdayChaptersRef.current;
      const stateChapter = e.state?.lovewishChapterId as string | undefined;
      const queryChapter = new URLSearchParams(window.location.search).get('chapter');
      const candidate = stateChapter || queryChapter;
      const targetId: BirthdayChapterId =
        candidate && chaptersList.some((c) => c.id === candidate)
          ? (candidate as BirthdayChapterId)
          : chaptersList[0]?.id || 'welcome';

      const prevIdx = chaptersList.findIndex((c) => c.id === activeBirthdayChapterRef.current);
      const nextIdx = chaptersList.findIndex((c) => c.id === targetId);
      setChapterTransitionDir(nextIdx >= prevIdx ? 1 : -1);
      setActiveBirthdayChapterId(targetId);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isBirthdayExperience, disableHistorySync]);

  const handleSelectBirthdayChapter = useCallback(
    (targetId: string, forceDir?: 1 | -1) => {
      const chaptersList = birthdayChaptersRef.current;
      const resolved = chaptersList.find((c) => c.id === targetId) || chaptersList[0];
      if (!resolved) return;

      const prevIdx = chaptersList.findIndex((c) => c.id === activeBirthdayChapterRef.current);
      const nextIdx = chaptersList.findIndex((c) => c.id === resolved.id);
      setChapterTransitionDir(forceDir ?? (nextIdx >= prevIdx ? 1 : -1));
      setActiveBirthdayChapterId(resolved.id);

      if (!disableHistorySync && typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        if (params.get('chapter') !== resolved.id) {
          params.set('chapter', resolved.id);
          const nextUrl = `${window.location.pathname}?${params.toString()}${window.location.hash || ''}`;
          window.history.pushState({ lovewishChapterId: resolved.id }, '', nextUrl);
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        mainContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [disableHistorySync]
  );

  const handleReplayBirthday = useCallback(() => {
    const firstId = birthdayChaptersRef.current[0]?.id || 'welcome';
    handleSelectBirthdayChapter(firstId, -1);
  }, [handleSelectBirthdayChapter]);

  const renderSection = (sectionId: ExperienceSectionId) => {
    switch (sectionId) {
      case 'hero-letter':
        return (
          <BirthdayHero
            config={hydratedConfig}
            onScrollToCake={() =>
              scrollToSection(
                hydratedConfig.showCakeSection !== false ? 'birthday-cake' : 'photo-memories'
              )
            }
          />
        );
      case 'live-countdown':
        return <LiveCountdownSection config={hydratedConfig} />;
      case 'voice-note':
        return (
          <VinylVoiceNotePlayer
            config={hydratedConfig}
            onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
            readOnlyRecipient={readOnlyRecipient}
          />
        );
      case 'storybook-flip':
        return <StorybookFlipSection config={hydratedConfig} />;
      case 'love-timeline':
        return <LoveTimelineSection config={hydratedConfig} />;
      case 'interactive-cake':
        if (hydratedConfig.showCakeSection === false) return null;
        return (
          <InteractiveCake
            config={hydratedConfig}
            onSaveWish={onSaveWish}
          />
        );
      case 'three-d-heart':
        if (exp?.threeDMode === 'none') return null;
        return (
          <Suspense fallback={null}>
            <ThreeDRomanticStage config={hydratedConfig} />
          </Suspense>
        );
      case 'photo-memories':
        return (
          <MemoryPolaroids
            config={hydratedConfig}
            onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
            onSavePhotoBoothStrip={readOnlyRecipient ? undefined : onSavePhotoBoothStrip}
            readOnlyRecipient={readOnlyRecipient}
          />
        );
      case 'scratch-reveal':
        return <ScratchRevealSection config={hydratedConfig} />;
      case 'foggy-reveal':
        return <FoggyRevealSection config={hydratedConfig} />;
      case 'love-jar':
        return (
          <LoveJar
            config={hydratedConfig}
            onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
            readOnlyRecipient={readOnlyRecipient}
          />
        );
      case 'mini-quiz':
        return <MiniQuizSection config={hydratedConfig} />;
      case 'spin-wheel':
        return <SpinWheelSection config={hydratedConfig} />;
      case 'proposal-question':
        return <ProposalQuestionSection config={hydratedConfig} />;
      case 'wish-balloons':
        return <WishBalloonsSection config={hydratedConfig} />;
      case 'love-coupons':
        return (
          <LoveCoupons
            config={hydratedConfig}
            onUpdateCoupons={onUpdateCoupons || (() => {})}
            onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
            readOnlyRecipient={readOnlyRecipient}
          />
        );
      case 'gift-reveal':
        return (
          <GiftBoxReveal
            config={hydratedConfig}
            onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
            readOnlyRecipient={readOnlyRecipient}
            shareId={shareId}
          />
        );
      default:
        return null;
    }
  };

  if (isExclusive) {
    const isBirthdayFilm = resolvedTheme === 'celebration-experience';

    const exclusiveSurfaceClass =
      resolvedTheme === 'the-big-question'
        ? 'bg-[#0B1021] text-[#FAF6F0]'
        : isBirthdayFilm
          ? 'bg-[#FFF6EE] text-[#3A1422]'
          : 'bg-[#FAF6F0] text-[#2C1810]';

    const showOverlayEngine =
      enableNewEngine &&
      resolvedTheme !== 'eternal-love-letter' &&
      !isBirthdayFilm &&
      (hydratedConfig.experience?.overlays || []).some((layer) => layer.enabled);

    return (
      <div className={`min-h-screen overflow-x-clip relative ${exclusiveSurfaceClass}`}>
        {showOverlayEngine && (
          <OverlayEngine
            theme={hydratedConfig.theme}
            overlays={exp?.overlays}
            polaroids={hydratedConfig.polaroids}
            soundReactiveGlow={exp?.soundReactiveGlow !== false}
          />
        )}

        {topBannerLabel && (
          <div className="bg-stone-900 text-white px-3 sm:px-4 py-2 text-xs flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 relative z-50 border-b border-stone-800 shrink-0">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {onBackToStudio && (
                <button
                  type="button"
                  onClick={onBackToStudio}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold cursor-pointer transition-colors min-h-[34px] shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{backButtonLabel}</span>
                </button>
              )}
              <span className="truncate font-medium text-stone-200">{topBannerLabel}</span>
            </div>
            {!readOnlyRecipient && onOpenCustomizer ? (
              <button
                type="button"
                onClick={onOpenCustomizer}
                className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer shrink-0 min-h-[34px]"
              >
                <span className="sm:hidden">Customize</span>
                <span className="hidden sm:inline">Open Customizer</span>
              </button>
            ) : onOrderDemo ? (
              <button
                type="button"
                onClick={onOrderDemo}
                className="px-3 py-1 rounded-lg bg-gradient-to-r from-rose-600 to-amber-600 hover:brightness-110 text-white font-semibold cursor-pointer shrink-0 min-h-[34px]"
              >
                Order &amp; Customize
              </button>
            ) : null}
          </div>
        )}

        {requiresSiteLock && !isSiteUnlocked ? (
          <SiteLockScreen
            config={hydratedConfig}
            shareId={shareId}
            hasSiteLockPassword={hasSiteLockPassword}
            encryptedPayload={encryptedPayload}
            onUnlock={handleUnlock}
          />
        ) : isCountdownLocked ? (
          <div className="py-16 px-4 max-w-3xl mx-auto text-center space-y-6 relative z-10">
            <LiveCountdownSection config={hydratedConfig} />
            <div className="rounded-2xl border border-stone-200/40 bg-white/80 dark:bg-stone-900/80 text-stone-900 dark:text-stone-100 p-6 space-y-3">
              <Lock className="w-7 h-7 text-rose-500 mx-auto" />
              <p className="text-sm font-semibold">
                This surprise unlocks automatically when the countdown reaches zero.
              </p>
              {!readOnlyRecipient && (
                <button
                  type="button"
                  onClick={() => setBypassCountdownLock(true)}
                  className="px-5 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer min-h-[40px]"
                >
                  Owner Preview: View Full Surprise Now
                </button>
              )}
            </div>
          </div>
        ) : (
          <Suspense
            fallback={
              <div className="min-h-screen flex items-center justify-center p-6">
                <div className="flex flex-col items-center gap-3 text-center">
                  <div className="w-8 h-8 rounded-full border-2 border-rose-200 border-t-rose-600 animate-spin" />
                  <p className="text-xs font-medium opacity-75">Preparing your surprise...</p>
                </div>
              </div>
            }
          >
            {isBirthdayFilm ? (
              <CelebrationBirthdayExperience
                config={hydratedConfig}
                readOnlyRecipient={readOnlyRecipient}
                shareId={shareId}
                onUpdateCoupons={onUpdateCoupons}
                onSaveWish={onSaveWish}
                onSavePhotoBoothStrip={readOnlyRecipient ? undefined : onSavePhotoBoothStrip}
                onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
                previewSkipIntro={Boolean(topBannerLabel && !readOnlyRecipient)}
              />
            ) : resolvedTheme === 'eternal-love-letter' ? (
              <EternalLoveLetterExperience
                config={hydratedConfig}
                readOnlyRecipient={readOnlyRecipient}
                shareId={shareId}
                onSavePhotoBoothStrip={readOnlyRecipient ? undefined : onSavePhotoBoothStrip}
                onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
                previewSkipEnvelope={Boolean(topBannerLabel && !readOnlyRecipient)}
              />
            ) : resolvedTheme === 'our-forever-story' ? (
              <OurForeverStoryExperience
                config={hydratedConfig}
                readOnlyRecipient={readOnlyRecipient}
                shareId={shareId}
                onUpdateCoupons={onUpdateCoupons}
                onSavePhotoBoothStrip={readOnlyRecipient ? undefined : onSavePhotoBoothStrip}
                onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
                previewSkipIntro={Boolean(topBannerLabel && !readOnlyRecipient)}
              />
            ) : (
              <TheBigQuestionExperience
                config={hydratedConfig}
                readOnlyRecipient={readOnlyRecipient}
                shareId={shareId}
                onSavePhotoBoothStrip={readOnlyRecipient ? undefined : onSavePhotoBoothStrip}
                onAnswerProposal={onAnswerProposal}
                onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
                previewSkipIntro={Boolean(topBannerLabel && !readOnlyRecipient)}
              />
            )}
          </Suspense>
        )}

        {resolvedTheme === 'eternal-love-letter' &&
          !readOnlyRecipient &&
          onOpenCustomizer &&
          (!hydratedConfig.siteLockEnabled || isSiteUnlocked) && (
            <div className="fixed bottom-3 left-3 sm:bottom-4 sm:left-4 z-40">
              <button
                type="button"
                onClick={onOpenCustomizer}
                title="Open Customizer & Love Letter Studio"
                className="group flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-full bg-gradient-to-r from-[#881337] via-[#9F1239] to-[#B45309] text-white font-semibold text-xs shadow-lg border border-white/25 hover:scale-105 active:scale-95 transition-all cursor-pointer min-h-[40px]"
              >
                <Wand2 className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">Customize</span>
                <span className="hidden sm:inline">Customize Letter Studio</span>
              </button>
            </div>
          )}
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen relative ${themeStyles.bodyFontClass} overflow-x-clip transition-colors duration-700 ${themeStyles.canvasBg} ${
        themeStyles.isDark ? 'dark text-stone-100' : 'text-stone-850'
      }`}
    >
      {/* Visual World Radial Atmosphere Layer */}
      {themeStyles.worldAtmosphereStyle && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0"
          style={{ backgroundImage: themeStyles.worldAtmosphereStyle }}
        />
      )}

      {/* Ambient Overlays: Unified 20-Effect Canvas Engine or Legacy Particles */}
      {enableNewEngine ? (
        <OverlayEngine
          theme={hydratedConfig.theme}
          overlays={exp?.overlays}
          polaroids={hydratedConfig.polaroids}
          soundReactiveGlow={exp?.soundReactiveGlow !== false}
        />
      ) : (
        <FloatingParticles />
      )}

      {/* Romantic & Sensual Interactive Couple Overlay (preserved for sensual-passion & couple-love) */}
      <RomanticSensualOverlay config={hydratedConfig} />

      {/* Optional owner preview / studio bar */}
      {topBannerLabel && (
        <div className="bg-stone-900 text-white px-3 sm:px-4 py-2 text-xs flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 relative z-50 border-b border-stone-800">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {onBackToStudio && (
              <button
                type="button"
                onClick={onBackToStudio}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold cursor-pointer transition-colors shrink-0 min-h-[34px]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{backButtonLabel}</span>
              </button>
            )}
            <span className="truncate font-medium text-stone-200">{topBannerLabel}</span>
          </div>
          {!readOnlyRecipient && onOpenCustomizer ? (
            <button
              type="button"
              onClick={onOpenCustomizer}
              className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer shrink-0 min-h-[34px]"
            >
              <span className="sm:hidden">Customize</span>
              <span className="hidden sm:inline">Open Customizer</span>
            </button>
          ) : onOrderDemo ? (
            <button
              type="button"
              onClick={onOrderDemo}
              className="px-3 py-1 rounded-lg bg-gradient-to-r from-rose-600 to-amber-600 hover:brightness-110 text-white font-semibold cursor-pointer shrink-0 min-h-[34px]"
            >
              Order &amp; Customize
            </button>
          ) : null}
        </div>
      )}

      {/* Site-Wide Access Lock Screen */}
      {requiresSiteLock && !isSiteUnlocked && (
        <SiteLockScreen
          config={hydratedConfig}
          shareId={shareId}
          hasSiteLockPassword={hasSiteLockPassword}
          encryptedPayload={encryptedPayload}
          onUnlock={handleUnlock}
        />
      )}

      {/* Sealed Entrance Ritual Screen */}
      {(!hydratedConfig.siteLockEnabled || isSiteUnlocked) && !isEnvelopeOpen && (
        <EnvelopeIntro
          config={hydratedConfig}
          onOpen={() => {
            setIsEnvelopeOpen(true);
            if (isBirthdayExperience && !disableHistorySync && typeof window !== 'undefined') {
              const params = new URLSearchParams(window.location.search);
              if (!params.get('chapter')) {
                params.set('chapter', activeBirthdayChapterRef.current);
                const nextUrl = `${window.location.pathname}?${params.toString()}${window.location.hash || ''}`;
                window.history.replaceState(
                  { lovewishChapterId: activeBirthdayChapterRef.current },
                  '',
                  nextUrl
                );
              }
            }
          }}
          onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
          readOnlyRecipient={readOnlyRecipient}
        />
      )}

      {/* Sticky Header Navigation & Share Bar */}
      <ShareBar
        config={hydratedConfig}
        onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
        onSelectChapter={isBirthdayExperience ? handleSelectBirthdayChapter : scrollToSection}
        activeChapter={isBirthdayExperience ? activeBirthdayChapterId : activeChapter}
        chapters={
          isBirthdayExperience
            ? birthdayChapters.map((c) => ({
                id: c.id,
                label: c.navLabel,
                icon: c.icon,
              }))
            : undefined
        }
        readOnlyRecipient={readOnlyRecipient}
        shareId={shareId}
      />

      {/* Festive Occasion Greeting Jhalar & Buntings (placed on Chapter 1 for Birthday, top for others) */}
      {!isBirthdayExperience && (
        <div className="pt-2 sm:pt-4 relative z-10">
          <BirthdayJhalar config={hydratedConfig} />
        </div>
      )}

      {/* Main Surprise Flow or Countdown Lock Gate */}
      <main ref={mainContainerRef} className="relative z-10 space-y-6">
        {isCountdownLocked ? (
          <div className="py-12 px-4 max-w-3xl mx-auto text-center space-y-6">
            <LiveCountdownSection config={hydratedConfig} />
            <div className={`${themeStyles.cardBg} border ${themeStyles.cardBorder} ${themeStyles.cardRadiusClass} p-6 space-y-3`}>
              <Lock className="w-7 h-7 text-rose-500 mx-auto" />
              <p className={`text-sm font-semibold ${themeStyles.cardTitleColor}`}>
                This surprise unlocks automatically when the countdown reaches zero!
              </p>
              {!readOnlyRecipient && (
                <button
                  type="button"
                  onClick={() => setBypassCountdownLock(true)}
                  className={`px-5 py-2.5 ${themeStyles.buttonShapeClass} bg-gradient-to-r ${themeStyles.accentBtnGradient} text-white text-xs font-semibold cursor-pointer min-h-[40px]`}
                >
                  Owner Preview: View Full Surprise Now
                </button>
              )}
            </div>
          </div>
        ) : isBirthdayExperience ? (
          (!hydratedConfig.siteLockEnabled || isSiteUnlocked) && isEnvelopeOpen ? (
            <BirthdayChapterExperience
              config={hydratedConfig}
              orderedSections={orderedSections}
              chapters={birthdayChapters}
              activeChapterId={activeBirthdayChapterId}
              transitionDirection={chapterTransitionDir}
              readOnlyRecipient={readOnlyRecipient}
              shareId={shareId}
              onSelectChapter={handleSelectBirthdayChapter}
              onReplayExperience={handleReplayBirthday}
              onUpdateCoupons={onUpdateCoupons}
              onSaveWish={onSaveWish}
              onSavePhotoBoothStrip={readOnlyRecipient ? undefined : onSavePhotoBoothStrip}
              onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
            />
          ) : (
            <div className="min-h-[65vh]" aria-hidden="true" />
          )
        ) : (
          orderedSections.map((sectionId) => (
            <div key={sectionId} className="contents">
              {renderSection(sectionId)}
            </div>
          ))
        )}
      </main>

      {/* Romantic Footer */}
      <footer
        className={`relative z-10 py-10 px-4 text-center border-t border-rose-200/60 dark:border-stone-800 bg-white/40 dark:bg-stone-900/40 backdrop-blur-xs ${
          isBirthdayExperience ? 'mt-4' : 'mt-16'
        }`}
      >
        <div className="max-w-md mx-auto space-y-3">
          <div className="flex items-center justify-center gap-1.5 text-rose-600 dark:text-rose-400">
            <Heart className="w-4 h-4 fill-rose-500" />
            <span className="font-handwriting text-2xl font-bold">
              Made with endless love for {hydratedConfig.recipientName}
            </span>
            <Heart className="w-4 h-4 fill-rose-500" />
          </div>
          <p className={`text-xs text-stone-500 dark:text-stone-400 ${themeStyles.displayFontClass} italic`}>
            "{hydratedConfig.occasionFooterQuote || 'May your special day be as unforgettable and magical as you are.'}"
          </p>
          {!readOnlyRecipient && onOpenCustomizer && (
            <div className="pt-2">
              <button
                type="button"
                onClick={onOpenCustomizer}
                className="text-xs text-rose-700 dark:text-rose-300 hover:underline inline-flex items-center gap-1.5 font-medium cursor-pointer py-1 px-3 rounded-full hover:bg-rose-100/50 dark:hover:bg-stone-800 transition-colors"
              >
                <Settings className="w-3.5 h-3.5 text-rose-500" />
                <span>Edit / Customize Surprise</span>
              </button>
            </div>
          )}
          <div className="pt-2">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigateTo('/');
              }}
              className="text-[11px] text-stone-400 hover:text-rose-500 transition-colors"
            >
              Crafted on LoveWish
            </a>
          </div>
        </div>
      </footer>

      {/* Floating Quick Customize Studio Trigger (Only when owner/demo, never shown to recipient) */}
      {!readOnlyRecipient && onOpenCustomizer && (!hydratedConfig.siteLockEnabled || isSiteUnlocked) && (
        <div className="fixed bottom-3 left-3 sm:bottom-5 sm:left-5 z-40 flex flex-col items-start gap-2">
          <button
            type="button"
            onClick={onOpenCustomizer}
            title="Open Customizer & Settings Studio"
            className="group flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-2.5 min-h-[40px] rounded-full bg-gradient-to-r from-rose-600 via-pink-600 to-amber-600 text-white font-semibold text-xs sm:text-sm shadow-[0_8px_25px_rgba(225,29,72,0.5)] hover:shadow-[0_10px_30px_rgba(225,29,72,0.8)] border border-white/20 hover:scale-105 active:scale-95 transition-all cursor-pointer"
          >
            <Wand2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin-slow shrink-0" />
            <span className="sm:hidden">Customize</span>
            <span className="hidden sm:inline">Customize Surprise ⚙️</span>
          </button>
        </div>
      )}

      {/* Audio Controller (Music Box Melody, YouTube Music, Theme Atmosphere, Ambient Soundscapes & SFX) */}
      <AudioController config={hydratedConfig} />
    </div>
  );
}

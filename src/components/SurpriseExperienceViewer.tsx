import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Heart, Lock, Settings } from 'lucide-react';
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
import {
  CinematicStoryScene,
  CinematicStoryStage,
  CinematicStoryStageChromeTone,
} from './cinematic/CinematicStoryStage';
import { generateProjectShareUrl, generateShareUrl } from '../utils/storage';
import { copyTextToClipboard } from '../utils/clipboard';
import { sound } from '../utils/audio';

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
  /** When true, renders contained inside a preview container without locking outer page scroll */
  embedded?: boolean;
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
  embedded = false,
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
  const [bypassCountdownLock, setBypassCountdownLock] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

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

  const handleCopyShareLink = useCallback(async () => {
    const url = shareId
      ? generateProjectShareUrl(shareId)
      : generateShareUrl(hydratedConfig);
    const ok = await copyTextToClipboard(url);
    if (ok) {
      setShareCopied(true);
      sound.playSparkleChime();
      window.setTimeout(() => setShareCopied(false), 2600);
    }
  }, [shareId, hydratedConfig]);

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

  const [activeBirthdayChapterId, setActiveBirthdayChapterId] = useState<BirthdayChapterId>(
    () => birthdayChapters[0]?.id || 'welcome'
  );
  const [activeSceneId, setActiveSceneId] = useState<string>(
    () => (isBirthdayExperience ? birthdayChapters[0]?.id || 'welcome' : orderedSections[0] || 'hero-letter')
  );

  useEffect(() => {
    if (isBirthdayExperience) {
      if (!birthdayChapters.some((c) => c.id === activeBirthdayChapterId)) {
        const next = birthdayChapters[0]?.id || 'welcome';
        setActiveBirthdayChapterId(next);
        setActiveSceneId(next);
      }
    } else if (orderedSections.length > 0 && !orderedSections.includes(activeSceneId as ExperienceSectionId)) {
      setActiveSceneId(orderedSections[0]);
    }
  }, [isBirthdayExperience, birthdayChapters, activeBirthdayChapterId, orderedSections, activeSceneId]);

  const handleReplayExperience = useCallback(() => {
    if (isBirthdayExperience) {
      const firstId = birthdayChapters[0]?.id || 'welcome';
      setActiveBirthdayChapterId(firstId);
      setActiveSceneId(firstId);
    } else {
      const firstSection = orderedSections[0] || 'hero-letter';
      setActiveSceneId(firstSection);
    }
    setIsEnvelopeOpen(true);
  }, [isBirthdayExperience, birthdayChapters, orderedSections]);

  const storyChromeTone: CinematicStoryStageChromeTone = useMemo(
    () => ({
      isDark: themeStyles.isDark,
      surfaceClass: `${themeStyles.canvasBg} ${themeStyles.isDark ? 'dark text-stone-100' : 'text-stone-900'}`,
      borderClass: themeStyles.isDark
        ? 'bg-stone-950/65 border-white/15'
        : 'bg-white/75 border-stone-900/10',
      titleClass: themeStyles.cardTitleColor,
      mutedClass: themeStyles.cardMutedColor,
      progressFillClass: `bg-gradient-to-r ${themeStyles.accentBtnGradient}`,
      primaryBtnClass: `bg-gradient-to-r ${themeStyles.accentBtnGradient} text-white hover:brightness-110`,
      secondaryBtnClass: themeStyles.isDark
        ? 'bg-white/10 text-stone-100 border border-white/15 hover:bg-white/15'
        : 'bg-stone-900/5 text-stone-800 border border-stone-900/12 hover:bg-stone-900/10',
      dotActiveClass: `bg-gradient-to-r ${themeStyles.accentBtnGradient}`,
      dotIdleClass: themeStyles.isDark ? 'bg-white/25' : 'bg-stone-900/20',
    }),
    [themeStyles]
  );

  const sectionLabelMap: Record<ExperienceSectionId, { label: string; title: string }> = useMemo(
    () => ({
      'hero-letter': { label: 'Letter', title: 'Opening & Personal Letter' },
      'live-countdown': { label: 'Countdown', title: 'Countdown To Your Moment' },
      'voice-note': { label: 'Voice Note', title: 'A Voice Message For You' },
      'storybook-flip': { label: 'Storybook', title: 'Our Storybook' },
      'love-timeline': { label: 'Timeline', title: 'Our Journey Together' },
      'interactive-cake': { label: 'Celebration', title: 'Cake & Make a Wish' },
      'three-d-heart': { label: '3D Stage', title: 'Interactive Romantic Stage' },
      'photo-memories': { label: 'Memories', title: 'Photo Memories & Gallery' },
      'scratch-reveal': { label: 'Scratch Card', title: 'Scratch To Reveal' },
      'foggy-reveal': { label: 'Foggy Window', title: 'Wipe To Discover' },
      'love-jar': { label: 'Love Jar', title: 'Reasons & Wishes Jar' },
      'mini-quiz': { label: 'Quiz', title: 'How Well Do You Know Us' },
      'spin-wheel': { label: 'Spin Wheel', title: 'Wheel of Surprises' },
      'proposal-question': { label: 'Question', title: 'A Special Question' },
      'wish-balloons': { label: 'Balloons', title: 'Floating Wish Balloons' },
      'love-coupons': { label: 'Coupons', title: 'Love Coupons & Promises' },
      'gift-reveal': { label: 'Finale', title: 'Final Gift Reveal' },
    }),
    []
  );

  const renderSection = (sectionId: ExperienceSectionId, onNext?: () => void) => {
    switch (sectionId) {
      case 'hero-letter':
        return (
          <div className="space-y-2">
            <BirthdayJhalar config={hydratedConfig} />
            <BirthdayHero
              config={hydratedConfig}
              hideNavCta={Boolean(onNext)}
              onScrollToCake={() => onNext?.()}
            />
          </div>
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

  // Build universal full-screen cinematic story scenes for BOTH Birthday and Non-Birthday themes
  const cinematicScenes: CinematicStoryScene[] = useMemo(() => {
    if (isBirthdayExperience) {
      return birthdayChapters.map((chapter) => ({
        id: chapter.id,
        label: chapter.navLabel,
        title: chapter.title,
        render: ({ goToScene, replay }) => (
          <BirthdayChapterExperience
            config={hydratedConfig}
            orderedSections={orderedSections}
            chapters={birthdayChapters}
            activeChapterId={chapter.id}
            transitionDirection={1}
            readOnlyRecipient={readOnlyRecipient}
            shareId={shareId}
            embeddedInStage={true}
            onSelectChapter={(targetId) => {
              setActiveBirthdayChapterId(targetId);
              setActiveSceneId(targetId);
              goToScene(targetId);
            }}
            onReplayExperience={() => {
              handleReplayExperience();
              replay();
            }}
            onUpdateCoupons={onUpdateCoupons}
            onSaveWish={onSaveWish}
            onSavePhotoBoothStrip={readOnlyRecipient ? undefined : onSavePhotoBoothStrip}
            onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
          />
        ),
      }));
    }

    const validSections = orderedSections.filter((sectionId) => {
      if (sectionId === 'interactive-cake' && hydratedConfig.showCakeSection === false) return false;
      if (sectionId === 'three-d-heart' && exp?.threeDMode === 'none') return false;
      if (
        sectionId === 'voice-note' &&
        !hydratedConfig.experience?.voiceNoteUrl &&
        readOnlyRecipient
      ) {
        return false;
      }
      return true;
    });

    const list = validSections.length > 0 ? validSections : (['hero-letter'] as ExperienceSectionId[]);

    return list.map((sectionId) => {
      const meta = sectionLabelMap[sectionId] || { label: 'Moment', title: 'Special Moment' };
      return {
        id: sectionId,
        label: meta.label,
        title: meta.title,
        render: ({ goNext }) => (
          <div className="w-full max-w-5xl mx-auto px-3 sm:px-6">
            {renderSection(sectionId, goNext)}
          </div>
        ),
      };
    });
  }, [
    isBirthdayExperience,
    birthdayChapters,
    orderedSections,
    hydratedConfig,
    readOnlyRecipient,
    shareId,
    exp?.threeDMode,
    handleReplayExperience,
    onUpdateCoupons,
    onSaveWish,
    onSavePhotoBoothStrip,
    onOpenCustomizer,
    sectionLabelMap,
  ]);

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
      <div
        className={`${
          embedded
            ? 'h-full min-h-[540px] overflow-hidden'
            : 'min-h-[100vh] supports-[height:100svh]:min-h-[100svh] supports-[height:100dvh]:min-h-[100dvh] overflow-x-clip'
        } relative ${exclusiveSurfaceClass}`}
      >
        {showOverlayEngine && (
          <OverlayEngine
            theme={hydratedConfig.theme}
            overlays={exp?.overlays}
            polaroids={hydratedConfig.polaroids}
            soundReactiveGlow={exp?.soundReactiveGlow !== false}
          />
        )}

        {((requiresSiteLock && !isSiteUnlocked) || isCountdownLocked) && topBannerLabel && (
          <div className="bg-stone-950/95 backdrop-blur-md text-white px-2.5 sm:px-4 h-12 flex items-center justify-between gap-2 relative z-50 border-b border-white/10 shrink-0">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {onBackToStudio && (
                <button
                  type="button"
                  onClick={onBackToStudio}
                  aria-label={backButtonLabel}
                  className="inline-flex items-center gap-1 px-2.5 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer transition-colors shrink-0 whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                  <span className="sm:hidden">{backButtonLabel.replace(/^Back to\s+/i, '')}</span>
                  <span className="hidden sm:inline">{backButtonLabel}</span>
                </button>
              )}
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-white/10 text-[11px] font-semibold text-amber-200 whitespace-nowrap shrink-0">
                Preview Only
              </span>
              <span className="hidden sm:inline truncate text-xs font-medium text-stone-300">
                {topBannerLabel.replace(/^Preview Only\s*[·—-]\s*/i, '')}
              </span>
            </div>
            {!readOnlyRecipient && onOpenCustomizer ? (
              <button
                type="button"
                onClick={onOpenCustomizer}
                className="px-3 h-9 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
              >
                <span className="sm:hidden">Customize</span>
                <span className="hidden sm:inline">Open Customizer</span>
              </button>
            ) : onOrderDemo ? (
              <button
                type="button"
                onClick={onOrderDemo}
                className="px-2.5 sm:px-3.5 h-9 rounded-lg bg-gradient-to-r from-rose-600 to-amber-600 hover:brightness-110 text-white text-[11px] sm:text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
              >
                <span className="min-[390px]:hidden">Order</span>
                <span className="hidden min-[390px]:inline">Order &amp; Customize</span>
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
              <div
                className={`${
                  embedded
                    ? 'h-full min-h-[480px]'
                    : 'min-h-[100vh] supports-[height:100svh]:min-h-[100svh] supports-[height:100dvh]:min-h-[100dvh]'
                } flex items-center justify-center p-6`}
              >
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
                embedded={embedded}
                disableHistorySync={disableHistorySync}
                topBanner={
                  topBannerLabel ? (
                    <div className="bg-stone-950/95 backdrop-blur-md text-white px-2.5 sm:px-4 h-12 flex items-center justify-between gap-2 border-b border-white/10">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {onBackToStudio && (
                          <button
                            type="button"
                            onClick={onBackToStudio}
                            aria-label={backButtonLabel}
                            className="inline-flex items-center gap-1 px-2.5 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer transition-colors shrink-0 whitespace-nowrap"
                          >
                            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                            <span className="sm:hidden">{backButtonLabel.replace(/^Back to\s+/i, '')}</span>
                            <span className="hidden sm:inline">{backButtonLabel}</span>
                          </button>
                        )}
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-white/10 text-[11px] font-semibold text-amber-200 whitespace-nowrap shrink-0">
                          Preview Only
                        </span>
                        <span className="hidden sm:inline truncate text-xs font-medium text-stone-300">
                          {topBannerLabel.replace(/^Preview Only\s*[·—-]\s*/i, '')}
                        </span>
                      </div>
                      {!readOnlyRecipient && onOpenCustomizer ? (
                        <button
                          type="button"
                          onClick={onOpenCustomizer}
                          className="px-3 h-9 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          <span className="sm:hidden">Customize</span>
                          <span className="hidden sm:inline">Open Customizer</span>
                        </button>
                      ) : onOrderDemo ? (
                        <button
                          type="button"
                          onClick={onOrderDemo}
                          className="px-2.5 sm:px-3.5 h-9 rounded-lg bg-gradient-to-r from-rose-600 to-amber-600 hover:brightness-110 text-white text-[11px] sm:text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          <span className="min-[390px]:hidden">Order</span>
                          <span className="hidden min-[390px]:inline">Order &amp; Customize</span>
                        </button>
                      ) : null}
                    </div>
                  ) : null
                }
              />
            ) : resolvedTheme === 'eternal-love-letter' ? (
              <EternalLoveLetterExperience
                config={hydratedConfig}
                readOnlyRecipient={readOnlyRecipient}
                shareId={shareId}
                onSavePhotoBoothStrip={readOnlyRecipient ? undefined : onSavePhotoBoothStrip}
                onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
                previewSkipEnvelope={Boolean(topBannerLabel && !readOnlyRecipient)}
                embedded={embedded}
                disableHistorySync={disableHistorySync}
                topBanner={
                  topBannerLabel ? (
                    <div className="bg-stone-950/95 backdrop-blur-md text-white px-2.5 sm:px-4 h-12 flex items-center justify-between gap-2 border-b border-white/10">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {onBackToStudio && (
                          <button
                            type="button"
                            onClick={onBackToStudio}
                            aria-label={backButtonLabel}
                            className="inline-flex items-center gap-1 px-2.5 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer transition-colors shrink-0 whitespace-nowrap"
                          >
                            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                            <span className="sm:hidden">{backButtonLabel.replace(/^Back to\s+/i, '')}</span>
                            <span className="hidden sm:inline">{backButtonLabel}</span>
                          </button>
                        )}
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-white/10 text-[11px] font-semibold text-amber-200 whitespace-nowrap shrink-0">
                          Preview Only
                        </span>
                        <span className="hidden sm:inline truncate text-xs font-medium text-stone-300">
                          {topBannerLabel.replace(/^Preview Only\s*[·—-]\s*/i, '')}
                        </span>
                      </div>
                      {!readOnlyRecipient && onOpenCustomizer ? (
                        <button
                          type="button"
                          onClick={onOpenCustomizer}
                          className="px-3 h-9 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          <span className="sm:hidden">Customize</span>
                          <span className="hidden sm:inline">Open Customizer</span>
                        </button>
                      ) : onOrderDemo ? (
                        <button
                          type="button"
                          onClick={onOrderDemo}
                          className="px-2.5 sm:px-3.5 h-9 rounded-lg bg-gradient-to-r from-rose-600 to-amber-600 hover:brightness-110 text-white text-[11px] sm:text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          <span className="min-[390px]:hidden">Order</span>
                          <span className="hidden min-[390px]:inline">Order &amp; Customize</span>
                        </button>
                      ) : null}
                    </div>
                  ) : null
                }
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
                embedded={embedded}
                disableHistorySync={disableHistorySync}
                topBanner={
                  topBannerLabel ? (
                    <div className="bg-stone-950/95 backdrop-blur-md text-white px-2.5 sm:px-4 h-12 flex items-center justify-between gap-2 border-b border-white/10">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {onBackToStudio && (
                          <button
                            type="button"
                            onClick={onBackToStudio}
                            aria-label={backButtonLabel}
                            className="inline-flex items-center gap-1 px-2.5 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer transition-colors shrink-0 whitespace-nowrap"
                          >
                            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                            <span className="sm:hidden">{backButtonLabel.replace(/^Back to\s+/i, '')}</span>
                            <span className="hidden sm:inline">{backButtonLabel}</span>
                          </button>
                        )}
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-white/10 text-[11px] font-semibold text-amber-200 whitespace-nowrap shrink-0">
                          Preview Only
                        </span>
                        <span className="hidden sm:inline truncate text-xs font-medium text-stone-300">
                          {topBannerLabel.replace(/^Preview Only\s*[·—-]\s*/i, '')}
                        </span>
                      </div>
                      {!readOnlyRecipient && onOpenCustomizer ? (
                        <button
                          type="button"
                          onClick={onOpenCustomizer}
                          className="px-3 h-9 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          <span className="sm:hidden">Customize</span>
                          <span className="hidden sm:inline">Open Customizer</span>
                        </button>
                      ) : onOrderDemo ? (
                        <button
                          type="button"
                          onClick={onOrderDemo}
                          className="px-2.5 sm:px-3.5 h-9 rounded-lg bg-gradient-to-r from-rose-600 to-amber-600 hover:brightness-110 text-white text-[11px] sm:text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          <span className="min-[390px]:hidden">Order</span>
                          <span className="hidden min-[390px]:inline">Order &amp; Customize</span>
                        </button>
                      ) : null}
                    </div>
                  ) : null
                }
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
                embedded={embedded}
                disableHistorySync={disableHistorySync}
                topBanner={
                  topBannerLabel ? (
                    <div className="bg-stone-950/95 backdrop-blur-md text-white px-2.5 sm:px-4 h-12 flex items-center justify-between gap-2 border-b border-white/10">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {onBackToStudio && (
                          <button
                            type="button"
                            onClick={onBackToStudio}
                            aria-label={backButtonLabel}
                            className="inline-flex items-center gap-1 px-2.5 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer transition-colors shrink-0 whitespace-nowrap"
                          >
                            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                            <span className="sm:hidden">{backButtonLabel.replace(/^Back to\s+/i, '')}</span>
                            <span className="hidden sm:inline">{backButtonLabel}</span>
                          </button>
                        )}
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-white/10 text-[11px] font-semibold text-amber-200 whitespace-nowrap shrink-0">
                          Preview Only
                        </span>
                        <span className="hidden sm:inline truncate text-xs font-medium text-stone-300">
                          {topBannerLabel.replace(/^Preview Only\s*[·—-]\s*/i, '')}
                        </span>
                      </div>
                      {!readOnlyRecipient && onOpenCustomizer ? (
                        <button
                          type="button"
                          onClick={onOpenCustomizer}
                          className="px-3 h-9 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          <span className="sm:hidden">Customize</span>
                          <span className="hidden sm:inline">Open Customizer</span>
                        </button>
                      ) : onOrderDemo ? (
                        <button
                          type="button"
                          onClick={onOrderDemo}
                          className="px-2.5 sm:px-3.5 h-9 rounded-lg bg-gradient-to-r from-rose-600 to-amber-600 hover:brightness-110 text-white text-[11px] sm:text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          <span className="min-[390px]:hidden">Order</span>
                          <span className="hidden min-[390px]:inline">Order &amp; Customize</span>
                        </button>
                      ) : null}
                    </div>
                  ) : null
                }
              />
            )}
          </Suspense>
        )}

      </div>
    );
  }

  const topBannerNode = topBannerLabel ? (
    <div className="bg-stone-950/95 backdrop-blur-md text-white px-2.5 sm:px-4 h-12 flex items-center justify-between gap-2 border-b border-white/10">
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {onBackToStudio && (
          <button
            type="button"
            onClick={onBackToStudio}
            aria-label={backButtonLabel}
            className="inline-flex items-center gap-1 px-2.5 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer transition-colors shrink-0 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">{backButtonLabel.replace(/^Back to\s+/i, '')}</span>
            <span className="hidden sm:inline">{backButtonLabel}</span>
          </button>
        )}
        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-white/10 text-[11px] font-semibold text-amber-200 whitespace-nowrap shrink-0">
          Preview Only
        </span>
        <span className="hidden sm:inline truncate text-xs font-medium text-stone-300">
          {topBannerLabel.replace(/^Preview Only\s*[·—-]\s*/i, '')}
        </span>
      </div>
      {!readOnlyRecipient && onOpenCustomizer ? (
        <button
          type="button"
          onClick={onOpenCustomizer}
          className="px-3 h-9 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
        >
          <span className="sm:hidden">Customize</span>
          <span className="hidden sm:inline">Open Customizer</span>
        </button>
      ) : onOrderDemo ? (
        <button
          type="button"
          onClick={onOrderDemo}
          className="px-2.5 sm:px-3.5 h-9 rounded-lg bg-gradient-to-r from-rose-600 to-amber-600 hover:brightness-110 text-white text-[11px] sm:text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
        >
          <span className="min-[390px]:hidden">Order</span>
          <span className="hidden min-[390px]:inline">Order &amp; Customize</span>
        </button>
      ) : null}
    </div>
  ) : null;

  const ambientBackdropNode = (
    <>
      {themeStyles.worldAtmosphereStyle && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0"
          style={{ backgroundImage: themeStyles.worldAtmosphereStyle }}
        />
      )}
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
      <RomanticSensualOverlay config={hydratedConfig} />
    </>
  );

  const finaleFooterNode = (
    <div className={`text-center space-y-2.5 pt-4 pb-2 border-t ${themeStyles.isDark ? 'border-white/15' : 'border-stone-900/10'}`}>
      <div className="flex items-center justify-center gap-1.5 text-rose-500">
        <Heart className="w-4 h-4 fill-rose-500" />
        <span className="font-handwriting text-2xl font-bold">
          Made with endless love for {hydratedConfig.recipientName}
        </span>
        <Heart className="w-4 h-4 fill-rose-500" />
      </div>
      <p className={`text-xs ${themeStyles.cardMutedColor} ${themeStyles.displayFontClass} italic`}>
        "{hydratedConfig.occasionFooterQuote || 'May your special day be as unforgettable and magical as you are.'}"
      </p>
      <div className="flex items-center justify-center gap-4 pt-1">
        {!readOnlyRecipient && onOpenCustomizer && (
          <button
            type="button"
            onClick={onOpenCustomizer}
            className="text-xs text-rose-500 hover:underline inline-flex items-center gap-1.5 font-medium cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Edit Surprise</span>
          </button>
        )}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            navigateTo('/');
          }}
          className={`text-[11px] hover:text-rose-500 transition-colors ${themeStyles.cardMutedColor}`}
        >
          Crafted on LoveWish
        </a>
      </div>
    </div>
  );

  // Gate 1: Site Password Lock Screen
  if (requiresSiteLock && !isSiteUnlocked) {
    return (
      <div
        className={`min-h-[100dvh] relative ${themeStyles.bodyFontClass} overflow-x-clip ${themeStyles.canvasBg} ${
          themeStyles.isDark ? 'dark text-stone-100' : 'text-stone-850'
        }`}
      >
        {ambientBackdropNode}
        {topBannerNode}
        <SiteLockScreen
          config={hydratedConfig}
          shareId={shareId}
          hasSiteLockPassword={hasSiteLockPassword}
          encryptedPayload={encryptedPayload}
          onUnlock={handleUnlock}
        />
      </div>
    );
  }

  // Gate 2: Countdown Lock Screen
  if (isCountdownLocked) {
    return (
      <div
        className={`min-h-[100dvh] relative ${themeStyles.bodyFontClass} overflow-x-clip ${themeStyles.canvasBg} ${
          themeStyles.isDark ? 'dark text-stone-100' : 'text-stone-850'
        }`}
      >
        {ambientBackdropNode}
        {topBannerNode}
        <div className="py-16 px-4 max-w-3xl mx-auto text-center space-y-6 relative z-10">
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
                className={`px-5 py-2.5 ${themeStyles.buttonShapeClass} bg-gradient-to-r ${themeStyles.accentBtnGradient} text-white text-xs font-semibold cursor-pointer min-h-[44px]`}
              >
                Owner Preview: View Full Surprise Now
              </button>
            )}
          </div>
        </div>
        <AudioController config={hydratedConfig} />
      </div>
    );
  }

  // Gate 3: Sealed Envelope Intro Screen
  if (!isEnvelopeOpen) {
    return (
      <div
        className={`min-h-[100dvh] relative ${themeStyles.bodyFontClass} overflow-x-clip ${themeStyles.canvasBg} ${
          themeStyles.isDark ? 'dark text-stone-100' : 'text-stone-850'
        }`}
      >
        {ambientBackdropNode}
        {topBannerNode}
        <EnvelopeIntro
          config={hydratedConfig}
          onOpen={() => setIsEnvelopeOpen(true)}
          onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
          readOnlyRecipient={readOnlyRecipient}
        />
        <AudioController config={hydratedConfig} />
      </div>
    );
  }

  // Active Full-Screen Universal Cinematic Story Stage (All 29 World & Legacy Themes)
  return (
    <div className={themeStyles.bodyFontClass}>
      <CinematicStoryStage
        theme={hydratedConfig.theme}
        scenes={cinematicScenes}
        activeSceneId={isBirthdayExperience ? activeBirthdayChapterId : activeSceneId}
        onSceneChange={(nextId) => {
          if (isBirthdayExperience) {
            setActiveBirthdayChapterId(nextId as BirthdayChapterId);
          }
          setActiveSceneId(nextId);
        }}
        storyTitle={`${(hydratedConfig.occasionHeadlinePrefix || 'For').replace(/,+$/, '')} ${hydratedConfig.recipientName}`}
        chromeTone={storyChromeTone}
        onReplay={handleReplayExperience}
        replayLabel="Replay"
        onShare={shareId ? handleCopyShareLink : undefined}
        shareCopied={shareCopied}
        onOpenCustomizer={!readOnlyRecipient ? onOpenCustomizer : undefined}
        topBanner={topBannerNode}
        disableHistorySync={disableHistorySync}
        historyParam={isBirthdayExperience ? 'chapter' : 'scene'}
        embedded={embedded}
        reserveAudioCorner={false}
        backdrop={ambientBackdropNode}
        headerActions={<AudioController config={hydratedConfig} compact={true} />}
        finaleActions={finaleFooterNode}
        ariaLabel={`${hydratedConfig.occasionTitle || 'Surprise'} story for ${hydratedConfig.recipientName}`}
      />
    </div>
  );
}

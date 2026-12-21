import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Check,
  Heart,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ExperienceSectionId,
  LoveCoupon,
  SurpriseConfig,
} from '../types';
import { getThemeStyles } from '../utils/themeStyles';
import { sound } from '../utils/audio';
import { fireFireworks, fireHeartConfetti } from '../utils/confetti';
import { BirthdayJhalar } from './BirthdayJhalar';
import { BirthdayHero } from './BirthdayHero';
import { InteractiveCake } from './InteractiveCake';
import { MemoryPolaroids } from './MemoryPolaroids';
import { LoveJar } from './LoveJar';
import { LoveCoupons } from './LoveCoupons';
import { GiftBoxReveal } from './GiftBoxReveal';
import { VinylVoiceNotePlayer } from './VoiceNoteStudio';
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

const ThreeDRomanticStage = lazy(() =>
  import('./ThreeDRomanticStage').then((m) => ({ default: m.ThreeDRomanticStage }))
);

export type BirthdayChapterId =
  | 'welcome'
  | 'wishes'
  | 'memories'
  | 'letter'
  | 'cake'
  | 'coupons'
  | 'finale';

export interface BirthdayChapterDefinition {
  id: BirthdayChapterId;
  navLabel: string;
  title: string;
  icon: string;
}

export function buildBirthdayChapters(
  orderedSections: ExperienceSectionId[],
  config: SurpriseConfig,
  readOnlyRecipient: boolean
): BirthdayChapterDefinition[] {
  const has = (id: ExperienceSectionId) => orderedSections.includes(id);
  const hasVoiceContent =
    has('voice-note') && (Boolean(config.experience?.voiceNoteUrl) || !readOnlyRecipient);
  const has3DStage =
    has('three-d-heart') && config.experience?.threeDMode !== 'none';
  const hasCake =
    has('interactive-cake') && config.showCakeSection !== false;

  const chapters: BirthdayChapterDefinition[] = [];

  if (has('hero-letter') || has('live-countdown')) {
    chapters.push({
      id: 'welcome',
      navLabel: 'Welcome',
      title: 'Welcome & Celebration',
      icon: '✨',
    });
  }

  if (has('love-jar') || has('wish-balloons')) {
    chapters.push({
      id: 'wishes',
      navLabel: 'Birthday Wishes',
      title: 'Birthday Wishes & Reasons',
      icon: '🌟',
    });
  }

  if (has('photo-memories') || has('love-timeline')) {
    chapters.push({
      id: 'memories',
      navLabel: 'Our Memories',
      title: 'Memories & Photo Gallery',
      icon: '📸',
    });
  }

  if (has('hero-letter') || hasVoiceContent || has('storybook-flip')) {
    chapters.push({
      id: 'letter',
      navLabel: 'Love Letter',
      title: 'Personal Letter & Message',
      icon: '💌',
    });
  }

  if (hasCake) {
    chapters.push({
      id: 'cake',
      navLabel: 'Birthday Cake',
      title: 'Cake & Candles Ceremony',
      icon: '🎂',
    });
  }

  if (
    has('love-coupons') ||
    has('spin-wheel') ||
    has('mini-quiz') ||
    has('scratch-reveal') ||
    has('foggy-reveal')
  ) {
    chapters.push({
      id: 'coupons',
      navLabel: 'Love Coupons',
      title: 'Coupons & Playful Surprises',
      icon: '🎟️',
    });
  }

  if (has('gift-reveal') || has('proposal-question') || has3DStage) {
    chapters.push({
      id: 'finale',
      navLabel: 'Grand Finale',
      title: 'Final Gift Reveal',
      icon: '🎁',
    });
  }

  if (chapters.length === 0) {
    chapters.push({
      id: 'welcome',
      navLabel: 'Welcome',
      title: 'Welcome & Celebration',
      icon: '✨',
    });
  }

  return chapters;
}

interface BirthdayChapterExperienceProps {
  config: SurpriseConfig;
  orderedSections: ExperienceSectionId[];
  chapters: BirthdayChapterDefinition[];
  activeChapterId: BirthdayChapterId;
  transitionDirection: 1 | -1;
  readOnlyRecipient: boolean;
  shareId?: string;
  onSelectChapter: (chapterId: BirthdayChapterId) => void;
  onReplayExperience: () => void;
  onUpdateCoupons?: (coupons: LoveCoupon[]) => void;
  onSaveWish?: (wish: string) => void;
  onSavePhotoBoothStrip?: (strip: { id: string; url: string; caption: string; createdAt: string }) => void;
  onOpenCustomizer?: () => void;
  /** When true, rendered inside CinematicStoryStage (avoids duplicate header/footer nav bars) */
  embeddedInStage?: boolean;
}

export function BirthdayChapterExperience({
  config,
  orderedSections,
  chapters,
  activeChapterId,
  transitionDirection,
  readOnlyRecipient,
  shareId,
  onSelectChapter,
  onReplayExperience,
  onUpdateCoupons,
  onSaveWish,
  onSavePhotoBoothStrip,
  onOpenCustomizer,
  embeddedInStage = false,
}: BirthdayChapterExperienceProps) {
  const themeStyles = useMemo(() => getThemeStyles(config.theme), [config.theme]);
  const prefersReducedMotion = useReducedMotion();
  const [showFinaleCompleteModal, setShowFinaleCompleteModal] = useState(false);

  const has = (id: ExperienceSectionId) => orderedSections.includes(id);

  const currentIndex = Math.max(
    0,
    chapters.findIndex((c) => c.id === activeChapterId)
  );
  const currentChapter = chapters[currentIndex] || chapters[0];
  const prevChapter = currentIndex > 0 ? chapters[currentIndex - 1] : null;
  const nextChapter = currentIndex < chapters.length - 1 ? chapters[currentIndex + 1] : null;
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === chapters.length - 1;
  const progressPct = chapters.length > 0 ? ((currentIndex + 1) / chapters.length) * 100 : 100;

  // Close finale completion card if navigating away
  useEffect(() => {
    if (!isLast) {
      setShowFinaleCompleteModal(false);
    }
  }, [isLast]);

  // Keyboard arrow navigation between chapters when standalone (CinematicStoryStage handles it when embedded)
  useEffect(() => {
    if (embeddedInStage) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (showFinaleCompleteModal) {
        if (e.key === 'Escape') setShowFinaleCompleteModal(false);
        return;
      }
      if (e.key === 'ArrowRight' && nextChapter) {
        sound.playSparkleChime();
        onSelectChapter(nextChapter.id);
      } else if (e.key === 'ArrowLeft' && prevChapter) {
        sound.playPop();
        onSelectChapter(prevChapter.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [embeddedInStage, nextChapter, prevChapter, onSelectChapter, showFinaleCompleteModal]);

  const handleGoPrev = () => {
    if (!prevChapter) return;
    sound.playPop();
    onSelectChapter(prevChapter.id);
  };

  const handleGoNext = () => {
    if (!nextChapter) return;
    sound.playSparkleChime();
    onSelectChapter(nextChapter.id);
  };

  const handleFinishCelebration = () => {
    sound.playCelebrationPop();
    fireHeartConfetti();
    setTimeout(() => fireFireworks(), 350);
    setShowFinaleCompleteModal(true);
  };

  const handleReplay = () => {
    setShowFinaleCompleteModal(false);
    sound.playSparkleChime();
    onReplayExperience();
  };

  const renderChapterBody = (chapterId: BirthdayChapterId) => {
    switch (chapterId) {
      case 'welcome':
        return (
          <div className="space-y-4">
            <BirthdayJhalar config={config} />
            {has('hero-letter') && (
              <BirthdayHero
                config={config}
                displayPart="welcome"
                hideNavCta
                onScrollToCake={handleGoNext}
              />
            )}
            {has('live-countdown') && <LiveCountdownSection config={config} />}
          </div>
        );

      case 'wishes':
        return (
          <div className="space-y-6">
            {has('love-jar') && (
              <LoveJar
                config={config}
                onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
                readOnlyRecipient={readOnlyRecipient}
              />
            )}
            {has('wish-balloons') && <WishBalloonsSection config={config} />}
          </div>
        );

      case 'memories':
        return (
          <div className="space-y-6">
            {has('photo-memories') && (
              <MemoryPolaroids
                config={config}
                onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
                onSavePhotoBoothStrip={readOnlyRecipient ? undefined : onSavePhotoBoothStrip}
                readOnlyRecipient={readOnlyRecipient}
              />
            )}
            {has('love-timeline') && <LoveTimelineSection config={config} />}
          </div>
        );

      case 'letter':
        return (
          <div className="space-y-6">
            {has('hero-letter') && (
              <BirthdayHero
                config={config}
                displayPart="letter"
                hideNavCta
                onScrollToCake={handleGoNext}
              />
            )}
            {has('voice-note') && (
              <VinylVoiceNotePlayer
                config={config}
                onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
                readOnlyRecipient={readOnlyRecipient}
              />
            )}
            {has('storybook-flip') && <StorybookFlipSection config={config} />}
          </div>
        );

      case 'cake':
        return (
          <div>
            {has('interactive-cake') && config.showCakeSection !== false && (
              <InteractiveCake config={config} onSaveWish={onSaveWish} />
            )}
          </div>
        );

      case 'coupons':
        return (
          <div className="space-y-6">
            {has('love-coupons') && (
              <LoveCoupons
                config={config}
                onUpdateCoupons={onUpdateCoupons || (() => {})}
                onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
                readOnlyRecipient={readOnlyRecipient}
              />
            )}
            {has('scratch-reveal') && <ScratchRevealSection config={config} />}
            {has('foggy-reveal') && <FoggyRevealSection config={config} />}
            {has('mini-quiz') && <MiniQuizSection config={config} />}
            {has('spin-wheel') && <SpinWheelSection config={config} />}
          </div>
        );

      case 'finale':
        return (
          <div className="space-y-6">
            {has('proposal-question') && <ProposalQuestionSection config={config} />}
            {has('gift-reveal') && (
              <GiftBoxReveal
                config={config}
                onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
                readOnlyRecipient={readOnlyRecipient}
                shareId={shareId}
              />
            )}
            {has('three-d-heart') && config.experience?.threeDMode !== 'none' && (
              <Suspense fallback={null}>
                <ThreeDRomanticStage config={config} />
              </Suspense>
            )}
          </div>
        );

      default:
        return null;
    }
  };

  const redeemedCount = (config.coupons || []).filter((c) => c.redeemed).length;
  const totalCoupons = (config.coupons || []).length;

  if (embeddedInStage) {
    return (
      <div className="relative z-10 w-full max-w-5xl mx-auto px-3 sm:px-6">
        {renderChapterBody(currentChapter.id)}

        {isLast && (
          <div className="flex justify-center pt-6 pb-2">
            <button
              id="chapter-finish-btn"
              type="button"
              onClick={handleFinishCelebration}
              className={`inline-flex items-center justify-center gap-2 px-6 py-3 ${themeStyles.buttonShapeClass} bg-gradient-to-r ${themeStyles.accentBtnGradient} text-white text-sm font-semibold shadow-lg hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer min-h-[46px]`}
            >
              <Sparkles className="w-4 h-4 text-amber-200 shrink-0" />
              <span>Finish Surprise</span>
            </button>
          </div>
        )}

        <AnimatePresence>
          {showFinaleCompleteModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowFinaleCompleteModal(false)}
              className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
            >
              <motion.div
                initial={{ scale: 0.92, opacity: 0, y: 18 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.92, opacity: 0, y: 18 }}
                transition={{ duration: 0.25 }}
                onClick={(e) => e.stopPropagation()}
                className={`relative max-w-md w-full ${themeStyles.cardBg} border-2 ${themeStyles.cardBorder} ${themeStyles.cardRadiusClass} p-6 sm:p-8 shadow-2xl text-center space-y-5`}
              >
                <button
                  type="button"
                  aria-label="Close celebration summary"
                  onClick={() => setShowFinaleCompleteModal(false)}
                  className="absolute top-4 right-4 p-2 rounded-full text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center"
                >
                  <X className="w-5 h-5" />
                </button>
                <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-tr from-rose-500 to-amber-500 flex items-center justify-center text-white shadow-lg">
                  <Award className="w-7 h-7" />
                </div>
                <div className="space-y-1.5">
                  <h3 className={`${themeStyles.displayFontClass} text-2xl sm:text-3xl font-bold ${themeStyles.cardTitleColor}`}>
                    Happy Birthday, {config.recipientName}!
                  </h3>
                  <p className={`text-sm ${themeStyles.cardBodyColor} leading-relaxed`}>
                    You have explored all {chapters.length} chapters crafted with love by {config.senderName}.
                  </p>
                </div>
                <div className={`p-4 rounded-2xl ${themeStyles.cardHighlightBg} border ${themeStyles.cardBorder} text-left space-y-2 text-xs sm:text-sm`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={themeStyles.cardMutedColor}>Memories Shared</span>
                    <span className={`font-semibold tabular-nums-clean ${themeStyles.cardTitleColor}`}>
                      {config.polaroids.length}
                    </span>
                  </div>
                  {totalCoupons > 0 && (
                    <div className="flex items-center justify-between gap-2">
                      <span className={themeStyles.cardMutedColor}>Love Coupons Claimed</span>
                      <span className={`font-semibold tabular-nums-clean ${themeStyles.cardTitleColor}`}>
                        {redeemedCount} / {totalCoupons}
                      </span>
                    </div>
                  )}
                  {config.sealedWish && (
                    <div className="pt-2 border-t border-stone-400/20">
                      <div className={`text-[11px] font-semibold flex items-center gap-1 ${themeStyles.badgeText}`}>
                        <Check className="w-3.5 h-3.5" />
                        <span>Sealed Birthday Wish</span>
                      </div>
                      <p className={`italic mt-0.5 ${themeStyles.cardTitleColor}`}>
                        "{config.sealedWish}"
                      </p>
                    </div>
                  )}
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handleReplay}
                    className={`flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 ${themeStyles.buttonShapeClass} bg-gradient-to-r ${themeStyles.accentBtnGradient} text-white text-sm font-semibold shadow-md hover:brightness-110 cursor-pointer min-h-[46px]`}
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Replay from Start</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFinaleCompleteModal(false)}
                    className={`flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 ${themeStyles.buttonShapeClass} border ${themeStyles.cardBorder} ${themeStyles.cardTitleColor} text-sm font-semibold hover:brightness-105 cursor-pointer min-h-[46px]`}
                  >
                    <Heart className="w-4 h-4 text-rose-500" />
                    <span>Stay on Finale</span>
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div className="relative z-10 flex flex-col min-h-[calc(100vh-140px)]">
      {/* Minimal Editorial Progress Bar & Step Indicator */}
      <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 pt-4 pb-2">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          {/* Clean Unboxed Chapter Metadata */}
          <div className="flex items-center gap-2 text-xs sm:text-sm font-medium tabular-nums-clean">
            <span className={`font-semibold ${themeStyles.cardTitleColor}`}>
              Chapter {currentIndex + 1} of {chapters.length}
            </span>
            <span aria-hidden="true" className={themeStyles.cardMutedColor}>
              ·
            </span>
            <span className={`${themeStyles.displayFontClass} font-bold ${themeStyles.badgeText}`}>
              {currentChapter.title}
            </span>
          </div>

          {/* Interactive Step Dots */}
          <div
            className="flex items-center gap-1.5"
            role="tablist"
            aria-label="Birthday surprise chapters"
          >
            {chapters.map((ch, idx) => {
              const active = ch.id === currentChapter.id;
              const visited = idx < currentIndex;
              return (
                <button
                  key={ch.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Chapter ${idx + 1}: ${ch.title}`}
                  title={`${idx + 1}. ${ch.title}`}
                  onClick={() => {
                    if (ch.id === currentChapter.id) return;
                    sound.playPop();
                    onSelectChapter(ch.id);
                  }}
                  className="py-2 px-0.5 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded-full"
                >
                  <span
                    className={`block h-2 rounded-full transition-all duration-300 ${
                      active
                        ? `w-7 bg-gradient-to-r ${themeStyles.accentBtnGradient} shadow-xs`
                        : visited
                        ? 'w-2.5 bg-rose-400/80 dark:bg-rose-400/70'
                        : 'w-2.5 bg-stone-400/35 hover:bg-rose-300'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Hairline Progress Fill */}
        <div className="mt-2 h-1 w-full rounded-full bg-stone-400/20 overflow-hidden">
          <div
            className={`h-full rounded-full bg-gradient-to-r ${themeStyles.accentBtnGradient} transition-all duration-500 ease-out`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Single Active Chapter Screen with Smooth Fade/Slide Reveal */}
      <div className="flex-1 flex flex-col justify-center">
        <AnimatePresence mode="wait" custom={transitionDirection}>
          <motion.div
            key={currentChapter.id}
            custom={transitionDirection}
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, x: transitionDirection * 28 }
            }
            animate={{ opacity: 1, x: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, x: transitionDirection * -28 }
            }
            transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
            className="w-full"
          >
            {renderChapterBody(currentChapter.id)}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Bottom Chapter Navigation Bar (Placed in-flow clear of floating Audio button) */}
      <div className="max-w-4xl w-full mx-auto px-4 sm:px-6 pt-4 pb-20 sm:pb-10">
        <div
          className={`${themeStyles.cardBg} border ${themeStyles.cardBorder} ${themeStyles.cardRadiusClass} p-3 sm:p-4 shadow-lg backdrop-blur-md flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3`}
        >
          {/* Back Button */}
          <div className="flex items-center justify-between sm:justify-start gap-3">
            {!isFirst && prevChapter ? (
              <button
                id="chapter-back-btn"
                type="button"
                onClick={handleGoPrev}
                className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 ${themeStyles.buttonShapeClass} border ${themeStyles.cardBorder} ${themeStyles.cardHighlightBg} ${themeStyles.cardTitleColor} text-sm font-semibold hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer min-h-[48px] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500`}
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Back</span>
              </button>
            ) : (
              <div className={`text-xs font-medium px-2 ${themeStyles.cardMutedColor}`}>
                Start of your surprise
              </div>
            )}

            <span className={`sm:hidden text-xs font-semibold tabular-nums-clean ${themeStyles.cardMutedColor}`}>
              {currentIndex + 1} / {chapters.length}
            </span>
          </div>

          {/* Center Chapter Indicator (Desktop) */}
          <div className={`hidden sm:flex items-center gap-2 text-xs font-semibold tabular-nums-clean ${themeStyles.cardMutedColor}`}>
            <span>
              Page {currentIndex + 1} of {chapters.length}
            </span>
            <span aria-hidden="true">·</span>
            <span className={themeStyles.cardTitleColor}>{currentChapter.navLabel}</span>
          </div>

          {/* Primary Next / Finish & Replay Actions */}
          <div className="flex items-center justify-end gap-2.5">
            {!isLast && nextChapter ? (
              <button
                id="chapter-next-btn"
                type="button"
                onClick={handleGoNext}
                className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 ${themeStyles.buttonShapeClass} bg-gradient-to-r ${themeStyles.accentBtnGradient} text-white text-sm font-semibold shadow-lg hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer min-h-[48px] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300`}
              >
                <span>Next: {nextChapter.navLabel}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            ) : (
              <div className="flex flex-wrap sm:flex-nowrap items-center justify-end gap-2.5 w-full sm:w-auto">
                <button
                  id="chapter-replay-btn"
                  type="button"
                  onClick={handleReplay}
                  className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 ${themeStyles.buttonShapeClass} border ${themeStyles.cardBorder} ${themeStyles.cardHighlightBg} ${themeStyles.cardTitleColor} text-sm font-semibold hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer min-h-[48px] whitespace-nowrap shrink-0`}
                >
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  <span>Replay</span>
                </button>
                <button
                  id="chapter-finish-btn"
                  type="button"
                  onClick={handleFinishCelebration}
                  className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-6 py-3 ${themeStyles.buttonShapeClass} bg-gradient-to-r ${themeStyles.accentBtnGradient} text-white text-sm font-semibold shadow-lg hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer min-h-[48px] whitespace-nowrap shrink-0`}
                >
                  <Sparkles className="w-4 h-4 text-amber-200 shrink-0" />
                  <span>Finish Surprise</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Grand Finale Completion Modal */}
      <AnimatePresence>
        {showFinaleCompleteModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowFinaleCompleteModal(false)}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0, y: 18 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.92, opacity: 0, y: 18 }}
              transition={{ duration: 0.25 }}
              onClick={(e) => e.stopPropagation()}
              className={`relative max-w-md w-full ${themeStyles.cardBg} border-2 ${themeStyles.cardBorder} ${themeStyles.cardRadiusClass} p-6 sm:p-8 shadow-2xl text-center space-y-5`}
            >
              <button
                type="button"
                aria-label="Close celebration summary"
                onClick={() => setShowFinaleCompleteModal(false)}
                className="absolute top-4 right-4 p-2 rounded-full text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-tr from-rose-500 to-amber-500 flex items-center justify-center text-white shadow-lg">
                <Award className="w-7 h-7" />
              </div>

              <div className="space-y-1.5">
                <h3 className={`${themeStyles.displayFontClass} text-2xl sm:text-3xl font-bold ${themeStyles.cardTitleColor}`}>
                  Happy Birthday, {config.recipientName}!
                </h3>
                <p className={`text-sm ${themeStyles.cardBodyColor} leading-relaxed`}>
                  You have explored all {chapters.length} chapters crafted with love by {config.senderName}.
                </p>
              </div>

              {/* Real Personal Keepsake Summary */}
              <div className={`p-4 rounded-2xl ${themeStyles.cardHighlightBg} border ${themeStyles.cardBorder} text-left space-y-2 text-xs sm:text-sm`}>
                <div className="flex items-center justify-between gap-2">
                  <span className={themeStyles.cardMutedColor}>Memories Shared</span>
                  <span className={`font-semibold tabular-nums-clean ${themeStyles.cardTitleColor}`}>
                    {config.polaroids.length}
                  </span>
                </div>
                {totalCoupons > 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <span className={themeStyles.cardMutedColor}>Love Coupons Claimed</span>
                    <span className={`font-semibold tabular-nums-clean ${themeStyles.cardTitleColor}`}>
                      {redeemedCount} / {totalCoupons}
                    </span>
                  </div>
                )}
                {config.sealedWish && (
                  <div className="pt-2 border-t border-stone-400/20">
                    <div className={`text-[11px] font-semibold flex items-center gap-1 ${themeStyles.badgeText}`}>
                      <Check className="w-3.5 h-3.5" />
                      <span>Sealed Birthday Wish</span>
                    </div>
                    <p className={`italic mt-0.5 ${themeStyles.cardTitleColor}`}>
                      "{config.sealedWish}"
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleReplay}
                  className={`flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 ${themeStyles.buttonShapeClass} bg-gradient-to-r ${themeStyles.accentBtnGradient} text-white text-sm font-semibold shadow-md hover:brightness-110 cursor-pointer min-h-[46px]`}
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Replay from Start</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowFinaleCompleteModal(false)}
                  className={`flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 ${themeStyles.buttonShapeClass} border ${themeStyles.cardBorder} ${themeStyles.cardTitleColor} text-sm font-semibold hover:brightness-105 cursor-pointer min-h-[46px]`}
                >
                  <Heart className="w-4 h-4 text-rose-500" />
                  <span>Stay on Finale</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

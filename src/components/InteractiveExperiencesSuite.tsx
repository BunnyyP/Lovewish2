import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import gsap from 'gsap';
import {
  BookOpen,
  CalendarHeart,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eraser,
  Gift,
  Heart,
  HelpCircle,
  Lock,
  RotateCcw,
  Sparkles,
  Trophy,
  Wind,
} from 'lucide-react';
import {
  BirthdayConfig,
  QuizQuestionItem,
  SpinWheelOption,
  StoryPageItem,
  TimelineMemoryItem,
} from '../types';
import { getThemeStyles } from '../utils/themeStyles';
import { fireHeartConfetti, fireMultiColorConfetti } from '../utils/confetti';
import { sound } from '../utils/audio';

const DEFAULT_TIMELINE: TimelineMemoryItem[] = [
  {
    id: 'tl-1',
    date: 'Day One',
    title: 'The Spark That Started Everything',
    description: 'The unforgettable moment our paths crossed and everything quietly shifted.',
    location: 'Where we met',
  },
  {
    id: 'tl-2',
    date: 'First Date',
    title: 'Hours Felt Like Minutes',
    description: 'Laughing over tiny stories until the lights dimmed and neither wanted to leave.',
    location: 'Our favorite corner',
  },
  {
    id: 'tl-3',
    date: 'Today & Forever',
    title: 'Still Choosing You Every Morning',
    description: 'Every season with you feels warmer, softer, and infinitely more meaningful.',
    location: 'Right here with you',
  },
];

const DEFAULT_STORY_PAGES: StoryPageItem[] = [
  {
    id: 'sp-1',
    chapterLabel: 'Chapter I',
    title: 'Before You Arrived',
    body: 'Days moved by quietly, waiting for someone who would make ordinary afternoons feel like poetry.',
  },
  {
    id: 'sp-2',
    chapterLabel: 'Chapter II',
    title: 'Your Smile Changed the Season',
    body: 'The first time I heard you laugh, every worry softened. Since that moment, home has been wherever you are.',
  },
  {
    id: 'sp-3',
    chapterLabel: 'Chapter III',
    title: 'All Our Tomorrows',
    body: 'Whatever adventures await us next, my favorite part of every plan is that we walk into them hand in hand.',
  },
];

const DEFAULT_QUIZ: QuizQuestionItem[] = [
  {
    id: 'qz-1',
    question: 'What is my absolute favorite thing about us?',
    options: ['How effortlessly we laugh together', 'Our late-night talks', 'Everything about you', 'All of the above'],
    correctIndex: 3,
    sweetNote: 'Honestly, every tiny piece of our story is my favorite.',
  },
  {
    id: 'qz-2',
    question: 'How long do I plan on annoying and spoiling you?',
    options: ['Just this year', 'Until we grow old', 'Every lifetime after this too'],
    correctIndex: 2,
    sweetNote: 'Locked in for every lifetime — no refunds accepted!',
  },
];

const DEFAULT_WHEEL: SpinWheelOption[] = [
  { id: 'sw-1', label: 'Candlelight Dinner', emoji: '🕯️', rewardNote: 'Dress up — dinner is completely on me tonight!' },
  { id: 'sw-2', label: 'Surprise Movie Night', emoji: '🎬', rewardNote: 'Your favorite snacks, blankets, and your pick of movie.' },
  { id: 'sw-3', label: '100 Warm Hugs', emoji: '🤗', rewardNote: 'Redeemable immediately, no expiration date!' },
  { id: 'sw-4', label: 'Sunset Long Drive', emoji: '🌅', rewardNote: 'Playlist of our favorite songs & nowhere to rush.' },
  { id: 'sw-5', label: 'Dessert Treat', emoji: '🍰', rewardNote: 'Any pastry, ice cream, or chocolate craving granted!' },
  { id: 'sw-6', label: 'Weekend Getaway', emoji: '✨', rewardNote: 'Pick a cozy spot and let us escape for a day.' },
];

// ============================================================
// 1. LIVE COUNTDOWN & RELATIONSHIP TIMER
// ============================================================
export function LiveCountdownSection({ config }: { config: BirthdayConfig }) {
  const themeStyles = getThemeStyles(config.theme);
  const exp = config.experience;
  const targetStr = exp?.countdownTargetIso || `${config.birthdayDate}T00:00:00`;
  const lockMode = Boolean(exp?.countdownLockUntilTarget);

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const tid = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tid);
  }, []);

  const parsedTarget = Date.parse(targetStr);
  const validTarget = Number.isFinite(parsedTarget) ? parsedTarget : Date.now() + 86400000;
  const diff = validTarget - nowMs;
  const arrived = diff <= 0;
  const absDiff = Math.abs(diff);

  const days = Math.floor(absDiff / 86400000);
  const hours = Math.floor((absDiff / 3600000) % 24);
  const mins = Math.floor((absDiff / 60000) % 60);
  const secs = Math.floor((absDiff / 1000) % 60);

  return (
    <section id="live-countdown" className="py-10 px-4 max-w-4xl mx-auto text-center">
      <div className={`${themeStyles.cardBg} border ${themeStyles.cardBorder} ${themeStyles.cardRadiusClass} p-6 sm:p-8`}>
        <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${themeStyles.badgeBg} ${themeStyles.badgeBorder} ${themeStyles.badgeText} mb-3`}>
          {lockMode && !arrived ? <Lock className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
          <span>{arrived ? 'Celebration Moment Reached' : 'Counting Every Second'}</span>
        </div>

        <h3 className={`text-2xl sm:text-3xl font-bold ${themeStyles.displayFontClass} ${themeStyles.cardTitleColor}`}>
          {exp?.countdownLabel || (arrived ? `Celebrating ${config.recipientName} Today` : `Countdown to ${config.recipientName}'s Big Moment`)}
        </h3>

        <div className="grid grid-cols-4 gap-2.5 sm:gap-4 max-w-xl mx-auto mt-6 tabular-nums-clean">
          {[
            { v: days, label: 'Days' },
            { v: hours, label: 'Hours' },
            { v: mins, label: 'Minutes' },
            { v: secs, label: 'Seconds' },
          ].map((b) => (
            <div key={b.label} className={`p-3 sm:p-4 rounded-2xl border ${themeStyles.counterCardBg}`}>
              <div className={`text-2xl sm:text-4xl font-bold ${themeStyles.displayFontClass} ${themeStyles.counterNumberColor}`}>
                {String(b.v).padStart(2, '0')}
              </div>
              <div className={`text-[11px] sm:text-xs font-medium mt-1 ${themeStyles.counterLabelColor}`}>
                {b.label}
              </div>
            </div>
          ))}
        </div>

        <p className={`text-xs mt-4 ${themeStyles.cardMutedColor}`}>
          {arrived
            ? 'The wait is over — every blessing and wish is live right now!'
            : `Local timezone: ${Intl.DateTimeFormat().resolvedOptions().timeZone}`}
        </p>
      </div>
    </section>
  );
}

// ============================================================
// 2. MULTI-PAGE STORYBOOK FLIP
// ============================================================
export function StorybookFlipSection({ config }: { config: BirthdayConfig }) {
  const themeStyles = getThemeStyles(config.theme);
  const pages = config.experience?.storyPages?.length ? config.experience.storyPages : DEFAULT_STORY_PAGES;
  const [pageIdx, setPageIdx] = useState(0);
  const current = pages[Math.min(pageIdx, pages.length - 1)];

  return (
    <section id="storybook-flip" className="py-12 px-4 max-w-4xl mx-auto">
      <div className="text-center mb-6">
        <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${themeStyles.badgeBg} ${themeStyles.badgeBorder} ${themeStyles.badgeText} mb-2`}>
          <BookOpen className="w-3.5 h-3.5" />
          <span>Interactive Love Storybook</span>
        </div>
        <h3 className={`text-3xl font-bold ${themeStyles.displayFontClass} ${themeStyles.cardTitleColor}`}>
          Pages Written For Us
        </h3>
      </div>

      <div className={`${themeStyles.letterPaperBg} border ${themeStyles.letterPaperBorder} ${themeStyles.cardRadiusClass} p-6 sm:p-10 relative overflow-hidden`}>
        <AnimatePresence mode="wait">
          <motion.div
            key={current.id}
            initial={{ opacity: 0, rotateY: -12, x: 24 }}
            animate={{ opacity: 1, rotateY: 0, x: 0 }}
            exit={{ opacity: 0, rotateY: 12, x: -24 }}
            transition={{ duration: 0.35 }}
            className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center"
          >
            {current.imageUrl && (
              <div className="md:col-span-5">
                <div className={themeStyles.photoFrameClass}>
                  <img
                    loading="lazy"
                    decoding="async"
                    src={current.imageUrl}
                    alt={current.title}
                    className="w-full h-56 object-cover rounded-lg"
                  />
                </div>
              </div>
            )}
            <div className={current.imageUrl ? 'md:col-span-7 space-y-3' : 'md:col-span-12 space-y-3 text-center max-w-2xl mx-auto'}>
              <div className={`text-xs uppercase font-bold tracking-widest ${themeStyles.cardMutedColor}`}>
                {current.chapterLabel} • Page {pageIdx + 1} of {pages.length}
              </div>
              <h4 className={`text-2xl sm:text-3xl font-bold ${themeStyles.displayFontClass} ${themeStyles.letterTitleColor}`}>
                {current.title}
              </h4>
              <p className={`font-casual text-xl leading-relaxed ${themeStyles.letterBodyColor}`}>
                {current.body}
              </p>
            </div>
          </motion.div>
        </AnimatePresence>

        <div className="flex items-center justify-between pt-6 mt-6 border-t border-stone-500/20">
          <button
            type="button"
            disabled={pageIdx === 0}
            onClick={() => {
              sound.playPop();
              setPageIdx((p) => Math.max(0, p - 1));
            }}
            className={`inline-flex items-center gap-1.5 px-4 py-2 ${themeStyles.buttonShapeClass} border ${themeStyles.cardBorder} text-xs font-semibold disabled:opacity-40 cursor-pointer min-h-[42px]`}
          >
            <ChevronLeft className="w-4 h-4" /> Previous Page
          </button>

          <div className="flex items-center gap-1.5">
            {pages.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                aria-label={`Go to page ${idx + 1}`}
                onClick={() => setPageIdx(idx)}
                className={`w-2.5 h-2.5 rounded-full transition-all cursor-pointer ${
                  idx === pageIdx ? 'bg-rose-500 w-6' : 'bg-stone-400/50'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            disabled={pageIdx >= pages.length - 1}
            onClick={() => {
              sound.playPop();
              setPageIdx((p) => Math.min(pages.length - 1, p + 1));
            }}
            className={`inline-flex items-center gap-1.5 px-4 py-2 ${themeStyles.buttonShapeClass} bg-gradient-to-r ${themeStyles.accentBtnGradient} text-white text-xs font-semibold disabled:opacity-40 cursor-pointer min-h-[42px]`}
          >
            Turn Page <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </section>
  );
}

// ============================================================
// 3. INTERACTIVE TIMELINE STORY (GSAP POLISHED)
// ============================================================
export function LoveTimelineSection({ config }: { config: BirthdayConfig }) {
  const themeStyles = getThemeStyles(config.theme);
  const events = config.experience?.timelineEvents?.length ? config.experience.timelineEvents : DEFAULT_TIMELINE;
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const cards = el.querySelectorAll('.timeline-milestone-card');
    const ctx = gsap.context(() => {
      gsap.fromTo(
        cards,
        { opacity: 0, y: 24 },
        { opacity: 1, y: 0, duration: 0.55, stagger: 0.12, ease: 'power2.out' }
      );
    }, containerRef);
    return () => ctx.revert();
  }, [events.length]);

  return (
    <section id="love-timeline" ref={containerRef} className="py-12 px-4 max-w-4xl mx-auto">
      <div className="text-center mb-8">
        <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${themeStyles.badgeBg} ${themeStyles.badgeBorder} ${themeStyles.badgeText} mb-2`}>
          <CalendarHeart className="w-3.5 h-3.5" />
          <span>Our Journey Together</span>
        </div>
        <h3 className={`text-3xl font-bold ${themeStyles.displayFontClass} ${themeStyles.cardTitleColor}`}>
          Milestones We Treasure
        </h3>
      </div>

      <div className="relative space-y-5 before:absolute before:left-5 sm:before:left-1/2 before:top-2 before:bottom-2 before:w-0.5 before:bg-rose-400/40">
        {events.map((item, idx) => (
          <div
            key={item.id}
            className={`timeline-milestone-card relative flex flex-col sm:flex-row items-start sm:items-center gap-4 ${
              idx % 2 === 0 ? 'sm:flex-row' : 'sm:flex-row-reverse'
            }`}
          >
            <div className="absolute left-5 sm:left-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-rose-500 border-4 border-white dark:border-stone-900 shadow-md z-10" />
            <div className="sm:w-1/2 pl-12 sm:pl-0 sm:px-6 w-full">
              <div className={`${themeStyles.cardBg} border ${themeStyles.cardBorder} ${themeStyles.cardRadiusClass} p-5 space-y-2`}>
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-rose-500">
                  <span>{item.date}</span>
                  {item.location && <span className={themeStyles.cardMutedColor}>{item.location}</span>}
                </div>
                <h4 className={`text-lg font-bold ${themeStyles.displayFontClass} ${themeStyles.cardTitleColor}`}>
                  {item.title}
                </h4>
                <p className={`text-sm leading-relaxed ${themeStyles.cardBodyColor}`}>{item.description}</p>
                {item.imageUrl && (
                  <img
                    loading="lazy"
                    decoding="async"
                    src={item.imageUrl}
                    alt={item.title}
                    className="w-full h-36 object-cover rounded-xl mt-2"
                  />
                )}
              </div>
            </div>
            <div className="hidden sm:block sm:w-1/2" />
          </div>
        ))}
      </div>
    </section>
  );
}

// ============================================================
// 4. SCRATCH-TO-REVEAL SECRET CARD
// ============================================================
export function ScratchRevealSection({ config }: { config: BirthdayConfig }) {
  const themeStyles = getThemeStyles(config.theme);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [revealed, setRevealed] = useState(false);
  const isDrawingRef = useRef(false);
  const scratchTitle = config.experience?.scratchCardTitle || 'Scratch to Reveal Your Secret Note';
  const secretText =
    config.experience?.scratchCardSecret ||
    `No matter where life takes us, you will always be my favorite hello and hardest goodbye, ${config.recipientName}.`;

  const paintCover = () => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    setRevealed(false);
    const g = ctx.createLinearGradient(0, 0, c.width, c.height);
    g.addColorStop(0, '#fb7185');
    g.addColorStop(0.5, '#f59e0b');
    g.addColorStop(1, '#db2777');
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '600 18px "Playfair Display", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('✨ Rub or Scratch Here ✨', c.width / 2, c.height / 2 + 6);
  };

  useEffect(() => {
    paintCover();
  }, [secretText]);

  const scratchAt = (clientX: number, clientY: number) => {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * c.width;
    const y = ((clientY - rect.top) / rect.height) * c.height;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(x, y, 24, 0, Math.PI * 2);
    ctx.fill();
  };

  return (
    <section id="scratch-reveal" className="py-12 px-4 max-w-2xl mx-auto text-center">
      <div className={`${themeStyles.cardBg} border ${themeStyles.cardBorder} ${themeStyles.cardRadiusClass} p-6 sm:p-8 space-y-4`}>
        <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${themeStyles.badgeBg} ${themeStyles.badgeBorder} ${themeStyles.badgeText}`}>
          <Eraser className="w-3.5 h-3.5" />
          <span>Interactive Scratch Card</span>
        </div>
        <h3 className={`text-2xl font-bold ${themeStyles.displayFontClass} ${themeStyles.cardTitleColor}`}>
          {scratchTitle}
        </h3>

        <div className="relative max-w-md mx-auto h-44 rounded-2xl overflow-hidden border border-rose-300/60 bg-gradient-to-br from-rose-50 to-amber-50 flex items-center justify-center p-6 shadow-inner">
          <p className="font-handwriting text-2xl sm:text-3xl text-rose-900 font-bold leading-snug select-none">
            {secretText}
          </p>
          {!revealed && (
            <canvas
              ref={canvasRef}
              width={440}
              height={176}
              onPointerDown={(e) => {
                isDrawingRef.current = true;
                scratchAt(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (isDrawingRef.current) scratchAt(e.clientX, e.clientY);
              }}
              onPointerUp={() => (isDrawingRef.current = false)}
              onPointerLeave={() => (isDrawingRef.current = false)}
              className="absolute inset-0 w-full h-full touch-none cursor-crosshair"
            />
          )}
        </div>

        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              setRevealed(true);
              sound.playSparkleChime();
              fireHeartConfetti();
            }}
            className={`px-4 py-2 ${themeStyles.buttonShapeClass} bg-gradient-to-r ${themeStyles.accentBtnGradient} text-white text-xs font-semibold cursor-pointer min-h-[40px]`}
          >
            Reveal Instantly
          </button>
          <button
            type="button"
            onClick={paintCover}
            className={`inline-flex items-center gap-1 px-3 py-2 ${themeStyles.buttonShapeClass} border ${themeStyles.cardBorder} text-xs font-semibold cursor-pointer min-h-[40px]`}
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        </div>
      </div>
    </section>
  );
}

// ============================================================
// 5. FOGGY SCREEN WIPE-TO-REVEAL CANVAS
// ============================================================
export function FoggyRevealSection({ config }: { config: BirthdayConfig }) {
  const themeStyles = getThemeStyles(config.theme);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cleared, setCleared] = useState(false);
  const wipingRef = useRef(false);
  const fallbackPhoto = config.polaroids[0]?.url;
  const imgUrl = config.experience?.foggyRevealImageUrl || fallbackPhoto;
  const prompt = config.experience?.foggyPrompt || 'Wipe the misty glass to clear the view ✨';
  const revealMsg =
    config.experience?.foggyRevealMessage ||
    `Even through mist and distance, my heart always sees ${config.recipientName} clearly.`;

  const drawMist = () => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    setCleared(false);
    ctx.globalCompositeOperation = 'source-over';
    const g = ctx.createLinearGradient(0, 0, c.width, c.height);
    g.addColorStop(0, 'rgba(226, 232, 240, 0.94)');
    g.addColorStop(1, 'rgba(203, 213, 225, 0.94)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#334155';
    ctx.font = '600 17px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('💨 Wipe the Foggy Window 💨', c.width / 2, c.height / 2);
  };

  useEffect(() => {
    drawMist();
  }, [imgUrl, revealMsg]);

  const wipeAt = (clientX: number, clientY: number) => {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * c.width;
    const y = ((clientY - rect.top) / rect.height) * c.height;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(x, y, 28, 0, Math.PI * 2);
    ctx.fill();
  };

  return (
    <section id="foggy-reveal" className="py-12 px-4 max-w-2xl mx-auto text-center">
      <div className={`${themeStyles.cardBg} border ${themeStyles.cardBorder} ${themeStyles.cardRadiusClass} p-6 sm:p-8 space-y-4`}>
        <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${themeStyles.badgeBg} ${themeStyles.badgeBorder} ${themeStyles.badgeText}`}>
          <Wind className="w-3.5 h-3.5" />
          <span>Misty Window Surprise</span>
        </div>
        <h3 className={`text-2xl font-bold ${themeStyles.displayFontClass} ${themeStyles.cardTitleColor}`}>
          {prompt}
        </h3>

        <div className="relative max-w-md mx-auto h-56 rounded-2xl overflow-hidden border border-stone-300/60 bg-stone-900 flex items-center justify-center">
          {imgUrl && (
            <img
              loading="lazy"
              decoding="async"
              src={imgUrl}
              alt="Hidden surprise"
              className="absolute inset-0 w-full h-full object-cover"
            />
          )}
          <div className="relative z-0 bg-black/55 backdrop-blur-xs px-5 py-3 rounded-xl m-4">
            <p className="font-handwriting text-2xl text-white font-bold">{revealMsg}</p>
          </div>
          {!cleared && (
            <canvas
              ref={canvasRef}
              width={440}
              height={224}
              onPointerDown={(e) => {
                wipingRef.current = true;
                wipeAt(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (wipingRef.current) wipeAt(e.clientX, e.clientY);
              }}
              onPointerUp={() => (wipingRef.current = false)}
              onPointerLeave={() => (wipingRef.current = false)}
              className="absolute inset-0 w-full h-full touch-none cursor-grab z-10"
            />
          )}
        </div>

        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              setCleared(true);
              sound.playSparkleChime();
            }}
            className={`px-4 py-2 ${themeStyles.buttonShapeClass} bg-gradient-to-r ${themeStyles.accentBtnGradient} text-white text-xs font-semibold cursor-pointer min-h-[40px]`}
          >
            Clear Mist
          </button>
          <button
            type="button"
            onClick={drawMist}
            className={`px-3 py-2 ${themeStyles.buttonShapeClass} border ${themeStyles.cardBorder} text-xs font-semibold cursor-pointer min-h-[40px]`}
          >
            Fog Again
          </button>
        </div>
      </div>
    </section>
  );
}

// ============================================================
// 6. INTERACTIVE PROPOSAL / YES-NO DODGE CARD
// ============================================================
export function ProposalQuestionSection({ config }: { config: BirthdayConfig }) {
  const themeStyles = getThemeStyles(config.theme);
  const [accepted, setAccepted] = useState(false);
  const [dodgeCount, setDodgeCount] = useState(0);
  const [noOffset, setNoOffset] = useState({ x: 0, y: 0 });
  const labels = config.experience?.proposalNoLabels?.length
    ? config.experience.proposalNoLabels
    : ['No', 'Are you sure?', 'Think again 🥺', 'Nice try! ❤️', 'Okay YES!'];

  const question =
    config.experience?.proposalQuestion ||
    `${config.recipientName}, will you keep making memories with me forever?`;
  const yesMsg =
    config.experience?.proposalYesMessage ||
    `You just made ${config.senderName} the happiest heart alive! ❤️`;

  const dodgeNo = () => {
    if (dodgeCount >= labels.length - 1) {
      setAccepted(true);
      sound.playCelebrationPop();
      fireMultiColorConfetti();
      return;
    }
    setDodgeCount((c) => c + 1);
    setNoOffset({
      x: (Math.random() - 0.5) * 140,
      y: (Math.random() - 0.5) * 60,
    });
  };

  return (
    <section id="proposal-question" className="py-12 px-4 max-w-2xl mx-auto text-center">
      <div className={`${themeStyles.cardBg} border ${themeStyles.cardBorder} ${themeStyles.cardRadiusClass} p-6 sm:p-10 space-y-5`}>
        <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${themeStyles.badgeBg} ${themeStyles.badgeBorder} ${themeStyles.badgeText}`}>
          <Heart className="w-3.5 h-3.5 fill-rose-500 text-rose-500" />
          <span>Special Question</span>
        </div>

        {!accepted ? (
          <>
            <h3 className={`text-2xl sm:text-4xl font-bold ${themeStyles.displayFontClass} ${themeStyles.cardTitleColor}`}>
              {question}
            </h3>
            <div className="flex flex-wrap items-center justify-center gap-4 pt-3 min-h-[84px]">
              <button
                type="button"
                onClick={() => {
                  setAccepted(true);
                  sound.playCelebrationPop();
                  fireMultiColorConfetti();
                }}
                className={`px-8 py-3.5 ${themeStyles.buttonShapeClass} bg-gradient-to-r ${themeStyles.accentBtnGradient} text-white font-bold text-base shadow-lg hover:scale-105 transition-transform cursor-pointer min-h-[46px]`}
              >
                Yes, Forever! ❤️
              </button>

              <motion.button
                type="button"
                animate={{ x: noOffset.x, y: noOffset.y }}
                transition={{ type: 'spring', stiffness: 320, damping: 18 }}
                onMouseEnter={dodgeNo}
                onClick={dodgeNo}
                className={`px-6 py-3 ${themeStyles.buttonShapeClass} border ${themeStyles.cardBorder} text-sm font-semibold cursor-pointer min-h-[44px]`}
              >
                {labels[Math.min(dodgeCount, labels.length - 1)]}
              </motion.button>
            </div>
          </>
        ) : (
          <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="space-y-3 py-4">
            <div className="text-4xl">💖✨💍</div>
            <h3 className={`text-2xl sm:text-3xl font-bold ${themeStyles.displayFontClass} ${themeStyles.cardTitleColor}`}>
              She / He Said YES!
            </h3>
            <p className={`font-casual text-xl ${themeStyles.cardBodyColor}`}>{yesMsg}</p>
          </motion.div>
        )}
      </div>
    </section>
  );
}

// ============================================================
// 7. SPIN-TO-WIN DATE ROULETTE & MYSTERY GIFT
// ============================================================
export function SpinWheelSection({ config }: { config: BirthdayConfig }) {
  const themeStyles = getThemeStyles(config.theme);
  const options = useMemo(
    () => (config.experience?.spinWheelOptions?.length ? config.experience.spinWheelOptions : DEFAULT_WHEEL),
    [config.experience?.spinWheelOptions]
  );
  const [rotation, setRotation] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [winner, setWinner] = useState<SpinWheelOption | null>(null);
  const spinTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
    };
  }, []);

  const handleSpin = () => {
    if (isSpinning) return;
    setIsSpinning(true);
    sound.playSparkleChime();
    const chosenIdx = Math.floor(Math.random() * options.length);
    const sliceDeg = 360 / options.length;
    const targetDeg = 360 * 5 + (360 - chosenIdx * sliceDeg - sliceDeg / 2);
    setRotation((prev) => prev + targetDeg);

    if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
    spinTimerRef.current = window.setTimeout(() => {
      setIsSpinning(false);
      setWinner(options[chosenIdx]);
      sound.playCelebrationPop();
      fireHeartConfetti();
    }, 3200);
  };

  return (
    <section id="spin-wheel" className="py-12 px-4 max-w-3xl mx-auto text-center">
      <div className={`${themeStyles.cardBg} border ${themeStyles.cardBorder} ${themeStyles.cardRadiusClass} p-6 sm:p-8 space-y-5`}>
        <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${themeStyles.badgeBg} ${themeStyles.badgeBorder} ${themeStyles.badgeText}`}>
          <Gift className="w-3.5 h-3.5" />
          <span>Love & Date Roulette</span>
        </div>
        <h3 className={`text-2xl sm:text-3xl font-bold ${themeStyles.displayFontClass} ${themeStyles.cardTitleColor}`}>
          {config.experience?.spinWheelTitle || 'Spin for Our Next Romantic Treat'}
        </h3>

        <div className="relative w-64 h-64 sm:w-72 sm:h-72 mx-auto my-4">
          {/* Pointer */}
          <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-20 w-0 h-0 border-l-[10px] border-r-[10px] border-t-[18px] border-l-transparent border-r-transparent border-t-rose-500 drop-shadow" />

          <div
            style={{
              transform: `rotate(${rotation}deg)`,
              transition: 'transform 3.1s cubic-bezier(0.15, 0.85, 0.2, 1)',
              background: `conic-gradient(${options
                .map((_, idx) => {
                  const start = (idx / options.length) * 100;
                  const end = ((idx + 1) / options.length) * 100;
                  const colors = ['#f43f5e', '#fb7185', '#f59e0b', '#a855f7', '#ec4899', '#14b8a6'];
                  return `${colors[idx % colors.length]} ${start}% ${end}%`;
                })
                .join(', ')})`,
            }}
            className="w-full h-full rounded-full border-4 border-white dark:border-amber-200/70 shadow-2xl relative flex items-center justify-center"
          >
            {options.map((opt, idx) => {
              const ang = (idx + 0.5) * (360 / options.length);
              return (
                <div
                  key={opt.id}
                  style={{
                    transform: `rotate(${ang}deg) translateY(-88px)`,
                  }}
                  className="absolute text-white text-center font-bold text-xs pointer-events-none"
                >
                  <div className="text-lg">{opt.emoji}</div>
                </div>
              );
            })}
            <button
              type="button"
              onClick={handleSpin}
              disabled={isSpinning}
              className="w-16 h-16 rounded-full bg-white text-rose-700 font-bold text-xs shadow-xl border-2 border-rose-200 cursor-pointer hover:scale-105 active:scale-95 z-10"
            >
              {isSpinning ? '...' : 'SPIN'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-2 text-xs">
          {options.map((opt) => (
            <span key={opt.id} className={`px-2.5 py-1 rounded-lg border ${themeStyles.cardHighlightBg}`}>
              {opt.emoji} {opt.label}
            </span>
          ))}
        </div>

        {winner && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className={`p-4 rounded-2xl border ${themeStyles.cardHighlightBg} max-w-md mx-auto`}
          >
            <div className="text-lg font-bold text-rose-500">
              {winner.emoji} You Won: {winner.label}!
            </div>
            <p className={`text-sm mt-1 ${themeStyles.cardBodyColor}`}>{winner.rewardNote}</p>
          </motion.div>
        )}
      </div>
    </section>
  );
}

// ============================================================
// 8. MINI RELATIONSHIP QUIZ
// ============================================================
export function MiniQuizSection({ config }: { config: BirthdayConfig }) {
  const themeStyles = getThemeStyles(config.theme);
  const questions = config.experience?.quizQuestions?.length ? config.experience.quizQuestions : DEFAULT_QUIZ;
  const [step, setStep] = useState(0);
  const [score, setScore] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);

  const q = questions[Math.min(step, questions.length - 1)];

  const pickOption = (idx: number) => {
    if (selected !== null) return;
    setSelected(idx);
    sound.playSparkleChime();
    if (idx === q.correctIndex) {
      setScore((s) => s + 1);
      fireHeartConfetti();
    }
  };

  const next = () => {
    if (step + 1 >= questions.length) {
      setFinished(true);
      sound.playCelebrationPop();
    } else {
      setStep((s) => s + 1);
      setSelected(null);
    }
  };

  return (
    <section id="mini-quiz" className="py-12 px-4 max-w-2xl mx-auto">
      <div className={`${themeStyles.cardBg} border ${themeStyles.cardBorder} ${themeStyles.cardRadiusClass} p-6 sm:p-8 space-y-5`}>
        <div className="text-center space-y-2">
          <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${themeStyles.badgeBg} ${themeStyles.badgeBorder} ${themeStyles.badgeText}`}>
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Couple Trivia Game</span>
          </div>
          <h3 className={`text-2xl font-bold ${themeStyles.displayFontClass} ${themeStyles.cardTitleColor}`}>
            {config.experience?.quizTitle || 'How Well Do We Know Our Love?'}
          </h3>
        </div>

        {!finished ? (
          <div className="space-y-4">
            <div className={`text-xs font-semibold ${themeStyles.cardMutedColor}`}>
              Question {step + 1} of {questions.length}
            </div>
            <h4 className={`text-lg sm:text-xl font-bold ${themeStyles.cardTitleColor}`}>{q.question}</h4>

            <div className="grid grid-cols-1 gap-2.5">
              {q.options.map((opt, idx) => {
                const isPicked = selected === idx;
                const isRight = selected !== null && idx === q.correctIndex;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => pickOption(idx)}
                    className={`w-full text-left px-4 py-3 rounded-xl border text-sm font-medium transition-all cursor-pointer min-h-[44px] ${
                      isRight
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-400 font-bold'
                        : isPicked
                        ? 'bg-rose-500/20 border-rose-400'
                        : `${themeStyles.cardHighlightBg} hover:border-rose-400`
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>

            {selected !== null && (
              <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-400/30 space-y-3">
                <p className={`text-sm font-casual ${themeStyles.cardBodyColor}`}>{q.sweetNote}</p>
                <button
                  type="button"
                  onClick={next}
                  className={`px-5 py-2 ${themeStyles.buttonShapeClass} bg-gradient-to-r ${themeStyles.accentBtnGradient} text-white text-xs font-semibold cursor-pointer min-h-[40px]`}
                >
                  {step + 1 >= questions.length ? 'See Result' : 'Next Question'}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="text-center space-y-3 py-4">
            <Trophy className="w-10 h-10 text-amber-400 mx-auto" />
            <h4 className={`text-2xl font-bold ${themeStyles.displayFontClass} ${themeStyles.cardTitleColor}`}>
              You Scored {score} / {questions.length} — 100% Loved!
            </h4>
            <button
              type="button"
              onClick={() => {
                setStep(0);
                setScore(0);
                setSelected(null);
                setFinished(false);
              }}
              className={`px-5 py-2 ${themeStyles.buttonShapeClass} border ${themeStyles.cardBorder} text-xs font-semibold cursor-pointer min-h-[40px]`}
            >
              Play Again
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

// ============================================================
// 9. INTERACTIVE WISH BALLOONS
// ============================================================
export function WishBalloonsSection({ config }: { config: BirthdayConfig }) {
  const themeStyles = getThemeStyles(config.theme);
  const prompts = config.experience?.wishBalloonPrompts?.length
    ? config.experience.wishBalloonPrompts
    : [
        'Endless Laughter Together',
        'Dream Vacation Soon',
        'Good Health & Peace',
        'Always Holding Hands',
      ];
  const [released, setReleased] = useState<number[]>([]);

  const releaseBalloon = (idx: number) => {
    if (released.includes(idx)) return;
    setReleased((prev) => [...prev, idx]);
    sound.playSparkleChime();
    fireHeartConfetti();
  };

  return (
    <section id="wish-balloons" className="py-12 px-4 max-w-4xl mx-auto text-center">
      <div className={`${themeStyles.cardBg} border ${themeStyles.cardBorder} ${themeStyles.cardRadiusClass} p-6 sm:p-8 space-y-6`}>
        <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${themeStyles.badgeBg} ${themeStyles.badgeBorder} ${themeStyles.badgeText}`}>
          <Sparkles className="w-3.5 h-3.5" />
          <span>Sky Lantern & Wish Balloons</span>
        </div>
        <h3 className={`text-2xl sm:text-3xl font-bold ${themeStyles.displayFontClass} ${themeStyles.cardTitleColor}`}>
          Tap Each Wish Balloon to Send It Skyward
        </h3>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2">
          {prompts.map((wish, idx) => {
            const isReleased = released.includes(idx);
            return (
              <motion.button
                key={idx}
                type="button"
                onClick={() => releaseBalloon(idx)}
                animate={isReleased ? { y: -32, opacity: 0.55, scale: 0.94 } : { y: [0, -6, 0] }}
                transition={
                  isReleased
                    ? { duration: 0.6 }
                    : { duration: 2.8 + idx * 0.3, repeat: Infinity, ease: 'easeInOut' }
                }
                className={`p-4 rounded-2xl border ${themeStyles.cardHighlightBg} flex flex-col items-center gap-2 cursor-pointer min-h-[120px] justify-center`}
              >
                <div className="w-11 h-14 rounded-full bg-gradient-to-br from-rose-400 via-pink-500 to-amber-400 shadow-lg flex items-center justify-center text-white text-lg">
                  {isReleased ? '✨' : '🎈'}
                </div>
                <span className={`text-xs font-semibold ${themeStyles.cardTitleColor}`}>
                  {isReleased ? 'Wish Sent! ✨' : wish}
                </span>
              </motion.button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

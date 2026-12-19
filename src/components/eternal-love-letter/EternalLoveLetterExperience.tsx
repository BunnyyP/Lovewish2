import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  BookOpen,
  CalendarHeart,
  Camera,
  Compass,
  Feather,
  Flower2,
  Heart,
  Mic,
  Music,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { LoveLetterEffectMode, SurpriseConfig } from '../../types';
import { extractYouTubeId } from '../../utils/media';
import { sound } from '../../utils/audio';
import { VinylVoiceNotePlayer } from '../VoiceNoteStudio';
import { PhotoBoothMode } from '../PhotoBoothMode';
import { EternalEnvelopeStage } from './EternalEnvelopeStage';
import { EternalLetterSection, EternalReasonsSection } from './EternalLetterAndReasons';
import { EternalPhotoGallerySection, EternalStoryBookSection } from './EternalStoryAndGallery';
import {
  EternalDateCounterSection,
  EternalDreamsSection,
  EternalMemoryMapSection,
} from './EternalDatePlacesDreams';
import {
  EternalAudioControls,
  EternalFinaleSection,
  EternalSongMiniPlayer,
  EternalSongSection,
} from './EternalSongAndFinale';
import { evaluateEternalVisibleSections } from './loveLetterHelpers';
import { CinematicVideoBackdrop } from '../cinematic/CinematicVideoBackdrop';
import { RomanticTouchOverlayCanvas } from '../cinematic/RomanticTouchOverlayCanvas';
import { InteractiveRomanticSymbols } from '../cinematic/InteractiveRomanticSymbols';
import { AnimatedRecipientName, SceneTransitionStage } from '../cinematic/LiveAnimatedTypography';

interface EternalLoveLetterExperienceProps {
  config: SurpriseConfig;
  readOnlyRecipient?: boolean;
  shareId?: string;
  onSavePhotoBoothStrip?: (strip: { id: string; url: string; caption: string; createdAt: string }) => void;
  onOpenCustomizer?: () => void;
  previewSkipEnvelope?: boolean;
}

interface PetalSeed {
  id: number;
  leftPct: number;
  delaySec: number;
  durationSec: number;
  sizePx: number;
  kind: 'petal' | 'heart' | 'sparkle';
}

function RomanticAmbientLayer({
  mode,
  enabled,
}: {
  mode: LoveLetterEffectMode;
  enabled: boolean;
}) {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const particles = useMemo<PetalSeed[]>(() => {
    const count = mode === 'minimal' ? 8 : 16;
    return Array.from({ length: count }, (_, idx) => {
      const kind: PetalSeed['kind'] =
        mode === 'floating-hearts'
          ? 'heart'
          : mode === 'golden-sparkles'
          ? 'sparkle'
          : mode === 'romantic-mix'
          ? idx % 3 === 0
            ? 'heart'
            : idx % 3 === 1
            ? 'sparkle'
            : 'petal'
          : 'petal';
      return {
        id: idx,
        leftPct: ((idx * 19 + 7) % 94) + 3,
        delaySec: (idx * 0.85) % 9,
        durationSec: 11 + (idx % 5) * 2.4,
        sizePx: 10 + (idx % 4) * 3,
        kind,
      };
    });
  }, [mode]);

  if (!enabled || prefersReducedMotion) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {particles.map((p) => (
        <span
          key={p.id}
          className="absolute -top-6 animate-[petalDrift_14s_linear_infinite] select-none"
          style={{
            left: `${p.leftPct}%`,
            animationDelay: `${p.delaySec}s`,
            animationDuration: `${p.durationSec}s`,
            fontSize: `${p.sizePx}px`,
            opacity: p.kind === 'sparkle' ? 0.55 : 0.42,
            color: p.kind === 'sparkle' ? '#D4AF37' : '#9F1239',
          }}
        >
          {p.kind === 'heart' ? '♥' : p.kind === 'sparkle' ? '✦' : '❀'}
        </span>
      ))}
    </div>
  );
}

export function EternalLoveLetterExperience({
  config,
  readOnlyRecipient = false,
  onSavePhotoBoothStrip,
  onOpenCustomizer,
  previewSkipEnvelope = false,
}: EternalLoveLetterExperienceProps) {
  const [hasEntered, setHasEntered] = useState(previewSkipEnvelope);
  const [effectsEnabled, setEffectsEnabled] = useState(
    (config.experience?.loveLetterEffectMode || 'rose-petals') !== 'minimal'
  );
  const [showPhotoBooth, setShowPhotoBooth] = useState(
    config.experience?.photoMode === 'photo-booth'
  );
  const [activeNavId, setActiveNavId] = useState<string>('ell-letter');

  const visible = useMemo(
    () => evaluateEternalVisibleSections(config, readOnlyRecipient),
    [config, readOnlyRecipient]
  );
  const showVoiceNote = Boolean(config.experience?.voiceNoteUrl?.trim()) || !readOnlyRecipient;
  const savedStrips = config.experience?.photoBoothStrips || [];
  const showPhotoBoothBlock =
    !readOnlyRecipient ||
    config.experience?.photoMode === 'photo-booth' ||
    savedStrips.length > 0;

  // Unified Audio Controller (Zero Double Audio)
  const musicType = config.musicType || 'synth';
  const isDirectAudio =
    (musicType === 'upload' || musicType === 'url') && Boolean(config.musicAudioUrl?.trim());
  const youtubeId =
    musicType === 'youtube' && config.musicYoutubeUrl ? extractYouTubeId(config.musicYoutubeUrl) : null;
  const isYouTube = Boolean(youtubeId);

  const directAudioRef = useRef<HTMLAudioElement | null>(null);
  const youtubeIframeRef = useRef<HTMLIFrameElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.75);
  const [isMuted, setIsMuted] = useState(false);
  const [isLooping, setIsLooping] = useState(config.bgMusicLoop !== false);

  const sendYouTubeCmd = useCallback((cmd: 'playVideo' | 'pauseVideo') => {
    const win = youtubeIframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage(JSON.stringify({ event: 'command', func: cmd, args: [] }), '*');
    } catch {
      // ignore cross-origin postMessage hiccups
    }
  }, []);

  // Cleanup any playing audio when unmounting or switching away
  useEffect(() => {
    return () => {
      if (directAudioRef.current) {
        directAudioRef.current.pause();
      }
      sound.stopBackgroundMusic();
      sound.stopIntroMusic();
    };
  }, []);

  // Sync direct audio element volume & loop
  useEffect(() => {
    const el = directAudioRef.current;
    if (!el) return;
    el.volume = isMuted ? 0 : volume;
    el.loop = isLooping;
  }, [volume, isMuted, isLooping, isDirectAudio]);

  // Stop synth audio if switching mode
  useEffect(() => {
    if (isDirectAudio || isYouTube) {
      sound.stopBackgroundMusic();
    }
  }, [isDirectAudio, isYouTube]);

  const startConfiguredMusic = useCallback(() => {
    if (!visible.song || config.bgMusicEnabled === false) return;
    if (isDirectAudio && directAudioRef.current) {
      const startAt = Math.max(0, config.bgMusicStartTime ?? 0);
      if (directAudioRef.current.currentTime < startAt) {
        directAudioRef.current.currentTime = startAt;
      }
      directAudioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
      return;
    }
    if (isYouTube) {
      sendYouTubeCmd('playVideo');
      setIsPlaying(true);
      setTimeout(() => sendYouTubeCmd('playVideo'), 500);
      return;
    }
    sound.setThemeAtmosphere('harp');
    sound.startBackgroundMusic({
      startTime: config.bgMusicStartTime ?? 0,
      endTime: config.bgMusicEndTime ?? 0,
      loop: isLooping,
    });
    setIsPlaying(true);
  }, [visible.song, config.bgMusicEnabled, config.bgMusicStartTime, config.bgMusicEndTime, isDirectAudio, isYouTube, isLooping, sendYouTubeCmd]);

  const pauseConfiguredMusic = useCallback(() => {
    if (isDirectAudio && directAudioRef.current) {
      directAudioRef.current.pause();
    }
    if (isYouTube) {
      sendYouTubeCmd('pauseVideo');
    }
    sound.stopBackgroundMusic();
    setIsPlaying(false);
  }, [isDirectAudio, isYouTube, sendYouTubeCmd]);

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      pauseConfiguredMusic();
    } else {
      startConfiguredMusic();
    }
  }, [isPlaying, pauseConfiguredMusic, startConfiguredMusic]);

  const audioControls: EternalAudioControls = {
    isPlaying,
    isDirectAudio,
    isYouTube,
    currentTime,
    duration,
    volume,
    isMuted,
    isLooping,
    togglePlay,
    seekTo: (sec) => {
      if (directAudioRef.current) {
        directAudioRef.current.currentTime = sec;
        setCurrentTime(sec);
      }
    },
    setVolume: (vol) => {
      const clamped = Math.max(0, Math.min(1, vol));
      setVolumeState(clamped);
      if (clamped > 0 && isMuted) setIsMuted(false);
    },
    toggleMute: () => setIsMuted((prev) => !prev),
    toggleLoop: () => setIsLooping((prev) => !prev),
  };

  const navItems = useMemo(() => {
    const items: Array<{ id: string; label: string; icon: typeof Feather }> = [];
    if (visible.letter) items.push({ id: 'ell-letter', label: 'Letter', icon: Feather });
    if (showVoiceNote) items.push({ id: 'voice-note', label: 'Voice Note', icon: Mic });
    if (visible.reasons) items.push({ id: 'ell-reasons', label: 'Reasons', icon: Flower2 });
    if (visible.story) items.push({ id: 'ell-story', label: 'Our Story', icon: BookOpen });
    if (visible.photos) items.push({ id: 'ell-photos', label: 'Photos', icon: Camera });
    if (visible.dateCounter) items.push({ id: 'ell-date', label: 'Our Date', icon: CalendarHeart });
    if (visible.places) items.push({ id: 'ell-places', label: 'Places', icon: Compass });
    if (visible.dreams) items.push({ id: 'ell-dreams', label: 'Dreams', icon: Sparkles });
    if (visible.song) items.push({ id: 'ell-song', label: 'Our Song', icon: Music });
    if (visible.finale) items.push({ id: 'ell-finale', label: 'Finale', icon: Heart });
    return items;
  }, [visible, showVoiceNote]);

  const jumpTo = (id: string) => {
    setActiveNavId(id);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (!hasEntered) {
    return (
      <EternalEnvelopeStage
        config={config}
        onEnterExperience={(withMusic) => {
          setHasEntered(true);
          if (withMusic && visible.song) {
            setTimeout(() => startConfiguredMusic(), 150);
          }
        }}
        onOpenCustomizer={onOpenCustomizer}
        readOnlyRecipient={readOnlyRecipient}
      />
    );
  }

  return (
    <div
      className={`min-h-screen relative text-[#2C1810] font-lora pb-20 ${
        config.experience?.cinematicBackdropEnabled === false
          ? 'bg-gradient-to-b from-[#FAF6F0] via-[#F7EFE4] to-[#F3E8D8]'
          : 'bg-[#FAF6F0]/45'
      }`}
    >
      {/* Layer 1 + Layer 2: Muted Live Video Backdrop + Rain/Candlelight Scrim */}
      <CinematicVideoBackdrop
        category="valentine"
        customVideoUrl={config.experience?.cinematicVideoUrl}
        enabled={config.experience?.cinematicBackdropEnabled !== false}
        intensity="soft"
      />

      {/* Layer 3 + Layer 5: Floating Petals/Hearts & Touch Sparkle Trails */}
      <RomanticTouchOverlayCanvas
        category="valentine"
        enabled={config.experience?.touchTrailsEnabled !== false}
        ambientEnabled={effectsEnabled}
      />

      {/* Fallback DOM Ambient Layer only if Touch Canvas is explicitly disabled */}
      {config.experience?.touchTrailsEnabled === false && (
        <RomanticAmbientLayer
          mode={config.experience?.loveLetterEffectMode || 'rose-petals'}
          enabled={effectsEnabled}
        />
      )}

      {/* Hidden Direct Audio Element & YouTube Iframe */}
      {isDirectAudio && config.musicAudioUrl && (
        <audio
          ref={directAudioRef}
          src={config.musicAudioUrl}
          preload="metadata"
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
          onTimeUpdate={(e) => {
            const t = e.currentTarget.currentTime;
            setCurrentTime(t);
            const endAt = config.bgMusicEndTime || 0;
            if (endAt > 0 && t >= endAt) {
              if (isLooping) {
                e.currentTarget.currentTime = Math.max(0, config.bgMusicStartTime ?? 0);
              } else {
                e.currentTarget.pause();
                setIsPlaying(false);
              }
            }
          }}
          onEnded={() => {
            if (!isLooping) setIsPlaying(false);
          }}
        />
      )}

      {isYouTube && youtubeId && (
        <div className="fixed -bottom-96 -right-96 w-56 h-32 opacity-0 pointer-events-none">
          <iframe
            ref={youtubeIframeRef}
            src={`https://www.youtube.com/embed/${youtubeId}?enablejsapi=1&controls=0&loop=${isLooping ? 1 : 0}&playlist=${youtubeId}&playsinline=1`}
            title="Eternal Love Letter Song"
            allow="autoplay; encrypted-media"
            className="w-full h-full"
          />
        </div>
      )}

      {/* Editorial Quick Chapter Header */}
      <header className="sticky top-0 z-30 bg-[#FAF6F0]/90 backdrop-blur-md border-b border-[#DFC9A6]">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 shrink-0">
            <Heart className="w-4 h-4 fill-[#881337] text-[#881337]" />
            <span className="font-cormorant font-bold text-base sm:text-lg text-[#3E0D1D] truncate max-w-[170px] sm:max-w-none">
              {config.senderName} &amp; {config.recipientName}
            </span>
          </div>

          <nav
            aria-label="Love letter sections"
            className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeNavId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => jumpTo(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-[#881337] text-white'
                      : 'text-[#5B0E24] hover:bg-[#F3E8D8]'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="hidden md:flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setEffectsEnabled((e) => !e)}
              title={effectsEnabled ? 'Pause floating petals' : 'Show floating petals'}
              className={`px-3 py-1.5 rounded-full border text-xs font-semibold cursor-pointer ${
                effectsEnabled
                  ? 'border-[#C9A66B] bg-[#FFFDF9] text-[#881337]'
                  : 'border-[#DFC9A6] text-[#7C6356]'
              }`}
            >
              {effectsEnabled ? 'Effects On' : 'Effects Off'}
            </button>
            <button
              type="button"
              onClick={() => {
                pauseConfiguredMusic();
                setHasEntered(false);
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#DFC9A6] bg-[#FFFDF9] hover:bg-[#FAF2E6] text-xs font-semibold text-[#5B0E24] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Replay Seal</span>
            </button>
          </div>
        </div>
      </header>

      {/* Subtle Editorial Masthead Banner */}
      <SceneTransitionStage mode="petal-veil">
        <div className="relative z-20 pt-10 pb-4 px-4 text-center space-y-2 max-w-3xl mx-auto">
          <p className="text-[11px] uppercase tracking-[0.28em] text-[#881337] font-semibold">
            {config.occasionBadge || 'Eternal Love Letter'}
          </p>
          <h1 className="font-cormorant text-4xl sm:text-5xl font-bold text-[#3E0D1D] leading-tight">
            Dearest{' '}
            <AnimatedRecipientName
              name={config.recipientName}
              styleMode={config.experience?.cinematicTypographyStyle || 'calligraphy'}
              tone="burgundy-gold"
              className="italic"
            />
          </h1>
          {config.experience?.loveLetterSubtitle && (
            <p className="font-lora italic text-sm sm:text-base text-[#6B4E42]">
              {config.experience.loveLetterSubtitle}
            </p>
          )}
        </div>

        <div className="px-4 pb-6">
          <InteractiveRomanticSymbols
            category="valentine"
            recipientName={config.recipientName}
            senderName={config.senderName}
            enabled={config.experience?.interactiveSymbolsEnabled !== false}
          />
        </div>
      </SceneTransitionStage>

      {/* Main Keepsake Flow — Strict Empty-Section Filtering */}
      <main className="relative z-20">
        {visible.letter && <EternalLetterSection config={config} />}
        {showVoiceNote && (
          <VinylVoiceNotePlayer
            config={config}
            onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
            readOnlyRecipient={readOnlyRecipient}
          />
        )}
        {visible.reasons && <EternalReasonsSection config={config} />}
        {visible.story && <EternalStoryBookSection config={config} />}
        {visible.photos && <EternalPhotoGallerySection config={config} />}

        {showPhotoBoothBlock && (
          <section className="max-w-5xl mx-auto px-4 pb-10 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DFC9A6] pt-6">
              <div>
                <p className="text-[11px] uppercase tracking-[0.2em] text-[#881337] font-semibold">
                  Keepsake Camera Strip
                </p>
                <h3 className="font-cormorant text-2xl font-bold text-[#3E0D1D]">
                  Love Letter Photo Booth
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPhotoBooth((p) => !p)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#DFC9A6] bg-[#FFFDF9] hover:bg-[#FAF2E6] text-xs font-semibold text-[#5B0E24] cursor-pointer min-h-[40px]"
              >
                <Camera className="w-4 h-4 text-[#881337]" />
                <span>{showPhotoBooth ? 'Hide Photo Booth' : 'Open Photo Booth Studio'}</span>
              </button>
            </div>

            {showPhotoBooth && (
              <PhotoBoothMode
                config={config}
                onSavePhotoBoothStrip={onSavePhotoBoothStrip}
                readOnlyRecipient={readOnlyRecipient}
              />
            )}

            {savedStrips.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {savedStrips.map((strip) => (
                  <div
                    key={strip.id}
                    className="rounded-2xl bg-[#FFFDF9] border border-[#DFC9A6] p-3 space-y-2 text-center shadow-xs"
                  >
                    <img
                      loading="lazy"
                      decoding="async"
                      src={strip.url}
                      alt={strip.caption || 'Saved keepsake strip'}
                      referrerPolicy="no-referrer"
                      className="w-full max-h-60 object-contain rounded-lg bg-[#FAF6F0]"
                    />
                    <p className="font-handwriting text-lg text-[#4A0E22]">{strip.caption}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {visible.dateCounter && <EternalDateCounterSection config={config} />}
        {visible.places && <EternalMemoryMapSection config={config} />}
        {visible.dreams && <EternalDreamsSection config={config} />}
        {visible.song && <EternalSongSection config={config} audio={audioControls} />}
        {visible.finale && (
          <EternalFinaleSection
            config={config}
            onReplayEnvelope={() => {
              pauseConfiguredMusic();
              setHasEntered(false);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}
      </main>

      {/* Persistent Mini Song Player */}
      {visible.song && (
        <EternalSongMiniPlayer
          config={config}
          audio={audioControls}
          onJumpToSongSection={() => jumpTo('ell-song')}
        />
      )}
    </div>
  );
}

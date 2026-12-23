import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Camera,
  Heart,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { LoveLetterEffectMode, SurpriseConfig } from '../../types';
import { extractYouTubeId } from '../../utils/media';
import { sound, registerAudioCleanup } from '../../utils/audio';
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
  EternalSongSection,
} from './EternalSongAndFinale';
import { evaluateEternalVisibleSections } from './loveLetterHelpers';
import { CinematicVideoBackdrop } from '../cinematic/CinematicVideoBackdrop';
import { RomanticTouchOverlayCanvas } from '../cinematic/RomanticTouchOverlayCanvas';
import { AnimatedRecipientName, SceneTransitionStage } from '../cinematic/LiveAnimatedTypography';
import {
  CinematicStoryScene,
  CinematicStoryStage,
  CinematicStoryStageChromeTone,
} from '../cinematic/CinematicStoryStage';

interface EternalLoveLetterExperienceProps {
  config: SurpriseConfig;
  readOnlyRecipient?: boolean;
  shareId?: string;
  onSavePhotoBoothStrip?: (strip: { id: string; url: string; caption: string; createdAt: string }) => void;
  onOpenCustomizer?: () => void;
  previewSkipEnvelope?: boolean;
  embedded?: boolean;
  disableHistorySync?: boolean;
  topBanner?: React.ReactNode;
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
  embedded = false,
  disableHistorySync = false,
  topBanner,
}: EternalLoveLetterExperienceProps) {
  const [hasEntered, setHasEntered] = useState(previewSkipEnvelope);
  const [effectsEnabled, setEffectsEnabled] = useState(
    (config.experience?.loveLetterEffectMode || 'rose-petals') !== 'minimal'
  );
  const [showPhotoBooth, setShowPhotoBooth] = useState(
    config.experience?.photoMode === 'photo-booth'
  );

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
    const stopOwnAudio = () => {
      if (directAudioRef.current) {
        try {
          directAudioRef.current.pause();
          directAudioRef.current.currentTime = 0;
        } catch {}
      }
      sendYouTubeCmd('pauseVideo');
      setIsPlaying(false);
    };
    const unregister = registerAudioCleanup(stopOwnAudio);
    return () => {
      unregister();
      stopOwnAudio();
      sound.stopAllThemeAudio();
    };
  }, [sendYouTubeCmd]);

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

  const eternalTone: CinematicStoryStageChromeTone = useMemo(
    () => ({
      isDark: false,
      surfaceClass:
        config.experience?.cinematicBackdropEnabled === false
          ? 'bg-gradient-to-b from-[#FAF6F0] via-[#F7EFE4] to-[#F3E8D8] text-[#2C1810]'
          : 'bg-[#FAF6F0] text-[#2C1810]',
      borderClass: 'bg-[#FAF6F0]/88 border-[#DFC9A6]',
      titleClass: 'text-[#3E0D1D] font-cormorant',
      mutedClass: 'text-[#7C6356]',
      progressFillClass: 'bg-gradient-to-r from-[#881337] via-[#9F1239] to-[#D4AF37]',
      primaryBtnClass: 'bg-gradient-to-r from-[#881337] to-[#9F1239] text-white hover:brightness-110',
      secondaryBtnClass: 'bg-[#FFFDF9]/90 border border-[#DFC9A6] text-[#5B0E24] hover:bg-[#FAF2E6]',
      dotActiveClass: 'bg-[#881337]',
      dotIdleClass: 'bg-[#C9A66B]/45',
    }),
    [config.experience?.cinematicBackdropEnabled]
  );

  const storyScenes: CinematicStoryScene[] = useMemo(() => {
    const list: CinematicStoryScene[] = [];

    if (visible.letter) {
      list.push({
        id: 'ell-letter',
        label: 'Letter',
        title: 'Words Held Close',
        musicAtmosphere: 'harp',
        render: () => (
          <SceneTransitionStage mode="petal-veil">
            <div className="pt-0.5 pb-1.5 px-4 max-w-4xl mx-auto">
              <div className="flex items-end justify-between gap-3 border-b border-[#C9A66B]/55 pb-2">
                <div className="text-left min-w-0">
                  <p className="text-[10px] uppercase tracking-[0.26em] text-[#881337] font-semibold">
                    {config.occasionBadge || 'Issue No. I · Eternal Love Letter'}
                  </p>
                  <h1 className="font-cormorant text-2xl sm:text-5xl font-bold text-[#3E0D1D] leading-tight">
                    Dearest{' '}
                    <AnimatedRecipientName
                      name={config.recipientName}
                      styleMode={config.experience?.cinematicTypographyStyle || 'calligraphy'}
                      tone="burgundy-gold"
                      className="italic"
                    />
                  </h1>
                </div>
                <svg
                  aria-hidden="true"
                  width="36"
                  height="36"
                  viewBox="0 0 36 36"
                  fill="none"
                  className="shrink-0 opacity-75 hidden min-[340px]:block"
                >
                  <circle cx="18" cy="18" r="15.5" stroke="#881337" strokeWidth="1" strokeDasharray="3 2.5" />
                  <path
                    d="M18 24.5C18 24.5 11 20.1 11 15.6C11 13.4 12.7 11.7 14.8 11.7C16.2 11.7 17.4 12.4 18 13.6C18.6 12.4 19.8 11.7 21.2 11.7C23.3 11.7 25 13.4 25 15.6C25 20.1 18 24.5 18 24.5Z"
                    fill="#881337"
                    fillOpacity="0.88"
                  />
                </svg>
              </div>
            </div>
            <EternalLetterSection config={config} />
          </SceneTransitionStage>
        ),
      });
    }

    if (showVoiceNote) {
      list.push({
        id: 'voice-note',
        label: 'Voice Note',
        title: 'Listen To My Voice',
        musicAtmosphere: 'acoustic',
        render: () => (
          <div className="px-4">
            <VinylVoiceNotePlayer
              config={config}
              onOpenCustomizer={readOnlyRecipient ? undefined : onOpenCustomizer}
              readOnlyRecipient={readOnlyRecipient}
            />
          </div>
        ),
      });
    }

    if (visible.reasons) {
      list.push({
        id: 'ell-reasons',
        label: 'Reasons',
        title: 'Reasons I Adore You',
        musicAtmosphere: 'lullaby',
        render: () => <EternalReasonsSection config={config} />,
      });
    }

    if (visible.story) {
      list.push({
        id: 'ell-story',
        label: 'Our Story',
        title: '3D Keepsake Story Book',
        transitionStyle: 'page-turn',
        musicAtmosphere: 'waltz',
        render: () => <EternalStoryBookSection config={config} />,
      });
    }

    if (visible.photos || showPhotoBoothBlock) {
      list.push({
        id: 'ell-photos',
        label: 'Photos',
        title: 'Captured Moments',
        render: () => (
          <div>
            {visible.photos && <EternalPhotoGallerySection config={config} />}
            {showPhotoBoothBlock && (
              <section className="max-w-5xl mx-auto px-4 pb-6 space-y-5">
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
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#DFC9A6] bg-[#FFFDF9] hover:bg-[#FAF2E6] text-xs font-semibold text-[#5B0E24] cursor-pointer min-h-[44px]"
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
          </div>
        ),
      });
    }

    if (visible.dateCounter) {
      list.push({
        id: 'ell-date',
        label: 'Our Date',
        title: 'Time Spent Together',
        render: () => <EternalDateCounterSection config={config} />,
      });
    }

    if (visible.places) {
      list.push({
        id: 'ell-places',
        label: 'Places',
        title: 'Places We Cherish',
        render: () => <EternalMemoryMapSection config={config} />,
      });
    }

    if (visible.dreams) {
      list.push({
        id: 'ell-dreams',
        label: 'Dreams',
        title: 'Our Dreams Ahead',
        render: () => <EternalDreamsSection config={config} />,
      });
    }

    if (visible.song) {
      list.push({
        id: 'ell-song',
        label: 'Our Song',
        title: 'Soundtrack Of Us',
        render: () => <EternalSongSection config={config} audio={audioControls} />,
      });
    }

    if (visible.finale) {
      list.push({
        id: 'ell-finale',
        label: 'Finale',
        title: 'Forever Yours',
        render: () => (
          <EternalFinaleSection
            config={config}
            onReplayEnvelope={() => {
              pauseConfiguredMusic();
              setHasEntered(false);
            }}
          />
        ),
      });
    }

    if (list.length === 0) {
      list.push({
        id: 'ell-welcome',
        label: 'Welcome',
        title: 'Eternal Love Letter',
        render: () => (
          <div className="px-4 text-center max-w-2xl mx-auto space-y-3">
            <Heart className="w-8 h-8 fill-[#881337] text-[#881337] mx-auto" />
            <h2 className="font-cormorant text-4xl font-bold text-[#3E0D1D]">
              Dearest {config.recipientName}
            </h2>
            <p className="font-lora text-base text-[#5B0E24]">{config.loveLetterBody}</p>
          </div>
        ),
      });
    }

    return list;
  }, [
    visible,
    showVoiceNote,
    showPhotoBoothBlock,
    showPhotoBooth,
    savedStrips,
    config,
    readOnlyRecipient,
    onOpenCustomizer,
    onSavePhotoBoothStrip,
    audioControls,
    pauseConfiguredMusic,
  ]);

  if (!hasEntered) {
    return (
      <div className={`${embedded ? 'h-full' : 'min-h-[100vh] supports-[height:100svh]:min-h-[100svh] supports-[height:100dvh]:min-h-[100dvh]'} relative flex flex-col bg-[#1A020A]`}>
        {topBanner && (
          <div
            className="absolute inset-x-0 top-0 z-50 pointer-events-none px-2.5 sm:px-4 flex items-center"
            style={{ paddingTop: embedded ? '0.5rem' : 'max(0.5rem, env(safe-area-inset-top, 0px))' }}
          >
            {topBanner}
          </div>
        )}
        <div className="flex-1 min-h-0 flex flex-col">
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
        </div>
      </div>
    );
  }

  const eternalBackdrop = (
    <>
      <CinematicVideoBackdrop
        category="valentine"
        customVideoUrl={config.experience?.cinematicVideoUrl}
        enabled={config.experience?.cinematicBackdropEnabled !== false}
        intensity="soft"
      />
      <RomanticTouchOverlayCanvas
        category="valentine"
        enabled={config.experience?.touchTrailsEnabled !== false}
        ambientEnabled={effectsEnabled}
      />
      {config.experience?.touchTrailsEnabled === false && (
        <RomanticAmbientLayer
          mode={config.experience?.loveLetterEffectMode || 'rose-petals'}
          enabled={effectsEnabled}
        />
      )}
    </>
  );

  return (
    <div className="font-lora text-[#2C1810]">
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

      <CinematicStoryStage
        theme="eternal-love-letter"
        scenes={storyScenes}
        storyTitle={`${config.senderName} & ${config.recipientName}`}
        chromeTone={eternalTone}
        transitionStyle="envelope-3d"
        onReplay={() => {
          pauseConfiguredMusic();
          setHasEntered(false);
        }}
        replayLabel="Replay Seal"
        onOpenCustomizer={!readOnlyRecipient ? onOpenCustomizer : undefined}
        topBanner={topBanner}
        embedded={embedded}
        disableHistorySync={disableHistorySync}
        historyParam="scene"
        reserveAudioCorner={false}
        backdrop={eternalBackdrop}
        headerActions={
          <>
            {visible.song && (
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause song' : 'Play song'}
                className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#881337]/92 text-white hover:bg-[#9F1239] backdrop-blur-xl shadow-[0_4px_14px_rgba(136,19,55,0.28)] cursor-pointer shrink-0 transition-colors"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current ml-0.5" />}
              </button>
            )}
            <button
              type="button"
              onClick={() => setEffectsEnabled((e) => !e)}
              title={effectsEnabled ? 'Pause floating petals' : 'Show floating petals'}
              aria-label={effectsEnabled ? 'Pause floating petals' : 'Show floating petals'}
              className="hidden sm:inline-flex items-center px-3 h-9 rounded-full bg-white/68 hover:bg-white/85 backdrop-blur-xl shadow-[0_4px_14px_rgba(0,0,0,0.14)] text-xs font-semibold text-[#5B0E24] cursor-pointer transition-colors"
            >
              {effectsEnabled ? 'Petals On' : 'Petals Off'}
            </button>
            <button
              type="button"
              onClick={() => {
                pauseConfiguredMusic();
                setHasEntered(false);
              }}
              aria-label="Replay wax seal"
              className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/68 hover:bg-white/85 backdrop-blur-xl shadow-[0_4px_14px_rgba(0,0,0,0.14)] text-[#5B0E24] cursor-pointer shrink-0 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </>
        }
        ariaLabel={`Eternal Love Letter for ${config.recipientName}`}
      />
    </div>
  );
}

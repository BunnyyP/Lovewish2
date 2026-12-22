import { useState, useEffect, useRef, useCallback } from 'react';
import { Volume2, VolumeX, Music, Sparkles, Youtube, Disc } from 'lucide-react';
import { sound, registerAudioCleanup } from '../utils/audio';
import { BirthdayConfig } from '../types';
import { extractYouTubeId } from '../utils/media';

import { getThemeStyles } from '../utils/themeStyles';

interface AudioControllerProps {
  config?: BirthdayConfig;
  /** Compact inline icon toggle suited for minimal cinematic story headers */
  compact?: boolean;
  /** Optional positioning override when rendered floating above story nav bars */
  placementClassName?: string;
}

export function AudioController({
  config,
  compact = false,
  placementClassName,
}: AudioControllerProps) {
  const [isPlaying, setIsPlaying] = useState(() => sound.getIsPlaying());
  const [youtubeLoaded, setYoutubeLoaded] = useState(false);
  const youtubePlayerRef = useRef<HTMLIFrameElement | null>(null);

  const musicType = config?.musicType || 'synth';
  const isYouTube = musicType === 'youtube' && Boolean(config?.musicYoutubeUrl);
  const youtubeId = isYouTube ? extractYouTubeId(config?.musicYoutubeUrl || '') : null;
  const isCustomAudio = (musicType === 'upload' || musicType === 'url') && Boolean(config?.musicAudioUrl);

  // Sync theme music atmosphere, fade preference, and ambient layer
  useEffect(() => {
    const themeMeta = getThemeStyles(config?.theme);
    sound.setThemeAtmosphere(themeMeta.musicAtmosphere);
    sound.setFadeTransitions(config?.experience?.audioFadeTransitions !== false);
  }, [config?.theme, config?.experience?.audioFadeTransitions]);

  useEffect(() => {
    sound.setAmbientSound(
      config?.experience?.ambientSoundType || 'none',
      config?.experience?.ambientSoundVolume ?? 0.25
    );
  }, [config?.experience?.ambientSoundType, config?.experience?.ambientSoundVolume]);

  useEffect(() => {
    sound.setBgMusicConfig({
      startTime: config?.bgMusicStartTime ?? 0,
      endTime: config?.bgMusicEndTime ?? 0,
      loop: config?.bgMusicLoop !== false,
    });
  }, [config?.bgMusicStartTime, config?.bgMusicEndTime, config?.bgMusicLoop]);

  useEffect(() => {
    sound.setMusicMode(musicType);
  }, [musicType]);

  useEffect(() => {
    if (isCustomAudio && config?.musicAudioUrl) {
      sound.setCustomAudio(config.musicAudioUrl);
    } else {
      sound.setCustomAudio(null);
    }
  }, [isCustomAudio, config?.musicAudioUrl]);

  // Helper to send command to YouTube iframe safely
  const sendYouTubeCommand = useCallback((command: 'playVideo' | 'pauseVideo' | 'stopVideo') => {
    if (youtubePlayerRef.current?.contentWindow) {
      try {
        youtubePlayerRef.current.contentWindow.postMessage(
          JSON.stringify({
            event: 'command',
            func: command,
            args: [],
          }),
          'https://www.youtube.com'
        );
      } catch (e) {
        console.warn('YouTube postMessage error:', e);
      }
    }
  }, []);

  // Register YouTube stop cleanup with global stopAllThemeAudio() and on unmount
  useEffect(() => {
    const unregister = registerAudioCleanup(() => {
      sendYouTubeCommand('stopVideo');
    });
    return () => {
      unregister();
      sendYouTubeCommand('stopVideo');
    };
  }, [sendYouTubeCommand]);

  // Subscribe to sound engine state & sync with YouTube player
  useEffect(() => {
    setIsPlaying(sound.getIsPlaying());
    const unsub = sound.addListener((playing) => {
      setIsPlaying(playing);
      if (isYouTube && youtubeId) {
        if (playing) {
          sendYouTubeCommand('playVideo');
          // Retry at intervals to handle slow network/initialization
          const t1 = setTimeout(() => sendYouTubeCommand('playVideo'), 400);
          const t2 = setTimeout(() => sendYouTubeCommand('playVideo'), 1200);
          const t3 = setTimeout(() => sendYouTubeCommand('playVideo'), 2400);
          return () => {
            clearTimeout(t1);
            clearTimeout(t2);
            clearTimeout(t3);
          };
        } else {
          sendYouTubeCommand('pauseVideo');
        }
      }
    });
    return unsub;
  }, [isYouTube, youtubeId, sendYouTubeCommand]);

  // When YouTube iframe loads, if isPlaying was already triggered, start it
  useEffect(() => {
    if (youtubeLoaded && isPlaying && isYouTube) {
      sendYouTubeCommand('playVideo');
      const timer1 = setTimeout(() => sendYouTubeCommand('playVideo'), 500);
      const timer2 = setTimeout(() => sendYouTubeCommand('playVideo'), 1500);
      return () => {
        clearTimeout(timer1);
        clearTimeout(timer2);
      };
    }
  }, [youtubeLoaded, isPlaying, isYouTube, sendYouTubeCommand]);

  const toggleMusic = () => {
    if (isYouTube && youtubeId) {
      const next = !isPlaying;
      setIsPlaying(next);
      sendYouTubeCommand(next ? 'playVideo' : 'pauseVideo');
      if (next) {
        sound.startBackgroundMusic();
      } else {
        sound.stopBackgroundMusic();
      }
    } else {
      sound.toggleBackgroundMusic();
    }
  };

  const getMusicLabel = () => {
    if (isYouTube) {
      return isPlaying ? 'Playing YouTube Track' : 'Play YouTube Song';
    }
    if (isCustomAudio) {
      return config?.musicAudioName
        ? isPlaying
          ? `Playing: ${config.musicAudioName}`
          : 'Play Custom Song'
        : isPlaying
        ? 'Custom Audio Playing'
        : 'Play Custom Song';
    }
    return isPlaying ? 'Birthday Melody Playing' : 'Play Birthday Song';
  };

  if (compact) {
    return (
      <>
        {isYouTube && youtubeId && (
          <div className="fixed -bottom-96 -right-96 w-64 h-36 opacity-0 pointer-events-none z-[-50] overflow-hidden">
            <iframe
              ref={youtubePlayerRef}
              src={`https://www.youtube.com/embed/${youtubeId}?enablejsapi=1&version=3&autoplay=1&controls=0&loop=${config?.bgMusicLoop !== false ? 1 : 0}&playlist=${youtubeId}&start=${config?.bgMusicStartTime || 0}${config?.bgMusicEndTime && config.bgMusicEndTime > (config.bgMusicStartTime || 0) ? `&end=${config.bgMusicEndTime}` : ''}&playsinline=1`}
              title="Background Music Player"
              allow="autoplay; encrypted-media; fullscreen"
              onLoad={() => setYoutubeLoaded(true)}
              className="w-full h-full"
            />
          </div>
        )}
        <button
          id="bg-music-toggle-btn"
          type="button"
          onClick={toggleMusic}
          title={isPlaying ? 'Pause music' : 'Play music'}
          aria-label={isPlaying ? 'Pause background music' : 'Play background music'}
          className={`inline-flex items-center justify-center gap-1.5 min-w-[38px] min-h-[38px] px-2.5 rounded-full backdrop-blur-md border transition-all cursor-pointer shrink-0 ${
            isPlaying
              ? 'bg-rose-600/90 text-white border-rose-300/60 shadow-sm'
              : 'bg-stone-900/75 text-stone-200 border-white/20 hover:bg-stone-800'
          }`}
        >
          {isPlaying ? (
            <Volume2 className="w-4 h-4 shrink-0" />
          ) : (
            <VolumeX className="w-4 h-4 shrink-0" />
          )}
          <span className="hidden sm:inline text-xs font-semibold">
            {isPlaying ? 'Sound On' : 'Sound Off'}
          </span>
        </button>
      </>
    );
  }

  return (
    <div
      className={
        placementClassName ||
        'fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] right-[max(0.75rem,env(safe-area-inset-right))] sm:bottom-5 sm:right-5 z-40 flex items-center gap-1.5 sm:gap-2'
      }
    >
      {/* Background YouTube Audio Player with active dimensions so browsers don't throttle audio */}
      {isYouTube && youtubeId && (
        <div className="fixed -bottom-96 -right-96 w-64 h-36 opacity-0 pointer-events-none z-[-50] overflow-hidden">
          <iframe
            ref={youtubePlayerRef}
            src={`https://www.youtube.com/embed/${youtubeId}?enablejsapi=1&version=3&autoplay=1&controls=0&loop=${config?.bgMusicLoop !== false ? 1 : 0}&playlist=${youtubeId}&start=${config?.bgMusicStartTime || 0}${config?.bgMusicEndTime && config.bgMusicEndTime > (config.bgMusicStartTime || 0) ? `&end=${config.bgMusicEndTime}` : ''}&playsinline=1`}
            title="Background Music Player"
            allow="autoplay; encrypted-media; fullscreen"
            onLoad={() => setYoutubeLoaded(true)}
            className="w-full h-full"
          />
        </div>
      )}

      {/* Main Music Control Button */}
      <button
        id="bg-music-toggle-btn"
        type="button"
        onClick={toggleMusic}
        title={isPlaying ? 'Pause music' : 'Play music'}
        className={`group flex items-center gap-2 sm:gap-2.5 px-3 py-2 sm:px-4 sm:py-2.5 min-h-[40px] rounded-full backdrop-blur-md shadow-lg border transition-all duration-300 cursor-pointer ${
          isPlaying
            ? 'bg-rose-900/85 text-rose-100 border-rose-400/40 shadow-rose-500/20'
            : 'bg-stone-900/85 text-stone-300 border-stone-700/50 hover:bg-stone-800'
        }`}
      >
        <div className="relative flex items-center justify-center">
          {isPlaying ? (
            <Volume2 className="w-4 h-4 text-rose-300 animate-pulse" />
          ) : (
            <VolumeX className="w-4 h-4 text-stone-400" />
          )}
        </div>

        <div className="flex items-center gap-1.5 text-xs font-medium max-w-[200px] truncate">
          {isYouTube ? (
            <Youtube className="w-3.5 h-3.5 text-red-400 shrink-0" />
          ) : isCustomAudio ? (
            <Disc className={`w-3.5 h-3.5 text-rose-400 shrink-0 ${isPlaying ? 'animate-spin' : ''}`} />
          ) : (
            <Music className="w-3.5 h-3.5 text-rose-400 shrink-0" />
          )}
          <span className="hidden sm:inline truncate">{getMusicLabel()}</span>
          <span className="sm:hidden">{isPlaying ? 'Music' : 'Muted'}</span>
        </div>

        {/* Animated Sound Waves */}
        {isPlaying && (
          <div className="flex items-end gap-0.5 h-3.5 ml-0.5 sm:ml-1 shrink-0">
            <span className="w-0.5 bg-rose-300 rounded-full animate-[flameFlicker_0.8s_infinite]" style={{ height: '70%' }} />
            <span className="w-0.5 bg-rose-400 rounded-full animate-[flameFlicker_1.1s_infinite_0.2s]" style={{ height: '100%' }} />
            <span className="w-0.5 bg-rose-300 rounded-full animate-[flameFlicker_0.9s_infinite_0.4s]" style={{ height: '50%' }} />
          </div>
        )}
      </button>

      {/* Quick Sparkle Button */}
      <button
        id="sparkle-sound-effect-btn"
        type="button"
        onClick={() => sound.playSparkleChime()}
        title="Play Sparkle Chime"
        aria-label="Play Sparkle Chime"
        className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-400/30 backdrop-blur-md shadow-md transition-transform hover:scale-110 active:scale-95 cursor-pointer"
      >
        <Sparkles className="w-4 h-4" />
      </button>
    </div>
  );
}

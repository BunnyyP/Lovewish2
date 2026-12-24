import { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowUp,
  Disc3,
  Heart,
  Music,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SurpriseConfig } from '../../types';
import { fireMultiColorConfetti } from '../../utils/confetti';
import { sound } from '../../utils/audio';

export interface EternalAudioControls {
  isPlaying: boolean;
  isDirectAudio: boolean;
  isYouTube: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  isLooping: boolean;
  togglePlay: () => void;
  seekTo: (sec: number) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  toggleLoop: () => void;
}

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

interface EternalSongSectionProps {
  config: SurpriseConfig;
  audio: EternalAudioControls;
}

export function EternalSongSection({ config, audio }: EternalSongSectionProps) {
  const exp = config.experience || {};
  const songTitle =
    exp.songTitle?.trim() ||
    config.musicAudioName?.trim() ||
    (audio.isYouTube ? 'Our Dedicated Soundtrack' : 'Romantic Harp Serenade');
  const songArtist =
    exp.songArtist?.trim() ||
    (audio.isDirectAudio || audio.isYouTube
      ? `Chosen by ${config.senderName}`
      : 'LoveWish Acoustic Ensemble');
  const artwork = exp.songArtworkUrl?.trim();

  return (
    <section id="ell-song" className="py-2 sm:py-5 px-3 sm:px-4">
      <div className="max-w-3xl mx-auto">
        <div className="text-center mb-4 sm:mb-6 space-y-1">
          <div className="inline-flex items-center gap-2 text-[10.5px] sm:text-[11px] uppercase tracking-[0.24em] font-semibold text-[#881337]">
            <Music className="w-3.5 h-3.5 text-[#B45309]" />
            <span>Our Song · Soundtrack Of Us</span>
          </div>
          <h2 className="font-cormorant text-2xl sm:text-4xl font-bold text-[#3E0D1D]">
            Press Play &amp; Read Along
          </h2>
        </div>

        <div className="rounded-2xl bg-[#FFFDF9] border border-[#DFC9A6] shadow-[0_22px_55px_rgba(74,14,34,0.12)] p-4 sm:p-8 grid grid-cols-1 sm:grid-cols-12 gap-4 sm:gap-6 items-center">
          {/* Spinning Vinyl Record & Artwork Sleeve */}
          <div className="sm:col-span-5 flex items-center justify-center">
            <div className="relative w-32 h-32 sm:w-44 sm:h-44 flex items-center justify-center">
              <div
                className={`w-full h-full rounded-full bg-gradient-to-br from-[#2B0812] via-[#17040A] to-[#3B0D1B] border-4 border-[#DFC9A6] shadow-xl flex items-center justify-center ${
                  audio.isPlaying ? 'animate-[spin_8s_linear_infinite]' : ''
                }`}
              >
                {/* Vinyl grooves */}
                <div className="absolute inset-3 rounded-full border border-white/10 pointer-events-none" />
                <div className="absolute inset-7 rounded-full border border-white/10 pointer-events-none" />
                {/* Center Artwork */}
                {artwork ? (
                  <img
                    loading="lazy"
                    decoding="async"
                    src={artwork}
                    alt={songTitle}
                    className="w-20 h-20 rounded-full object-cover border-2 border-[#D4AF37]"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#881337] to-[#4A0E22] border-2 border-[#D4AF37] flex items-center justify-center text-[#FDE68A]">
                    <Disc3 className="w-8 h-8" />
                  </div>
                )}
                <div className="absolute w-3 h-3 rounded-full bg-[#FFFDF9] border border-[#881337]" />
              </div>
            </div>
          </div>

          {/* Track Metadata & Controls */}
          <div className="sm:col-span-7 space-y-5 text-center sm:text-left">
            <div>
              <p className="text-[10px] uppercase tracking-[0.22em] text-[#B45309] font-semibold">
                Now Featured
              </p>
              <h3 className="font-cormorant text-2xl sm:text-3xl font-bold text-[#3E0D1D] mt-0.5 leading-tight">
                {songTitle}
              </h3>
              <p className="font-lora italic text-sm text-[#6B4E42] mt-1">{songArtist}</p>
            </div>

            {/* Seekable Progress Bar (for direct audio) */}
            {audio.isDirectAudio ? (
              <div className="space-y-1.5">
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, audio.duration || 1)}
                  step={0.25}
                  value={Math.min(audio.currentTime, Math.max(1, audio.duration || 1))}
                  onChange={(e) => audio.seekTo(Number(e.target.value))}
                  aria-label="Seek song position"
                  className="w-full accent-[#881337] cursor-pointer"
                />
                <div className="flex justify-between text-[11px] font-medium text-[#7C6356] tabular-nums">
                  <span>{formatClock(audio.currentTime)}</span>
                  <span>{formatClock(audio.duration)}</span>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center sm:justify-start gap-1.5 h-6">
                {[0.55, 0.9, 0.65, 1, 0.7, 0.85, 0.5].map((h, i) => (
                  <span
                    key={i}
                    className={`w-1.5 rounded-full bg-[#881337]/75 transition-all duration-300 ${
                      audio.isPlaying ? 'animate-pulse' : 'opacity-40'
                    }`}
                    style={{ height: audio.isPlaying ? `${Math.round(h * 22)}px` : '6px' }}
                  />
                ))}
                <span className="ml-2 text-xs text-[#7C6356] font-medium">
                  {audio.isPlaying ? 'Playing softly for you' : 'Tap play whenever ready'}
                </span>
              </div>
            )}

            {/* Playback & Volume Controls */}
            <div className="flex flex-wrap items-center justify-center sm:justify-between gap-3 pt-1">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={audio.togglePlay}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#881337] hover:bg-[#9F1239] text-white text-xs sm:text-sm font-semibold shadow-sm cursor-pointer min-h-[44px]"
                >
                  {audio.isPlaying ? (
                    <>
                      <Pause className="w-4 h-4" />
                      <span>Pause Song</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" />
                      <span>Play Our Song</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={audio.toggleLoop}
                  aria-label="Toggle repeat"
                  title={audio.isLooping ? 'Repeat On' : 'Repeat Off'}
                  className={`p-2.5 rounded-full border cursor-pointer transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center ${
                    audio.isLooping
                      ? 'bg-[#FBF3E8] border-[#C9A66B] text-[#881337]'
                      : 'bg-white border-[#E6D7C3] text-[#7C6356]'
                  }`}
                >
                  <Repeat className="w-4 h-4" />
                </button>
              </div>

              {/* Volume Control */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={audio.toggleMute}
                  aria-label={audio.isMuted ? 'Unmute music' : 'Mute music'}
                  className="p-2 rounded-full text-[#5B0E24] hover:bg-[#FAF2E6] cursor-pointer"
                >
                  {audio.isMuted || audio.volume === 0 ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={audio.isMuted ? 0 : audio.volume}
                  onChange={(e) => audio.setVolume(Number(e.target.value))}
                  aria-label="Song volume"
                  className="w-20 accent-[#881337] cursor-pointer"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

interface EternalSongMiniPlayerProps {
  config: SurpriseConfig;
  audio: EternalAudioControls;
  onJumpToSongSection?: () => void;
}

export function EternalSongMiniPlayer({
  config,
  audio,
  onJumpToSongSection,
}: EternalSongMiniPlayerProps) {
  const exp = config.experience || {};
  const songTitle =
    exp.songTitle?.trim() ||
    config.musicAudioName?.trim() ||
    'Our Song';

  return (
    <div className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] right-[max(0.75rem,env(safe-area-inset-right))] sm:bottom-4 sm:right-4 z-40 flex items-center gap-2 max-w-[calc(100vw-8.5rem)] sm:max-w-none">
      <div className="flex items-center gap-2 sm:gap-2.5 pl-2 sm:pl-2.5 pr-2.5 sm:pr-3.5 py-1.5 sm:py-2 rounded-full bg-[#3E0D1D]/95 text-[#FFFDF9] border border-[#D4AF37]/45 shadow-[0_12px_30px_rgba(44,11,22,0.38)] backdrop-blur-md">
        <button
          type="button"
          onClick={audio.togglePlay}
          aria-label={audio.isPlaying ? 'Pause music' : 'Play music'}
          className="w-9 h-9 rounded-full bg-[#881337] hover:bg-[#9F1239] text-white flex items-center justify-center cursor-pointer shrink-0 transition-transform active:scale-95"
        >
          {audio.isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
        </button>

        <button
          type="button"
          onClick={onJumpToSongSection}
          className="text-left min-w-0 max-w-[110px] sm:max-w-[190px] cursor-pointer"
        >
          <p className="text-[11px] font-semibold text-[#FFFDF9] truncate">{songTitle}</p>
          <p className="text-[10px] text-[#FDE68A]/85 truncate">
            {audio.isPlaying
              ? audio.isDirectAudio && audio.duration > 0
                ? `${formatClock(audio.currentTime)} / ${formatClock(audio.duration)}`
                : 'Playing Our Song'
              : 'Tap to listen'}
          </p>
        </button>

        <button
          type="button"
          onClick={audio.toggleMute}
          aria-label={audio.isMuted ? 'Unmute' : 'Mute'}
          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full text-rose-100/80 hover:text-white cursor-pointer shrink-0"
        >
          {audio.isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        </button>
      </div>
    </div>
  );
}

interface EternalFinaleSectionProps {
  config: SurpriseConfig;
  onReplayEnvelope: () => void;
}

export function EternalFinaleSection({ config, onReplayEnvelope }: EternalFinaleSectionProps) {
  const [celebrated, setCelebrated] = useState(false);

  const handleCelebrate = () => {
    setCelebrated(true);
    sound.playCelebrationPop();
    fireMultiColorConfetti(['#881337', '#be123c', '#d4af37', '#fda4af', '#fffdf9']);
  };

  return (
    <section id="ell-finale" className="py-2 sm:py-5 px-3 sm:px-4">
      <div className="max-w-3xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.6 }}
          className="relative rounded-none sm:rounded-sm bg-gradient-to-b from-[#4A0E22] via-[#3E0D1D] to-[#2C0813] border border-[#D4AF37]/55 shadow-[0_28px_70px_rgba(44,8,19,0.32)] p-6 sm:p-11 text-center text-[#FFFDF9] space-y-4 sm:space-y-5 overflow-hidden"
        >
          <div className="pointer-events-none absolute inset-2 sm:inset-3.5 border border-[#D4AF37]/35" />

          <div className="relative z-10 w-11 h-11 sm:w-14 sm:h-14 rounded-full bg-[#881337] border border-[#D4AF37]/65 flex items-center justify-center mx-auto shadow-md">
            <Heart className="w-5 h-5 sm:w-6 sm:h-6 fill-[#FDE68A] text-[#FDE68A]" />
          </div>

          <div className="relative z-10 space-y-1.5">
            <p className="text-[10.5px] sm:text-[11px] uppercase tracking-[0.28em] text-[#FDE68A] font-semibold">
              With All My Heart · Epilogue
            </p>
            <h2 className="font-cormorant text-2xl sm:text-4xl font-bold text-[#FFFDF9]">
              {config.finaleMessageTitle || `Forever Yours, ${config.recipientName}`}
            </h2>
          </div>

          {config.finaleMessageBody && (
            <p className="relative z-10 font-lora text-base sm:text-lg text-rose-100/90 leading-relaxed max-w-xl mx-auto">
              {config.finaleMessageBody}
            </p>
          )}

          {config.finalePromise && (
            <blockquote className="relative z-10 rounded-2xl bg-white/8 border border-[#D4AF37]/30 p-5 font-handwriting text-2xl sm:text-3xl text-[#FDE68A] leading-snug max-w-xl mx-auto">
              "{config.finalePromise}"
            </blockquote>
          )}

          <div className="relative z-10 pt-2">
            <p className="text-[11px] uppercase tracking-[0.22em] text-rose-200/75 font-semibold">
              Signed &amp; Sealed By
            </p>
            <p className="font-sacramento text-4xl sm:text-5xl text-[#FDE68A] mt-1">
              {config.senderName}
            </p>
          </div>

          <div className="relative z-10 flex flex-wrap items-center justify-center gap-3 pt-4">
            <button
              type="button"
              onClick={handleCelebrate}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#FDE68A] hover:bg-[#FEF08A] text-[#3E0D1D] text-xs sm:text-sm font-bold shadow-md cursor-pointer transition-transform active:scale-95 min-h-[44px]"
            >
              <Sparkles className="w-4 h-4" />
              <span>{celebrated ? 'Shower Rose Petals Again' : 'Send Heart Shower'}</span>
            </button>

            <button
              type="button"
              onClick={onReplayEnvelope}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-full border border-[#D4AF37]/50 bg-white/10 hover:bg-white/15 text-[#FFFDF9] text-xs sm:text-sm font-semibold cursor-pointer min-h-[44px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Replay Envelope</span>
            </button>

            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="inline-flex items-center gap-1.5 px-4 py-3 rounded-full border border-white/20 text-rose-100 hover:bg-white/10 text-xs font-semibold cursor-pointer min-h-[44px]"
            >
              <ArrowUp className="w-3.5 h-3.5" />
              <span>Top</span>
            </button>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

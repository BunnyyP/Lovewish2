/**
 * Web Audio API synthesizer for romantic ambient music box melody and sound effects.
 * Works seamlessly in all modern browsers without external audio assets.
 */
import { dataUrlToBlobUrl } from './media';
import { AmbientSoundType } from '../types';
import { MusicAtmosphereProfile } from './themeStyles';

type MelodyStep = { freq: number; dur: number };

const ATMOSPHERE_MELODIES: Record<MusicAtmosphereProfile, MelodyStep[]> = {
  lullaby: [
    { freq: 587.33, dur: 0.6 }, { freq: 440.0, dur: 0.6 }, { freq: 493.88, dur: 0.6 }, { freq: 369.99, dur: 0.6 },
    { freq: 392.0, dur: 0.6 }, { freq: 293.66, dur: 0.6 }, { freq: 392.0, dur: 0.6 }, { freq: 440.0, dur: 1.2 },
    { freq: 587.33, dur: 0.45 }, { freq: 659.25, dur: 0.45 }, { freq: 739.99, dur: 0.8 }, { freq: 659.25, dur: 0.45 },
    { freq: 587.33, dur: 0.45 }, { freq: 493.88, dur: 0.8 }, { freq: 440.0, dur: 0.45 }, { freq: 392.0, dur: 0.45 },
    { freq: 440.0, dur: 1.4 },
  ],
  cello: [
    { freq: 220.0, dur: 1.1 }, { freq: 261.63, dur: 1.0 }, { freq: 329.63, dur: 1.2 }, { freq: 293.66, dur: 1.1 },
    { freq: 246.94, dur: 1.0 }, { freq: 261.63, dur: 1.2 }, { freq: 220.0, dur: 1.5 },
  ],
  harp: [
    { freq: 392.0, dur: 0.4 }, { freq: 493.88, dur: 0.4 }, { freq: 587.33, dur: 0.4 }, { freq: 783.99, dur: 0.9 },
    { freq: 659.25, dur: 0.4 }, { freq: 523.25, dur: 0.4 }, { freq: 440.0, dur: 0.4 }, { freq: 659.25, dur: 1.0 },
  ],
  acoustic: [
    { freq: 329.63, dur: 0.55 }, { freq: 440.0, dur: 0.55 }, { freq: 554.37, dur: 0.7 }, { freq: 493.88, dur: 0.55 },
    { freq: 440.0, dur: 0.65 }, { freq: 369.99, dur: 0.7 }, { freq: 329.63, dur: 1.2 },
  ],
  celestial: [
    { freq: 523.25, dur: 0.9 }, { freq: 659.25, dur: 0.9 }, { freq: 783.99, dur: 1.1 }, { freq: 987.77, dur: 1.3 },
    { freq: 783.99, dur: 0.9 }, { freq: 659.25, dur: 1.2 },
  ],
  waltz: [
    { freq: 440.0, dur: 0.55 }, { freq: 523.25, dur: 0.45 }, { freq: 659.25, dur: 0.45 },
    { freq: 587.33, dur: 0.55 }, { freq: 493.88, dur: 0.45 }, { freq: 392.0, dur: 0.55 },
    { freq: 440.0, dur: 1.0 },
  ],
  crystalline: [
    { freq: 659.25, dur: 0.75 }, { freq: 783.99, dur: 0.75 }, { freq: 1046.5, dur: 1.1 },
    { freq: 880.0, dur: 0.75 }, { freq: 783.99, dur: 1.2 },
  ],
  cinema: [
    { freq: 293.66, dur: 1.1 }, { freq: 349.23, dur: 1.0 }, { freq: 440.0, dur: 1.2 }, { freq: 523.25, dur: 1.1 },
    { freq: 440.0, dur: 1.0 }, { freq: 392.0, dur: 1.4 },
  ],
};

class SoundEngine {
  private ctx: AudioContext | null = null;
  private isMusicPlaying = false;
  private musicTimeout: number | null = null;
  private currentNoteIndex = 0;
  private customAudio: HTMLAudioElement | null = null;
  private customAudioUrl: string | null = null;
  private musicMode: 'synth' | 'youtube' | 'upload' | 'url' | 'none' = 'synth';
  private atmosphere: MusicAtmosphereProfile = 'lullaby';
  private fadeTransitionsEnabled = true;
  private fadeFrameId: number | null = null;
  private listeners: Set<(playing: boolean) => void> = new Set();

  // Ambient soundscape state
  private ambientType: AmbientSoundType = 'none';
  private ambientVolume = 0.25;
  private ambientGain: GainNode | null = null;
  private ambientStopHandlers: Array<() => void> = [];

  // Centralized lifecycle registry for component-owned audio (HTMLAudioElement, YouTube iframes, mic AudioContexts)
  private externalCleanupHandlers: Set<() => void> = new Set();
  private sfxTimeouts: Set<number> = new Set();

  public registerAudioCleanup(handler: () => void): () => void {
    this.externalCleanupHandlers.add(handler);
    return () => {
      this.externalCleanupHandlers.delete(handler);
    };
  }

  private scheduleSfxTimeout(fn: () => void, delayMs: number): number {
    const tid = window.setTimeout(() => {
      this.sfxTimeouts.delete(tid);
      fn();
    }, delayMs);
    this.sfxTimeouts.add(tid);
    return tid;
  }

  private clearAllSfxTimeouts() {
    this.sfxTimeouts.forEach((tid) => window.clearTimeout(tid));
    this.sfxTimeouts.clear();
  }

  public addListener(cb: (playing: boolean) => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  public getIsPlaying(): boolean {
    return this.isMusicPlaying;
  }

  public getMusicMode(): 'synth' | 'youtube' | 'upload' | 'url' | 'none' {
    return this.musicMode;
  }

  public setThemeAtmosphere(profile: MusicAtmosphereProfile) {
    if (this.atmosphere === profile) return;
    this.atmosphere = profile;
    this.currentNoteIndex = 0;
  }

  public setFadeTransitions(enabled: boolean) {
    this.fadeTransitionsEnabled = enabled;
  }

  public setMusicMode(mode: 'synth' | 'youtube' | 'upload' | 'url' | 'none') {
    if (this.musicMode === mode) return;
    this.musicMode = mode;
    if (this.isMusicPlaying) {
      if (mode === 'none') {
        this.stopInternalSynth();
        if (this.customAudio) this.customAudio.pause();
        this.isMusicPlaying = false;
        this.notifyListeners();
      } else if (mode === 'youtube') {
        this.stopInternalSynth();
        if (this.customAudio) this.customAudio.pause();
      } else if (mode === 'upload' || mode === 'url') {
        this.stopInternalSynth();
        if (this.customAudio) {
          this.customAudio.currentTime = 0;
          this.customAudio.play().catch(() => {});
        }
      } else {
        if (this.customAudio) this.customAudio.pause();
        this.currentNoteIndex = 0;
        this.scheduleNextNote();
      }
    }
  }

  private notifyListeners() {
    this.listeners.forEach((cb) => cb(this.isMusicPlaying));
  }

  private fadeAudioVolume(audio: HTMLAudioElement, targetVol: number, durationMs = 600, onDone?: () => void) {
    if (this.fadeFrameId) {
      cancelAnimationFrame(this.fadeFrameId);
      this.fadeFrameId = null;
    }
    if (!this.fadeTransitionsEnabled) {
      audio.volume = targetVol;
      onDone?.();
      return;
    }
    const startVol = audio.volume;
    const startTime = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      audio.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * progress));
      if (progress < 1) {
        this.fadeFrameId = requestAnimationFrame(step);
      } else {
        this.fadeFrameId = null;
        onDone?.();
      }
    };
    this.fadeFrameId = requestAnimationFrame(step);
  }

  public setCustomAudio(url: string | null) {
    this.customAudioUrl = url;
    if (this.customAudio) {
      this.customAudio.pause();
      this.customAudio.src = '';
      this.customAudio = null;
    }
    if (url) {
      try {
        const streamableUrl = dataUrlToBlobUrl(url);
        const audio = new Audio(streamableUrl);
        audio.preload = 'auto';
        audio.loop = true;
        audio.volume = 0.9;
        audio.addEventListener('ended', () => {
          if (this.isMusicPlaying && this.customAudio) {
            this.customAudio.currentTime = 0;
            this.customAudio.play().catch(() => {});
          }
        });
        audio.load();
        this.customAudio = audio;
        if (this.isMusicPlaying && (this.musicMode === 'upload' || this.musicMode === 'url')) {
          this.customAudio.play().catch(() => {});
        }
      } catch (e) {
        console.warn('Error setting custom audio element:', e);
      }
    }
  }

  private initCtx() {
    if (!this.ctx) {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioContextClass) {
        this.ctx = new AudioContextClass();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public playNote(freq: number, duration = 1.2, volume = 0.15, wave: OscillatorType = 'sine') {
    try {
      this.initCtx();
      if (!this.ctx) return;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = wave;
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);

      gain.gain.setValueAtTime(0.001, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(volume, this.ctx.currentTime + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + duration);
    } catch {
      // Audio autoplay policy fallback
    }
  }

  // Ambient Soundscape Generator (Soft Rain, Fireplace, Ocean Waves, Wind Chimes)
  public stopAmbientLayer() {
    this.ambientStopHandlers.forEach((fn) => {
      try {
        fn();
      } catch {}
    });
    this.ambientStopHandlers = [];
    if (this.ambientGain) {
      try {
        this.ambientGain.disconnect();
      } catch {}
      this.ambientGain = null;
    }
  }

  public setAmbientSound(type: AmbientSoundType, volume = 0.25) {
    this.ambientVolume = Math.max(0, Math.min(1, volume));
    if (this.ambientType === type && this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(this.ambientVolume * 0.28, this.ctx.currentTime, 0.2);
      return;
    }
    this.ambientType = type;
    this.stopAmbientLayer();
    if (type === 'none' || !this.isMusicPlaying) return;
    this.startAmbientLayer(type, this.ambientVolume);
  }

  private startAmbientLayer(type: AmbientSoundType, volume: number) {
    if (type === 'none') return;
    try {
      this.initCtx();
      if (!this.ctx) return;

      const master = this.ctx.createGain();
      master.gain.setValueAtTime(0.001, this.ctx.currentTime);
      master.gain.linearRampToValueAtTime(Math.max(0.02, volume * 0.26), this.ctx.currentTime + 0.9);
      master.connect(this.ctx.destination);
      this.ambientGain = master;

      if (type === 'wind-chimes') {
        const chimeScale = [1046.5, 1174.66, 1318.51, 1567.98, 1760.0];
        const tid = window.setInterval(() => {
          if (!this.ctx || !this.ambientGain) return;
          const f = chimeScale[Math.floor(Math.random() * chimeScale.length)];
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, this.ctx.currentTime);
          g.gain.setValueAtTime(0.001, this.ctx.currentTime);
          g.gain.exponentialRampToValueAtTime(0.18, this.ctx.currentTime + 0.04);
          g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 1.8);
          osc.connect(g);
          g.connect(master);
          osc.start();
          osc.stop(this.ctx.currentTime + 1.85);
        }, 1600);
        this.ambientStopHandlers.push(() => clearInterval(tid));
        return;
      }

      // Noise buffer (2 seconds seamless loop)
      const len = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = type === 'soft-rain' ? white : (lastOut + 0.04 * white) / 1.04;
        lastOut = data[i];
      }

      const src = this.ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      if (type === 'soft-rain') {
        filter.type = 'bandpass';
        filter.frequency.value = 1100;
        filter.Q.value = 0.6;
      } else if (type === 'warm-fireplace') {
        filter.type = 'lowpass';
        filter.frequency.value = 320;
      } else {
        // ocean-waves
        filter.type = 'lowpass';
        filter.frequency.value = 460;
        const lfo = this.ctx.createOscillator();
        const lfoGain = this.ctx.createGain();
        lfo.frequency.value = 0.14;
        lfoGain.gain.value = 260;
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);
        lfo.start();
        this.ambientStopHandlers.push(() => {
          try {
            lfo.stop();
            lfo.disconnect();
          } catch {}
        });
      }

      src.connect(filter);
      filter.connect(master);
      src.start();
      this.ambientStopHandlers.push(() => {
        try {
          src.stop();
          src.disconnect();
        } catch {}
      });
    } catch {
      // Non-fatal fallback
    }
  }

  private stopInternalSynth() {
    if (this.musicTimeout) {
      window.clearTimeout(this.musicTimeout);
      this.musicTimeout = null;
    }
  }

  private bgMusicOptions: { startTime?: number; endTime?: number; loop?: boolean } = {};
  private bgMusicEndTimer: number | null = null;

  public setBgMusicConfig(options: { startTime?: number; endTime?: number; loop?: boolean }) {
    this.bgMusicOptions = { ...options };
  }

  public startBackgroundMusic(options?: { startTime?: number; endTime?: number; loop?: boolean }) {
    this.initCtx();
    this.isMusicPlaying = true;
    this.notifyListeners();

    const opts = { ...this.bgMusicOptions, ...options };
    const startTime = Math.max(0, opts.startTime ?? 0);
    const endTime = Math.max(0, opts.endTime ?? 0);
    const loop = opts.loop !== false;

    if (this.bgMusicEndTimer) {
      clearTimeout(this.bgMusicEndTimer);
      this.bgMusicEndTimer = null;
    }

    if (this.ambientType !== 'none') {
      this.stopAmbientLayer();
      this.startAmbientLayer(this.ambientType, this.ambientVolume);
    }

    if (this.musicMode === 'none') {
      this.stopInternalSynth();
      if (this.customAudio) this.customAudio.pause();
      return;
    }

    if (this.musicMode === 'youtube') {
      this.stopInternalSynth();
      if (this.customAudio) this.customAudio.pause();
      return;
    }

    if ((this.musicMode === 'upload' || this.musicMode === 'url') && this.customAudioUrl) {
      this.stopInternalSynth();
      if (!this.customAudio) {
        this.setCustomAudio(this.customAudioUrl);
      }
      if (this.customAudio) {
        try {
          this.customAudio.currentTime = startTime;
          this.customAudio.loop = loop;
          this.customAudio.volume = this.fadeTransitionsEnabled ? 0.05 : 0.9;
          this.customAudio
            .play()
            .then(() => {
              if (this.customAudio) this.fadeAudioVolume(this.customAudio, 0.9, 800);
            })
            .catch((err) => {
              console.warn('Custom audio play prevented by browser policy:', err);
            });

          if (endTime > startTime) {
            const playDurationMs = (endTime - startTime) * 1000;
            this.bgMusicEndTimer = window.setTimeout(() => {
              if (loop) {
                if (this.customAudio) {
                  this.customAudio.currentTime = startTime;
                }
              } else {
                this.stopBackgroundMusic();
              }
            }, playDurationMs);
          }
        } catch (err) {
          console.warn('Audio timing start error:', err);
        }
      }
    } else {
      if (this.customAudio) this.customAudio.pause();
      this.currentNoteIndex = 0;
      this.scheduleNextNote();
    }
  }

  public stopBackgroundMusic() {
    this.isMusicPlaying = false;
    this.notifyListeners();
    this.stopAmbientLayer();
    if (this.bgMusicEndTimer) {
      clearTimeout(this.bgMusicEndTimer);
      this.bgMusicEndTimer = null;
    }
    if (this.customAudio) {
      const targetAudio = this.customAudio;
      this.fadeAudioVolume(targetAudio, 0, 350, () => targetAudio.pause());
    }
    this.stopInternalSynth();
  }

  /**
   * Immediately stops every theme audio source: BGM synth, custom HTMLAudioElement,
   * ambient soundscape, intro chimes/audio, birthday song loop, queued SFX timers,
   * and any registered external audio owners (YouTube iframes, theme <audio>, mic contexts).
   * Safe to call on homepage navigation, theme switches, and preview unmount.
   */
  public stopAllThemeAudio() {
    this.isMusicPlaying = false;
    this.notifyListeners();

    if (this.fadeFrameId) {
      cancelAnimationFrame(this.fadeFrameId);
      this.fadeFrameId = null;
    }
    if (this.bgMusicEndTimer) {
      clearTimeout(this.bgMusicEndTimer);
      this.bgMusicEndTimer = null;
    }

    this.stopInternalSynth();
    this.stopAmbientLayer();
    this.stopIntroMusic();
    this.stopHappyBirthdaySong();
    this.clearAllSfxTimeouts();

    if (this.customAudio) {
      try {
        this.customAudio.pause();
        this.customAudio.currentTime = 0;
        this.customAudio.volume = 0.9;
      } catch {}
    }

    if (this.introCustomAudio) {
      try {
        this.introCustomAudio.pause();
        this.introCustomAudio.currentTime = 0;
      } catch {}
    }

    this.externalCleanupHandlers.forEach((cleanup) => {
      try {
        cleanup();
      } catch {}
    });

    if (this.ctx && this.ctx.state === 'running') {
      try {
        this.ctx.suspend().catch(() => {});
      } catch {}
    }
  }

  public toggleBackgroundMusic(): boolean {
    if (this.isMusicPlaying) {
      this.stopBackgroundMusic();
      return false;
    } else {
      this.startBackgroundMusic();
      return true;
    }
  }

  private scheduleNextNote() {
    if (!this.isMusicPlaying) return;
    const list = ATMOSPHERE_MELODIES[this.atmosphere] || ATMOSPHERE_MELODIES.lullaby;
    const note = list[this.currentNoteIndex % list.length];
    const wave: OscillatorType =
      this.atmosphere === 'cello' || this.atmosphere === 'cinema'
        ? 'triangle'
        : 'sine';

    this.playNote(note.freq, note.dur * 1.5, 0.08, wave);

    if (this.currentNoteIndex % 3 === 0) {
      this.playNote(note.freq / 2, note.dur * 2, 0.05, 'sine');
    }

    const nextDelay = note.dur * 1000 * 0.9;
    this.currentNoteIndex = (this.currentNoteIndex + 1) % list.length;

    this.musicTimeout = window.setTimeout(() => {
      this.scheduleNextNote();
    }, nextDelay);
  }

  // --- Sound Effects ---

  // Prime audio on first user touch to satisfy mobile browser autoplay requirements
  public primeAudio() {
    this.initCtx();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    // Only pre-warm customAudio if NOT already playing
    if (this.customAudio && !this.isMusicPlaying) {
      try {
        this.customAudio.volume = 0;
        const p = this.customAudio.play();
        if (p !== undefined) {
          p.then(() => {
            if (this.customAudio && !this.isMusicPlaying) {
              this.customAudio.pause();
              this.customAudio.currentTime = 0;
              this.customAudio.volume = 0.9;
            }
          }).catch(() => {});
        }
      } catch {}
    }
    if (this.introCustomAudio) {
      try {
        this.introCustomAudio.volume = 0;
        const p = this.introCustomAudio.play();
        if (p !== undefined) {
          p.then(() => {
            if (this.introCustomAudio) {
              this.introCustomAudio.pause();
              this.introCustomAudio.currentTime = 0;
              this.introCustomAudio.volume = 0.9;
            }
          }).catch(() => {});
        }
      } catch {}
    }
  }

  // --- Intro Music Management (Envelope Opening & Auto-Mute Timer) ---
  private introTimeouts: number[] = [];
  private activeIntroOscillators: OscillatorNode[] = [];
  private introGain: GainNode | null = null;
  private introCustomAudio: HTMLAudioElement | null = null;

  public stopIntroMusic() {
    // Clear all pending intro note timeouts
    this.introTimeouts.forEach((t) => clearTimeout(t));
    this.introTimeouts = [];

    // Stop and pause custom intro audio if playing
    if (this.introCustomAudio) {
      try {
        this.introCustomAudio.pause();
        this.introCustomAudio.currentTime = 0;
      } catch {}
    }

    // Instant hard mute on intro master gain
    if (this.introGain && this.ctx) {
      try {
        this.introGain.gain.cancelScheduledValues(this.ctx.currentTime);
        this.introGain.gain.setValueAtTime(0, this.ctx.currentTime);
        this.introGain.disconnect();
      } catch {}
      this.introGain = null;
    }

    // Stop and disconnect every active oscillator immediately
    this.activeIntroOscillators.forEach((osc) => {
      try {
        osc.stop();
        osc.disconnect();
      } catch {}
    });
    this.activeIntroOscillators = [];
  }

  public stopHappyBirthdayIntro() {
    this.stopIntroMusic();
  }

  public playIntroMusic(
    options: {
      type?: 'happy_birthday_chime' | 'upload' | 'youtube' | 'url' | 'none';
      startTime?: number;
      endTime?: number;
      duration?: number;
      audioUrl?: string;
      autoMute?: boolean;
    } = {},
    onComplete?: () => void
  ) {
    this.stopIntroMusic();
    this.stopBackgroundMusic();
    this.initCtx();

    const type = options.type || 'happy_birthday_chime';
    const startTime = Math.max(0, options.startTime ?? 0);
    const endTime = options.endTime && options.endTime > startTime ? options.endTime : 0;
    
    // Calculate total duration: either (endTime - startTime) or explicit duration
    const calculatedDuration = endTime > startTime ? (endTime - startTime) : (options.duration ?? 4);
    const durationSec = Math.max(1, calculatedDuration);
    const autoMute = options.autoMute !== false;

    if (type === 'none') {
      if (onComplete) onComplete();
      return;
    }

    // Handle Custom Upload / Audio URL for Intro
    if ((type === 'upload' || type === 'url') && options.audioUrl) {
      try {
        const streamableIntroUrl = dataUrlToBlobUrl(options.audioUrl);
        if (this.introCustomAudio) {
          this.introCustomAudio.pause();
          this.introCustomAudio.src = '';
          this.introCustomAudio = null;
        }
        const audio = new Audio(streamableIntroUrl);
        audio.preload = 'auto';
        audio.volume = 0.9;
        this.introCustomAudio = audio;

        if (startTime > 0) {
          audio.addEventListener(
            'loadedmetadata',
            () => {
              try {
                audio.currentTime = startTime;
              } catch {}
            },
            { once: true }
          );
        }

        audio.play().catch((err) => {
          console.warn('Intro custom audio play prevented:', err);
        });

        if (autoMute) {
          const tid = window.setTimeout(() => {
            this.stopIntroMusic();
            if (onComplete) onComplete();
          }, durationSec * 1000);
          this.introTimeouts.push(tid);
        } else {
          audio.addEventListener(
            'ended',
            () => {
              this.stopIntroMusic();
              if (onComplete) onComplete();
            },
            { once: true }
          );
        }
        return;
      } catch (err) {
        console.warn('Fallback to chime intro due to audio load error', err);
      }
    }

    // Default: Crystal Chime Happy Birthday Sequence
    if (!this.ctx) {
      if (onComplete) onComplete();
      return;
    }

    const introMasterGain = this.ctx.createGain();
    introMasterGain.gain.setValueAtTime(1.0, this.ctx.currentTime);
    introMasterGain.connect(this.ctx.destination);
    this.introGain = introMasterGain;

    // Full 6-Second Crystal Chime Sequence for "Happy Birthday to You"
    const notes = [
      // Phrase 1: "Happy Birthday to you" (0s - 2.8s)
      { f: 392.00, d: 0.35, delay: 0 },     // G4 - Hap-
      { f: 392.00, d: 0.35, delay: 380 },   // G4 - py
      { f: 440.00, d: 0.65, delay: 760 },   // A4 - Birth-
      { f: 392.00, d: 0.65, delay: 1450 },  // G4 - day
      { f: 523.25, d: 0.70, delay: 2100 },  // C5 - to
      { f: 493.88, d: 0.90, delay: 2800 },  // B4 - you~~~
      // Phrase 2: "Happy Birthday to you" with crescendo bells (3.3s - 5.8s)
      { f: 392.00, d: 0.35, delay: 3500 },  // G4 - Hap-
      { f: 392.00, d: 0.35, delay: 3880 },  // G4 - py
      { f: 440.00, d: 0.65, delay: 4260 },  // A4 - Birth-
      { f: 392.00, d: 0.65, delay: 4950 },  // G4 - day
      { f: 587.33, d: 0.70, delay: 5450 },  // D5 - to
      { f: 523.25, d: 1.10, delay: 5850 },  // C5 - you~~~
    ];

    notes.forEach((n) => {
      // Only schedule notes that fit within the configured duration
      if (n.delay < durationSec * 1000) {
        const tid = window.setTimeout(() => {
          try {
            if (!this.ctx || !this.introGain) return;
            const now = this.ctx.currentTime;

            const osc1 = this.ctx.createOscillator();
            const osc2 = this.ctx.createOscillator();
            const gainNode = this.ctx.createGain();

            osc1.type = 'sine';
            osc1.frequency.setValueAtTime(n.f, now);

            osc2.type = 'triangle';
            osc2.frequency.setValueAtTime(n.f * 2, now);

            gainNode.gain.setValueAtTime(0.001, now);
            gainNode.gain.exponentialRampToValueAtTime(0.25, now + 0.03);
            gainNode.gain.exponentialRampToValueAtTime(0.0001, now + n.d);

            osc1.connect(gainNode);
            osc2.connect(gainNode);
            gainNode.connect(introMasterGain);

            this.activeIntroOscillators.push(osc1, osc2);

            osc1.start(now);
            osc2.start(now);
            osc1.stop(now + n.d);
            osc2.stop(now + n.d);

            osc1.onended = () => {
              this.activeIntroOscillators = this.activeIntroOscillators.filter((o) => o !== osc1 && o !== osc2);
            };
          } catch {}
        }, n.delay);

        this.introTimeouts.push(tid);
      }
    });

    // Auto-mute timer after the configured duration (default: 6 seconds)
    if (autoMute) {
      const finishTid = window.setTimeout(() => {
        this.stopIntroMusic();
        if (onComplete) {
          onComplete();
        }
      }, durationSec * 1000);
      this.introTimeouts.push(finishTid);
    }
  }

  public play4SecHappyBirthdayIntro(onComplete?: () => void) {
    this.playIntroMusic({ type: 'happy_birthday_chime', duration: 6, autoMute: true }, onComplete);
  }

  // 1. Envelope Wax Seal Crack & Open
  public playWaxSealCrack() {
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      // Soft paper rustle + snap
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(120, now + 0.18);

      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.2);

      // Chime sparkle
      this.scheduleSfxTimeout(() => this.playSparkleChime(), 120);
    } catch {}
  }

  // 2. Candle Blow Out Sound (Whoosh + Soft extinguish)
  public playBlowCandle() {
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      // Noise buffer for realistic air puff
      const bufferSize = this.ctx.sampleRate * 0.4;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }

      const whiteNoise = this.ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(800, now);
      filter.frequency.exponentialRampToValueAtTime(200, now + 0.35);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      whiteNoise.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);

      whiteNoise.start(now);
      whiteNoise.stop(now + 0.35);
    } catch {}
  }

  // 3. Magical Sparkle Chime / Gift Open
  public playSparkleChime() {
    const freqs = [523.25, 659.25, 783.99, 1046.50, 1318.51];
    freqs.forEach((f, i) => {
      this.scheduleSfxTimeout(() => {
        this.playNote(f, 0.8, 0.12);
      }, i * 70);
    });
  }

  // Cute Chipmunk Happy Birthday vocal song player
  private birthdaySongTimeouts: number[] = [];
  private wasBgMusicPlayingBeforeBirthdaySong = false;

  public stopHappyBirthdaySong() {
    this.birthdaySongTimeouts.forEach((t) => clearTimeout(t));
    this.birthdaySongTimeouts = [];
  }

  public playHappyBirthdaySong(loop = true) {
    this.stopHappyBirthdaySong();
    this.initCtx();
    if (!this.ctx) return;

    // High pitched, cheerful singing chipmunk/squirrel tone frequencies & durations
    const notes = [
      // "Happy birth-day to you"
      { f: 587.33, d: 0.28, delay: 0 },
      { f: 587.33, d: 0.28, delay: 300 },
      { f: 659.25, d: 0.55, delay: 600 },
      { f: 587.33, d: 0.55, delay: 1180 },
      { f: 783.99, d: 0.55, delay: 1760 },
      { f: 739.99, d: 1.1, delay: 2340 },

      // "Happy birth-day to you"
      { f: 587.33, d: 0.28, delay: 3500 },
      { f: 587.33, d: 0.28, delay: 3800 },
      { f: 659.25, d: 0.55, delay: 4100 },
      { f: 587.33, d: 0.55, delay: 4680 },
      { f: 880.00, d: 0.55, delay: 5260 },
      { f: 783.99, d: 1.1, delay: 5840 },

      // "Happy birth-day to dear [Name]"
      { f: 587.33, d: 0.28, delay: 7000 },
      { f: 587.33, d: 0.28, delay: 7300 },
      { f: 1174.66, d: 0.55, delay: 7600 },
      { f: 987.77, d: 0.55, delay: 8180 },
      { f: 783.99, d: 0.55, delay: 8760 },
      { f: 739.99, d: 0.55, delay: 9340 },
      { f: 659.25, d: 0.9, delay: 9920 },

      // "Happy birth-day to youuuuu!"
      { f: 1046.50, d: 0.32, delay: 10900 },
      { f: 1046.50, d: 0.32, delay: 11250 },
      { f: 987.77, d: 0.55, delay: 11600 },
      { f: 783.99, d: 0.55, delay: 12180 },
      { f: 880.00, d: 0.65, delay: 12760 },
      { f: 783.99, d: 1.4, delay: 13450 },
    ];

    notes.forEach((n) => {
      const tid = window.setTimeout(() => {
        try {
          if (!this.ctx) return;
          if (this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
          }
          const now = this.ctx.currentTime;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();

          // Cute chipmunk vibrato
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(n.f, now);

          gain.gain.setValueAtTime(0.001, now);
          gain.gain.exponentialRampToValueAtTime(0.18, now + 0.04);
          gain.gain.exponentialRampToValueAtTime(0.001, now + n.d);

          osc.connect(gain);
          gain.connect(this.ctx.destination);

          osc.start(now);
          osc.stop(now + n.d);
        } catch {}
      }, n.delay);

      this.birthdaySongTimeouts.push(tid);
    });

    // Seamless loop after full verse (15 seconds) if modal remains open
    if (loop) {
      const loopTid = window.setTimeout(() => {
        this.playHappyBirthdaySong(true);
      }, 15200);
      this.birthdaySongTimeouts.push(loopTid);
    }
  }

  // 4. Confetti Celebration Pop
  public playCelebrationPop() {
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(600, now);
      osc.frequency.exponentialRampToValueAtTime(100, now + 0.15);

      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);

      this.scheduleSfxTimeout(() => this.playSparkleChime(), 100);
    } catch {}
  }

  // 5. Polaroid Click / Flip Sound
  public playCameraClick() {
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(800, now);
      osc.frequency.exponentialRampToValueAtTime(400, now + 0.06);

      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    } catch {}
  }

  // 6. Stamp Redeemed Sound
  public playStampSound() {
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(80, now + 0.18);

      gain.gain.setValueAtTime(0.35, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.2);
    } catch {}
  }

  // 7. Soft pop / click sound
  public playPop() {
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(300, now);
      osc.frequency.exponentialRampToValueAtTime(100, now + 0.08);

      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    } catch {}
  }

  // 8. Soft physical paper page-turn rustle
  public playPageTurn() {
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const dur = 0.22;
      const bufferSize = Math.floor(this.ctx.sampleRate * dur);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        const env = Math.sin((i / bufferSize) * Math.PI);
        data[i] = (Math.random() * 2 - 1) * env;
      }

      const src = this.ctx.createBufferSource();
      src.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400, now);
      filter.frequency.exponentialRampToValueAtTime(2400, now + dur * 0.6);
      filter.Q.value = 1.4;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(now);
      src.stop(now + dur);
    } catch {}
  }

  // 9. Gentle butterfly wing-flutter arpeggio
  public playButterflyFlutter() {
    try {
      const notes = [587.33, 659.25, 783.99, 987.77, 1174.66];
      notes.forEach((f, idx) => {
        this.scheduleSfxTimeout(() => {
          this.playNote(f, 0.34, 0.055);
        }, idx * 55);
      });
    } catch {}
  }

  // 10. Twinkling wishing star burst triad
  public playStarBurst() {
    try {
      const notes = [880, 1108.73, 1318.51, 1760];
      notes.forEach((f, idx) => {
        this.scheduleSfxTimeout(() => {
          this.playNote(f, 0.65, 0.08);
        }, idx * 65);
      });
    } catch {}
  }

  // 11. Silky rose petal scatter rustle
  public playPetalRustle() {
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const dur = 0.28;
      const bufferSize = Math.floor(this.ctx.sampleRate * dur);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        const env = Math.sin((i / bufferSize) * Math.PI);
        data[i] = (Math.random() * 2 - 1) * env * 0.7;
      }

      const src = this.ctx.createBufferSource();
      src.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(1800, now);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.065, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(now);
      src.stop(now + dur);
    } catch {}
  }

  // 12. Velvet Ring Box Unclasp & Diamond Shimmer
  public playRingBoxOpen() {
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      // Subtle brass clasp click
      const click = this.ctx.createOscillator();
      const clickGain = this.ctx.createGain();
      click.type = 'triangle';
      click.frequency.setValueAtTime(920, now);
      click.frequency.exponentialRampToValueAtTime(280, now + 0.055);
      clickGain.gain.setValueAtTime(0.16, now);
      clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      click.connect(clickGain);
      clickGain.connect(this.ctx.destination);
      click.start(now);
      click.stop(now + 0.07);

      // Rising warm solitaire chord
      const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
      chord.forEach((f, idx) => {
        this.scheduleSfxTimeout(() => {
          this.playNote(f, 1.35, 0.075, idx < 2 ? 'triangle' : 'sine');
        }, 70 + idx * 75);
      });
    } catch {}
  }

  // 13. Ribbon Gift Box Unwrap & Lid Lift Chime
  public playGiftUnwrap() {
    try {
      this.playPageTurn();
      const notes = [440, 554.37, 659.25, 880, 1108.73];
      notes.forEach((f, idx) => {
        this.scheduleSfxTimeout(() => {
          this.playNote(f, 0.72, 0.095, 'sine');
        }, 90 + idx * 65);
      });
    } catch {}
  }

  // 14. Crisp Balloon Pop + Sparkle
  public playBalloonPop() {
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.085);
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);

      // Short airy pop burst
      const len = Math.floor(this.ctx.sampleRate * 0.06);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buf;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.22, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      noise.connect(nGain);
      nGain.connect(this.ctx.destination);
      noise.start(now);
      noise.stop(now + 0.06);

      this.scheduleSfxTimeout(() => {
        this.playNote(880, 0.35, 0.06, 'sine');
        this.playNote(1318.51, 0.45, 0.05, 'sine');
      }, 60);
    } catch {}
  }
}

export const sound = new SoundEngine();

/** Convenience global cleanup for stopping all theme audio on route/homepage transitions. */
export function stopAllThemeAudio(): void {
  sound.stopAllThemeAudio();
}

/** Registers a component-owned audio cleanup callback fired by stopAllThemeAudio(). */
export function registerAudioCleanup(handler: () => void): () => void {
  return sound.registerAudioCleanup(handler);
}


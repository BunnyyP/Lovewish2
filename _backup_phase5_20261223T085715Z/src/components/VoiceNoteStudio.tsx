import { useState, useRef, useEffect } from 'react';
import { Mic, Square, Play, Pause, Trash2, UploadCloud, Disc3, Volume2, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { BirthdayConfig } from '../types';
import { getThemeStyles } from '../utils/themeStyles';
import { uploadMediaToCloudStorage } from '../services/mediaCloudService';
import { dataUrlToBlobUrl } from '../utils/media';
import { validateFileUpload } from '../utils/validation';
import { registerAudioCleanup } from '../utils/audio';

interface VinylVoiceNotePlayerProps {
  config: BirthdayConfig;
  onOpenCustomizer?: () => void;
  readOnlyRecipient?: boolean;
}

export function VinylVoiceNotePlayer({
  config,
  onOpenCustomizer,
  readOnlyRecipient = false,
}: VinylVoiceNotePlayerProps) {
  const themeStyles = getThemeStyles(config.theme);
  const voiceUrl = config.experience?.voiceNoteUrl;
  const title = config.experience?.voiceNoteTitle || `A Voice Note from ${config.senderName}`;
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [playError, setPlayError] = useState('');
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setPlayError('');
    if (!voiceUrl) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      setIsPlaying(false);
      setProgress(0);
      return;
    }

    const el = new Audio(dataUrlToBlobUrl(voiceUrl));
    el.preload = 'metadata';
    const onTime = () => {
      if (el.duration > 0) setProgress((el.currentTime / el.duration) * 100);
    };
    const onEnd = () => {
      setIsPlaying(false);
      setProgress(0);
    };
    const onAudioError = () => {
      setIsPlaying(false);
      setPlayError('Unable to load or play this voice note audio.');
    };
    el.addEventListener('timeupdate', onTime);
    el.addEventListener('ended', onEnd);
    el.addEventListener('error', onAudioError);
    audioRef.current = el;

    const unregister = registerAudioCleanup(() => {
      el.pause();
      el.currentTime = 0;
      setIsPlaying(false);
      setProgress(0);
    });

    return () => {
      unregister();
      el.pause();
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('ended', onEnd);
      el.removeEventListener('error', onAudioError);
    };
  }, [voiceUrl]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    setPlayError('');
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      el.play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          setIsPlaying(false);
          setPlayError('Tap Play again to start audio playback.');
        });
    }
  };

  if (!voiceUrl) {
    if (readOnlyRecipient) return null;
    return (
      <section id="voice-note" className="py-2 sm:py-5 px-3 sm:px-4 max-w-3xl mx-auto">
        <div className={`${themeStyles.cardBg} border ${themeStyles.cardBorder} ${themeStyles.cardRadiusClass} p-5 sm:p-8 text-center space-y-2.5 sm:space-y-3`}>
          <div className="w-12 h-12 rounded-full bg-rose-500/15 text-rose-500 flex items-center justify-center mx-auto">
            <Mic className="w-6 h-6" />
          </div>
          <h3 className={`text-xl font-bold ${themeStyles.displayFontClass} ${themeStyles.cardTitleColor}`}>
            Personal Voice Message
          </h3>
          <p className={`text-sm ${themeStyles.cardMutedColor} max-w-md mx-auto`}>
            Record up to 60 seconds of your own voice so {config.recipientName} can hear your message on a spinning vinyl record.
          </p>
          {onOpenCustomizer && (
            <button
              type="button"
              onClick={onOpenCustomizer}
              className={`inline-flex items-center gap-2 px-5 py-2.5 ${themeStyles.buttonShapeClass} bg-gradient-to-r ${themeStyles.accentBtnGradient} text-white text-sm font-semibold shadow-md cursor-pointer min-h-[44px]`}
            >
              <Mic className="w-4 h-4" />
              <span>Record Voice Note in Studio</span>
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section id="voice-note" className="py-2 sm:py-5 px-3 sm:px-4 max-w-3xl mx-auto">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        className={`${themeStyles.cardBg} border ${themeStyles.cardBorder} ${themeStyles.cardRadiusClass} p-4 sm:p-8 flex flex-col sm:flex-row items-center gap-4 sm:gap-6`}
      >
        {/* Spinning Vinyl Platter */}
        <div className="relative w-24 h-24 sm:w-32 sm:h-32 shrink-0 flex items-center justify-center">
          <div
            className={`w-full h-full rounded-full bg-[radial-gradient(circle,_#3f3f46_0%,_#18181b_30%,_#09090b_70%,_#18181b_100%)] border-4 border-amber-400/40 shadow-2xl flex items-center justify-center ${
              isPlaying ? 'animate-[spin_5s_linear_infinite]' : ''
            }`}
          >
            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-rose-500 to-amber-500 flex items-center justify-center border-2 border-white/60">
              <Disc3 className="w-5 h-5 text-white" />
            </div>
          </div>
        </div>

        <div className="flex-1 text-center sm:text-left space-y-3 w-full">
          <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${themeStyles.badgeBg} ${themeStyles.badgeBorder} ${themeStyles.badgeText}`}>
            <Sparkles className="w-3.5 h-3.5" />
            <span>Voice Message Dedication</span>
          </div>
          <h3 className={`text-xl sm:text-2xl font-bold ${themeStyles.displayFontClass} ${themeStyles.cardTitleColor}`}>
            {title}
          </h3>
          {config.experience?.voiceNoteName && (
            <p className={`text-xs ${themeStyles.cardMutedColor}`}>
              Recorded by {config.senderName}
            </p>
          )}

          {/* Equalizer & Progress */}
          <div className="w-full h-2 rounded-full bg-stone-500/20 overflow-hidden">
            <div
              className={`h-full bg-gradient-to-r ${themeStyles.accentBtnGradient} transition-all duration-150`}
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="flex items-center justify-center sm:justify-start gap-3 pt-1">
            <button
              type="button"
              onClick={togglePlay}
              className={`inline-flex items-center gap-2 px-5 py-2.5 ${themeStyles.buttonShapeClass} bg-gradient-to-r ${themeStyles.accentBtnGradient} text-white text-sm font-semibold shadow-lg cursor-pointer min-h-[44px]`}
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{isPlaying ? 'Pause Voice Note' : 'Play Voice Message'}</span>
            </button>
            <Volume2 className={`w-4 h-4 ${isPlaying ? 'text-rose-500 animate-pulse' : themeStyles.cardMutedColor}`} />
          </div>
          {playError && <p className="text-xs text-rose-500 font-medium">{playError}</p>}
        </div>
      </motion.div>
    </section>
  );
}

interface VoiceNoteRecorderControlProps {
  currentUrl?: string;
  currentTitle?: string;
  onChange: (payload: {
    voiceNoteUrl?: string;
    voiceNoteName?: string;
    voiceNoteDurationSec?: number;
    voiceNoteTitle?: string;
  }) => void;
}

export function VoiceNoteRecorderControl({
  currentUrl,
  currentTitle,
  onChange,
}: VoiceNoteRecorderControlProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      micStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      micStreamRef.current = null;
    };
  }, []);

  const startRecording = async () => {
    if (isRecording || uploading) return;
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Voice recording is not supported in this browser. Upload an audio file instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      setSeconds(0);

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        if (micStreamRef.current === stream) micStreamRef.current = null;
        if (timerRef.current) clearInterval(timerRef.current);
        const blob = new Blob(chunksRef.current, { type: mimeType || 'audio/webm' });
        if (blob.size < 256) return;

        setUploading(true);
        setError('');
        try {
          const ext = mimeType.includes('mp4') ? 'm4a' : 'webm';
          const fileName = `voice_note_${Date.now()}.${ext}`;
          const res = await uploadMediaToCloudStorage(blob, fileName, mimeType);
          if (!res?.url || res.url.startsWith('blob:')) {
            throw new Error('Could not upload voice note to cloud storage. Please try again.');
          }
          onChange({
            voiceNoteUrl: res.url,
            voiceNoteName: fileName,
            voiceNoteDurationSec: seconds,
          });
        } catch (err: any) {
          setError(err?.message || 'Failed to upload voice note.');
        } finally {
          setUploading(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);

      timerRef.current = window.setInterval(() => {
        setSeconds((prev) => {
          if (prev >= 59) {
            stopRecording();
            return 60;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      setError('Microphone access was denied or unavailable.');
    }
  };

  const stopRecording = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  return (
    <div className="p-4 rounded-2xl border border-rose-200 dark:border-stone-700 bg-rose-50/60 dark:bg-stone-900/70 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h4 className="font-bold text-sm text-stone-800 dark:text-stone-100 flex items-center gap-1.5">
            <Mic className="w-4 h-4 text-rose-500" />
            <span>Personal Voice Note (up to 60s)</span>
          </h4>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Saved directly to cloud storage for your recipient.
          </p>
        </div>
        {currentUrl && (
          <button
            type="button"
            onClick={() => onChange({ voiceNoteUrl: '', voiceNoteName: '', voiceNoteDurationSec: 0 })}
            className="text-xs text-red-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> Remove
          </button>
        )}
      </div>

      <input
        type="text"
        value={currentTitle || ''}
        onChange={(e) => onChange({ voiceNoteTitle: e.target.value })}
        placeholder="Voice note title (e.g. Listen with headphones)"
        className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-xs"
      />

      <div className="flex flex-wrap items-center gap-2">
        {!isRecording ? (
          <button
            type="button"
            onClick={startRecording}
            disabled={uploading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <Mic className="w-3.5 h-3.5" />
            <span>{uploading ? 'Uploading...' : 'Start Recording'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={stopRecording}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-semibold cursor-pointer animate-pulse"
          >
            <Square className="w-3.5 h-3.5 fill-rose-500 text-rose-500" />
            <span>Stop ({seconds}s / 60s)</span>
          </button>
        )}

        <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-xs font-medium cursor-pointer hover:bg-stone-50">
          <UploadCloud className="w-3.5 h-3.5 text-rose-500" />
          <span>Upload Voice File</span>
          <input
            type="file"
            accept="audio/*"
            disabled={uploading}
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.currentTarget.value = '';
              if (!file) return;
              const validation = validateFileUpload(file, { accept: 'audio', maxBytes: 45 * 1024 * 1024 });
              if (!validation.valid) {
                setError(validation.error || 'Invalid audio file.');
                return;
              }
              setError('');
              setUploading(true);
              try {
                const res = await uploadMediaToCloudStorage(file, file.name, file.type);
                if (!res?.url || res.url.startsWith('blob:')) {
                  throw new Error('Audio upload failed — could not reach server storage.');
                }
                onChange({ voiceNoteUrl: res.url, voiceNoteName: file.name });
              } catch (err: any) {
                setError(err?.message || 'Audio upload failed.');
              } finally {
                setUploading(false);
              }
            }}
          />
        </label>
      </div>

      {currentUrl && (
        <audio controls src={dataUrlToBlobUrl(currentUrl)} className="w-full h-9" />
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

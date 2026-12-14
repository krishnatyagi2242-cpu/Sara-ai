import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Hand,
  Mic,
  MicOff,
  Pause,
  PhoneOff,
  Play,
  Send,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SaraOrb } from '../components/SaraOrb';
import {
  ContinuousMicSnapshot,
  LanguagePreference,
  OrbState,
  SaraSettings,
} from '../types/sara';
import { VoiceCaptureMode, voiceEngine } from '../services/voiceEngine';

interface LiveTalkScreenProps {
  settings: SaraSettings;
  orbState: OrbState;
  language: LanguagePreference;
  isMuted: boolean;
  voiceCaptureMode: VoiceCaptureMode;
  micSnapshot: ContinuousMicSnapshot;
  liveError: string | null;
  liveTranscript: string;
  saraReplyText: string;
  onStartListening: () => void;
  onPauseListening: () => void;
  onResumeListening: () => void;
  onFinishSpeaking: () => void;
  onStopListening: () => void;
  onToggleMute: () => void;
  onChangeLanguage: (lang: LanguagePreference) => void;
  onInterruptSara: () => void;
  onEndConversation: () => void;
  onManualPrompt: (text: string) => void;
}

export const LiveTalkScreen: React.FC<LiveTalkScreenProps> = ({
  settings,
  orbState,
  language,
  isMuted,
  voiceCaptureMode,
  micSnapshot,
  liveError,
  liveTranscript,
  saraReplyText,
  onStartListening,
  onPauseListening,
  onResumeListening,
  onFinishSpeaking,
  onStopListening,
  onToggleMute,
  onChangeLanguage,
  onInterruptSara,
  onEndConversation,
  onManualPrompt,
}) => {
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [fallbackInput, setFallbackInput] = useState('');

  const captureActive = micSnapshot.captureActive;
  const isPaused = micSnapshot.paused || micSnapshot.state === 'paused';
  const isSpeechDetected = micSnapshot.speechDetected || micSnapshot.state === 'speech-detected';
  const isShielded = micSnapshot.ttsShielded || orbState === 'speaking';
  const combinedError = liveError || micSnapshot.error;

  useEffect(() => {
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = 340;
    const height = 64;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const freqData = new Uint8Array(64);
    let animId = 0;
    let phase = 0;

    const draw = () => {
      phase += captureActive && !isPaused ? 0.09 : 0.03;
      ctx.clearRect(0, 0, width, height);

      const hasFreq =
        captureActive && !isPaused && !isShielded && voiceEngine.getFrequencyData(freqData);
      const snapshotLevel = captureActive && !isPaused && !isShielded ? micSnapshot.audioLevel : 0;

      const bars = 40;
      const gap = width / bars;

      for (let i = 0; i < bars; i++) {
        const audioAmp = hasFreq ? freqData[i % 32] / 255 : 0;
        const levelPulse =
          snapshotLevel > 0.02
            ? snapshotLevel * (0.65 + 0.35 * Math.sin(phase * 1.4 + i * 0.45))
            : 0;

        const synth = isPaused
          ? 0.08
          : isShielded
            ? 0.2 + 0.38 * Math.abs(Math.sin(phase + i * 0.32))
            : orbState === 'thinking' || micSnapshot.state === 'processing'
              ? 0.24 + 0.2 * Math.sin(phase * 1.6 + i * 0.4)
              : captureActive
                ? 0.14 + 0.2 * Math.abs(Math.sin(phase + i * 0.28))
                : 0.07;

        const amp = Math.max(audioAmp, levelPulse, synth);
        const h = Math.max(4, amp * (height - 10));
        const x = i * gap + gap * 0.25;
        const y = (height - h) / 2;

        ctx.fillStyle = isPaused
          ? 'rgba(245, 158, 11, 0.7)'
          : isShielded
            ? 'rgba(0, 229, 255, 0.9)'
            : orbState === 'thinking' || micSnapshot.state === 'processing'
              ? 'rgba(167, 139, 250, 0.85)'
              : isSpeechDetected
                ? 'rgba(52, 211, 153, 0.95)'
                : captureActive
                  ? 'rgba(56, 189, 248, 0.9)'
                  : 'rgba(100, 116, 139, 0.45)';
        ctx.beginPath();
        ctx.roundRect(x, y, Math.max(3, gap * 0.5), h, 2);
        ctx.fill();
      }

      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animId);
  }, [
    captureActive,
    isPaused,
    isShielded,
    isSpeechDetected,
    micSnapshot.audioLevel,
    micSnapshot.state,
    orbState,
  ]);

  const stateTitle =
    micSnapshot.state === 'error'
      ? 'Microphone Session Error'
      : isPaused
        ? 'Mic Paused (Session Held Open)'
        : isShielded
          ? 'Speaking (Mic Active · Echo-Shielded)'
          : orbState === 'thinking' || micSnapshot.state === 'processing'
            ? 'Processing Command (Mic Still ON)'
            : isSpeechDetected
              ? 'Listening · Speech Detected'
              : captureActive
                ? 'Continuous Mic Active'
                : 'Microphone Stopped';

  const handleManualSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fallbackInput.trim()) return;
    onManualPrompt(fallbackInput.trim());
    setFallbackInput('');
  };

  return (
    <div
      onClick={() => voiceEngine.unlockAudio()}
      className="sara-home-atmosphere fixed inset-0 z-50 flex flex-col justify-between bg-[#020307] text-slate-100 px-4 py-5 sm:px-8 overflow-y-auto"
    >
      <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-lg font-semibold text-white">SARA Live Talk</h1>
          <p className="text-xs text-slate-400 tabular-nums">
            Calling you <span className="text-cyan-300 font-medium">{settings.userName}</span> ·{' '}
            {micSnapshot.transport === 'android-audiorecord-fg'
              ? 'Android AudioRecord Service'
              : voiceCaptureMode === 'continuous-pcm'
                ? 'Continuous PCM Mic'
                : 'Voice Capture'}
            {captureActive && (
              <>
                {' '}
                · <span className="text-emerald-400">Session Active</span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label="Live Talk Language"
            className="flex items-center rounded-xl border border-slate-800 bg-slate-900/85 p-1"
          >
            {(
              [
                { id: 'hi', label: 'HI' },
                { id: 'bilingual', label: 'HI+EN' },
                { id: 'en', label: 'EN' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeLanguage(opt.id)}
                className={`min-h-[34px] rounded-lg px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  language === opt.id
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onEndConversation}
            className="min-h-[42px] rounded-xl border border-slate-800 bg-slate-900/80 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            Exit Live Talk
          </button>
        </div>
      </div>

      <div className="mx-auto my-2 flex w-full max-w-2xl flex-col items-center text-center">
        {/* Visible Hardware Microphone Indicator */}
        <div className="mb-3 flex flex-wrap items-center justify-center gap-2 text-xs font-medium">
          <span
            className={`inline-flex items-center gap-1.5 font-semibold ${
              captureActive && !isPaused
                ? 'text-emerald-400'
                : isPaused
                  ? 'text-amber-300'
                  : 'text-slate-400'
            }`}
          >
            {captureActive && !isPaused ? (
              <Mic className="h-4 w-4" />
            ) : (
              <MicOff className="h-4 w-4" />
            )}
            <span>{stateTitle}</span>
          </span>
          {captureActive && micSnapshot.aecEnabled && (
            <span className="text-slate-400">· Echo Cancel On</span>
          )}
        </div>

        <div className="relative flex items-center justify-center">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-4 rounded-full bg-gradient-to-tr from-cyan-500/20 via-violet-600/20 to-orange-500/25 blur-2xl"
          />
          <SaraOrb
            state={
              isPaused
                ? 'idle'
                : captureActive && orbState === 'idle'
                  ? 'listening'
                  : orbState
            }
            size={244}
            colorPreset={settings.orbColor}
            glowIntensity={settings.orbGlowIntensity}
            animationSpeed={settings.orbAnimationSpeed}
            listeningAnim={settings.orbListeningAnim}
            thinkingAnim={settings.orbThinkingAnim}
            speakingAnim={settings.orbSpeakingAnim}
            onClick={
              isSpeechDetected
                ? onFinishSpeaking
                : isShielded || orbState === 'thinking'
                  ? onInterruptSara
                  : isPaused
                    ? onResumeListening
                    : captureActive
                      ? onPauseListening
                      : onStartListening
            }
          />
        </div>

        <canvas
          ref={waveCanvasRef}
          className="mt-3 h-16 w-full max-w-[340px]"
          aria-hidden="true"
        />

        {combinedError && (
          <div className="mt-2 flex w-full items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-left text-xs text-amber-200">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
              <span className="leading-snug">{combinedError}</span>
            </div>
            <button
              type="button"
              onClick={onStartListening}
              className="shrink-0 rounded-lg bg-amber-500/25 px-2.5 py-1.5 text-[11px] font-semibold text-amber-100 hover:bg-amber-500/35 whitespace-nowrap"
            >
              Retry Mic
            </button>
          </div>
        )}

        <div className="mt-3 min-h-[84px] w-full rounded-2xl border border-slate-800/80 bg-slate-900/55 p-4 backdrop-blur-md">
          {liveTranscript && (
            <p className="text-xs text-cyan-300 mb-1.5">You: {liveTranscript}</p>
          )}
          <p className="text-sm leading-relaxed text-slate-200">
            {saraReplyText ||
              `Hi ${settings.userName}, Sara keeps one continuous microphone session open across listening and speaking until you tap Stop Listening.`}
          </p>
        </div>

        <form onSubmit={handleManualSend} className="mt-3 flex w-full gap-2">
          <input
            type="text"
            value={fallbackInput}
            onChange={(e) => setFallbackInput(e.target.value)}
            placeholder="Or type in Hindi / English..."
            className="min-h-[42px] flex-1 rounded-xl border border-slate-800 bg-slate-900/70 px-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
          />
          <button
            type="submit"
            className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-slate-800 px-4 text-xs font-semibold text-cyan-300 hover:bg-slate-700 transition-colors whitespace-nowrap"
          >
            <Send className="h-3.5 w-3.5" />
            Send
          </button>
        </form>
      </div>

      {/* Explicit Session Controls: Start Listening / Pause / Resume / Stop Listening / Mute / Interrupt / End */}
      <div className="mx-auto flex w-full max-w-2xl flex-wrap items-center justify-center gap-2.5 pb-safe pt-2">
        {!captureActive ? (
          <button
            type="button"
            onClick={onStartListening}
            className="flex min-h-[48px] items-center gap-2 rounded-2xl bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap"
          >
            <Mic className="h-4 w-4" />
            Start Listening
          </button>
        ) : (
          <>
            {isSpeechDetected && (
              <button
                type="button"
                onClick={onFinishSpeaking}
                className="flex min-h-[48px] items-center gap-2 rounded-2xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition-colors whitespace-nowrap"
              >
                <Check className="h-4 w-4" />
                Send Voice
              </button>
            )}

            {isPaused ? (
              <button
                type="button"
                onClick={onResumeListening}
                className="flex min-h-[48px] items-center gap-2 rounded-2xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap"
              >
                <Play className="h-4 w-4" />
                Resume
              </button>
            ) : (
              <button
                type="button"
                onClick={onPauseListening}
                className="flex min-h-[48px] items-center gap-2 rounded-2xl border border-amber-400/50 bg-amber-500/15 px-4 py-2.5 text-sm font-semibold text-amber-200 hover:bg-amber-500/25 transition-colors whitespace-nowrap"
              >
                <Pause className="h-4 w-4" />
                Pause
              </button>
            )}

            <button
              type="button"
              onClick={onStopListening}
              className="flex min-h-[48px] items-center gap-2 rounded-2xl border border-rose-500/60 bg-rose-600/25 px-4 py-2.5 text-sm font-semibold text-rose-100 hover:bg-rose-600/40 transition-colors whitespace-nowrap"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              Stop Listening
            </button>
          </>
        )}

        <button
          type="button"
          onClick={onToggleMute}
          className={`flex min-h-[48px] items-center gap-2 rounded-2xl border px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
            isMuted
              ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
              : 'border-slate-800 bg-slate-900 text-slate-200 hover:bg-slate-800'
          }`}
        >
          {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          {isMuted ? 'Unmute' : 'Mute Voice'}
        </button>

        {settings.liveInterruptSpeaking && (
          <button
            type="button"
            onClick={onInterruptSara}
            disabled={orbState !== 'speaking' && orbState !== 'thinking'}
            className="flex min-h-[48px] items-center gap-2 rounded-2xl border border-violet-500/40 bg-violet-500/15 px-4 py-2.5 text-sm font-medium text-violet-200 hover:bg-violet-500/25 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <Hand className="h-4 w-4" />
            Interrupt
          </button>
        )}

        <button
          type="button"
          onClick={onEndConversation}
          className="flex min-h-[48px] items-center gap-2 rounded-2xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-500 transition-colors whitespace-nowrap"
        >
          <PhoneOff className="h-4 w-4" />
          End
        </button>
      </div>
    </div>
  );
};

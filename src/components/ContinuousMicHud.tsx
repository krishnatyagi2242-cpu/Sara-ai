import React from 'react';
import { Mic, MicOff, Pause, Play, ShieldAlert, Square } from 'lucide-react';
import { ContinuousMicSnapshot } from '../types/sara';

interface ContinuousMicHudProps {
  snapshot: ContinuousMicSnapshot;
  compact?: boolean;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onRetry?: () => void;
}

export const ContinuousMicHud: React.FC<ContinuousMicHudProps> = ({
  snapshot,
  compact = false,
  onPause,
  onResume,
  onStop,
  onRetry,
}) => {
  if (!snapshot.captureActive && snapshot.state !== 'error') {
    return null;
  }

  const isPaused = snapshot.paused || snapshot.state === 'paused';
  const isError = snapshot.state === 'error';
  const isShielded = snapshot.ttsShielded || snapshot.state === 'shielded-speaking';
  const isProcessing = snapshot.state === 'processing';
  const isSpeech = snapshot.speechDetected || snapshot.state === 'speech-detected';

  const statusText = isError
    ? snapshot.error || 'Microphone capture stopped unexpectedly.'
    : isPaused
      ? 'Mic Paused (Session Alive)'
      : isShielded
        ? 'Mic ON · Echo-Shielded while Sara Speaks'
        : isProcessing
          ? 'Mic ON · Processing Command'
          : isSpeech
            ? 'Mic ON · Detecting Speech'
            : 'Mic ON · Continuous Listening';

  const barMultipliers = [0.45, 0.72, 1.0, 0.85, 0.58, 0.92, 0.65, 0.42];
  const level = Math.max(0.08, snapshot.audioLevel);

  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-2xl border px-3.5 py-2.5 backdrop-blur-md transition-colors ${
        isError
          ? 'border-rose-500/50 bg-rose-950/85 text-rose-100'
          : isPaused
            ? 'border-amber-500/45 bg-amber-950/80 text-amber-100'
            : 'border-cyan-500/45 bg-slate-950/90 text-cyan-100 shadow-[0_0_24px_-10px_rgba(6,182,212,0.5)]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
              isError
                ? 'border-rose-400/50 bg-rose-500/20 text-rose-300'
                : isPaused
                  ? 'border-amber-400/50 bg-amber-500/20 text-amber-300'
                  : 'border-cyan-400/50 bg-cyan-500/20 text-cyan-300'
            }`}
          >
            {isError ? (
              <ShieldAlert className="h-4 w-4" />
            ) : isPaused ? (
              <MicOff className="h-4 w-4" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold truncate">
              <span>{statusText}</span>
            </div>
            {!compact && !isError && (
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-300/80 font-mono-tech">
                <span>
                  {snapshot.transport === 'android-audiorecord-fg'
                    ? 'Android AudioRecord Service'
                    : 'Persistent PCM Stream'}
                </span>
                {snapshot.aecEnabled && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>AEC On</span>
                  </>
                )}
                {snapshot.nsEnabled && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Noise Suppressor</span>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Live Audio Level Bars */}
          {!isError && (
            <div className="flex h-6 items-center gap-0.5 px-1" aria-hidden="true">
              {barMultipliers.map((mult, idx) => {
                const hPct = isPaused
                  ? 18
                  : isShielded
                    ? 24 + (idx % 2) * 10
                    : Math.min(100, Math.max(18, Math.round(level * mult * 100)));
                return (
                  <span
                    key={idx}
                    className={`w-1 rounded-full transition-all duration-75 ${
                      isPaused
                        ? 'bg-amber-400/50'
                        : isShielded
                          ? 'bg-violet-400/75'
                          : isSpeech
                            ? 'bg-emerald-400'
                            : 'bg-cyan-400'
                    }`}
                    style={{ height: `${hPct}%` }}
                  />
                );
              })}
            </div>
          )}

          {isError && onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-cyan-500 px-3 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap"
            >
              <Mic className="h-3.5 w-3.5" />
              Retry Mic
            </button>
          ) : isPaused ? (
            <button
              type="button"
              onClick={onResume}
              className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-cyan-500 px-3 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" />
              Resume
            </button>
          ) : (
            <button
              type="button"
              onClick={onPause}
              className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 transition-colors whitespace-nowrap"
            >
              <Pause className="h-3.5 w-3.5" />
              Pause
            </button>
          )}

          <button
            type="button"
            onClick={onStop}
            className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-500 transition-colors whitespace-nowrap"
          >
            <Square className="h-3 w-3 fill-current" />
            Stop Listening
          </button>
        </div>
      </div>
    </div>
  );
};

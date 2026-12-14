import { LanguagePreference } from '../types/sara';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export interface WakeWordOptions {
  language: LanguagePreference;
  sensitivity: number;
  batterySaver: boolean;
  onWakeDetected: (trailingCommand: string) => void;
  onStatusChange?: (status: 'active' | 'standby' | 'paused' | 'unsupported' | 'error', detail?: string) => void;
}

const WAKE_PHRASE_PATTERNS: RegExp[] = [
  /\bhey\s+sara\b/i,
  /\bhey\s+sarah\b/i,
  /\bhi\s+sara\b/i,
  /\bok\s+sara\b/i,
  /हे\s*सारा/,
  /हाय\s*सारा/,
  /सुनो\s*सारा/,
  /सारा\s*सुनो/,
];

export function playWakeAckChime(): void {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(990, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.24);
  } catch {
    // ignore audio block
  }
}

class WakeWordEngine {
  private recognition: SpeechRecognitionLike | null = null;
  private active = false;
  private paused = false;
  private restartTimer: number | null = null;
  private lastTriggerAt = 0;
  private options: WakeWordOptions | null = null;

  public isSupported(): boolean {
    return Boolean(getSpeechRecognitionCtor());
  }

  public isRunning(): boolean {
    return this.active && !this.paused;
  }

  public start(opts: WakeWordOptions): boolean {
    this.options = opts;
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      opts.onStatusChange?.(
        'unsupported',
        'Continuous browser SpeechRecognition is unavailable here; tap Test Wake Word or use the Live Orb.',
      );
      return false;
    }

    this.active = true;
    this.paused = false;
    this.launchRecognizer(Ctor);
    return true;
  }

  private launchRecognizer(Ctor: SpeechRecognitionCtor): void {
    if (!this.active || this.paused || !this.options) return;
    if (this.restartTimer !== null) {
      window.clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    try {
      this.recognition?.abort();
    } catch {
      // ignore
    }

    const rec = new Ctor();
    this.recognition = rec;
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = this.options.language === 'hi' ? 'hi-IN' : 'en-IN';

    rec.onresult = (event) => {
      if (!this.active || this.paused || !this.options) return;
      const now = Date.now();
      if (now - this.lastTriggerAt < 2500) return;

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = (res[0]?.transcript || '').trim();
        const confidence = typeof res[0]?.confidence === 'number' ? res[0].confidence : 0.9;
        const minConfidence = Math.max(0.2, 1.0 - this.options.sensitivity * 0.75);

        if (!transcript) continue;
        for (const regex of WAKE_PHRASE_PATTERNS) {
          const match = transcript.match(regex);
          if (match && (confidence === 0 || confidence >= minConfidence || !res.isFinal)) {
            this.lastTriggerAt = now;
            const afterWake = transcript
              .slice((match.index ?? 0) + match[0].length)
              .replace(/^[,.\s!?]+/, '')
              .trim();
            playWakeAckChime();
            this.pause();
            this.options.onWakeDetected(afterWake);
            return;
          }
        }
      }
    };

    rec.onerror = (ev) => {
      if (!this.active || this.paused || !this.options) return;
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        this.active = false;
        this.options.onStatusChange?.('error', 'Microphone permission denied for Hey Sara.');
        return;
      }
    };

    rec.onend = () => {
      if (!this.active || this.paused || !this.options) return;
      const delay = this.options.batterySaver ? 750 : 280;
      this.restartTimer = window.setTimeout(() => {
        const NextCtor = getSpeechRecognitionCtor();
        if (NextCtor && this.active && !this.paused) {
          this.launchRecognizer(NextCtor);
        }
      }, delay);
    };

    try {
      rec.start();
      this.options.onStatusChange?.('active', 'Listening locally for "Hey Sara"');
    } catch {
      this.options.onStatusChange?.('standby', 'Waiting for microphone availability');
    }
  }

  public pause(): void {
    this.paused = true;
    if (this.restartTimer !== null) {
      window.clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    try {
      this.recognition?.abort();
    } catch {
      // ignore
    }
    this.recognition = null;
    if (this.active) {
      this.options?.onStatusChange?.('paused', 'Paused while active conversation runs');
    }
  }

  public resume(): void {
    if (!this.active || !this.options) return;
    this.paused = false;
    const Ctor = getSpeechRecognitionCtor();
    if (Ctor) {
      this.launchRecognizer(Ctor);
    }
  }

  public stop(): void {
    this.active = false;
    this.paused = false;
    if (this.restartTimer !== null) {
      window.clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    try {
      this.recognition?.abort();
    } catch {
      // ignore
    }
    this.recognition = null;
    this.options?.onStatusChange?.('standby', 'Hey Sara standby');
  }

  public simulateWakePhrase(command = ''): void {
    playWakeAckChime();
    this.options?.onWakeDetected(command);
  }
}

export const wakeWordEngine = new WakeWordEngine();

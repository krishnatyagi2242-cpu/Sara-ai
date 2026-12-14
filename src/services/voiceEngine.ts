import {
  ContinuousMicSnapshot,
  ContinuousMicState,
  LanguagePreference,
  TtsProviderId,
} from '../types/sara';
import { fetchTtsAudio, transcribeAudioClip } from './api';
import {
  addNativeMicEventListener,
  isNativeAndroid,
  NativeMicEventPayload,
  pauseNativeContinuousMic,
  resumeNativeContinuousMic,
  setNativeTtsShield,
  startNativeContinuousMic,
  stopNativeContinuousMic,
} from './capacitorBridge';

type SpeechRecognitionCtor = new () => {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((event: { error: string; message?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

interface SpeechRecognitionResultEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: { transcript: string };
    };
  };
}

export type VoiceCaptureMode = 'continuous-native' | 'continuous-pcm' | 'speech-recognition' | 'gemini-mic';

export interface StartListeningOptions {
  language: LanguagePreference;
  continuous?: boolean;
  onInterim?: (text: string) => void;
  onFinal: (text: string) => void;
  onError?: (err: string) => void;
  onEnd?: (meta?: { hadResult: boolean; reason?: string }) => void;
  onModeChange?: (mode: VoiceCaptureMode) => void;
  onProcessingVoice?: () => void;
}

export interface ContinuousSessionOptions {
  language: LanguagePreference;
  onCommand: (text: string) => void | Promise<void>;
  onInterim?: (text: string) => void;
  onError?: (err: string) => void;
  onStateChange?: (snapshot: ContinuousMicSnapshot) => void;
}

export interface VoiceTestHooks {
  openStream?: () => Promise<MediaStream>;
  createAudioContext?: () => AudioContext | null;
  transcribe?: (opts: {
    audioBase64: string;
    mimeType: string;
    language: LanguagePreference;
    signal?: AbortSignal;
  }) => Promise<string>;
  speak?: (opts: { text: string; language: LanguagePreference }) => Promise<void>;
}

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(): boolean {
  return Boolean(getSpeechRecognitionCtor()) || typeof MediaRecorder !== 'undefined';
}

function pickSupportedRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return 'audio/webm';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to encode audio recording.'));
    reader.readAsDataURL(blob);
  });
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Encodes continuous Float32 mono PCM frames into a WAV Base64 utterance chunk
 * without closing or recreating the live microphone stream.
 */
export function encodeWavBase64FromFloat32(frames: Float32Array[], sampleRate: number): string {
  let totalSamples = 0;
  for (const f of frames) totalSamples += f.length;

  const buffer = new ArrayBuffer(44 + totalSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + totalSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, totalSamples * 2, true);

  let offset = 44;
  for (const f of frames) {
    for (let i = 0; i < f.length; i++) {
      const clamped = Math.max(-1, Math.min(1, f[i]));
      view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
      offset += 2;
    }
  }

  return uint8ToBase64(new Uint8Array(buffer));
}

export function pickFemaleBrowserVoice(language: LanguagePreference): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const targetLangPrefix = language === 'hi' ? 'hi' : 'en';
  const femaleHints = [
    'samantha',
    'victoria',
    'karen',
    'moira',
    'tessa',
    'veena',
    'lekha',
    'aria',
    'jenny',
    'sara',
    'zira',
    'heera',
    'kalpana',
    'swara',
    'google हिन्दी',
    'google us english',
    'google uk english female',
    'female',
  ];

  const langVoices = voices.filter((v) => v.lang.toLowerCase().startsWith(targetLangPrefix));
  const pool = langVoices.length ? langVoices : voices;

  const preferred = pool.find((v) =>
    femaleHints.some((hint) => v.name.toLowerCase().includes(hint)),
  );
  return preferred || pool[0] || null;
}

export class SaraVoiceController {
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private pcmProcessor: ScriptProcessorNode | null = null;
  private silentSinkGain: GainNode | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private vadTimer: number | null = null;
  private transcribeAbortController: AbortController | null = null;
  private currentAudio: HTMLAudioElement | null = null;
  private playerAudio: HTMLAudioElement | null = null;
  private audioUnlocked = false;
  private currentObjectUrl: string | null = null;
  private ttsAbortController: AbortController | null = null;
  private recognition: InstanceType<SpeechRecognitionCtor> | null = null;

  private activeMode: VoiceCaptureMode = 'continuous-pcm';
  private preferGeminiMic = false;
  private manualStopRequested = false;
  private commitRequested = false;
  private listenSessionId = 0;

  // Echo prevention state: prevents Sara from listening to her own TTS voice
  private isSpeaking = false;
  private cooldownUntil = 0;

  // Persistent Continuous Microphone Session State (Part A)
  private continuousOptions: ContinuousSessionOptions | null = null;
  private continuousSubscribers = new Set<(snapshot: ContinuousMicSnapshot) => void>();
  private nativeListenerHandle: { remove: () => Promise<void> } | null = null;
  private continuousSnapshot: ContinuousMicSnapshot = {
    state: 'inactive',
    captureActive: false,
    paused: false,
    ttsShielded: false,
    audioLevel: 0,
    speechDetected: false,
    sessionId: null,
    audioRecordSessionId: null,
    captureCreationCount: 0,
    commandsProcessed: 0,
    transport: isNativeAndroid() ? 'android-audiorecord-fg' : 'web-continuous-pcm',
    aecEnabled: false,
    nsEnabled: false,
    error: null,
  };

  // Continuous PCM VAD accumulator (stays live across turns without closing micStream)
  private vadSpeechActive = false;
  private vadSpeechStartedAt = 0;
  private vadLastSpeechAt = 0;
  private vadNoiseFloor = 0.012;
  private vadPreRoll: Float32Array[] = [];
  private vadSpeechFrames: Float32Array[] = [];
  private vadLastLevelEmitAt = 0;
  private utteranceQueue: Promise<void> = Promise.resolve();
  private testHooks: VoiceTestHooks = {};

  public setTestHooks(hooks: VoiceTestHooks): void {
    this.testHooks = hooks;
  }

  public getContinuousSnapshot(): ContinuousMicSnapshot {
    return { ...this.continuousSnapshot };
  }

  public subscribeContinuousState(
    cb: (snapshot: ContinuousMicSnapshot) => void,
  ): () => void {
    this.continuousSubscribers.add(cb);
    cb(this.getContinuousSnapshot());
    return () => {
      this.continuousSubscribers.delete(cb);
    };
  }

  private updateSnapshot(partial: Partial<ContinuousMicSnapshot>): void {
    this.continuousSnapshot = { ...this.continuousSnapshot, ...partial };
    const copy = this.getContinuousSnapshot();
    this.continuousOptions?.onStateChange?.(copy);
    this.continuousSubscribers.forEach((cb) => cb(copy));
  }

  private getOrCreateAudioContext(): AudioContext | null {
    if (!this.audioCtx && this.testHooks.createAudioContext) {
      this.audioCtx = this.testHooks.createAudioContext();
      if (this.audioCtx) {
        try {
          this.analyser = this.audioCtx.createAnalyser();
          this.analyser.fftSize = 128;
          this.analyser.smoothingTimeConstant = 0.78;
        } catch {
          this.analyser = null;
        }
      }
    }
    if (typeof window === 'undefined') return this.audioCtx;
    if (!this.audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        this.audioCtx = new Ctx();
        this.analyser = this.audioCtx.createAnalyser();
        this.analyser.fftSize = 128;
        this.analyser.smoothingTimeConstant = 0.78;
      }
    }
    if (this.audioCtx?.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  // Must be called synchronously inside a user tap/click handler so browser autoplay & audio work reliably
  public unlockAudio(): void {
    try {
      const ctx = this.getOrCreateAudioContext();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume();
      }
      if (ctx && ctx.state === 'running') {
        const buffer = ctx.createBuffer(1, 1, 22050);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start(0);
      }
    } catch {
      // ignore
    }

    if (typeof window !== 'undefined') {
      if (!this.playerAudio) {
        this.playerAudio = new Audio();
        this.playerAudio.setAttribute('playsinline', 'true');
        this.playerAudio.preload = 'auto';
      }
      if (!this.audioUnlocked && !this.isSpeaking) {
        try {
          this.playerAudio.src =
            'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
          this.playerAudio.volume = 0.01;
          const p = this.playerAudio.play();
          if (p) {
            p.then(() => {
              this.audioUnlocked = true;
            }).catch(() => {});
          }
        } catch {
          // ignore
        }
      }
      if ('speechSynthesis' in window) {
        try {
          window.speechSynthesis.getVoices();
        } catch {
          // ignore
        }
      }
    }
  }

  public getActiveListeningMode(): VoiceCaptureMode {
    return this.activeMode;
  }

  public getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser || !this.micStream) return false;
    this.analyser.getByteFrequencyData(target);
    return true;
  }

  public getIsSpeaking(): boolean {
    return this.isSpeaking || Date.now() < this.cooldownUntil;
  }

  private clearContinuousVadBuffer(): void {
    this.vadSpeechActive = false;
    this.vadPreRoll = [];
    this.vadSpeechFrames = [];
  }

  private async processCapturedUtterance(
    audioBase64: string,
    mimeType: string,
    options: ContinuousSessionOptions,
  ): Promise<void> {
    if (!this.continuousSnapshot.captureActive || this.continuousSnapshot.paused) {
      return;
    }

    this.updateSnapshot({
      state: 'processing',
      speechDetected: false,
    });
    options.onInterim?.('Understanding your command...');

    const transcribeFn = this.testHooks.transcribe || transcribeAudioClip;
    try {
      const controller = new AbortController();
      this.transcribeAbortController = controller;
      const transcript = await transcribeFn({
        audioBase64,
        mimeType,
        language: options.language,
        signal: controller.signal,
      });
      this.transcribeAbortController = null;

      if (!this.continuousSnapshot.captureActive || this.continuousSnapshot.paused) {
        return;
      }

      const clean = transcript.trim();
      if (clean) {
        this.updateSnapshot({
          commandsProcessed: this.continuousSnapshot.commandsProcessed + 1,
        });
        options.onInterim?.(clean);
        await options.onCommand(clean);
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      const msg = err instanceof Error ? err.message : 'Unable to transcribe audio chunk.';
      options.onError?.(msg);
    } finally {
      if (
        this.continuousSnapshot.captureActive &&
        !this.continuousSnapshot.paused &&
        !this.continuousSnapshot.ttsShielded &&
        !this.getIsSpeaking()
      ) {
        this.updateSnapshot({
          state: this.vadSpeechActive ? 'speech-detected' : 'listening',
        });
      }
    }
  }

  /**
   * Starts ONE persistent continuous microphone capture session.
   * Never stops/recreates MediaStream or AudioRecord after utterances or Sara TTS.
   */
  public async startContinuousSession(options: ContinuousSessionOptions): Promise<boolean> {
    this.continuousOptions = options;
    this.unlockAudio();

    // If session is already live and unpaused (or paused), keep the SAME capture session!
    if (this.continuousSnapshot.captureActive) {
      if (this.continuousSnapshot.paused) {
        return this.resumeContinuousSession();
      }
      return true;
    }

    this.stopListening();
    this.clearContinuousVadBuffer();

    // Path 1: Native Android Foreground Microphone Service + AudioRecord
    if (isNativeAndroid()) {
      this.activeMode = 'continuous-native';
      if (this.nativeListenerHandle) {
        await this.nativeListenerHandle.remove().catch(() => {});
        this.nativeListenerHandle = null;
      }

      this.nativeListenerHandle = await addNativeMicEventListener((evt: NativeMicEventPayload) => {
        if (evt.type === 'level') {
          this.updateSnapshot({
            audioLevel: typeof evt.level === 'number' ? evt.level : 0,
            speechDetected: Boolean(evt.speechDetected),
          });
          return;
        }
        if (evt.type === 'state') {
          const st = (evt.state || 'listening') as ContinuousMicState;
          const mapped: ContinuousMicState =
            evt.state === 'shielded' ? 'shielded-speaking' : st;
          this.updateSnapshot({
            state: mapped,
            captureActive: mapped !== 'inactive' && mapped !== 'error',
            paused: mapped === 'paused',
            ttsShielded: mapped === 'shielded-speaking',
            sessionId: evt.sessionId ?? this.continuousSnapshot.sessionId,
            audioRecordSessionId:
              typeof evt.audioSessionId === 'number'
                ? evt.audioSessionId
                : this.continuousSnapshot.audioRecordSessionId,
            captureCreationCount:
              typeof evt.createCount === 'number'
                ? evt.createCount
                : this.continuousSnapshot.captureCreationCount,
            aecEnabled: Boolean(evt.aecEnabled),
            nsEnabled: Boolean(evt.nsEnabled),
            error: mapped === 'error' ? evt.detail || 'Microphone interrupted.' : null,
          });
          return;
        }
        if (evt.type === 'utterance' && evt.wavBase64 && this.continuousOptions) {
          const activeOpts = this.continuousOptions;
          this.utteranceQueue = this.utteranceQueue.then(() =>
            this.processCapturedUtterance(evt.wavBase64!, evt.mimeType || 'audio/wav', activeOpts),
          );
          return;
        }
        if (evt.type === 'error') {
          const msg = evt.message || 'Android AudioRecord session interrupted.';
          this.updateSnapshot({
            state: 'error',
            captureActive: false,
            error: msg,
          });
          this.continuousOptions?.onError?.(msg);
        }
      });

      try {
        const diag = await startNativeContinuousMic();
        this.updateSnapshot({
          state: diag.paused ? 'paused' : diag.ttsShielded ? 'shielded-speaking' : 'listening',
          captureActive: true,
          paused: diag.paused,
          ttsShielded: diag.ttsShielded,
          sessionId: diag.sessionId || `and-mic-${Date.now()}`,
          audioRecordSessionId: diag.audioSessionId || null,
          captureCreationCount: diag.createCount || this.continuousSnapshot.captureCreationCount + 1,
          transport: 'android-audiorecord-fg',
          aecEnabled: diag.aecEnabled,
          nsEnabled: diag.nsEnabled,
          error: null,
        });
        return true;
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Unable to start Android continuous microphone service.';
        this.updateSnapshot({
          state: 'error',
          captureActive: false,
          error: msg,
        });
        options.onError?.(msg);
        return false;
      }
    }

    // Path 2: Persistent Web Audio PCM + Adaptive VAD Capture (single MediaStream for entire session)
    this.activeMode = 'continuous-pcm';
    if (!this.testHooks.openStream && (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia)) {
      const msg = 'Microphone capture is not supported in this browser.';
      this.updateSnapshot({ state: 'error', captureActive: false, error: msg });
      options.onError?.(msg);
      return false;
    }

    let stream: MediaStream;
    try {
      stream = this.testHooks.openStream
        ? await this.testHooks.openStream()
        : await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      const msg =
        name === 'NotAllowedError' || name === 'PermissionDeniedError'
          ? 'Microphone permission denied. Please allow microphone access in browser or Android settings.'
          : 'Unable to access device microphone.';
      this.updateSnapshot({ state: 'error', captureActive: false, error: msg });
      options.onError?.(msg);
      return false;
    }

    const track = stream.getAudioTracks()[0];
    const settings = track?.getSettings?.() || {};
    const nextCreationCount = this.continuousSnapshot.captureCreationCount + 1;
    const sessionId = `web-mic-${Date.now()}`;

    this.micStream = stream;

    // Detect unexpected OS/hardware mic termination transparently (never fake a lit icon!)
    if (track) {
      track.onended = () => {
        if (this.continuousSnapshot.captureActive) {
          this.teardownWebContinuousAudio();
          const errMsg = 'Microphone capture was stopped by the browser or operating system.';
          this.updateSnapshot({
            state: 'error',
            captureActive: false,
            audioLevel: 0,
            speechDetected: false,
            error: errMsg,
          });
          this.continuousOptions?.onError?.(errMsg);
        }
      };
    }

    const ctx = this.getOrCreateAudioContext();
    if (!ctx) {
      stream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
      const msg = 'Web AudioContext unavailable on this device.';
      this.updateSnapshot({ state: 'error', captureActive: false, error: msg });
      options.onError?.(msg);
      return false;
    }

    try {
      this.micSource = ctx.createMediaStreamSource(stream);
      if (this.analyser) {
        this.micSource.connect(this.analyser);
      }

      const processor = ctx.createScriptProcessor(2048, 1, 1);
      const silentSink = ctx.createGain();
      silentSink.gain.value = 0;

      processor.onaudioprocess = (event) => {
        if (!this.continuousSnapshot.captureActive) return;

        const now = Date.now();
        const pausedNow = this.continuousSnapshot.paused;
        const shieldedNow = this.getIsSpeaking() || this.continuousSnapshot.ttsShielded;

        // Gate frames quietly during Pause or Sara TTS without closing MediaStream or AudioContext!
        if (pausedNow || shieldedNow) {
          if (this.vadSpeechActive) {
            this.clearContinuousVadBuffer();
          }
          if (now - this.vadLastLevelEmitAt >= 90) {
            this.vadLastLevelEmitAt = now;
            this.updateSnapshot({ audioLevel: 0, speechDetected: false });
          }
          return;
        }

        const input = event.inputBuffer.getChannelData(0);
        const frameCopy = new Float32Array(input.length);
        frameCopy.set(input);

        let sumSq = 0;
        for (let i = 0; i < frameCopy.length; i++) {
          sumSq += frameCopy[i] * frameCopy[i];
        }
        const rms = Math.sqrt(sumSq / frameCopy.length);
        const uiLevel = Math.max(0, Math.min(1, rms * 6.2));
        const threshold = Math.max(0.015, Math.min(0.055, this.vadNoiseFloor * 2.3));
        const isSpeech = rms > threshold;

        if (!this.vadSpeechActive) {
          this.vadNoiseFloor = this.vadNoiseFloor * 0.95 + Math.min(rms, 0.025) * 0.05;
          if (this.vadPreRoll.length >= 6) {
            this.vadPreRoll.shift();
          }
          this.vadPreRoll.push(frameCopy);

          if (isSpeech) {
            this.vadSpeechActive = true;
            this.vadSpeechStartedAt = now;
            this.vadLastSpeechAt = now;
            this.vadSpeechFrames = [...this.vadPreRoll];
            this.vadPreRoll = [];
            this.updateSnapshot({
              state: 'speech-detected',
              speechDetected: true,
              audioLevel: uiLevel,
            });
            this.continuousOptions?.onInterim?.('Listening to your voice...');
          }
        } else {
          this.vadSpeechFrames.push(frameCopy);
          if (isSpeech) {
            this.vadLastSpeechAt = now;
          }
          const silenceElapsed = now - this.vadLastSpeechAt;
          const totalElapsed = now - this.vadSpeechStartedAt;

          if (silenceElapsed >= 1350 || totalElapsed >= 18000) {
            this.flushContinuousWebUtterance(ctx.sampleRate);
          }
        }

        if (now - this.vadLastLevelEmitAt >= 65) {
          this.vadLastLevelEmitAt = now;
          this.updateSnapshot({
            audioLevel: uiLevel,
            speechDetected: this.vadSpeechActive,
          });
        }
      };

      this.micSource.connect(processor);
      processor.connect(silentSink);
      silentSink.connect(ctx.destination);
      this.pcmProcessor = processor;
      this.silentSinkGain = silentSink;
    } catch (err) {
      this.teardownWebContinuousAudio();
      const msg = err instanceof Error ? err.message : 'Unable to start audio capture graph.';
      this.updateSnapshot({ state: 'error', captureActive: false, error: msg });
      options.onError?.(msg);
      return false;
    }

    this.updateSnapshot({
      state: this.getIsSpeaking() ? 'shielded-speaking' : 'listening',
      captureActive: true,
      paused: false,
      ttsShielded: this.getIsSpeaking(),
      audioLevel: 0,
      speechDetected: false,
      sessionId,
      audioRecordSessionId: null,
      captureCreationCount: nextCreationCount,
      transport: 'web-continuous-pcm',
      aecEnabled: settings.echoCancellation !== false,
      nsEnabled: settings.noiseSuppression !== false,
      error: null,
    });
    return true;
  }

  private flushContinuousWebUtterance(sampleRate: number): void {
    const frames = this.vadSpeechFrames;
    this.vadSpeechActive = false;
    this.vadSpeechFrames = [];
    this.vadPreRoll = [];

    if (!frames.length || !this.continuousOptions) return;

    const wavBase64 = encodeWavBase64FromFloat32(frames, sampleRate);
    const activeOpts = this.continuousOptions;
    this.utteranceQueue = this.utteranceQueue.then(() =>
      this.processCapturedUtterance(wavBase64, 'audio/wav', activeOpts),
    );
  }

  /**
   * Commits any speech collected so far immediately without ending the continuous session.
   */
  public commitContinuousUtterance(): void {
    if (!this.continuousSnapshot.captureActive || this.continuousSnapshot.paused) return;
    if (this.activeMode === 'continuous-pcm' && this.vadSpeechFrames.length > 0 && this.audioCtx) {
      this.flushContinuousWebUtterance(this.audioCtx.sampleRate);
    }
  }

  /**
   * Pauses command recognition while keeping the underlying AudioRecord / MediaStream alive.
   */
  public async pauseContinuousSession(): Promise<void> {
    if (!this.continuousSnapshot.captureActive) return;
    this.clearContinuousVadBuffer();
    if (isNativeAndroid()) {
      await pauseNativeContinuousMic().catch(() => {});
    }
    this.updateSnapshot({
      state: 'paused',
      paused: true,
      audioLevel: 0,
      speechDetected: false,
    });
  }

  /**
   * Resumes speech detection on the exact same continuous capture session.
   */
  public async resumeContinuousSession(): Promise<boolean> {
    if (!this.continuousSnapshot.captureActive) {
      if (this.continuousOptions) {
        return this.startContinuousSession(this.continuousOptions);
      }
      return false;
    }
    if (isNativeAndroid()) {
      await resumeNativeContinuousMic().catch(() => {});
    }
    this.updateSnapshot({
      state: this.getIsSpeaking() ? 'shielded-speaking' : 'listening',
      paused: false,
    });
    return true;
  }

  /**
   * Explicit Stop Listening: the ONLY action that stops AudioRecord / releases MediaStream.
   */
  public async stopContinuousSession(): Promise<void> {
    this.transcribeAbortController?.abort();
    this.transcribeAbortController = null;
    this.clearContinuousVadBuffer();

    if (isNativeAndroid()) {
      await stopNativeContinuousMic().catch(() => {});
      if (this.nativeListenerHandle) {
        await this.nativeListenerHandle.remove().catch(() => {});
        this.nativeListenerHandle = null;
      }
    }

    this.teardownWebContinuousAudio();
    this.continuousOptions = null;

    this.updateSnapshot({
      state: 'inactive',
      captureActive: false,
      paused: false,
      ttsShielded: false,
      audioLevel: 0,
      speechDetected: false,
      sessionId: null,
      audioRecordSessionId: null,
      error: null,
    });
  }

  private teardownWebContinuousAudio(): void {
    try {
      if (this.pcmProcessor) {
        this.pcmProcessor.onaudioprocess = null;
        this.pcmProcessor.disconnect();
        this.pcmProcessor = null;
      }
      this.silentSinkGain?.disconnect();
      this.silentSinkGain = null;
      this.micSource?.disconnect();
      this.micSource = null;
      this.micStream?.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      this.micStream = null;
    } catch {
      // ignore
    }
  }

  private stopMediaCaptureResources(): void {
    if (this.vadTimer !== null) {
      window.clearInterval(this.vadTimer);
      this.vadTimer = null;
    }
    if (this.mediaRecorder) {
      try {
        if (this.mediaRecorder.state !== 'inactive') {
          this.mediaRecorder.stop();
        }
      } catch {
        // ignore
      }
      this.mediaRecorder = null;
    }
    this.teardownWebContinuousAudio();
  }

  public stopSpeaking(): void {
    this.ttsAbortController?.abort();
    this.ttsAbortController = null;

    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.removeAttribute('src');
        this.currentAudio.load();
      } catch {
        // ignore
      }
      this.currentAudio = null;
    }

    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    if (this.isSpeaking) {
      this.isSpeaking = false;
      this.cooldownUntil = Date.now() + 260;
      if (isNativeAndroid() && this.continuousSnapshot.captureActive) {
        void setNativeTtsShield(false).catch(() => {});
      }
      if (this.continuousSnapshot.captureActive) {
        this.updateSnapshot({
          ttsShielded: false,
          state: this.continuousSnapshot.paused ? 'paused' : 'listening',
        });
      }
    }
  }

  public stopListening(): void {
    this.listenSessionId += 1;
    this.manualStopRequested = true;
    this.commitRequested = false;
    this.transcribeAbortController?.abort();
    this.transcribeAbortController = null;
    if (!this.continuousSnapshot.captureActive) {
      this.stopMediaCaptureResources();
    }

    if (this.recognition) {
      try {
        this.recognition.onresult = null;
        this.recognition.onend = null;
        this.recognition.onerror = null;
        this.recognition.stop();
      } catch {
        // ignore
      }
      this.recognition = null;
    }
  }

  // Allows the user to finish current utterance immediately
  public finishCurrentUtterance(): void {
    if (this.continuousSnapshot.captureActive) {
      this.commitContinuousUtterance();
      return;
    }
    if (this.activeMode === 'gemini-mic' && this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      this.commitRequested = true;
      try {
        this.mediaRecorder.stop();
      } catch {
        // ignore
      }
    } else if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // ignore
      }
    }
  }

  private async startGeminiMicListening(
    options: StartListeningOptions,
    sessionId: number,
  ): Promise<boolean> {
    if (this.getIsSpeaking() || sessionId !== this.listenSessionId) return false;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      options.onError?.('Microphone capture is not supported in this browser.');
      return false;
    }

    this.activeMode = 'gemini-mic';
    options.onModeChange?.('gemini-mic');
    this.manualStopRequested = false;
    this.commitRequested = false;

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        options.onError?.(
          'Microphone permission denied. Please allow microphone access in your browser or Android app settings.',
        );
      } else {
        options.onError?.('No usable microphone was found on this device.');
      }
      options.onEnd?.({ hadResult: false, reason: 'mic-error' });
      return false;
    }

    if (this.manualStopRequested || this.getIsSpeaking() || sessionId !== this.listenSessionId) {
      stream.getTracks().forEach((t) => t.stop());
      return false;
    }

    this.micStream = stream;
    const ctx = this.getOrCreateAudioContext();
    if (ctx && this.analyser) {
      try {
        this.micSource = ctx.createMediaStreamSource(stream);
        this.micSource.connect(this.analyser);
      } catch {
        // visual waveform optional
      }
    }

    if (typeof MediaRecorder === 'undefined') {
      this.stopMediaCaptureResources();
      options.onError?.('Audio recording is not supported in this browser.');
      options.onEnd?.({ hadResult: false, reason: 'unsupported' });
      return false;
    }

    const mimeType = pickSupportedRecorderMime();
    let recorder: MediaRecorder;
    try {
      recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    } catch {
      recorder = new MediaRecorder(stream);
    }

    this.mediaRecorder = recorder;
    const chunks: BlobPart[] = [];
    const startedAt = Date.now();
    let speechDetected = false;
    let lastSoundAt = Date.now();
    let noiseSamples = 0;
    let ambientRmsSum = 0;

    recorder.ondataavailable = (evt) => {
      if (evt.data && evt.data.size > 0) {
        chunks.push(evt.data);
      }
    };

    recorder.onstop = async () => {
      if (sessionId !== this.listenSessionId) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      if (this.vadTimer !== null) {
        window.clearInterval(this.vadTimer);
        this.vadTimer = null;
      }
      const recordedMime = recorder.mimeType || mimeType || 'audio/webm';
      this.mediaRecorder = null;
      this.teardownWebContinuousAudio();

      if (this.manualStopRequested && !this.commitRequested) {
        options.onEnd?.({ hadResult: false, reason: 'stopped' });
        return;
      }

      const blob = new Blob(chunks, { type: recordedMime });
      if (blob.size < 1200 || (!speechDetected && !this.commitRequested)) {
        options.onEnd?.({ hadResult: false, reason: 'silence' });
        return;
      }

      try {
        options.onProcessingVoice?.();
        options.onInterim?.('Transcribing your voice...');
        const base64 = await blobToBase64(blob);
        if (sessionId !== this.listenSessionId) return;
        const controller = new AbortController();
        this.transcribeAbortController = controller;
        const transcript = await transcribeAudioClip({
          audioBase64: base64,
          mimeType: recordedMime,
          language: options.language,
          signal: controller.signal,
        });
        this.transcribeAbortController = null;
        if (sessionId !== this.listenSessionId) return;

        if (transcript.trim()) {
          options.onFinal(transcript.trim());
          options.onEnd?.({ hadResult: true, reason: 'transcribed' });
        } else {
          options.onEnd?.({ hadResult: false, reason: 'silence' });
        }
      } catch (err) {
        if (sessionId !== this.listenSessionId) return;
        if (err instanceof Error && err.name === 'AbortError') {
          options.onEnd?.({ hadResult: false, reason: 'aborted' });
          return;
        }
        options.onError?.(
          err instanceof Error ? err.message : 'Unable to transcribe recorded voice.',
        );
        options.onEnd?.({ hadResult: false, reason: 'transcribe-error' });
      }
    };

    const timeDomain = new Float32Array(this.analyser ? this.analyser.fftSize : 128);
    this.vadTimer = window.setInterval(() => {
      if (!this.mediaRecorder || this.mediaRecorder.state !== 'recording') return;
      const now = Date.now();
      const elapsed = now - startedAt;

      if (this.analyser) {
        this.analyser.getFloatTimeDomainData(timeDomain);
        let sumSq = 0;
        for (let i = 0; i < timeDomain.length; i++) {
          sumSq += timeDomain[i] * timeDomain[i];
        }
        const rms = Math.sqrt(sumSq / timeDomain.length);

        if (elapsed < 350) {
          ambientRmsSum += Math.min(rms, 0.014);
          noiseSamples++;
          if (rms > 0.022) {
            if (!speechDetected) {
              speechDetected = true;
              options.onInterim?.('Listening to your voice...');
            }
            lastSoundAt = now;
          }
        } else {
          const baseline = noiseSamples > 0 ? ambientRmsSum / noiseSamples : 0.008;
          const threshold = Math.max(0.015, Math.min(0.045, baseline * 2.2));
          if (rms > threshold) {
            if (!speechDetected) {
              speechDetected = true;
              options.onInterim?.('Listening to your voice...');
            }
            lastSoundAt = now;
          }
        }
      }

      if (speechDetected && now - lastSoundAt > 1600) {
        this.commitRequested = true;
        this.mediaRecorder.stop();
      } else if (!speechDetected && elapsed > 8000) {
        this.mediaRecorder.stop();
      } else if (elapsed > 18000) {
        this.commitRequested = true;
        this.mediaRecorder.stop();
      }
    }, 75);

    recorder.start(250);
    return true;
  }

  public startListening(options: StartListeningOptions): boolean {
    if (this.getIsSpeaking()) {
      return false;
    }

    this.stopListening();
    const sessionId = ++this.listenSessionId;
    this.manualStopRequested = false;
    this.commitRequested = false;

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || this.preferGeminiMic) {
      void this.startGeminiMicListening(options, sessionId);
      return true;
    }

    this.activeMode = 'speech-recognition';
    options.onModeChange?.('speech-recognition');

    const rec = new Ctor();
    rec.continuous = Boolean(options.continuous);
    rec.interimResults = true;
    rec.lang = options.language === 'en' ? 'en-IN' : 'hi-IN';

    const startedAt = Date.now();
    let finalSent = false;
    let lastInterimText = '';
    let fallbackTriggered = false;

    const switchToGeminiFallback = () => {
      if (fallbackTriggered || this.manualStopRequested || sessionId !== this.listenSessionId) return;
      fallbackTriggered = true;
      this.preferGeminiMic = true;
      try {
        rec.onresult = null;
        rec.onend = null;
        rec.onerror = null;
        rec.abort();
      } catch {
        // ignore
      }
      this.recognition = null;
      void this.startGeminiMicListening(options, sessionId);
    };

    rec.onresult = (event) => {
      if (this.getIsSpeaking() || sessionId !== this.listenSessionId) return;

      let interim = '';
      let finalTranscript = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = res[0]?.transcript || '';
        if (res.isFinal) {
          finalTranscript += transcript;
        } else {
          interim += transcript;
        }
      }

      if (interim.trim()) {
        lastInterimText = interim.trim();
        options.onInterim?.(lastInterimText);
      }
      if (finalTranscript.trim()) {
        finalSent = true;
        lastInterimText = '';
        options.onFinal(finalTranscript.trim());
      }
    };

    rec.onerror = (evt) => {
      if (this.manualStopRequested || sessionId !== this.listenSessionId) return;
      const errCode = evt.error || '';

      if (
        errCode === 'network' ||
        errCode === 'service-not-allowed' ||
        errCode === 'audio-capture' ||
        errCode === 'language-not-supported' ||
        errCode === 'not-allowed'
      ) {
        switchToGeminiFallback();
        return;
      }

      if (errCode !== 'aborted' && errCode !== 'no-speech') {
        options.onError?.(`Voice recognition error: ${errCode}`);
      }
    };

    rec.onend = () => {
      if (sessionId !== this.listenSessionId) return;
      this.recognition = null;
      if (fallbackTriggered) return;
      const elapsed = Date.now() - startedAt;

      if (!this.manualStopRequested && !finalSent && lastInterimText.trim()) {
        finalSent = true;
        options.onFinal(lastInterimText.trim());
        options.onEnd?.({ hadResult: true, reason: 'completed' });
        return;
      }

      if (!this.manualStopRequested && !finalSent && elapsed < 650) {
        switchToGeminiFallback();
        return;
      }

      options.onEnd?.({
        hadResult: finalSent,
        reason: this.manualStopRequested ? 'stopped' : finalSent ? 'completed' : 'silence',
      });
    };

    try {
      rec.start();
      this.recognition = rec;
      return true;
    } catch {
      switchToGeminiFallback();
      return true;
    }
  }

  public async speak(options: {
    text: string;
    provider: TtsProviderId;
    voice: string;
    language: LanguagePreference;
    speed: number;
    pitch: number;
    volume?: number;
    muted?: boolean;
    onStart?: () => void;
    onEnd?: () => void;
    onPlaybackBlocked?: () => void;
  }): Promise<void> {
    if (options.muted || !options.text.trim()) {
      options.onEnd?.();
      return;
    }

    this.stopSpeaking();

    // CRITICAL PART A FIX:
    // When a Continuous Microphone Session is active, DO NOT stop or recreate AudioRecord / MediaStream!
    // Instead, activate the TTS echo shield (and pause one-shot SpeechRecognition only if not continuous).
    const inContinuousSession = this.continuousSnapshot.captureActive;
    if (!inContinuousSession) {
      this.stopListening();
    } else {
      this.clearContinuousVadBuffer();
      if (isNativeAndroid()) {
        void setNativeTtsShield(true).catch(() => {});
      }
      this.updateSnapshot({
        ttsShielded: true,
        state: 'shielded-speaking',
        speechDetected: false,
      });
    }

    this.isSpeaking = true;
    options.onStart?.();

    const finishSpeaking = () => {
      this.isSpeaking = false;
      this.cooldownUntil = Date.now() + 260;
      if (inContinuousSession && this.continuousSnapshot.captureActive) {
        if (isNativeAndroid()) {
          void setNativeTtsShield(false).catch(() => {});
        }
        this.updateSnapshot({
          ttsShielded: false,
          state: this.continuousSnapshot.paused ? 'paused' : 'listening',
        });
      }
      options.onEnd?.();
    };

    if (this.testHooks.speak) {
      try {
        await this.testHooks.speak({
          text: options.text,
          language: options.language,
        });
      } finally {
        finishSpeaking();
      }
      return;
    }

    if (options.provider !== 'browser') {
      const controller = new AbortController();
      this.ttsAbortController = controller;
      try {
        const result = await fetchTtsAudio({
          text: options.text,
          provider: options.provider,
          voice: options.voice,
          signal: controller.signal,
        });

        if (controller.signal.aborted) {
          finishSpeaking();
          return;
        }

        if (result?.blob && result.blob.size > 0) {
          const url = URL.createObjectURL(result.blob);
          this.currentObjectUrl = url;
          const audio = this.playerAudio || new Audio();
          this.playerAudio = audio;
          audio.setAttribute('playsinline', 'true');
          audio.preload = 'auto';
          audio.onended = null;
          audio.onerror = null;
          audio.src = url;
          audio.volume = Math.min(1, Math.max(0, options.volume ?? 0.95));
          audio.playbackRate = Math.min(1.5, Math.max(0.75, options.speed));
          this.currentAudio = audio;

          const playbackOutcome = await new Promise<'ok' | 'blocked' | 'error'>((resolve) => {
            let settled = false;
            const settle = (val: 'ok' | 'blocked' | 'error') => {
              if (settled) return;
              settled = true;
              window.clearTimeout(safetyTimer);
              audio.onended = null;
              audio.onerror = null;
              resolve(val);
            };
            const safetyTimer = window.setTimeout(() => settle('ok'), 35000);

            audio.onended = () => settle('ok');
            audio.onerror = () => settle('error');
            audio.play().catch((playErr: unknown) => {
              const errName = playErr instanceof Error ? playErr.name : '';
              if (errName === 'NotAllowedError') {
                settle('blocked');
              } else {
                settle('error');
              }
            });
          });

          if (this.currentObjectUrl === url) {
            URL.revokeObjectURL(url);
            this.currentObjectUrl = null;
          }
          this.currentAudio = null;

          if (playbackOutcome === 'ok' || controller.signal.aborted) {
            finishSpeaking();
            return;
          }
          if (playbackOutcome === 'blocked') {
            options.onPlaybackBlocked?.();
          }
        }
      } catch {
        if (controller.signal.aborted) {
          finishSpeaking();
          return;
        }
      }
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const cleanText = options.text
        .replace(/https?:\/\/\S+/gi, ' ')
        .replace(/\p{Extended_Pictographic}/gu, ' ')
        .replace(/[\u{FE0E}\u{FE0F}\u{200D}]/gu, '')
        .replace(/[*_`#~|<>[\](){}\\^=+/@$%&-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (cleanText) {
        try {
          window.speechSynthesis.cancel();
          window.speechSynthesis.resume();
        } catch {
          // ignore
        }
        const utterance = new SpeechSynthesisUtterance(cleanText);
        const voice = pickFemaleBrowserVoice(options.language);
        if (voice) utterance.voice = voice;
        utterance.lang = options.language === 'en' ? 'en-IN' : 'hi-IN';
        utterance.volume = Math.min(1, Math.max(0, options.volume ?? 0.95));
        utterance.rate = Math.min(1.5, Math.max(0.75, options.speed));
        utterance.pitch = Math.min(1.3, Math.max(0.8, options.pitch));

        await new Promise<void>((resolve) => {
          let settled = false;
          const done = () => {
            if (settled) return;
            settled = true;
            window.clearTimeout(safetyTimer);
            resolve();
          };
          const safetyTimer = window.setTimeout(
            done,
            Math.max(5000, Math.min(28000, cleanText.length * 145)),
          );
          utterance.onend = done;
          utterance.onerror = () => {
            options.onPlaybackBlocked?.();
            done();
          };
          window.speechSynthesis.speak(utterance);
        });
      }
    }

    finishSpeaking();
  }
}

export const voiceEngine = new SaraVoiceController();

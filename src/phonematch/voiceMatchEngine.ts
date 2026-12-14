import { VoiceMatchProfile } from '../types/sara';
import {
  loadEncryptedItem,
  removeEncryptedItem,
  saveEncryptedItem,
} from '../storage/secureStorage';
import { STORAGE_KEYS } from '../services/storage';

const BAND_COUNT = 24;

export interface VoiceSampleResult {
  bands: number[];
  centroidHz: number;
  rmsEnergy: number;
}

export async function captureVoiceSample(durationMs = 2400): Promise<VoiceSampleResult> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Microphone capture is not supported in this browser.');
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    stream.getTracks().forEach((t) => t.stop());
    throw new Error('Web Audio API is unavailable.');
  }

  const ctx = new AudioCtx();
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  analyser.smoothingTimeConstant = 0.6;
  source.connect(analyser);

  const freqBins = new Uint8Array(analyser.frequencyBinCount);
  const accumBands = new Array<number>(BAND_COUNT).fill(0);
  let activeFrames = 0;
  let totalCentroid = 0;
  let totalEnergy = 0;

  const nyquist = ctx.sampleRate / 2;
  const binHz = nyquist / freqBins.length;
  const binsPerBand = Math.max(1, Math.floor(freqBins.length / BAND_COUNT));

  await new Promise<void>((resolve) => {
    const start = Date.now();
    const timer = window.setInterval(() => {
      analyser.getByteFrequencyData(freqBins);

      let frameSum = 0;
      let weightedFreq = 0;
      for (let i = 0; i < freqBins.length; i++) {
        const val = freqBins[i] / 255;
        frameSum += val;
        weightedFreq += val * (i * binHz);
      }

      const avg = frameSum / freqBins.length;
      if (avg > 0.03) {
        activeFrames++;
        totalEnergy += avg;
        totalCentroid += frameSum > 0 ? weightedFreq / frameSum : 0;

        for (let b = 0; b < BAND_COUNT; b++) {
          let bandSum = 0;
          const startBin = b * binsPerBand;
          for (let k = 0; k < binsPerBand; k++) {
            bandSum += freqBins[startBin + k] || 0;
          }
          accumBands[b] += bandSum / (binsPerBand * 255);
        }
      }

      if (Date.now() - start >= durationMs) {
        window.clearInterval(timer);
        resolve();
      }
    }, 60);
  });

  stream.getTracks().forEach((t) => t.stop());
  await ctx.close().catch(() => {});

  if (activeFrames < 3) {
    throw new Error('No clear voice detected. Speak closer to the microphone and try again.');
  }

  const averaged = accumBands.map((v) => v / activeFrames);
  const norm = Math.sqrt(averaged.reduce((acc, v) => acc + v * v, 0)) || 1;
  const normalizedBands = averaged.map((v) => Number((v / norm).toFixed(4)));

  return {
    bands: normalizedBands,
    centroidHz: Math.round(totalCentroid / activeFrames),
    rmsEnergy: Number((totalEnergy / activeFrames).toFixed(4)),
  };
}

export function buildVoiceProfile(
  ownerLabel: string,
  samples: VoiceSampleResult[],
): VoiceMatchProfile {
  const combined = new Array<number>(BAND_COUNT).fill(0);
  let centroidSum = 0;
  for (const s of samples) {
    for (let i = 0; i < BAND_COUNT; i++) {
      combined[i] += s.bands[i] || 0;
    }
    centroidSum += s.centroidHz;
  }
  const avg = combined.map((v) => v / Math.max(1, samples.length));
  const norm = Math.sqrt(avg.reduce((acc, v) => acc + v * v, 0)) || 1;
  return {
    enrolled: true,
    ownerLabel: ownerLabel.trim() || 'Primary User',
    sampleCount: samples.length,
    spectralTemplate: avg.map((v) => Number((v / norm).toFixed(4))),
    centroidHz: Math.round(centroidSum / Math.max(1, samples.length)),
    updatedAt: Date.now(),
  };
}

export function compareVoiceWithProfile(
  sample: VoiceSampleResult,
  profile: VoiceMatchProfile,
): { similarity: number; matched: boolean } {
  if (!profile.enrolled || profile.spectralTemplate.length !== sample.bands.length) {
    return { similarity: 0, matched: false };
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < sample.bands.length; i++) {
    const a = sample.bands[i];
    const b = profile.spectralTemplate[i];
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }
  const cosine = dot / (Math.sqrt(normA) * Math.sqrt(normB) || 1);
  const centroidDiffRatio =
    Math.abs(sample.centroidHz - profile.centroidHz) / Math.max(300, profile.centroidHz);
  const centroidPenalty = Math.min(0.25, centroidDiffRatio * 0.2);
  const score = Math.max(0, Math.min(1, cosine - centroidPenalty));
  const pct = Math.round(score * 100);
  return {
    similarity: pct,
    matched: pct >= 76,
  };
}

export const EMPTY_VOICE_PROFILE: VoiceMatchProfile = {
  enrolled: false,
  ownerLabel: 'Not Enrolled',
  sampleCount: 0,
  spectralTemplate: [],
  centroidHz: 0,
  updatedAt: 0,
};

export async function loadEncryptedVoiceProfile(): Promise<VoiceMatchProfile> {
  return await loadEncryptedItem<VoiceMatchProfile>(
    STORAGE_KEYS.voiceMatchProfile,
    EMPTY_VOICE_PROFILE,
  );
}

export async function saveEncryptedVoiceProfile(profile: VoiceMatchProfile): Promise<void> {
  await saveEncryptedItem(STORAGE_KEYS.voiceMatchProfile, profile);
}

export function deleteEncryptedVoiceProfile(): void {
  removeEncryptedItem(STORAGE_KEYS.voiceMatchProfile);
}

import fs from 'fs';
import path from 'path';
import { getPublicProviderStatuses } from './providerVault';

export type TrackedProvider = 'gemini' | 'groq' | 'elevenlabs' | 'grok';

export interface ProviderTelemetryBucket {
  provider: TrackedProvider;
  requests: number;
  errors: number;
  totalLatencyMs: number;
  avgLatencyMs: number;
  lastStatus: 'ok' | 'error' | 'idle';
  lastRequestAt: number | null;
  available: boolean;
  pricingReliable: boolean;
  estimatedCostUsd: number | null;
  costNote: string;
}

export interface DailyUsagePoint {
  date: string;
  gemini: number;
  groq: number;
  elevenlabs: number;
  errors: number;
}

export interface AnalyticsSnapshot {
  startedAt: number;
  totalRequests: number;
  totalErrors: number;
  providers: Record<TrackedProvider, ProviderTelemetryBucket>;
  daily: DailyUsagePoint[];
}

interface PersistedTelemetryFile {
  startedAt: number;
  providers: Record<
    TrackedProvider,
    {
      requests: number;
      errors: number;
      totalLatencyMs: number;
      lastStatus: 'ok' | 'error' | 'idle';
      lastRequestAt: number | null;
    }
  >;
  daily: Record<string, DailyUsagePoint>;
}

const TELEMETRY_PATH = path.resolve(process.cwd(), 'server', '.usage-telemetry.json');

function emptyFile(): PersistedTelemetryFile {
  return {
    startedAt: Date.now(),
    providers: {
      gemini: { requests: 0, errors: 0, totalLatencyMs: 0, lastStatus: 'idle', lastRequestAt: null },
      groq: { requests: 0, errors: 0, totalLatencyMs: 0, lastStatus: 'idle', lastRequestAt: null },
      elevenlabs: { requests: 0, errors: 0, totalLatencyMs: 0, lastStatus: 'idle', lastRequestAt: null },
      grok: { requests: 0, errors: 0, totalLatencyMs: 0, lastStatus: 'idle', lastRequestAt: null },
    },
    daily: {},
  };
}

let telemetry: PersistedTelemetryFile = loadTelemetry();

function loadTelemetry(): PersistedTelemetryFile {
  try {
    if (!fs.existsSync(TELEMETRY_PATH)) return emptyFile();
    const raw = JSON.parse(fs.readFileSync(TELEMETRY_PATH, 'utf8')) as Partial<PersistedTelemetryFile>;
    const base = emptyFile();
    return {
      startedAt: typeof raw.startedAt === 'number' ? raw.startedAt : base.startedAt,
      providers: {
        gemini: { ...base.providers.gemini, ...raw.providers?.gemini },
        groq: { ...base.providers.groq, ...raw.providers?.groq },
        elevenlabs: { ...base.providers.elevenlabs, ...raw.providers?.elevenlabs },
        grok: { ...base.providers.grok, ...raw.providers?.grok },
      },
      daily: raw.daily && typeof raw.daily === 'object' ? raw.daily : {},
    };
  } catch {
    return emptyFile();
  }
}

function saveTelemetry(): void {
  try {
    fs.mkdirSync(path.dirname(TELEMETRY_PATH), { recursive: true });
    fs.writeFileSync(TELEMETRY_PATH, JSON.stringify(telemetry, null, 2), 'utf8');
  } catch {
    // ignore file system errors in read-only environments
  }
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Records an actual backend API call metric (latency, success/error, date bucket).
 * Never logs message content, prompts, or API credentials.
 */
export function recordApiMetric(
  provider: TrackedProvider,
  latencyMs: number,
  ok: boolean,
): void {
  const bucket = telemetry.providers[provider];
  if (!bucket) return;

  const safeLatency = Math.max(0, Math.round(latencyMs));
  bucket.requests += 1;
  bucket.totalLatencyMs += safeLatency;
  bucket.lastRequestAt = Date.now();
  bucket.lastStatus = ok ? 'ok' : 'error';
  if (!ok) {
    bucket.errors += 1;
  }

  const dayKey = todayIsoDate();
  if (!telemetry.daily[dayKey]) {
    telemetry.daily[dayKey] = {
      date: dayKey,
      gemini: 0,
      groq: 0,
      elevenlabs: 0,
      errors: 0,
    };
  }
  const day = telemetry.daily[dayKey];
  if (provider === 'gemini') day.gemini += 1;
  if (provider === 'groq') day.groq += 1;
  if (provider === 'elevenlabs') day.elevenlabs += 1;
  if (!ok) day.errors += 1;

  // Keep up to 30 recent days
  const keys = Object.keys(telemetry.daily).sort();
  if (keys.length > 30) {
    for (const oldKey of keys.slice(0, keys.length - 30)) {
      delete telemetry.daily[oldKey];
    }
  }

  saveTelemetry();
}

export function resetAnalyticsMetrics(): void {
  telemetry = emptyFile();
  saveTelemetry();
}

export function getAnalyticsSnapshot(availability?: {
  gemini: boolean;
  groq: boolean;
  elevenlabs: boolean;
  grok: boolean;
}): AnalyticsSnapshot {
  const pubStatuses = getPublicProviderStatuses();
  const avail = availability ?? {
    gemini: pubStatuses.gemini.status === 'connected',
    groq: pubStatuses.groq.status === 'connected',
    elevenlabs: pubStatuses.elevenlabs.status === 'connected',
    grok: Boolean(process.env.XAI_API_KEY?.trim()),
  };

  const buildBucket = (provider: TrackedProvider): ProviderTelemetryBucket => {
    const raw = telemetry.providers[provider];
    const avg = raw.requests > 0 ? Math.round(raw.totalLatencyMs / raw.requests) : 0;
    return {
      provider,
      requests: raw.requests,
      errors: raw.errors,
      totalLatencyMs: raw.totalLatencyMs,
      avgLatencyMs: avg,
      lastStatus: raw.lastStatus,
      lastRequestAt: raw.lastRequestAt,
      available: avail[provider],
      // Do not fabricate pricing estimates unless live billing metadata is returned
      pricingReliable: false,
      estimatedCostUsd: null,
      costNote: 'Billing cost not reported by provider API; usage counts and latency are exact.',
    };
  };

  const providers: Record<TrackedProvider, ProviderTelemetryBucket> = {
    gemini: buildBucket('gemini'),
    groq: buildBucket('groq'),
    elevenlabs: buildBucket('elevenlabs'),
    grok: buildBucket('grok'),
  };

  const totalRequests =
    providers.gemini.requests +
    providers.groq.requests +
    providers.elevenlabs.requests +
    providers.grok.requests;
  const totalErrors =
    providers.gemini.errors +
    providers.groq.errors +
    providers.elevenlabs.errors +
    providers.grok.errors;

  const daily = Object.values(telemetry.daily).sort((a, b) => a.date.localeCompare(b.date));

  return {
    startedAt: telemetry.startedAt,
    totalRequests,
    totalErrors,
    providers,
    daily,
  };
}

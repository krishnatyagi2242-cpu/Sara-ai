import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export type ManagedProviderId = 'gemini' | 'groq' | 'elevenlabs';

export type ProviderConnectionState = 'connected' | 'disconnected' | 'error';

export interface StoredProviderEntry {
  apiKey?: string;
  disconnected?: boolean;
  lastError?: string | null;
  updatedAt?: number;
  lastTestedAt?: number;
  latencyMs?: number;
}

type VaultMap = Record<ManagedProviderId, StoredProviderEntry>;

const VAULT_FILE = path.resolve(process.cwd(), '.sara_provider_vault.enc');
const KEY_FILE = path.resolve(process.cwd(), '.sara_vault_key');

const EMPTY_VAULT: VaultMap = {
  gemini: {},
  groq: {},
  elevenlabs: {},
};

let cachedSecret: Buffer | null = null;
let cachedVault: VaultMap | null = null;

function getEncryptionKey(): Buffer {
  if (cachedSecret) return cachedSecret;

  const envSecret = process.env.SARA_VAULT_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    cachedSecret = crypto.createHash('sha256').update(envSecret).digest();
    return cachedSecret;
  }

  try {
    if (fs.existsSync(KEY_FILE)) {
      const hex = fs.readFileSync(KEY_FILE, 'utf8').trim();
      if (/^[a-f0-9]{64}$/i.test(hex)) {
        cachedSecret = Buffer.from(hex, 'hex');
        return cachedSecret;
      }
    }
  } catch {
    // fallback to generating fresh key
  }

  const fresh = crypto.randomBytes(32);
  try {
    fs.writeFileSync(KEY_FILE, fresh.toString('hex'), { mode: 0o600 });
  } catch {
    // ignore read-only fs
  }
  cachedSecret = fresh;
  return cachedSecret;
}

function loadVault(): VaultMap {
  if (cachedVault) return cachedVault;
  try {
    if (!fs.existsSync(VAULT_FILE)) {
      cachedVault = { gemini: {}, groq: {}, elevenlabs: {} };
      return cachedVault;
    }
    const raw = fs.readFileSync(VAULT_FILE, 'utf8');
    const payload = JSON.parse(raw) as { iv: string; tag: string; data: string };
    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(payload.iv, 'base64'),
    );
    decipher.setAuthTag(Buffer.from(payload.tag, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(payload.data, 'base64')),
      decipher.final(),
    ]).toString('utf8');
    const parsed = JSON.parse(decrypted) as Partial<VaultMap>;
    cachedVault = {
      gemini: parsed.gemini || {},
      groq: parsed.groq || {},
      elevenlabs: parsed.elevenlabs || {},
    };
    return cachedVault;
  } catch {
    cachedVault = { gemini: {}, groq: {}, elevenlabs: {} };
    return cachedVault;
  }
}

function persistVault(vault: VaultMap): void {
  cachedVault = vault;
  try {
    const key = getEncryptionKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const plaintext = Buffer.from(JSON.stringify(vault), 'utf8');
    const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const tag = cipher.getAuthTag();
    fs.writeFileSync(
      VAULT_FILE,
      JSON.stringify({
        iv: iv.toString('base64'),
        tag: tag.toString('base64'),
        data: encrypted.toString('base64'),
      }),
      { mode: 0o600 },
    );
  } catch {
    // ignore write failures in ephemeral environments
  }
}

export function maskApiKey(key?: string | null): string {
  const clean = (key || '').trim();
  if (!clean) return '';
  if (clean.length <= 8) return '••••••••';
  return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
}

export function sanitizeProviderError(rawMessage: string, candidateKey?: string): string {
  let msg = rawMessage || 'Provider request failed.';
  if (candidateKey && candidateKey.trim().length > 4) {
    msg = msg.split(candidateKey.trim()).join('[REDACTED_KEY]');
  }
  msg = msg
    .replace(/\bAIza[0-9A-Za-z_-]{16,}\b/g, '[REDACTED_KEY]')
    .replace(/\bgsk_[0-9A-Za-z_-]{16,}\b/g, '[REDACTED_KEY]')
    .replace(/\bsk_[0-9A-Za-z_-]{16,}\b/g, '[REDACTED_KEY]')
    .replace(/\bsk-[0-9A-Za-z_-]{16,}\b/g, '[REDACTED_KEY]')
    .replace(/\bxai-[0-9A-Za-z_-]{16,}\b/g, '[REDACTED_KEY]');
  return msg.slice(0, 260);
}

function getEnvKeyForProvider(provider: ManagedProviderId): string | null {
  if (provider === 'gemini') {
    const k = process.env.GEMINI_API_KEY?.trim();
    return k && k !== 'MY_GEMINI_API_KEY' ? k : null;
  }
  if (provider === 'groq') {
    const k = process.env.GROQ_API_KEY?.trim();
    return k && k.length > 0 ? k : null;
  }
  const k = process.env.ELEVENLABS_API_KEY?.trim();
  return k && k.length > 0 ? k : null;
}

// Strict per-provider isolation: never reads or exposes any other provider's key
export function getActiveProviderKey(provider: ManagedProviderId): string | null {
  const vault = loadVault();
  const entry = vault[provider] || {};
  if (entry.disconnected) {
    return null;
  }
  if (entry.apiKey && entry.apiKey.trim().length > 0) {
    return entry.apiKey.trim();
  }
  return getEnvKeyForProvider(provider);
}

export function setConnectedProviderKey(
  provider: ManagedProviderId,
  apiKey: string,
  latencyMs?: number,
): void {
  const vault = loadVault();
  vault[provider] = {
    apiKey: apiKey.trim(),
    disconnected: false,
    lastError: null,
    updatedAt: Date.now(),
    lastTestedAt: Date.now(),
    latencyMs,
  };
  persistVault(vault);
}

export function markProviderError(
  provider: ManagedProviderId,
  errorMessage: string,
  preserveExistingKey = true,
): void {
  const vault = loadVault();
  const prev = vault[provider] || {};
  vault[provider] = {
    ...(preserveExistingKey ? prev : {}),
    disconnected: preserveExistingKey ? prev.disconnected : true,
    lastError: sanitizeProviderError(errorMessage),
    lastTestedAt: Date.now(),
  };
  persistVault(vault);
}

export function markProviderTestSuccess(provider: ManagedProviderId, latencyMs: number): void {
  const vault = loadVault();
  const prev = vault[provider] || {};
  vault[provider] = {
    ...prev,
    disconnected: false,
    lastError: null,
    lastTestedAt: Date.now(),
    latencyMs,
  };
  persistVault(vault);
}

export function disconnectProvider(provider: ManagedProviderId): void {
  const vault = loadVault();
  vault[provider] = {
    apiKey: undefined,
    disconnected: true,
    lastError: null,
    updatedAt: Date.now(),
  };
  persistVault(vault);
}

export interface PublicProviderStatus {
  provider: ManagedProviderId;
  status: ProviderConnectionState;
  source: 'custom' | 'env' | 'none';
  maskedKey: string;
  lastError: string | null;
  updatedAt: number | null;
  lastTestedAt: number | null;
  latencyMs: number | null;
}

export function getPublicProviderStatuses(): Record<ManagedProviderId, PublicProviderStatus> {
  const vault = loadVault();

  const buildOne = (provider: ManagedProviderId): PublicProviderStatus => {
    const entry = vault[provider] || {};
    const activeKey = getActiveProviderKey(provider);
    const hasCustom = Boolean(!entry.disconnected && entry.apiKey);
    const hasEnv = Boolean(!entry.disconnected && !hasCustom && getEnvKeyForProvider(provider));

    let status: ProviderConnectionState = 'disconnected';
    if (entry.lastError) {
      status = 'error';
    } else if (activeKey) {
      status = 'connected';
    }

    return {
      provider,
      status,
      source: hasCustom ? 'custom' : hasEnv ? 'env' : 'none',
      maskedKey: activeKey ? maskApiKey(activeKey) : '',
      lastError: entry.lastError || null,
      updatedAt: entry.updatedAt || null,
      lastTestedAt: entry.lastTestedAt || null,
      latencyMs: typeof entry.latencyMs === 'number' ? entry.latencyMs : null,
    };
  };

  return {
    gemini: buildOne('gemini'),
    groq: buildOne('groq'),
    elevenlabs: buildOne('elevenlabs'),
  };
}

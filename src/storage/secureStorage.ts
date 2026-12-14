const DEVICE_KEY_STORAGE = 'sara_vault_key_v1';

async function getOrCreateAesKey(): Promise<CryptoKey | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return null;
  try {
    let rawHex = localStorage.getItem(DEVICE_KEY_STORAGE);
    if (!rawHex || rawHex.length !== 64) {
      const bytes = new Uint8Array(32);
      crypto.getRandomValues(bytes);
      rawHex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(DEVICE_KEY_STORAGE, rawHex);
    }
    const keyBytes = new Uint8Array(
      rawHex.match(/.{1,2}/g)!.map((byte) => parseInt(byte, 16)),
    );
    return await crypto.subtle.importKey(
      'raw',
      keyBytes,
      { name: 'AES-GCM' },
      false,
      ['encrypt', 'decrypt'],
    );
  } catch {
    return null;
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export async function saveEncryptedItem<T>(key: string, value: T): Promise<void> {
  const plaintext = JSON.stringify(value);
  const aesKey = await getOrCreateAesKey();
  if (!aesKey) {
    localStorage.setItem(key, JSON.stringify({ enc: false, payload: plaintext }));
    return;
  }
  try {
    const iv = new Uint8Array(12);
    crypto.getRandomValues(iv);
    const encoded = new TextEncoder().encode(plaintext);
    const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, encoded);
    localStorage.setItem(
      key,
      JSON.stringify({
        enc: true,
        iv: bytesToBase64(iv),
        data: bytesToBase64(new Uint8Array(cipherBuf)),
      }),
    );
  } catch {
    localStorage.setItem(key, JSON.stringify({ enc: false, payload: plaintext }));
  }
}

export async function loadEncryptedItem<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const wrapper = JSON.parse(raw) as {
      enc?: boolean;
      iv?: string;
      data?: string;
      payload?: string;
    };
    if (!wrapper.enc && typeof wrapper.payload === 'string') {
      return JSON.parse(wrapper.payload) as T;
    }
    if (wrapper.enc && wrapper.iv && wrapper.data) {
      const aesKey = await getOrCreateAesKey();
      if (!aesKey) return fallback;
      const iv = base64ToBytes(wrapper.iv);
      const data = base64ToBytes(wrapper.data);
      const plainBuf = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: new Uint8Array(iv) },
        aesKey,
        new Uint8Array(data),
      );
      const text = new TextDecoder().decode(plainBuf);
      return JSON.parse(text) as T;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function removeEncryptedItem(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

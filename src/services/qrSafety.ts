import jsQR from 'jsqr';
import { QrSafetyLevel } from '../types/sara';

export interface QrPayloadAssessment {
  kind: 'url' | 'wifi' | 'contact' | 'product' | 'text';
  safetyLevel: QrSafetyLevel;
  safetyReasons: string[];
  normalizedUrl?: string;
  hostname?: string;
  productCode?: string;
}

const SHORTENER_HOSTS = new Set([
  'bit.ly',
  'tinyurl.com',
  't.co',
  'goo.gl',
  'rb.gy',
  'is.gd',
  'cutt.ly',
  'ow.ly',
  'shorturl.at',
]);

const RISKY_TLDS = ['.tk', '.ml', '.ga', '.cf', '.gq', '.zip', '.mov', '.top'];

const SUSPICIOUS_URL_KEYWORDS = [
  'verify-otp',
  'kyc-update',
  'urgent-verify',
  'claim-prize',
  'free-gift',
  'bank-login',
  'account-suspended',
  'password-reset-now',
];

export function assessQrPayloadSafety(rawValue: string): QrPayloadAssessment {
  const trimmed = rawValue.trim();
  const lower = trimmed.toLowerCase();

  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:') ||
    lower.startsWith('intent:')
  ) {
    return {
      kind: 'url',
      safetyLevel: 'suspicious',
      safetyReasons: ['Dangerous non-web URI scheme detected. Do not execute or open automatically.'],
    };
  }

  if (/^WIFI:/i.test(trimmed)) {
    return {
      kind: 'wifi',
      safetyLevel: 'caution',
      safetyReasons: ['Wi-Fi configuration payload. Verify network SSID before connecting.'],
    };
  }

  if (/^BEGIN:VCARD|^MECARD:/i.test(trimmed)) {
    return {
      kind: 'contact',
      safetyLevel: 'safe',
      safetyReasons: ['Standard contact vCard payload.'],
    };
  }

  if (/^\d{8,14}$/.test(trimmed)) {
    return {
      kind: 'product',
      productCode: trimmed,
      safetyLevel: 'safe',
      safetyReasons: ['Numeric product barcode (EAN/UPC).'],
    };
  }

  // URL check
  const looksLikeUrl =
    /^https?:\/\//i.test(trimmed) ||
    (/^www\.[a-z0-9.-]+\.[a-z]{2,}/i.test(trimmed) && !/\s/.test(trimmed));

  if (looksLikeUrl) {
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      const parsed = new URL(candidate);
      const reasons: string[] = [];
      let level: QrSafetyLevel = 'safe';

      if (parsed.username || parsed.password || parsed.href.includes('@')) {
        level = 'suspicious';
        reasons.push('Embedded credential/spoofing "@" pattern detected in URL.');
      }

      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(parsed.hostname) || parsed.hostname.startsWith('[')) {
        level = 'suspicious';
        reasons.push('Direct IP address host instead of verified domain name.');
      }

      if (parsed.hostname.toLowerCase().includes('xn--')) {
        level = 'suspicious';
        reasons.push('Punycode internationalized domain ("xn--") detected — verify spelling carefully.');
      }

      if (SHORTENER_HOSTS.has(parsed.hostname.toLowerCase())) {
        level = 'suspicious';
        reasons.push(`Shortened URL (${parsed.hostname}) hides true destination.`);
      }

      if (RISKY_TLDS.some((tld) => parsed.hostname.toLowerCase().endsWith(tld))) {
        if (level !== 'suspicious') level = 'caution';
        reasons.push('Uses a higher-risk top-level domain.');
      }

      if (SUSPICIOUS_URL_KEYWORDS.some((kw) => lower.includes(kw))) {
        level = 'suspicious';
        reasons.push('Contains high-risk phishing keywords.');
      }

      if (parsed.protocol === 'http:') {
        if (level === 'safe') level = 'caution';
        reasons.push('Unencrypted HTTP link (not HTTPS).');
      }

      if (reasons.length === 0) {
        reasons.push(`HTTPS link to ${parsed.hostname}. Always preview before opening.`);
      }

      return {
        kind: 'url',
        safetyLevel: level,
        safetyReasons: reasons,
        normalizedUrl: parsed.toString(),
        hostname: parsed.hostname,
      };
    } catch {
      return {
        kind: 'url',
        safetyLevel: 'suspicious',
        safetyReasons: ['Malformed URL syntax detected.'],
      };
    }
  }

  return {
    kind: 'text',
    safetyLevel: 'safe',
    safetyReasons: ['Plain text payload (no external URL).'],
  };
}

export function decodeQrFromImageData(imageData: {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}): { rawValue: string; format: string } | null {
  const result = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: 'attemptBoth',
  });
  if (result && result.data) {
    return { rawValue: result.data, format: 'QR_CODE' };
  }
  return null;
}

export async function decodeBarcodeOrQrFromSource(
  source: CanvasImageSource,
  width: number,
  height: number,
): Promise<{ rawValue: string; format: string } | null> {
  if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
    try {
      const Detector = (
        window as unknown as {
          BarcodeDetector: new (opts?: { formats: string[] }) => {
            detect: (img: CanvasImageSource) => Promise<Array<{ rawValue: string; format: string }>>;
          };
        }
      ).BarcodeDetector;
      const detector = new Detector({
        formats: ['qr_code', 'ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'],
      });
      const detected = await detector.detect(source);
      if (detected.length > 0 && detected[0].rawValue) {
        return {
          rawValue: detected[0].rawValue,
          format: detected[0].format.toUpperCase(),
        };
      }
    } catch {
      // Fallback to jsQR canvas frame decoding
    }
  }

  if (typeof document === 'undefined' || width <= 0 || height <= 0) return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, width, height);
  const imageData = ctx.getImageData(0, 0, width, height);
  return decodeQrFromImageData(imageData);
}

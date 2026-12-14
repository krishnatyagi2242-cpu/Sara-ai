import { OtpDetectionEntry } from '../types/sara';

const OTP_CODE_REGEX = /\b(\d{4,8})\b/;
const OTP_CONTEXT_REGEX =
  /\b(otp|one[- ]time|verification|verify|passcode|auth code|login code|2fa|cvv|pin)\b/i;

const SUSPICIOUS_PHRASES = [
  'share this otp',
  'send otp',
  'tell me the code',
  'urgent account blocked',
  'verify immediately or suspended',
  'click here to claim',
  'lottery',
  'kyc suspended',
  'anydesk',
  'teamviewer',
];

export function containsOtpPattern(text: string): boolean {
  return OTP_CONTEXT_REGEX.test(text) && OTP_CODE_REGEX.test(text);
}

/**
 * Redacts OTP digits locally before any prompt, summary, or WhatsApp draft leaves the device.
 */
export function redactOtpForExternalAi(text: string): {
  sanitized: string;
  redacted: boolean;
} {
  if (!containsOtpPattern(text)) {
    return { sanitized: text, redacted: false };
  }
  const sanitized = text.replace(/\b(\d{4,8})\b/g, '[OTP_PROTECTED]');
  return { sanitized, redacted: true };
}

export function analyzeLocalMessageForOtp(params: {
  sender: string;
  body: string;
  source: 'sms' | 'notification';
  retentionSeconds: number;
}): { isOtp: boolean; entry?: OtpDetectionEntry; suspiciousReason: string | null } {
  const lower = params.body.toLowerCase();
  const hasOtpContext = OTP_CONTEXT_REGEX.test(params.body);
  const codeMatch = params.body.match(OTP_CODE_REGEX);

  const matchedSuspicious = SUSPICIOUS_PHRASES.find((p) => lower.includes(p));
  const suspiciousReason = matchedSuspicious
    ? `Suspicious phrasing detected ("${matchedSuspicious}"). Never share OTP codes with anyone, including callers claiming to be support.`
    : null;

  if (!hasOtpContext || !codeMatch) {
    return { isOtp: false, suspiciousReason };
  }

  const rawCode = codeMatch[1];
  const maskedCode =
    rawCode.length >= 4
      ? `${'•'.repeat(rawCode.length - 2)}${rawCode.slice(-2)}`
      : '••••';

  const serviceName = inferServiceName(params.sender, params.body);
  const now = Date.now();

  return {
    isOtp: true,
    suspiciousReason,
    entry: {
      id: `otp-${now}-${Math.random().toString(36).slice(2, 6)}`,
      serviceName,
      sender: params.sender || 'Unknown Sender',
      source: params.source,
      maskedCode,
      rawCodeInMemoryOnly: rawCode,
      suspiciousWarning: suspiciousReason,
      detectedAt: now,
      expiresAt: now + params.retentionSeconds * 1000,
    },
  };
}

function inferServiceName(sender: string, body: string): string {
  const combined = `${sender} ${body}`.toLowerCase();
  if (combined.includes('google') || combined.includes('gmail')) return 'Google Account';
  if (combined.includes('hdfc') || combined.includes('sbi') || combined.includes('icici') || combined.includes('bank'))
    return 'Banking Service';
  if (combined.includes('whatsapp')) return 'WhatsApp';
  if (combined.includes('instagram')) return 'Instagram';
  if (combined.includes('amazon')) return 'Amazon';
  if (combined.includes('upi') || combined.includes('paytm') || combined.includes('gpay'))
    return 'UPI / Payments';
  return sender || 'Verified Service';
}

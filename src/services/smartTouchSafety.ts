import {
  DetectedScreenElement,
  DeviceActionSuggestion,
  TouchActionType,
} from '../types/sara';

export interface TouchSafetyAssessment {
  blocked: boolean;
  blockedReason: string;
  requiresConfirmation: boolean;
  confirmationReason: string;
}

export interface TargetVerificationResult {
  found: boolean;
  element: DetectedScreenElement | null;
  reason: string;
}

const BLOCKED_PACKAGES = new Set([
  'com.android.vending',
  'com.google.android.apps.nbu.paisa.user',
  'com.phonepe.app',
  'net.one97.paytm',
  'in.org.npci.upiapp',
  'com.android.packageinstaller',
  'com.google.android.packageinstaller',
  'com.android.settings.biometrics',
  'com.samsung.android.biometrics.app.setting',
]);

const BLOCKED_SECURITY_PATTERNS = [
  /\b(captcha|recaptcha|hcaptcha|i am not a robot|verify you are human)\b/i,
  /\b(biometric|fingerprint|face unlock|face id)\b/i,
  /\b(enter pin|mpin|upi pin|cvv|passcode|two[- ]factor|2fa|otp|one[- ]time password)\b/i,
  /\b(bypass paywall|bypass ad|force skip|block ad)\b/i,
];

const CONFIRMATION_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /\b(pay|payment|checkout|place order|buy now|purchase|subscribe|billing|upi|wallet)\b/i,
    reason: 'Potential purchase or payment interaction requires explicit confirmation.',
  },
  {
    pattern: /\b(send|send message|reply|post|publish|tweet|submit|email|dm)\b/i,
    reason: 'Sending a message or submitting content requires explicit confirmation.',
  },
  {
    pattern: /\b(call|dial|phone call|video call|voice call)\b/i,
    reason: 'Making a phone or video call requires explicit confirmation.',
  },
  {
    pattern: /\b(delete|remove account|deactivate|uninstall|erase|wipe|clear all|trash)\b/i,
    reason: 'Deleting files or accounts requires explicit confirmation.',
  },
  {
    pattern: /\b(privacy|security|permission|accessibility|password|lock screen|admin)\b/i,
    reason: 'Changing security, privacy, or permission settings requires explicit confirmation.',
  },
];

const AD_COUNTDOWN_REGEX =
  /(ad\s*\d+[:.]\d+|will play after|video starts in|skip ad in\s*\d+|skip in\s*\d+|sponsored countdown)/i;

export function isLegitimateSkipAdElement(label: string, clickable = true): boolean {
  const clean = label.trim().toLowerCase();
  if (!clean || !clickable) return false;
  if (AD_COUNTDOWN_REGEX.test(clean)) return false;
  return clean === 'skip' || clean === 'skip ad' || clean === 'skip ads' || /\bskip ads?\b/i.test(clean);
}

export function verifyTargetElement(
  elements: DetectedScreenElement[],
  targetQuery: string,
): TargetVerificationResult {
  const clean = targetQuery.trim().toLowerCase();
  if (!clean) {
    return {
      found: false,
      element: null,
      reason: 'No target element label specified for verification.',
    };
  }

  const exact = elements.find((e) => !e.isPassword && e.label.trim().toLowerCase() === clean);
  if (exact) {
    return {
      found: true,
      element: exact,
      reason: `Verified exact visible element "${exact.label}" (${exact.role}).`,
    };
  }

  const partial = elements.find(
    (e) =>
      !e.isPassword &&
      (e.label.trim().toLowerCase().includes(clean) ||
        clean.includes(e.label.trim().toLowerCase())),
  );
  if (partial) {
    return {
      found: true,
      element: partial,
      reason: `Verified matching visible element "${partial.label}" (${partial.role}).`,
    };
  }

  return {
    found: false,
    element: null,
    reason: `Target "${targetQuery}" was not found among visible screen elements.`,
  };
}

export function assessTouchActionSafety(input: {
  actionType: TouchActionType;
  targetLabel?: string;
  textInput?: string;
  packageName?: string;
  appName?: string;
  requireConfirmForSkipAd?: boolean;
}): TouchSafetyAssessment {
  const pkg = (input.packageName || '').trim().toLowerCase();
  if (pkg && BLOCKED_PACKAGES.has(pkg)) {
    return {
      blocked: true,
      blockedReason: `Blocked by Sara security policy: "${input.appName || pkg}" handles payments, app installs, or system biometrics and cannot be automated.`,
      requiresConfirmation: false,
      confirmationReason: '',
    };
  }

  const combined = `${input.targetLabel || ''} ${input.textInput || ''} ${input.appName || ''}`.trim();
  for (const rx of BLOCKED_SECURITY_PATTERNS) {
    if (rx.test(combined)) {
      return {
        blocked: true,
        blockedReason:
          'Blocked by Sara security policy: Sara never bypasses CAPTCHAs, biometric prompts, PIN/OTP fields, or non-skippable ads.',
        requiresConfirmation: false,
        confirmationReason: '',
      };
    }
  }

  if (input.actionType === 'skip_ad') {
    const label = (input.targetLabel || 'Skip Ad').trim();
    if (input.targetLabel && AD_COUNTDOWN_REGEX.test(label)) {
      return {
        blocked: true,
        blockedReason:
          'Non-skippable ad countdown detected. Sara only presses legitimate visible Skip Ad buttons.',
        requiresConfirmation: false,
        confirmationReason: '',
      };
    }
    if (input.requireConfirmForSkipAd !== false) {
      return {
        blocked: false,
        blockedReason: '',
        requiresConfirmation: true,
        confirmationReason: `Visible "${label}" button detected. Confirm if you want Sara to press it.`,
      };
    }
  }

  for (const rule of CONFIRMATION_PATTERNS) {
    if (rule.pattern.test(combined)) {
      return {
        blocked: false,
        blockedReason: '',
        requiresConfirmation: true,
        confirmationReason: rule.reason,
      };
    }
  }

  return {
    blocked: false,
    blockedReason: '',
    requiresConfirmation: false,
    confirmationReason: '',
  };
}

export function parseTouchVoiceCommand(input: string): DeviceActionSuggestion | null {
  const raw = input.trim();
  const lower = raw.toLowerCase();

  // Open Smart Touch Dashboard explicitly
  if (/(open|show|kholo|dikhao).*(smart touch|touch control|screen interaction)/.test(lower)) {
    return {
      type: 'open_smart_touch',
      label: 'Open Smart Touch Control',
    };
  }

  // Start Screen Control
  if (
    /(screen control|smart touch|touch control|स्क्रीन कंट्रोल|स्मार्ट टच).*(start|enable|on karo|chalu|shuru|resume|शुरू|चालू|ऑन)/.test(
      lower,
    ) ||
    /(start|enable|shuru|chalu|resume).*(screen control|smart touch|touch control|स्क्रीन कंट्रोल)/.test(
      lower,
    )
  ) {
    return {
      type: 'touch_control_start',
      label: 'Start Screen Control',
    };
  }

  // Pause Screen Control
  if (
    /(screen control|smart touch|touch control|स्क्रीन कंट्रोल|स्मार्ट टच).*(pause|hold|roko|रुक|पॉज़|रोको)/.test(
      lower,
    ) ||
    /(pause|roko|पॉज़).*(screen control|smart touch|touch control|स्क्रीन कंट्रोल)/.test(lower)
  ) {
    return {
      type: 'touch_control_pause',
      label: 'Pause Screen Control',
    };
  }

  // Stop Screen Control
  if (
    /(screen control|smart touch|touch control|स्क्रीन कंट्रोल|स्मार्ट टच).*(stop|band|disable|off|khatam|बंद|खत्म|ऑफ)/.test(
      lower,
    ) ||
    /(stop|band|disable|emergency stop).*(screen control|smart touch|touch control|स्क्रीन कंट्रोल)/.test(
      lower,
    )
  ) {
    return {
      type: 'touch_control_stop',
      label: 'Stop Screen Control',
    };
  }

  // Skip Ad command
  if (/(skip ad|skip ads|skip button|विज्ञापन स्किप|स्किप ऐड|ऐड स्किप)/.test(lower)) {
    return {
      type: 'touch_control_action',
      label: 'Detect & Offer Skip Ad',
      payload: {
        actionType: 'skip_ad',
        targetLabel: 'Skip Ad',
      },
    };
  }

  // Navigate Back
  if (
    /(^|\s)(back jao|go back|navigate back|piche jao|पीछे जाओ|बैक जाओ|बैक करो)(\s|[.!।?]|$)/.test(
      lower,
    )
  ) {
    return {
      type: 'touch_control_action',
      label: 'Navigate Back',
      payload: {
        actionType: 'back',
      },
    };
  }

  // Scroll Up / Down
  if (/(scroll|स्क्रॉल)/.test(lower)) {
    const isUp = /(up|upar|ऊपर)/.test(lower);
    return {
      type: 'touch_control_action',
      label: isUp ? 'Scroll Up' : 'Scroll Down',
      payload: {
        actionType: isUp ? 'scroll_up' : 'scroll_down',
      },
    };
  }

  // Swipe Left / Right
  if (/(swipe|स्वाइप)/.test(lower)) {
    const isRight = /(right|daaye|दाएं|दाएँ)/.test(lower);
    return {
      type: 'touch_control_action',
      label: isRight ? 'Swipe Right' : 'Swipe Left',
      payload: {
        actionType: isRight ? 'swipe_right' : 'swipe_left',
      },
    };
  }

  // Open Menu
  if (/(open menu|menu kholo|मेनू खोलो|मेन्यू खोलो)/.test(lower)) {
    return {
      type: 'touch_control_action',
      label: 'Open Screen Menu',
      payload: {
        actionType: 'open_menu',
      },
    };
  }

  // Click / Tap button or named element
  if (
    /(is button par click|button par click|button dabao|click on|tap on|press button|इस बटन पर क्लिक|बटन दबाओ|पर क्लिक करो|पर टैप करो)/.test(
      lower,
    ) ||
    /\b(?:click|tap|press)\s+["']?[^"'.!।]+?["']?(?:\s+button)?\b/i.test(lower)
  ) {
    let targetLabel = '';
    const namedMatch =
      raw.match(/(?:click on|tap on|press|click|tap)\s+["']?([^"'.!।]+?)["']?(?:\s+button)?$/i) ||
      raw.match(/["']?([^"'.!।]+?)["']?\s+(?:button\s+)?(?:par click|pe click|par tap|dabao|पर क्लिक|दबाओ)/i);
    if (namedMatch?.[1]) {
      const candidate = namedMatch[1]
        .replace(/^(sara,?\s*)/i, '')
        .replace(/\b(is button|ye button|this button|button|इस बटन)\b/gi, '')
        .trim();
      if (candidate.length >= 2) {
        targetLabel = candidate;
      }
    }
    return {
      type: 'touch_control_action',
      label: targetLabel ? `Tap "${targetLabel}"` : 'Verify & Tap Button',
      payload: {
        actionType: 'tap',
        targetLabel,
      },
    };
  }

  // Type text into selected field
  const typeMatch = raw.match(/(?:type|likho|लिखो)\s+["']?(.+?)["']?(?:\s+in field|\s+box में)?$/i);
  if (typeMatch?.[1] && /(field|box|input|search bar|यहाँ|बॉक्स|फील्ड)/.test(lower)) {
    return {
      type: 'touch_control_action',
      label: `Type "${typeMatch[1].slice(0, 24)}"`,
      payload: {
        actionType: 'type_text',
        textInput: typeMatch[1].trim(),
      },
    };
  }

  // Read visible screen text via OCR / Accessibility
  if (/(read visible text|ocr screen|screen padho|स्क्रीन पढ़ो|स्क्रीन पर टेक्स्ट)/.test(lower)) {
    return {
      type: 'touch_control_action',
      label: 'Read Visible Screen Text',
      payload: {
        actionType: 'read_screen',
      },
    };
  }

  return null;
}

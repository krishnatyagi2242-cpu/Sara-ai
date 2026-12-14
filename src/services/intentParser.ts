import { DeviceActionSuggestion } from '../types/sara';
import { parseTouchVoiceCommand } from './smartTouchSafety';

function normalizeDevanagariDigits(text: string): string {
  const map: Record<string, string> = {
    '०': '0',
    '१': '1',
    '२': '2',
    '३': '3',
    '४': '4',
    '५': '5',
    '६': '6',
    '७': '7',
    '८': '8',
    '९': '9',
  };
  return text.replace(/[०-९]/g, (d) => map[d] ?? d);
}

export function detectDeviceIntent(input: string): DeviceActionSuggestion | null {
  const normalized = normalizeDevanagariDigits(input).trim();
  if (detectPreferredUserName(normalized)) return null;
  const lower = normalized.toLowerCase();

  // Exit / Stop Live Talk by voice command
  if (
    /(stop live|exit live|close live|end live|turn off live|लाइव बंद|लाइव रोको|लाइव खत्म|बाहर निकलो|live band|live stop)/.test(
      lower,
    )
  ) {
    return {
      type: 'exit_live',
      label: 'Exit Live Talk',
    };
  }

  // Smart Touch Control & Screen Interaction voice commands
  const touchCmd = parseTouchVoiceCommand(normalized);
  if (touchCmd) {
    return touchCmd;
  }

  // OTP Shield
  if (/(otp|verification code|otp shield|phishing|ओटीपी|ओटीपी शील्ड)/.test(lower)) {
    return {
      type: 'open_otp_shield',
      label: 'Open OTP Shield',
    };
  }

  // Flashlight ON (English, Hinglish, Devanagari Hindi)
  if (
    /(turn on|enable|switch on|start|on karo|chalu karo|jalao|on|चा[ल]?[ू]|ऑन|जला[ओ]?|खोलो).*(flashlight|torch|flash|फ्लैशलाइट|फ्लैश|टॉर्च|रोशनी)/.test(
      lower,
    ) ||
    /(flashlight|torch|फ्लैशलाइट|फ्लैश|टॉर्च).*(on|chalu|jalao|start|चालू|ऑन|जला)/.test(lower)
  ) {
    return {
      type: 'flashlight_on',
      label: 'Turn Flashlight On',
    };
  }

  // Flashlight OFF
  if (
    /(turn off|disable|switch off|stop|band karo|bujhao|off|बंद|ऑफ|बुझा).*(flashlight|torch|flash|फ्लैशलाइट|फ्लैश|टॉर्च|रोशनी)/.test(
      lower,
    ) ||
    /(flashlight|torch|फ्लैशलाइट|फ्लैश|टॉर्च).*(off|band|bujhao|बंद|ऑफ|बुझा)/.test(lower)
  ) {
    return {
      type: 'flashlight_off',
      label: 'Turn Flashlight Off',
    };
  }

  // Volume controls
  if (
    /(volume|sound|आवाज|आवाज़|वॉल्यूम).*(up|increase|high|badhao|tez|ज्यादा|ज़्यादा|बढ़ा|तेज|तेज़)/.test(
      lower,
    ) ||
    /(increase|raise|badhao|बढ़ाओ|तेज करो).*(volume|आवाज़|आवाज|वॉल्यूम)/.test(lower)
  ) {
    return {
      type: 'volume_up',
      label: 'Increase Volume',
    };
  }
  if (
    /(volume|sound|आवाज|आवाज़|वॉल्यूम).*(down|decrease|low|kam|ghatao|mute|कम|धीमी|घटा)/.test(
      lower,
    ) ||
    /(decrease|lower|kam karo|कम करो|धीमा करो).*(volume|आवाज़|आवाज|वॉल्यूम)/.test(lower)
  ) {
    return {
      type: 'volume_down',
      label: 'Decrease Volume',
    };
  }

  // Brightness controls
  if (
    /(brightness|ब्राइटनेस|रोशनी|चमक).*(up|increase|high|badhao|ज्यादा|ज़्यादा|बढ़ा)/.test(lower)
  ) {
    return {
      type: 'brightness_up',
      label: 'Increase Brightness',
    };
  }
  if (
    /(brightness|ब्राइटनेस|रोशनी|चमक).*(down|decrease|low|kam|कम|घटा)/.test(lower)
  ) {
    return {
      type: 'brightness_down',
      label: 'Decrease Brightness',
    };
  }

  // Timer (English + Hindi digits & units)
  const timerMatch = lower.match(
    /(\d+)\s*(minute|min|minutes|second|sec|seconds|hour|hr|hours|मिनट|मिनिट|सेकंड|सेकेंड|घंटा|घंटे)/,
  );
  if (timerMatch || /\b(timer|alarm)\b/.test(lower) || /(टाइमर|अलार्म)/.test(lower)) {
    let seconds = 300;
    if (timerMatch) {
      const qty = Math.max(1, parseInt(timerMatch[1], 10));
      const unit = timerMatch[2];
      if (unit.startsWith('sec') || unit.startsWith('सेक')) seconds = qty;
      else if (unit.startsWith('hour') || unit.startsWith('hr') || unit.startsWith('घंट'))
        seconds = qty * 3600;
      else seconds = qty * 60;
    }
    const minsLabel = seconds >= 60 ? `${Math.round(seconds / 60)}m` : `${seconds}s`;
    return {
      type: 'set_timer',
      label: `Start ${minsLabel} Timer`,
      payload: { seconds, label: `SARA ${minsLabel} Timer` },
    };
  }

  // Instagram / Reels
  if (/(instagram|reels|reel|इंस्टाग्राम|इंस्टा|रील्स|रील)/.test(lower)) {
    const isReels = /(reels|reel|रील्स|रील)/.test(lower);
    const queryMatch = normalized.match(
      /(?:for|search|par|pe|पर|में|खोजो)\s+(.+?)(?:\s+reels?|\s+search|\s+karo|\s+खोलो|\s+चलाओ|$)/i,
    );
    return {
      type: 'open_instagram',
      label: isReels ? 'Open Instagram Reels' : 'Open Instagram',
      payload: {
        section: isReels ? 'reels' : 'home',
        query: queryMatch?.[1]?.trim() || '',
      },
    };
  }

  // YouTube / YouTube Music / Song search (English + Hinglish + Hindi)
  if (
    /(youtube|yt music|next song|video pause|gaana|song|music|यूट्यूब|गाना|सॉन्ग|म्यूजिक|वीडियो)/.test(
      lower,
    )
  ) {
    const musicOnly = /(youtube music|yt music|यूट्यूब म्यूजिक|गाना|music)/.test(lower);
    const cleaned = normalized
      .replace(
        /(?:sara|सारा|youtube|yt music|यूट्यूब म्यूजिक|यूट्यूब|par|pe|on|in|पर|पे|में|search|play|open|karo|chalao|bajao|lagao|sunao|खोलो|चलाओ|बजाओ|लगाओ|सुनाओ|सर्च करो|का|की|के|song|gaana|video|music|गाना|वीडियो)/gi,
        ' ',
      )
      .replace(/\s+/g, ' ')
      .trim();
    return {
      type: 'open_youtube',
      label: cleaned ? `YouTube · "${cleaned.slice(0, 22)}"` : 'Open YouTube Controller',
      payload: { query: cleaned, musicOnly },
    };
  }

  // Camera
  if (/(camera|selfie|take photo|take a photo|कैमरा|फोटो|सेल्फी)/.test(lower)) {
    return {
      type: 'open_camera',
      label: 'Open Camera',
    };
  }

  // WhatsApp
  if (/(whatsapp|wa message|व्हाट्सएप|वाट्सएप|वॉट्सऐप)/.test(lower)) {
    return {
      type: 'prepare_whatsapp',
      label: 'Open WhatsApp Assistant',
      payload: { message: normalized },
    };
  }

  // Screen Understanding AI
  if (
    /(screen par kya|screen ai|read screen|understand screen|explain this page|page ko samjhao|form ko bharne|स्क्रीन पर क्या|स्क्रीन समझो|पेज को समझाओ|फॉर्म भरने)/.test(
      lower,
    )
  ) {
    return { type: 'open_screen_ai', label: 'Open Screen Understanding AI' };
  }

  // Files Assistant
  if (/(files assistant|open files|read pdf|pdf summary|फाइल असिस्टेंट|पीडीएफ|फाइल खोलो|नोट बनाओ)/.test(lower)) {
    return { type: 'open_files', label: 'Open Files Assistant' };
  }

  // Smart Task Planner
  if (/(study plan|task planner|planner|मेरा प्लान|स्टडी प्लान|टास्क प्लानर)/.test(lower)) {
    return { type: 'open_planner', label: 'Open Smart Task Planner' };
  }

  // Daily Briefing
  if (/(daily briefing|morning briefing|briefing|डेली ब्रीफिंग|सुबह की ब्रीफिंग)/.test(lower)) {
    return { type: 'open_briefing', label: 'Open Daily Briefing' };
  }

  // Hey Sara / Voice Match / Offline Engine
  if (/(hey sara settings|voice match|offline mode|offline assistant|हे सारा|वॉइस मैच|ऑफलाइन मोड)/.test(lower)) {
    return { type: 'open_voice_guard', label: 'Open Voice & Offline Hub' };
  }

  // App Screen Navigation commands
  if (/(settings|सेटिंग्स|सेटिंग)/.test(lower)) {
    return { type: 'open_settings', label: 'Open Settings' };
  }
  if (/(automation|routine|ऑटोमेशन|रूटीन)/.test(lower)) {
    return { type: 'open_automation', label: 'Open Automation' };
  }
  if (/(ai brain|brain settings|ब्रेन)/.test(lower)) {
    return { type: 'open_brain', label: 'Open AI Brain' };
  }
  if (/(open chat|chat screen|चैट खोलो)/.test(lower)) {
    return { type: 'open_chat', label: 'Open Chat' };
  }
  if (/(open home|home screen|होम खोलो|होम पर)/.test(lower)) {
    return { type: 'open_home', label: 'Open Home' };
  }

  if (/(call|dial|sms|contacts|battery|phone control|कॉल|फोन|बैटरी|डायलर)/.test(lower)) {
    return {
      type: 'open_phone',
      label: 'Open Phone Control',
    };
  }

  return null;
}

const DISALLOWED_NAME_WORDS = new Set([
  'what',
  'who',
  'why',
  'how',
  'when',
  'where',
  'back',
  'later',
  'soon',
  'now',
  'maybe',
  'here',
  'there',
  'please',
  'something',
  'anything',
  'nothing',
  'everything',
  'this',
  'that',
  'true',
  'truth',
  'sara',
  'सारा',
  'क्या',
  'कौन',
  'कब',
  'कहाँ',
  'कैसे',
  'क्यों',
  'बताओ',
  'बताइए',
  'बताना',
  'कुछ',
  'सब',
  'सच',
  'झूठ',
  'वापस',
  'अभी',
  'बाद',
  'जल्दी',
  'भी',
  'नहीं',
  'kya',
  'kaun',
  'kab',
  'kaha',
  'kaise',
  'kyon',
  'batao',
  'bataiye',
  'kuch',
  'sab',
  'sach',
  'abhi',
  'baad',
  'nahi',
]);

function sanitizeCapturedName(raw: string): string | null {
  let cleaned = raw
    .replace(/["'`“”‘’।.,!?]+/g, ' ')
    .replace(/\b(from now on|please|yaar|na|ji|now|ab se|अब से|जी|प्लीज)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return null;
  const words = cleaned.split(' ').filter(Boolean);
  if (words.length === 0 || words.length > 3) return null;
  if (words.some((w) => DISALLOWED_NAME_WORDS.has(w.toLowerCase()))) return null;
  if (/^\d+$/.test(cleaned)) return null;
  if (cleaned.length > 32) cleaned = cleaned.slice(0, 32).trim();
  return cleaned.length >= 1 ? cleaned : null;
}

export function detectPreferredUserName(input: string): string | null {
  const normalized = input.trim().replace(/[।.!?]+$/g, '').trim();
  if (!normalized) return null;

  const patterns: RegExp[] = [
    // Hindi Devanagari: "मेरा नाम कृष्णा है" / "मेरा नाम बॉस रखो"
    /(?:मेरा\s+नाम)\s+(.+?)\s*(?:है|हैं|रखो|रख\s+दो|कर\s+दो|सेव\s+करो)$/i,
    // Hindi Devanagari: "मुझे कृष्णा कहकर बुलाओ" / "मुझे बॉस बोलो" / "मुझे कृष्णा बोलिए"
    /(?:मुझे|मेरे\s*को)\s+(?:अब\s*से\s+)?(.+?)\s+(?:कहकर\s*(?:बुलाओ|बुलाइए|पुकारो|पुकारिए)|कह\s*कर\s*(?:बुलाओ|बुलाइए|पुकारो|पुकारिए)|बोलकर\s*(?:पुकारो|पुकारिए|बुलाओ)|(?:के\s*)?नाम\s*से\s*(?:पुकारो|पुकारिए|बुलाओ|बुलाइए)|बोलो|बोलिए|बोलिये|बोला\s*करो|बोलना|बोल\s*सकती\s*हो|बुलाओ|बुलाइए|बुलाइये|बुलाया\s*करो|बुलाना|पुकारो|पुकारिए|पुकारिये|पुकारा\s*करो|कहो|कहिए|कहिये|कहा\s*करो)$/i,
    // Hinglish: "mera naam krishna hai"
    /(?:mera\s+na?am)\s+(.+?)\s*(?:hai|h|rakho|rakh\s*do|kar\s*do|save\s*karo)$/i,
    // Hinglish: "mujhe boss bolo" / "mujhe krishna kehkar bulao"
    /(?:mujhe|mere\s*ko|mujhko)\s+(?:ab\s*se\s+)?(.+?)\s+(?:keh\s*kar\s*bulao|kehkar\s*bulao|keh\s*kar\s*pukaro|kehkar\s*pukaro|naam\s*se\s*bulao|naam\s*se\s*pukaro|bolo|bola\s*karo|bolna|bulao|bulaya\s*karo|pukaro|kaho|kaha\s*karo)$/i,
    // English: "call me X" / "address me as X" / "my name is X" / "set my name to X"
    /(?:you\s+can\s+call\s+me|please\s+call\s+me|call\s+me|address\s+me\s+as|refer\s+to\s+me\s+as)\s+(.+?)(?:\s+from\s+now\s+on|\s+please)?$/i,
    /(?:my\s+name\s+is|change\s+my\s+name\s+to|set\s+my\s+name\s+to)\s+(.+?)(?:\s+please)?$/i,
  ];

  for (const regex of patterns) {
    const match = normalized.match(regex);
    if (match?.[1]) {
      const candidate = sanitizeCapturedName(match[1]);
      if (candidate) return candidate;
    }
  }

  return null;
}


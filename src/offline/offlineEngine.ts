import {
  DeviceActionSuggestion,
  FileHistoryEntry,
  LanguagePreference,
  MemoryItem,
  PlannerTaskItem,
  ReminderItem,
} from '../types/sara';
import { detectDeviceIntent } from '../services/intentParser';

export interface OfflineExecutionContext {
  userName: string;
  language: LanguagePreference;
  memories: MemoryItem[];
  files: FileHistoryEntry[];
  tasks: PlannerTaskItem[];
  reminders: ReminderItem[];
}

export interface OfflineCommandResult {
  handledLocally: boolean;
  replyText: string;
  suggestedAction?: DeviceActionSuggestion | null;
  queueForCloud?: boolean;
}

function trySafeArithmetic(input: string): string | null {
  const mathMatch = input.match(/(?:calculate|what is|kitna hota hai|बताओ)?\s*([\d.]+\s*[+\-*/]\s*[\d.]+)/i);
  if (!mathMatch) return null;
  const expr = mathMatch[1].replace(/\s+/g, '');
  const parts = expr.match(/^([\d.]+)([+\-*/])([\d.]+)$/);
  if (!parts) return null;
  const a = parseFloat(parts[1]);
  const op = parts[2];
  const b = parseFloat(parts[3]);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  if (op === '+') return String(a + b);
  if (op === '-') return String(a - b);
  if (op === '*') return String(a * b);
  if (op === '/') return b === 0 ? 'Cannot divide by zero' : String(Number((a / b).toFixed(4)));
  return null;
}

export function processOfflineCommand(
  rawInput: string,
  ctx: OfflineExecutionContext,
): OfflineCommandResult {
  const text = rawInput.trim();
  const lower = text.toLowerCase();
  const isHindi = ctx.language === 'hi' || /[\u0900-\u097F]/.test(text);

  // 1. Device / app intents supported offline
  const intent = detectDeviceIntent(text);
  if (intent) {
    const actionReplies: Partial<Record<DeviceActionSuggestion['type'], string>> = {
      flashlight_on: isHindi ? `${ctx.userName}, ऑफलाइन मोड में टॉर्च ऑन कर दी है।` : `Turned the flashlight on offline, ${ctx.userName}.`,
      flashlight_off: isHindi ? `${ctx.userName}, टॉर्च बंद कर दी है।` : `Turned the flashlight off, ${ctx.userName}.`,
      set_timer: isHindi ? `${ctx.userName}, लोकल टाइमर शुरू कर दिया है।` : `Started your local timer, ${ctx.userName}.`,
      volume_up: isHindi ? 'वॉल्यूम बढ़ा दिया है।' : 'Increased volume.',
      volume_down: isHindi ? 'वॉल्यूम कम कर दिया है।' : 'Decreased volume.',
      brightness_up: isHindi ? 'ब्राइटनेस बढ़ा दी है।' : 'Increased brightness.',
      brightness_down: isHindi ? 'ब्राइटनेस कम कर दी है।' : 'Decreased brightness.',
      open_camera: isHindi ? 'कैमरा पैनल खोल रही हूँ।' : 'Opening the camera panel.',
      open_phone: isHindi ? 'फोन कंट्रोल खोल रही हूँ।' : 'Opening Phone Control.',
      open_settings: isHindi ? 'सेटिंग्स खोल रही हूँ।' : 'Opening Settings.',
      open_files: isHindi ? 'ऑफलाइन लोकल फाइल्स और नोट्स खोल रही हूँ।' : 'Opening your local Files Assistant.',
      open_planner: isHindi ? 'लोकल टास्क प्लानर खोल रही हूँ।' : 'Opening Task Planner.',
      open_briefing: isHindi ? 'डेली ब्रीफिंग खोल रही हूँ।' : 'Opening Daily Briefing.',
      open_youtube: isHindi ? 'इंटरनेट ऑफ होने के कारण YouTube स्ट्रीमिंग नहीं चलेगी, पर लिंक खोल रही हूँ।' : 'Internet is offline, so YouTube video streaming requires a connection.',
    };
    return {
      handledLocally: true,
      suggestedAction: intent,
      replyText:
        actionReplies[intent.type] ||
        (isHindi
          ? `${ctx.userName}, ऑफलाइन मोड में "${intent.label}" कमांड तैयार है।`
          : `Ready to run "${intent.label}" offline, ${ctx.userName}.`),
    };
  }

  // 2. Time & Date
  if (/(time|samay|बजे|टाइम|समय|date|tarikh|तारीख|आज का दिन|what day)/.test(lower)) {
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const dateStr = now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
    return {
      handledLocally: true,
      replyText: isHindi
        ? `${ctx.userName}, अभी समय ${timeStr} है और आज ${dateStr} है।`
        : `${ctx.userName}, it is ${timeStr} on ${dateStr}.`,
    };
  }

  // 3. Local Arithmetic
  const calc = trySafeArithmetic(text);
  if (calc !== null) {
    return {
      handledLocally: true,
      replyText: isHindi ? `इसका जवाब ${calc} है।` : `The result is ${calc}.`,
    };
  }

  // 4. Read Saved Memories locally
  if (/(memory|memories|याद|मेमोरी|remember|मेरा नाम|my name)/.test(lower)) {
    if (/(मेरा नाम|my name)/.test(lower)) {
      return {
        handledLocally: true,
        replyText: isHindi
          ? `तुम्हारा नाम ${ctx.userName} सेव है।`
          : `Your saved name is ${ctx.userName}.`,
      };
    }
    const approved = ctx.memories.filter((m) => m.approved);
    if (approved.length === 0) {
      return {
        handledLocally: true,
        replyText: isHindi ? 'अभी कोई सेव मेमोरी नहीं मिली।' : 'No saved memories found locally.',
      };
    }
    const snippet = approved
      .slice(0, 3)
      .map((m) => `${m.title}: ${m.content}`)
      .join(' | ');
    return {
      handledLocally: true,
      replyText: isHindi
        ? `ऑफलाइन सेव मेमोरी (${approved.length}): ${snippet}`
        : `Offline memories (${approved.length}): ${snippet}`,
    };
  }

  // 5. Read Local Files / Notes / Tasks / Reminders
  if (/(file|files|notes|note|फाइल|नोट्स|नोट)/.test(lower)) {
    if (ctx.files.length === 0) {
      return {
        handledLocally: true,
        replyText: isHindi ? 'अभी कोई लोकल फाइल या नोट सेव नहीं है।' : 'No saved local files or notes yet.',
      };
    }
    const latest = ctx.files.slice(0, 3).map((f) => f.name).join(', ');
    return {
      handledLocally: true,
      replyText: isHindi
        ? `तुम्हारे पास ${ctx.files.length} लोकल फाइल्स/नोट्स हैं: ${latest}`
        : `You have ${ctx.files.length} saved local files/notes: ${latest}.`,
    };
  }

  if (/(task|tasks|reminder|reminders|टास्क|रिमाइंडर|काम)/.test(lower)) {
    const pendingTasks = ctx.tasks.filter((t) => t.status === 'pending');
    const pendingRem = ctx.reminders.filter((r) => !r.completed);
    return {
      handledLocally: true,
      replyText: isHindi
        ? `ऑफलाइन लोकल रिकॉर्ड: ${pendingTasks.length} पेंडिंग टास्क और ${pendingRem.length} रिमाइंडर हैं।`
        : `Offline local status: ${pendingTasks.length} pending tasks and ${pendingRem.length} active reminders.`,
    };
  }

  // 6. Honest Cloud Unavailability + Queue Option
  return {
    handledLocally: false,
    queueForCloud: true,
    replyText: isHindi
      ? `${ctx.userName}, अभी इंटरनेट बंद (Offline Mode) है। Gemini, Grok और ElevenLabs क्लाउड AI बिना इंटरनेट नहीं चलते—मैंने इसे ऑफलाइन कतार में जोड़ दिया है, पर आप लोकल टाइमर, टॉर्च, वॉल्यूम, मेमोरी और लोकल फाइल्स अभी भी चला सकते हैं।`
      : `${ctx.userName}, you are in Offline Mode. Gemini, Grok, and ElevenLabs require internet—so I queued this request for when you reconnect, while local timers, device controls, saved memories, and local files remain active.`,
  };
}

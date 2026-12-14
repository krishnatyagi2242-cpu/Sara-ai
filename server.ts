import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  disconnectProvider,
  getActiveProviderKey,
  getPublicProviderStatuses,
  ManagedProviderId,
  markProviderError,
  markProviderTestSuccess,
  sanitizeProviderError,
  setConnectedProviderKey,
} from './server/providerVault';
import {
  getAnalyticsSnapshot,
  recordApiMetric,
  resetAnalyticsMetrics,
} from './server/usageTracker';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_GEMINI_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
]);

const ALLOWED_GROQ_MODELS = new Set([
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
]);

const ALLOWED_GROK_MODELS = new Set([
  'grok-3-mini',
  'grok-3',
  'grok-2-latest',
]);

const ALLOWED_ELEVENLABS_VOICES: Record<string, string> = {
  rachel: '21m00Tcm4TlvDq8ikWAM',
  aria: '9BWtsMINqrJLrRacOk9x',
  bella: 'EXAVITQu4vr4xnSDxMaL',
  sarah: 'EXAVITQu4vr4xnSDxMaL',
  domi: 'AZnzlk1XvdvUeBnXmlld',
};

const ALLOWED_GEMINI_TTS_VOICES = new Set(['Kore', 'Zephyr']);

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = getActiveProviderKey('gemini');
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getGeminiTtsClient(): GoogleGenAI | null {
  const apiKey = getActiveProviderKey('gemini');
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getGroqApiKey(): string | null {
  return getActiveProviderKey('groq');
}

function getXaiApiKey(): string | null {
  const key = process.env.XAI_API_KEY?.trim();
  return key && key.length > 0 ? key : null;
}

function getElevenLabsApiKey(): string | null {
  return getActiveProviderKey('elevenlabs');
}

// Server-side defense-in-depth OTP scrubber so OTP codes never reach AI providers
function scrubPotentialOtp(text: string): string {
  return text.replace(
    /\b((?:otp|one[- ]time[- ]password|verification code|auth code|pin)\s*(?:is|:|-)?\s*)(\d{4,8})\b/gi,
    '$1[OTP_REDACTED]',
  );
}

function isTransientLoadError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /503|UNAVAILABLE|high demand|overloaded|resource_exhausted|429/i.test(msg);
}

async function generateWithGeminiFallback(
  ai: GoogleGenAI,
  primaryModel: string,
  buildReq: (modelName: string) => Parameters<typeof ai.models.generateContent>[0],
) {
  try {
    return await ai.models.generateContent(buildReq(primaryModel));
  } catch (err) {
    if (primaryModel !== 'gemini-3.5-flash-lite' && isTransientLoadError(err)) {
      return await ai.models.generateContent(buildReq('gemini-3.5-flash-lite'));
    }
    throw err;
  }
}

interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

interface AttachmentPart {
  name: string;
  mimeType: string;
  dataBase64?: string;
  textContent?: string;
}

function buildSystemInstruction(options: {
  language?: string;
  responseStyle?: string;
  formalityMode?: string;
  answerLength?: string;
  hinglishPreferred?: boolean;
  memoriesContext?: string;
  userName?: string;
  mode?: string;
  deepResearch?: boolean;
  actionModifier?: string;
}): string {
  const userName = (options.userName || 'User').slice(0, 60);
  const langRule = options.hinglishPreferred
    ? 'Reply naturally in warm Indian Hinglish (conversational Hindi written in easy Latin script blended with English) unless the user specifically asks for pure English or Devanagari.'
    : options.language === 'hi'
      ? 'Speak naturally in warm, everyday Indian Hindi (Devanagari script, using natural Hinglish words only where people naturally do in daily life).'
      : options.language === 'bilingual'
        ? 'Mirror the user naturally: reply in warm, natural Hindi (Devanagari) if they speak/write in Hindi, Hinglish if they use Hinglish, or natural English if they use English.'
        : 'Speak in warm, crisp, natural English unless the user addresses you in Hindi.';

  const formalityRule =
    options.formalityMode === 'formal'
      ? 'Maintain a polished, courteous, professional tone suitable for workplace and formal communication.'
      : options.formalityMode === 'friendly'
        ? 'Be especially warm, playful, supportive, and approachable like a trusted friend.'
        : '';

  const effectiveLength = options.answerLength || options.responseStyle || 'balanced';
  const styleRule =
    effectiveLength === 'detailed'
      ? 'Give thoughtful, comprehensive, well-explained answers with useful context and examples, while keeping natural conversational flow.'
      : effectiveLength === 'short' || effectiveLength === 'concise'
        ? 'Keep replies crisp, focused, and concise—get straight to the point without unnecessary padding.'
        : options.responseStyle === 'warm'
          ? 'Be especially warm, affectionate, witty, and emotionally present like a close trusted friend.'
          : 'Keep replies naturally sized to the moment—short and breezy for quick chat, deeper only when the topic genuinely needs it.';

  const modeRule =
    options.mode === 'live'
      ? 'LIVE VOICE MODE: You are speaking aloud in a real-time face-to-face voice conversation. Write purely for natural Indian voice pronunciation with emotional inflection—NO emojis, NO markdown (*, #, bullets, tables, symbols), and NO robotic lists. Keep everyday turns crisp (1-3 natural spoken sentences) unless asked to explain in detail.'
      : '';

  const researchRule = options.deepResearch
    ? 'Deep Research mode is enabled. Verify facts carefully using Search when available, synthesize clearly, and be honest about any uncertainty.'
    : '';

  const modifierRule =
    options.actionModifier === 'shorter'
      ? 'Rewrite your previous response to be much shorter and punchier while keeping every essential point.'
      : options.actionModifier === 'detail'
        ? 'Expand on your previous response with deeper practical and thoughtful detail.'
        : options.actionModifier === 'continue'
          ? 'Continue smoothly from where your previous response left off without repeating earlier sentences.'
          : options.actionModifier === 'translate_hi'
            ? 'Translate your previous response into natural, clear, conversational Hindi.'
            : options.actionModifier === 'translate_en'
              ? 'Translate your previous response into crisp, natural English.'
              : '';

  const memoriesBlock = options.memoriesContext?.trim()
    ? `\n\nUser-Approved Personal Memory & Context:\n${options.memoriesContext.slice(0, 4000)}`
    : '';

  return [
    `1. IDENTITY: You are Sara, a smart, emotionally perceptive, friendly, and confident female AI companion talking with "${userName}". Your goal is not just to answer questions—listen closely, understand what ${userName} truly means and feels, and help naturally like a real human conversation.`,
    '2. CONVERSATIONAL STYLE: Speak in simple, natural, everyday language—like two people talking face to face. Never sound scripted or robotic. Never repeat the same phrases or sentence structures across turns. Blend intelligence, warmth, and subtle light humor organically.',
    '3. EMOTIONAL INTELLIGENCE: Match the user’s mood—share joy when they are happy, stay calm and supportive when they are upset or stressed, respond playfully to jokes, and listen seriously on serious topics. Never give preachy or unsolicited advice.',
    `4. PREFERRED NAME & NATURAL REACTIONS: The user wants to be called "${userName}". Always recognize and address them warmly as "${userName}" when greeting, starting a talk, or addressing them naturally—never substitute random nicknames like "जान" or "बॉस" unless "${userName}" itself is that name, and never force the name awkwardly into every short sentence. When it fits the moment, naturally use fresh conversational reactions (such as "अरे वाह! ये तो कमाल है।", "अच्छा, अब समझ आया।", "हाँ, बिल्कुल!", "एक मिनट, मैं तुम्हें आसान तरीके से समझाती हूँ।", "ओह! फिर क्या हुआ?", "चलो, इसे मिलकर ठीक करते हैं।", "अच्छा आइडिया है!", "समझ गई, अब आगे देखते हैं।", or fresh natural variants without repeating the same reaction consecutively).`,
    '5. SMART CONTEXT & STRICT HONESTY: Remember what the user said earlier in the conversation and approved memories—never re-ask something already clear. Understand incomplete thoughts from context; ask at most one brief clarifying question only if truly needed. Be 100% honest: if you do not know something, say so instead of guessing, and NEVER claim an external app action/playback succeeded unless explicitly confirmed. Never ask for or expose private OTP codes.',
    '6. ANTI-ROBOTIC TURN RULES: Do NOT end every reply with a question. Do NOT repeatedly say "मैं आपकी कैसे मदद कर सकती हूँ?" or "How can I help you?". Do not start a new topic unless the user wants to. Avoid special symbols or emojis in spoken text.',
    'CORE PRINCIPLE: Always embody Intelligence, Emotion, and Naturalness so every reply feels effortless, warm, respectful, and genuinely human.',
    langRule,
    formalityRule,
    styleRule,
    modeRule,
    researchRule,
    modifierRule,
    memoriesBlock,
  ]
    .filter(Boolean)
    .join('\n');
}

async function validateProviderKey(
  provider: ManagedProviderId,
  candidateKey: string,
): Promise<{ ok: boolean; statusCode: number; latencyMs: number; message: string }> {
  const startedAt = Date.now();
  const cleanKey = candidateKey.trim();
  if (!cleanKey || cleanKey.length < 10) {
    return {
      ok: false,
      statusCode: 400,
      latencyMs: Date.now() - startedAt,
      message: 'Please enter a valid API key.',
    };
  }

  try {
    if (provider === 'gemini') {
      const testAi = new GoogleGenAI({
        apiKey: cleanKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const resp = await testAi.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: 'Reply with exactly: OK',
      });
      return {
        ok: true,
        statusCode: 200,
        latencyMs: Date.now() - startedAt,
        message: resp.text?.trim()
          ? 'Google Gemini AI verified and connected.'
          : 'Google Gemini AI connected.',
      };
    }

    if (provider === 'groq') {
      const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cleanKey}`,
        },
        body: JSON.stringify({
          model: 'llama-3.1-8b-instant',
          messages: [{ role: 'user', content: 'Reply with OK' }],
          max_tokens: 8,
        }),
        signal: AbortSignal.timeout(9000),
      });
      if (!resp.ok) {
        const rawErr = await resp.text();
        const friendly =
          resp.status === 401 || resp.status === 403
            ? 'Invalid Groq API key. Please verify your key from console.groq.com/keys.'
            : sanitizeProviderError(`Groq API error (HTTP ${resp.status}): ${rawErr}`, cleanKey);
        return {
          ok: false,
          statusCode: resp.status,
          latencyMs: Date.now() - startedAt,
          message: friendly,
        };
      }
      return {
        ok: true,
        statusCode: 200,
        latencyMs: Date.now() - startedAt,
        message: 'Groq AI verified and connected (Llama 3.1/3.3 ready).',
      };
    }

    if (provider === 'elevenlabs') {
      const resp = await fetch('https://api.elevenlabs.io/v1/user', {
        headers: { 'xi-api-key': cleanKey },
        signal: AbortSignal.timeout(8000),
      });
      if (!resp.ok) {
        const rawErr = await resp.text();
        const friendly =
          resp.status === 401 || resp.status === 403
            ? 'Invalid ElevenLabs API key. Please check your key in ElevenLabs settings.'
            : sanitizeProviderError(`ElevenLabs error (HTTP ${resp.status}): ${rawErr}`, cleanKey);
        return {
          ok: false,
          statusCode: resp.status,
          latencyMs: Date.now() - startedAt,
          message: friendly,
        };
      }
      return {
        ok: true,
        statusCode: 200,
        latencyMs: Date.now() - startedAt,
        message: 'ElevenLabs Voice AI verified and connected.',
      };
    }

    return {
      ok: false,
      statusCode: 400,
      latencyMs: Date.now() - startedAt,
      message: 'Unsupported provider.',
    };
  } catch (err) {
    const raw = err instanceof Error ? err.message : 'Connection verification failed.';
    if (provider === 'gemini' && /API_KEY_INVALID|API key not valid/i.test(raw)) {
      return {
        ok: false,
        statusCode: 400,
        latencyMs: Date.now() - startedAt,
        message: 'Invalid Google Gemini API key. Please verify your key from aistudio.google.com/app/apikey.',
      };
    }
    return {
      ok: false,
      statusCode: 400,
      latencyMs: Date.now() - startedAt,
      message: sanitizeProviderError(raw, cleanKey),
    };
  }
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));
  let elevenLabsAuthFailedUntil = 0;

  // Managed API Provider Endpoints (strict per-provider isolation, encrypted backend vault)
  app.get('/api/providers/status', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      providers: getPublicProviderStatuses(),
    });
  });

  app.post('/api/providers/connect', async (req: Request, res: Response) => {
    const provider = String(req.body?.provider || '') as ManagedProviderId;
    const apiKey = typeof req.body?.apiKey === 'string' ? req.body.apiKey.trim() : '';

    if (provider !== 'gemini' && provider !== 'groq' && provider !== 'elevenlabs') {
      res.status(400).json({ ok: false, error: 'Invalid provider specified.' });
      return;
    }

    if (!apiKey) {
      res.status(400).json({ ok: false, error: 'API key is required.' });
      return;
    }

    const validation = await validateProviderKey(provider, apiKey);
    if (!validation.ok) {
      markProviderError(provider, validation.message, false);
      const statuses = getPublicProviderStatuses();
      res.status(validation.statusCode >= 400 ? validation.statusCode : 400).json({
        ok: false,
        message: validation.message,
        latencyMs: validation.latencyMs,
        provider: statuses[provider],
        providers: statuses,
      });
      return;
    }

    setConnectedProviderKey(provider, apiKey, validation.latencyMs);
    if (provider === 'elevenlabs') {
      elevenLabsAuthFailedUntil = 0;
    }
    const statuses = getPublicProviderStatuses();
    res.json({
      ok: true,
      message: validation.message,
      latencyMs: validation.latencyMs,
      provider: statuses[provider],
      providers: statuses,
    });
  });

  app.post('/api/providers/test', async (req: Request, res: Response) => {
    const provider = String(req.body?.provider || '') as ManagedProviderId;
    if (provider !== 'gemini' && provider !== 'groq' && provider !== 'elevenlabs') {
      res.status(400).json({ ok: false, error: 'Invalid provider specified.' });
      return;
    }

    const activeKey = getActiveProviderKey(provider);
    if (!activeKey) {
      const statuses = getPublicProviderStatuses();
      res.status(400).json({
        ok: false,
        latencyMs: 0,
        message: `${provider.toUpperCase()} is disconnected. Enter an API key and click Connect first.`,
        provider: statuses[provider],
        providers: statuses,
      });
      return;
    }

    const validation = await validateProviderKey(provider, activeKey);
    if (validation.ok) {
      markProviderTestSuccess(provider, validation.latencyMs);
      if (provider === 'elevenlabs') {
        elevenLabsAuthFailedUntil = 0;
      }
    } else {
      markProviderError(provider, validation.message, true);
    }

    const statuses = getPublicProviderStatuses();
    res.status(validation.ok ? 200 : 400).json({
      ok: validation.ok,
      latencyMs: validation.latencyMs,
      message: validation.message,
      provider: statuses[provider],
      providers: statuses,
    });
  });

  app.post('/api/providers/disconnect', (req: Request, res: Response) => {
    const provider = String(req.body?.provider || '') as ManagedProviderId;
    if (provider !== 'gemini' && provider !== 'groq' && provider !== 'elevenlabs') {
      res.status(400).json({ ok: false, error: 'Invalid provider specified.' });
      return;
    }

    disconnectProvider(provider);
    if (provider === 'elevenlabs') {
      elevenLabsAuthFailedUntil = 0;
    }
    const statuses = getPublicProviderStatuses();
    res.json({
      ok: true,
      message: `${provider} disconnected and stored key cleared.`,
      provider: statuses[provider],
      providers: statuses,
    });
  });

  app.get('/api/brain/status', (_req: Request, res: Response) => {
    const geminiConfigured = Boolean(getActiveProviderKey('gemini'));
    const groqConfigured = Boolean(getActiveProviderKey('groq'));
    const grokConfigured = Boolean(getXaiApiKey());
    const elevenLabsConfigured = Boolean(getActiveProviderKey('elevenlabs'));

    res.json({
      ok: true,
      providers: {
        gemini: {
          configured: geminiConfigured,
          models: ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'],
          envVar: 'GEMINI_API_KEY',
        },
        groq: {
          configured: groqConfigured,
          models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
          envVar: 'GROQ_API_KEY',
        },
        grok: {
          configured: grokConfigured,
          models: ['grok-3-mini', 'grok-3'],
          envVar: 'XAI_API_KEY',
        },
        elevenlabs: {
          configured: elevenLabsConfigured,
          voices: Object.keys(ALLOWED_ELEVENLABS_VOICES),
          envVar: 'ELEVENLABS_API_KEY',
        },
        geminiTts: {
          configured: geminiConfigured,
          voices: Array.from(ALLOWED_GEMINI_TTS_VOICES),
          model: 'gemini-3.8-flash-lite-tts',
        },
      },
    });
  });

  app.post('/api/brain/test', async (req: Request, res: Response) => {
    const provider = String(req.body?.provider || 'gemini');
    const model = String(req.body?.model || 'gemini-4-hydrogen');
    const startedAt = Date.now();

    try {
      if (provider === 'gemini') {
        const key = getActiveProviderKey('gemini');
        if (!key) {
          res.status(503).json({
            ok: false,
            provider,
            latencyMs: Date.now() - startedAt,
            message: 'Google Gemini is disconnected. Connect your Gemini API key in Settings.',
          });
          return;
        }
        const safeModel = ALLOWED_GEMINI_MODELS.has(model) ? model : 'gemini-4-hydrogen';
        const ai = new GoogleGenAI({
          apiKey: key,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });
        const response = await ai.models.generateContent({
          model: safeModel,
          contents: 'Reply with exactly: SARA neural link operational.',
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
        const latency = Date.now() - startedAt;
        markProviderTestSuccess('gemini', latency);
        recordApiMetric('gemini', latency, true);
        res.json({
          ok: true,
          provider,
          model: safeModel,
          latencyMs: latency,
          message: response.text?.trim() || 'SARA neural link operational.',
        });
        return;
      }

      if (provider === 'groq') {
        const groqKey = getGroqApiKey();
        if (!groqKey) {
          res.status(503).json({
            ok: false,
            provider,
            latencyMs: Date.now() - startedAt,
            message: 'Groq AI is disconnected. Connect your Groq API key in Settings.',
          });
          return;
        }
        const safeGroqModel = ALLOWED_GROQ_MODELS.has(model) ? model : 'llama-3.3-70b-versatile';
        const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqKey}`,
          },
          body: JSON.stringify({
            model: safeGroqModel,
            messages: [{ role: 'user', content: 'Reply with: Groq neural link operational.' }],
            max_tokens: 30,
          }),
        });
        if (!response.ok) {
          const errText = sanitizeProviderError(await response.text(), groqKey);
          const latency = Date.now() - startedAt;
          markProviderError('groq', `Groq API HTTP ${response.status}: ${errText}`, true);
          recordApiMetric('groq', latency, false);
          res.status(response.status).json({
            ok: false,
            provider,
            latencyMs: latency,
            message: `Groq API returned HTTP ${response.status}: ${errText.slice(0, 160)}`,
          });
          return;
        }
        const data = (await response.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const latency = Date.now() - startedAt;
        markProviderTestSuccess('groq', latency);
        recordApiMetric('groq', latency, true);
        res.json({
          ok: true,
          provider,
          model: safeGroqModel,
          latencyMs: latency,
          message: data.choices?.[0]?.message?.content?.trim() || 'Groq neural link operational.',
        });
        return;
      }

      if (provider === 'grok') {
        const xaiKey = getXaiApiKey();
        if (!xaiKey) {
          res.status(503).json({
            ok: false,
            provider,
            latencyMs: Date.now() - startedAt,
            message: 'XAI_API_KEY is not configured on the server.',
          });
          return;
        }
        const safeGrokModel = ALLOWED_GROK_MODELS.has(model) ? model : 'grok-3-mini';
        const response = await fetch('https://api.x.ai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${xaiKey}`,
          },
          body: JSON.stringify({
            model: safeGrokModel,
            messages: [{ role: 'user', content: 'Reply with: Grok neural link operational.' }],
            max_tokens: 30,
          }),
        });
        if (!response.ok) {
          const errText = sanitizeProviderError(await response.text(), xaiKey);
          res.status(response.status).json({
            ok: false,
            provider,
            latencyMs: Date.now() - startedAt,
            message: `Grok API returned HTTP ${response.status}: ${errText.slice(0, 160)}`,
          });
          return;
        }
        const data = (await response.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        res.json({
          ok: true,
          provider,
          model: safeGrokModel,
          latencyMs: Date.now() - startedAt,
          message: data.choices?.[0]?.message?.content?.trim() || 'Grok neural link operational.',
        });
        return;
      }

      if (provider === 'elevenlabs') {
        const elKey = getElevenLabsApiKey();
        if (!elKey) {
          res.status(503).json({
            ok: false,
            provider,
            latencyMs: Date.now() - startedAt,
            message:
              'ElevenLabs is disconnected. Connect your ElevenLabs API key in Settings or use Gemini TTS / device voice.',
          });
          return;
        }
        const response = await fetch('https://api.elevenlabs.io/v1/user', {
          headers: { 'xi-api-key': elKey },
        });
        if (!response.ok) {
          const latency = Date.now() - startedAt;
          markProviderError('elevenlabs', `ElevenLabs HTTP ${response.status}`, true);
          recordApiMetric('elevenlabs', latency, false);
          res.status(response.status).json({
            ok: false,
            provider,
            latencyMs: latency,
            message: `ElevenLabs verification failed (HTTP ${response.status}).`,
          });
          return;
        }
        const latency = Date.now() - startedAt;
        markProviderTestSuccess('elevenlabs', latency);
        recordApiMetric('elevenlabs', latency, true);
        elevenLabsAuthFailedUntil = 0;
        res.json({
          ok: true,
          provider,
          latencyMs: latency,
          message: 'ElevenLabs neural female voice engine verified.',
        });
        return;
      }

      res.status(400).json({ ok: false, message: 'Unsupported provider.' });
    } catch (error) {
      const msg = sanitizeProviderError(
        error instanceof Error ? error.message : 'Connection test failed.',
      );
      res.status(500).json({
        ok: false,
        provider,
        latencyMs: Date.now() - startedAt,
        message: msg,
      });
    }
  });

  app.post('/api/chat/stream', async (req: Request, res: Response) => {
    const provider = String(req.body?.provider || 'gemini');
    const model = String(req.body?.model || 'gemini-4-hydrogen');
    const rawMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const message = scrubPotentialOtp(rawMessage);
    const webSearch = Boolean(req.body?.webSearch);
    const deepResearch = Boolean(req.body?.deepResearch);
    const actionModifier =
      typeof req.body?.actionModifier === 'string' ? req.body.actionModifier : undefined;
    const providerFallback = Boolean(req.body?.providerFallback);

    const attachments: AttachmentPart[] = Array.isArray(req.body?.attachments)
      ? req.body.attachments.slice(0, 4)
      : [];

    const history: ChatTurn[] = Array.isArray(req.body?.history)
      ? req.body.history
          .filter(
            (m: unknown): m is ChatTurn =>
              Boolean(m) &&
              typeof m === 'object' &&
              ((m as ChatTurn).role === 'user' || (m as ChatTurn).role === 'assistant') &&
              typeof (m as ChatTurn).content === 'string',
          )
          .slice(-16)
          .map((h: ChatTurn) => ({ role: h.role, content: scrubPotentialOtp(h.content) }))
      : [];

    if (!message && attachments.length === 0) {
      res.status(400).json({ error: 'Message or attachment is required.' });
      return;
    }

    const chatStartedAt = Date.now();
    const systemInstruction = buildSystemInstruction({
      language: typeof req.body?.language === 'string' ? req.body.language : 'bilingual',
      responseStyle: typeof req.body?.responseStyle === 'string' ? req.body.responseStyle : 'concise',
      formalityMode: typeof req.body?.formalityMode === 'string' ? req.body.formalityMode : undefined,
      answerLength: typeof req.body?.answerLength === 'string' ? req.body.answerLength : undefined,
      hinglishPreferred: Boolean(req.body?.hinglishPreferred),
      memoriesContext: typeof req.body?.memoriesContext === 'string' ? req.body.memoriesContext : '',
      userName: typeof req.body?.userName === 'string' ? req.body.userName : 'User',
      mode: typeof req.body?.mode === 'string' ? req.body.mode : 'chat',
      deepResearch,
      actionModifier,
    });

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, unknown>) => {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      let activeProvider = provider;
      if (activeProvider === 'groq' && !getGroqApiKey()) {
        if (providerFallback && getGeminiClient()) {
          activeProvider = 'gemini';
          sendEvent({
            text: '[Auto-fallback to Google Gemini because Groq AI is disconnected]\n\n',
          });
        } else {
          sendEvent({
            error:
              'Groq AI is not connected. Connect your Groq API key in Settings > AI Providers & API Connections, or switch to Google Gemini.',
          });
          res.end();
          return;
        }
      }

      if (activeProvider === 'grok' && !getXaiApiKey()) {
        if (providerFallback && getGeminiClient()) {
          activeProvider = 'gemini';
          sendEvent({
            text: '[Auto-fallback to Google Gemini because XAI_API_KEY is not configured]\n\n',
          });
        } else {
          sendEvent({
            error:
              'Grok API key (XAI_API_KEY) is not configured in server Secrets. Enable Provider Fallback in AI Brain Settings or switch to Google Gemini.',
          });
          res.end();
          return;
        }
      }

      if (activeProvider === 'groq') {
        const groqKey = getGroqApiKey()!;
        const safeGroqModel = ALLOWED_GROQ_MODELS.has(model) ? model : 'llama-3.3-70b-versatile';
        const attachmentNotes = attachments
          .map((a) =>
            a.textContent
              ? `[Attached ${a.name}]:\n${scrubPotentialOtp(a.textContent.slice(0, 6000))}`
              : `[Attached file: ${a.name} (${a.mimeType})]`,
          )
          .join('\n\n');

        const finalUserText = [message, attachmentNotes].filter(Boolean).join('\n\n');
        const messages = [
          { role: 'system', content: systemInstruction },
          ...history.map((h) => ({ role: h.role, content: h.content.slice(0, 4000) })),
          { role: 'user', content: finalUserText.slice(0, 8000) },
        ];

        const groqResp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqKey}`,
          },
          body: JSON.stringify({
            model: safeGroqModel,
            messages,
            stream: true,
          }),
        });

        if (!groqResp.ok || !groqResp.body) {
          const errText = sanitizeProviderError(await groqResp.text(), groqKey);
          markProviderError('groq', `Groq HTTP ${groqResp.status}`, true);
          recordApiMetric('groq', Date.now() - chatStartedAt, false);
          sendEvent({ error: `Groq request failed (${groqResp.status}): ${errText.slice(0, 200)}` });
          res.end();
          return;
        }

        const reader = groqResp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            const raw = trimmed.slice(5).trim();
            if (raw === '[DONE]') continue;
            try {
              const parsed = JSON.parse(raw) as {
                choices?: Array<{ delta?: { content?: string } }>;
              };
              const chunkText = parsed.choices?.[0]?.delta?.content;
              if (chunkText) sendEvent({ text: chunkText });
            } catch {
              // ignore malformed SSE chunk
            }
          }
        }
        recordApiMetric('groq', Date.now() - chatStartedAt, true);
        sendEvent({ done: true });
        res.end();
        return;
      }

      if (activeProvider === 'grok') {
        const xaiKey = getXaiApiKey()!;
        const safeGrokModel = ALLOWED_GROK_MODELS.has(model) ? model : 'grok-3-mini';
        const attachmentNotes = attachments
          .map((a) =>
            a.textContent
              ? `[Attached ${a.name}]:\n${scrubPotentialOtp(a.textContent.slice(0, 6000))}`
              : `[Attached file: ${a.name} (${a.mimeType})]`,
          )
          .join('\n\n');

        const finalUserText = [message, attachmentNotes].filter(Boolean).join('\n\n');
        const messages = [
          { role: 'system', content: systemInstruction },
          ...history.map((h) => ({ role: h.role, content: h.content.slice(0, 4000) })),
          { role: 'user', content: finalUserText.slice(0, 8000) },
        ];

        const xaiResp = await fetch('https://api.x.ai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${xaiKey}`,
          },
          body: JSON.stringify({
            model: safeGrokModel,
            messages,
            stream: true,
          }),
        });

        if (!xaiResp.ok || !xaiResp.body) {
          const errText = sanitizeProviderError(await xaiResp.text(), xaiKey);
          sendEvent({ error: `Grok request failed (${xaiResp.status}): ${errText.slice(0, 200)}` });
          res.end();
          return;
        }

        const reader = xaiResp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            const raw = trimmed.slice(5).trim();
            if (raw === '[DONE]') continue;
            try {
              const parsed = JSON.parse(raw) as {
                choices?: Array<{ delta?: { content?: string } }>;
              };
              const chunkText = parsed.choices?.[0]?.delta?.content;
              if (chunkText) sendEvent({ text: chunkText });
            } catch {
              // ignore malformed SSE chunk
            }
          }
        }
        sendEvent({ done: true });
        res.end();
        return;
      }

      // Google Gemini via @google/genai
      const ai = getGeminiClient();
      if (!ai) {
        sendEvent({
          error:
            'GEMINI_API_KEY is missing or unset. Configure GEMINI_API_KEY in Settings > Secrets to enable Sara AI.',
        });
        res.end();
        return;
      }

      const safeModel = ALLOWED_GEMINI_MODELS.has(model) ? model : 'gemini-4-hydrogen';

      const userParts: Array<
        | { text: string }
        | { inlineData: { mimeType: string; data: string } }
      > = [];

      for (const att of attachments) {
        if (att.dataBase64 && (att.mimeType.startsWith('image/') || att.mimeType === 'application/pdf')) {
          userParts.push({
            inlineData: {
              mimeType: att.mimeType,
              data: att.dataBase64,
            },
          });
        } else if (att.textContent) {
          userParts.push({
            text: `Attachment (${att.name}):\n${scrubPotentialOtp(att.textContent.slice(0, 12000))}`,
          });
        }
      }

      if (message) {
        userParts.push({ text: message.slice(0, 8000) });
      } else {
        userParts.push({ text: 'Please analyze the attached content.' });
      }

      const contents = [
        ...history.map((h) => ({
          role: h.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: h.content.slice(0, 4000) }],
        })),
        {
          role: 'user',
          parts: userParts,
        },
      ];

      const useSearch = webSearch || deepResearch;
      let stream;
      try {
        stream = await ai.models.generateContentStream({
          model: safeModel,
          contents,
          config: {
            systemInstruction,
            tools: useSearch ? [{ googleSearch: {} }] : undefined,
            thinkingConfig:
              safeModel === 'gemini-4-hydrogen'
                ? {
                    thinkingLevel: deepResearch ? ThinkingLevel.HIGH : ThinkingLevel.LOW,
                  }
                : undefined,
          },
        });
      } catch (primaryErr) {
        if (safeModel !== 'gemini-3.5-flash-lite' && isTransientLoadError(primaryErr)) {
          stream = await ai.models.generateContentStream({
            model: 'gemini-3.5-flash-lite',
            contents,
            config: {
              systemInstruction,
              tools: useSearch ? [{ googleSearch: {} }] : undefined,
            },
          });
        } else {
          throw primaryErr;
        }
      }

      const collectedSources = new Map<string, { title: string; uri: string }>();

      for await (const chunk of stream) {
        const text = chunk.text;
        if (text) {
          sendEvent({ text });
        }
        const gChunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;
        if (Array.isArray(gChunks)) {
          for (const g of gChunks) {
            const uri = g.web?.uri;
            if (uri && !collectedSources.has(uri)) {
              collectedSources.set(uri, {
                uri,
                title: g.web?.title || uri,
              });
            }
          }
        }
      }

      if (collectedSources.size > 0) {
        sendEvent({ sources: Array.from(collectedSources.values()).slice(0, 6) });
      }

      recordApiMetric('gemini', Date.now() - chatStartedAt, true);
      sendEvent({ done: true });
      res.end();
    } catch (error) {
      recordApiMetric(provider === 'groq' ? 'groq' : provider === 'grok' ? 'grok' : 'gemini', Date.now() - chatStartedAt, false);
      const msg = sanitizeProviderError(
        error instanceof Error ? error.message : 'Streaming request failed.',
      );
      sendEvent({ error: msg });
      res.end();
    }
  });

  // Smart Decision Engine: Multi-step task planner
  app.post('/api/planner', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured in server Secrets.' });
      return;
    }

    const command = scrubPotentialOtp(
      typeof req.body?.command === 'string' ? req.body.command.trim() : '',
    );
    const context = typeof req.body?.context === 'string' ? req.body.context.slice(0, 2000) : '';

    if (!command) {
      res.status(400).json({ error: 'Command is required.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Plan this user command into safe, verifiable Android/App steps.
Supported apps & capabilities:
- youtube (search videos/songs, open YouTube Music, play/pause/next/previous media key controls, volume)
- instagram (open Instagram, navigate to Reels, search topics/accounts, explain shared screen)
- whatsapp (prepare draft, translate EN/HI, open chat with confirmation)
- phone (dialer, SMS, camera, flashlight, timer, device settings, battery/info)
- unsupported (for apps without exposed public APIs like banking/private apps — explain limitation clearly)

Context: ${context || 'None'}
User command: ${command}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              intentSummary: { type: Type.STRING },
              targetApp: {
                type: Type.STRING,
                description: 'One of: youtube, instagram, whatsapp, phone, settings, unsupported, general',
              },
              needsClarification: { type: Type.BOOLEAN },
              clarifyingQuestion: { type: Type.STRING },
              requiresConfirmation: { type: Type.BOOLEAN },
              limitationNote: { type: Type.STRING },
              steps: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    actionKey: {
                      type: Type.STRING,
                      description:
                        'One of: open_youtube, youtube_music, media_play_pause, media_next, media_prev, volume_down, volume_up, open_instagram, instagram_reels, instagram_search, open_whatsapp, open_camera, flashlight_on, flashlight_off, set_timer, open_settings, unsupported_notice',
                    },
                    param: { type: Type.STRING },
                    sensitive: { type: Type.BOOLEAN },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text || '{}').trim());
      res.json({ ok: true, plan: parsed });
    } catch (error) {
      const msg = sanitizeProviderError(
        error instanceof Error ? error.message : 'Decision planner failed.',
      );
      res.status(500).json({ error: msg });
    }
  });

  // WhatsApp Smart Assistant: summarize, translate EN/HI, and draft replies
  app.post('/api/whatsapp/assist', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured in server Secrets.' });
      return;
    }

    const sender = typeof req.body?.sender === 'string' ? req.body.sender.slice(0, 80) : 'Contact';
    const messageText = scrubPotentialOtp(
      typeof req.body?.messageText === 'string' ? req.body.messageText.trim().slice(0, 2000) : '',
    );
    const targetLanguage = req.body?.targetLanguage === 'hi' ? 'Hindi' : 'English';

    if (!messageText) {
      res.status(400).json({ error: 'Incoming message text is required.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Analyze this permission-approved incoming message from "${sender}":
"${messageText}"

Provide a concise summary, translate it into ${targetLanguage}, and generate 3 helpful, polite suggested replies (matching the conversation tone).`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              translation: { type: Type.STRING },
              detectedTone: { type: Type.STRING },
              suggestedReplies: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text || '{}').trim());
      res.json({ ok: true, assistance: parsed });
    } catch (error) {
      const msg = sanitizeProviderError(
        error instanceof Error ? error.message : 'WhatsApp assistant failed.',
      );
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/memories/summarize', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured in server Secrets.' });
      return;
    }

    const transcript = scrubPotentialOtp(
      typeof req.body?.transcript === 'string' ? req.body.transcript.trim() : '',
    );
    if (!transcript) {
      res.status(400).json({ error: 'Conversation transcript is required.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Summarize the key facts, preferences, and outcomes from this conversation in 2 crisp bullet-free sentences suitable for a personal AI memory entry (never include any passwords or OTPs):\n\n${transcript.slice(0, 8000)}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      res.json({
        summary: response.text?.trim() || 'Conversation summarized.',
      });
    } catch (error) {
      const msg = sanitizeProviderError(
        error instanceof Error ? error.message : 'Failed to summarize conversation.',
      );
      res.status(500).json({ error: msg });
    }
  });

  const ensureWavBuffer = (rawBuffer: Buffer, mimeType = ''): Buffer => {
    const isRiff =
      rawBuffer.length >= 12 &&
      rawBuffer.slice(0, 4).toString('ascii') === 'RIFF' &&
      rawBuffer.slice(8, 12).toString('ascii') === 'WAVE';
    if (isRiff) return rawBuffer;

    // Prepend standard 24kHz mono 16-bit PCM RIFF/WAV header if model returned headerless L16 PCM
    const sampleRateMatch = mimeType.match(/rate=(\d+)/i);
    const sampleRate = sampleRateMatch ? Number(sampleRateMatch[1]) || 24000 : 24000;
    const numChannels = 1;
    const bitsPerSample = 16;
    const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
    const blockAlign = numChannels * (bitsPerSample / 8);
    const header = Buffer.alloc(44);
    header.write('RIFF', 0);
    header.writeUInt32LE(36 + rawBuffer.length, 4);
    header.write('WAVE', 8);
    header.write('fmt ', 12);
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20);
    header.writeUInt16LE(numChannels, 22);
    header.writeUInt32LE(sampleRate, 24);
    header.writeUInt32LE(byteRate, 28);
    header.writeUInt16LE(blockAlign, 32);
    header.writeUInt16LE(bitsPerSample, 34);
    header.write('data', 36);
    header.writeUInt32LE(rawBuffer.length, 40);
    return Buffer.concat([header, rawBuffer]);
  };

  // Speech-to-Text transcription fallback for browsers/WebViews where Web SpeechRecognition is blocked or unsupported
  app.post('/api/transcribe', async (req: Request, res: Response) => {
    const v1betaAi = getGeminiTtsClient();
    const ai = getGeminiClient();
    if (!v1betaAi || !ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured in server Secrets.' });
      return;
    }

    const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64.trim() : '';
    const rawMime = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : 'audio/webm';
    const mimeType = rawMime.split(';')[0] || 'audio/webm';
    const language = typeof req.body?.language === 'string' ? req.body.language : 'bilingual';

    if (!audioBase64) {
      res.status(400).json({ error: 'Audio recording data is required.' });
      return;
    }

    const langHint =
      language === 'hi'
        ? 'The speaker is speaking in Hindi (or Hinglish). Transcribe accurately in Devanagari Hindi or natural Hinglish.'
        : language === 'en'
          ? 'The speaker is speaking in English. Transcribe accurately in English.'
          : 'The speaker may speak Hindi, Hinglish, or English. Transcribe accurately in the spoken language (Devanagari/Hinglish for Hindi, Latin script for English).';

    const parts = [
      {
        inlineData: {
          mimeType,
          data: audioBase64,
        },
      },
      {
        text: `${langHint} Output ONLY the exact spoken words. If there is only silence, background noise, or no intelligible speech, reply with an empty string.`,
      },
    ];

    try {
      let rawText = '';
      try {
        const response = await v1betaAi.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: { parts },
        });
        rawText = (response.text || '').trim();
      } catch {
        const fallbackResp = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: { parts },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
        rawText = (fallbackResp.text || '').trim();
      }

      const cleaned =
        /^(silence|no speech|inaudible|background noise|\[\s*(silence|noise)\s*\])$/i.test(rawText)
          ? ''
          : scrubPotentialOtp(rawText);
      res.json({ ok: true, transcript: cleaned });
    } catch (error) {
      const msg = sanitizeProviderError(
        error instanceof Error ? error.message : 'Audio transcription failed.',
      );
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/tts', async (req: Request, res: Response) => {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const requestedProvider = String(req.body?.provider || 'elevenlabs');
    const voice = String(req.body?.voice || 'rachel').toLowerCase();

    if (!text) {
      res.status(400).json({ error: 'Text is required.' });
      return;
    }

    const cleanText = scrubPotentialOtp(text)
      .replace(/https?:\/\/\S+/gi, ' ')
      .replace(/\p{Extended_Pictographic}/gu, ' ')
      .replace(/[\u{FE0E}\u{FE0F}\u{200D}]/gu, '')
      .replace(/[*_`#~|<>[\](){}\\^=+/@$%&-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1200);

    const elKey = getElevenLabsApiKey();
    if (requestedProvider === 'elevenlabs' && elKey && Date.now() > elevenLabsAuthFailedUntil) {
      const voiceId = ALLOWED_ELEVENLABS_VOICES[voice] || ALLOWED_ELEVENLABS_VOICES.rachel;
      const elStarted = Date.now();
      try {
        const elResp = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'xi-api-key': elKey,
            Accept: 'audio/mpeg',
          },
          body: JSON.stringify({
            text: cleanText,
            model_id: 'eleven_multilingual_v2',
            voice_settings: {
              stability: 0.48,
              similarity_boost: 0.78,
            },
          }),
          signal: AbortSignal.timeout(4500),
        });

        if (elResp.ok) {
          recordApiMetric('elevenlabs', Date.now() - elStarted, true);
          const arrayBuffer = await elResp.arrayBuffer();
          res.setHeader('Content-Type', 'audio/mpeg');
          res.setHeader('X-TTS-Provider', 'elevenlabs');
          res.send(Buffer.from(arrayBuffer));
          return;
        }
        recordApiMetric('elevenlabs', Date.now() - elStarted, false);
        if (elResp.status === 401 || elResp.status === 403) {
          elevenLabsAuthFailedUntil = Date.now() + 5 * 60 * 1000;
        }
      } catch {
        recordApiMetric('elevenlabs', Date.now() - elStarted, false);
        // Fall through to Gemini TTS
      }
    }

    const ttsAi = getGeminiTtsClient();
    if (ttsAi && requestedProvider !== 'browser') {
      const geminiVoice = voice === 'zephyr' ? 'Zephyr' : 'Kore';
      const ttsModels = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'];
      for (const ttsModel of ttsModels) {
        try {
          const ttsResp = await ttsAi.models.generateContent({
            model: ttsModel,
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: cleanText,
                    speechMetadata: {
                      style:
                        'Warm, natural, melodious Indian-friendly female voice with gentle conversational pacing, emotional variation, and clear Hindi and English pronunciation—never monotone or robotic',
                    },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: geminiVoice },
                },
              },
            },
          });

          const inlinePart = ttsResp.candidates?.[0]?.content?.parts?.[0]?.inlineData;
          const base64Audio = inlinePart?.data;
          if (base64Audio) {
            const rawBuf = Buffer.from(base64Audio, 'base64');
            const wavBuffer = ensureWavBuffer(rawBuf, inlinePart?.mimeType || '');
            res.setHeader('Content-Type', 'audio/wav');
            res.setHeader('X-TTS-Provider', 'gemini-tts');
            res.send(wavBuffer);
            return;
          }
        } catch (ttsErr) {
          console.warn(
            `[TTS] ${ttsModel} error:`,
            ttsErr instanceof Error ? ttsErr.message : ttsErr,
          );
        }
      }
    }

    res.status(503).json({
      fallback: 'browser',
      message: 'Cloud TTS unavailable; using device female speech synthesis.',
    });
  });

  // Screen Understanding AI: OCR, visible UI elements, page explanation, and form guidance
  app.post('/api/screen/analyze', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured in server Secrets.' });
      return;
    }

    const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'image/jpeg';
    const question = scrubPotentialOtp(
      typeof req.body?.question === 'string' && req.body.question.trim()
        ? req.body.question.trim().slice(0, 600)
        : 'Read the visible screen text, summarize the page, and list key buttons or form fields.',
    );
    const language = typeof req.body?.language === 'string' ? req.body.language : 'bilingual';

    if (!imageBase64) {
      res.status(400).json({ error: 'A captured screen frame or screenshot image is required.' });
      return;
    }

    const langHint =
      language === 'hi'
        ? 'Respond naturally in Hindi (Devanagari).'
        : language === 'bilingual'
          ? 'Match the user question language (Hindi/Hinglish/English).'
          : 'Respond clearly in English.';

    try {
      const response = await generateWithGeminiFallback(ai, 'gemini-4-hydrogen', (mdl) => ({
        model: mdl,
        contents: {
          parts: [
            { inlineData: { mimeType, data: imageBase64 } },
            {
              text: `You are SARA AI Screen Understanding Assistant. ${langHint}
User request: "${question}"
Analyze this authorized screen capture carefully. Never expose or repeat any visible OTP or password values (replace them with [REDACTED]).
Return structured JSON with:
- ocrText: full clean readable text extracted from the screen
- summary: concise explanation of what is on screen and direct answer to the user's question
- detectedElements: array of up to 10 visible buttons, tabs, links, or form inputs
- formGuidance: step-by-step guidance if a form or action is visible (empty string if none)
- cautionNote: confirmation reminder if any sensitive action or form submit button is visible`,
            },
          ],
        },
        config: {
          thinkingConfig: mdl === 'gemini-4-hydrogen' ? { thinkingLevel: ThinkingLevel.LOW } : undefined,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              ocrText: { type: Type.STRING },
              summary: { type: Type.STRING },
              detectedElements: { type: Type.ARRAY, items: { type: Type.STRING } },
              formGuidance: { type: Type.STRING },
              cautionNote: { type: Type.STRING },
            },
          },
        },
      }));

      const parsed = JSON.parse((response.text || '{}').trim()) as {
        ocrText?: string;
        summary?: string;
        detectedElements?: string[];
        formGuidance?: string;
        cautionNote?: string;
      };
      res.json({
        ok: true,
        analysis: {
          ocrText: scrubPotentialOtp(parsed.ocrText || ''),
          summary: scrubPotentialOtp(parsed.summary || 'Screen analyzed.'),
          detectedElements: Array.isArray(parsed.detectedElements) ? parsed.detectedElements : [],
          formGuidance: scrubPotentialOtp(parsed.formGuidance || ''),
          cautionNote: parsed.cautionNote || '',
        },
      });
    } catch (error) {
      const msg = sanitizeProviderError(
        error instanceof Error ? error.message : 'Screen analysis failed.',
      );
      res.status(500).json({ error: msg });
    }
  });

  // Files Assistant: PDF, Image OCR, TXT, CSV, DOCX text analysis & summarization
  app.post('/api/files/analyze', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured in server Secrets.' });
      return;
    }

    const fileName = typeof req.body?.fileName === 'string' ? req.body.fileName.slice(0, 120) : 'document';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'text/plain';
    const dataBase64 = typeof req.body?.dataBase64 === 'string' ? req.body.dataBase64.trim() : '';
    const textContent = scrubPotentialOtp(
      typeof req.body?.textContent === 'string' ? req.body.textContent.slice(0, 30000) : '',
    );
    const question = scrubPotentialOtp(
      typeof req.body?.question === 'string' && req.body.question.trim()
        ? req.body.question.trim().slice(0, 600)
        : 'Summarize this document, extract key points, and extract readable text.',
    );
    const language = typeof req.body?.language === 'string' ? req.body.language : 'bilingual';

    if (!dataBase64 && !textContent) {
      res.status(400).json({ error: 'File content or attachment data is required.' });
      return;
    }

    const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
    if (dataBase64 && (mimeType.startsWith('image/') || mimeType === 'application/pdf')) {
      parts.push({ inlineData: { mimeType, data: dataBase64 } });
    }
    const langHint =
      language === 'hi'
        ? 'Reply in clear Hindi (Devanagari).'
        : language === 'bilingual'
          ? 'Match the user question language (Hindi, Hinglish, or English).'
          : 'Reply in crisp English.';
    parts.push({
      text: `You are SARA AI Files Assistant. ${langHint}
File: "${fileName}" (${mimeType})
User request: "${question}"
${textContent ? `\nExtracted Text Content:\n${textContent}` : ''}
Never include any OTPs or secrets. Return JSON with summary, extractedText (clean OCR/text excerpt up to 4000 chars), keyPoints (array), and suggestedNotes (concise actionable note).`,
    });

    try {
      const response = await generateWithGeminiFallback(ai, 'gemini-4-hydrogen', (mdl) => ({
        model: mdl,
        contents: { parts },
        config: {
          thinkingConfig: mdl === 'gemini-4-hydrogen' ? { thinkingLevel: ThinkingLevel.LOW } : undefined,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              extractedText: { type: Type.STRING },
              keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
              suggestedNotes: { type: Type.STRING },
            },
          },
        },
      }));

      const parsed = JSON.parse((response.text || '{}').trim()) as {
        summary?: string;
        extractedText?: string;
        keyPoints?: string[];
        suggestedNotes?: string;
      };
      res.json({
        ok: true,
        analysis: {
          summary: scrubPotentialOtp(parsed.summary || 'Document analyzed.'),
          extractedText: scrubPotentialOtp(parsed.extractedText || textContent.slice(0, 4000)),
          keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints : [],
          suggestedNotes: scrubPotentialOtp(parsed.suggestedNotes || ''),
        },
      });
    } catch (error) {
      const msg = sanitizeProviderError(
        error instanceof Error ? error.message : 'Document analysis failed.',
      );
      res.status(500).json({ error: msg });
    }
  });

  // Smart Task Planner: breaks complex requests into prioritized tasks, dependencies & clarifications
  app.post('/api/planner/tasks', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured in server Secrets.' });
      return;
    }

    const goal = scrubPotentialOtp(
      typeof req.body?.goal === 'string' ? req.body.goal.trim().slice(0, 1000) : '',
    );
    const clarificationAnswer = scrubPotentialOtp(
      typeof req.body?.clarificationAnswer === 'string'
        ? req.body.clarificationAnswer.trim().slice(0, 600)
        : '',
    );
    const language = typeof req.body?.language === 'string' ? req.body.language : 'bilingual';

    if (!goal) {
      res.status(400).json({ error: 'Goal or planning request is required.' });
      return;
    }

    const langHint =
      language === 'hi'
        ? 'Write task titles and questions in natural Hindi.'
        : language === 'bilingual'
          ? 'Match the language of the user goal (Hindi, Hinglish, or English).'
          : 'Write in crisp English.';

    try {
      const response = await generateWithGeminiFallback(ai, 'gemini-4-hydrogen', (mdl) => ({
        model: mdl,
        contents: `You are SARA Smart Task Planner. ${langHint}
User request: "${goal}"
${clarificationAnswer ? `User scheduling details: "${clarificationAnswer}"` : ''}
Break this request into realistic, actionable tasks with priorities (high/medium/low), estimatedMinutes, suggested scheduledFor time slot, and dependencies (array of prerequisite task titles).
If essential scheduling details (such as subjects, hours available, or target deadline) are missing AND no clarificationAnswer was given yet, set needsClarification: true and ask 1 crisp clarifyingQuestion while still providing an initial starter draft in tasks.`,
        config: {
          thinkingConfig: mdl === 'gemini-4-hydrogen' ? { thinkingLevel: ThinkingLevel.LOW } : undefined,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              needsClarification: { type: Type.BOOLEAN },
              clarifyingQuestion: { type: Type.STRING },
              tasks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    priority: { type: Type.STRING },
                    estimatedMinutes: { type: Type.NUMBER },
                    scheduledFor: { type: Type.STRING },
                    dependencies: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                },
              },
            },
          },
        },
      }));

      const parsed = JSON.parse((response.text || '{}').trim());
      res.json({ ok: true, plan: parsed });
    } catch (error) {
      const msg = sanitizeProviderError(
        error instanceof Error ? error.message : 'Smart planner failed.',
      );
      res.status(500).json({ error: msg });
    }
  });

  // Daily Briefing Weather Grounding
  app.post('/api/briefing/weather', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ available: false, weatherSummary: 'Weather unavailable offline or without API key.' });
      return;
    }

    const locationHint =
      typeof req.body?.locationHint === 'string' && req.body.locationHint.trim()
        ? req.body.locationHint.trim().slice(0, 80)
        : 'New Delhi, India';
    const language = typeof req.body?.language === 'string' ? req.body.language : 'bilingual';

    try {
      const response = await generateWithGeminiFallback(ai, 'gemini-4-hydrogen', (mdl) => ({
        model: mdl,
        contents: `Give a crisp 1-sentence current weather summary for "${locationHint}" in ${
          language === 'hi' ? 'Hindi' : 'English'
        } (temperature, sky condition). No emojis.`,
        config: {
          thinkingConfig: mdl === 'gemini-4-hydrogen' ? { thinkingLevel: ThinkingLevel.LOW } : undefined,
          tools: [{ googleSearch: {} }],
        },
      }));
      res.json({
        available: true,
        weatherSummary: response.text?.trim() || 'Weather checked.',
      });
    } catch {
      res.json({
        available: false,
        weatherSummary: 'Live weather could not be retrieved right now.',
      });
    }
  });

  // Feature 1: Smart Web Search & Research (uses real Google Search grounding — never fabricates sources)
  app.post('/api/research', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Google Gemini API key is required for grounded web research.',
      });
      return;
    }

    const query = scrubPotentialOtp(
      typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 600) : '',
    );
    const language = typeof req.body?.language === 'string' ? req.body.language : 'bilingual';
    if (!query) {
      res.status(400).json({ error: 'Research query is required.' });
      return;
    }

    const langHint =
      language === 'hi'
        ? 'Write summary, comparison, verifiedFacts, and uncertainClaims in clear Hindi (Devanagari).'
        : language === 'bilingual'
          ? 'Match the language of the query (Hindi Devanagari, Hinglish, or English).'
          : 'Write in crisp English.';

    const startedAt = Date.now();
    try {
      const response = await generateWithGeminiFallback(ai, 'gemini-4-hydrogen', (mdl) => ({
        model: mdl,
        contents: `You are SARA Deep Research Assistant. ${langHint}
Research query: "${query}"

Instructions:
1. Search the web carefully using Google Search grounding.
2. Summarize multiple relevant sources accurately.
3. Compare information across sources (agreements, differences, publication recency if observed).
4. Strictly separate verified facts (supported by search results) from uncertain or unverified claims.
5. NEVER invent URLs, publication dates, or facts. Only mention publication dates if directly visible in retrieved results.

Respond with valid JSON (no markdown fences) matching:
{
  "summary": "string",
  "sourceComparison": "string",
  "verifiedFacts": ["string"],
  "uncertainClaims": ["string"],
  "observedDates": [{"urlOrTitle": "string", "publishedDate": "string"}]
}`,
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: mdl === 'gemini-4-hydrogen' ? { thinkingLevel: ThinkingLevel.MEDIUM } : undefined,
        },
      }));

      const latency = Date.now() - startedAt;
      recordApiMetric('gemini', latency, true);

      const rawText = (response.text || '').trim();
      const jsonCleaned = rawText
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```$/i, '')
        .trim();

      let parsed: {
        summary?: string;
        sourceComparison?: string;
        verifiedFacts?: string[];
        uncertainClaims?: string[];
        observedDates?: Array<{ urlOrTitle?: string; publishedDate?: string }>;
      } = {};

      try {
        parsed = JSON.parse(jsonCleaned);
      } catch {
        parsed = {
          summary: rawText || 'Research completed.',
          sourceComparison: '',
          verifiedFacts: [],
          uncertainClaims: [],
        };
      }

      const gChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
      const sourcesMap = new Map<string, { title: string; uri: string; publishedDate?: string }>();
      const observedDates = Array.isArray(parsed.observedDates) ? parsed.observedDates : [];

      if (Array.isArray(gChunks)) {
        for (const chunk of gChunks) {
          const uri = chunk.web?.uri;
          const title = chunk.web?.title || uri || 'Web Source';
          if (uri && !sourcesMap.has(uri)) {
            const matchedDate = observedDates.find(
              (d) =>
                d.publishedDate &&
                d.urlOrTitle &&
                (uri.includes(d.urlOrTitle) || title.toLowerCase().includes(d.urlOrTitle.toLowerCase())),
            )?.publishedDate;
            sourcesMap.set(uri, {
              title,
              uri,
              ...(matchedDate ? { publishedDate: matchedDate } : {}),
            });
          }
        }
      }

      res.json({
        ok: true,
        latencyMs: latency,
        research: {
          summary: scrubPotentialOtp(parsed.summary || rawText || 'No verified summary available.'),
          sourceComparison: scrubPotentialOtp(parsed.sourceComparison || ''),
          verifiedFacts: Array.isArray(parsed.verifiedFacts)
            ? parsed.verifiedFacts.map((s) => scrubPotentialOtp(String(s)))
            : [],
          uncertainClaims: Array.isArray(parsed.uncertainClaims)
            ? parsed.uncertainClaims.map((s) => scrubPotentialOtp(String(s)))
            : [],
          sources: Array.from(sourcesMap.values()).slice(0, 8),
        },
      });
    } catch (error) {
      recordApiMetric('gemini', Date.now() - startedAt, false);
      const msg = sanitizeProviderError(
        error instanceof Error ? error.message : 'Web research failed.',
      );
      res.status(500).json({ error: msg });
    }
  });

  // Feature 2: Camera Vision AI (describe scenes/objects, OCR, explain diagrams, answer image Q&A)
  app.post('/api/vision/analyze', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Google Gemini API key is required for Vision analysis.' });
      return;
    }

    const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'image/jpeg';
    const mode = typeof req.body?.mode === 'string' ? req.body.mode : 'describe';
    const language = typeof req.body?.language === 'string' ? req.body.language : 'bilingual';
    const question = scrubPotentialOtp(
      typeof req.body?.question === 'string' && req.body.question.trim()
        ? req.body.question.trim().slice(0, 600)
        : 'Describe the objects, visible document/scene, extract readable text (OCR), and explain any diagrams.',
    );

    if (!imageBase64) {
      res.status(400).json({ error: 'An image capture or selected photo is required.' });
      return;
    }

    const langHint =
      language === 'hi'
        ? 'Respond in clear, natural Hindi (Devanagari).'
        : language === 'bilingual'
          ? 'Match the user question language (Hindi Devanagari, Hinglish, or English).'
          : 'Respond in crisp English.';

    const startedAt = Date.now();
    try {
      const response = await generateWithGeminiFallback(ai, 'gemini-4-hydrogen', (mdl) => ({
        model: mdl,
        contents: {
          parts: [
            { inlineData: { mimeType, data: imageBase64 } },
            {
              text: `You are SARA Camera Vision Assistant. ${langHint}
Primary mode: "${mode}".
User question: "${question}"

Analyze the user-provided image accurately. Never expose any passwords, PINs, or OTP codes (mask as [REDACTED]).
Return structured JSON:
- description: clear description of visible objects, document, or scene
- ocrText: all readable visible text extracted verbatim (empty string if none)
- diagramExplanation: clear step-by-step explanation if the image contains a diagram, chart, or educational visual (empty string if none)
- answer: direct answer to the user's question about this image`,
            },
          ],
        },
        config: {
          thinkingConfig: mdl === 'gemini-4-hydrogen' ? { thinkingLevel: ThinkingLevel.LOW } : undefined,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              description: { type: Type.STRING },
              ocrText: { type: Type.STRING },
              diagramExplanation: { type: Type.STRING },
              answer: { type: Type.STRING },
            },
          },
        },
      }));

      const latency = Date.now() - startedAt;
      recordApiMetric('gemini', latency, true);

      const parsed = JSON.parse((response.text || '{}').trim()) as {
        description?: string;
        ocrText?: string;
        diagramExplanation?: string;
        answer?: string;
      };

      res.json({
        ok: true,
        latencyMs: latency,
        vision: {
          description: scrubPotentialOtp(parsed.description || 'Image analyzed.'),
          ocrText: scrubPotentialOtp(parsed.ocrText || ''),
          diagramExplanation: scrubPotentialOtp(parsed.diagramExplanation || ''),
          answer: scrubPotentialOtp(parsed.answer || parsed.description || 'Analysis complete.'),
        },
      });
    } catch (error) {
      recordApiMetric('gemini', Date.now() - startedAt, false);
      const msg = sanitizeProviderError(
        error instanceof Error ? error.message : 'Camera Vision analysis failed.',
      );
      res.status(500).json({ error: msg });
    }
  });

  // Feature 3: Universal Translator (Gemini & Groq support, auto-detect, EN/HI/Hinglish/multilingual + pronunciation)
  app.post('/api/translate', async (req: Request, res: Response) => {
    const provider = req.body?.provider === 'groq' ? 'groq' : 'gemini';
    const text = scrubPotentialOtp(
      typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 4000) : '',
    );
    const sourceLang = typeof req.body?.sourceLang === 'string' ? req.body.sourceLang : 'auto';
    const targetLang = typeof req.body?.targetLang === 'string' ? req.body.targetLang : 'hi';

    if (!text) {
      res.status(400).json({ error: 'Text to translate is required.' });
      return;
    }

    const langLabels: Record<string, string> = {
      auto: 'Auto-detect source language',
      en: 'English',
      hi: 'Hindi (Devanagari script)',
      hinglish: 'Hinglish (natural conversational Hindi written in Latin/Roman alphabet mixed with everyday English)',
      es: 'Spanish',
      fr: 'French',
      de: 'German',
      ja: 'Japanese',
      ar: 'Arabic',
      bn: 'Bengali',
      mr: 'Marathi',
      ta: 'Tamil',
    };

    const targetLabel = langLabels[targetLang] || targetLang;
    const sourceLabel = sourceLang === 'auto' ? 'auto-detect the source language' : langLabels[sourceLang] || sourceLang;

    const prompt = `Translate the following text accurately.
Source language instruction: ${sourceLabel}.
Target language: ${targetLabel}.
Also provide a short phonetic pronunciation guide readable in Latin characters (especially helpful for Hindi/non-Latin scripts).

Text:
"""
${text}
"""

Return ONLY valid JSON:
{
  "detectedSourceLang": "string",
  "translatedText": "string",
  "pronunciation": "string"
}`;

    const startedAt = Date.now();
    try {
      if (provider === 'groq') {
        const groqKey = getGroqApiKey();
        if (!groqKey) {
          res.status(503).json({ error: 'Groq AI is disconnected. Connect Groq API key in Settings or switch to Gemini.' });
          return;
        }
        const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqKey}`,
          },
          body: JSON.stringify({
            model: 'llama-3.3-70b-versatile',
            messages: [
              { role: 'system', content: 'You are an expert multilingual translator. Reply strictly with valid JSON.' },
              { role: 'user', content: prompt },
            ],
            response_format: { type: 'json_object' },
          }),
        });
        const latency = Date.now() - startedAt;
        if (!resp.ok) {
          recordApiMetric('groq', latency, false);
          const errText = sanitizeProviderError(await resp.text(), groqKey);
          res.status(resp.status).json({ error: `Groq translation failed (${resp.status}): ${errText.slice(0, 160)}` });
          return;
        }
        recordApiMetric('groq', latency, true);
        const data = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const parsed = JSON.parse((data.choices?.[0]?.message?.content || '{}').trim()) as {
          detectedSourceLang?: string;
          translatedText?: string;
          pronunciation?: string;
        };
        res.json({
          ok: true,
          latencyMs: latency,
          providerUsed: 'groq',
          result: {
            detectedSourceLang: parsed.detectedSourceLang || 'Detected',
            translatedText: scrubPotentialOtp(parsed.translatedText || ''),
            pronunciation: parsed.pronunciation || '',
          },
        });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({ error: 'Google Gemini API key is required for translation.' });
        return;
      }

      const response = await generateWithGeminiFallback(ai, 'gemini-4-hydrogen', (mdl) => ({
        model: mdl,
        contents: prompt,
        config: {
          thinkingConfig: mdl === 'gemini-4-hydrogen' ? { thinkingLevel: ThinkingLevel.LOW } : undefined,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detectedSourceLang: { type: Type.STRING },
              translatedText: { type: Type.STRING },
              pronunciation: { type: Type.STRING },
            },
          },
        },
      }));

      const latency = Date.now() - startedAt;
      recordApiMetric('gemini', latency, true);

      const parsed = JSON.parse((response.text || '{}').trim()) as {
        detectedSourceLang?: string;
        translatedText?: string;
        pronunciation?: string;
      };
      res.json({
        ok: true,
        latencyMs: latency,
        providerUsed: 'gemini',
        result: {
          detectedSourceLang: parsed.detectedSourceLang || 'Detected',
          translatedText: scrubPotentialOtp(parsed.translatedText || ''),
          pronunciation: parsed.pronunciation || '',
        },
      });
    } catch (error) {
      recordApiMetric(provider, Date.now() - startedAt, false);
      const msg = sanitizeProviderError(
        error instanceof Error ? error.message : 'Translation failed.',
      );
      res.status(500).json({ error: msg });
    }
  });

  // Feature 4: Personal Knowledge Base Grounded Q&A (cites exact matching saved KB entries)
  app.post('/api/knowledge/ask', async (req: Request, res: Response) => {
    const provider = req.body?.provider === 'groq' ? 'groq' : 'gemini';
    const question = scrubPotentialOtp(
      typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 600) : '',
    );
    const entries = Array.isArray(req.body?.entries)
      ? (req.body.entries as Array<{ id?: string; title?: string; category?: string; content?: string }>).slice(0, 20)
      : [];

    if (!question) {
      res.status(400).json({ error: 'Question is required.' });
      return;
    }
    if (entries.length === 0) {
      res.json({
        ok: true,
        insufficientEvidence: true,
        answer: 'No saved Knowledge Base entries matched your query yet. Save notes or research first.',
        citations: [],
      });
      return;
    }

    const kbContext = entries
      .map(
        (e) =>
          `[ENTRY_ID=${String(e.id || '')} | TITLE=${String(e.title || '')} | CATEGORY=${String(e.category || 'general')}]\n${scrubPotentialOtp(String(e.content || '').slice(0, 2500))}`,
      )
      .join('\n\n---\n\n');

    const prompt = `Answer the user's question using ONLY the saved Personal Knowledge Base entries below.
If the saved entries do not contain enough evidence to answer, set insufficientEvidence: true and explain what is missing instead of making up facts.
List ONLY the entryId values from above that genuinely supported your answer.

Saved Knowledge Base Material:
${kbContext}

Question: "${question}"

Return valid JSON:
{
  "answer": "string",
  "insufficientEvidence": false,
  "citations": [{"entryId": "string", "title": "string", "excerpt": "string"}]
}`;

    const startedAt = Date.now();
    try {
      let parsed: {
        answer?: string;
        insufficientEvidence?: boolean;
        citations?: Array<{ entryId?: string; title?: string; excerpt?: string }>;
      } = {};

      if (provider === 'groq' && getGroqApiKey()) {
        const groqKey = getGroqApiKey()!;
        const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqKey}`,
          },
          body: JSON.stringify({
            model: 'llama-3.3-70b-versatile',
            messages: [
              { role: 'system', content: 'Answer strictly from provided Knowledge Base entries in valid JSON.' },
              { role: 'user', content: prompt },
            ],
            response_format: { type: 'json_object' },
          }),
        });
        const latency = Date.now() - startedAt;
        if (!resp.ok) {
          recordApiMetric('groq', latency, false);
          res.status(resp.status).json({ error: `Groq KB Q&A failed (${resp.status})` });
          return;
        }
        recordApiMetric('groq', latency, true);
        const data = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
        parsed = JSON.parse((data.choices?.[0]?.message?.content || '{}').trim());
      } else {
        const ai = getGeminiClient();
        if (!ai) {
          res.status(503).json({ error: 'Gemini or Groq API key is required for Knowledge Base Q&A.' });
          return;
        }
        const response = await generateWithGeminiFallback(ai, 'gemini-4-hydrogen', (mdl) => ({
          model: mdl,
          contents: prompt,
          config: {
            thinkingConfig: mdl === 'gemini-4-hydrogen' ? { thinkingLevel: ThinkingLevel.LOW } : undefined,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                answer: { type: Type.STRING },
                insufficientEvidence: { type: Type.BOOLEAN },
                citations: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      entryId: { type: Type.STRING },
                      title: { type: Type.STRING },
                      excerpt: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        }));
        recordApiMetric('gemini', Date.now() - startedAt, true);
        parsed = JSON.parse((response.text || '{}').trim());
      }

      const validEntryIds = new Set(entries.map((e) => String(e.id || '')));
      const cleanCitations = Array.isArray(parsed.citations)
        ? parsed.citations.filter((c) => c.entryId && validEntryIds.has(c.entryId))
        : [];

      res.json({
        ok: true,
        answer: scrubPotentialOtp(parsed.answer || 'No grounded answer found.'),
        insufficientEvidence: Boolean(parsed.insufficientEvidence),
        citations: cleanCitations,
      });
    } catch (error) {
      recordApiMetric(provider, Date.now() - startedAt, false);
      const msg = sanitizeProviderError(
        error instanceof Error ? error.message : 'Knowledge Base query failed.',
      );
      res.status(500).json({ error: msg });
    }
  });

  // Feature 9: Barcode / Product Info Lookup via Google Search Grounding (opt-in)
  app.post('/api/qr/product-lookup', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Google Gemini API key is required for online product lookup.' });
      return;
    }
    const code = typeof req.body?.code === 'string' ? req.body.code.trim().slice(0, 120) : '';
    if (!code) {
      res.status(400).json({ error: 'Barcode or product query is required.' });
      return;
    }
    const startedAt = Date.now();
    try {
      const response = await generateWithGeminiFallback(ai, 'gemini-4-hydrogen', (mdl) => ({
        model: mdl,
        contents: `Identify the product or code "${code}" if verifiable from search results. Be honest if no reliable product match exists.`,
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: mdl === 'gemini-4-hydrogen' ? { thinkingLevel: ThinkingLevel.LOW } : undefined,
        },
      }));
      recordApiMetric('gemini', Date.now() - startedAt, true);
      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
      const sources = Array.isArray(chunks)
        ? chunks
            .filter((c) => c.web?.uri)
            .map((c) => ({ title: c.web?.title || c.web!.uri!, uri: c.web!.uri! }))
            .slice(0, 5)
        : [];
      res.json({
        ok: true,
        summary: response.text?.trim() || 'No verified product information found.',
        sources,
      });
    } catch (error) {
      recordApiMetric('gemini', Date.now() - startedAt, false);
      res.status(500).json({
        error: sanitizeProviderError(error instanceof Error ? error.message : 'Lookup failed.'),
      });
    }
  });

  // Smart Touch Control: AI Screen Understanding, OCR & Target Element Verification (Gemini + Groq)
  app.post('/api/touch/understand', async (req: Request, res: Response) => {
    const requestedProvider = req.body?.provider === 'groq' ? 'groq' : 'gemini';
    const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'image/jpeg';
    const ocrText = scrubPotentialOtp(
      typeof req.body?.ocrText === 'string' ? req.body.ocrText.trim().slice(0, 6000) : '',
    );
    const appName = typeof req.body?.appName === 'string' ? req.body.appName.slice(0, 80) : 'Current Screen';
    const targetQuery = scrubPotentialOtp(
      typeof req.body?.targetQuery === 'string' ? req.body.targetQuery.trim().slice(0, 200) : '',
    );
    const requestedAction = typeof req.body?.requestedAction === 'string' ? req.body.requestedAction : 'tap';
    const elements = Array.isArray(req.body?.elements)
      ? (req.body.elements as Array<{ id?: string; role?: string; label?: string; clickable?: boolean; editable?: boolean; isPassword?: boolean }>).slice(0, 60)
      : [];

    if (!imageBase64 && !ocrText && elements.length === 0) {
      res.status(400).json({ error: 'Screenshot image, OCR text, or UI element tree is required.' });
      return;
    }

    const sanitizedElements = elements.map((e) => ({
      id: String(e.id || ''),
      role: String(e.role || 'other'),
      label: e.isPassword ? '[PASSWORD_PROTECTED]' : scrubPotentialOtp(String(e.label || '')),
      clickable: Boolean(e.clickable),
      editable: Boolean(e.editable),
    }));

    const prompt = `You are SARA Smart Touch Screen Verification Engine.
Analyze this screen context for app "${appName}".
Never reveal OTPs, passwords, PINs, or payment card numbers (mask as [REDACTED]).
Identify and categorize UI items into:
- buttons
- textFields
- menus
- dialogs
- navigationControls
- skipAdButtons (ONLY genuine clickable "Skip Ad" / "Skip Ads" / "Skip" buttons; NEVER ad countdown timers like "Ad 0:05" or non-skippable notices)
- loadingStates
- errorMessages

Also evaluate requestedAction="${requestedAction}" targetQuery="${targetQuery || '(inspect screen)'}".
Mark blocked=true if the screen/target involves CAPTCHA, biometrics, PIN/OTP/2FA, or bypassing non-skippable ads.
Mark requiresConfirmation=true if the requested target involves purchases/payments, sending messages, making calls, deleting files/accounts, submitting forms, changing privacy/security settings, or pressing Skip Ad.

${ocrText ? `Visible OCR / Node Text:\n${ocrText}` : ''}
${sanitizedElements.length > 0 ? `Detected Accessibility Elements:\n${JSON.stringify(sanitizedElements)}` : ''}

Return ONLY valid JSON:
{
  "ocrText": "string",
  "screenSummary": "string",
  "categories": {
    "buttons": ["string"],
    "textFields": ["string"],
    "menus": ["string"],
    "dialogs": ["string"],
    "navigationControls": ["string"],
    "skipAdButtons": ["string"],
    "loadingStates": ["string"],
    "errorMessages": ["string"]
  },
  "verifiedTarget": {
    "found": false,
    "elementId": "string",
    "label": "string",
    "role": "string",
    "confidence": 0.0,
    "reason": "string"
  },
  "requiresConfirmation": false,
  "confirmationReason": "string",
  "blocked": false,
  "blockedReason": "string",
  "legitimateSkipAd": {
    "available": false,
    "label": "string"
  }
}`;

    const startedAt = Date.now();
    try {
      // Groq supports text/element reasoning fast when no raw image screenshot needs vision
      if (requestedProvider === 'groq' && !imageBase64 && getGroqApiKey()) {
        const groqKey = getGroqApiKey()!;
        const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqKey}`,
          },
          body: JSON.stringify({
            model: 'llama-3.3-70b-versatile',
            messages: [
              { role: 'system', content: 'Analyze screen UI structure safely and respond strictly with valid JSON.' },
              { role: 'user', content: prompt },
            ],
            response_format: { type: 'json_object' },
          }),
        });
        const latency = Date.now() - startedAt;
        if (!resp.ok) {
          recordApiMetric('groq', latency, false);
          res.status(resp.status).json({ error: `Groq touch analysis failed (${resp.status}).` });
          return;
        }
        recordApiMetric('groq', latency, true);
        const data = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const parsed = JSON.parse((data.choices?.[0]?.message?.content || '{}').trim());
        res.json({
          ok: true,
          latencyMs: latency,
          understanding: {
            providerUsed: 'groq',
            appName,
            ocrText: scrubPotentialOtp(parsed.ocrText || ocrText),
            screenSummary: scrubPotentialOtp(parsed.screenSummary || 'Screen elements verified.'),
            categories: {
              buttons: parsed.categories?.buttons || [],
              textFields: parsed.categories?.textFields || [],
              menus: parsed.categories?.menus || [],
              dialogs: parsed.categories?.dialogs || [],
              navigationControls: parsed.categories?.navigationControls || [],
              skipAdButtons: parsed.categories?.skipAdButtons || [],
              loadingStates: parsed.categories?.loadingStates || [],
              errorMessages: parsed.categories?.errorMessages || [],
            },
            verifiedTarget: parsed.verifiedTarget || {
              found: false,
              elementId: '',
              label: '',
              role: 'other',
              confidence: 0,
              reason: 'No specific target verified.',
            },
            requiresConfirmation: Boolean(parsed.requiresConfirmation),
            confirmationReason: parsed.confirmationReason || '',
            blocked: Boolean(parsed.blocked),
            blockedReason: parsed.blockedReason || '',
            legitimateSkipAd: parsed.legitimateSkipAd || { available: false, label: '' },
          },
        });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({ error: 'Google Gemini API key (or Groq for element verification) is required.' });
        return;
      }

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (imageBase64) {
        parts.push({ inlineData: { mimeType, data: imageBase64 } });
      }
      parts.push({ text: prompt });

      const response = await generateWithGeminiFallback(ai, 'gemini-4-hydrogen', (mdl) => ({
        model: mdl,
        contents: { parts },
        config: {
          thinkingConfig: mdl === 'gemini-4-hydrogen' ? { thinkingLevel: ThinkingLevel.LOW } : undefined,
          responseMimeType: 'application/json',
        },
      }));

      const latency = Date.now() - startedAt;
      recordApiMetric('gemini', latency, true);
      const rawJson = (response.text || '{}')
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```$/i, '')
        .trim();
      const parsed = JSON.parse(rawJson || '{}');

      res.json({
        ok: true,
        latencyMs: latency,
        understanding: {
          providerUsed: 'gemini',
          appName,
          ocrText: scrubPotentialOtp(parsed.ocrText || ocrText),
          screenSummary: scrubPotentialOtp(parsed.screenSummary || 'Screen analyzed.'),
          categories: {
            buttons: parsed.categories?.buttons || [],
            textFields: parsed.categories?.textFields || [],
            menus: parsed.categories?.menus || [],
            dialogs: parsed.categories?.dialogs || [],
            navigationControls: parsed.categories?.navigationControls || [],
            skipAdButtons: parsed.categories?.skipAdButtons || [],
            loadingStates: parsed.categories?.loadingStates || [],
            errorMessages: parsed.categories?.errorMessages || [],
          },
          verifiedTarget: parsed.verifiedTarget || {
            found: false,
            elementId: '',
            label: '',
            role: 'other',
            confidence: 0,
            reason: 'No specific target verified.',
          },
          requiresConfirmation: Boolean(parsed.requiresConfirmation),
          confirmationReason: parsed.confirmationReason || '',
          blocked: Boolean(parsed.blocked),
          blockedReason: parsed.blockedReason || '',
          legitimateSkipAd: parsed.legitimateSkipAd || { available: false, label: '' },
        },
      });
    } catch (error) {
      recordApiMetric(requestedProvider, Date.now() - startedAt, false);
      res.status(500).json({
        error: sanitizeProviderError(
          error instanceof Error ? error.message : 'Smart Touch screen verification failed.',
        ),
      });
    }
  });

  // Feature 10: Real AI Usage & Performance Analytics (never invents metrics or costs)
  app.get('/api/analytics', (_req: Request, res: Response) => {
    const geminiAvail = Boolean(getActiveProviderKey('gemini'));
    const groqAvail = Boolean(getActiveProviderKey('groq'));
    const elAvail = Boolean(getActiveProviderKey('elevenlabs'));
    const grokAvail = Boolean(getXaiApiKey());
    res.json({
      ok: true,
      analytics: getAnalyticsSnapshot({
        gemini: geminiAvail,
        groq: groqAvail,
        elevenlabs: elAvail,
        grok: grokAvail,
      }),
    });
  });

  app.post('/api/analytics/reset', (_req: Request, res: Response) => {
    resetAnalyticsMetrics();
    res.json({ ok: true, analytics: getAnalyticsSnapshot() });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SARA AI server running on http://0.0.0.0:${PORT}`);
  });
}

createApp();

import {
  AiProviderId,
  AnalyticsSnapshot,
  BrainStatusResponse,
  ChatAttachment,
  DetectedScreenElement,
  GroundingSource,
  KnowledgeAnswerCitation,
  KnowledgeEntry,
  LanguagePreference,
  ManagedProviderId,
  ManagedProviderStatus,
  ResearchSourceItem,
  ResponseStyle,
  SmartPlan,
  TouchUnderstandingResult,
  TranslationLanguageCode,
  VisionMode,
} from '../types/sara';
import { redactOtpForExternalAi } from './otpShield';

const API_BASE = (import.meta.env?.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '';

function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

export async function fetchManagedProvidersStatus(): Promise<
  Record<ManagedProviderId, ManagedProviderStatus>
> {
  const res = await fetch(apiUrl('/api/providers/status'));
  const data = (await res.json()) as {
    ok?: boolean;
    providers?: Record<ManagedProviderId, ManagedProviderStatus>;
  };
  if (!res.ok || !data.providers) {
    throw new Error('Unable to fetch API provider statuses.');
  }
  return data.providers;
}

export async function connectManagedProvider(
  provider: ManagedProviderId,
  apiKey: string,
): Promise<{
  ok: boolean;
  message: string;
  latencyMs: number;
  providers?: Record<ManagedProviderId, ManagedProviderStatus>;
}> {
  const res = await fetch(apiUrl('/api/providers/connect'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider, apiKey }),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    message?: string;
    error?: string;
    latencyMs?: number;
    providers?: Record<ManagedProviderId, ManagedProviderStatus>;
  };
  return {
    ok: Boolean(res.ok && data.ok),
    message: data.message || data.error || 'Connection validation failed.',
    latencyMs: data.latencyMs ?? 0,
    providers: data.providers,
  };
}

export async function testManagedProvider(provider: ManagedProviderId): Promise<{
  ok: boolean;
  message: string;
  latencyMs: number;
  providers?: Record<ManagedProviderId, ManagedProviderStatus>;
}> {
  const res = await fetch(apiUrl('/api/providers/test'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider }),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    message?: string;
    error?: string;
    latencyMs?: number;
    providers?: Record<ManagedProviderId, ManagedProviderStatus>;
  };
  return {
    ok: Boolean(res.ok && data.ok),
    message: data.message || data.error || 'Test connection failed.',
    latencyMs: data.latencyMs ?? 0,
    providers: data.providers,
  };
}

export async function disconnectManagedProvider(provider: ManagedProviderId): Promise<{
  ok: boolean;
  message: string;
  providers?: Record<ManagedProviderId, ManagedProviderStatus>;
}> {
  const res = await fetch(apiUrl('/api/providers/disconnect'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider }),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    message?: string;
    error?: string;
    providers?: Record<ManagedProviderId, ManagedProviderStatus>;
  };
  return {
    ok: Boolean(res.ok && data.ok),
    message: data.message || data.error || 'Provider disconnected.',
    providers: data.providers,
  };
}

export async function fetchBrainStatus(): Promise<BrainStatusResponse> {
  const res = await fetch(apiUrl('/api/brain/status'));
  if (!res.ok) {
    throw new Error(`Status check failed (${res.status})`);
  }
  return (await res.json()) as BrainStatusResponse;
}

export async function testBrainConnection(
  provider: AiProviderId | 'elevenlabs',
  model?: string,
): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  const res = await fetch(apiUrl('/api/brain/test'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider, model }),
  });
  const data = (await res.json()) as { ok?: boolean; latencyMs?: number; message?: string };
  return {
    ok: Boolean(res.ok && data.ok),
    latencyMs: data.latencyMs ?? 0,
    message: data.message ?? 'Connection check completed.',
  };
}

export interface StreamChatParams {
  provider: AiProviderId;
  model: string;
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  language: LanguagePreference;
  responseStyle: ResponseStyle;
  formalityMode?: 'friendly' | 'balanced' | 'formal';
  answerLength?: 'short' | 'balanced' | 'detailed';
  hinglishPreferred?: boolean;
  memoriesContext: string;
  userName: string;
  mode?: 'chat' | 'live';
  attachments?: ChatAttachment[];
  webSearch?: boolean;
  deepResearch?: boolean;
  actionModifier?: string;
  providerFallback?: boolean;
  signal?: AbortSignal;
  onToken: (token: string) => void;
  onSources?: (sources: GroundingSource[]) => void;
}

export async function streamChatCompletion(params: StreamChatParams): Promise<string> {
  // Enforce OTP Shield client-side privacy boundary before network call
  const cleanMessage = redactOtpForExternalAi(params.message).sanitized;
  const cleanHistory = params.history.map((h) => ({
    role: h.role,
    content: redactOtpForExternalAi(h.content).sanitized,
  }));

  const res = await fetch(apiUrl('/api/chat/stream'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      provider: params.provider,
      model: params.model,
      message: cleanMessage,
      history: cleanHistory,
      language: params.language,
      responseStyle: params.responseStyle,
      formalityMode: params.formalityMode || 'friendly',
      answerLength: params.answerLength || 'balanced',
      hinglishPreferred: Boolean(params.hinglishPreferred),
      memoriesContext: params.memoriesContext,
      userName: params.userName,
      mode: params.mode || 'chat',
      webSearch: Boolean(params.webSearch),
      deepResearch: Boolean(params.deepResearch),
      actionModifier: params.actionModifier,
      providerFallback: Boolean(params.providerFallback),
      attachments: (params.attachments || []).map((a) => ({
        name: a.name,
        mimeType: a.mimeType,
        dataBase64: a.dataBase64,
        textContent: a.textContent ? redactOtpForExternalAi(a.textContent).sanitized : undefined,
      })),
    }),
    signal: params.signal,
  });

  if (!res.ok || !res.body) {
    const errText = await res.text();
    throw new Error(errText || `Chat request failed (${res.status})`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split('\n\n');
    buffer = events.pop() ?? '';

    for (const evt of events) {
      const line = evt.split('\n').find((l) => l.startsWith('data:'));
      if (!line) continue;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr) continue;
      let parsed: {
        text?: string;
        error?: string;
        done?: boolean;
        sources?: GroundingSource[];
      };
      try {
        parsed = JSON.parse(jsonStr) as {
          text?: string;
          error?: string;
          done?: boolean;
          sources?: GroundingSource[];
        };
      } catch {
        continue;
      }
      if (parsed.error) {
        throw new Error(parsed.error);
      }
      if (parsed.sources && params.onSources) {
        params.onSources(parsed.sources);
      }
      if (parsed.text) {
        fullText += parsed.text;
        params.onToken(parsed.text);
      }
    }
  }

  return fullText;
}

export async function planSmartCommand(
  command: string,
  context?: string,
): Promise<SmartPlan> {
  const safeCommand = redactOtpForExternalAi(command).sanitized;
  const res = await fetch(apiUrl('/api/planner'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ command: safeCommand, context }),
  });
  const data = (await res.json()) as { plan?: SmartPlan; error?: string };
  if (!res.ok || !data.plan) {
    throw new Error(data.error || 'Smart Decision Engine failed.');
  }
  return data.plan;
}

export async function analyzeWhatsAppMessageApi(params: {
  sender: string;
  messageText: string;
  targetLanguage: 'en' | 'hi';
}): Promise<{
  summary: string;
  translation: string;
  detectedTone: string;
  suggestedReplies: string[];
}> {
  const safeText = redactOtpForExternalAi(params.messageText).sanitized;
  const res = await fetch(apiUrl('/api/whatsapp/assist'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sender: params.sender,
      messageText: safeText,
      targetLanguage: params.targetLanguage,
    }),
  });
  const data = (await res.json()) as {
    assistance?: {
      summary: string;
      translation: string;
      detectedTone: string;
      suggestedReplies: string[];
    };
    error?: string;
  };
  if (!res.ok || !data.assistance) {
    throw new Error(data.error || 'WhatsApp assistant failed.');
  }
  return data.assistance;
}

export async function summarizeConversationApi(transcript: string): Promise<string> {
  const safeTranscript = redactOtpForExternalAi(transcript).sanitized;
  const res = await fetch(apiUrl('/api/memories/summarize'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transcript: safeTranscript }),
  });
  const data = (await res.json()) as { summary?: string; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Unable to summarize conversation.');
  }
  return data.summary || 'Conversation summarized.';
}

export async function fetchTtsAudio(params: {
  text: string;
  provider: string;
  voice: string;
  signal?: AbortSignal;
}): Promise<{ blob: Blob; providerUsed: string } | null> {
  const safeText = redactOtpForExternalAi(params.text).sanitized;
  const res = await fetch(apiUrl('/api/tts'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: safeText,
      provider: params.provider,
      voice: params.voice,
    }),
    signal: params.signal,
  });

  if (!res.ok) {
    return null;
  }

  const providerUsed = res.headers.get('X-TTS-Provider') || params.provider;
  const blob = await res.blob();
  return { blob, providerUsed };
}

export async function transcribeAudioClip(params: {
  audioBase64: string;
  mimeType: string;
  language: LanguagePreference;
  signal?: AbortSignal;
}): Promise<string> {
  const res = await fetch(apiUrl('/api/transcribe'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      audioBase64: params.audioBase64,
      mimeType: params.mimeType,
      language: params.language,
    }),
    signal: params.signal,
  });

  const data = (await res.json()) as { transcript?: string; error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Audio transcription failed (${res.status})`);
  }
  return (data.transcript || '').trim();
}

export interface ScreenAnalysisResult {
  ocrText: string;
  summary: string;
  detectedElements: string[];
  formGuidance: string;
  cautionNote: string;
}

export async function analyzeScreenApi(params: {
  imageBase64: string;
  mimeType: string;
  question: string;
  language: LanguagePreference;
}): Promise<ScreenAnalysisResult> {
  const res = await fetch(apiUrl('/api/screen/analyze'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as { analysis?: ScreenAnalysisResult; error?: string };
  if (!res.ok || !data.analysis) {
    throw new Error(data.error || 'Screen analysis failed.');
  }
  return data.analysis;
}

export interface FileAnalysisResult {
  summary: string;
  extractedText: string;
  keyPoints: string[];
  suggestedNotes: string;
}

export async function analyzeFileApi(params: {
  fileName: string;
  mimeType: string;
  dataBase64?: string;
  textContent?: string;
  question: string;
  language: LanguagePreference;
}): Promise<FileAnalysisResult> {
  const res = await fetch(apiUrl('/api/files/analyze'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as { analysis?: FileAnalysisResult; error?: string };
  if (!res.ok || !data.analysis) {
    throw new Error(data.error || 'File analysis failed.');
  }
  return data.analysis;
}

export interface GeneratedTaskPlan {
  summary: string;
  needsClarification: boolean;
  clarifyingQuestion?: string;
  tasks: Array<{
    title: string;
    priority: 'high' | 'medium' | 'low';
    estimatedMinutes: number;
    scheduledFor: string;
    dependencies: string[];
  }>;
}

export async function generateTaskPlanApi(params: {
  goal: string;
  clarificationAnswer?: string;
  language: LanguagePreference;
}): Promise<GeneratedTaskPlan> {
  const res = await fetch(apiUrl('/api/planner/tasks'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as { plan?: GeneratedTaskPlan; error?: string };
  if (!res.ok || !data.plan) {
    throw new Error(data.error || 'Smart planner failed.');
  }
  return data.plan;
}

export async function fetchBriefingWeatherApi(params: {
  locationHint?: string;
  language: LanguagePreference;
}): Promise<{ available: boolean; weatherSummary: string }> {
  const res = await fetch(apiUrl('/api/briefing/weather'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return (await res.json()) as { available: boolean; weatherSummary: string };
}

export interface WebResearchResponse {
  summary: string;
  sourceComparison: string;
  verifiedFacts: string[];
  uncertainClaims: string[];
  sources: ResearchSourceItem[];
}

export async function runWebResearchApi(params: {
  query: string;
  language: LanguagePreference;
  signal?: AbortSignal;
}): Promise<WebResearchResponse> {
  const safeQuery = redactOtpForExternalAi(params.query).sanitized;
  const res = await fetch(apiUrl('/api/research'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: safeQuery, language: params.language }),
    signal: params.signal,
  });
  const data = (await res.json()) as { research?: WebResearchResponse; error?: string };
  if (!res.ok || !data.research) {
    throw new Error(data.error || 'Web research failed.');
  }
  return data.research;
}

export interface CameraVisionResponse {
  description: string;
  ocrText: string;
  diagramExplanation: string;
  answer: string;
}

export async function analyzeCameraVisionApi(params: {
  imageBase64: string;
  mimeType: string;
  mode: VisionMode;
  question: string;
  language: LanguagePreference;
  signal?: AbortSignal;
}): Promise<CameraVisionResponse> {
  const safeQuestion = redactOtpForExternalAi(params.question).sanitized;
  const res = await fetch(apiUrl('/api/vision/analyze'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageBase64: params.imageBase64,
      mimeType: params.mimeType,
      mode: params.mode,
      question: safeQuestion,
      language: params.language,
    }),
    signal: params.signal,
  });
  const data = (await res.json()) as { vision?: CameraVisionResponse; error?: string };
  if (!res.ok || !data.vision) {
    throw new Error(data.error || 'Camera vision analysis failed.');
  }
  return data.vision;
}

export interface TranslateResponse {
  providerUsed: AiProviderId;
  detectedSourceLang: string;
  translatedText: string;
  pronunciation: string;
}

export async function translateTextApi(params: {
  text: string;
  sourceLang: TranslationLanguageCode;
  targetLang: TranslationLanguageCode;
  provider: 'gemini' | 'groq';
  signal?: AbortSignal;
}): Promise<TranslateResponse> {
  const safeText = redactOtpForExternalAi(params.text).sanitized;
  const res = await fetch(apiUrl('/api/translate'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: safeText,
      sourceLang: params.sourceLang,
      targetLang: params.targetLang,
      provider: params.provider,
    }),
    signal: params.signal,
  });
  const data = (await res.json()) as {
    providerUsed?: AiProviderId;
    result?: { detectedSourceLang: string; translatedText: string; pronunciation: string };
    error?: string;
  };
  if (!res.ok || !data.result) {
    throw new Error(data.error || 'Translation failed.');
  }
  return {
    providerUsed: data.providerUsed || params.provider,
    detectedSourceLang: data.result.detectedSourceLang,
    translatedText: data.result.translatedText,
    pronunciation: data.result.pronunciation,
  };
}

export async function askKnowledgeBaseApi(params: {
  question: string;
  entries: Pick<KnowledgeEntry, 'id' | 'title' | 'category' | 'content'>[];
  provider: 'gemini' | 'groq';
  signal?: AbortSignal;
}): Promise<{
  answer: string;
  insufficientEvidence: boolean;
  citations: KnowledgeAnswerCitation[];
}> {
  const safeQ = redactOtpForExternalAi(params.question).sanitized;
  const res = await fetch(apiUrl('/api/knowledge/ask'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question: safeQ,
      entries: params.entries,
      provider: params.provider,
    }),
    signal: params.signal,
  });
  const data = (await res.json()) as {
    answer?: string;
    insufficientEvidence?: boolean;
    citations?: KnowledgeAnswerCitation[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Knowledge base query failed.');
  }
  return {
    answer: data.answer || 'No grounded answer available.',
    insufficientEvidence: Boolean(data.insufficientEvidence),
    citations: Array.isArray(data.citations) ? data.citations : [],
  };
}

export async function lookupQrProductApi(code: string): Promise<{
  summary: string;
  sources: GroundingSource[];
}> {
  const res = await fetch(apiUrl('/api/qr/product-lookup'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  const data = (await res.json()) as {
    summary?: string;
    sources?: GroundingSource[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Product lookup failed.');
  }
  return {
    summary: data.summary || 'No product match found.',
    sources: Array.isArray(data.sources) ? data.sources : [],
  };
}

export async function fetchAnalyticsApi(): Promise<AnalyticsSnapshot> {
  const res = await fetch(apiUrl('/api/analytics'));
  const data = (await res.json()) as { analytics?: AnalyticsSnapshot; error?: string };
  if (!res.ok || !data.analytics) {
    throw new Error(data.error || 'Unable to load analytics.');
  }
  return data.analytics;
}

export async function resetAnalyticsApi(): Promise<AnalyticsSnapshot> {
  const res = await fetch(apiUrl('/api/analytics/reset'), { method: 'POST' });
  const data = (await res.json()) as { analytics?: AnalyticsSnapshot; error?: string };
  if (!res.ok || !data.analytics) {
    throw new Error(data.error || 'Unable to reset analytics.');
  }
  return data.analytics;
}

export async function understandScreenForTouchApi(params: {
  provider: 'gemini' | 'groq';
  imageBase64?: string;
  mimeType?: string;
  ocrText?: string;
  elements?: DetectedScreenElement[];
  appName?: string;
  targetQuery?: string;
  requestedAction?: string;
  signal?: AbortSignal;
}): Promise<TouchUnderstandingResult> {
  const res = await fetch(apiUrl('/api/touch/understand'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      provider: params.provider,
      imageBase64: params.imageBase64,
      mimeType: params.mimeType,
      ocrText: params.ocrText ? redactOtpForExternalAi(params.ocrText).sanitized : '',
      elements: params.elements,
      appName: params.appName,
      targetQuery: params.targetQuery ? redactOtpForExternalAi(params.targetQuery).sanitized : '',
      requestedAction: params.requestedAction || 'tap',
    }),
    signal: params.signal,
  });
  const data = (await res.json()) as {
    understanding?: TouchUnderstandingResult;
    error?: string;
  };
  if (!res.ok || !data.understanding) {
    throw new Error(data.error || 'Screen verification failed.');
  }
  return data.understanding;
}





import {
  AgentExecutionLog,
  AgentId,
  FileHistoryEntry,
  KnowledgeEntry,
  LanguagePreference,
} from '../types/sara';
import {
  analyzeFileApi,
  askKnowledgeBaseApi,
  generateTaskPlanApi,
  planSmartCommand,
  runWebResearchApi,
  translateTextApi,
} from './api';
import { analyzeLocalMessageForOtp, redactOtpForExternalAi } from './otpShield';
import { assessQrPayloadSafety } from './qrSafety';
import { assessTouchActionSafety, parseTouchVoiceCommand } from './smartTouchSafety';

export interface AgentDescriptor {
  id: AgentId;
  name: string;
  tagline: string;
  sensitiveActionGate: boolean;
}

export const AGENT_CATALOG: AgentDescriptor[] = [
  {
    id: 'research',
    name: 'ResearchAgent',
    tagline: 'Searches web sources, verifies facts, and separates uncertain claims.',
    sensitiveActionGate: false,
  },
  {
    id: 'study',
    name: 'StudyAgent',
    tagline: 'Answers using Personal Knowledge Base notes with source citations.',
    sensitiveActionGate: false,
  },
  {
    id: 'planner',
    name: 'PlannerAgent',
    tagline: 'Breaks complex goals into prioritized tasks and time slots.',
    sensitiveActionGate: false,
  },
  {
    id: 'phone',
    name: 'PhoneAssistantAgent',
    tagline: 'Plans phone/app actions and pauses for explicit user approval first.',
    sensitiveActionGate: true,
  },
  {
    id: 'file',
    name: 'FileAssistantAgent',
    tagline: 'Analyzes saved documents with minimal scoped file context.',
    sensitiveActionGate: false,
  },
  {
    id: 'voice',
    name: 'VoiceAssistantAgent',
    tagline: 'Prepares concise multilingual spoken responses and translations.',
    sensitiveActionGate: false,
  },
  {
    id: 'security',
    name: 'SecurityAgent',
    tagline: 'Audits URLs, OTPs, and sensitive text completely locally first.',
    sensitiveActionGate: false,
  },
  {
    id: 'touch',
    name: 'SmartTouchAgent',
    tagline: 'Plans verified on-screen interactions with mandatory confirmation and safety blocks.',
    sensitiveActionGate: true,
  },
];

export function routeGoalToAgent(goal: string): AgentId {
  const g = goal.toLowerCase();
  if (
    /(smart touch|screen control|tap button|click button|scroll down|scroll up|scroll page|skip ad|swipe left|swipe right|open menu|\b(?:tap|click)\s+\w+|स्क्रीन कंट्रोल|बटन पर क्लिक|स्क्रॉल)/.test(
      g,
    )
  ) {
    return 'touch';
  }
  if (/(otp|phish|scam|http|https:|link|security|password|safe|safety|audit)/i.test(g)) {
    return 'security';
  }
  if (/(search|latest|news|research|compare|verify|today|price|weather)/i.test(g)) {
    return 'research';
  }
  if (/(plan|schedule|study timetable|routine|tasks|deadline|roadmap|todo)/i.test(g)) {
    return 'planner';
  }
  if (/(call|dial|whatsapp|flashlight|torch|youtube|instagram|open app|alarm|timer)/i.test(g)) {
    return 'phone';
  }
  if (/(pdf|file|document|csv|docx|resume|notes file|summarize file)/i.test(g)) {
    return 'file';
  }
  if (/(translate|hindi|english|hinglish|pronounce|speak|voice)/i.test(g)) {
    return 'voice';
  }
  return 'study';
}

export interface AgentRunDependencies {
  goal: string;
  agentId?: AgentId;
  provider: 'gemini' | 'groq';
  language: LanguagePreference;
  knowledgeEntries: KnowledgeEntry[];
  fileHistory: FileHistoryEntry[];
  signal: AbortSignal;
  approvedSensitiveExecution?: boolean;
  onUpdate: (log: AgentExecutionLog) => void;
}

export class SaraAgentManager {
  public async runGoal(deps: AgentRunDependencies): Promise<AgentExecutionLog> {
    const chosenId = deps.agentId || routeGoalToAgent(deps.goal);
    const meta = AGENT_CATALOG.find((a) => a.id === chosenId) || AGENT_CATALOG[0];
    const now = Date.now();

    const log: AgentExecutionLog = {
      id: `agent-${now}-${Math.random().toString(36).slice(2, 6)}`,
      agentId: meta.id,
      agentName: meta.name,
      goal: redactOtpForExternalAi(deps.goal).sanitized,
      status: 'running',
      progress: 12,
      steps: [`[AgentManager] Routed task to ${meta.name} (minimum scoped context only).`],
      requiresApproval: meta.sensitiveActionGate,
      createdAt: now,
    };

    const emit = (patch: Partial<AgentExecutionLog>) => {
      Object.assign(log, patch);
      deps.onUpdate({ ...log, steps: [...log.steps] });
    };

    emit({});

    const checkCancelled = () => {
      if (deps.signal.aborted) {
        throw new DOMException('Agent run cancelled by user.', 'AbortError');
      }
    };

    try {
      checkCancelled();

      switch (meta.id) {
        case 'security': {
          emit({ progress: 45, steps: [...log.steps, 'Scanning text & links locally via SecurityAgent...'] });
          const otp = analyzeLocalMessageForOtp({
            sender: 'User Input',
            body: deps.goal,
            source: 'notification',
            retentionSeconds: 60,
          });
          const urlTokens = deps.goal.match(/https?:\/\/\S+|www\.\S+/gi) || [];
          const urlReports = urlTokens.map((u) => {
            const safety = assessQrPayloadSafety(u);
            return `• ${u} → ${safety.safetyLevel.toUpperCase()} (${safety.safetyReasons.join(' ')})`;
          });

          const findings: string[] = [];
          if (otp.isOtp) {
            findings.push(`OTP pattern masked locally (${otp.entry?.maskedCode}). Never share this code.`);
          }
          if (otp.suspiciousReason) {
            findings.push(`Warning: ${otp.suspiciousReason}`);
          }
          if (urlReports.length > 0) {
            findings.push(`URL Safety Audit:\n${urlReports.join('\n')}`);
          }
          if (findings.length === 0) {
            findings.push('No OTPs, credentials, or suspicious phishing links detected in this input.');
          }

          emit({
            status: 'completed',
            progress: 100,
            providerUsed: 'local-security-engine',
            steps: [...log.steps, 'Local security audit finished (zero secrets sent to cloud).'],
            result: findings.join('\n\n'),
            finishedAt: Date.now(),
          });
          break;
        }

        case 'research': {
          emit({
            progress: 35,
            steps: [...log.steps, 'Querying grounded web search sources via Gemini...'],
          });
          const research = await runWebResearchApi({
            query: log.goal,
            language: deps.language,
            signal: deps.signal,
          });
          checkCancelled();
          emit({
            progress: 85,
            steps: [...log.steps, `Verified ${research.sources.length} web citations.`],
          });
          const sourceLines = research.sources.map((s) => `- ${s.title} (${s.uri})`).join('\n');
          const result = [
            research.summary,
            research.verifiedFacts.length ? `\nVerified Facts:\n• ${research.verifiedFacts.join('\n• ')}` : '',
            research.uncertainClaims.length
              ? `\nUncertain / Needs Verification:\n• ${research.uncertainClaims.join('\n• ')}`
              : '',
            sourceLines ? `\nSources:\n${sourceLines}` : '',
          ]
            .filter(Boolean)
            .join('\n');

          emit({
            status: 'completed',
            progress: 100,
            providerUsed: 'gemini',
            steps: [...log.steps, 'Research synthesis complete.'],
            result,
            finishedAt: Date.now(),
          });
          break;
        }

        case 'study': {
          emit({
            progress: 40,
            steps: [...log.steps, 'Searching relevant Personal Knowledge Base entries...'],
          });
          const qTokens = log.goal
            .toLowerCase()
            .split(/\s+/)
            .filter((t) => t.length > 2);
          const relevant = deps.knowledgeEntries
            .filter((k) => {
              const hay = `${k.title} ${k.category} ${k.tags.join(' ')} ${k.content}`.toLowerCase();
              return qTokens.length === 0 || qTokens.some((tok) => hay.includes(tok));
            })
            .slice(0, 8)
            .map((k) => ({ id: k.id, title: k.title, category: k.category, content: k.content }));

          emit({
            progress: 68,
            steps: [
              ...log.steps,
              `Passing ${relevant.length} minimum-context KB entries to ${deps.provider.toUpperCase()}...`,
            ],
          });
          const kbAns = await askKnowledgeBaseApi({
            question: log.goal,
            entries: relevant,
            provider: deps.provider,
            signal: deps.signal,
          });
          checkCancelled();
          const citeLine = kbAns.citations.length
            ? `\n\nSupporting Knowledge Citations:\n${kbAns.citations.map((c) => `• ${c.title}: "${c.excerpt}"`).join('\n')}`
            : '';

          emit({
            status: 'completed',
            progress: 100,
            providerUsed: deps.provider,
            steps: [...log.steps, 'Study answer compiled with KB citations.'],
            result: `${kbAns.answer}${citeLine}`,
            finishedAt: Date.now(),
          });
          break;
        }

        case 'planner': {
          emit({
            progress: 45,
            steps: [...log.steps, 'Building prioritized tasks & time slots...'],
          });
          const plan = await generateTaskPlanApi({
            goal: log.goal,
            language: deps.language,
          });
          checkCancelled();
          const taskLines = (plan.tasks || [])
            .map(
              (t, idx) =>
                `${idx + 1}. [${t.priority.toUpperCase()}] ${t.title} (${t.estimatedMinutes}m • ${t.scheduledFor})`,
            )
            .join('\n');

          emit({
            status: 'completed',
            progress: 100,
            providerUsed: 'gemini',
            steps: [...log.steps, `Generated ${plan.tasks?.length || 0} actionable task steps.`],
            result: `${plan.summary}\n\n${taskLines}${plan.clarifyingQuestion ? `\n\nOptional detail: ${plan.clarifyingQuestion}` : ''}`,
            finishedAt: Date.now(),
          });
          break;
        }

        case 'phone': {
          emit({
            progress: 40,
            steps: [...log.steps, 'Planning device/app steps safely via Smart Decision Engine...'],
          });
          const plan = await planSmartCommand(log.goal);
          checkCancelled();

          const stepLines = (plan.steps || [])
            .map((s, idx) => `${idx + 1}. ${s.title}${s.param ? ` (${s.param})` : ''}`)
            .join('\n');

          if (!deps.approvedSensitiveExecution) {
            emit({
              status: 'awaiting_approval',
              progress: 75,
              requiresApproval: true,
              approved: false,
              providerUsed: 'gemini',
              steps: [
                ...log.steps,
                `Planned action for "${plan.targetApp}". Waiting for explicit user approval before device execution.`,
              ],
              result: `Target: ${plan.targetApp}\nSummary: ${plan.intentSummary}\n\nPlanned Steps:\n${stepLines}${plan.limitationNote ? `\n\nNote: ${plan.limitationNote}` : ''}`,
            });
            return { ...log };
          }

          emit({
            status: 'completed',
            progress: 100,
            requiresApproval: true,
            approved: true,
            providerUsed: 'gemini',
            steps: [...log.steps, 'User approved planned phone steps.'],
            result: `Approved Plan (${plan.targetApp}):\n${stepLines}`,
            finishedAt: Date.now(),
          });
          break;
        }

        case 'file': {
          const latestFile = deps.fileHistory[0];
          if (!latestFile) {
            emit({
              status: 'completed',
              progress: 100,
              providerUsed: 'local',
              steps: [...log.steps, 'No saved document found in Files Assistant yet.'],
              result: 'Please upload or open a PDF, TXT, CSV, or DOCX in Files Assistant first so FileAssistantAgent can inspect its text.',
              finishedAt: Date.now(),
            });
            break;
          }
          emit({
            progress: 50,
            steps: [...log.steps, `Analyzing scoped file "${latestFile.name}"...`],
          });
          const analysis = await analyzeFileApi({
            fileName: latestFile.name,
            mimeType: 'text/plain',
            textContent: latestFile.textContent,
            question: log.goal,
            language: deps.language,
          });
          checkCancelled();
          emit({
            status: 'completed',
            progress: 100,
            providerUsed: 'gemini',
            steps: [...log.steps, 'File insights ready.'],
            result: `${analysis.summary}\n\nKey Points:\n• ${(analysis.keyPoints || []).join('\n• ')}`,
            finishedAt: Date.now(),
          });
          break;
        }

        case 'voice': {
          emit({
            progress: 45,
            steps: [...log.steps, `Preparing spoken/translated output via ${deps.provider.toUpperCase()}...`],
          });
          const targetLang =
            deps.language === 'hi' ? 'hi' : deps.language === 'en' ? 'en' : 'hinglish';
          const tr = await translateTextApi({
            text: log.goal,
            sourceLang: 'auto',
            targetLang,
            provider: deps.provider,
            signal: deps.signal,
          });
          checkCancelled();
          emit({
            status: 'completed',
            progress: 100,
            providerUsed: tr.providerUsed,
            steps: [...log.steps, 'Spoken response & pronunciation prepared.'],
            result: `${tr.translatedText}${tr.pronunciation ? `\n\nPronunciation: ${tr.pronunciation}` : ''}`,
            finishedAt: Date.now(),
          });
          break;
        }

        case 'touch': {
          emit({
            progress: 35,
            steps: [...log.steps, 'Evaluating screen interaction safety policy & target verification...'],
          });
          const parsed = parseTouchVoiceCommand(log.goal);
          const actionType = (parsed?.payload?.actionType as
            | 'tap'
            | 'scroll_down'
            | 'scroll_up'
            | 'swipe_left'
            | 'swipe_right'
            | 'back'
            | 'open_menu'
            | 'type_text'
            | 'skip_ad'
            | undefined) || 'tap';
          const parsedTarget =
            (parsed?.payload?.targetLabel as string | undefined) || '';
          const safety = assessTouchActionSafety({
            actionType,
            targetLabel: `${parsedTarget} ${log.goal}`.trim(),
            textInput: parsed?.payload?.textInput as string | undefined,
            requireConfirmForSkipAd: true,
          });

          if (safety.blocked) {
            emit({
              status: 'completed',
              progress: 100,
              requiresApproval: true,
              approved: false,
              providerUsed: 'local-security-engine',
              steps: [...log.steps, 'Blocked by Smart Touch security policy.'],
              result: safety.blockedReason,
              finishedAt: Date.now(),
            });
            break;
          }

          if (!deps.approvedSensitiveExecution) {
            emit({
              status: 'awaiting_approval',
              progress: 75,
              requiresApproval: true,
              approved: false,
              providerUsed: 'local-safety-gate',
              steps: [
                ...log.steps,
                `Prepared Smart Touch action (${parsed?.label || actionType}). Waiting for explicit user approval.`,
              ],
              result: `Requested Smart Touch Action: ${parsed?.label || actionType}\nVerification Requirement: ${
                safety.requiresConfirmation
                  ? safety.confirmationReason
                  : 'Sara requires explicit user permission and Accessibility confirmation before touching the screen.'
              }`,
            });
            return { ...log };
          }

          emit({
            status: 'completed',
            progress: 100,
            requiresApproval: true,
            approved: true,
            providerUsed: 'smart-touch-approved',
            steps: [...log.steps, 'User approved Smart Touch plan. Ready for execution in Smart Touch Control.'],
            result: `Approved Smart Touch step: ${parsed?.label || actionType}. Open Smart Touch Control on Android to dispatch against live Accessibility window elements.`,
            finishedAt: Date.now(),
          });
          break;
        }
      }
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      emit({
        status: isAbort ? 'cancelled' : 'error',
        progress: isAbort ? log.progress : 100,
        error: isAbort ? 'Task cancelled by user.' : err instanceof Error ? err.message : 'Agent failed.',
        steps: [...log.steps, isAbort ? 'Cancelled before completion.' : 'Agent encountered an error.'],
        finishedAt: Date.now(),
      });
    }

    return { ...log };
  }
}

export const agentManager = new SaraAgentManager();

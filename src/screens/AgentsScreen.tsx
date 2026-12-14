import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  Loader2,
  Play,
  ShieldAlert,
  Square,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  AgentExecutionLog,
  AgentId,
  AiProviderId,
  FileHistoryEntry,
  KnowledgeEntry,
  LanguagePreference,
} from '../types/sara';
import { AGENT_CATALOG, agentManager, routeGoalToAgent } from '../services/multiAgentEngine';
import { saraModulesDb } from '../storage/saraModulesDb';

interface AgentsScreenProps {
  defaultProvider: AiProviderId;
  language: LanguagePreference;
  knowledgeEntries: KnowledgeEntry[];
  fileHistory: FileHistoryEntry[];
  onRunApprovedPhoneCommand: (goal: string) => Promise<void>;
  onBack: () => void;
  onToast: (msg: string) => void;
}

export const AgentsScreen: React.FC<AgentsScreenProps> = ({
  defaultProvider,
  language,
  knowledgeEntries,
  fileHistory,
  onRunApprovedPhoneCommand,
  onBack,
  onToast,
}) => {
  const [selectedAgent, setSelectedAgent] = useState<AgentId | 'auto'>('auto');
  const [goal, setGoal] = useState('');
  const [provider, setProvider] = useState<'gemini' | 'groq'>(
    defaultProvider === 'groq' ? 'groq' : 'gemini',
  );
  const [activeLog, setActiveLog] = useState<AgentExecutionLog | null>(null);
  const [logs, setLogs] = useState<AgentExecutionLog[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    void saraModulesDb.listAgentLogs().then(setLogs);
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const isRunning = activeLog?.status === 'running';

  const handleRunAgent = async (approvedSensitive = false, overrideGoal?: string) => {
    const cleanGoal = (overrideGoal ?? goal).trim();
    if (!cleanGoal) {
      onToast('Describe the goal for the Multi-Agent team.');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const targetId = selectedAgent === 'auto' ? routeGoalToAgent(cleanGoal) : selectedAgent;
    const finalLog = await agentManager.runGoal({
      goal: cleanGoal,
      agentId: targetId,
      provider,
      language,
      knowledgeEntries,
      fileHistory,
      signal: controller.signal,
      approvedSensitiveExecution: approvedSensitive,
      onUpdate: (snap) => {
        setActiveLog({ ...snap });
      },
    });

    setActiveLog(finalLog);
    await saraModulesDb.saveAgentLog(finalLog);
    setLogs((prev) => [finalLog, ...prev.filter((l) => l.id !== finalLog.id)]);
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    onToast('Cancelling active agent...');
  };

  const handleApproveSensitive = async () => {
    if (!activeLog) return;
    await onRunApprovedPhoneCommand(activeLog.goal);
    const updated: AgentExecutionLog = {
      ...activeLog,
      status: 'completed',
      progress: 100,
      approved: true,
      steps: [...activeLog.steps, 'User explicitly approved execution in Sara Smart Planner.'],
      finishedAt: Date.now(),
    };
    setActiveLog(updated);
    await saraModulesDb.saveAgentLog(updated);
    setLogs((prev) => [updated, ...prev.filter((l) => l.id !== updated.id)]);
    onToast('Sensitive phone command approved and dispatched.');
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto px-4 py-4 md:px-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/60 bg-slate-900/70 text-slate-200 hover:border-cyan-400/50"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-lg font-semibold text-white">Multi-Agent System</h1>
            <p className="text-xs text-slate-400">
              7 specialized agents with minimum-context isolation, cancellation & approval gates
            </p>
          </div>
        </div>

        <select
          aria-label="Agent Brain Provider"
          value={provider}
          onChange={(e) => setProvider(e.target.value as 'gemini' | 'groq')}
          className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200"
        >
          <option value="gemini">Brain: Gemini</option>
          <option value="groq">Brain: Groq</option>
        </select>
      </div>

      {/* Agent Selector */}
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setSelectedAgent('auto')}
          className={`rounded-xl border p-3 text-left transition ${
            selectedAgent === 'auto'
              ? 'border-cyan-400 bg-cyan-500/15'
              : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
          }`}
        >
          <div className="text-xs font-semibold text-cyan-300">Auto-Route (AgentManager)</div>
          <div className="mt-1 text-[11px] text-slate-400">
            Selects the best agent automatically with minimum context.
          </div>
        </button>

        {AGENT_CATALOG.map((agent) => (
          <button
            key={agent.id}
            type="button"
            onClick={() => setSelectedAgent(agent.id)}
            className={`rounded-xl border p-3 text-left transition ${
              selectedAgent === agent.id
                ? 'border-cyan-400 bg-cyan-500/15'
                : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between gap-1 text-xs font-semibold text-white">
              <span>{agent.name}</span>
              {agent.sensitiveActionGate && (
                <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
              )}
            </div>
            <div className="mt-1 text-[11px] text-slate-400">{agent.tagline}</div>
          </button>
        ))}
      </div>

      {/* Goal Runner */}
      <div className="mb-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !isRunning) void handleRunAgent(false);
            }}
            placeholder="Describe task (e.g., Audit this URL, Create 2-hour study plan, Check latest ISRO mission)..."
            className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
          />
          {isRunning ? (
            <button
              type="button"
              onClick={handleCancel}
              className="flex items-center justify-center gap-2 rounded-xl bg-rose-500 px-5 py-2.5 text-xs font-semibold text-white"
            >
              <Square className="h-3.5 w-3.5" /> Cancel Task
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleRunAgent(false)}
              className="flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-5 py-2.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
            >
              <Play className="h-3.5 w-3.5" /> Run Agent
            </button>
          )}
        </div>
      </div>

      {/* Active Task Progress */}
      {activeLog && (
        <div className="mb-4 rounded-2xl border border-cyan-500/35 bg-slate-900/80 p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {activeLog.status === 'running' ? (
                <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
              ) : activeLog.status === 'awaiting_approval' ? (
                <ShieldAlert className="h-4 w-4 text-amber-400" />
              ) : activeLog.status === 'cancelled' || activeLog.status === 'error' ? (
                <XCircle className="h-4 w-4 text-rose-400" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              )}
              <span className="text-sm font-semibold text-white">{activeLog.agentName}</span>
            </div>
            <span className="text-xs font-medium uppercase text-cyan-300">
              {activeLog.status.replace('_', ' ')} • {activeLog.progress}%
            </span>
          </div>

          <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-cyan-400 transition-all duration-300"
              style={{ width: `${activeLog.progress}%` }}
            />
          </div>

          <ul className="mb-3 space-y-1 text-[11px] text-slate-300">
            {activeLog.steps.map((st, idx) => (
              <li key={idx}>• {st}</li>
            ))}
          </ul>

          {activeLog.status === 'awaiting_approval' && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
              <span>PhoneAssistantAgent requires explicit approval before running device actions.</span>
              <button
                type="button"
                onClick={() => void handleApproveSensitive()}
                className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950"
              >
                Approve & Execute
              </button>
            </div>
          )}

          {activeLog.result && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
              <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-100">
                {activeLog.result}
              </pre>
            </div>
          )}
          {activeLog.error && (
            <p className="mt-2 text-xs text-rose-400">{activeLog.error}</p>
          )}
        </div>
      )}

      {/* Execution History */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-300">
            <Bot className="h-4 w-4 text-cyan-400" />
            Agent Execution Logs ({logs.length})
          </div>
          {logs.length > 0 && (
            <button
              type="button"
              onClick={() => {
                void saraModulesDb.clearAgentLogs();
                setLogs([]);
              }}
              className="flex items-center gap-1 text-[11px] text-rose-400 hover:underline"
            >
              <Trash2 className="h-3 w-3" /> Clear Logs
            </button>
          )}
        </div>
        {logs.length === 0 ? (
          <p className="text-xs text-slate-500">No agent runs recorded yet.</p>
        ) : (
          <div className="space-y-2">
            {logs.slice(0, 15).map((item) => (
              <div
                key={item.id}
                onClick={() => setActiveLog(item)}
                className="cursor-pointer rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs hover:border-cyan-500/40"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-cyan-300">{item.agentName}</span>
                  <span className="text-[11px] uppercase text-slate-400">{item.status}</span>
                </div>
                <div className="mt-0.5 truncate text-white">{item.goal}</div>
                <div className="mt-1 text-[10px] text-slate-500">
                  {new Date(item.createdAt).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

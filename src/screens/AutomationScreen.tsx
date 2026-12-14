import React, { useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  OctagonAlert,
  Play,
  Plus,
  Trash2,
  Workflow,
  X,
} from 'lucide-react';
import {
  AutomationRoutine,
  ExecutionHistoryEntry,
  RoutineActionType,
  RoutineStep,
} from '../types/sara';

interface AutomationScreenProps {
  routines: AutomationRoutine[];
  history: ExecutionHistoryEntry[];
  runningRoutineId: string | null;
  emergencyHalted: boolean;
  onCreateRoutine: (routine: Omit<AutomationRoutine, 'id'>) => void;
  onUpdateRoutine: (id: string, updates: Partial<AutomationRoutine>) => void;
  onDeleteRoutine: (id: string) => void;
  onRunRoutine: (routine: AutomationRoutine) => void;
  onStopAllAutomations: () => void;
  onClearHistory: () => void;
}

const ACTION_OPTIONS: Array<{ type: RoutineActionType; label: string; defaultParam?: string }> = [
  { type: 'open_youtube', label: 'Open YouTube', defaultParam: 'Productivity music' },
  { type: 'set_timer', label: 'Set Timer (seconds)', defaultParam: '300' },
  { type: 'flashlight_on', label: 'Turn Flashlight On' },
  { type: 'flashlight_off', label: 'Turn Flashlight Off' },
  { type: 'open_camera', label: 'Open Camera' },
  { type: 'prepare_whatsapp', label: 'Prepare WhatsApp Message', defaultParam: 'Hello from SARA AI!' },
  { type: 'speak_briefing', label: 'Speak Voice Announcement', defaultParam: 'Routine executed.' },
  { type: 'smart_touch_action', label: 'Smart Touch Gesture (scroll_down / back / open_menu)', defaultParam: 'scroll_down' },
];

export const AutomationScreen: React.FC<AutomationScreenProps> = ({
  routines,
  history,
  runningRoutineId,
  emergencyHalted,
  onCreateRoutine,
  onUpdateRoutine,
  onDeleteRoutine,
  onRunRoutine,
  onStopAllAutomations,
  onClearHistory,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<AutomationRoutine | null>(null);
  const [name, setName] = useState('');
  const [triggerPhrase, setTriggerPhrase] = useState('');
  const [description, setDescription] = useState('');
  const [actionType, setActionType] = useState<RoutineActionType>('open_youtube');
  const [actionParam, setActionParam] = useState('');

  const openCreate = () => {
    setEditingRoutine(null);
    setName('');
    setTriggerPhrase('');
    setDescription('');
    setActionType('open_youtube');
    setActionParam('AI news');
    setModalOpen(true);
  };

  const openEdit = (r: AutomationRoutine) => {
    setEditingRoutine(r);
    setName(r.name);
    setTriggerPhrase(r.triggerPhrase);
    setDescription(r.description);
    const first = r.steps[0];
    setActionType(first?.type || 'open_youtube');
    setActionParam(first?.param || '');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const actionMeta = ACTION_OPTIONS.find((a) => a.type === actionType);
    const step: RoutineStep = {
      id: `step-${Date.now()}`,
      type: actionType,
      label: actionMeta?.label || actionType,
      param: actionParam.trim() || undefined,
    };

    if (editingRoutine) {
      onUpdateRoutine(editingRoutine.id, {
        name: name.trim(),
        triggerPhrase: triggerPhrase.trim() || name.trim(),
        description: description.trim() || actionMeta?.label || 'Custom routine',
        steps: [step],
      });
    } else {
      onCreateRoutine({
        name: name.trim(),
        triggerPhrase: triggerPhrase.trim() || name.trim(),
        description: description.trim() || actionMeta?.label || 'Custom routine',
        enabled: true,
        approved: true,
        steps: [step],
      });
    }
    setModalOpen(false);
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pb-24 pt-4 lg:px-8 lg:pb-10 lg:pt-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Automation
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Create, approve, enable, and run device command routines
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onStopAllAutomations}
            className="flex min-h-[42px] items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-500/25 transition-colors whitespace-nowrap"
          >
            <OctagonAlert className="h-4 w-4" />
            Stop All Automations
          </button>

          <button
            type="button"
            onClick={openCreate}
            className="flex min-h-[42px] items-center gap-2 rounded-xl bg-cyan-600 dark:bg-cyan-500 px-4 py-2 text-xs font-semibold text-white dark:text-slate-950 hover:bg-cyan-500 dark:hover:bg-cyan-400 transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Create Routine
          </button>
        </div>
      </header>

      {/* Routines Grid */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {routines.map((routine) => {
          const isRunning = runningRoutineId === routine.id;
          return (
            <article
              key={routine.id}
              className="sara-glass flex flex-col justify-between rounded-3xl p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/15 text-blue-700 dark:text-blue-300 shrink-0">
                      <Workflow className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white truncate">
                        {routine.name}
                      </h2>
                      <p className="text-xs text-cyan-700 dark:text-cyan-300 truncate">
                        Trigger: &quot;{routine.triggerPhrase}&quot;
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateRoutine(routine.id, { enabled: !routine.enabled })
                    }
                    className={`min-h-[34px] rounded-xl px-3 text-xs font-semibold transition-colors shrink-0 ${
                      routine.enabled
                        ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/40'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {routine.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                </div>

                <p className="mt-3 text-sm text-slate-700 dark:text-slate-300">
                  {routine.description}
                </p>

                <div className="mt-3 space-y-1.5">
                  {routine.steps.map((st, idx) => (
                    <div
                      key={st.id}
                      className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-900/70 px-3 py-2 text-xs text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800/70"
                    >
                      <span>
                        {idx + 1}. {st.label}
                      </span>
                      {st.param && (
                        <span className="font-mono-tech text-slate-500 dark:text-slate-400 truncate max-w-[140px]">
                          {st.param}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(routine)}
                    aria-label="Edit routine"
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteRoutine(routine.id)}
                    aria-label="Delete routine"
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!routine.enabled || emergencyHalted || isRunning}
                  onClick={() => onRunRoutine(routine)}
                  className="flex min-h-[42px] items-center gap-2 rounded-xl bg-cyan-600 dark:bg-cyan-500 px-4 py-2 text-xs font-semibold text-white dark:text-slate-950 hover:bg-cyan-500 dark:hover:bg-cyan-400 disabled:opacity-40 transition-colors whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5" />
                  {isRunning ? 'Running...' : 'Run Routine'}
                </button>
              </div>
            </article>
          );
        })}
      </section>

      {/* Execution History */}
      <section className="sara-glass rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Execution History
          </h2>
          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              Clear Log
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No routines executed yet. Click &quot;Run Routine&quot; on any enabled workflow above.
          </p>
        ) : (
          <div className="space-y-2">
            {history.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/60 px-4 py-3 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <CheckCircle2
                    className={`h-4 w-4 shrink-0 ${
                      entry.status === 'completed'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : entry.status === 'stopped'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-rose-600 dark:text-rose-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {entry.routineName}
                    </span>
                    <span className="mx-2 text-slate-400 dark:text-slate-500">·</span>
                    <span className="text-slate-700 dark:text-slate-300">{entry.detail}</span>
                  </div>
                </div>
                <span className="font-mono-tech text-slate-500 dark:text-slate-400">
                  {new Date(entry.timestamp).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Create / Edit Routine Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSave}
            className="sara-glass w-full max-w-lg rounded-3xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {editingRoutine ? 'Edit Routine' : 'Create Routine'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs text-slate-700 dark:text-slate-300 mb-1">
                Routine Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Night Desk Briefing"
                className="min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-700 dark:text-slate-300 mb-1">
                Voice Trigger Phrase
              </label>
              <input
                type="text"
                value={triggerPhrase}
                onChange={(e) => setTriggerPhrase(e.target.value)}
                placeholder="e.g., Start night briefing"
                className="min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-700 dark:text-slate-300 mb-1">
                Primary Action
              </label>
              <select
                value={actionType}
                onChange={(e) => {
                  const t = e.target.value as RoutineActionType;
                  setActionType(t);
                  const found = ACTION_OPTIONS.find((o) => o.type === t);
                  setActionParam(found?.defaultParam || '');
                }}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:border-cyan-500 focus:outline-none"
              >
                {ACTION_OPTIONS.map((o) => (
                  <option key={o.type} value={o.type}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-700 dark:text-slate-300 mb-1">
                Action Parameter (optional)
              </label>
              <input
                type="text"
                value={actionParam}
                onChange={(e) => setActionParam(e.target.value)}
                placeholder="Seconds, search query, or message..."
                className="min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-700 dark:text-slate-300 mb-1">
                Description
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short summary of what this routine automates"
                className="min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-cyan-600 dark:bg-cyan-500 px-5 py-2 text-sm font-semibold text-white dark:text-slate-950 hover:bg-cyan-500 dark:hover:bg-cyan-400"
              >
                Save Routine
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

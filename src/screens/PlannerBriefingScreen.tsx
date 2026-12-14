import React, { useEffect, useState } from 'react';
import {
  BatteryCharging,
  BellRing,
  CalendarClock,
  CheckCircle2,
  Clock,
  CloudSun,
  ListChecks,
  Plus,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  AppNotification,
  LanguagePreference,
  PlannerTaskItem,
  ReminderItem,
  SaraSettings,
} from '../types/sara';
import {
  fetchBriefingWeatherApi,
  GeneratedTaskPlan,
  generateTaskPlanApi,
} from '../services/api';
import { DeviceTelemetryInfo, getRealDeviceTelemetry } from '../services/capacitorBridge';

interface PlannerBriefingScreenProps {
  initialTab?: 'planner' | 'briefing';
  settings: SaraSettings;
  language: LanguagePreference;
  isOffline: boolean;
  tasks: PlannerTaskItem[];
  reminders: ReminderItem[];
  notifications: AppNotification[];
  onAddTasks: (items: PlannerTaskItem[]) => void;
  onUpdateTask: (id: string, updates: Partial<PlannerTaskItem>) => void;
  onDeleteTask: (id: string) => void;
  onAddReminder: (item: ReminderItem) => void;
  onToggleReminder: (id: string) => void;
  onDeleteReminder: (id: string) => void;
  onUpdateSettings: (updates: Partial<SaraSettings>) => void;
  onSpeakText: (text: string) => void;
  onNotify: (msg: string) => void;
}

export const PlannerBriefingScreen: React.FC<PlannerBriefingScreenProps> = ({
  initialTab = 'planner',
  settings,
  language,
  isOffline,
  tasks,
  reminders,
  notifications,
  onAddTasks,
  onUpdateTask,
  onDeleteTask,
  onAddReminder,
  onToggleReminder,
  onDeleteReminder,
  onUpdateSettings,
  onSpeakText,
  onNotify,
}) => {
  const [tab, setTab] = useState<'planner' | 'briefing'>(initialTab);
  const [goalInput, setGoalInput] = useState('');
  const [clarificationInput, setClarificationInput] = useState('');
  const [planning, setPlanning] = useState(false);
  const [draftPlan, setDraftPlan] = useState<GeneratedTaskPlan | null>(null);

  const [remTitle, setRemTitle] = useState('');
  const [remDue, setRemDue] = useState('Today 6:00 PM');

  const [locationHint, setLocationHint] = useState('New Delhi, India');
  const [weatherText, setWeatherText] = useState('Tap Refresh Weather to check live conditions.');
  const [telemetry, setTelemetry] = useState<DeviceTelemetryInfo | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    void getRealDeviceTelemetry().then(setTelemetry);
  }, []);

  const runSmartPlanner = async (withClarification = false) => {
    if (!goalInput.trim()) return;
    if (isOffline) {
      onNotify('Offline Mode: AI task generation requires internet. You can still add manual tasks & reminders below.');
      return;
    }
    setPlanning(true);
    try {
      const plan = await generateTaskPlanApi({
        goal: goalInput.trim(),
        clarificationAnswer: withClarification ? clarificationInput.trim() : undefined,
        language,
      });
      setDraftPlan(plan);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Smart planner failed.');
    } finally {
      setPlanning(false);
    }
  };

  const approveDraftPlan = () => {
    if (!draftPlan?.tasks?.length) return;
    const now = Date.now();
    const mapped: PlannerTaskItem[] = draftPlan.tasks.map((t, idx) => ({
      id: `tsk-${now}-${idx}`,
      title: t.title,
      priority:
        t.priority === 'high' || t.priority === 'low' ? t.priority : 'medium',
      estimatedMinutes: Math.max(5, Number(t.estimatedMinutes) || 30),
      scheduledFor: t.scheduledFor || 'Upcoming',
      dependencies: Array.isArray(t.dependencies) ? t.dependencies : [],
      status: 'pending',
      createdAt: now + idx,
    }));
    onAddTasks(mapped);
    mapped.forEach((t, idx) => {
      onAddReminder({
        id: `rem-plan-${now}-${idx}`,
        title: t.title,
        dueAtText: t.scheduledFor,
        completed: false,
        createdAt: now + idx,
      });
    });
    setDraftPlan(null);
    setClarificationInput('');
    onNotify(`Approved ${mapped.length} tasks and created reminders.`);
  };

  const refreshWeather = async () => {
    if (isOffline || !settings.briefingWeather) {
      setWeatherText('Weather unavailable while offline or disabled.');
      return;
    }
    try {
      const res = await fetchBriefingWeatherApi({ locationHint, language });
      setWeatherText(res.weatherSummary);
    } catch {
      setWeatherText('Unable to fetch weather right now.');
    }
  };

  const pendingTasks = tasks.filter((t) => t.status === 'pending');
  const completedTasks = tasks.filter((t) => t.status === 'completed');
  const activeReminders = reminders.filter((r) => !r.completed);

  const buildBriefingScript = (): string => {
    const now = new Date();
    const parts: string[] = [
      `Good day ${settings.userName}. Today is ${now.toLocaleDateString([], {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      })}, and the time is ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`,
    ];
    if (settings.briefingWeather && !isOffline && !weatherText.startsWith('Tap Refresh')) {
      parts.push(`Weather update: ${weatherText}`);
    }
    if (telemetry?.batteryLevel !== null && telemetry?.batteryLevel !== undefined) {
      parts.push(`Device battery is at ${telemetry.batteryLevel} percent.`);
    }
    if (settings.briefingTasks) {
      parts.push(
        pendingTasks.length > 0
          ? `You have ${pendingTasks.length} pending tasks, starting with ${pendingTasks[0].title}.`
          : 'You have no pending planned tasks.',
      );
    }
    if (settings.briefingReminders) {
      parts.push(
        activeReminders.length > 0
          ? `You have ${activeReminders.length} upcoming reminders.`
          : 'No upcoming reminders scheduled.',
      );
    }
    if (settings.briefingNotificationsAloud && notifications.length > 0) {
      parts.push(`Latest alert: ${notifications[0].title}.`);
    }
    return parts.join(' ');
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 pb-28 pt-4 lg:px-8 lg:pb-10 lg:pt-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Smart Planner & Daily Briefing
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Multi-step task planning, reminders, schedule tracking, and voice daily briefings
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-1">
          <button
            type="button"
            onClick={() => setTab('planner')}
            className={`min-h-[38px] rounded-xl px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'planner'
                ? 'bg-cyan-500 text-slate-950'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Smart Task Planner
          </button>
          <button
            type="button"
            onClick={() => setTab('briefing')}
            className={`min-h-[38px] rounded-xl px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'briefing'
                ? 'bg-cyan-500 text-slate-950'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Daily Briefing
          </button>
        </div>
      </header>

      {tab === 'planner' ? (
        <div className="space-y-5">
          <section className="sara-glass rounded-3xl p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Plan a Goal with Sara
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runSmartPlanner(false);
              }}
              className="flex flex-col gap-2 sm:flex-row"
            >
              <input
                type="text"
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                placeholder='Example: "Sara, kal ke liye mera study plan banao"'
                className="min-h-[44px] flex-1 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 text-sm text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={planning}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-cyan-500 px-5 text-xs font-semibold text-slate-950 disabled:opacity-50 whitespace-nowrap"
              >
                <Sparkles className="h-4 w-4" />
                {planning ? 'Planning...' : 'Generate Plan'}
              </button>
            </form>

            {draftPlan && (
              <div className="rounded-2xl border border-cyan-500/35 bg-cyan-500/10 p-4 space-y-3">
                <p className="text-xs font-medium text-slate-800 dark:text-cyan-100">
                  {draftPlan.summary}
                </p>

                {draftPlan.needsClarification && draftPlan.clarifyingQuestion && (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 space-y-2">
                    <p className="text-xs text-amber-800 dark:text-amber-200">
                      Clarification needed: {draftPlan.clarifyingQuestion}
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={clarificationInput}
                        onChange={(e) => setClarificationInput(e.target.value)}
                        placeholder="Reply with your subjects, hours, or preferences..."
                        className="min-h-[38px] flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => void runSmartPlanner(true)}
                        className="min-h-[38px] rounded-xl bg-amber-500 px-3.5 text-xs font-semibold text-slate-950"
                      >
                        Refine Plan
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  {draftPlan.tasks.map((t, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-950/70 p-3 text-xs"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {i + 1}. {t.title}
                      </div>
                      <div className="mt-1 text-slate-500 dark:text-slate-400">
                        Priority: {t.priority} · Est: {t.estimatedMinutes} min · Time: {t.scheduledFor}
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={approveDraftPlan}
                  className="min-h-[42px] rounded-xl bg-emerald-500 px-5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  Approve Plan & Create Reminders
                </button>
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Tasks Tracker */}
            <section className="sara-glass rounded-3xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <ListChecks className="h-4 w-4 text-cyan-500" />
                  Tasks ({pendingTasks.length} pending / {completedTasks.length} done)
                </h2>
              </div>
              {tasks.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No tasks yet. Generate a plan above to add structured tasks.
                </p>
              ) : (
                <div className="space-y-2">
                  {tasks.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateTask(t.id, {
                            status: t.status === 'completed' ? 'pending' : 'completed',
                          })
                        }
                        className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                      >
                        <CheckCircle2
                          className={`h-4 w-4 mt-0.5 shrink-0 ${
                            t.status === 'completed' ? 'text-emerald-500' : 'text-slate-400'
                          }`}
                        />
                        <div className="min-w-0">
                          <div
                            className={`text-xs font-semibold ${
                              t.status === 'completed'
                                ? 'line-through text-slate-400'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {t.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {t.priority.toUpperCase()} · {t.estimatedMinutes}m · {t.scheduledFor}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        aria-label="Reschedule task"
                        onClick={() =>
                          onUpdateTask(t.id, { scheduledFor: 'Tomorrow 9:00 AM' })
                        }
                        className="rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] text-slate-600 dark:text-slate-300"
                      >
                        Reschedule
                      </button>
                      <button
                        type="button"
                        aria-label="Delete task"
                        onClick={() => onDeleteTask(t.id)}
                        className="text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Reminders */}
            <section className="sara-glass rounded-3xl p-5 space-y-3">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <BellRing className="h-4 w-4 text-cyan-500" />
                Reminders ({activeReminders.length} active)
              </h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!remTitle.trim()) return;
                  onAddReminder({
                    id: `rem-${Date.now()}`,
                    title: remTitle.trim(),
                    dueAtText: remDue.trim() || 'Soon',
                    completed: false,
                    createdAt: Date.now(),
                  });
                  setRemTitle('');
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={remTitle}
                  onChange={(e) => setRemTitle(e.target.value)}
                  placeholder="Reminder title..."
                  className="min-h-[40px] flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={remDue}
                  onChange={(e) => setRemDue(e.target.value)}
                  placeholder="Time"
                  className="min-h-[40px] w-28 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  className="flex min-h-[40px] items-center gap-1 rounded-xl bg-cyan-500 px-3 text-xs font-semibold text-slate-950"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </form>

              <div className="space-y-2">
                {reminders.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleReminder(r.id)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <Clock className="h-4 w-4 text-cyan-500 shrink-0" />
                      <div className="min-w-0">
                        <div
                          className={`text-xs font-semibold ${
                            r.completed
                              ? 'line-through text-slate-400'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {r.title}
                        </div>
                        <div className="text-[11px] text-slate-500">{r.dueAtText}</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteReminder(r.id)}
                      className="text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <section className="sara-glass rounded-3xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Daily Personal Briefing for {settings.userName}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {new Date().toLocaleDateString([], {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}{' '}
                  · {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSpeakText(buildBriefingScript())}
                className="flex min-h-[42px] items-center gap-2 rounded-2xl bg-cyan-500 px-5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
              >
                <Volume2 className="h-4 w-4" />
                Speak Daily Briefing
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {settings.briefingWeather && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-cyan-600 dark:text-cyan-300">
                    <CloudSun className="h-4 w-4" />
                    Weather
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                    {isOffline ? 'Weather unavailable in Offline Mode.' : weatherText}
                  </p>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={locationHint}
                      onChange={(e) => setLocationHint(e.target.value)}
                      className="min-h-[32px] w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() => void refreshWeather()}
                      className="rounded-lg bg-cyan-500/20 px-2.5 text-[11px] font-semibold text-cyan-700 dark:text-cyan-200 whitespace-nowrap"
                    >
                      Refresh
                    </button>
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-cyan-600 dark:text-cyan-300">
                  <BatteryCharging className="h-4 w-4" />
                  Battery & Device
                </div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                  {telemetry?.batteryLevel !== null && telemetry?.batteryLevel !== undefined
                    ? `${telemetry.batteryLevel}% ${telemetry.isCharging ? '(Charging)' : ''}`
                    : 'Web Runtime'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isOffline ? 'Offline Mode Active' : 'Cloud Link Ready'}
                </p>
              </div>

              {settings.briefingTasks && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-cyan-600 dark:text-cyan-300">
                    <ListChecks className="h-4 w-4" />
                    Pending Tasks
                  </div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                    {pendingTasks.length} tasks
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {pendingTasks[0]?.title || 'All clear'}
                  </p>
                </div>
              )}

              {settings.briefingReminders && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-cyan-600 dark:text-cyan-300">
                    <CalendarClock className="h-4 w-4" />
                    Reminders & Schedule
                  </div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                    {activeReminders.length} upcoming
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    Morning schedule: {settings.briefingTime}
                  </p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 pt-2 border-t border-slate-200 dark:border-slate-800">
              <label className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs">
                <span>Include Weather</span>
                <input
                  type="checkbox"
                  checked={settings.briefingWeather}
                  onChange={(e) => onUpdateSettings({ briefingWeather: e.target.checked })}
                  className="h-4 w-4 accent-cyan-500"
                />
              </label>
              <label className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs">
                <span>Include Tasks</span>
                <input
                  type="checkbox"
                  checked={settings.briefingTasks}
                  onChange={(e) => onUpdateSettings({ briefingTasks: e.target.checked })}
                  className="h-4 w-4 accent-cyan-500"
                />
              </label>
              <label className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs">
                <span>Include Reminders</span>
                <input
                  type="checkbox"
                  checked={settings.briefingReminders}
                  onChange={(e) => onUpdateSettings({ briefingReminders: e.target.checked })}
                  className="h-4 w-4 accent-cyan-500"
                />
              </label>
              <label className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs">
                <span>Read Alerts Aloud</span>
                <input
                  type="checkbox"
                  checked={settings.briefingNotificationsAloud}
                  onChange={(e) =>
                    onUpdateSettings({ briefingNotificationsAloud: e.target.checked })
                  }
                  className="h-4 w-4 accent-cyan-500"
                />
              </label>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};

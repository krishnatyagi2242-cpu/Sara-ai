import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  CheckCheck,
  Lock,
  Plus,
  Search,
  Settings,
  Shield,
  Trash2,
} from 'lucide-react';
import { ManagedNotificationItem, NotificationPrivacyConfig } from '../types/sara';
import { openAndroidSettings } from '../services/capacitorBridge';
import { containsOtpPattern, redactOtpForExternalAi } from '../services/otpShield';

interface NotificationsCenterScreenProps {
  items: ManagedNotificationItem[];
  privacy: NotificationPrivacyConfig;
  onUpdatePrivacy: (next: NotificationPrivacyConfig) => void;
  onUpdateItems: (next: ManagedNotificationItem[]) => void;
  onBack: () => void;
  onToast: (msg: string) => void;
}

export const NotificationsCenterScreen: React.FC<NotificationsCenterScreenProps> = ({
  items,
  privacy,
  onUpdatePrivacy,
  onUpdateItems,
  onBack,
  onToast,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'unread' | 'reminders'>('all');
  const [testApp, setTestApp] = useState('Calendar');
  const [testTitle, setTestTitle] = useState('');
  const [testBody, setTestBody] = useState('');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (privacy.mutedPackages.includes(item.packageName)) return false;
      if (filterMode === 'unread' && item.read) return false;
      if (filterMode === 'reminders' && !item.isReminder) return false;
      if (!q) return true;
      return `${item.appName} ${item.title} ${item.body}`.toLowerCase().includes(q);
    });
  }, [items, searchQuery, filterMode, privacy.mutedPackages]);

  const groupedByApp = useMemo(() => {
    const groups = new Map<string, ManagedNotificationItem[]>();
    for (const item of filtered) {
      const list = groups.get(item.appName) || [];
      list.push(item);
      groups.set(item.appName, list);
    }
    return Array.from(groups.entries());
  }, [filtered]);

  const handleIngestNotification = () => {
    if (!privacy.accessGranted) {
      onToast('Grant Notification Center access below first.');
      return;
    }
    if (!testTitle.trim() || !testBody.trim()) {
      onToast('Title and notification message are required.');
      return;
    }
    const otpDetected = containsOtpPattern(`${testTitle} ${testBody}`);
    const safeBody =
      privacy.maskOtpStrict && otpDetected
        ? redactOtpForExternalAi(testBody.trim()).sanitized
        : testBody.trim();

    const isReminder = /\b(remind|due|meeting|bill|deadline|alarm|appointment)\b/i.test(
      `${testTitle} ${testBody}`,
    );

    const entry: ManagedNotificationItem = {
      id: `mnotif-${Date.now()}`,
      appName: testApp,
      packageName: `app.${testApp.toLowerCase().replace(/\s+/g, '')}`,
      title: testTitle.trim(),
      body: safeBody,
      isReminder,
      priority: isReminder ? 'high' : 'normal',
      read: false,
      redactedOtp: otpDetected,
      timestamp: Date.now(),
    };
    onUpdateItems([entry, ...items]);
    setTestTitle('');
    setTestBody('');
    if (otpDetected) {
      onToast('OTP digits automatically masked by Notification Privacy Guard.');
    } else {
      onToast('Notification added to Smart Notification Center.');
    }
  };

  const handleMarkRead = (id: string) => {
    onUpdateItems(items.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const handleMarkAllRead = () => {
    onUpdateItems(items.map((n) => ({ ...n, read: true })));
    onToast('All notifications marked read.');
  };

  const handleDelete = (id: string) => {
    onUpdateItems(items.filter((n) => n.id !== id));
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
            <h1 className="text-lg font-semibold text-white">Smart Notification Center</h1>
            <p className="text-xs text-slate-400">
              Permission-gated notification management, app grouping, reminder highlights & OTP masking
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleMarkAllRead}
          className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-cyan-300 hover:border-cyan-400"
        >
          <CheckCheck className="h-3.5 w-3.5" /> Mark All Read
        </button>
      </div>

      {/* Privacy & Access Controls */}
      <div className="mb-4 rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
            <Shield className="h-4 w-4" />
            Permission & Privacy Controls
          </div>
          <button
            type="button"
            onClick={() => void openAndroidSettings('notifications')}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] text-slate-200"
          >
            <Settings className="h-3 w-3" /> Android Notification Settings
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <span className="text-slate-200">Notification Access</span>
            <input
              type="checkbox"
              checked={privacy.accessGranted}
              onChange={(e) => onUpdatePrivacy({ ...privacy, accessGranted: e.target.checked })}
              className="h-4 w-4 accent-cyan-400"
            />
          </label>
          <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <span className="text-slate-200">Strict OTP Masking</span>
            <input
              type="checkbox"
              checked={privacy.maskOtpStrict}
              onChange={(e) => onUpdatePrivacy({ ...privacy, maskOtpStrict: e.target.checked })}
              className="h-4 w-4 accent-cyan-400"
            />
          </label>
          <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <span className="text-slate-200">Group by App</span>
            <input
              type="checkbox"
              checked={privacy.groupByApp}
              onChange={(e) => onUpdatePrivacy({ ...privacy, groupByApp: e.target.checked })}
              className="h-4 w-4 accent-cyan-400"
            />
          </label>
          <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <span className="text-slate-200">Cloud AI Summary</span>
            <input
              type="checkbox"
              checked={privacy.allowCloudSummary}
              onChange={(e) => onUpdatePrivacy({ ...privacy, allowCloudSummary: e.target.checked })}
              className="h-4 w-4 accent-cyan-400"
            />
          </label>
        </div>
      </div>

      {!privacy.accessGranted ? (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-6 text-center">
          <Lock className="mx-auto mb-2 h-6 w-6 text-amber-300" />
          <p className="text-sm font-medium text-amber-100">Notification Access Disabled</p>
          <p className="mt-1 text-xs text-amber-200/80">
            Enable "Notification Access" above (and Android Notification Listener on mobile) to manage and organize notifications here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Search & Filter */}
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search notifications by app, title, or text..."
                className="w-full rounded-xl border border-slate-800 bg-slate-900/70 py-2 pl-9 pr-3 text-xs text-white"
              />
            </div>
            <div className="flex rounded-xl border border-slate-800 bg-slate-900 p-1 text-xs">
              {(['all', 'unread', 'reminders'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setFilterMode(m)}
                  className={`rounded-lg px-3 py-1.5 capitalize ${
                    filterMode === m ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {/* Add / Route Notification Tester */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-3">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Add / Route Notification Entry (OTP Automatically Masked)
            </div>
            <div className="grid gap-2 sm:grid-cols-4">
              <input
                type="text"
                value={testApp}
                onChange={(e) => setTestApp(e.target.value)}
                placeholder="App (e.g. Calendar)"
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                value={testTitle}
                onChange={(e) => setTestTitle(e.target.value)}
                placeholder="Title"
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                value={testBody}
                onChange={(e) => setTestBody(e.target.value)}
                placeholder="Message body"
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
              <button
                type="button"
                onClick={handleIngestNotification}
                className="flex items-center justify-center gap-1 rounded-xl bg-cyan-500 px-3 py-2 text-xs font-semibold text-slate-950"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>
          </div>

          {/* Notification List */}
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-xs text-slate-400">
              No notifications match your current filter.
            </div>
          ) : privacy.groupByApp ? (
            <div className="space-y-4">
              {groupedByApp.map(([appName, groupItems]) => (
                <div key={appName} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
                      <Bell className="h-3.5 w-3.5" />
                      {appName} ({groupItems.length})
                    </div>
                  </div>
                  <div className="space-y-2">
                    {groupItems.map((n) => (
                      <div
                        key={n.id}
                        className={`rounded-xl border p-3 text-xs ${
                          n.isReminder
                            ? 'border-amber-500/40 bg-amber-950/20'
                            : 'border-slate-800 bg-slate-950/70'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className={`font-semibold ${n.read ? 'text-slate-400' : 'text-white'}`}>
                                {n.title}
                              </span>
                              {n.isReminder && (
                                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                                  Reminder
                                </span>
                              )}
                              {n.redactedOtp && (
                                <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                                  OTP Masked
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-slate-300">{n.body}</p>
                          </div>
                          <div className="flex items-center gap-1">
                            {!n.read && (
                              <button
                                type="button"
                                onClick={() => handleMarkRead(n.id)}
                                className="rounded px-2 py-1 text-[11px] text-cyan-300 hover:bg-slate-800"
                              >
                                Mark Read
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label="Delete notification"
                              onClick={() => handleDelete(n.id)}
                              className="rounded p-1 text-rose-400 hover:bg-slate-800"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-2">
              {filtered.map((n) => (
                <div
                  key={n.id}
                  className="flex items-start justify-between gap-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-3 text-xs"
                >
                  <div>
                    <div className="text-[11px] text-cyan-400">{n.appName}</div>
                    <div className="font-semibold text-white">{n.title}</div>
                    <p className="mt-0.5 text-slate-300">{n.body}</p>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete notification"
                    onClick={() => handleDelete(n.id)}
                    className="rounded p-1 text-rose-400 hover:bg-slate-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

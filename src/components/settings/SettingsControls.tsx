import React from 'react';
import { RotateCcw } from 'lucide-react';

interface SettingsSectionCardProps {
  index: number;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  onResetSection: () => void;
  actionButton?: React.ReactNode;
  children: React.ReactNode;
}

export const SettingsSectionCard: React.FC<SettingsSectionCardProps> = ({
  index,
  title,
  subtitle,
  icon: Icon,
  onResetSection,
  actionButton,
  children,
}) => {
  return (
    <section className="sara-glass rounded-3xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800/80 pb-3.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 shrink-0">
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white truncate">
              {String(index).padStart(2, '0')}. {title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {actionButton}
          <button
            type="button"
            onClick={onResetSection}
            title={`Reset ${title}`}
            className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-cyan-400 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </div>

      <div className="space-y-3">{children}</div>
    </section>
  );
};

interface SettingToggleRowProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export const SettingToggleRow: React.FC<SettingToggleRowProps> = ({
  label,
  description,
  checked,
  onChange,
}) => (
  <label className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/50 px-4 py-3 cursor-pointer">
    <div className="min-w-0">
      <div className="text-sm font-medium text-slate-800 dark:text-slate-100">{label}</div>
      {description && (
        <div className="text-xs text-slate-500 dark:text-slate-400">{description}</div>
      )}
    </div>
    <div className="flex items-center gap-2.5 shrink-0">
      <span className="font-mono-tech text-[11px] text-slate-500 dark:text-slate-400">
        {checked ? 'ON' : 'OFF'}
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 accent-cyan-500"
      />
    </div>
  </label>
);

interface SettingSliderRowProps {
  label: string;
  valueLabel: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (val: number) => void;
}

export const SettingSliderRow: React.FC<SettingSliderRowProps> = ({
  label,
  valueLabel,
  value,
  min,
  max,
  step,
  onChange,
}) => (
  <div className="rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/50 px-4 py-3">
    <div className="flex items-center justify-between text-xs mb-1.5">
      <span className="font-medium text-slate-800 dark:text-slate-200">{label}</span>
      <span className="font-mono-tech font-semibold text-cyan-600 dark:text-cyan-300">
        {valueLabel}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full accent-cyan-500"
    />
  </div>
);

interface SettingSelectRowProps<T extends string> {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (val: T) => void;
}

export function SettingSelectRow<T extends string>({
  label,
  value,
  options,
  onChange,
}: SettingSelectRowProps<T>) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/50 px-4 py-3">
      <span className="text-sm font-medium text-slate-800 dark:text-slate-200">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-medium text-slate-900 dark:text-white focus:border-cyan-400 focus:outline-none"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

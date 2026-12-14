import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Plus,
  Puzzle,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { ScreenId, SkillManifest } from '../types/sara';
import {
  mergeBuiltInAndStoredSkills,
  validateDeclarativeExtensionManifest,
} from '../services/skillsManager';
import { saraModulesDb } from '../storage/saraModulesDb';

interface SkillsManagerScreenProps {
  onNavigate: (screen: ScreenId) => void;
  onBack: () => void;
  onToast: (msg: string) => void;
}

const SAMPLE_MANIFEST = JSON.stringify(
  {
    id: 'study-flashcard-helper',
    name: 'Study Flashcard Helper',
    description: 'Organizes study topics into quick Q&A review cards.',
    version: '1.0.0',
    trusted: true,
    permissions: ['storage'],
  },
  null,
  2,
);

export const SkillsManagerScreen: React.FC<SkillsManagerScreenProps> = ({
  onNavigate,
  onBack,
  onToast,
}) => {
  const [skills, setSkills] = useState<SkillManifest[]>([]);
  const [showImport, setShowImport] = useState(false);
  const [manifestJson, setManifestJson] = useState(SAMPLE_MANIFEST);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    void saraModulesDb.listSkillsState().then((stored) => {
      setSkills(mergeBuiltInAndStoredSkills(stored));
    });
  }, []);

  const handleToggleSkill = async (skill: SkillManifest) => {
    const updated: SkillManifest = {
      ...skill,
      enabled: !skill.enabled,
      lastRunAt: Date.now(),
      lastStatus: !skill.enabled ? 'success' : 'idle',
      lastDetail: !skill.enabled ? 'Skill enabled by user' : 'Skill disabled by user',
    };
    await saraModulesDb.saveSkillState(updated);
    setSkills((prev) => prev.map((s) => (s.id === skill.id ? updated : s)));
  };

  const handleInstallManifest = async () => {
    setValidationError(null);
    const check = validateDeclarativeExtensionManifest(manifestJson);
    if (!check.valid || !check.manifest) {
      setValidationError(check.error || 'Extension blocked by security validator.');
      return;
    }

    await saraModulesDb.saveSkillState(check.manifest);
    setSkills((prev) => {
      const exists = prev.some((s) => s.id === check.manifest!.id);
      if (exists) {
        return prev.map((s) => (s.id === check.manifest!.id ? check.manifest! : s));
      }
      return [...prev, check.manifest!];
    });
    setShowImport(false);
    onToast(`Validated & installed "${check.manifest.name}" (disabled until you toggle ON).`);
  };

  const handleRemoveCustomSkill = async (skill: SkillManifest) => {
    if (skill.builtIn) return;
    await saraModulesDb.deleteSkillState(skill.id);
    setSkills((prev) => prev.filter((s) => s.id !== skill.id));
    onToast(`Removed custom extension "${skill.name}".`);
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
            <h1 className="text-lg font-semibold text-white">Skills & Extensions Manager</h1>
            <p className="text-xs text-slate-400">
              Enable/disable capabilities, inspect permissions, and validate declarative JSON extensions
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowImport((v) => !v)}
          className="flex items-center gap-1.5 rounded-xl bg-cyan-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
        >
          <Plus className="h-3.5 w-3.5" /> Add Declarative Extension
        </button>
      </div>

      {showImport && (
        <div className="mb-4 space-y-3 rounded-2xl border border-cyan-500/40 bg-slate-900/85 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
            <ShieldCheck className="h-4 w-4" />
            Declarative Extension Validator (Blocks executable JS / untrusted manifests)
          </div>
          <textarea
            rows={8}
            value={manifestJson}
            onChange={(e) => setManifestJson(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-slate-200"
          />
          {validationError && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 p-3 text-xs text-rose-200">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowImport(false)}
              className="rounded-xl border border-slate-700 px-4 py-2 text-xs text-slate-300"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleInstallManifest()}
              className="rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950"
            >
              Validate & Add Extension
            </button>
          </div>
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        {skills.map((skill) => (
          <div
            key={skill.id}
            className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/70 p-4"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Puzzle className="h-4 w-4 text-cyan-400" />
                  <h2 className="text-sm font-semibold text-white">{skill.name}</h2>
                  <span className="text-[10px] text-slate-400">v{skill.version}</span>
                </div>
                <label className="relative inline-flex cursor-pointer items-center">
                  <input
                    type="checkbox"
                    checked={skill.enabled}
                    onChange={() => void handleToggleSkill(skill)}
                    aria-label={`Toggle ${skill.name}`}
                    className="peer sr-only"
                  />
                  <div className="h-5 w-9 rounded-full bg-slate-700 transition peer-checked:bg-cyan-500" />
                  <div className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white transition peer-checked:translate-x-4" />
                </label>
              </div>
              <p className="mt-1.5 text-xs text-slate-300">{skill.description}</p>
              <div className="mt-2 text-[11px] text-slate-400">
                Permissions: {skill.permissions.length > 0 ? skill.permissions.join(', ') : 'none'}
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400">
                <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                Status: {skill.lastStatus}
                {skill.lastDetail ? ` — ${skill.lastDetail}` : ''}
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-slate-800/80 pt-2.5">
              <span className="text-[11px] text-slate-500">
                {skill.builtIn ? 'Built-in Verified Skill' : 'Validated Declarative Extension'}
              </span>
              <div className="flex items-center gap-2">
                {skill.targetScreen && skill.enabled && (
                  <button
                    type="button"
                    onClick={() => onNavigate(skill.targetScreen!)}
                    className="flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-medium text-cyan-200"
                  >
                    Open <ExternalLink className="h-3 w-3" />
                  </button>
                )}
                {!skill.builtIn && (
                  <button
                    type="button"
                    aria-label="Remove extension"
                    onClick={() => void handleRemoveCustomSkill(skill)}
                    className="rounded-lg p-1 text-rose-400 hover:bg-slate-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

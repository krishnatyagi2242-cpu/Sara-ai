import { SkillManifest, SkillPermission } from '../types/sara';

const ALLOWED_PERMISSIONS = new Set<SkillPermission>([
  'microphone',
  'camera',
  'notifications',
  'network',
  'storage',
  'device',
]);

const FORBIDDEN_MANIFEST_KEYS = new Set([
  'code',
  'script',
  'eval',
  'handler',
  'exec',
  'js',
  'html',
  'onload',
  'runnable',
]);

const DANGEROUS_VALUE_PATTERN =
  /(<script|javascript:|eval\s*\(|new\s+Function|import\s*\(|require\s*\(|process\.env)/i;

export const BUILTIN_SKILLS: SkillManifest[] = [
  {
    id: 'skill-web-research',
    name: 'Smart Web Research',
    description: 'Grounded web search, multi-source comparison, verified facts vs uncertain claims.',
    version: '2.0.0',
    builtIn: true,
    enabled: true,
    trusted: true,
    permissions: ['network', 'storage'],
    lastStatus: 'idle',
    targetScreen: 'research',
  },
  {
    id: 'skill-camera-vision',
    name: 'Camera Vision AI',
    description: 'Explicit camera & photo OCR, object description, and diagram explanations.',
    version: '2.0.0',
    builtIn: true,
    enabled: true,
    trusted: true,
    permissions: ['camera', 'network'],
    lastStatus: 'idle',
    targetScreen: 'vision',
  },
  {
    id: 'skill-universal-translator',
    name: 'Universal Translator',
    description: 'Voice, text, and conversation translation across EN, HI, Hinglish & world languages.',
    version: '2.0.0',
    builtIn: true,
    enabled: true,
    trusted: true,
    permissions: ['microphone', 'network', 'storage'],
    lastStatus: 'idle',
    targetScreen: 'translator',
  },
  {
    id: 'skill-knowledge-base',
    name: 'Personal Knowledge Base',
    description: 'Private local notes, saved research, tags, and citation-backed Q&A.',
    version: '2.0.0',
    builtIn: true,
    enabled: true,
    trusted: true,
    permissions: ['storage', 'network'],
    lastStatus: 'idle',
    targetScreen: 'knowledge',
  },
  {
    id: 'skill-multi-agent',
    name: 'Multi-Agent Coordinator',
    description: 'Delegates specialized goals across Research, Study, Planner, File & Security agents.',
    version: '2.0.0',
    builtIn: true,
    enabled: true,
    trusted: true,
    permissions: ['network', 'storage', 'device'],
    lastStatus: 'idle',
    targetScreen: 'agents',
  },
  {
    id: 'skill-notification-center',
    name: 'Smart Notification Center',
    description: 'Permission-gated app grouping, reminder highlights, and OTP redaction.',
    version: '2.0.0',
    builtIn: true,
    enabled: true,
    trusted: true,
    permissions: ['notifications', 'storage'],
    lastStatus: 'idle',
    targetScreen: 'notifications_center',
  },
  {
    id: 'skill-clipboard-notes',
    name: 'Clipboard & Quick Notes',
    description: 'User-initiated clipboard import with password/OTP protection and pinned notes.',
    version: '2.0.0',
    builtIn: true,
    enabled: true,
    trusted: true,
    permissions: ['storage'],
    lastStatus: 'idle',
    targetScreen: 'notes',
  },
  {
    id: 'skill-qr-assistant',
    name: 'QR & Barcode Assistant',
    description: 'Scans QR/barcodes with URL safety preview before opening any external link.',
    version: '2.0.0',
    builtIn: true,
    enabled: true,
    trusted: true,
    permissions: ['camera', 'network'],
    lastStatus: 'idle',
    targetScreen: 'qr',
  },
  {
    id: 'skill-smart-touch',
    name: 'Smart Touch Control',
    description: 'Permission-gated Android screen interaction with OCR element verification & safety blocks.',
    version: '2.0.0',
    builtIn: true,
    enabled: true,
    trusted: true,
    permissions: ['device', 'notifications', 'network', 'storage'],
    lastStatus: 'idle',
    targetScreen: 'touch',
  },
];

export function mergeBuiltInAndStoredSkills(stored: SkillManifest[]): SkillManifest[] {
  const byId = new Map<string, SkillManifest>();
  for (const s of BUILTIN_SKILLS) {
    byId.set(s.id, { ...s });
  }
  for (const saved of stored) {
    const base = byId.get(saved.id);
    if (base) {
      byId.set(saved.id, {
        ...base,
        enabled: saved.enabled,
        lastStatus: saved.lastStatus || 'idle',
        lastRunAt: saved.lastRunAt,
        lastDetail: saved.lastDetail,
      });
    } else if (saved.trusted && !saved.validationError) {
      byId.set(saved.id, saved);
    }
  }
  return Array.from(byId.values());
}

export function validateDeclarativeExtensionManifest(rawJson: string): {
  valid: boolean;
  manifest?: SkillManifest;
  error?: string;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { valid: false, error: 'Malformed JSON manifest. Only declarative JSON is accepted.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { valid: false, error: 'Manifest must be a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;

  for (const key of Object.keys(obj)) {
    if (FORBIDDEN_MANIFEST_KEYS.has(key.toLowerCase())) {
      return {
        valid: false,
        error: `Rejected untrusted field "${key}". Arbitrary executable code is blocked.`,
      };
    }
    const val = obj[key];
    if (typeof val === 'string' && DANGEROUS_VALUE_PATTERN.test(val)) {
      return {
        valid: false,
        error: `Rejected unsafe script-like content in "${key}".`,
      };
    }
  }

  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  const description = typeof obj.description === 'string' ? obj.description.trim() : '';
  const version = typeof obj.version === 'string' ? obj.version.trim() : '';

  if (!/^[a-z0-9-]{3,40}$/.test(id)) {
    return {
      valid: false,
      error: 'Invalid extension id (must be 3-40 lowercase letters, numbers, or hyphens).',
    };
  }
  if (name.length < 2 || name.length > 50) {
    return { valid: false, error: 'Extension name must be between 2 and 50 characters.' };
  }
  if (description.length < 5 || description.length > 240) {
    return { valid: false, error: 'Extension description must be between 5 and 240 characters.' };
  }
  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    return { valid: false, error: 'Version must follow semantic versioning (e.g. 1.0.0).' };
  }

  if (obj.trusted !== true) {
    return {
      valid: false,
      error: 'Untrusted extension blocked: manifest must declare "trusted": true and verified permissions.',
    };
  }

  if (!Array.isArray(obj.permissions)) {
    return { valid: false, error: 'Manifest permissions must be an array.' };
  }

  const cleanPerms: SkillPermission[] = [];
  for (const perm of obj.permissions) {
    if (typeof perm !== 'string' || !ALLOWED_PERMISSIONS.has(perm as SkillPermission)) {
      return {
        valid: false,
        error: `Disallowed permission requested: "${String(perm)}".`,
      };
    }
    if (!cleanPerms.includes(perm as SkillPermission)) {
      cleanPerms.push(perm as SkillPermission);
    }
  }

  return {
    valid: true,
    manifest: {
      id,
      name,
      description,
      version,
      builtIn: false,
      enabled: false,
      trusted: true,
      permissions: cleanPerms,
      lastStatus: 'idle',
    },
  };
}

import {
  AgentExecutionLog,
  DiagnosticLogEntry,
  KnowledgeEntry,
  QrScanEntry,
  QuickNoteItem,
  ResearchEntry,
  SkillManifest,
  TouchActivityLogEntry,
  TranslationHistoryEntry,
  VisionHistoryEntry,
} from '../types/sara';
import { containsOtpPattern } from '../services/otpShield';
import { chatHistoryDb, SaraChatHistoryDatabase, V2_MODULE_STORES } from './chatHistoryDb';

const SENSITIVE_CLIPBOARD_REGEX =
  /\b(password|passwd|pwd|secret[_ ]key|api[_ ]key|private[_ ]key|seed phrase|recovery phrase|cvv|card number|pin code|mpin)\b/i;
const CARD_NUMBER_REGEX = /\b(?:\d[ -]*?){13,19}\b/;

export function containsSensitiveCredential(text: string): {
  sensitive: boolean;
  reason?: string;
} {
  if (containsOtpPattern(text)) {
    return {
      sensitive: true,
      reason: 'OTP / verification code pattern detected. Blocked for your security.',
    };
  }
  if (SENSITIVE_CLIPBOARD_REGEX.test(text)) {
    return {
      sensitive: true,
      reason: 'Potential password, PIN, CVV, or API secret detected. Quick Notes refuses to store credentials.',
    };
  }
  if (CARD_NUMBER_REGEX.test(text) && /\b(exp|valid|cvv|card|visa|mastercard|rupay)\b/i.test(text)) {
    return {
      sensitive: true,
      reason: 'Payment card details detected. Blocked for security.',
    };
  }
  return { sensitive: false };
}

export interface FullSaraBackupPayload {
  schema: 'sara-ai-backup-v2';
  exportedAt: string;
  localStorageData: Record<string, unknown>;
  indexedDbData: {
    knowledgeBase: KnowledgeEntry[];
    quickNotes: QuickNoteItem[];
    researchHistory: ResearchEntry[];
    translationHistory: TranslationHistoryEntry[];
    visionHistory: VisionHistoryEntry[];
    qrHistory: QrScanEntry[];
    agentLogs: AgentExecutionLog[];
    skillsState: SkillManifest[];
    touchActivityLogs?: TouchActivityLogEntry[];
  };
}

export class SaraModulesDatabase {
  constructor(private readonly baseDb: SaraChatHistoryDatabase = chatHistoryDb) {}

  private reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB request failed'));
    });
  }

  private txComplete(tx: IDBTransaction): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
    });
  }

  private async getAll<T>(storeName: string): Promise<T[]> {
    try {
      const db = await this.baseDb.getDatabase();
      if (!db.objectStoreNames.contains(storeName)) return [];
      const tx = db.transaction([storeName], 'readonly');
      return await this.reqToPromise<T[]>(tx.objectStore(storeName).getAll());
    } catch {
      return [];
    }
  }

  private async putItem<T>(storeName: string, item: T): Promise<void> {
    try {
      const db = await this.baseDb.getDatabase();
      if (!db.objectStoreNames.contains(storeName)) return;
      const tx = db.transaction([storeName], 'readwrite');
      tx.objectStore(storeName).put(item);
      await this.txComplete(tx);
    } catch {
      // ignore in restricted webviews
    }
  }

  private async deleteItem(storeName: string, id: string): Promise<void> {
    try {
      const db = await this.baseDb.getDatabase();
      if (!db.objectStoreNames.contains(storeName)) return;
      const tx = db.transaction([storeName], 'readwrite');
      tx.objectStore(storeName).delete(id);
      await this.txComplete(tx);
    } catch {
      // ignore
    }
  }

  private async clearStore(storeName: string): Promise<void> {
    try {
      const db = await this.baseDb.getDatabase();
      if (!db.objectStoreNames.contains(storeName)) return;
      const tx = db.transaction([storeName], 'readwrite');
      tx.objectStore(storeName).clear();
      await this.txComplete(tx);
    } catch {
      // ignore
    }
  }

  // Feature 1: Research History
  public async listResearch(): Promise<ResearchEntry[]> {
    const items = await this.getAll<ResearchEntry>(V2_MODULE_STORES.researchHistory);
    return items.sort((a, b) => b.createdAt - a.createdAt);
  }
  public saveResearch(entry: ResearchEntry): Promise<void> {
    return this.putItem(V2_MODULE_STORES.researchHistory, entry);
  }
  public deleteResearch(id: string): Promise<void> {
    return this.deleteItem(V2_MODULE_STORES.researchHistory, id);
  }

  // Feature 2: Vision History (strictly opt-in save)
  public async listVisionHistory(): Promise<VisionHistoryEntry[]> {
    const items = await this.getAll<VisionHistoryEntry>(V2_MODULE_STORES.visionHistory);
    return items.sort((a, b) => b.savedAt - a.savedAt);
  }
  public saveVisionEntry(entry: VisionHistoryEntry): Promise<void> {
    return this.putItem(V2_MODULE_STORES.visionHistory, entry);
  }
  public deleteVisionEntry(id: string): Promise<void> {
    return this.deleteItem(V2_MODULE_STORES.visionHistory, id);
  }

  // Feature 3: Translation History
  public async listTranslations(): Promise<TranslationHistoryEntry[]> {
    const items = await this.getAll<TranslationHistoryEntry>(V2_MODULE_STORES.translationHistory);
    return items.sort((a, b) => b.createdAt - a.createdAt);
  }
  public saveTranslation(entry: TranslationHistoryEntry): Promise<void> {
    return this.putItem(V2_MODULE_STORES.translationHistory, entry);
  }
  public deleteTranslation(id: string): Promise<void> {
    return this.deleteItem(V2_MODULE_STORES.translationHistory, id);
  }
  public clearTranslations(): Promise<void> {
    return this.clearStore(V2_MODULE_STORES.translationHistory);
  }

  // Feature 4: Personal Knowledge Base
  public async listKnowledge(): Promise<KnowledgeEntry[]> {
    const items = await this.getAll<KnowledgeEntry>(V2_MODULE_STORES.knowledgeBase);
    return items.sort((a, b) => b.updatedAt - a.updatedAt);
  }
  public saveKnowledge(entry: KnowledgeEntry): Promise<void> {
    return this.putItem(V2_MODULE_STORES.knowledgeBase, entry);
  }
  public deleteKnowledge(id: string): Promise<void> {
    return this.deleteItem(V2_MODULE_STORES.knowledgeBase, id);
  }
  public async searchKnowledge(query: string, category = 'all'): Promise<KnowledgeEntry[]> {
    const all = await this.listKnowledge();
    const q = query.trim().toLowerCase();
    return all.filter((entry) => {
      if (category !== 'all' && entry.category.toLowerCase() !== category.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      const hay = `${entry.title} ${entry.content} ${entry.category} ${entry.tags.join(' ')}`.toLowerCase();
      return q.split(/\s+/).some((tok) => tok.length > 1 && hay.includes(tok));
    });
  }

  // Feature 5: Agent Logs
  public async listAgentLogs(): Promise<AgentExecutionLog[]> {
    const items = await this.getAll<AgentExecutionLog>(V2_MODULE_STORES.agentLogs);
    return items.sort((a, b) => b.createdAt - a.createdAt);
  }
  public saveAgentLog(entry: AgentExecutionLog): Promise<void> {
    return this.putItem(V2_MODULE_STORES.agentLogs, entry);
  }
  public clearAgentLogs(): Promise<void> {
    return this.clearStore(V2_MODULE_STORES.agentLogs);
  }

  // Feature 6: Skills State
  public async listSkillsState(): Promise<SkillManifest[]> {
    return this.getAll<SkillManifest>(V2_MODULE_STORES.skillsState);
  }
  public saveSkillState(skill: SkillManifest): Promise<void> {
    return this.putItem(V2_MODULE_STORES.skillsState, skill);
  }
  public deleteSkillState(id: string): Promise<void> {
    return this.deleteItem(V2_MODULE_STORES.skillsState, id);
  }

  // Feature 8: Quick Notes (enforces password/OTP/card safety check)
  public async listQuickNotes(): Promise<QuickNoteItem[]> {
    const items = await this.getAll<QuickNoteItem>(V2_MODULE_STORES.quickNotes);
    return items.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
  }
  public async saveQuickNote(note: QuickNoteItem): Promise<{ saved: boolean; error?: string }> {
    const check = containsSensitiveCredential(`${note.title}\n${note.content}`);
    if (check.sensitive) {
      return { saved: false, error: check.reason };
    }
    await this.putItem(V2_MODULE_STORES.quickNotes, note);
    return { saved: true };
  }
  public deleteQuickNote(id: string): Promise<void> {
    return this.deleteItem(V2_MODULE_STORES.quickNotes, id);
  }

  // Feature 9: QR History
  public async listQrHistory(): Promise<QrScanEntry[]> {
    const items = await this.getAll<QrScanEntry>(V2_MODULE_STORES.qrHistory);
    return items.sort((a, b) => b.createdAt - a.createdAt);
  }
  public saveQrScan(entry: QrScanEntry): Promise<void> {
    return this.putItem(V2_MODULE_STORES.qrHistory, entry);
  }
  public deleteQrScan(id: string): Promise<void> {
    return this.deleteItem(V2_MODULE_STORES.qrHistory, id);
  }

  // System Improvement 10: Local Diagnostics & Crash Reporting
  public async listDiagnostics(): Promise<DiagnosticLogEntry[]> {
    const items = await this.getAll<DiagnosticLogEntry>(V2_MODULE_STORES.diagnosticsLogs);
    return items.sort((a, b) => b.timestamp - a.timestamp).slice(0, 120);
  }
  public saveDiagnostic(entry: DiagnosticLogEntry): Promise<void> {
    return this.putItem(V2_MODULE_STORES.diagnosticsLogs, entry);
  }
  public clearDiagnostics(): Promise<void> {
    return this.clearStore(V2_MODULE_STORES.diagnosticsLogs);
  }

  // Smart Touch Control Activity Logs
  public async listTouchLogs(): Promise<TouchActivityLogEntry[]> {
    const items = await this.getAll<TouchActivityLogEntry>(V2_MODULE_STORES.touchActivityLogs);
    return items.sort((a, b) => b.timestamp - a.timestamp).slice(0, 200);
  }
  public saveTouchLog(entry: TouchActivityLogEntry): Promise<void> {
    return this.putItem(V2_MODULE_STORES.touchActivityLogs, entry);
  }
  public clearTouchLogs(): Promise<void> {
    return this.clearStore(V2_MODULE_STORES.touchActivityLogs);
  }

  // System Improvement 7: Full Backup Export & Restore
  public async exportFullBackup(localStorageSnapshot: Record<string, unknown>): Promise<FullSaraBackupPayload> {
    const [
      knowledgeBase,
      quickNotes,
      researchHistory,
      translationHistory,
      visionHistory,
      qrHistory,
      agentLogs,
      skillsState,
      touchActivityLogs,
    ] = await Promise.all([
      this.listKnowledge(),
      this.listQuickNotes(),
      this.listResearch(),
      this.listTranslations(),
      this.listVisionHistory(),
      this.listQrHistory(),
      this.listAgentLogs(),
      this.listSkillsState(),
      this.listTouchLogs(),
    ]);

    return {
      schema: 'sara-ai-backup-v2',
      exportedAt: new Date().toISOString(),
      localStorageData: localStorageSnapshot,
      indexedDbData: {
        knowledgeBase,
        quickNotes,
        researchHistory,
        translationHistory,
        visionHistory,
        qrHistory,
        agentLogs,
        skillsState,
        touchActivityLogs,
      },
    };
  }

  public async importFullBackup(payload: FullSaraBackupPayload): Promise<{
    restoredCounts: Record<string, number>;
  }> {
    if (!payload || payload.schema !== 'sara-ai-backup-v2' || !payload.indexedDbData) {
      throw new Error('Invalid backup file schema. Expected sara-ai-backup-v2.');
    }

    const d = payload.indexedDbData;
    const tasks: Array<Promise<void>> = [];
    for (const k of d.knowledgeBase || []) tasks.push(this.saveKnowledge(k));
    for (const n of d.quickNotes || []) {
      const check = containsSensitiveCredential(`${n.title}\n${n.content}`);
      if (!check.sensitive) tasks.push(this.putItem(V2_MODULE_STORES.quickNotes, n));
    }
    for (const r of d.researchHistory || []) tasks.push(this.saveResearch(r));
    for (const t of d.translationHistory || []) tasks.push(this.saveTranslation(t));
    for (const v of d.visionHistory || []) tasks.push(this.saveVisionEntry(v));
    for (const q of d.qrHistory || []) tasks.push(this.saveQrScan(q));
    for (const a of d.agentLogs || []) tasks.push(this.saveAgentLog(a));
    for (const s of d.skillsState || []) tasks.push(this.saveSkillState(s));
    for (const tl of d.touchActivityLogs || []) tasks.push(this.saveTouchLog(tl));

    await Promise.all(tasks);

    return {
      restoredCounts: {
        knowledgeBase: (d.knowledgeBase || []).length,
        quickNotes: (d.quickNotes || []).length,
        researchHistory: (d.researchHistory || []).length,
        translationHistory: (d.translationHistory || []).length,
        visionHistory: (d.visionHistory || []).length,
        qrHistory: (d.qrHistory || []).length,
        agentLogs: (d.agentLogs || []).length,
        skillsState: (d.skillsState || []).length,
        touchActivityLogs: (d.touchActivityLogs || []).length,
      },
    };
  }
}

export const saraModulesDb = new SaraModulesDatabase();

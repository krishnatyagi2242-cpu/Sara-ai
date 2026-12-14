import { ChatMessage, Conversation } from '../types/sara';
import { DEFAULT_CONVERSATIONS, STORAGE_KEYS } from '../services/storage';

const DB_NAME = 'sara_chat_history_db';
export const DB_VERSION = 3;
const STORE_CONVERSATIONS = 'conversations';
const STORE_MESSAGES = 'messages';
const STORE_META = 'meta';

export const V2_MODULE_STORES = {
  knowledgeBase: 'knowledge_base',
  quickNotes: 'quick_notes',
  researchHistory: 'research_history',
  translationHistory: 'translation_history',
  visionHistory: 'vision_history',
  qrHistory: 'qr_history',
  agentLogs: 'agent_logs',
  skillsState: 'skills_state',
  diagnosticsLogs: 'diagnostics_logs',
  touchActivityLogs: 'touch_activity_logs',
} as const;

interface StoredConversationRecord {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
}

interface StoredMessageRecord extends ChatMessage {
  conversationId: string;
}

interface MetaRecord {
  key: string;
  value: string | number | boolean | null;
}

export interface ChatHistoryLoadResult {
  conversations: Conversation[];
  activeConversationId: string;
}

export interface ChatHistorySearchMatch {
  conversation: Conversation;
  matchedSnippet: string | null;
  matchCount: number;
}

export class SaraChatHistoryDatabase {
  private idbFactory: IDBFactory | null;
  private dbPromise: Promise<IDBDatabase> | null = null;

  constructor(customIdbFactory?: IDBFactory | null) {
    if (customIdbFactory !== undefined) {
      this.idbFactory = customIdbFactory;
    } else {
      this.idbFactory = typeof indexedDB !== 'undefined' ? indexedDB : null;
    }
  }

  public getDatabase(): Promise<IDBDatabase> {
    return this.openDb();
  }

  private openDb(): Promise<IDBDatabase> {
    if (!this.idbFactory) {
      return Promise.reject(new Error('IndexedDB unavailable'));
    }
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      try {
        const req = this.idbFactory!.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          // v1 stores (preserved intact across upgrades)
          if (!db.objectStoreNames.contains(STORE_CONVERSATIONS)) {
            const convStore = db.createObjectStore(STORE_CONVERSATIONS, { keyPath: 'id' });
            convStore.createIndex('by_updatedAt', 'updatedAt', { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_MESSAGES)) {
            const msgStore = db.createObjectStore(STORE_MESSAGES, { keyPath: 'id' });
            msgStore.createIndex('by_conversationId', 'conversationId', { unique: false });
            msgStore.createIndex('by_timestamp', 'timestamp', { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_META)) {
            db.createObjectStore(STORE_META, { keyPath: 'key' });
          }

          // v2 stores (Master Upgrade 2.0)
          if (!db.objectStoreNames.contains(V2_MODULE_STORES.knowledgeBase)) {
            const kb = db.createObjectStore(V2_MODULE_STORES.knowledgeBase, { keyPath: 'id' });
            kb.createIndex('by_category', 'category', { unique: false });
            kb.createIndex('by_updatedAt', 'updatedAt', { unique: false });
          }
          if (!db.objectStoreNames.contains(V2_MODULE_STORES.quickNotes)) {
            const notes = db.createObjectStore(V2_MODULE_STORES.quickNotes, { keyPath: 'id' });
            notes.createIndex('by_category', 'category', { unique: false });
            notes.createIndex('by_updatedAt', 'updatedAt', { unique: false });
          }
          if (!db.objectStoreNames.contains(V2_MODULE_STORES.researchHistory)) {
            const resStore = db.createObjectStore(V2_MODULE_STORES.researchHistory, { keyPath: 'id' });
            resStore.createIndex('by_createdAt', 'createdAt', { unique: false });
          }
          if (!db.objectStoreNames.contains(V2_MODULE_STORES.translationHistory)) {
            const trStore = db.createObjectStore(V2_MODULE_STORES.translationHistory, { keyPath: 'id' });
            trStore.createIndex('by_createdAt', 'createdAt', { unique: false });
          }
          if (!db.objectStoreNames.contains(V2_MODULE_STORES.visionHistory)) {
            const visStore = db.createObjectStore(V2_MODULE_STORES.visionHistory, { keyPath: 'id' });
            visStore.createIndex('by_savedAt', 'savedAt', { unique: false });
          }
          if (!db.objectStoreNames.contains(V2_MODULE_STORES.qrHistory)) {
            const qrStore = db.createObjectStore(V2_MODULE_STORES.qrHistory, { keyPath: 'id' });
            qrStore.createIndex('by_createdAt', 'createdAt', { unique: false });
          }
          if (!db.objectStoreNames.contains(V2_MODULE_STORES.agentLogs)) {
            const agStore = db.createObjectStore(V2_MODULE_STORES.agentLogs, { keyPath: 'id' });
            agStore.createIndex('by_createdAt', 'createdAt', { unique: false });
          }
          if (!db.objectStoreNames.contains(V2_MODULE_STORES.skillsState)) {
            db.createObjectStore(V2_MODULE_STORES.skillsState, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(V2_MODULE_STORES.diagnosticsLogs)) {
            const diagStore = db.createObjectStore(V2_MODULE_STORES.diagnosticsLogs, { keyPath: 'id' });
            diagStore.createIndex('by_timestamp', 'timestamp', { unique: false });
          }

          // v3 store (Smart Touch Control Activity Logs)
          if (!db.objectStoreNames.contains(V2_MODULE_STORES.touchActivityLogs)) {
            const touchStore = db.createObjectStore(V2_MODULE_STORES.touchActivityLogs, { keyPath: 'id' });
            touchStore.createIndex('by_timestamp', 'timestamp', { unique: false });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => {
          this.dbPromise = null;
          reject(req.error || new Error('Failed to open IndexedDB chat history.'));
        };
      } catch (err) {
        this.dbPromise = null;
        reject(err);
      }
    });

    return this.dbPromise;
  }

  public close(): void {
    if (this.dbPromise) {
      void this.dbPromise.then((db) => {
        try {
          db.close();
        } catch {
          // ignore
        }
      });
      this.dbPromise = null;
    }
  }

  private reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB request failed.'));
    });
  }

  private txComplete(tx: IDBTransaction): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed.'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted.'));
    });
  }

  private loadLegacyLocalStorage(): Conversation[] | null {
    try {
      if (typeof localStorage === 'undefined') return null;
      const raw = localStorage.getItem(STORAGE_KEYS.conversations);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as Conversation[]) : null;
    } catch {
      return null;
    }
  }

  private mirrorToLocalStorage(conversations: Conversation[]): void {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(STORAGE_KEYS.conversations, JSON.stringify(conversations));
    } catch {
      // ignore storage quota errors on webView
    }
  }

  public async initAndLoad(): Promise<ChatHistoryLoadResult> {
    try {
      const db = await this.openDb();

      // Check migration state
      const checkTx = db.transaction([STORE_META, STORE_CONVERSATIONS], 'readonly');
      const migratedMeta = await this.reqToPromise<MetaRecord | undefined>(
        checkTx.objectStore(STORE_META).get('migrated_v1'),
      );
      const schemaVersionMeta = await this.reqToPromise<MetaRecord | undefined>(
        checkTx.objectStore(STORE_META).get('schemaVersion'),
      );
      const existingConvs = await this.reqToPromise<StoredConversationRecord[]>(
        checkTx.objectStore(STORE_CONVERSATIONS).getAll(),
      );

      if (!migratedMeta) {
        const legacy = this.loadLegacyLocalStorage();
        const seedList =
          legacy && legacy.length > 0
            ? legacy
            : existingConvs.length === 0
              ? DEFAULT_CONVERSATIONS
              : [];

        if (seedList.length > 0) {
          const migTx = db.transaction(
            [STORE_CONVERSATIONS, STORE_MESSAGES, STORE_META],
            'readwrite',
          );
          const convStore = migTx.objectStore(STORE_CONVERSATIONS);
          const msgStore = migTx.objectStore(STORE_MESSAGES);
          const metaStore = migTx.objectStore(STORE_META);

          for (const conv of seedList) {
            convStore.put({
              id: conv.id,
              title: conv.title || 'Sara Chat',
              createdAt: conv.createdAt || Date.now(),
              updatedAt: conv.updatedAt || Date.now(),
            });
            for (const msg of conv.messages || []) {
              if (!msg || !msg.id) continue;
              msgStore.put({
                ...msg,
                isStreaming: false,
                conversationId: conv.id,
              });
            }
          }
          metaStore.put({ key: 'migrated_v1', value: true });
          metaStore.put({ key: 'schemaVersion', value: DB_VERSION });
          if (seedList[0]?.id) {
            metaStore.put({ key: 'activeConversationId', value: seedList[0].id });
          }
          await this.txComplete(migTx);
        } else {
          const migTx = db.transaction([STORE_META], 'readwrite');
          migTx.objectStore(STORE_META).put({ key: 'migrated_v1', value: true });
          migTx.objectStore(STORE_META).put({ key: 'schemaVersion', value: DB_VERSION });
          await this.txComplete(migTx);
        }
      } else if (Number(schemaVersionMeta?.value || 1) < DB_VERSION) {
        const upTx = db.transaction([STORE_META], 'readwrite');
        upTx.objectStore(STORE_META).put({ key: 'schemaVersion', value: DB_VERSION });
        await this.txComplete(upTx);
      }

      // Read normalized conversations + strictly isolated messages by conversationId
      const readTx = db.transaction([STORE_CONVERSATIONS, STORE_MESSAGES, STORE_META], 'readonly');
      const convRows = await this.reqToPromise<StoredConversationRecord[]>(
        readTx.objectStore(STORE_CONVERSATIONS).getAll(),
      );
      const allMessages = await this.reqToPromise<StoredMessageRecord[]>(
        readTx.objectStore(STORE_MESSAGES).getAll(),
      );
      const activeMeta = await this.reqToPromise<MetaRecord | undefined>(
        readTx.objectStore(STORE_META).get('activeConversationId'),
      );

      const messagesByConv = new Map<string, ChatMessage[]>();
      for (const rawMsg of allMessages) {
        const { conversationId, ...cleanMsg } = rawMsg;
        const list = messagesByConv.get(conversationId) || [];
        list.push({ ...cleanMsg, isStreaming: false });
        messagesByConv.set(conversationId, list);
      }

      const conversations: Conversation[] = convRows
        .map((c) => {
          const msgs = (messagesByConv.get(c.id) || []).sort(
            (a, b) => (a.timestamp || 0) - (b.timestamp || 0),
          );
          return {
            id: c.id,
            title: c.title,
            createdAt: c.createdAt,
            updatedAt: c.updatedAt,
            messages: msgs,
          };
        })
        .sort((a, b) => b.updatedAt - a.updatedAt);

      const storedActive = typeof activeMeta?.value === 'string' ? activeMeta.value : '';
      const activeConversationId = conversations.some((c) => c.id === storedActive)
        ? storedActive
        : conversations[0]?.id || '';

      return { conversations, activeConversationId };
    } catch {
      const legacy = this.loadLegacyLocalStorage();
      const fallback = legacy ?? DEFAULT_CONVERSATIONS;
      return {
        conversations: fallback,
        activeConversationId: fallback[0]?.id || '',
      };
    }
  }

  public async saveConversation(conv: Conversation): Promise<void> {
    try {
      const db = await this.openDb();
      const tx = db.transaction([STORE_CONVERSATIONS, STORE_MESSAGES], 'readwrite');
      const convStore = tx.objectStore(STORE_CONVERSATIONS);
      const msgStore = tx.objectStore(STORE_MESSAGES);

      convStore.put({
        id: conv.id,
        title: conv.title || 'New Chat',
        createdAt: conv.createdAt,
        updatedAt: conv.updatedAt,
      } satisfies StoredConversationRecord);

      // Remove stale message records for this conversationId if deleted/replaced
      const index = msgStore.index('by_conversationId');
      const existingMsgs = await this.reqToPromise<StoredMessageRecord[]>(index.getAll(conv.id));
      const desiredIds = new Set(conv.messages.map((m) => m.id));
      for (const old of existingMsgs) {
        if (!desiredIds.has(old.id)) {
          msgStore.delete(old.id);
        }
      }

      // Persist all messages cleanly isolated to this conversationId
      for (const m of conv.messages) {
        if (!m.id) continue;
        msgStore.put({
          ...m,
          conversationId: conv.id,
        } satisfies StoredMessageRecord);
      }

      await this.txComplete(tx);
    } catch {
      // ignore in restricted environments
    }
  }

  public async setActiveConversationId(conversationId: string): Promise<void> {
    try {
      const db = await this.openDb();
      const tx = db.transaction([STORE_META], 'readwrite');
      tx.objectStore(STORE_META).put({
        key: 'activeConversationId',
        value: conversationId,
      } satisfies MetaRecord);
      await this.txComplete(tx);
    } catch {
      // ignore
    }
  }

  public async createConversation(title = 'New Chat'): Promise<Conversation> {
    const now = Date.now();
    const conv: Conversation = {
      id: `conv-${now}-${Math.random().toString(36).slice(2, 7)}`,
      title,
      createdAt: now,
      updatedAt: now,
      messages: [],
    };
    await this.saveConversation(conv);
    await this.setActiveConversationId(conv.id);
    return conv;
  }

  public async renameConversation(conversationId: string, newTitle: string): Promise<void> {
    const clean = newTitle.trim().slice(0, 80);
    if (!clean) return;
    try {
      const db = await this.openDb();
      const tx = db.transaction([STORE_CONVERSATIONS], 'readwrite');
      const store = tx.objectStore(STORE_CONVERSATIONS);
      const existing = await this.reqToPromise<StoredConversationRecord | undefined>(
        store.get(conversationId),
      );
      if (existing) {
        store.put({
          ...existing,
          title: clean,
          updatedAt: Date.now(),
        });
      }
      await this.txComplete(tx);
    } catch {
      // ignore
    }
  }

  public async deleteConversation(conversationId: string): Promise<void> {
    try {
      const db = await this.openDb();
      const tx = db.transaction([STORE_CONVERSATIONS, STORE_MESSAGES, STORE_META], 'readwrite');
      tx.objectStore(STORE_CONVERSATIONS).delete(conversationId);

      const msgStore = tx.objectStore(STORE_MESSAGES);
      const index = msgStore.index('by_conversationId');
      const associated = await this.reqToPromise<StoredMessageRecord[]>(
        index.getAll(conversationId),
      );
      for (const msg of associated) {
        msgStore.delete(msg.id);
      }

      const metaStore = tx.objectStore(STORE_META);
      const activeMeta = await this.reqToPromise<MetaRecord | undefined>(
        metaStore.get('activeConversationId'),
      );
      if (activeMeta?.value === conversationId) {
        metaStore.delete('activeConversationId');
      }

      await this.txComplete(tx);

      // Ensure legacy localStorage mirrors deletion too
      const legacy = this.loadLegacyLocalStorage();
      if (legacy) {
        this.mirrorToLocalStorage(legacy.filter((c) => c.id !== conversationId));
      }
    } catch {
      // ignore
    }
  }

  public async deleteAllConversations(): Promise<void> {
    try {
      const db = await this.openDb();
      const tx = db.transaction([STORE_CONVERSATIONS, STORE_MESSAGES, STORE_META], 'readwrite');
      tx.objectStore(STORE_CONVERSATIONS).clear();
      tx.objectStore(STORE_MESSAGES).clear();
      tx.objectStore(STORE_META).delete('activeConversationId');
      tx.objectStore(STORE_META).put({ key: 'migrated_v1', value: true });
      await this.txComplete(tx);
    } catch {
      // ignore
    }
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(STORAGE_KEYS.conversations);
      }
    } catch {
      // ignore
    }
  }
}

export function searchConversations(
  conversations: Conversation[],
  rawQuery: string,
): ChatHistorySearchMatch[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) {
    return conversations.map((conversation) => ({
      conversation,
      matchedSnippet:
        conversation.messages[conversation.messages.length - 1]?.content?.slice(0, 140) || null,
      matchCount: 0,
    }));
  }

  const results: ChatHistorySearchMatch[] = [];
  for (const conv of conversations) {
    let matchCount = 0;
    let snippet: string | null = null;

    if ((conv.title || '').toLowerCase().includes(q)) {
      matchCount += 1;
    }

    for (const msg of conv.messages) {
      const text = (msg.content || '').toLowerCase();
      if (text.includes(q)) {
        matchCount += 1;
        if (!snippet) {
          const idx = text.indexOf(q);
          const start = Math.max(0, idx - 32);
          snippet = (start > 0 ? '...' : '') + msg.content.slice(start, start + 140);
        }
      }
    }

    if (matchCount > 0) {
      results.push({
        conversation: conv,
        matchedSnippet:
          snippet || conv.messages[conv.messages.length - 1]?.content?.slice(0, 140) || null,
        matchCount,
      });
    }
  }
  return results;
}

export function formatConversationExport(
  conv: Conversation,
  format: 'txt' | 'json' = 'txt',
): { filename: string; mimeType: string; content: string } {
  const safeSlug = (conv.title || 'sara-chat')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'sara-chat';

  if (format === 'json') {
    return {
      filename: `${safeSlug}-${conv.id}.json`,
      mimeType: 'application/json',
      content: JSON.stringify(
        {
          id: conv.id,
          title: conv.title,
          createdAt: new Date(conv.createdAt).toISOString(),
          updatedAt: new Date(conv.updatedAt).toISOString(),
          messages: conv.messages.map((m) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            timestamp: new Date(m.timestamp).toISOString(),
            feedback: m.feedback ?? null,
          })),
        },
        null,
        2,
      ),
    };
  }

  const header = [
    `SARA AI Chat Export`,
    `Title: ${conv.title}`,
    `Conversation ID: ${conv.id}`,
    `Created: ${new Date(conv.createdAt).toLocaleString()}`,
    `Updated: ${new Date(conv.updatedAt).toLocaleString()}`,
    `Messages: ${conv.messages.length}`,
    '------------------------------------------------------------',
    '',
  ].join('\n');

  const body = conv.messages
    .map(
      (m) =>
        `[${new Date(m.timestamp).toLocaleString()}] ${m.role === 'user' ? 'You' : 'Sara'}:\n${m.content}`,
    )
    .join('\n\n');

  return {
    filename: `${safeSlug}-${conv.id}.txt`,
    mimeType: 'text/plain;charset=utf-8',
    content: header + body,
  };
}

export const chatHistoryDb = new SaraChatHistoryDatabase();

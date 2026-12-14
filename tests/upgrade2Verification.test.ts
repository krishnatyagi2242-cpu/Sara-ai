import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  getAnalyticsSnapshot,
  recordApiMetric,
  resetAnalyticsMetrics,
} from '../server/usageTracker';
import {
  agentManager,
  routeGoalToAgent,
} from '../src/services/multiAgentEngine';
import {
  assessQrPayloadSafety,
  decodeQrFromImageData,
} from '../src/services/qrSafety';
import {
  BUILTIN_SKILLS,
  mergeBuiltInAndStoredSkills,
  validateDeclarativeExtensionManifest,
} from '../src/services/skillsManager';
import {
  DB_VERSION,
  SaraChatHistoryDatabase,
  V2_MODULE_STORES,
} from '../src/storage/chatHistoryDb';
import {
  containsSensitiveCredential,
  FullSaraBackupPayload,
  SaraModulesDatabase,
} from '../src/storage/saraModulesDb';

interface StoreData {
  keyPath: string;
  rows: Map<string, Record<string, unknown>>;
  indexes: Map<string, string>;
}

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

class MemoryIdbBacking {
  public version = 0;
  public stores = new Map<string, StoreData>();
}

function createInMemoryIdbFactory(backing: MemoryIdbBacking): IDBFactory {
  function createDatabaseWrapper(): IDBDatabase {
    const objectStoreNames = {
      contains: (name: string) => backing.stores.has(name),
    } as unknown as DOMStringList;

    return {
      name: 'sara_chat_history_db',
      version: backing.version,
      objectStoreNames,
      close: () => {},
      createObjectStore: (name: string, opts?: IDBObjectStoreParameters) => {
        const keyPath = typeof opts?.keyPath === 'string' ? opts.keyPath : 'id';
        const storeData: StoreData = {
          keyPath,
          rows: new Map(),
          indexes: new Map(),
        };
        backing.stores.set(name, storeData);
        return {
          createIndex: (indexName: string, indexKeyPath: string) => {
            storeData.indexes.set(indexName, indexKeyPath);
            return {} as IDBIndex;
          },
        } as unknown as IDBObjectStore;
      },
      transaction: (storeNames: string | string[]) => {
        const names = Array.isArray(storeNames) ? storeNames : [storeNames];
        let pendingReqs = 0;
        let finished = false;
        const tx = {
          objectStoreNames: names,
          error: null as DOMException | null,
          oncomplete: null as ((ev: Event) => unknown) | null,
          onerror: null as ((ev: Event) => unknown) | null,
          onabort: null as ((ev: Event) => unknown) | null,
          objectStore: (storeName: string) => {
            const st = backing.stores.get(storeName);
            if (!st) throw new Error(`Missing store ${storeName}`);

            const wrapOp = <T>(fn: () => T): IDBRequest<T> => {
              pendingReqs += 1;
              const req = {
                result: undefined as unknown as T,
                error: null as DOMException | null,
                onsuccess: null as ((ev: Event) => unknown) | null,
                onerror: null as ((ev: Event) => unknown) | null,
              };
              queueMicrotask(() => {
                try {
                  req.result = fn();
                  req.onsuccess?.({ target: req } as unknown as Event);
                } catch (err) {
                  req.error = err as DOMException;
                  req.onerror?.({ target: req } as unknown as Event);
                } finally {
                  pendingReqs -= 1;
                  if (pendingReqs === 0 && !finished) {
                    queueMicrotask(() => {
                      if (pendingReqs === 0 && !finished) {
                        finished = true;
                        tx.oncomplete?.({ target: tx } as unknown as Event);
                      }
                    });
                  }
                }
              });
              return req as unknown as IDBRequest<T>;
            };

            return {
              get: (key: IDBValidKey) =>
                wrapOp(() => {
                  const row = st.rows.get(String(key));
                  return row ? structuredClone(row) : undefined;
                }),
              getAll: () =>
                wrapOp(() => Array.from(st.rows.values()).map((r) => structuredClone(r))),
              put: (val: Record<string, unknown>) =>
                wrapOp(() => {
                  const key = String(val[st.keyPath]);
                  st.rows.set(key, structuredClone(val));
                  return key;
                }),
              delete: (key: IDBValidKey) =>
                wrapOp(() => {
                  st.rows.delete(String(key));
                  return undefined;
                }),
              clear: () =>
                wrapOp(() => {
                  st.rows.clear();
                  return undefined;
                }),
              index: (indexName: string) => {
                const idxKeyPath = st.indexes.get(indexName);
                if (!idxKeyPath) throw new Error(`Missing index ${indexName}`);
                return {
                  getAll: (query: IDBValidKey) =>
                    wrapOp(() =>
                      Array.from(st.rows.values())
                        .filter((r) => r[idxKeyPath] === query)
                        .map((r) => structuredClone(r)),
                    ),
                };
              },
            } as unknown as IDBObjectStore;
          },
        };

        queueMicrotask(() => {
          if (pendingReqs === 0 && !finished) {
            finished = true;
            tx.oncomplete?.({ target: tx } as unknown as Event);
          }
        });

        return tx as unknown as IDBTransaction;
      },
    } as unknown as IDBDatabase;
  }

  return {
    open: (_name: string, version = 1) => {
      const openReq = {
        result: undefined as unknown as IDBDatabase,
        error: null as DOMException | null,
        onupgradeneeded: null as ((ev: IDBVersionChangeEvent) => unknown) | null,
        onsuccess: null as ((ev: Event) => unknown) | null,
        onerror: null as ((ev: Event) => unknown) | null,
      };
      queueMicrotask(() => {
        const db = createDatabaseWrapper();
        openReq.result = db;
        if (backing.version < version) {
          backing.version = version;
          openReq.onupgradeneeded?.({ target: openReq } as unknown as IDBVersionChangeEvent);
        }
        openReq.onsuccess?.({ target: openReq } as unknown as Event);
      });
      return openReq as unknown as IDBOpenDBRequest;
    },
    cmp: () => 0,
    databases: async () => [],
    deleteDatabase: () => ({}) as unknown as IDBOpenDBRequest,
  } as unknown as IDBFactory;
}

test('IndexedDB v1 -> v2 non-destructive migration preserves v1 chats and adds v2 stores + Backup round-trip', async () => {
  const backing = new MemoryIdbBacking();
  // Seed pre-existing v1 schema & rows directly
  backing.version = 1;
  backing.stores.set('conversations', {
    keyPath: 'id',
    indexes: new Map([['by_updatedAt', 'updatedAt']]),
    rows: new Map([
      [
        'conv-legacy-1',
        { id: 'conv-legacy-1', title: 'Legacy Chat', createdAt: 1000, updatedAt: 2000 },
      ],
    ]),
  });
  backing.stores.set('messages', {
    keyPath: 'id',
    indexes: new Map([
      ['by_conversationId', 'conversationId'],
      ['by_timestamp', 'timestamp'],
    ]),
    rows: new Map([
      [
        'msg-legacy-1',
        {
          id: 'msg-legacy-1',
          conversationId: 'conv-legacy-1',
          role: 'user',
          content: 'Remember my older chat!',
          timestamp: 1500,
        },
      ],
    ]),
  });
  backing.stores.set('meta', {
    keyPath: 'key',
    indexes: new Map(),
    rows: new Map([
      ['migrated_v1', { key: 'migrated_v1', value: true }],
      ['activeConversationId', { key: 'activeConversationId', value: 'conv-legacy-1' }],
    ]),
  });

  Object.defineProperty(globalThis, 'localStorage', {
    value: createMemoryStorage(),
    configurable: true,
  });

  const idbFactory = createInMemoryIdbFactory(backing);
  const baseDb = new SaraChatHistoryDatabase(idbFactory);
  const loaded = await baseDb.initAndLoad();

  assert.equal(backing.version, DB_VERSION);
  assert.ok(DB_VERSION >= 2);

  // Verify v1 chat & message survived intact
  const legacyConv = loaded.conversations.find((c) => c.id === 'conv-legacy-1');
  assert.ok(legacyConv);
  assert.equal(legacyConv.title, 'Legacy Chat');
  assert.equal(legacyConv.messages.length, 1);
  assert.equal(legacyConv.messages[0].content, 'Remember my older chat!');

  // Verify schemaVersion meta updated to latest DB_VERSION
  assert.equal(backing.stores.get('meta')?.rows.get('schemaVersion')?.value, DB_VERSION);

  // Verify all v2 object stores exist
  for (const storeName of Object.values(V2_MODULE_STORES)) {
    assert.equal(backing.stores.has(storeName), true, `Missing v2 store ${storeName}`);
  }

  // Exercise SaraModulesDatabase CRUD & Full Backup export/import
  const modulesDb = new SaraModulesDatabase(baseDb);
  await modulesDb.saveKnowledge({
    id: 'kb-1',
    title: 'Solar Notes',
    content: 'Photovoltaic cells convert sunlight into electricity.',
    category: 'Study',
    tags: ['physics', 'energy'],
    sourceType: 'manual',
    createdAt: 100,
    updatedAt: 100,
  });
  const kbSearch = await modulesDb.searchKnowledge('photovoltaic');
  assert.equal(kbSearch.length, 1);
  assert.equal(kbSearch[0].id, 'kb-1');

  const backup: FullSaraBackupPayload = await modulesDb.exportFullBackup({
    settings: { assistantName: 'Sara' },
  });
  assert.equal(backup.schema, 'sara-ai-backup-v2');
  assert.equal(backup.indexedDbData.knowledgeBase.length, 1);

  // Import into a clean v2 backing store and verify restoration
  const freshBacking = new MemoryIdbBacking();
  const freshBase = new SaraChatHistoryDatabase(createInMemoryIdbFactory(freshBacking));
  await freshBase.initAndLoad();
  const freshModules = new SaraModulesDatabase(freshBase);
  const restoreRes = await freshModules.importFullBackup(backup);
  assert.equal(restoreRes.restoredCounts.knowledgeBase, 1);
  const restoredKb = await freshModules.listKnowledge();
  assert.equal(restoredKb[0].title, 'Solar Notes');

  baseDb.close();
  freshBase.close();
});

test('Quick Notes Credential & OTP guard blocks sensitive secrets while saving safe notes', async () => {
  const backing = new MemoryIdbBacking();
  Object.defineProperty(globalThis, 'localStorage', {
    value: createMemoryStorage(),
    configurable: true,
  });
  const baseDb = new SaraChatHistoryDatabase(createInMemoryIdbFactory(backing));
  await baseDb.initAndLoad();
  const modulesDb = new SaraModulesDatabase(baseDb);

  assert.equal(containsSensitiveCredential('Your bank OTP is 492817').sensitive, true);
  assert.equal(containsSensitiveCredential('my password is hunter2').sensitive, true);
  assert.equal(containsSensitiveCredential('Card 4111 2222 3333 4444 exp 12/28').sensitive, true);
  assert.equal(containsSensitiveCredential('Buy milk and study chapter 4').sensitive, false);

  const blocked = await modulesDb.saveQuickNote({
    id: 'note-bad',
    title: 'Bank alert',
    content: 'Your verification code OTP is 839201 do not share',
    category: 'Finance',
    pinned: false,
    source: 'clipboard',
    createdAt: 10,
    updatedAt: 10,
  });
  assert.equal(blocked.saved, false);
  assert.ok(blocked.error);

  const allowed = await modulesDb.saveQuickNote({
    id: 'note-ok',
    title: 'Grocery List',
    content: 'Apples, Oats, Green Tea',
    category: 'Personal',
    pinned: true,
    source: 'manual',
    createdAt: 20,
    updatedAt: 20,
  });
  assert.equal(allowed.saved, true);
  const notes = await modulesDb.listQuickNotes();
  assert.equal(notes.length, 1);
  assert.equal(notes[0].id, 'note-ok');

  baseDb.close();
});

test('QR Safety Inspector flags malicious schemes, IP/punycode/shorteners, HTTP caution, and handles jsqr safely', () => {
  assert.equal(assessQrPayloadSafety('javascript:alert(1)').safetyLevel, 'suspicious');
  assert.equal(assessQrPayloadSafety('http://192.168.1.10/login').safetyLevel, 'suspicious');
  assert.equal(assessQrPayloadSafety('https://xn--pple-43d.com/verify').safetyLevel, 'suspicious');
  assert.equal(assessQrPayloadSafety('https://user@evil.example.com/auth').safetyLevel, 'suspicious');
  assert.equal(assessQrPayloadSafety('https://bit.ly/3xTest').safetyLevel, 'suspicious');
  assert.equal(assessQrPayloadSafety('http://example.org/docs').safetyLevel, 'caution');

  const safeHttps = assessQrPayloadSafety('https://developer.android.com/guide');
  assert.equal(safeHttps.kind, 'url');
  assert.equal(safeHttps.safetyLevel, 'safe');

  const product = assessQrPayloadSafety('8901058851298');
  assert.equal(product.kind, 'product');
  assert.equal(product.productCode, '8901058851298');
  assert.equal(product.safetyLevel, 'safe');

  const blankFrame = new Uint8ClampedArray(64 * 64 * 4).fill(255);
  assert.equal(decodeQrFromImageData({ data: blankFrame, width: 64, height: 64 }), null);
});

test('Skills Manifest Validator blocks untrusted/script-containing manifests and accepts clean declarative extensions', () => {
  const withCode = validateDeclarativeExtensionManifest(
    JSON.stringify({
      id: 'bad-ext',
      name: 'Bad Ext',
      description: 'Tries to run code',
      version: '1.0.0',
      trusted: true,
      permissions: ['network'],
      code: 'alert(1)',
    }),
  );
  assert.equal(withCode.valid, false);
  assert.match(withCode.error || '', /code/i);

  const withScriptText = validateDeclarativeExtensionManifest(
    JSON.stringify({
      id: 'xss-ext',
      name: 'XSS Ext',
      description: '<script>steal()</script>',
      version: '1.0.0',
      trusted: true,
      permissions: ['storage'],
    }),
  );
  assert.equal(withScriptText.valid, false);

  const untrusted = validateDeclarativeExtensionManifest(
    JSON.stringify({
      id: 'untrusted-ext',
      name: 'Untrusted Ext',
      description: 'Valid description',
      version: '1.0.0',
      trusted: false,
      permissions: ['storage'],
    }),
  );
  assert.equal(untrusted.valid, false);

  const badPerm = validateDeclarativeExtensionManifest(
    JSON.stringify({
      id: 'bad-perm',
      name: 'Bad Perm',
      description: 'Valid description',
      version: '1.0.0',
      trusted: true,
      permissions: ['root_shell'],
    }),
  );
  assert.equal(badPerm.valid, false);

  const valid = validateDeclarativeExtensionManifest(
    JSON.stringify({
      id: 'study-flashcards',
      name: 'Study Flashcards',
      description: 'Generates structured flashcard prompts from local notes.',
      version: '1.2.0',
      trusted: true,
      permissions: ['storage'],
    }),
  );
  assert.equal(valid.valid, true);
  assert.ok(valid.manifest);
  assert.equal(valid.manifest.enabled, false, 'Imported extensions must default to disabled');
  assert.equal(valid.manifest.builtIn, false);

  const merged = mergeBuiltInAndStoredSkills([valid.manifest]);
  assert.equal(merged.length, BUILTIN_SKILLS.length + 1);
});

test('Multi-Agent Engine routes goals, executes SecurityAgent locally, gates PhoneAgent approval, and cancels cleanly', async () => {
  assert.equal(routeGoalToAgent('Is this link http://bit.ly/abc safe from OTP phishing?'), 'security');
  assert.equal(routeGoalToAgent('Search latest electric car news today'), 'research');
  assert.equal(routeGoalToAgent('Build a 7-day study timetable and roadmap'), 'planner');
  assert.equal(routeGoalToAgent('Open WhatsApp and set alarm for 6am'), 'phone');
  assert.equal(routeGoalToAgent('Summarize my uploaded PDF resume file'), 'file');
  assert.equal(routeGoalToAgent('Translate good morning to Hindi and pronounce it'), 'voice');

  // Local security run
  const ac1 = new AbortController();
  const secUpdates: string[] = [];
  const secLog = await agentManager.runGoal({
    goal: 'Check OTP 449911 and link https://bit.ly/test-offer',
    agentId: 'security',
    provider: 'gemini',
    language: 'en',
    knowledgeEntries: [],
    fileHistory: [],
    signal: ac1.signal,
    onUpdate: (l) => secUpdates.push(l.status),
  });
  assert.equal(secLog.status, 'completed');
  assert.equal(secLog.providerUsed, 'local-security-engine');
  assert.doesNotMatch(secLog.goal, /449911/);
  assert.match(secLog.result || '', /OTP pattern masked locally/i);
  assert.match(secLog.result || '', /SUSPICIOUS/i);
  assert.ok(secUpdates.includes('completed'));

  // Cancellation before execution
  const acCancel = new AbortController();
  acCancel.abort();
  const cancelledLog = await agentManager.runGoal({
    goal: 'Audit local text',
    agentId: 'security',
    provider: 'gemini',
    language: 'en',
    knowledgeEntries: [],
    fileHistory: [],
    signal: acCancel.signal,
    onUpdate: () => {},
  });
  assert.equal(cancelledLog.status, 'cancelled');

  // Phone sensitive-action approval gate pauses when unapproved (mock fetch so planSmartCommand needs no server)
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => ({
        plan: {
          intentSummary: 'Open YouTube app',
          targetApp: 'YouTube',
          needsClarification: false,
          requiresConfirmation: true,
          steps: [{ actionKey: 'open_youtube', title: 'Open YouTube', param: 'YouTube' }],
        },
      }),
    })) as unknown as typeof fetch;

    const acPhone = new AbortController();
    const phoneLog = await agentManager.runGoal({
      goal: 'Open YouTube on phone',
      agentId: 'phone',
      provider: 'gemini',
      language: 'en',
      knowledgeEntries: [],
      fileHistory: [],
      signal: acPhone.signal,
      approvedSensitiveExecution: false,
      onUpdate: () => {},
    });
    assert.equal(phoneLog.status, 'awaiting_approval');
    assert.equal(phoneLog.requiresApproval, true);
    assert.equal(phoneLog.approved, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Server Usage Telemetry records exact request counts, errors, latency, and refuses fabricated costs', () => {
  const telemetryPath = path.resolve(process.cwd(), 'server', '.usage-telemetry.json');
  const hadExistingFile = fs.existsSync(telemetryPath);
  const prevRaw = hadExistingFile ? fs.readFileSync(telemetryPath, 'utf8') : null;

  try {
    resetAnalyticsMetrics();
    recordApiMetric('gemini', 120, true);
    recordApiMetric('gemini', 180, false);
    recordApiMetric('groq', 90, true);

    const snap = getAnalyticsSnapshot({
      gemini: true,
      groq: true,
      elevenlabs: false,
      grok: false,
    });

    assert.equal(snap.totalRequests, 3);
    assert.equal(snap.totalErrors, 1);
    assert.equal(snap.providers.gemini.requests, 2);
    assert.equal(snap.providers.gemini.errors, 1);
    assert.equal(snap.providers.gemini.avgLatencyMs, 150);
    assert.equal(snap.providers.gemini.pricingReliable, false);
    assert.equal(snap.providers.gemini.estimatedCostUsd, null);
    assert.equal(snap.providers.groq.requests, 1);
    assert.equal(snap.providers.groq.avgLatencyMs, 90);
    assert.equal(snap.daily.length, 1);
  } finally {
    if (hadExistingFile && prevRaw !== null) {
      fs.writeFileSync(telemetryPath, prevRaw, 'utf8');
    } else if (fs.existsSync(telemetryPath)) {
      fs.unlinkSync(telemetryPath);
    }
  }
});

test('Android Widgets, Quick Settings Tile & Manifest structural checks pass safely', () => {
  const root = process.cwd();
  const manifest = fs.readFileSync(
    path.join(root, 'android/app/src/main/AndroidManifest.xml'),
    'utf8',
  );
  const widgetsKt = fs.readFileSync(
    path.join(root, 'android/app/src/main/java/com/saraai/jarvis/SaraWidgets.kt'),
    'utf8',
  );
  const mainActivityKt = fs.readFileSync(
    path.join(root, 'android/app/src/main/java/com/saraai/jarvis/MainActivity.kt'),
    'utf8',
  );

  assert.match(manifest, /SaraQuickLaunchWidgetProvider/);
  assert.match(manifest, /SaraQuickActionsWidgetProvider/);
  assert.match(manifest, /SaraQuickSettingsTileService/);
  assert.match(manifest, /android\.permission\.BIND_QUICK_SETTINGS_TILE/);
  assert.match(manifest, /android\.service\.quicksettings\.action\.QS_TILE/);

  assert.match(widgetsKt, /EXTRA_WIDGET_TARGET/);
  assert.match(widgetsKt, /SaraQuickSettingsTileService\s*:\s*TileService/);
  assert.match(widgetsKt, /startActivityAndCollapse/);
  assert.doesNotMatch(widgetsKt, /AudioRecord\(/, 'Quick Settings Tile must NOT open background mic silently');

  assert.match(mainActivityKt, /handleWidgetIntent/);
  assert.match(mainActivityKt, /SaraWidgetIntentHelper\.EXTRA_WIDGET_TARGET/);
});

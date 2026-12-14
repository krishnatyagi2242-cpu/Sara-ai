import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  agentManager,
  routeGoalToAgent,
} from '../src/services/multiAgentEngine';
import { detectDeviceIntent } from '../src/services/intentParser';
import { BUILTIN_SKILLS } from '../src/services/skillsManager';
import {
  assessTouchActionSafety,
  isLegitimateSkipAdElement,
  parseTouchVoiceCommand,
  verifyTargetElement,
} from '../src/services/smartTouchSafety';
import { DEFAULT_SETTINGS } from '../src/services/storage';
import {
  DB_VERSION,
  SaraChatHistoryDatabase,
  V2_MODULE_STORES,
} from '../src/storage/chatHistoryDb';
import {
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
                    finished = true;
                    queueMicrotask(() => tx.oncomplete?.({} as Event));
                  }
                }
              });
              return req as unknown as IDBRequest<T>;
            };

            return {
              getAll: () => wrapOp(() => Array.from(st.rows.values())),
              get: (key: IDBValidKey) => wrapOp(() => st.rows.get(String(key))),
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
            } as unknown as IDBObjectStore;
          },
        };
        return tx as unknown as IDBTransaction;
      },
    } as unknown as IDBDatabase;
  }

  return {
    open: (_name: string, version?: number) => {
      const targetVersion = version ?? 1;
      const req = {
        result: undefined as unknown as IDBDatabase,
        error: null as DOMException | null,
        onupgradeneeded: null as ((ev: IDBVersionChangeEvent) => unknown) | null,
        onsuccess: null as ((ev: Event) => unknown) | null,
        onerror: null as ((ev: Event) => unknown) | null,
      };
      queueMicrotask(() => {
        const db = createDatabaseWrapper();
        req.result = db;
        const oldVersion = backing.version;
        if (targetVersion > oldVersion) {
          backing.version = targetVersion;
          req.onupgradeneeded?.({
            target: req,
            oldVersion,
            newVersion: targetVersion,
          } as unknown as IDBVersionChangeEvent);
        }
        req.onsuccess?.({ target: req } as unknown as Event);
      });
      return req as unknown as IDBOpenDBRequest;
    },
  } as unknown as IDBFactory;
}

test('DEFAULT_SETTINGS never auto-enables Smart Touch and defaults confirmation for Skip Ad', () => {
  assert.equal(DEFAULT_SETTINGS.smartTouchEnabled, false);
  assert.equal(DEFAULT_SETTINGS.smartTouchRequireConfirmForSkipAd, true);
});

test('IndexedDB v2 -> v3 migration preserves existing data while adding touch_activity_logs and backup support', async () => {
  const backing = new MemoryIdbBacking();
  backing.version = 2;
  backing.stores.set('conversations', {
    keyPath: 'id',
    rows: new Map([
      [
        'conv-legacy-1',
        {
          id: 'conv-legacy-1',
          title: 'Existing User Chat',
          createdAt: 1000,
          updatedAt: 2000,
        },
      ],
    ]),
    indexes: new Map([['by_updatedAt', 'updatedAt']]),
  });
  backing.stores.set('messages', {
    keyPath: 'id',
    rows: new Map([
      [
        'msg-1',
        {
          id: 'msg-1',
          conversationId: 'conv-legacy-1',
          role: 'user',
          content: 'Hello Sara',
          timestamp: 1500,
        },
      ],
    ]),
    indexes: new Map([
      ['by_conversationId', 'conversationId'],
      ['by_timestamp', 'timestamp'],
    ]),
  });
  backing.stores.set('meta', {
    keyPath: 'key',
    rows: new Map([
      ['migrated_v1', { key: 'migrated_v1', value: true }],
      ['schemaVersion', { key: 'schemaVersion', value: 2 }],
      ['activeConversationId', { key: 'activeConversationId', value: 'conv-legacy-1' }],
    ]),
    indexes: new Map(),
  });
  backing.stores.set(V2_MODULE_STORES.knowledgeBase, {
    keyPath: 'id',
    rows: new Map([
      [
        'kb-1',
        {
          id: 'kb-1',
          title: 'Existing KB Entry',
          content: 'Preserved across v3 upgrade',
          category: 'notes',
          tags: ['preserved'],
          sourceType: 'manual',
          createdAt: 1000,
          updatedAt: 1000,
        },
      ],
    ]),
    indexes: new Map(),
  });

  Object.defineProperty(globalThis, 'localStorage', {
    value: createMemoryStorage(),
    configurable: true,
  });

  assert.equal(DB_VERSION, 3);

  const idbFactory = createInMemoryIdbFactory(backing);
  const historyDb = new SaraChatHistoryDatabase(idbFactory);
  const hydrated = await historyDb.initAndLoad();
  assert.equal(hydrated.conversations.length, 1);
  assert.equal(hydrated.conversations[0].title, 'Existing User Chat');
  assert.equal(hydrated.conversations[0].messages[0].content, 'Hello Sara');

  const modulesDb = new SaraModulesDatabase(historyDb);
  const kbList = await modulesDb.listKnowledge();
  assert.equal(kbList.length, 1);
  assert.equal(kbList[0].title, 'Existing KB Entry');

  assert.equal(backing.stores.has(V2_MODULE_STORES.touchActivityLogs), true);

  await modulesDb.saveTouchLog({
    id: 'touch-log-1',
    actionType: 'scroll_down',
    targetElement: 'Feed List',
    appName: 'YouTube',
    status: 'success',
    detail: 'Scrolled feed down cleanly',
    requestedBy: 'voice',
    timestamp: 5000,
  });

  const logs = await modulesDb.listTouchLogs();
  assert.equal(logs.length, 1);
  assert.equal(logs[0].actionType, 'scroll_down');

  const backup = (await modulesDb.exportFullBackup({
    settings: DEFAULT_SETTINGS,
  })) as FullSaraBackupPayload;
  assert.equal(backup.schema, 'sara-ai-backup-v2');
  assert.equal(backup.indexedDbData.touchActivityLogs?.length, 1);

  await modulesDb.clearTouchLogs();
  assert.equal((await modulesDb.listTouchLogs()).length, 0);

  await modulesDb.importFullBackup(backup);
  const restored = await modulesDb.listTouchLogs();
  assert.equal(restored.length, 1);
  assert.equal(restored[0].targetElement, 'Feed List');
});

test('Voice commands parse Hindi, Hinglish, and English Smart Touch commands accurately', () => {
  assert.equal(parseTouchVoiceCommand('Sara, screen control start karo.')?.type, 'touch_control_start');
  assert.equal(parseTouchVoiceCommand('Sara, screen control pause karo.')?.type, 'touch_control_pause');
  assert.equal(parseTouchVoiceCommand('Sara, screen control band karo.')?.type, 'touch_control_stop');

  const tapGeneric = detectDeviceIntent('Sara, is button par click karo.');
  assert.equal(tapGeneric?.type, 'touch_control_action');
  assert.equal(tapGeneric?.payload?.actionType, 'tap');

  const tapNamed = detectDeviceIntent('Sara, tap Subscribe button');
  assert.equal(tapNamed?.type, 'touch_control_action');
  assert.equal(tapNamed?.payload?.actionType, 'tap');
  assert.equal(tapNamed?.payload?.targetLabel, 'Subscribe');

  const scroll = detectDeviceIntent('Sara, page scroll karo.');
  assert.equal(scroll?.type, 'touch_control_action');
  assert.equal(scroll?.payload?.actionType, 'scroll_down');

  const scrollUp = detectDeviceIntent('Sara, scroll up');
  assert.equal(scrollUp?.type, 'touch_control_action');
  assert.equal(scrollUp?.payload?.actionType, 'scroll_up');

  const swipeLeft = detectDeviceIntent('Sara, swipe left');
  assert.equal(swipeLeft?.type, 'touch_control_action');
  assert.equal(swipeLeft?.payload?.actionType, 'swipe_left');

  const back = detectDeviceIntent('Sara, back jao.');
  assert.equal(back?.type, 'touch_control_action');
  assert.equal(back?.payload?.actionType, 'back');

  const skipAd = detectDeviceIntent('Sara, skip ad button dabao.');
  assert.equal(skipAd?.type, 'touch_control_action');
  assert.equal(skipAd?.payload?.actionType, 'skip_ad');

  const menu = detectDeviceIntent('Sara, open menu');
  assert.equal(menu?.type, 'touch_control_action');
  assert.equal(menu?.payload?.actionType, 'open_menu');
});

test('isLegitimateSkipAdElement rejects countdowns and non-clickable labels', () => {
  assert.equal(isLegitimateSkipAdElement('Skip Ad', true), true);
  assert.equal(isLegitimateSkipAdElement('Skip Ads', true), true);
  assert.equal(isLegitimateSkipAdElement('Skip', true), true);
  assert.equal(isLegitimateSkipAdElement('Skip Ad', false), false);
  assert.equal(isLegitimateSkipAdElement('Skip ad in 5', true), false);
  assert.equal(isLegitimateSkipAdElement('Ad 0:05', true), false);
  assert.equal(isLegitimateSkipAdElement('Video starts in 3s', true), false);
});

test('verifyTargetElement matches visible labels and excludes password fields', () => {
  const elements = [
    { id: 'el-1', role: 'button' as const, label: 'Subscribe', clickable: true },
    { id: 'el-2', role: 'text_field' as const, label: 'Search videos', editable: true },
    {
      id: 'el-3',
      role: 'text_field' as const,
      label: '[PASSWORD_PROTECTED]',
      editable: true,
      isPassword: true,
    },
  ];

  const found = verifyTargetElement(elements, 'Subscribe');
  assert.equal(found.found, true);
  assert.equal(found.element?.id, 'el-1');

  const pwdAttempt = verifyTargetElement(elements, '[PASSWORD_PROTECTED]');
  assert.equal(pwdAttempt.found, false);

  const missing = verifyTargetElement(elements, 'Nonexistent Button');
  assert.equal(missing.found, false);
});

test('assessTouchActionSafety blocks CAPTCHA, OTP, biometrics, banking packages, and enforces confirmation gates', () => {
  assert.equal(
    assessTouchActionSafety({ actionType: 'tap', targetLabel: 'Solve reCAPTCHA challenge' }).blocked,
    true,
  );
  assert.equal(
    assessTouchActionSafety({ actionType: 'type_text', textInput: 'Enter OTP 449182' }).blocked,
    true,
  );
  assert.equal(
    assessTouchActionSafety({ actionType: 'tap', targetLabel: 'Fingerprint unlock' }).blocked,
    true,
  );
  assert.equal(
    assessTouchActionSafety({
      actionType: 'tap',
      targetLabel: 'Confirm',
      packageName: 'com.phonepe.app',
    }).blocked,
    true,
  );
  assert.equal(
    assessTouchActionSafety({ actionType: 'skip_ad', targetLabel: 'Skip in 4s' }).blocked,
    true,
  );

  // Sensitive categories require explicit user confirmation
  assert.equal(
    assessTouchActionSafety({ actionType: 'tap', targetLabel: 'Pay Now' }).requiresConfirmation,
    true,
  );
  assert.equal(
    assessTouchActionSafety({ actionType: 'tap', targetLabel: 'Send Message' }).requiresConfirmation,
    true,
  );
  assert.equal(
    assessTouchActionSafety({ actionType: 'tap', targetLabel: 'Call Support' }).requiresConfirmation,
    true,
  );
  assert.equal(
    assessTouchActionSafety({ actionType: 'tap', targetLabel: 'Delete Account' }).requiresConfirmation,
    true,
  );
  assert.equal(
    assessTouchActionSafety({ actionType: 'tap', targetLabel: 'Privacy Settings' })
      .requiresConfirmation,
    true,
  );
  assert.equal(
    assessTouchActionSafety({
      actionType: 'skip_ad',
      targetLabel: 'Skip Ad',
      requireConfirmForSkipAd: true,
    }).requiresConfirmation,
    true,
  );

  // Safe non-sensitive navigation/scroll executes cleanly
  const safeScroll = assessTouchActionSafety({ actionType: 'scroll_down' });
  assert.equal(safeScroll.blocked, false);
  assert.equal(safeScroll.requiresConfirmation, false);
});

test('Multi-Agent system routes Smart Touch goals safely and Skills Manager exposes skill-smart-touch', async () => {
  assert.equal(routeGoalToAgent('Sara, scroll down on the screen and tap Next'), 'touch');
  assert.ok(BUILTIN_SKILLS.some((s) => s.id === 'skill-smart-touch' && s.enabled));

  const controller = new AbortController();

  const blocked = await agentManager.runGoal({
    goal: 'Bypass captcha and auto tap skip ad',
    provider: 'gemini',
    language: 'en',
    knowledgeEntries: [],
    fileHistory: [],
    signal: controller.signal,
    onUpdate: () => {},
  });
  assert.equal(blocked.approved, false);
  assert.ok((blocked.result || '').toLowerCase().includes('blocked'));

  const unapproved = await agentManager.runGoal({
    goal: 'Scroll down and open menu',
    provider: 'gemini',
    language: 'en',
    knowledgeEntries: [],
    fileHistory: [],
    signal: controller.signal,
    onUpdate: () => {},
  });
  assert.equal(unapproved.status, 'awaiting_approval');

  const approved = await agentManager.runGoal({
    goal: 'Scroll down and open menu',
    provider: 'gemini',
    language: 'en',
    knowledgeEntries: [],
    fileHistory: [],
    signal: controller.signal,
    approvedSensitiveExecution: true,
    onUpdate: () => {},
  });
  assert.equal(approved.status, 'completed');
  assert.equal(approved.approved, true);
});

test('Android Accessibility service, Capacitor plugin, manifest, server route, and Settings UI copy are wired', () => {
  const root = process.cwd();
  const manifest = fs.readFileSync(
    path.join(root, 'android/app/src/main/AndroidManifest.xml'),
    'utf8',
  );
  assert.ok(manifest.includes('android.permission.BIND_ACCESSIBILITY_SERVICE'));
  assert.ok(manifest.includes('.SaraAccessibilityService'));

  const a11yXml = fs.readFileSync(
    path.join(root, 'android/app/src/main/res/xml/sara_accessibility_service.xml'),
    'utf8',
  );
  assert.ok(a11yXml.includes('android:canPerformGestures="true"'));
  assert.ok(a11yXml.includes('android:canRetrieveWindowContent="true"'));

  const ktService = fs.readFileSync(
    path.join(root, 'android/app/src/main/java/com/saraai/jarvis/SaraAccessibilityService.kt'),
    'utf8',
  );
  assert.ok(ktService.includes('sara_smart_touch_channel'));
  assert.ok(ktService.includes('[PASSWORD_PROTECTED]'));
  assert.ok(ktService.includes('requiresConfirmation'));

  const ktPlugin = fs.readFileSync(
    path.join(root, 'android/app/src/main/java/com/saraai/jarvis/SaraTouchControlPlugin.kt'),
    'utf8',
  );
  assert.ok(ktPlugin.includes('@CapacitorPlugin(name = "SaraTouchControl")'));

  const mainActivity = fs.readFileSync(
    path.join(root, 'android/app/src/main/java/com/saraai/jarvis/MainActivity.kt'),
    'utf8',
  );
  assert.ok(mainActivity.includes('SaraTouchControlPlugin::class.java'));

  const serverSrc = fs.readFileSync(path.join(root, 'server.ts'), 'utf8');
  assert.ok(serverSrc.includes('/api/touch/understand'));

  const settingsSrc = fs.readFileSync(path.join(root, 'src/screens/SettingsScreen.tsx'), 'utf8');
  assert.ok(settingsSrc.includes('Smart Touch Control'));
  assert.ok(settingsSrc.includes('Let Sara interact with your screen with your permission.'));
});

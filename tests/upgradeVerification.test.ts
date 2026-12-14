import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  encodeWavBase64FromFloat32,
  SaraVoiceController,
} from '../src/services/voiceEngine';
import {
  formatConversationExport,
  SaraChatHistoryDatabase,
  searchConversations,
} from '../src/storage/chatHistoryDb';
import { ChatMessage, Conversation } from '../src/types/sara';

// ---------------------------------------------------------------------------
// 1. Spec-Compliant Persistent In-Memory IndexedDB & localStorage Test Harness
// ---------------------------------------------------------------------------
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

  public countRows(storeName: string): number {
    return this.stores.get(storeName)?.rows.size ?? 0;
  }

  public getAllRows(storeName: string): Array<Record<string, unknown>> {
    const st = this.stores.get(storeName);
    if (!st) return [];
    return Array.from(st.rows.values()).map((r) => structuredClone(r));
  }
}

function createInMemoryIdbFactory(backing: MemoryIdbBacking): IDBFactory {
  function makeReq<T>(executor: () => T): IDBRequest<T> {
    const req = {
      result: undefined as unknown as T,
      error: null as DOMException | null,
      onsuccess: null as ((ev: Event) => unknown) | null,
      onerror: null as ((ev: Event) => unknown) | null,
    };
    queueMicrotask(() => {
      try {
        req.result = executor();
        req.onsuccess?.({ target: req } as unknown as Event);
      } catch (err) {
        req.error = err as DOMException;
        req.onerror?.({ target: req } as unknown as Event);
      }
    });
    return req as unknown as IDBRequest<T>;
  }

  function createDatabaseWrapper(): IDBDatabase {
    const objectStoreNames = {
      contains: (name: string) => backing.stores.has(name),
    } as unknown as DOMStringList;

    const dbApi = {
      name: 'sara_chat_history_db',
      version: backing.version,
      objectStoreNames,
      close: () => {
        // Persist backing across close/reopen to simulate app restart
      },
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

        // Handle transactions with 0 requests gracefully
        queueMicrotask(() => {
          if (pendingReqs === 0 && !finished) {
            finished = true;
            tx.oncomplete?.({ target: tx } as unknown as Event);
          }
        });

        return tx as unknown as IDBTransaction;
      },
    } as unknown as IDBDatabase;

    return dbApi;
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
    deleteDatabase: () => makeReq(() => undefined) as unknown as IDBOpenDBRequest,
  } as unknown as IDBFactory;
}

// ---------------------------------------------------------------------------
// 2. Mock Web Audio / Continuous Stream Harness for Tests 1-4
// ---------------------------------------------------------------------------
interface FakeAudioHarness {
  controller: SaraVoiceController;
  getOpenCount: () => number;
  getTrackStopCount: () => number;
  getTranscribedCount: () => number;
  getSpokenLog: () => string[];
  pushSpeechFrame: (amplitude: number, repeats?: number) => void;
  setActiveMockAudioClock: (offsetMs: number) => void;
}

function createAudioHarness(options?: { failPermission?: boolean }): FakeAudioHarness {
  const controller = new SaraVoiceController();
  let openCount = 0;
  let trackStopCount = 0;
  let transcribedCount = 0;
  const spokenLog: string[] = [];
  let processorCallback: ((evt: { inputBuffer: { getChannelData: (c: number) => Float32Array } }) => void) | null =
    null;

  // Deterministic clock offset so trailing-silence VAD (> 1350ms) triggers fast without sleeping 1.4s
  const realDateNow = Date.now;
  let clockOffsetMs = 0;

  const sampleLength = 2048;
  const makeBuffer = (amplitude: number) => {
    const arr = new Float32Array(sampleLength);
    for (let i = 0; i < arr.length; i++) {
      arr[i] = amplitude * Math.sin(i * 0.25);
    }
    return arr;
  };

  controller.setTestHooks({
    openStream: async () => {
      if (options?.failPermission) {
        const err = new Error('Permission denied');
        err.name = 'NotAllowedError';
        throw err;
      }
      openCount += 1;
      const track = {
        onended: null as (() => void) | null,
        getSettings: () => ({ echoCancellation: true, noiseSuppression: true }),
        stop: () => {
          trackStopCount += 1;
        },
      };
      return {
        getAudioTracks: () => [track],
        getTracks: () => [track],
      } as unknown as MediaStream;
    },
    createAudioContext: () =>
      ({
        sampleRate: 16000,
        state: 'running',
        destination: {},
        resume: async () => {},
        createAnalyser: () => ({
          fftSize: 128,
          smoothingTimeConstant: 0.78,
          connect: () => {},
          getByteFrequencyData: () => {},
          getFloatTimeDomainData: () => {},
        }),
        createMediaStreamSource: () => ({
          connect: () => {},
          disconnect: () => {},
        }),
        createScriptProcessor: () => {
          const node = {
            onaudioprocess: null as typeof processorCallback,
            connect: () => {
              processorCallback = node.onaudioprocess;
            },
            disconnect: () => {
              processorCallback = null;
            },
          };
          return node;
        },
        createGain: () => ({
          gain: { value: 1 },
          connect: () => {},
          disconnect: () => {},
        }),
      }) as unknown as AudioContext,
    transcribe: async () => {
      transcribedCount += 1;
      return `voice command #${transcribedCount}`;
    },
    speak: async ({ text }) => {
      spokenLog.push(text);
      // Keep TTS active briefly so echo-shield gating is testable asynchronously
      await new Promise((r) => setTimeout(r, 25));
    },
  });

  return {
    controller,
    getOpenCount: () => openCount,
    getTrackStopCount: () => trackStopCount,
    getTranscribedCount: () => transcribedCount,
    getSpokenLog: () => spokenLog,
    setActiveMockAudioClock: (offsetMs: number) => {
      clockOffsetMs = offsetMs;
      Date.now = () => realDateNow() + clockOffsetMs;
    },
    pushSpeechFrame: (amplitude: number, repeats = 1) => {
      const buf = makeBuffer(amplitude);
      for (let i = 0; i < repeats; i++) {
        processorCallback?.({
          inputBuffer: {
            getChannelData: () => buf,
          },
        });
      }
    },
  };
}

// ---------------------------------------------------------------------------
// PART D MANDATORY ACCEPTANCE TESTS (TEST 1 – TEST 9)
// ---------------------------------------------------------------------------

test('TEST 1: Continuous Listening Session uses ONE capture session across multiple sequential commands', async () => {
  const realDateNow = Date.now;
  try {
    const harness = createAudioHarness();
    const commands: string[] = [];

    const started = await harness.controller.startContinuousSession({
      language: 'en',
      onCommand: (cmd) => {
        commands.push(cmd);
      },
    });

    assert.equal(started, true);
    assert.equal(harness.getOpenCount(), 1, 'Stream should be opened exactly once');
    assert.equal(harness.controller.getContinuousSnapshot().captureActive, true);
    assert.equal(harness.controller.getContinuousSnapshot().captureCreationCount, 1);

    // First voice command + trailing silence past 1350ms
    harness.pushSpeechFrame(0.25, 4);
    assert.equal(harness.controller.getContinuousSnapshot().speechDetected, true);
    harness.setActiveMockAudioClock(1600);
    harness.pushSpeechFrame(0.0005, 1);

    await new Promise((r) => setTimeout(r, 25));

    // Second voice command without restarting session
    harness.setActiveMockAudioClock(2000);
    harness.pushSpeechFrame(0.25, 4);
    harness.setActiveMockAudioClock(3600);
    harness.pushSpeechFrame(0.0005, 1);

    await new Promise((r) => setTimeout(r, 35));

    assert.deepEqual(commands, ['voice command #1', 'voice command #2']);
    assert.equal(harness.getOpenCount(), 1, 'Stream MUST NOT reopen after first command');
    assert.equal(harness.getTrackStopCount(), 0, 'Track MUST NOT stop between commands');
    assert.equal(harness.controller.getContinuousSnapshot().captureCreationCount, 1);
    assert.equal(harness.controller.getContinuousSnapshot().commandsProcessed, 2);

    await harness.controller.stopContinuousSession();
  } finally {
    Date.now = realDateNow;
  }
});

test('TEST 2 & TEST 3: Microphone stays open across Sara TTS response, shields her own voice, and hears next command immediately', async () => {
  const realDateNow = Date.now;
  try {
    const harness = createAudioHarness();
    const commands: string[] = [];

    await harness.controller.startContinuousSession({
      language: 'en',
      onCommand: (cmd) => {
        commands.push(cmd);
      },
    });

    // While Sara speaks, TTS echo shield must activate AND stream MUST stay open
    let shieldSeenTrue = false;
    const unsub = harness.controller.subscribeContinuousState((snap) => {
      if (snap.ttsShielded && snap.captureActive) shieldSeenTrue = true;
    });

    const speakPromise = harness.controller.speak({
      text: 'Hello, I have opened YouTube for you.',
      provider: 'browser',
      voice: 'default',
      language: 'en',
      speed: 1,
      pitch: 1,
      onStart: () => {
        // TEST 2/3 Echo prevention: frames arriving while Sara speaks must be ignored!
        harness.pushSpeechFrame(0.4, 5);
        harness.setActiveMockAudioClock(1800);
        harness.pushSpeechFrame(0.0005, 1);
      },
    });

    await speakPromise;
    unsub();

    assert.equal(shieldSeenTrue, true, 'TTS echo shield should engage while speaking');
    assert.equal(harness.getTrackStopCount(), 0, 'TTS speak() MUST NOT stop the continuous capture track');
    assert.equal(harness.getOpenCount(), 1, 'TTS speak() MUST NOT recreate the stream');
    assert.equal(harness.controller.getContinuousSnapshot().captureActive, true);
    assert.equal(
      harness.getTranscribedCount(),
      0,
      'Self-echo audio arriving during TTS speaking must not trigger command transcription',
    );

    // Advance past TTS echo tail cooldown (260ms) and speak a real next command (TEST 3)
    harness.setActiveMockAudioClock(2400);
    assert.equal(harness.controller.getContinuousSnapshot().ttsShielded, false);

    harness.pushSpeechFrame(0.28, 4);
    harness.setActiveMockAudioClock(4000);
    harness.pushSpeechFrame(0.0005, 1);

    await new Promise((r) => setTimeout(r, 35));

    assert.deepEqual(commands, ['voice command #1']);
    assert.equal(harness.getOpenCount(), 1);
    assert.equal(harness.getTrackStopCount(), 0);
    assert.equal(harness.controller.getContinuousSnapshot().captureActive, true);

    await harness.controller.stopContinuousSession();
  } finally {
    Date.now = realDateNow;
  }
});

test('TEST 4 & Pause/Resume: Pause keeps stream alive, Stop Listening explicitly terminates capture', async () => {
  const realDateNow = Date.now;
  try {
    const harness = createAudioHarness();
    const commands: string[] = [];

    await harness.controller.startContinuousSession({
      language: 'en',
      onCommand: (cmd) => {
        commands.push(cmd);
      },
    });

    // Pause session — stream MUST stay open, speech frames ignored
    await harness.controller.pauseContinuousSession();
    assert.equal(harness.controller.getContinuousSnapshot().paused, true);
    assert.equal(harness.controller.getContinuousSnapshot().captureActive, true);
    assert.equal(harness.getTrackStopCount(), 0);

    harness.pushSpeechFrame(0.35, 4);
    harness.setActiveMockAudioClock(1700);
    harness.pushSpeechFrame(0.0005, 1);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(commands.length, 0, 'Paused session should not process speech');

    // Resume session — reuses exact same stream
    await harness.controller.resumeContinuousSession();
    assert.equal(harness.controller.getContinuousSnapshot().paused, false);
    assert.equal(harness.getOpenCount(), 1);

    harness.setActiveMockAudioClock(2000);
    harness.pushSpeechFrame(0.3, 4);
    harness.setActiveMockAudioClock(3700);
    harness.pushSpeechFrame(0.0005, 1);
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(commands.length, 1);

    // Explicit Stop Listening (TEST 4)
    await harness.controller.stopContinuousSession();
    const snapAfterStop = harness.controller.getContinuousSnapshot();
    assert.equal(snapAfterStop.captureActive, false);
    assert.equal(snapAfterStop.state, 'inactive');
    assert.equal(harness.getTrackStopCount(), 1, 'Explicit Stop Listening releases the stream track once');
  } finally {
    Date.now = realDateNow;
  }
});

test('Graceful Error Handling: Microphone permission denial enters explicit error state without faking active mic', async () => {
  const harness = createAudioHarness({ failPermission: true });
  let errorSeen = '';
  const ok = await harness.controller.startContinuousSession({
    language: 'en',
    onCommand: () => {},
    onError: (msg) => {
      errorSeen = msg;
    },
  });

  assert.equal(ok, false);
  const snap = harness.controller.getContinuousSnapshot();
  assert.equal(snap.captureActive, false);
  assert.equal(snap.state, 'error');
  assert.match(errorSeen, /permission denied/i);
});

test('WAV Encoder helper produces valid RIFF/WAVE PCM header and non-empty payload', () => {
  const frames = [new Float32Array([0, 0.5, -0.5, 0.25])];
  const b64 = encodeWavBase64FromFloat32(frames, 16000);
  const decoded = Buffer.from(b64, 'base64');
  assert.equal(decoded.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(decoded.subarray(8, 12).toString('ascii'), 'WAVE');
  assert.equal(decoded.length, 44 + 8);
});

test('TEST 5 & TEST 6: New Chat isolates messages, reopening restores all messages, Rename & Search work cleanly', async () => {
  const backing = new MemoryIdbBacking();
  const idbFactory = createInMemoryIdbFactory(backing);
  const mockLocalStorage = createMemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockLocalStorage,
    configurable: true,
  });

  const db = new SaraChatHistoryDatabase(idbFactory);
  await db.initAndLoad();

  // Start clean with two distinct conversations (TEST 5)
  const chat1 = await db.createConversation('Travel Planning');
  const m1: ChatMessage = {
    id: 'msg-1',
    role: 'user',
    content: 'Plan a 3 day trip to Jaipur',
    timestamp: 1000,
  };
  const m2: ChatMessage = {
    id: 'msg-2',
    role: 'assistant',
    content: 'Day 1: Amber Fort and Hawa Mahal.',
    timestamp: 1005,
  };
  await db.saveConversation({ ...chat1, updatedAt: 1005, messages: [m1, m2] });

  const chat2 = await db.createConversation('Workout Routine');
  const m3: ChatMessage = {
    id: 'msg-3',
    role: 'user',
    content: 'Give me a 20 minute morning workout',
    timestamp: 2000,
  };
  await db.saveConversation({ ...chat2, updatedAt: 2000, messages: [m3] });

  // Rename chat1 cleanly
  await db.renameConversation(chat1.id, 'Jaipur Itinerary');

  // Reopen & verify isolation and complete message restoration (TEST 6)
  const loaded = await db.initAndLoad();
  const restored1 = loaded.conversations.find((c) => c.id === chat1.id);
  const restored2 = loaded.conversations.find((c) => c.id === chat2.id);

  assert.ok(restored1);
  assert.ok(restored2);
  assert.equal(restored1.title, 'Jaipur Itinerary');
  assert.equal(restored1.messages.length, 2);
  assert.deepEqual(
    restored1.messages.map((m) => m.id),
    ['msg-1', 'msg-2'],
  );
  assert.equal(restored2.messages.length, 1);
  assert.equal(restored2.messages[0].id, 'msg-3');

  // Search across titles and message contents
  const searchMatches = searchConversations(loaded.conversations, 'Amber Fort');
  assert.equal(searchMatches.length, 1);
  assert.equal(searchMatches[0].conversation.id, chat1.id);

  // Export formatting (TXT and JSON)
  const txtExport = formatConversationExport(restored1, 'txt');
  assert.match(txtExport.content, /Jaipur Itinerary/);
  assert.match(txtExport.content, /Amber Fort/);
  const jsonExport = formatConversationExport(restored1, 'json');
  assert.equal(JSON.parse(jsonExport.content).messages.length, 2);

  db.close();
});

test('TEST 7 & TEST 8: Individual Chat Deletion isolates target; Delete All removes every conversation and message', async () => {
  const backing = new MemoryIdbBacking();
  const idbFactory = createInMemoryIdbFactory(backing);
  const mockLocalStorage = createMemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockLocalStorage,
    configurable: true,
  });

  const db = new SaraChatHistoryDatabase(idbFactory);
  await db.deleteAllConversations();

  const convA: Conversation = {
    id: 'conv-a',
    title: 'Alpha Chat',
    createdAt: 100,
    updatedAt: 200,
    messages: [
      { id: 'a-1', role: 'user', content: 'Alpha msg 1', timestamp: 110 },
      { id: 'a-2', role: 'assistant', content: 'Alpha msg 2', timestamp: 120 },
    ],
  };
  const convB: Conversation = {
    id: 'conv-b',
    title: 'Beta Chat',
    createdAt: 300,
    updatedAt: 400,
    messages: [{ id: 'b-1', role: 'user', content: 'Beta msg 1', timestamp: 310 }],
  };

  await db.saveConversation(convA);
  await db.saveConversation(convB);

  // TEST 7: Delete ONLY convA
  await db.deleteConversation('conv-a');
  const afterSingleDelete = await db.initAndLoad();

  assert.equal(afterSingleDelete.conversations.some((c) => c.id === 'conv-a'), false);
  const remainingB = afterSingleDelete.conversations.find((c) => c.id === 'conv-b');
  assert.ok(remainingB);
  assert.equal(remainingB.messages.length, 1);

  // Verify orphaned messages for conv-a were strictly deleted from the IndexedDB messages store
  const msgRowsAfterSingle = backing.getAllRows('messages');
  assert.equal(
    msgRowsAfterSingle.some((r) => r.conversationId === 'conv-a'),
    false,
    'Deleted chat messages must not remain orphaned in messages store',
  );
  assert.equal(msgRowsAfterSingle.some((r) => r.conversationId === 'conv-b'), true);

  // TEST 8: Delete All
  await db.deleteAllConversations();
  assert.equal(backing.countRows('conversations'), 0);
  assert.equal(backing.countRows('messages'), 0);

  const afterDeleteAll = await db.initAndLoad();
  assert.equal(afterDeleteAll.conversations.length, 0);
  db.close();
});

test('TEST 9: Multi-turn Chat History and Active Conversation survive full DB close and app restart', async () => {
  const backing = new MemoryIdbBacking();
  const idbFactory = createInMemoryIdbFactory(backing);
  const mockLocalStorage = createMemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockLocalStorage,
    configurable: true,
  });

  // Session 1
  const dbSession1 = new SaraChatHistoryDatabase(idbFactory);
  await dbSession1.initAndLoad();
  const conv = await dbSession1.createConversation('Android Architecture');
  await dbSession1.saveConversation({
    ...conv,
    updatedAt: Date.now() + 50,
    messages: [
      { id: 'u1', role: 'user', content: 'Explain ForegroundServiceType microphone', timestamp: 10 },
      { id: 'a1', role: 'assistant', content: 'Android 11+ requires declaring microphone service type.', timestamp: 20 },
    ],
  });
  await dbSession1.setActiveConversationId(conv.id);
  dbSession1.close();

  // Session 2 (fresh instance against persistent backing — simulates app kill & relaunch)
  const dbSession2 = new SaraChatHistoryDatabase(idbFactory);
  const reopened = await dbSession2.initAndLoad();

  assert.equal(reopened.activeConversationId, conv.id);
  const restored = reopened.conversations.find((c) => c.id === conv.id);
  assert.ok(restored, 'Conversation must survive restart');
  assert.equal(restored.title, 'Android Architecture');
  assert.equal(restored.messages.length, 2);
  assert.equal(restored.messages[1].content, 'Android 11+ requires declaring microphone service type.');
  dbSession2.close();
});

test('Android Native Foreground Service & Manifest structural integrity checks', () => {
  const root = process.cwd();
  const manifest = fs.readFileSync(
    path.join(root, 'android/app/src/main/AndroidManifest.xml'),
    'utf8',
  );
  const serviceKt = fs.readFileSync(
    path.join(root, 'android/app/src/main/java/com/saraai/jarvis/SaraContinuousMicService.kt'),
    'utf8',
  );
  const pluginKt = fs.readFileSync(
    path.join(root, 'android/app/src/main/java/com/saraai/jarvis/SaraContinuousMicPlugin.kt'),
    'utf8',
  );
  const mainActivityKt = fs.readFileSync(
    path.join(root, 'android/app/src/main/java/com/saraai/jarvis/MainActivity.kt'),
    'utf8',
  );

  assert.match(manifest, /android\.permission\.FOREGROUND_SERVICE_MICROPHONE/);
  assert.match(manifest, /android:foregroundServiceType="microphone"/);
  assert.match(manifest, /\.SaraContinuousMicService/);

  assert.match(serviceKt, /FOREGROUND_SERVICE_TYPE_MICROPHONE/);
  assert.match(serviceKt, /AudioRecord\(/);
  assert.match(serviceKt, /AcousticEchoCanceler/);
  assert.match(serviceKt, /NoiseSuppressor/);
  assert.match(serviceKt, /ACTION_PAUSE/);
  assert.match(serviceKt, /ACTION_RESUME/);
  assert.match(serviceKt, /ACTION_STOP/);
  assert.match(serviceKt, /ACTION_TTS_SHIELD_ON/);

  assert.match(pluginKt, /@CapacitorPlugin\([\s\S]*name = "SaraContinuousMic"/);
  assert.match(mainActivityKt, /registerPlugin\(SaraContinuousMicPlugin::class\.java\)/);
});

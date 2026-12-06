const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Module = require('module');
const ts = require('typescript');

// Load TypeScript modules from client/src/voice/*.ts in-memory using typescript.transpileModule
const voiceDir = path.resolve(__dirname, '../client/src/voice');
const moduleCache = new Map();

function loadTsModule(filePath) {
  const resolved = path.resolve(filePath);
  if (moduleCache.has(resolved)) return moduleCache.get(resolved).exports;

  const source = fs.readFileSync(resolved, 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
      strict: true,
    },
    fileName: resolved,
  });

  const mod = new Module(resolved);
  moduleCache.set(resolved, mod);

  const localRequire = (specifier) => {
    if (specifier.startsWith('.')) {
      const candidate = path.resolve(path.dirname(resolved), specifier + '.ts');
      if (fs.existsSync(candidate)) {
        return loadTsModule(candidate);
      }
    }
    return require(specifier);
  };

  mod.filename = resolved;
  mod.paths = Module._nodeModulePaths(path.dirname(resolved));
  const fn = new Function('exports', 'require', 'module', '__filename', '__dirname', transpiled.outputText);
  fn(mod.exports, localRequire, mod, resolved, path.dirname(resolved));
  return mod.exports;
}

const { parseUtterance } = loadTsModule(path.join(voiceDir, 'nlu.ts'));
const { createInitialVoiceState, voiceReducer } = loadTsModule(path.join(voiceDir, 'reducer.ts'));
const { VoiceController, selectTtsVoice } = loadTsModule(path.join(voiceDir, 'controller.ts'));

function createFakeEnv() {
  const instances = [];
  const spoken = [];

  class FakeRecognition {
    constructor() {
      this.lang = 'en-IN';
      this.interimResults = true;
      this.continuous = false;
      this.maxAlternatives = 1;
      this.onstart = null;
      this.onresult = null;
      this.onerror = null;
      this.onend = null;
      this.started = false;
      this.stopped = false;
      this.aborted = false;
      instances.push(this);
    }
    start() {
      this.started = true;
      this.onstart?.();
    }
    stop() {
      this.stopped = true;
      // Caller/test can decide when onend fires, or auto-fire microtask if needed
    }
    abort() {
      this.aborted = true;
      this.onerror?.({ error: 'aborted' });
      this.onend?.();
    }
    emitResult(transcript, isFinal = true) {
      this.onresult?.({
        resultIndex: 0,
        results: [{ isFinal, length: 1, 0: { transcript } }],
      });
    }
    emitError(error) {
      this.onerror?.({ error });
    }
    emitEnd() {
      this.onend?.();
    }
  }

  const synthesis = {
    voices: [
      { lang: 'en-IN', name: 'English India', default: true },
      { lang: 'hi-IN', name: 'Hindi India' },
    ],
    getVoices() {
      return this.voices;
    },
    speak(utterance) {
      spoken.push(utterance);
    },
    cancel() {},
  };

  return { instances, spoken, FakeRecognition, synthesis };
}

async function runTests() {
  let passed = 0;
  function test(name, fn) {
    return Promise.resolve()
      .then(fn)
      .then(() => {
        passed += 1;
      });
  }

  // 1. NLU: MMCT vs M BKC distinction & unknown places never coerced
  await test('NLU distinguishes MMCT from Mumbai BKC and never coerces unknown places', () => {
    const mmct = parseUtterance('Mumbai Central to Ahmedabad tomorrow');
    assert.ok(mmct.unknownPlaces.includes('MMCT'));
    assert.notStrictEqual(mmct.slots.from, 'M');
    assert.strictEqual(mmct.slots.to, 'ADI');

    const bkc = parseUtterance('Mumbai BKC to Ahmedabad tomorrow');
    assert.strictEqual(bkc.slots.from, 'M');
    assert.strictEqual(bkc.slots.to, 'ADI');
    assert.strictEqual(bkc.unknownPlaces.length, 0);

    const pune = parseUtterance('Pune to Ahmedabad');
    assert.ok(pune.unknownPlaces.includes('Pune'));
    assert.strictEqual(pune.slots.from, undefined);
    assert.strictEqual(pune.slots.to, 'ADI');

    const toOnly = parseUtterance('to Surat');
    assert.strictEqual(toOnly.slots.to, 'SRT');
    assert.strictEqual(toOnly.slots.from, undefined);
  });

  // 2. NLU: Partial-word safety & negative confirmation
  await test('NLU rejects partial words and prioritizes negative confirmation', () => {
    const partial = parseUtterance('yesterday booking notebook', { stage: 'review' });
    assert.strictEqual(partial.confirmation, 'none');

    const neg1 = parseUtterance("don't confirm", { stage: 'review' });
    assert.strictEqual(neg1.confirmation, 'negative');

    const neg2 = parseUtterance('not yet, wait', { stage: 'review' });
    assert.strictEqual(neg2.confirmation, 'negative');

    const negMixed = parseUtterance("no, don't confirm yes maybe", { stage: 'review' });
    assert.strictEqual(negMixed.confirmation, 'negative');

    const pos = parseUtterance('confirm booking', { stage: 'review' });
    assert.strictEqual(pos.confirmation, 'affirmative');
  });

  // 3. NLU: EN / HI / MR / GU aliases & number words
  await test('NLU parses EN/HI/MR/GU station aliases, ordinals, and numbers', () => {
    const hi = parseUtterance('बोईसर से अहमदाबाद तीन यात्री', { lang: 'hi', stage: 'party' });
    assert.strictEqual(hi.slots.from, 'BSR');
    assert.strictEqual(hi.slots.to, 'ADI');
    assert.strictEqual(hi.slots.party, 3);

    const mr = parseUtterance('सूरत ते वडोदरा दोन प्रवासी', { lang: 'mr', stage: 'party' });
    assert.strictEqual(mr.slots.from, 'SRT');
    assert.strictEqual(mr.slots.to, 'VDD');
    assert.strictEqual(mr.slots.party, 2);

    const gu = parseUtterance('વાપી થી અમદાવાદ પાંચ મુસાફરો', { lang: 'gu', stage: 'party' });
    assert.strictEqual(gu.slots.from, 'VAP');
    assert.strictEqual(gu.slots.to, 'ADI');
    assert.strictEqual(gu.slots.party, 5);

    const ordHi = parseUtterance('दूसरा', { lang: 'hi', stage: 'options' });
    assert.strictEqual(ordHi.optionSelection?.ordinal, 2);

    const ordGu = parseUtterance('પાંચમો', { lang: 'gu', stage: 'options' });
    assert.strictEqual(ordGu.optionSelection?.ordinal, 5);
  });

  // 4. Reducer: Full booking flow, 5 options, planning-only rejection, negative confirm
  await test('Reducer handles full booking flow with 5 options and negative confirmation', () => {
    let state = createInitialVoiceState('en');
    assert.strictEqual(state.pendingQuestion, 'from');

    // Multi-slot extraction
    state = voiceReducer(state, { type: 'UTTERANCE', text: 'Boisar to Ahmedabad tomorrow for 2' });
    assert.strictEqual(state.slots.from, 'BSR');
    assert.strictEqual(state.slots.to, 'ADI');
    assert.strictEqual(state.slots.date, '2027-01-30');
    assert.strictEqual(state.slots.party, 2);
    assert.strictEqual(state.pendingQuestion, 'classId');

    state = voiceReducer(state, { type: 'UTTERANCE', text: 'executive' });
    assert.strictEqual(state.slots.classId, 'EC');
    assert.strictEqual(state.stage, 'options');

    const fiveOptions = [
      { id: 'opt1', serviceIds: ['H1'], from: 'BSR', to: 'ADI', dep: '07:00', arr: '08:30', totalFare: 1800, transfers: 0, score: 90, bookable: true, stepFreeOk: true },
      { id: 'opt2', serviceIds: ['H2'], from: 'BSR', to: 'ADI', dep: '09:00', arr: '10:40', totalFare: 1500, transfers: 0, score: 85, bookable: true, stepFreeOk: true },
      { id: 'opt3', serviceIds: ['R1'], from: 'BSR', to: 'ADI', dep: '10:00', arr: '13:00', totalFare: 900, transfers: 1, score: 70, bookable: true, stepFreeOk: false },
      { id: 'opt4', serviceIds: ['H3'], from: 'BSR', to: 'ADI', dep: '12:00', arr: '13:30', totalFare: 2000, transfers: 0, score: 95, bookable: true, stepFreeOk: true },
      { id: 'opt5', serviceIds: ['P1'], from: 'BSR', to: 'ADI', dep: '15:00', arr: '16:45', totalFare: 1200, transfers: 0, score: 60, bookable: false, stepFreeOk: true },
    ];
    state = voiceReducer(state, { type: 'SET_OPTIONS', options: fiveOptions });
    assert.ok(state.lastSpoken.includes('Option 1:'));
    assert.ok(state.lastSpoken.includes('more options'));

    // Pagination to options 4-5
    state = voiceReducer(state, { type: 'UTTERANCE', text: 'more options' });
    assert.strictEqual(state.optionsPage, 1);
    assert.ok(state.lastSpoken.includes('Option 4:'));
    assert.ok(state.lastSpoken.includes('Option 5:'));

    // Planning-only option 5 cannot be booked
    state = voiceReducer(state, { type: 'UTTERANCE', text: 'option 5' });
    assert.strictEqual(state.slots.selectedOptionId, undefined);
    assert.ok(state.lastSpoken.toLowerCase().includes('planning-only'));

    // Select by serviceId H2
    state = voiceReducer(state, { type: 'UTTERANCE', text: 'H2' });
    assert.strictEqual(state.slots.selectedOptionId, 'opt2');
    assert.strictEqual(state.stage, 'seats');

    // Accept seats -> stops
    state = voiceReducer(state, { type: 'UTTERANCE', text: 'accept seats' });
    assert.strictEqual(state.slots.selectedSeatsConfirmed, true);
    assert.strictEqual(state.stage, 'stops');
    assert.strictEqual(state.pendingQuestion, 'firstMile');

    state = voiceReducer(state, { type: 'UTTERANCE', text: 'cab' });
    assert.strictEqual(state.slots.firstMile, 'cab');
    assert.strictEqual(state.pendingQuestion, 'lastMile');

    state = voiceReducer(state, { type: 'UTTERANCE', text: 'bus' });
    assert.strictEqual(state.slots.lastMile, 'bus');
    assert.strictEqual(state.stage, 'review');
    assert.strictEqual(state.pendingConfirmation?.kind, 'booking');

    // Negative confirmation must NOT trigger booking
    state = voiceReducer(state, { type: 'UTTERANCE', text: "don't confirm" });
    assert.strictEqual(state.readyToBook, false);
    assert.strictEqual(state.stage, 'review');

    // Update a slot at review -> re-arms pendingConfirmation, then confirm
    state = voiceReducer(state, { type: 'UTTERANCE', text: 'change last mile to cab' });
    assert.strictEqual(state.slots.lastMile, 'cab');
    assert.strictEqual(state.pendingConfirmation?.kind, 'booking');
    state = voiceReducer(state, { type: 'UTTERANCE', text: 'confirm booking' });
    assert.strictEqual(state.readyToBook, true);

    state = voiceReducer(state, { type: 'SET_BOOKED', bookingId: 'BK-101' });
    assert.strictEqual(state.stage, 'booked');
    assert.strictEqual(state.bookingId, 'BK-101');
  });

  // 5. Reducer: Correction invalidates downstream hold/option and bumps draftRevision
  await test('Reducer handles corrections and invalidates stale hold/selection', () => {
    let state = createInitialVoiceState('en');
    state = voiceReducer(state, { type: 'UTTERANCE', text: 'Boisar to Ahmedabad today for 2 executive' });
    state = voiceReducer(state, {
      type: 'SET_OPTIONS',
      options: [
        { id: 'opt1', serviceIds: ['H1'], from: 'BSR', to: 'ADI', dep: '07:00', arr: '08:30', totalFare: 1800, transfers: 0, bookable: true },
      ],
    });
    state = voiceReducer(state, { type: 'UTTERANCE', text: 'option 1' });
    state = voiceReducer(state, { type: 'SET_HOLD', holdId: 'HOLD-1' });
    const revBefore = state.draftRevision;

    state = voiceReducer(state, { type: 'UTTERANCE', text: 'actually make it 3 passengers' });
    assert.strictEqual(state.slots.party, 3);
    assert.strictEqual(state.slots.selectedOptionId, undefined);
    assert.strictEqual(state.holdId, undefined);
    assert.ok(state.draftRevision > revBefore);
  });

  // 6. Controller: No self-hearing (stops recognition, waits for onend before TTS, ignores results during speaking)
  await test('Controller stops recognition, waits for onend before TTS, and prevents self-hearing', async () => {
    const env = createFakeEnv();
    const finals = [];
    const ctrl = new VoiceController(
      {
        createRecognition: () => new env.FakeRecognition(),
        synthesis: env.synthesis,
      },
      {
        onFinalTranscript: (t) => finals.push(t),
      },
      { continuous: true, stopWaitTimeoutMs: 500, retryDelayMs: 10 }
    );

    await ctrl.startListening();
    assert.strictEqual(ctrl.getState(), 'listening');
    const rec1 = env.instances[0];

    // Start speaking while recognition is active
    const speakPromise = ctrl.speak('Hello passenger');
    assert.strictEqual(rec1.stopped, true);
    // TTS must NOT have started yet before onend!
    assert.strictEqual(env.spoken.length, 0);

    // Fire recognition onend -> now TTS should start
    rec1.emitEnd();
    await new Promise((r) => setTimeout(r, 0));
    assert.strictEqual(ctrl.getState(), 'speaking');
    assert.strictEqual(env.spoken.length, 1);

    // Late result during speaking must be ignored (no self-hearing)
    rec1.emitResult('Hello passenger', true);
    assert.strictEqual(finals.length, 0);

    // Finish TTS -> resumes listening
    env.spoken[0].onend();
    await speakPromise;
    assert.strictEqual(ctrl.getState(), 'listening');
    ctrl.destroy();
  });

  // 7. Controller: Deduplicates repeated finals & ignores stale turn callbacks
  await test('Controller deduplicates repeated finals and ignores stale callbacks', async () => {
    const env = createFakeEnv();
    let clock = 1000;
    const finals = [];
    const ctrl = new VoiceController(
      {
        createRecognition: () => new env.FakeRecognition(),
        synthesis: env.synthesis,
        now: () => clock,
      },
      {
        onFinalTranscript: (t) => finals.push(t),
      },
      { continuous: false, dedupeWindowMs: 1500 }
    );

    await ctrl.startListening();
    const rec1 = env.instances[0];
    rec1.emitResult('Boisar to Surat', true);
    assert.strictEqual(finals.length, 1);

    // Duplicate final within 1500ms is ignored
    clock += 400;
    rec1.emitResult('boisar to surat', true);
    assert.strictEqual(finals.length, 1);

    // Start a new session/turn; stale callback from rec1 must be ignored
    await ctrl.startListening();
    clock += 5000;
    rec1.emitResult('late stale transcript', true);
    assert.strictEqual(finals.length, 1);
    ctrl.destroy();
  });

  // 8. Controller: Permission denied -> no infinite retry
  await test('Controller stops retrying on permission denied', async () => {
    const env = createFakeEnv();
    const states = [];
    const ctrl = new VoiceController(
      {
        createRecognition: () => new env.FakeRecognition(),
        synthesis: env.synthesis,
      },
      {
        onStateChange: (s, d) => states.push({ s, d }),
      },
      { continuous: true, maxRetries: 2, retryDelayMs: 5 }
    );

    await ctrl.startListening();
    env.instances[0].emitError('not-allowed');
    await new Promise((r) => setTimeout(r, 30));
    assert.strictEqual(env.instances.length, 1);
    assert.strictEqual(ctrl.getState(), 'recoverable_error');
    assert.strictEqual(states[states.length - 1].d.errorKind, 'permission-denied');
    ctrl.destroy();
  });

  // 9. Controller: no-speech & network -> bounded retries then recoverable_error
  await test('Controller performs bounded retries on no-speech and network errors', async () => {
    const env = createFakeEnv();
    const ctrl = new VoiceController(
      {
        createRecognition: () => new env.FakeRecognition(),
        synthesis: env.synthesis,
      },
      {},
      { continuous: true, maxRetries: 2, retryDelayMs: 5 }
    );

    await ctrl.startListening();
    env.instances[0].emitError('no-speech');
    await new Promise((r) => setTimeout(r, 30));
    assert.strictEqual(env.instances.length, 2);
    env.instances[1].emitError('no-speech');
    await new Promise((r) => setTimeout(r, 30));
    assert.strictEqual(env.instances.length, 3);
    env.instances[2].emitError('no-speech');
    await new Promise((r) => setTimeout(r, 30));
    assert.strictEqual(env.instances.length, 3);
    assert.strictEqual(ctrl.getState(), 'recoverable_error');

    // Network error bounded retries
    await ctrl.startListening();
    const base = env.instances.length - 1;
    env.instances[base].emitError('network');
    await new Promise((r) => setTimeout(r, 30));
    env.instances[base + 1].emitError('network');
    await new Promise((r) => setTimeout(r, 30));
    env.instances[base + 2].emitError('network');
    await new Promise((r) => setTimeout(r, 30));
    assert.strictEqual(ctrl.getState(), 'recoverable_error');
    ctrl.destroy();
  });

  // 10. Voice selection & fallback for EN/HI/MR/GU
  await test('selectTtsVoice selects exact or falls back cleanly for EN/HI/MR/GU', () => {
    const voices = [
      { lang: 'en-IN', name: 'EN IN', default: true },
      { lang: 'hi-IN', name: 'HI IN' },
    ];
    const en = selectTtsVoice(voices, 'en');
    assert.strictEqual(en.availableForLang, true);
    assert.strictEqual(en.fallbackUsed, false);

    const hi = selectTtsVoice(voices, 'hi');
    assert.strictEqual(hi.availableForLang, true);
    assert.strictEqual(hi.voice.name, 'HI IN');

    const mr = selectTtsVoice(voices, 'mr');
    assert.strictEqual(mr.availableForLang, false);
    assert.strictEqual(mr.fallbackUsed, true);
    assert.strictEqual(mr.voice.name, 'EN IN');

    const gu = selectTtsVoice(voices, 'gu');
    assert.strictEqual(gu.availableForLang, false);
    assert.strictEqual(gu.fallbackUsed, true);
  });

  // 11. Express "select all and book" fills all missing slots & books
  await test('Express select all and book fills missing slots and sets readyToBook', () => {
    const parsed = parseUtterance('select all and book Surat to Ahmedabad', { lang: 'en', stage: 'route' });
    assert.strictEqual(parsed.expressBook, true);
    assert.strictEqual(parsed.slots.from, 'SRT');
    assert.strictEqual(parsed.slots.to, 'ADI');

    let state = createInitialVoiceState('en');
    state = voiceReducer(state, {
      type: 'UTTERANCE',
      text: 'select all and book Surat to Ahmedabad',
      demoToday: '2027-01-29',
    });
    assert.strictEqual(state.slots.from, 'SRT');
    assert.strictEqual(state.slots.to, 'ADI');
    assert.strictEqual(state.slots.date, '2027-01-29');
    assert.strictEqual(state.slots.party, 1);
    assert.strictEqual(state.slots.classId, 'CC');
    assert.strictEqual(state.slots.firstMile, 'bus');
    assert.strictEqual(state.slots.lastMile, 'bus');

    state = voiceReducer(state, {
      type: 'SET_OPTIONS',
      options: [
        { id: 'opt1', serviceIds: ['H1'], from: 'SRT', to: 'ADI', dep: '09:43', arr: '11:00', totalFare: 700, transfers: 0, bookable: true, stepFreeOk: true },
      ],
    });
    state = voiceReducer(state, { type: 'EXPRESS_SELECT_ALL_AND_BOOK', demoToday: '2027-01-29', autoBook: true });
    assert.strictEqual(state.slots.selectedOptionId, 'opt1');
    assert.strictEqual(state.slots.selectedSeatsConfirmed, true);
    assert.strictEqual(state.readyToBook, true);
    assert.strictEqual(state.stage, 'review');
  });

  console.log(`PASS voice-core.test.js (${passed} tests passed)`);
}

runTests().catch((err) => {
  console.error('FAIL voice-core.test.js:', err);
  process.exit(1);
});

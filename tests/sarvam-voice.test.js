'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Module = require('module');
const ts = require('typescript');

const sarvam = require('../server/sarvam');

function loadTsModule(filePath) {
  const resolved = path.resolve(filePath);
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

const { VoiceController } = loadTsModule(path.resolve(__dirname, '../client/src/voice/controller.ts'));

async function runTests() {
  let passed = 0;
  function test(name, fn) {
    return Promise.resolve()
      .then(fn)
      .then(() => {
        passed += 1;
      });
  }

  const origKey = process.env.SARVAM_API_KEY;

  try {
    // 1. Language code mapping
    await test('mapLangToSarvam maps en|hi|mr|gu to en-IN|hi-IN|mr-IN|gu-IN', () => {
      assert.strictEqual(sarvam.mapLangToSarvam('en'), 'en-IN');
      assert.strictEqual(sarvam.mapLangToSarvam('hi'), 'hi-IN');
      assert.strictEqual(sarvam.mapLangToSarvam('mr'), 'mr-IN');
      assert.strictEqual(sarvam.mapLangToSarvam('gu'), 'gu-IN');
      assert.strictEqual(sarvam.mapLangToSarvam('HI-IN'), 'hi-IN');
      assert.strictEqual(sarvam.mapLangToSarvam('unknown'), 'en-IN');
      assert.strictEqual(sarvam.mapLangToSarvam(undefined), 'en-IN');
    });

    // 2. getVoiceStatus() without SARVAM_API_KEY
    await test('getVoiceStatus() reports browser-fallback when SARVAM_API_KEY is absent', () => {
      delete process.env.SARVAM_API_KEY;
      const status = sarvam.getVoiceStatus();
      assert.strictEqual(status.sarvamConfigured, false);
      assert.strictEqual(status.provider, 'browser-fallback');
      assert.strictEqual(status.ttsModel, null);
      assert.strictEqual(status.sttModel, null);
      assert.deepStrictEqual(status.languages, ['en-IN', 'hi-IN', 'mr-IN', 'gu-IN']);
    });

    // 3. getVoiceStatus() with SARVAM_API_KEY
    await test('getVoiceStatus() reports sarvam when SARVAM_API_KEY is set and never exposes key', () => {
      process.env.SARVAM_API_KEY = 'secret-test-key-123';
      const status = sarvam.getVoiceStatus();
      assert.strictEqual(status.sarvamConfigured, true);
      assert.strictEqual(status.provider, 'sarvam');
      assert.strictEqual(status.ttsModel, 'bulbul:v2');
      assert.strictEqual(status.sttModel, 'saarika:v2.5');
      assert.ok(!JSON.stringify(status).includes('secret-test-key-123'));
    });

    // 4. Fallback behavior without key
    await test('synthesizeSpeech and transcribeSpeech return browser-fallback when key is absent', async () => {
      delete process.env.SARVAM_API_KEY;
      const tts = await sarvam.synthesizeSpeech({ text: 'Welcome to Boisar', lang: 'mr' });
      assert.strictEqual(tts.ok, true);
      assert.strictEqual(tts.provider, 'browser-fallback');
      assert.strictEqual(tts.fallback, true);
      assert.strictEqual(tts.lang, 'mr-IN');

      const stt = await sarvam.transcribeSpeech({
        audioBase64: Buffer.from('fake-audio').toString('base64'),
        mimeType: 'audio/webm',
        lang: 'gu',
      });
      assert.strictEqual(stt.ok, true);
      assert.strictEqual(stt.provider, 'browser-fallback');
      assert.strictEqual(stt.fallback, true);
      assert.strictEqual(stt.lang, 'gu-IN');
    });

    // 5. Input validation
    await test('synthesizeSpeech and transcribeSpeech validate inputs', async () => {
      process.env.SARVAM_API_KEY = 'secret-test-key-123';
      const badTts1 = await sarvam.synthesizeSpeech({ text: '   ', lang: 'en' });
      assert.strictEqual(badTts1.ok, false);
      assert.strictEqual(badTts1.status, 400);

      const badTts2 = await sarvam.synthesizeSpeech({ text: null });
      assert.strictEqual(badTts2.ok, false);
      assert.strictEqual(badTts2.status, 400);

      const badStt1 = await sarvam.transcribeSpeech({ audioBase64: '' });
      assert.strictEqual(badStt1.ok, false);
      assert.strictEqual(badStt1.status, 400);

      const badStt2 = await sarvam.transcribeSpeech({});
      assert.strictEqual(badStt2.ok, false);
      assert.strictEqual(badStt2.status, 400);
    });

    // 6. Mocked Sarvam TTS & STT calls and key non-leakage
    await test('synthesizeSpeech and transcribeSpeech call Sarvam endpoints with correct models and never leak key', async () => {
      process.env.SARVAM_API_KEY = 'secret-test-key-999';
      const calls = [];

      const mockFetch = async (url, init) => {
        calls.push({ url, init });
        if (url === sarvam.SARVAM_TTS_URL) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ audios: ['UklGRiQAAABXQVZFZm10IBAAAAABAAEA'] }),
          };
        }
        if (url === sarvam.SARVAM_STT_URL) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ transcript: 'Boisar to Ahmedabad', language_code: 'hi-IN' }),
          };
        }
        throw new Error('Unexpected URL');
      };

      const tts = await sarvam.synthesizeSpeech({ text: 'Namaste', lang: 'hi' }, { fetch: mockFetch });
      assert.strictEqual(tts.ok, true);
      assert.strictEqual(tts.provider, 'sarvam');
      assert.strictEqual(tts.fallback, false);
      assert.strictEqual(tts.model, 'bulbul:v2');
      assert.strictEqual(tts.mimeType, 'audio/wav');
      assert.ok(tts.audioBase64);
      assert.ok(!JSON.stringify(tts).includes('secret-test-key-999'));

      const ttsReqBody = JSON.parse(calls[0].init.body);
      assert.strictEqual(ttsReqBody.model, 'bulbul:v2');
      assert.strictEqual(ttsReqBody.target_language_code, 'hi-IN');
      assert.strictEqual(calls[0].init.headers['api-subscription-key'], 'secret-test-key-999');

      const stt = await sarvam.transcribeSpeech(
        {
          audioBase64: 'data:audio/webm;base64,' + Buffer.from('audio-bytes').toString('base64'),
          mimeType: 'audio/webm',
          lang: 'hi',
        },
        { fetch: mockFetch }
      );
      assert.strictEqual(stt.ok, true);
      assert.strictEqual(stt.provider, 'sarvam');
      assert.strictEqual(stt.fallback, false);
      assert.strictEqual(stt.model, 'saarika:v2.5');
      assert.strictEqual(stt.transcript, 'Boisar to Ahmedabad');
      assert.ok(!JSON.stringify(stt).includes('secret-test-key-999'));
    });

    // 7. VoiceController uses Sarvam TTS Audio() and falls back to speechSynthesis on error
    await test('VoiceController plays Sarvam WAV via Audio() and falls back to speechSynthesis on error', async () => {
      const spokenUtterances = [];
      const playedAudioSrcs = [];
      let failTtsFetch = false;

      const mockFetch = async (url) => {
        if (url === '/api/voice/status') {
          return {
            ok: true,
            json: async () => ({ sarvamConfigured: true, provider: 'sarvam' }),
          };
        }
        if (url === '/api/voice/tts') {
          if (failTtsFetch) {
            return { ok: false, status: 502, json: async () => ({ fallback: true }) };
          }
          return {
            ok: true,
            json: async () => ({
              fallback: false,
              mimeType: 'audio/wav',
              audioBase64: 'AAAA',
            }),
          };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      };

      const ctrl = new VoiceController(
        {
          fetch: mockFetch,
          createAudio: (src) => {
            playedAudioSrcs.push(src);
            const audio = {
              src,
              onended: null,
              onerror: null,
              play() {
                setTimeout(() => audio.onended?.(), 5);
                return Promise.resolve();
              },
              pause() {},
            };
            return audio;
          },
          synthesis: {
            getVoices: () => [{ lang: 'en-IN', name: 'EN', default: true }],
            speak: (u) => {
              spokenUtterances.push(u);
              setTimeout(() => u.onend?.(), 5);
            },
            cancel: () => {},
          },
        },
        {},
        { continuous: false }
      );

      await ctrl.speak('Hello from Sarvam');
      assert.strictEqual(playedAudioSrcs.length, 1);
      assert.ok(playedAudioSrcs[0].startsWith('data:audio/wav;base64,'));
      assert.strictEqual(spokenUtterances.length, 0);

      failTtsFetch = true;
      await ctrl.speak('Fallback to browser');
      assert.strictEqual(spokenUtterances.length, 1);
      assert.strictEqual(spokenUtterances[0].text, 'Fallback to browser');
      ctrl.destroy();
    });
  } finally {
    if (origKey === undefined) delete process.env.SARVAM_API_KEY;
    else process.env.SARVAM_API_KEY = origKey;
  }

  console.log(`PASS sarvam-voice.test.js (${passed} tests passed)`);
}

runTests().catch((err) => {
  console.error('FAIL sarvam-voice.test.js:', err);
  process.exit(1);
});

'use strict';

const SARVAM_TTS_URL = 'https://api.sarvam.ai/text-to-speech';
const SARVAM_STT_URL = 'https://api.sarvam.ai/speech-to-text';

const SARVAM_TTS_MODEL = 'bulbul:v2';
const SARVAM_STT_MODEL = 'saarika:v2.5';
const SARVAM_DEFAULT_SPEAKER = 'anushka';
const MAX_TTS_TEXT_LENGTH = 2500;

const LANG_MAP = {
  en: 'en-IN',
  'en-in': 'en-IN',
  hi: 'hi-IN',
  'hi-in': 'hi-IN',
  mr: 'mr-IN',
  'mr-in': 'mr-IN',
  gu: 'gu-IN',
  'gu-in': 'gu-IN',
};

function mapLangToSarvam(lang) {
  if (typeof lang !== 'string') return 'en-IN';
  const key = lang.trim().toLowerCase();
  return LANG_MAP[key] || 'en-IN';
}

function getApiKey() {
  const raw = process.env.SARVAM_API_KEY;
  if (typeof raw !== 'string') return '';
  return raw.trim();
}

function getVoiceStatus() {
  const sarvamConfigured = Boolean(getApiKey());
  return {
    sarvamConfigured,
    provider: sarvamConfigured ? 'sarvam' : 'browser-fallback',
    ttsModel: sarvamConfigured ? SARVAM_TTS_MODEL : null,
    sttModel: sarvamConfigured ? SARVAM_STT_MODEL : null,
    languages: ['en-IN', 'hi-IN', 'mr-IN', 'gu-IN'],
  };
}

async function synthesizeSpeech({ text, lang } = {}, deps = {}) {
  if (typeof text !== 'string' || !text.trim()) {
    return {
      ok: false,
      status: 400,
      error: 'text is required for speech synthesis.',
      provider: getApiKey() ? 'sarvam' : 'browser-fallback',
      fallback: true,
    };
  }

  const cleanedText = text.trim().slice(0, MAX_TTS_TEXT_LENGTH);
  const targetLang = mapLangToSarvam(lang);
  const apiKey = getApiKey();

  if (!apiKey) {
    return {
      ok: true,
      provider: 'browser-fallback',
      fallback: true,
      lang: targetLang,
    };
  }

  const fetchFn = deps.fetch || globalThis.fetch;
  if (typeof fetchFn !== 'function') {
    return {
      ok: false,
      status: 500,
      error: 'fetch is unavailable in this runtime.',
      provider: 'browser-fallback',
      fallback: true,
    };
  }

  try {
    const response = await fetchFn(SARVAM_TTS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': apiKey,
      },
      body: JSON.stringify({
        inputs: [cleanedText],
        target_language_code: targetLang,
        speaker: SARVAM_DEFAULT_SPEAKER,
        model: SARVAM_TTS_MODEL,
        pace: 1.0,
        enable_preprocessing: true,
      }),
    });

    if (!response || !response.ok) {
      return {
        ok: false,
        status: response ? response.status : 502,
        error: 'Sarvam TTS request failed.',
        provider: 'browser-fallback',
        fallback: true,
        lang: targetLang,
      };
    }

    const data = await response.json();
    const audioBase64 = Array.isArray(data?.audios) ? data.audios[0] : null;
    if (typeof audioBase64 !== 'string' || !audioBase64) {
      return {
        ok: false,
        status: 502,
        error: 'Sarvam TTS returned empty audio.',
        provider: 'browser-fallback',
        fallback: true,
        lang: targetLang,
      };
    }

    return {
      ok: true,
      provider: 'sarvam',
      fallback: false,
      model: SARVAM_TTS_MODEL,
      lang: targetLang,
      mimeType: 'audio/wav',
      audioBase64,
    };
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'Sarvam TTS service unreachable.',
      provider: 'browser-fallback',
      fallback: true,
      lang: targetLang,
    };
  }
}

function stripDataUrlPrefix(base64) {
  const match = /^data:([^;]+);base64,(.+)$/i.exec(base64.trim());
  if (match) {
    return { inferredMime: match[1], rawBase64: match[2] };
  }
  return { inferredMime: '', rawBase64: base64.trim() };
}

function extensionForMime(mimeType) {
  const lower = (mimeType || '').toLowerCase();
  if (lower.includes('wav')) return 'wav';
  if (lower.includes('ogg')) return 'ogg';
  if (lower.includes('mp4') || lower.includes('m4a')) return 'm4a';
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3';
  return 'webm';
}

async function transcribeSpeech({ audioBase64, mimeType, lang } = {}, deps = {}) {
  if (typeof audioBase64 !== 'string' || !audioBase64.trim()) {
    return {
      ok: false,
      status: 400,
      error: 'audioBase64 is required for speech transcription.',
      provider: getApiKey() ? 'sarvam' : 'browser-fallback',
      fallback: true,
    };
  }
  if (audioBase64.length > 8_000_000) {
    return {
      ok: false,
      status: 413,
      error: 'Audio payload too large (max ~6 MB).',
      provider: getApiKey() ? 'sarvam' : 'browser-fallback',
      fallback: true,
    };
  }

  const targetLang = mapLangToSarvam(lang);
  const apiKey = getApiKey();

  if (!apiKey) {
    return {
      ok: true,
      provider: 'browser-fallback',
      fallback: true,
      lang: targetLang,
    };
  }

  const fetchFn = deps.fetch || globalThis.fetch;
  if (typeof fetchFn !== 'function') {
    return {
      ok: false,
      status: 500,
      error: 'fetch is unavailable in this runtime.',
      provider: 'browser-fallback',
      fallback: true,
    };
  }

  const { inferredMime, rawBase64 } = stripDataUrlPrefix(audioBase64);
  const resolvedMime = (typeof mimeType === 'string' && mimeType.trim()) || inferredMime || 'audio/webm';
  const audioBuffer = Buffer.from(rawBase64, 'base64');
  if (!audioBuffer.length) {
    return {
      ok: false,
      status: 400,
      error: 'audioBase64 decoded to empty audio.',
      provider: 'sarvam',
      fallback: true,
    };
  }

  try {
    const form = new FormData();
    const blob = new Blob([audioBuffer], { type: resolvedMime });
    form.append('file', blob, `recording.${extensionForMime(resolvedMime)}`);
    form.append('model', SARVAM_STT_MODEL);
    form.append('language_code', targetLang);

    const response = await fetchFn(SARVAM_STT_URL, {
      method: 'POST',
      headers: {
        'api-subscription-key': apiKey,
      },
      body: form,
    });

    if (!response || !response.ok) {
      return {
        ok: false,
        status: response ? response.status : 502,
        error: 'Sarvam STT request failed.',
        provider: 'browser-fallback',
        fallback: true,
        lang: targetLang,
      };
    }

    const data = await response.json();
    const transcript = typeof data?.transcript === 'string' ? data.transcript.trim() : '';

    return {
      ok: true,
      provider: 'sarvam',
      fallback: false,
      model: SARVAM_STT_MODEL,
      lang: typeof data?.language_code === 'string' ? data.language_code : targetLang,
      transcript,
    };
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'Sarvam STT service unreachable.',
      provider: 'browser-fallback',
      fallback: true,
      lang: targetLang,
    };
  }
}

module.exports = {
  SARVAM_TTS_URL,
  SARVAM_STT_URL,
  SARVAM_TTS_MODEL,
  SARVAM_STT_MODEL,
  mapLangToSarvam,
  getVoiceStatus,
  synthesizeSpeech,
  transcribeSpeech,
};

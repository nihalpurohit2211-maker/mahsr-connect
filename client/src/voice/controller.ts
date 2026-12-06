import {
  VOICE_SPEECH_LANG,
  type SpeechLang,
  type VoiceControllerState,
  type VoiceErrorKind,
  type VoiceLang,
} from './types';

export interface SpeechRecognitionResultItemLike {
  transcript: string;
}

export interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionResultItemLike;
}

export interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

export interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

export interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

export interface SpeechSynthesisVoiceLike {
  lang: string;
  name: string;
  default?: boolean;
}

export interface SpeechSynthesisUtteranceLike {
  text: string;
  lang: string;
  rate: number;
  voice?: SpeechSynthesisVoiceLike | null;
  onend: (() => void) | null;
  onerror: ((event?: unknown) => void) | null;
}

export interface SpeechSynthesisLike {
  getVoices(): SpeechSynthesisVoiceLike[];
  speak(utterance: SpeechSynthesisUtteranceLike): void;
  cancel(): void;
}

export interface AudioElementLike {
  src: string;
  onended: (() => void) | null;
  onerror: ((event?: unknown) => void) | null;
  play(): Promise<void> | void;
  pause(): void;
}

export interface VoiceEngineInfo {
  sarvamConfigured: boolean;
  provider: 'sarvam' | 'browser-fallback';
  checked: boolean;
}

export interface VoiceSelectionResult {
  voice: SpeechSynthesisVoiceLike | null;
  targetLang: SpeechLang;
  fallbackUsed: boolean;
  availableForLang: boolean;
}

export function selectTtsVoice(
  voices: SpeechSynthesisVoiceLike[],
  lang: VoiceLang
): VoiceSelectionResult {
  const targetLang = VOICE_SPEECH_LANG[lang] ?? 'en-IN';
  const baseLang = targetLang.split('-')[0].toLowerCase();

  const exact = voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase());
  if (exact) {
    return { voice: exact, targetLang, fallbackUsed: false, availableForLang: true };
  }

  const base = voices.find((v) => v.lang.toLowerCase().startsWith(baseLang));
  if (base) {
    return { voice: base, targetLang, fallbackUsed: true, availableForLang: true };
  }

  const defaultVoice = voices.find((v) => v.default) ?? voices[0] ?? null;
  return {
    voice: defaultVoice,
    targetLang,
    fallbackUsed: true,
    availableForLang: false,
  };
}

export interface VoiceControllerDeps {
  createRecognition?: () => SpeechRecognitionLike | null;
  synthesis?: SpeechSynthesisLike | null;
  createUtterance?: (text: string) => SpeechSynthesisUtteranceLike;
  createAudio?: (src: string) => AudioElementLike | null;
  fetch?: typeof fetch;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimer?: (id: ReturnType<typeof setTimeout>) => void;
}

export interface VoiceControllerCallbacks {
  onStateChange?: (state: VoiceControllerState, detail?: { errorKind?: VoiceErrorKind; message?: string }) => void;
  onFinalTranscript?: (text: string, turnId: number) => void;
  onInterimTranscript?: (text: string) => void;
  onVoiceInfo?: (info: VoiceSelectionResult) => void;
  onEngineChange?: (info: VoiceEngineInfo) => void;
}

export interface VoiceControllerOptions {
  lang?: VoiceLang;
  continuous?: boolean;
  maxRetries?: number;
  retryDelayMs?: number;
  stopWaitTimeoutMs?: number;
  dedupeWindowMs?: number;
  rate?: number;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export class VoiceController {
  private state: VoiceControllerState = 'idle';
  private sessionId = 0;
  private turnId = 0;
  private recognition: SpeechRecognitionLike | null = null;
  private recognitionActive = false;
  private currentAudio: AudioElementLike | null = null;
  private audioFinishCleanup: (() => void) | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private mediaStream: MediaStream | null = null;
  private mediaRecorderActive = false;
  private discardNextRecording = false;
  private vadCleanup: (() => void) | null = null;

  private engineInfo: VoiceEngineInfo = {
    sarvamConfigured: false,
    provider: 'browser-fallback',
    checked: false,
  };
  private statusPromise: Promise<VoiceEngineInfo> | null = null;

  private retryCount = 0;
  private lastFinalText = '';
  private lastFinalAt = 0;
  private pendingStopResolvers: Array<() => void> = [];
  private timers = new Set<ReturnType<typeof setTimeout>>();

  private lang: VoiceLang;
  private continuous: boolean;
  private maxRetries: number;
  private retryDelayMs: number;
  private stopWaitTimeoutMs: number;
  private dedupeWindowMs: number;
  private rate: number;

  private deps: Required<Omit<VoiceControllerDeps, 'fetch'>> & { fetch: typeof fetch | null };
  private callbacks: VoiceControllerCallbacks;

  constructor(
    deps: VoiceControllerDeps = {},
    callbacks: VoiceControllerCallbacks = {},
    options: VoiceControllerOptions = {}
  ) {
    this.lang = options.lang ?? 'en';
    this.continuous = options.continuous ?? true;
    this.maxRetries = options.maxRetries ?? 2;
    this.retryDelayMs = options.retryDelayMs ?? 200;
    this.stopWaitTimeoutMs = options.stopWaitTimeoutMs ?? 400;
    this.dedupeWindowMs = options.dedupeWindowMs ?? 1500;
    this.rate = options.rate ?? 0.96;

    const browserFetch =
      deps.fetch ??
      (typeof window !== 'undefined' && typeof globalThis.fetch === 'function'
        ? globalThis.fetch.bind(globalThis)
        : null);

    this.deps = {
      createRecognition:
        deps.createRecognition ??
        (() => {
          if (typeof window === 'undefined') return null;
          const w = window as unknown as Record<string, new () => SpeechRecognitionLike>;
          const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
          return Ctor ? new Ctor() : null;
        }),
      synthesis:
        deps.synthesis !== undefined
          ? deps.synthesis
          : typeof window !== 'undefined' && 'speechSynthesis' in window
            ? (window.speechSynthesis as unknown as SpeechSynthesisLike)
            : null,
      createUtterance:
        deps.createUtterance ??
        ((text: string) => {
          const UtteranceCtor = (globalThis as unknown as {
            SpeechSynthesisUtterance?: new (t: string) => SpeechSynthesisUtteranceLike;
          }).SpeechSynthesisUtterance;
          if (UtteranceCtor) {
            return new UtteranceCtor(text);
          }
          return { text, lang: 'en-IN', rate: 1, voice: null, onend: null, onerror: null };
        }),
      createAudio:
        deps.createAudio ??
        ((src: string) => {
          if (typeof Audio === 'undefined') return null;
          return new Audio(src) as unknown as AudioElementLike;
        }),
      fetch: browserFetch,
      now: deps.now ?? (() => Date.now()),
      setTimer: deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms)),
      clearTimer: deps.clearTimer ?? ((id) => clearTimeout(id)),
    };

    this.callbacks = callbacks;

    if (this.deps.fetch) {
      void this.ensureVoiceStatus();
    }
  }

  getState(): VoiceControllerState {
    return this.state;
  }

  getSessionId(): number {
    return this.sessionId;
  }

  getTurnId(): number {
    return this.turnId;
  }

  getRetryCount(): number {
    return this.retryCount;
  }

  getEngineInfo(): VoiceEngineInfo {
    return this.engineInfo;
  }

  setLang(lang: VoiceLang): void {
    this.lang = lang;
  }

  setContinuous(continuous: boolean): void {
    this.continuous = continuous;
  }

  async ensureVoiceStatus(): Promise<VoiceEngineInfo> {
    if (this.engineInfo.checked) return this.engineInfo;
    if (this.statusPromise) return this.statusPromise;

    if (!this.deps.fetch) {
      this.engineInfo = {
        sarvamConfigured: false,
        provider: 'browser-fallback',
        checked: true,
      };
      return this.engineInfo;
    }

    this.statusPromise = this.deps
      .fetch('/api/voice/status')
      .then(async (res) => {
        if (!res.ok) throw new Error('status error');
        const data = (await res.json()) as { sarvamConfigured?: boolean; provider?: string };
        const configured = Boolean(data?.sarvamConfigured);
        this.engineInfo = {
          sarvamConfigured: configured,
          provider: configured ? 'sarvam' : 'browser-fallback',
          checked: true,
        };
      })
      .catch(() => {
        this.engineInfo = {
          sarvamConfigured: false,
          provider: 'browser-fallback',
          checked: true,
        };
      })
      .finally(() => {
        this.callbacks.onEngineChange?.(this.engineInfo);
      })
      .then(() => this.engineInfo);

    return this.statusPromise;
  }

  private setState(
    next: VoiceControllerState,
    detail?: { errorKind?: VoiceErrorKind; message?: string }
  ): void {
    this.state = next;
    this.callbacks.onStateChange?.(next, detail);
  }

  private scheduleTimer(fn: () => void, ms: number): ReturnType<typeof setTimeout> {
    const id = this.deps.setTimer(() => {
      this.timers.delete(id);
      fn();
    }, ms);
    this.timers.add(id);
    return id;
  }

  private clearAllTimers(): void {
    for (const id of this.timers) {
      this.deps.clearTimer(id);
    }
    this.timers.clear();
  }

  private flushStopResolvers(): void {
    const resolvers = this.pendingStopResolvers.splice(0);
    for (const resolve of resolvers) {
      resolve();
    }
  }

  private stopCurrentAudio(): void {
    if (this.audioFinishCleanup) {
      const cleanup = this.audioFinishCleanup;
      this.audioFinishCleanup = null;
      cleanup();
    }
    if (this.currentAudio) {
      try {
        this.currentAudio.onended = null;
        this.currentAudio.onerror = null;
        this.currentAudio.pause();
        this.currentAudio.src = '';
      } catch {
        // ignore
      }
      this.currentAudio = null;
    }
  }

  private cleanupMediaStream(): void {
    if (this.vadCleanup) {
      try {
        this.vadCleanup();
      } catch {
        // ignore
      }
      this.vadCleanup = null;
    }
    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      this.mediaStream = null;
    }
  }

  private abortMediaRecorder(): void {
    this.discardNextRecording = true;
    if (this.mediaRecorder && this.mediaRecorderActive) {
      try {
        if (this.mediaRecorder.state !== 'inactive') {
          this.mediaRecorder.stop();
        }
      } catch {
        // ignore
      }
    }
    this.mediaRecorderActive = false;
    this.mediaRecorder = null;
    this.cleanupMediaStream();
  }

  private stopRecognitionAndWait(): Promise<void> {
    const recRunning = Boolean(this.recognition && this.recognitionActive);
    const recObj = this.mediaRecorder;
    const mrRunning = Boolean(recObj && this.mediaRecorderActive && recObj.state !== 'inactive');

    if (!recRunning && !mrRunning) {
      this.recognitionActive = false;
      this.recognition = null;
      this.abortMediaRecorder();
      return Promise.resolve();
    }

    return new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        this.recognitionActive = false;
        this.recognition = null;
        this.mediaRecorderActive = false;
        this.mediaRecorder = null;
        this.cleanupMediaStream();
        resolve();
      };

      this.pendingStopResolvers.push(done);
      this.scheduleTimer(done, this.stopWaitTimeoutMs);

      if (recRunning && this.recognition) {
        try {
          this.recognition.stop();
        } catch {
          try {
            this.recognition.abort();
          } catch {
            done();
          }
        }
      }

      if (mrRunning && recObj) {
        this.discardNextRecording = true;
        try {
          recObj.stop();
        } catch {
          done();
        }
      }
    });
  }

  private emitFinalText(cleanedFinal: string, myTurn: number): boolean {
    if (!cleanedFinal) return false;
    const now = this.deps.now();
    const normalized = cleanedFinal.toLowerCase();
    if (
      normalized === this.lastFinalText &&
      now - this.lastFinalAt < this.dedupeWindowMs
    ) {
      return false;
    }
    this.lastFinalText = normalized;
    this.lastFinalAt = now;
    this.retryCount = 0;
    this.setState('processing');
    this.callbacks.onFinalTranscript?.(cleanedFinal, myTurn);
    return true;
  }

  async startListening(): Promise<void> {
    this.retryCount = 0;

    const mySession = ++this.sessionId;
    const myTurn = ++this.turnId;
    this.clearAllTimers();

    this.stopCurrentAudio();
    if (this.deps.synthesis) {
      try {
        this.deps.synthesis.cancel();
      } catch {
        // ignore
      }
    }

    await this.stopRecognitionAndWait();
    if (mySession !== this.sessionId || myTurn !== this.turnId) return;

    this.setState('permission');
    if (this.deps.fetch && !this.engineInfo.checked) {
      await this.ensureVoiceStatus();
      if (mySession !== this.sessionId || myTurn !== this.turnId) return;
    }

    this.startListeningInternal(mySession, myTurn);
  }

  private canUseMediaRecorder(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof MediaRecorder !== 'undefined' &&
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      Boolean(this.deps.fetch)
    );
  }

  private startListeningInternal(mySession: number, myTurn: number): void {
    if (mySession !== this.sessionId || myTurn !== this.turnId) return;
    if (this.state === 'speaking' || this.state === 'paused' || this.state === 'stopped') return;

    const shouldPreferSarvamStt =
      this.engineInfo.sarvamConfigured && this.canUseMediaRecorder();

    if (shouldPreferSarvamStt) {
      void this.startMediaRecorderInternal(mySession, myTurn);
      return;
    }

    this.startRecognitionInternal(mySession, myTurn);
  }

  private isBlockedState(): boolean {
    return this.state === 'speaking' || this.state === 'paused' || this.state === 'stopped';
  }

  private async startMediaRecorderInternal(mySession: number, myTurn: number): Promise<void> {
    if (mySession !== this.sessionId || myTurn !== this.turnId) return;
    if (this.isBlockedState()) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      if (mySession !== this.sessionId || myTurn !== this.turnId || this.isBlockedState()) {
        for (const t of stream.getTracks()) t.stop();
        return;
      }

      this.mediaStream = stream;
      const mimeType =
        typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported('audio/webm')
            ? 'audio/webm'
            : '';

      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      this.mediaRecorder = recorder;
      this.mediaRecorderActive = true;
      this.discardNextRecording = false;
      this.setState('listening');

      // Silence / speech-end VAD using AudioContext if available, with max-utterance cap
      const maxRecordTimer = this.scheduleTimer(() => {
        if (this.mediaRecorder === recorder && recorder.state !== 'inactive') {
          try {
            recorder.stop();
          } catch {
            // ignore
          }
        }
      }, 10000);

      let audioCtx: AudioContext | null = null;
      let rafId = 0;
      const AudioCtxCtor =
        typeof window !== 'undefined'
          ? (window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
          : undefined;

      if (AudioCtxCtor) {
        try {
          audioCtx = new AudioCtxCtor();
          const source = audioCtx.createMediaStreamSource(stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 512;
          source.connect(analyser);
          const data = new Uint8Array(analyser.fftSize);

          let heardSpeech = false;
          let silenceStart = 0;
          const startedAt = this.deps.now();

          const checkLevel = () => {
            if (this.mediaRecorder !== recorder || recorder.state === 'inactive') return;
            analyser.getByteTimeDomainData(data);
            let sumSq = 0;
            for (let i = 0; i < data.length; i += 1) {
              const v = (data[i] - 128) / 128;
              sumSq += v * v;
            }
            const rms = Math.sqrt(sumSq / data.length);
            const now = this.deps.now();
            if (rms > 0.025) {
              heardSpeech = true;
              silenceStart = 0;
            } else if (heardSpeech) {
              if (!silenceStart) silenceStart = now;
              if (now - silenceStart > 1100) {
                try {
                  recorder.stop();
                } catch {
                  // ignore
                }
                return;
              }
            } else if (now - startedAt > 6500) {
              // No speech detected after 6.5s
              try {
                recorder.stop();
              } catch {
                // ignore
              }
              return;
            }
            rafId = requestAnimationFrame(checkLevel);
          };
          rafId = requestAnimationFrame(checkLevel);
        } catch {
          // ignore AudioContext errors, rely on maxRecordTimer
        }
      }

      this.vadCleanup = () => {
        this.deps.clearTimer(maxRecordTimer);
        this.timers.delete(maxRecordTimer);
        if (rafId) cancelAnimationFrame(rafId);
        if (audioCtx) {
          void audioCtx.close().catch(() => {});
          audioCtx = null;
        }
      };

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onerror = () => {
        const wasStopping = this.pendingStopResolvers.length > 0;
        this.mediaRecorderActive = false;
        this.mediaRecorder = null;
        this.cleanupMediaStream();
        this.flushStopResolvers();
        if (wasStopping || mySession !== this.sessionId || myTurn !== this.turnId) return;
        this.startRecognitionInternal(mySession, myTurn);
      };

      recorder.onstop = async () => {
        const wasStopping = this.pendingStopResolvers.length > 0;
        const discarded = this.discardNextRecording;
        this.mediaRecorderActive = false;
        this.mediaRecorder = null;
        this.cleanupMediaStream();
        this.flushStopResolvers();

        if (wasStopping || discarded || mySession !== this.sessionId || myTurn !== this.turnId) {
          return;
        }
        if (this.state === 'speaking' || this.state === 'paused' || this.state === 'stopped') {
          return;
        }

        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (!blob.size || !this.deps.fetch) {
          if (this.continuous) {
            const nextTurn = ++this.turnId;
            this.scheduleTimer(() => this.startListeningInternal(mySession, nextTurn), this.retryDelayMs);
          } else {
            this.setState('idle');
          }
          return;
        }

        this.setState('processing');
        this.callbacks.onInterimTranscript?.('Transcribing with Sarvam AI…');
        try {
          const buf = await blob.arrayBuffer();
          if (mySession !== this.sessionId || myTurn !== this.turnId) return;
          const audioBase64 = arrayBufferToBase64(buf);
          const res = await this.deps.fetch('/api/voice/stt', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64,
              mimeType: blob.type || 'audio/webm',
              lang: this.lang,
            }),
          });
          if (mySession !== this.sessionId || myTurn !== this.turnId) return;
          const data = (await res.json()) as {
            ok?: boolean;
            fallback?: boolean;
            transcript?: string;
          };

          if (!res.ok || data.fallback) {
            // Seamless fallback to browser SpeechRecognition if Sarvam STT failed
            this.callbacks.onInterimTranscript?.('');
            this.startRecognitionInternal(mySession, myTurn);
            return;
          }

          this.callbacks.onInterimTranscript?.('');
          const text = (data.transcript || '').trim();
          if (text) {
            this.emitFinalText(text, myTurn);
          } else if (this.continuous && this.state === 'processing') {
            if (this.retryCount < this.maxRetries) {
              this.retryCount += 1;
              const nextTurn = ++this.turnId;
              this.scheduleTimer(() => this.startListeningInternal(mySession, nextTurn), this.retryDelayMs);
            } else {
              this.setState('recoverable_error', {
                errorKind: 'no-speech',
                message: 'No speech detected. Tap Start or type instead.',
              });
            }
          } else {
            this.setState('idle');
          }
        } catch {
          if (mySession !== this.sessionId || myTurn !== this.turnId) return;
          this.callbacks.onInterimTranscript?.('');
          this.startRecognitionInternal(mySession, myTurn);
        }
      };

      recorder.start();
    } catch (err) {
      if (mySession !== this.sessionId || myTurn !== this.turnId) return;
      const errName = (err as { name?: string })?.name || '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        this.setState('recoverable_error', {
          errorKind: 'permission-denied',
          message: 'Microphone permission denied. Allow access or type instead.',
        });
        return;
      }
      if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        this.setState('recoverable_error', {
          errorKind: 'audio-capture',
          message: 'No microphone found. Type instead.',
        });
        return;
      }
      // Fallback to browser SpeechRecognition
      this.startRecognitionInternal(mySession, myTurn);
    }
  }

  private startRecognitionInternal(mySession: number, myTurn: number): void {
    if (mySession !== this.sessionId || myTurn !== this.turnId) return;
    if (this.state === 'speaking' || this.state === 'paused' || this.state === 'stopped') return;

    const rec = this.deps.createRecognition();
    if (!rec) {
      this.setState('recoverable_error', {
        errorKind: 'unsupported',
        message: 'Speech recognition is not supported in this browser. Type instead.',
      });
      return;
    }

    rec.lang = VOICE_SPEECH_LANG[this.lang] ?? 'en-IN';
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      if (mySession !== this.sessionId || myTurn !== this.turnId) return;
      if (this.state === 'speaking' || this.state === 'paused' || this.state === 'stopped') return;
      this.recognitionActive = true;
      this.setState('listening');
    };

    rec.onresult = (event: SpeechRecognitionEventLike) => {
      if (mySession !== this.sessionId || myTurn !== this.turnId) return;
      // Never recognize while assistant is speaking (no self-hearing)
      if (this.state === 'speaking' || this.state === 'paused' || this.state === 'stopped') return;

      let interim = '';
      let finalText = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const transcript = res?.[0]?.transcript ?? '';
        if (res?.isFinal) finalText += transcript;
        else interim += transcript;
      }

      if (interim.trim()) {
        this.callbacks.onInterimTranscript?.(interim.trim());
      }

      const cleanedFinal = finalText.trim();
      if (cleanedFinal) {
        this.emitFinalText(cleanedFinal, myTurn);
      }
    };

    rec.onerror = (event: SpeechRecognitionErrorEventLike) => {
      if (mySession !== this.sessionId || myTurn !== this.turnId) {
        this.flushStopResolvers();
        return;
      }
      this.recognitionActive = false;
      this.recognition = null;
      this.flushStopResolvers();

      const err = event?.error ?? 'unknown';
      if (err === 'aborted') {
        return;
      }
      if (err === 'not-allowed' || err === 'service-not-allowed') {
        this.setState('recoverable_error', {
          errorKind: 'permission-denied',
          message: 'Microphone permission denied. Allow access or type instead.',
        });
        return;
      }
      if (err === 'audio-capture') {
        this.setState('recoverable_error', {
          errorKind: 'audio-capture',
          message: 'No microphone found. Type instead.',
        });
        return;
      }
      if (err === 'no-speech' || err === 'network') {
        const errorKind: VoiceErrorKind = err === 'no-speech' ? 'no-speech' : 'network';
        if (this.retryCount < this.maxRetries && this.continuous) {
          this.retryCount += 1;
          const retryTurn = ++this.turnId;
          this.scheduleTimer(() => {
            if (mySession !== this.sessionId || retryTurn !== this.turnId) return;
            this.startRecognitionInternal(mySession, retryTurn);
          }, this.retryDelayMs);
          return;
        }
        this.setState('recoverable_error', {
          errorKind,
          message:
            err === 'no-speech'
              ? 'No speech detected. Tap Start or type instead.'
              : 'Network error during speech recognition. Check connection or type instead.',
        });
        return;
      }

      this.setState('recoverable_error', {
        errorKind: 'unknown',
        message: 'Speech recognition stopped unexpectedly. Type instead.',
      });
    };

    rec.onend = () => {
      const wasStoppingForTts = this.pendingStopResolvers.length > 0;
      this.recognitionActive = false;
      this.recognition = null;
      this.flushStopResolvers();

      if (mySession !== this.sessionId || myTurn !== this.turnId) return;
      if (wasStoppingForTts) return;

      if (this.state === 'listening' && this.continuous) {
        const nextTurn = ++this.turnId;
        this.scheduleTimer(() => {
          if (mySession !== this.sessionId || nextTurn !== this.turnId) return;
          this.startRecognitionInternal(mySession, nextTurn);
        }, this.retryDelayMs);
      } else if (this.state === 'listening') {
        this.setState('idle');
      }
    };

    this.recognition = rec;
    try {
      rec.start();
    } catch {
      this.recognitionActive = false;
      this.recognition = null;
      this.setState('recoverable_error', {
        errorKind: 'unknown',
        message: 'Could not start microphone. Type instead.',
      });
    }
  }

  private async trySpeakSarvam(text: string, mySession: number, myTurn: number): Promise<boolean> {
    if (!this.deps.fetch || !this.engineInfo.sarvamConfigured) return false;

    try {
      const res = await this.deps.fetch('/api/voice/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, lang: this.lang }),
      });
      if (mySession !== this.sessionId || myTurn !== this.turnId) return true;
      if (!res.ok) return false;

      const data = (await res.json()) as {
        fallback?: boolean;
        audioBase64?: string;
        mimeType?: string;
      };
      if (data.fallback || !data.audioBase64) return false;

      const src = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
      const audio = this.deps.createAudio(src);
      if (!audio) return false;

      this.currentAudio = audio;
      const played = await new Promise<boolean>((resolve) => {
        let settled = false;
        const finish = (ok: boolean) => {
          if (settled) return;
          settled = true;
          this.audioFinishCleanup = null;
          if (this.currentAudio === audio) {
            this.currentAudio = null;
          }
          resolve(ok);
        };

        this.audioFinishCleanup = () => finish(true);
        audio.onended = () => finish(true);
        audio.onerror = () => finish(false);

        try {
          const playResult = audio.play();
          if (playResult && typeof (playResult as Promise<void>).catch === 'function') {
            (playResult as Promise<void>).catch(() => finish(false));
          }
        } catch {
          finish(false);
        }
      });

      return played;
    } catch {
      return false;
    }
  }

  async speak(text: string, options: { resumeListening?: boolean } = {}): Promise<void> {
    const mySession = this.sessionId;
    const myTurn = ++this.turnId;
    const shouldResume = options.resumeListening ?? this.continuous;

    // 1. Stop recognition/recorder BEFORE TTS and wait for actual onend/onerror/onstop
    await this.stopRecognitionAndWait();
    if (mySession !== this.sessionId || myTurn !== this.turnId) return;

    this.setState('speaking');
    this.stopCurrentAudio();

    if (this.deps.fetch && !this.engineInfo.checked) {
      await this.ensureVoiceStatus();
      if (mySession !== this.sessionId || myTurn !== this.turnId) return;
    }

    const finishSpeakingTurn = () => {
      if (mySession !== this.sessionId || myTurn !== this.turnId) return;
      if (shouldResume && this.state === 'speaking') {
        const nextTurn = ++this.turnId;
        this.setState('permission');
        this.startListeningInternal(mySession, nextTurn);
      } else if (this.state === 'speaking') {
        this.setState('idle');
      }
    };

    if (this.engineInfo.sarvamConfigured) {
      const sarvamOk = await this.trySpeakSarvam(text, mySession, myTurn);
      if (mySession !== this.sessionId || myTurn !== this.turnId) return;
      if (sarvamOk) {
        finishSpeakingTurn();
        return;
      }
    }

    const synth = this.deps.synthesis;
    if (!synth) {
      finishSpeakingTurn();
      return;
    }

    try {
      synth.cancel();
    } catch {
      // ignore
    }

    const voices = synth.getVoices ? synth.getVoices() : [];
    const voiceInfo = selectTtsVoice(voices, this.lang);
    this.callbacks.onVoiceInfo?.(voiceInfo);

    await new Promise<void>((resolve) => {
      const utterance = this.deps.createUtterance(text);
      utterance.lang = voiceInfo.targetLang;
      utterance.rate = this.rate;
      if (voiceInfo.voice) utterance.voice = voiceInfo.voice;

      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        finishSpeakingTurn();
        resolve();
      };

      utterance.onend = finish;
      utterance.onerror = finish;

      try {
        synth.speak(utterance);
      } catch {
        finish();
      }
    });
  }

  pause(): void {
    this.turnId += 1;
    this.clearAllTimers();
    try {
      this.recognition?.abort();
    } catch {
      // ignore
    }
    this.recognitionActive = false;
    this.recognition = null;
    this.abortMediaRecorder();
    this.flushStopResolvers();
    this.stopCurrentAudio();
    try {
      this.deps.synthesis?.cancel();
    } catch {
      // ignore
    }
    this.setState('paused');
  }

  async resume(): Promise<void> {
    if (this.state !== 'paused') return;
    await this.startListening();
  }

  stop(): void {
    this.sessionId += 1;
    this.turnId += 1;
    this.clearAllTimers();
    this.retryCount = 0;
    try {
      this.recognition?.abort();
    } catch {
      // ignore
    }
    this.recognitionActive = false;
    this.recognition = null;
    this.abortMediaRecorder();
    this.flushStopResolvers();
    this.stopCurrentAudio();
    try {
      this.deps.synthesis?.cancel();
    } catch {
      // ignore
    }
    this.setState('stopped');
  }

  destroy(): void {
    this.stop();
  }
}

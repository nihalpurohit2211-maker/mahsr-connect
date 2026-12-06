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
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimer?: (id: ReturnType<typeof setTimeout>) => void;
}

export interface VoiceControllerCallbacks {
  onStateChange?: (state: VoiceControllerState, detail?: { errorKind?: VoiceErrorKind; message?: string }) => void;
  onFinalTranscript?: (text: string, turnId: number) => void;
  onInterimTranscript?: (text: string) => void;
  onVoiceInfo?: (info: VoiceSelectionResult) => void;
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

export class VoiceController {
  private state: VoiceControllerState = 'idle';
  private sessionId = 0;
  private turnId = 0;
  private recognition: SpeechRecognitionLike | null = null;
  private recognitionActive = false;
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

  private deps: Required<VoiceControllerDeps>;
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
      now: deps.now ?? (() => Date.now()),
      setTimer: deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms)),
      clearTimer: deps.clearTimer ?? ((id) => clearTimeout(id)),
    };

    this.callbacks = callbacks;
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

  setLang(lang: VoiceLang): void {
    this.lang = lang;
  }

  setContinuous(continuous: boolean): void {
    this.continuous = continuous;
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

  private stopRecognitionAndWait(): Promise<void> {
    if (!this.recognition || !this.recognitionActive) {
      this.recognitionActive = false;
      this.recognition = null;
      return Promise.resolve();
    }

    return new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        this.recognitionActive = false;
        this.recognition = null;
        resolve();
      };

      this.pendingStopResolvers.push(done);
      this.scheduleTimer(done, this.stopWaitTimeoutMs);

      try {
        this.recognition?.stop();
      } catch {
        try {
          this.recognition?.abort();
        } catch {
          done();
        }
      }
    });
  }

  async startListening(): Promise<void> {
    this.retryCount = 0;

    const mySession = ++this.sessionId;
    const myTurn = ++this.turnId;
    this.clearAllTimers();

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
    this.startRecognitionInternal(mySession, myTurn);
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
        const now = this.deps.now();
        const normalized = cleanedFinal.toLowerCase();
        if (
          normalized === this.lastFinalText &&
          now - this.lastFinalAt < this.dedupeWindowMs
        ) {
          return;
        }
        this.lastFinalText = normalized;
        this.lastFinalAt = now;
        this.retryCount = 0;
        this.setState('processing');
        this.callbacks.onFinalTranscript?.(cleanedFinal, myTurn);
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

  async speak(text: string, options: { resumeListening?: boolean } = {}): Promise<void> {
    const mySession = this.sessionId;
    const myTurn = ++this.turnId;
    const shouldResume = options.resumeListening ?? this.continuous;

    // 1. Stop recognition BEFORE TTS and wait for actual onend/onerror
    await this.stopRecognitionAndWait();
    if (mySession !== this.sessionId || myTurn !== this.turnId) return;

    this.setState('speaking');

    const synth = this.deps.synthesis;
    if (!synth) {
      if (shouldResume && this.state === 'speaking') {
        const nextTurn = ++this.turnId;
        this.setState('permission');
        this.startRecognitionInternal(mySession, nextTurn);
      } else if (this.state === 'speaking') {
        this.setState('idle');
      }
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
        if (mySession !== this.sessionId || myTurn !== this.turnId) {
          resolve();
          return;
        }
        if (shouldResume && this.state === 'speaking') {
          const nextTurn = ++this.turnId;
          this.setState('permission');
          this.startRecognitionInternal(mySession, nextTurn);
        } else if (this.state === 'speaking') {
          this.setState('idle');
        }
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
    this.flushStopResolvers();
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
    this.flushStopResolvers();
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

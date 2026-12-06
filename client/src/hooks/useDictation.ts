import { useCallback, useEffect, useRef, useState } from 'react';

export type DictationStatus = 'idle' | 'listening' | 'paused' | 'unsupported' | 'denied' | 'error';

export interface DictationOptions {
  lang?: string;
  onFinal?: (text: string) => void;
  onInterim?: (text: string) => void;
  continuous?: boolean;
  maxRetries?: number;
  retryDelayMs?: number;
  dedupeMs?: number;
  isSpeaking?: boolean;
}

function getRecognitionCtor(): any {
  if (typeof window === 'undefined') return undefined;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition;
}

export function useDictation({
  lang = 'en-IN',
  onFinal,
  onInterim,
  continuous = false,
  maxRetries = 2,
  retryDelayMs = 250,
  dedupeMs = 1200,
  isSpeaking = false,
}: DictationOptions = {}) {
  const supported = Boolean(getRecognitionCtor());
  const [status, setStatus] = useState<DictationStatus>(supported ? 'idle' : 'unsupported');
  const [message, setMessage] = useState(
    supported ? '' : 'Voice dictation is not supported in this browser. Type instead.'
  );

  const recognitionRef = useRef<any>(null);
  const finalRef = useRef(onFinal);
  const interimRef = useRef(onInterim);
  finalRef.current = onFinal;
  interimRef.current = onInterim;

  const wantActiveRef = useRef(false);
  const isSpeakingRef = useRef(isSpeaking);
  isSpeakingRef.current = isSpeaking;
  const sessionTokenRef = useRef(0);
  const retryCountRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastFinalRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });

  const clearRetryTimer = useCallback(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const abort = useCallback(() => {
    wantActiveRef.current = false;
    sessionTokenRef.current += 1;
    clearRetryTimer();
    try {
      recognitionRef.current?.abort?.();
    } catch {
      // ignore abort races
    }
    recognitionRef.current = null;
    setStatus((prev) => (prev === 'unsupported' ? prev : 'idle'));
  }, [clearRetryTimer]);

  const stop = useCallback(() => {
    wantActiveRef.current = false;
    sessionTokenRef.current += 1;
    clearRetryTimer();
    try {
      recognitionRef.current?.stop?.();
    } catch {
      // ignore stop races
    }
  }, [clearRetryTimer]);

  const startInternal = useCallback(
    (token: number) => {
      if (token !== sessionTokenRef.current) return;
      if (recognitionRef.current) return;
      if (isSpeakingRef.current) {
        setStatus('paused');
        return;
      }

      const Ctor = getRecognitionCtor();
      if (!Ctor) {
        wantActiveRef.current = false;
        setStatus('unsupported');
        setMessage('Voice dictation is not supported in this browser. Type instead.');
        return;
      }

      let recognition: any;
      try {
        recognition = new Ctor();
      } catch {
        wantActiveRef.current = false;
        setStatus('error');
        setMessage('Voice dictation could not start. Type instead.');
        return;
      }

      recognition.lang = lang;
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        if (token !== sessionTokenRef.current || isSpeakingRef.current) {
          try {
            recognition.abort();
          } catch {
            // ignore
          }
          return;
        }
        setStatus('listening');
        setMessage('Listening… speak now, then pause to finish.');
      };

      recognition.onresult = (event: any) => {
        if (token !== sessionTokenRef.current || isSpeakingRef.current) return;
        let interim = '';
        let finalText = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const transcript = result[0]?.transcript || '';
          if (result.isFinal) finalText += transcript;
          else interim += transcript;
        }
        if (interim.trim()) interimRef.current?.(interim.trim());
        const cleanedFinal = finalText.trim();
        if (cleanedFinal) {
          const now = Date.now();
          const norm = cleanedFinal.toLowerCase();
          if (norm === lastFinalRef.current.text && now - lastFinalRef.current.at < dedupeMs) {
            return;
          }
          lastFinalRef.current = { text: norm, at: now };
          retryCountRef.current = 0;
          finalRef.current?.(cleanedFinal);
        }
      };

      recognition.onerror = (event: any) => {
        if (token !== sessionTokenRef.current) return;
        recognitionRef.current = null;
        const error = event?.error;
        if (error === 'not-allowed' || error === 'service-not-allowed') {
          wantActiveRef.current = false;
          setStatus('denied');
          setMessage(
            'Microphone permission was denied. Allow microphone access in your browser settings, or type instead.'
          );
        } else if (error === 'audio-capture') {
          wantActiveRef.current = false;
          setStatus('error');
          setMessage('No microphone was found. Type instead.');
        } else if (error === 'aborted') {
          setStatus(wantActiveRef.current && isSpeakingRef.current ? 'paused' : 'idle');
        } else if (error === 'no-speech' || error === 'network') {
          if (continuous && wantActiveRef.current && retryCountRef.current < maxRetries) {
            retryCountRef.current += 1;
            clearRetryTimer();
            retryTimerRef.current = setTimeout(() => {
              if (wantActiveRef.current && !isSpeakingRef.current) {
                startInternal(token);
              }
            }, retryDelayMs);
            return;
          }
          wantActiveRef.current = false;
          setStatus('error');
          setMessage(
            error === 'no-speech'
              ? 'No speech was detected. Check your microphone and try again, or type instead.'
              : 'Speech recognition needs a network connection. Check your connection, or type instead.'
          );
        } else {
          wantActiveRef.current = false;
          setStatus('error');
          setMessage('Voice dictation stopped unexpectedly. Try again, or type instead.');
        }
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        if (token !== sessionTokenRef.current) return;
        if (continuous && wantActiveRef.current && !isSpeakingRef.current) {
          clearRetryTimer();
          retryTimerRef.current = setTimeout(() => {
            if (wantActiveRef.current && !isSpeakingRef.current) {
              startInternal(token);
            }
          }, retryDelayMs);
          return;
        }
        setStatus((prev) => (prev === 'listening' ? (isSpeakingRef.current && wantActiveRef.current ? 'paused' : 'idle') : prev));
        setMessage((prev) =>
          prev === 'Listening… speak now, then pause to finish.' ? '' : prev
        );
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch {
        recognitionRef.current = null;
        wantActiveRef.current = false;
        setStatus('error');
        setMessage('Voice dictation could not start. Try again, or type instead.');
      }
    },
    [clearRetryTimer, continuous, dedupeMs, lang, maxRetries, retryDelayMs]
  );

  const start = useCallback(() => {
    if (recognitionRef.current) return;
    wantActiveRef.current = true;
    retryCountRef.current = 0;
    const token = ++sessionTokenRef.current;
    startInternal(token);
  }, [startInternal]);

  // Coordinate with TTS: abort active mic when speaking starts; resume if continuous session active
  useEffect(() => {
    if (isSpeaking) {
      clearRetryTimer();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }
      if (wantActiveRef.current) {
        setStatus('paused');
      }
    } else if (continuous && wantActiveRef.current && !recognitionRef.current) {
      const token = ++sessionTokenRef.current;
      startInternal(token);
    }
  }, [clearRetryTimer, continuous, isSpeaking, startInternal]);

  useEffect(() => {
    return () => {
      wantActiveRef.current = false;
      sessionTokenRef.current += 1;
      clearRetryTimer();
      try {
        recognitionRef.current?.abort?.();
      } catch {
        // ignore teardown races
      }
      recognitionRef.current = null;
    };
  }, [clearRetryTimer]);

  return {
    supported,
    status,
    message,
    listening: status === 'listening',
    start,
    stop,
    abort,
  };
}

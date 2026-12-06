import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { api, apiUrl } from '../services/api';
import { useDictation } from '../hooks/useDictation';
import Icon from '../components/Icon';
import {
  VoiceController,
  selectTtsVoice,
  type VoiceEngineInfo,
  type VoiceSelectionResult,
} from '../voice/controller';
import { parseUtterance, STATION_NAMES } from '../voice/nlu';
import { createInitialVoiceState, voiceReducer } from '../voice/reducer';
import type {
  BookingStage,
  GlobalIntent,
  NavigateTarget,
  VoiceControllerState,
  VoiceJourneyOption,
  VoiceLang,
} from '../voice/types';
import {
  loadStopPlaces,
  saveBookingStops,
  saveStopPlaces,
  subtractMinutes,
} from '../utils/pickup';
import { setBookingOwner } from '../utils/account';
import type { JourneyOption, SeatsResponse } from '../types/api';
import './guided.css';

const STAGE_STEPS: Array<{ id: BookingStage; label: string }> = [
  { id: 'route', label: 'Route' },
  { id: 'date', label: 'Date' },
  { id: 'party', label: 'Passengers' },
  { id: 'class', label: 'Class' },
  { id: 'options', label: 'Options' },
  { id: 'seats', label: 'Seats' },
  { id: 'stops', label: 'First/Last Mile' },
  { id: 'review', label: 'Confirm' },
  { id: 'booked', label: 'Booked' },
];

const LANG_OPTIONS: Array<{ code: VoiceLang; label: string; speech: string }> = [
  { code: 'en', label: 'English (EN)', speech: 'en-IN' },
  { code: 'hi', label: 'हिन्दी (HI)', speech: 'hi-IN' },
  { code: 'mr', label: 'मराठी (MR)', speech: 'mr-IN' },
  { code: 'gu', label: 'ગુજરાતી (GU)', speech: 'gu-IN' },
];

interface TranscriptEntry {
  id: number;
  role: 'guide' | 'you' | 'system';
  text: string;
}

interface StoredSeat {
  legIndex: number;
  serviceId: string;
  from: string;
  to: string;
  dep: string;
  arr: string;
  coach: string;
  seat: string;
  classId: string;
  segments: number[];
  fare?: number;
}

interface SeatPlan {
  legIndex: number;
  serviceId: string;
  from: string;
  to: string;
  dep: string;
  arr: string;
  picks: StoredSeat[];
}

function toVoiceLang(lang: string): VoiceLang {
  if (lang === 'hi' || lang === 'mr' || lang === 'gu') return lang;
  return 'en';
}

function candidateSeatBlocks(
  availability: SeatsResponse['availability'],
  party: number,
  defaultSeat: string
): string[][] {
  const blocks: string[][] = [];
  for (const coach of availability || []) {
    const seats = Array.isArray(coach.seats) ? coach.seats : [];
    if (party === 1) {
      if (defaultSeat.startsWith(`${coach.coach}/`)) {
        const label = defaultSeat.split('/')[1];
        if (seats.some((seat) => seat.label === label && seat.free)) {
          blocks.push([defaultSeat]);
        }
      }
      for (const seat of seats) {
        if (seat.free) blocks.push([`${coach.coach}/${seat.label}`]);
      }
      continue;
    }
    const byRow: Record<number, typeof seats> = {};
    for (const seat of seats) {
      (byRow[seat.row] = byRow[seat.row] || []).push(seat);
    }
    for (const row of Object.keys(byRow)
      .map(Number)
      .sort((a, b) => a - b)) {
      const rowSeats = byRow[row];
      for (let start = 0; start + party <= rowSeats.length; start += 1) {
        const slice = rowSeats.slice(start, start + party);
        if (slice.every((seat) => seat.free)) {
          blocks.push(slice.map((seat) => `${coach.coach}/${seat.label}`));
        }
      }
    }
  }
  const seen = new Set<string>();
  return blocks.filter((block) => {
    const key = block.join('|');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function splitSeat(full: string): { coach: string; seat: string } | null {
  const match = /^([A-Z]\d+)\/(\d+[A-Z])$/.exec(full);
  return match ? { coach: match[1], seat: match[2] } : null;
}

function controllerStateLabel(state: VoiceControllerState): string {
  switch (state) {
    case 'permission':
      return 'Requesting mic';
    case 'speaking':
      return 'Speaking';
    case 'listening':
      return 'Listening';
    case 'processing':
      return 'Processing';
    case 'paused':
      return 'Paused';
    case 'stopped':
      return 'Stopped';
    case 'recoverable_error':
      return 'Mic notice';
    default:
      return 'Idle';
  }
}

function mapNavigateTarget(
  target: NavigateTarget,
  bookingId?: string,
  activeTripId?: string | null
): string {
  const tripRef = bookingId || activeTripId || '';
  switch (target) {
    case 'home':
      return '/';
    case 'search':
      return '/search';
    case 'results':
      return '/results';
    case 'my_trips':
      return tripRef ? `/trip/${tripRef}` : '/trip';
    case 'ticket':
      return tripRef ? `/ticket/${tripRef}` : '/trip';
    case 'station':
      return '/stations';
    case 'notifications':
      return '/notifications';
    case 'services':
      return tripRef ? `/trip/${tripRef}` : '/trip';
    case 'help':
      return '/support';
    case 'settings':
      return '/settings';
    default:
      return '/';
  }
}

export default function Guide({ navigate }: { navigate: (to: string) => void }) {
  const {
    scenario,
    sessionId,
    user,
    lang,
    setLang,
    a11y,
    setStepFreeGlobal,
    activeTripId,
    setActiveTripId,
    trip,
    tripEvents,
  } = useApp();

  const initialVoiceLang = toVoiceLang(lang);
  const [voiceState, dispatch] = useReducer(voiceReducer, undefined, () =>
    createInitialVoiceState(initialVoiceLang, {
      stepFree: a11y.stepFree,
      screenReaderMode: false,
    })
  );

  const [controllerState, setControllerState] = useState<VoiceControllerState>('idle');
  const [controllerError, setControllerError] = useState<string>('');
  const [voiceSessionActive, setVoiceSessionActive] = useState(false);
  const [screenReaderMode, setScreenReaderMode] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceEngine, setVoiceEngine] = useState<VoiceEngineInfo>({
    sarvamConfigured: false,
    provider: 'browser-fallback',
    checked: false,
  });
  const [voiceInfo, setVoiceInfo] = useState<VoiceSelectionResult>(() => {
    const voices =
      typeof window !== 'undefined' && 'speechSynthesis' in window
        ? window.speechSynthesis.getVoices()
        : [];
    return selectTtsVoice(voices, initialVoiceLang);
  });

  const [rawJourneys, setRawJourneys] = useState<JourneyOption[]>([]);
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchError, setSearchError] = useState('');

  const [seatPlans, setSeatPlans] = useState<SeatPlan[]>([]);
  const [seatsBusy, setSeatsBusy] = useState(false);
  const [seatsError, setSeatsError] = useState('');
  const [seatRound, setSeatRound] = useState(0);

  const [pickupPlace, setPickupPlace] = useState(() => loadStopPlaces(user).pickup);
  const [dropoffPlace, setDropoffPlace] = useState(() => loadStopPlaces(user).dropoff);
  const [schedulePickup, setSchedulePickup] = useState(false);
  const [leadMinutes, setLeadMinutes] = useState(30);

  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [expressAutoBookPending, setExpressAutoBookPending] = useState(false);

  const [textInput, setTextInput] = useState('');
  const [speakNonce, setSpeakNonce] = useState(0);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>(() => [
    { id: 0, role: 'guide', text: createInitialVoiceState(initialVoiceLang).lastSpoken },
  ]);

  const msgIdRef = useRef(1);
  const logRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<VoiceController | null>(null);
  const holdKeyRef = useRef('hold_' + crypto.randomUUID());
  const bookKeyRef = useRef('bk_' + crypto.randomUUID());
  const bookingInFlightRef = useRef(false);
  const searchKeyRef = useRef('');
  const lastSpokenKeyRef = useRef('');
  const lastHandledIntentRef = useRef<GlobalIntent | undefined>(undefined);
  const demoToday = scenario?.date || '2027-01-29';

  const voiceSessionActiveRef = useRef(voiceSessionActive);
  voiceSessionActiveRef.current = voiceSessionActive;
  const screenReaderRef = useRef(screenReaderMode);
  screenReaderRef.current = screenReaderMode;
  const demoTodayRef = useRef(demoToday);
  demoTodayRef.current = demoToday;

  const recognitionSupported = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const w = window as unknown as Record<string, unknown>;
    const hasWebSpeech = Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
    const hasMediaRecorder =
      voiceEngine.sarvamConfigured &&
      typeof MediaRecorder !== 'undefined' &&
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia);
    return hasWebSpeech || hasMediaRecorder;
  }, [voiceEngine.sarvamConfigured]);

  const appendTranscript = useCallback((role: TranscriptEntry['role'], text: string) => {
    const cleaned = text.trim();
    if (!cleaned) return;
    setTranscript((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role && last.text === cleaned) return prev;
      return [...prev.slice(-39), { id: msgIdRef.current++, role, text: cleaned }];
    });
  }, []);

  // Optional single-shot dictation into text box when full voice loop is not active
  const dictation = useDictation({
    lang: LANG_OPTIONS.find((l) => l.code === voiceState.slots.lang)?.speech || 'en-IN',
    isSpeaking: controllerState === 'speaking',
    onFinal: (text) =>
      setTextInput((prev) => (prev.trim() ? `${prev.trimEnd()} ${text}` : text)),
  });

  // Single VoiceController instance owning mic, TTS, session/turn IDs
  useEffect(() => {
    const ctrl = new VoiceController(
      {
        fetch: (input, init) =>
          window.fetch(typeof input === 'string' ? apiUrl(input) : input, init),
      },
      {
        onStateChange: (nextState, detail) => {
          setControllerState(nextState);
          if (detail?.message) {
            setControllerError(detail.message);
          } else if (nextState === 'listening' || nextState === 'speaking' || nextState === 'idle') {
            setControllerError('');
          }
        },
        onInterimTranscript: (text) => {
          setInterimTranscript(text);
        },
        onFinalTranscript: (text) => {
          setInterimTranscript('');
          appendTranscript('you', text);
          dispatch({ type: 'UTTERANCE', text, demoToday: demoTodayRef.current });
        },
        onVoiceInfo: (info) => {
          setVoiceInfo(info);
        },
        onEngineChange: (info) => {
          setVoiceEngine(info);
        },
      },
      {
        lang: initialVoiceLang,
        continuous: true,
        maxRetries: 2,
      }
    );
    controllerRef.current = ctrl;
    setVoiceEngine(ctrl.getEngineInfo());

    const refreshVoices = () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const voices = window.speechSynthesis.getVoices();
        setVoiceInfo(selectTtsVoice(voices, voiceState.slots.lang));
      }
    };
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = refreshVoices;
    }

    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.onvoiceschanged = null;
      }
      ctrl.destroy();
      controllerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync language changes from AppContext or voiceState
  useEffect(() => {
    const target = toVoiceLang(lang);
    if (target !== voiceState.slots.lang) {
      dispatch({ type: 'SET_LANG', lang: target });
    }
    controllerRef.current?.setLang(target);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      setVoiceInfo(selectTtsVoice(window.speechSynthesis.getVoices(), target));
    }
  }, [lang, voiceState.slots.lang]);

  // Sync global stepFree preference
  useEffect(() => {
    if (a11y.stepFree !== voiceState.slots.accessibility.stepFree) {
      dispatch({ type: 'SET_ACCESSIBILITY', prefs: { stepFree: a11y.stepFree } });
    }
  }, [a11y.stepFree, voiceState.slots.accessibility.stepFree]);

  // Auto-scroll transcript
  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [transcript, interimTranscript]);

  // Handle global allowlisted intents emitted by voiceReducer
  useEffect(() => {
    const gi = voiceState.activeIntent;
    if (!gi || gi === lastHandledIntentRef.current) return;
    lastHandledIntentRef.current = gi;

    switch (gi.intent) {
      case 'repeat':
        setSpeakNonce((n) => n + 1);
        break;
      case 'pause':
        controllerRef.current?.pause();
        setVoiceSessionActive(false);
        break;
      case 'resume':
        setVoiceSessionActive(true);
        void controllerRef.current?.resume();
        break;
      case 'stop':
        controllerRef.current?.stop();
        setVoiceSessionActive(false);
        break;
      case 'change_lang':
        setLang(gi.lang);
        controllerRef.current?.setLang(gi.lang);
        setSpeakNonce((n) => n + 1);
        break;
      case 'navigate':
        navigate(mapNavigateTarget(gi.target, voiceState.bookingId, activeTripId));
        break;
      case 'accessibility_prefs':
        if (typeof gi.stepFree === 'boolean') {
          setStepFreeGlobal(gi.stepFree);
        }
        appendTranscript('system', 'Accessibility preference updated.');
        break;
      case 'read_ticket': {
        const refId = voiceState.bookingId || trip?.bookingId || activeTripId;
        const summary = trip
          ? `Ticket ${trip.bookingId}. ${trip.legs?.[0]?.fromStation || trip.legs?.[0]?.from || ''} to ${trip.legs?.[trip.legs.length - 1]?.toStation || trip.legs?.[trip.legs.length - 1]?.to || ''}, ${trip.date || demoToday}, status ${trip.status || 'active'}.`
          : refId
            ? `Active booking reference is ${refId}. Open ticket to inspect full details.`
            : 'No booked ticket is active yet.';
        appendTranscript('guide', summary);
        if (voiceSessionActiveRef.current && !screenReaderRef.current) {
          void controllerRef.current?.speak(summary, { resumeListening: true });
        }
        break;
      }
      case 'read_platform_coach': {
        const leg = trip?.legs?.[0];
        const msg = leg
          ? `Service ${leg.serviceId}, coach ${leg.coach}, seat ${leg.seat}.`
          : 'No active trip coach or platform information loaded yet.';
        appendTranscript('guide', msg);
        if (voiceSessionActiveRef.current && !screenReaderRef.current) {
          void controllerRef.current?.speak(msg, { resumeListening: true });
        }
        break;
      }
      case 'read_notifications': {
        const latest = tripEvents[tripEvents.length - 1];
        const msg = latest
          ? `Latest update at ${latest.serviceTime || ''}: ${latest.type}.`
          : 'No trip notifications right now.';
        appendTranscript('guide', msg);
        if (voiceSessionActiveRef.current && !screenReaderRef.current) {
          void controllerRef.current?.speak(msg, { resumeListening: true });
        }
        break;
      }
      case 'disruption_alternatives':
        navigate(mapNavigateTarget('my_trips', voiceState.bookingId, activeTripId));
        break;
      case 'request_assistance':
      case 'complaint_draft':
        navigate('/support');
        break;
      case 'food_order':
        navigate(mapNavigateTarget('services', voiceState.bookingId, activeTripId));
        break;
      default:
        break;
    }
  }, [
    voiceState.activeIntent,
    voiceState.bookingId,
    activeTripId,
    trip,
    tripEvents,
    demoToday,
    navigate,
    setLang,
    setStepFreeGlobal,
    appendTranscript,
  ]);

  // Speak new guide prompt & resume listening when voice loop is active
  useEffect(() => {
    const key = `${speakNonce}:${voiceState.lastSpoken}`;
    if (!voiceState.lastSpoken || key === lastSpokenKeyRef.current) return;
    lastSpokenKeyRef.current = key;
    appendTranscript('guide', voiceState.lastSpoken);

    if (!voiceSessionActive || voiceState.paused || voiceState.stopped) return;

    if (screenReaderMode) {
      if (controllerRef.current?.getState() !== 'listening') {
        void controllerRef.current?.startListening();
      }
      return;
    }

    const shouldResume = voiceState.stage !== 'booked';
    void controllerRef.current?.speak(voiceState.lastSpoken, { resumeListening: shouldResume });
  }, [
    voiceState.lastSpoken,
    voiceState.paused,
    voiceState.stopped,
    voiceState.stage,
    speakNonce,
    voiceSessionActive,
    screenReaderMode,
    appendTranscript,
  ]);

  // Fetch real numbered 1-5 route options from api.search when core slots are ready
  useEffect(() => {
    const { from, to, date, party, classId, mode, accessibility } = voiceState.slots;
    if (!from || !to || from === to || !date || !party || !classId) return;

    const searchMode = mode === 'bullet' || mode === 'regular' ? mode : 'all';
    const key = `${from}|${to}|${date}|${party}|${classId}|${searchMode}|${accessibility.stepFree ? 1 : 0}`;
    if (searchKeyRef.current === key) return;
    searchKeyRef.current = key;

    let cancelled = false;
    setSearchBusy(true);
    setSearchError('');

    api
      .search({ from, to, date, mode: searchMode, party, sort: 'time' })
      .then((res) => {
        if (cancelled) return;
        const journeys = (res.journeys || []).slice(0, 5);
        setRawJourneys(journeys);

        const mapped: VoiceJourneyOption[] = journeys.map((j, idx) => ({
          id: j.journeyId || j.id || `opt_${idx + 1}`,
          serviceIds: j.legs.map((l) => l.serviceId),
          from: j.legs[0]?.from || from,
          to: j.legs[j.legs.length - 1]?.to || to,
          dep: j.dep,
          arr: j.arr,
          totalFare: j.doorTotal ?? j.totalFare ?? j.railFare,
          railFare: j.railFare,
          doorFare: j.doorTotal,
          transfers: j.changes ?? Math.max(0, j.legs.length - 1),
          durationMin: j.durationMinutes,
          score: j.convenience?.score ?? undefined,
          why: j.decidingDifference || j.summary,
          bookable: true,
          stepFreeOk: j.stepFree !== false,
        }));

        if (mapped.length === 0 && res.excluded?.length) {
          const excludedMapped: VoiceJourneyOption[] = res.excluded.slice(0, 5).map((ex, idx) => ({
            id: ex.journeyId || ex.id || `excluded_${idx + 1}`,
            serviceIds: ex.services || ['N/A'],
            from,
            to,
            dep: '--:--',
            arr: '--:--',
            totalFare: 0,
            transfers: 0,
            why: ex.detail || ex.reason,
            bookable: false,
            stepFreeOk: true,
          }));
          dispatch({ type: 'SET_OPTIONS', options: excludedMapped });
          setSearchError(
            `No bookable trains for ${STATION_NAMES[from]} to ${STATION_NAMES[to]} on ${date}.`
          );
          return;
        }

        if (mapped.length === 0) {
          setSearchError(
            `No trains found for ${STATION_NAMES[from]} to ${STATION_NAMES[to]} on ${date}.`
          );
        }
        dispatch({ type: 'SET_OPTIONS', options: mapped });
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setRawJourneys([]);
          setSearchError(err?.message || 'Could not load train options.');
        }
      })
      .finally(() => {
        if (!cancelled) setSearchBusy(false);
      });

    return () => {
      cancelled = true;
    };
  }, [voiceState.slots]);

  const selectedJourney = useMemo(() => {
    if (!voiceState.slots.selectedOptionId) return null;
    return (
      rawJourneys.find(
        (j, idx) => (j.journeyId || j.id || `opt_${idx + 1}`) === voiceState.slots.selectedOptionId
      ) || null
    );
  }, [rawJourneys, voiceState.slots.selectedOptionId]);

  // Query real seat availability when an option is selected and we reach seats/stops/review
  useEffect(() => {
    const { date, party = 1, classId = 'CC' } = voiceState.slots;
    if (!selectedJourney || !date) {
      setSeatPlans([]);
      return;
    }
    let cancelled = false;
    setSeatsBusy(true);
    setSeatsError('');

    Promise.all(
      selectedJourney.legs.map((leg, legIndex) =>
        api
          .seats(leg.serviceId, leg.from, leg.to, date, classId)
          .then((res) => ({ leg, legIndex, res }))
      )
    )
      .then((rows) => {
        if (cancelled) return;
        const plans: SeatPlan[] = rows.map(({ leg, legIndex, res }) => {
          const blocks = candidateSeatBlocks(
            res.availability,
            party,
            scenario?.defaultSeat || 'C2/12A'
          );
          const chosen = blocks.length ? blocks[seatRound % blocks.length] : [];
          const picks: StoredSeat[] = chosen
            .map((full) => {
              const parts = splitSeat(full);
              if (!parts) return null;
              return {
                legIndex,
                serviceId: leg.serviceId,
                from: leg.from,
                to: leg.to,
                dep: leg.dep,
                arr: leg.arr,
                coach: parts.coach,
                seat: parts.seat,
                classId,
                segments: res.segments || [0],
                fare: leg.fare,
              };
            })
            .filter(Boolean) as StoredSeat[];
          return {
            legIndex,
            serviceId: leg.serviceId,
            from: leg.from,
            to: leg.to,
            dep: leg.dep,
            arr: leg.arr,
            picks,
          };
        });
        setSeatPlans(plans);
        if (plans.some((p) => p.picks.length < party)) {
          setSeatsError(
            `Only ${Math.min(...plans.map((p) => p.picks.length))} seat(s) available together in ${classId}.`
          );
        }
      })
      .catch((err: Error) => {
        if (!cancelled) setSeatsError(err?.message || 'Could not load seat availability.');
      })
      .finally(() => {
        if (!cancelled) setSeatsBusy(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedJourney, voiceState.slots.date, voiceState.slots.party, voiceState.slots.classId, seatRound, scenario?.defaultSeat]);

  const sharedSeats = useMemo(() => seatPlans.flatMap((p) => p.picks), [seatPlans]);
  const seatsComplete =
    seatPlans.length > 0 &&
    seatPlans.every((p) => p.picks.length === (voiceState.slots.party || 1));

  // Express "select all and book" pipeline: auto-pick best option & seats, then submit booking
  useEffect(() => {
    if (!expressAutoBookPending) return;
    if (voiceState.stage === 'booked' || searchError || seatsError || bookingError) {
      setExpressAutoBookPending(false);
      return;
    }
    if (!voiceState.slots.selectedOptionId && voiceState.options.length > 0 && !searchBusy) {
      dispatch({ type: 'EXPRESS_SELECT_ALL_AND_BOOK', demoToday, autoBook: false });
      return;
    }
    if (
      voiceState.slots.selectedOptionId &&
      selectedJourney &&
      seatsComplete &&
      !seatsBusy &&
      !voiceState.readyToBook &&
      !bookingInFlightRef.current
    ) {
      setExpressAutoBookPending(false);
      dispatch({ type: 'EXPRESS_SELECT_ALL_AND_BOOK', demoToday, autoBook: true });
    }
  }, [
    expressAutoBookPending,
    voiceState.stage,
    voiceState.slots.selectedOptionId,
    voiceState.options.length,
    voiceState.readyToBook,
    selectedJourney,
    seatsComplete,
    searchBusy,
    seatsBusy,
    searchError,
    seatsError,
    bookingError,
    demoToday,
  ]);

  // Execute api.hold + api.book ONLY after explicit unambiguous confirmation (readyToBook === true)
  useEffect(() => {
    if (!voiceState.readyToBook || bookingInFlightRef.current) return;
    bookingInFlightRef.current = true;
    dispatch({ type: 'CLEAR_READY_TO_BOOK' });

    const runBooking = async () => {
      if (!selectedJourney || !seatsComplete) {
        setBookingError('Seats are not ready yet. Please select or accept seats first.');
        bookingInFlightRef.current = false;
        return;
      }

      setBookingBusy(true);
      setBookingError('');
      const { party = 1, classId = 'CC', date = demoToday, firstMile = 'bus', lastMile = 'bus' } =
        voiceState.slots;

      try {
        const holdSpecs = sharedSeats.flatMap((pick) => {
          const leg = selectedJourney.legs.find((item) => item.serviceId === pick.serviceId);
          return (pick.segments.length ? pick.segments : [0]).map((segmentIndex) => ({
            serviceId: pick.serviceId,
            segmentIndex,
            coach: pick.coach,
            seat: pick.seat,
            classId,
            from: leg?.from,
            to: leg?.to,
            dep: leg?.dep,
            arr: leg?.arr,
          }));
        });

        const hold = await api.hold({
          journeyId:
            selectedJourney.journeyId || selectedJourney.legs.map((l) => l.serviceId).join('->'),
          revision: voiceState.draftRevision,
          seats: holdSpecs,
          ownerSession: sessionId,
          ttlMinutes: 10,
          idempotencyKey: holdKeyRef.current,
          date,
        });

        dispatch({
          type: 'SET_HOLD',
          holdId: hold.holdId,
          expiresAt: String(hold.expiresAt),
        });

        const passengers = Array.from({ length: party }, (_, idx) => ({
          name: `${voiceState.slots.passengerName || user?.name || 'Demo passenger'}${
            party > 1 ? ` (${idx + 1})` : ''
          }`,
          stepFree: voiceState.slots.accessibility.stepFree,
        }));

        const booking = await api.book({
          holdId: hold.holdId,
          ownerSession: sessionId,
          passengers,
          idempotencyKey: bookKeyRef.current,
          firstMileMode: firstMile === 'cab' ? 'cab' : firstMile === 'bus' ? 'bus' : undefined,
          lastMileMode: lastMile === 'cab' ? 'cab' : lastMile === 'bus' ? 'bus' : undefined,
        });

        setActiveTripId(booking.bookingId);
        setBookingOwner(booking.bookingId, user);
        const firstMileDep = selectedJourney.firstMileOption?.leaveBy || selectedJourney.legs[0]?.dep;
        const plan = {
          pickup: pickupPlace.trim(),
          dropoff: dropoffPlace.trim(),
          scheduleEnabled: schedulePickup,
          leadMinutes,
          pickupTime:
            schedulePickup && firstMileDep ? subtractMinutes(firstMileDep, leadMinutes) : null,
          savedAt: new Date().toISOString(),
        };
        saveStopPlaces(user, plan);
        saveBookingStops(booking.bookingId, plan);

        dispatch({ type: 'SET_BOOKED', bookingId: booking.bookingId });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Simulated booking failed.';
        if (/conflict|taken|expired|not found/i.test(msg)) {
          holdKeyRef.current = 'hold_' + crypto.randomUUID();
          bookKeyRef.current = 'bk_' + crypto.randomUUID();
          dispatch({ type: 'HOLD_EXPIRED' });
        }
        setBookingError(msg);
      } finally {
        setBookingBusy(false);
        bookingInFlightRef.current = false;
      }
    };

    void runBooking();
  }, [
    voiceState.readyToBook,
    voiceState.slots,
    voiceState.draftRevision,
    selectedJourney,
    seatsComplete,
    sharedSeats,
    sessionId,
    user,
    demoToday,
    pickupPlace,
    dropoffPlace,
    schedulePickup,
    leadMinutes,
    setActiveTripId,
  ]);

  // Unified text + voice validation pipeline (deterministic NLU + optional server LLM enrichment)
  const submitUtterance = (raw: string) => {
    const cleaned = raw.trim();
    if (!cleaned) return;
    setTextInput('');
    appendTranscript('you', cleaned);
    const preParsed = parseUtterance(cleaned, {
      lang: voiceState.slots.lang,
      stage: voiceState.stage,
      pendingQuestion: voiceState.pendingQuestion,
      demoToday,
    });
    if (preParsed.expressBook) {
      setExpressAutoBookPending(true);
    }
    dispatch({ type: 'UTTERANCE', text: cleaned, demoToday });

    const wordCount = cleaned.split(/\s+/).length;
    const isPlanningStage = ['origin', 'destination', 'date', 'party', 'class', 'mode', 'options'].includes(
      voiceState.stage
    );
    if (wordCount >= 3 && isPlanningStage) {
      const history = transcript
        .slice(-6)
        .map((m) => ({ role: m.role === 'you' ? ('user' as const) : ('assistant' as const), content: m.text }));
      api
        .guide({ query: cleaned, history, tripId: activeTripId })
        .then((res) => {
          const pf = res?.parsedFields;
          if (!pf) return;
          const parts: string[] = [];
          if (pf.from && !voiceState.slots.from) parts.push(`from ${pf.from}`);
          if (pf.to && !voiceState.slots.to) parts.push(`to ${pf.to}`);
          if (pf.date && !voiceState.slots.date) parts.push(pf.date);
          if (pf.party && !voiceState.slots.party) parts.push(`${pf.party} passengers`);
          if (pf.classId && !voiceState.slots.classId) parts.push(pf.classId);
          if (parts.length > 0) {
            dispatch({ type: 'UTTERANCE', text: parts.join(' '), demoToday });
          } else if (res.spoken && res.provider && res.provider !== 'rules') {
            appendTranscript('guide', res.spoken);
            if (voiceSessionActiveRef.current && !screenReaderRef.current) {
              void controllerRef.current?.speak(res.spoken, { resumeListening: true });
            }
          }
        })
        .catch(() => {
          // Local deterministic reducer already handled the utterance
        });
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const t = window.setTimeout(() => handleStartVoice(), 180);
      return () => window.clearTimeout(t);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onSpacebar = () => {
      if (
        !voiceSessionActiveRef.current ||
        voiceState.paused ||
        voiceState.stopped ||
        controllerState === 'idle' ||
        controllerState === 'paused' ||
        controllerState === 'stopped' ||
        controllerState === 'recoverable_error'
      ) {
        if (voiceState.paused) {
          handleResumeVoice();
        } else {
          handleStartVoice();
        }
      } else {
        handlePauseVoice();
      }
    };
    window.addEventListener('mahsr:voice-spacebar', onSpacebar);
    return () => window.removeEventListener('mahsr:voice-spacebar', onSpacebar);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceState.paused, voiceState.stopped, controllerState]);

  const handleStartVoice = () => {
    if (dictation.status === 'listening') dictation.abort();
    setControllerError('');
    setVoiceSessionActive(true);
    if (voiceState.stage === 'booked') {
      dispatch({ type: 'RESET' });
      holdKeyRef.current = 'hold_' + crypto.randomUUID();
      bookKeyRef.current = 'bk_' + crypto.randomUUID();
    } else if (voiceState.paused || voiceState.stopped) {
      dispatch({ type: 'UTTERANCE', text: 'resume', demoToday });
    }
    if (screenReaderRef.current) {
      void controllerRef.current?.startListening();
    }
    setSpeakNonce((n) => n + 1);
  };

  const handleExpressSelectAllAndBook = () => {
    setBookingError('');
    setExpressAutoBookPending(true);
    dispatch({ type: 'EXPRESS_SELECT_ALL_AND_BOOK', demoToday, autoBook: true });
  };

  const handlePauseVoice = () => {
    controllerRef.current?.pause();
    setVoiceSessionActive(false);
    dispatch({ type: 'UTTERANCE', text: 'pause', demoToday });
  };

  const handleResumeVoice = () => {
    if (dictation.status === 'listening') dictation.abort();
    setControllerError('');
    setVoiceSessionActive(true);
    dispatch({ type: 'UTTERANCE', text: 'resume', demoToday });
    if (screenReaderRef.current) {
      void controllerRef.current?.resume();
    } else {
      setSpeakNonce((n) => n + 1);
    }
  };

  const handleStopVoice = () => {
    controllerRef.current?.stop();
    setVoiceSessionActive(false);
    dispatch({ type: 'UTTERANCE', text: 'stop', demoToday });
  };

  const handleRepeat = () => {
    setSpeakNonce((n) => n + 1);
  };

  const handleReset = () => {
    controllerRef.current?.stop();
    setVoiceSessionActive(false);
    setRawJourneys([]);
    setSeatPlans([]);
    setBookingError('');
    searchKeyRef.current = '';
    holdKeyRef.current = 'hold_' + crypto.randomUUID();
    bookKeyRef.current = 'bk_' + crypto.randomUUID();
    dispatch({ type: 'RESET' });
    setTranscript([
      { id: msgIdRef.current++, role: 'guide', text: 'Where are you departing from?' },
    ]);
  };

  const currentStageIdx = STAGE_STEPS.findIndex((s) => s.id === voiceState.stage);
  const classMultiplier =
    scenario?.classes?.find((c) => c.id === voiceState.slots.classId)?.fareMultiplier ??
    (voiceState.slots.classId === 'EC' ? 2 : 1);
  const estimatedRailTotal = Math.round(
    (selectedJourney?.railFare || 0) * classMultiplier * (voiceState.slots.party || 1)
  );

  return (
    <div className="container guided-page">
      <div className="guided-head">
        <div>
          <span className="eyebrow">Hands-Free Voice Booking (Demo)</span>
          <h1>Voice Booking Assistant</h1>
          <p>
            Speak naturally or type below. Demo window: 28–30 Jan 2027 (IST). Simulated booking
            only — no real payment or live rail ticket is issued.
          </p>
        </div>

        <div className="guided-head-meta">
          <span className={`guided-status guided-status--${controllerState}`}>
            <Icon name={controllerState === 'listening' ? 'mic' : 'audio'} size={18} />
            <span>{controllerStateLabel(controllerState)}</span>
          </span>
          <label className="guided-lang-select">
            <span>Voice language</span>
            <select
              value={voiceState.slots.lang}
              onChange={(e) => {
                const next = e.target.value as VoiceLang;
                setLang(next);
                dispatch({ type: 'SET_LANG', lang: next });
                controllerRef.current?.setLang(next);
              }}
            >
              {LANG_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Visible booking progress */}
      <ol className="guided-progress" aria-label="Booking progress">
        {STAGE_STEPS.map((st, idx) => {
          const isCurrent = st.id === voiceState.stage;
          const isDone = idx < currentStageIdx || voiceState.stage === 'booked';
          return (
            <li
              key={st.id}
              className={isDone ? 'is-done' : undefined}
              aria-current={isCurrent ? 'step' : undefined}
            >
              <span>{idx + 1}</span>
              {st.label}
            </li>
          );
        })}
      </ol>

      <div className="guided-layout">
        <div className="guided-main">
          {/* Prominent current question */}
          <section className="card guided-question-card" aria-labelledby="current-question-heading">
            <div className="guided-question-head">
              <span className="guided-stage-tag">
                Stage: {STAGE_STEPS[currentStageIdx]?.label || voiceState.stage}
              </span>
              <span className="guided-voice-cap">
                <strong>
                  {voiceEngine.sarvamConfigured
                    ? 'Sarvam AI (Bulbul + Saarika)'
                    : 'Browser Web Speech (add SARVAM_API_KEY for Sarvam AI)'}
                </strong>{' '}
                · {recognitionSupported ? 'Mic ready' : 'Mic unavailable (type below)'} · TTS:{' '}
                {voiceInfo.targetLang}{' '}
                {voiceEngine.sarvamConfigured
                  ? '(Sarvam WAV)'
                  : voiceInfo.availableForLang
                    ? '(voice available)'
                    : '(fallback voice)'}
              </span>
            </div>

            <h2 id="current-question-heading" className="guided-current-question">
              {voiceState.lastSpoken}
            </h2>

            <div className="guided-live-region" aria-live="polite" aria-atomic="true">
              {interimTranscript ? (
                <p className="guided-interim">Hearing: “{interimTranscript}”</p>
              ) : controllerState === 'listening' ? (
                <p className="guided-interim">Listening for your answer or command…</p>
              ) : null}
            </div>

            {controllerError ? (
              <p className="guided-alert guided-alert--warn" role="status">
                <Icon name="alert" size={18} />
                <span>{controllerError}</span>
              </p>
            ) : null}

            <div className="guided-controls-bar">
              {!voiceSessionActive ||
              voiceState.paused ||
              voiceState.stopped ||
              controllerState === 'recoverable_error' ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={voiceState.paused ? handleResumeVoice : handleStartVoice}
                >
                  <Icon name="mic" size={18} />
                  <span>
                    {controllerState === 'recoverable_error'
                      ? 'Retry mic'
                      : voiceState.paused
                        ? 'Resume voice'
                        : 'Start voice booking'}
                  </span>
                </button>
              ) : (
                <button type="button" className="btn btn-outline" onClick={handlePauseVoice}>
                  <Icon name="audio-off" size={18} />
                  <span>Pause</span>
                </button>
              )}

              <button type="button" className="btn btn-outline" onClick={handleRepeat}>
                <Icon name="audio" size={18} />
                <span>Repeat</span>
              </button>

              <button
                type="button"
                className="btn btn-outline"
                onClick={() => dispatch({ type: 'UTTERANCE', text: 'go back', demoToday })}
                disabled={voiceState.historyStack.length === 0}
              >
                <Icon name="chevron-left" size={18} />
                <span>Go back</span>
              </button>

              <button
                type="button"
                className="btn btn-ghost"
                onClick={handleStopVoice}
                disabled={!voiceSessionActive && controllerState === 'idle'}
              >
                <Icon name="close" size={18} />
                <span>Stop</span>
              </button>

              <button type="button" className="btn btn-ghost" onClick={handleReset}>
                Start over
              </button>

              <button
                type="button"
                className="btn btn-primary"
                onClick={handleExpressSelectAllAndBook}
                disabled={bookingBusy || voiceState.stage === 'booked'}
                title="Auto-fill route, train, seats, and first/last mile, then book"
              >
                <Icon name="check" size={18} />
                <span>Select all &amp; book</span>
              </button>
            </div>

            <label className="guided-sr-toggle">
              <input
                type="checkbox"
                checked={screenReaderMode}
                onChange={(e) => setScreenReaderMode(e.target.checked)}
              />
              <span>Screen-reader mode (silence browser TTS to avoid double speech)</span>
            </label>
          </section>

          {/* Confirmed / extracted slots summary */}
          <section className="card guided-slots-card" aria-label="Journey details">
            <h3>Selected journey details</h3>
            <dl className="guided-slots-grid">
              <div>
                <dt>From</dt>
                <dd>{voiceState.slots.from ? `${STATION_NAMES[voiceState.slots.from]} (${voiceState.slots.from})` : 'Not set'}</dd>
              </div>
              <div>
                <dt>To</dt>
                <dd>{voiceState.slots.to ? `${STATION_NAMES[voiceState.slots.to]} (${voiceState.slots.to})` : 'Not set'}</dd>
              </div>
              <div>
                <dt>Date (IST)</dt>
                <dd>{voiceState.slots.date || 'Not set'}</dd>
              </div>
              <div>
                <dt>Passengers</dt>
                <dd>{voiceState.slots.party ? `${voiceState.slots.party}` : 'Not set'}</dd>
              </div>
              <div>
                <dt>Class</dt>
                <dd>{voiceState.slots.classId || 'Not set'}</dd>
              </div>
              <div>
                <dt>Accessibility</dt>
                <dd>{voiceState.slots.accessibility.stepFree ? 'Step-free required' : 'Standard'}</dd>
              </div>
            </dl>
          </section>

          {/* Pending confirmation safety gate */}
          {voiceState.pendingConfirmation ? (
            <section className="card guided-confirm-gate" aria-live="assertive">
              <h3>Confirmation required</h3>
              <p>{voiceState.pendingConfirmation.summary}</p>
              <div className="guided-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => submitUtterance('confirm booking')}
                  disabled={bookingBusy}
                >
                  <Icon name="check" size={18} />
                  <span>{bookingBusy ? 'Booking…' : 'Confirm'}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => submitUtterance('cancel')}
                  disabled={bookingBusy}
                >
                  <span>Cancel (do not submit)</span>
                </button>
              </div>
            </section>
          ) : null}

          {/* Numbered 1-5 real route options from api.search */}
          {voiceState.options.length > 0 || searchBusy || searchError ? (
            <section className="card" aria-label="Available route options">
              <div className="guided-section-head">
                <h3>Route options (1–{voiceState.options.length})</h3>
                {searchBusy ? <span className="guided-note">Searching…</span> : null}
              </div>
              {searchError ? (
                <p className="guided-alert guided-alert--warn">{searchError}</p>
              ) : null}
              <div className="guided-trains">
                {voiceState.options.map((opt, idx) => {
                  const selected = voiceState.slots.selectedOptionId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      className="guided-train"
                      aria-pressed={selected}
                      disabled={!opt.bookable}
                      onClick={() => submitUtterance(`option ${idx + 1}`)}
                    >
                      <span className="guided-train-index">{idx + 1}</span>
                      <div className="guided-train-body">
                        <strong>
                          {opt.serviceIds.join(' + ')} · {opt.dep} → {opt.arr}
                        </strong>
                        <small>
                          {opt.bookable
                            ? `Door/Total ₹${opt.totalFare}${opt.railFare ? ` (Rail ₹${opt.railFare})` : ''} · ${opt.transfers} transfer(s)${opt.score ? ` · Score ${opt.score}` : ''}`
                            : `Planning only — ${opt.why || 'not bookable'}`}
                        </small>
                        {opt.why && opt.bookable ? <small>{opt.why}</small> : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* Seat availability & suggested seats */}
          {selectedJourney && (voiceState.stage === 'seats' || seatPlans.length > 0) ? (
            <section className="card" aria-label="Seat suggestion">
              <h3>Suggested seats ({voiceState.slots.classId || 'CC'})</h3>
              {seatsBusy ? <p className="guided-note">Checking live seat map…</p> : null}
              {seatsError ? <p className="guided-alert guided-alert--warn">{seatsError}</p> : null}
              <div className="guided-seat-list">
                {seatPlans.map((plan) => (
                  <div key={plan.legIndex} className="guided-seat-plan">
                    <strong>
                      {plan.serviceId} ({plan.from} → {plan.to})
                    </strong>
                    <p>
                      {plan.picks.length
                        ? plan.picks.map((p) => `${p.coach}/${p.seat}`).join(', ')
                        : 'No contiguous seats found'}
                    </p>
                  </div>
                ))}
              </div>
              {voiceState.stage === 'seats' ? (
                <div className="guided-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!seatsComplete || seatsBusy}
                    onClick={() => submitUtterance('accept seats')}
                  >
                    Accept suggested seats
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    disabled={seatsBusy}
                    onClick={() => {
                      setSeatRound((r) => r + 1);
                      submitUtterance('other seats');
                    }}
                  >
                    Try other seats
                  </button>
                </div>
              ) : null}
            </section>
          ) : null}

          {/* First/last mile optional pickup places */}
          {voiceState.stage === 'stops' || voiceState.stage === 'review' ? (
            <section className="card" aria-label="Pickup and drop-off places">
              <h3>First &amp; last mile stops</h3>
              <div className="guided-stops">
                <label>
                  <span>Pickup address / landmark</span>
                  <input
                    type="text"
                    value={pickupPlace}
                    onChange={(e) => setPickupPlace(e.target.value)}
                    placeholder="e.g. Boisar West Station Road"
                  />
                </label>
                <label>
                  <span>Drop-off address / landmark</span>
                  <input
                    type="text"
                    value={dropoffPlace}
                    onChange={(e) => setDropoffPlace(e.target.value)}
                    placeholder="e.g. Navrangpura, Ahmedabad"
                  />
                </label>
              </div>
              <label className="guided-sr-toggle">
                <input
                  type="checkbox"
                  checked={schedulePickup}
                  onChange={(e) => setSchedulePickup(e.target.checked)}
                />
                <span>Remind me {leadMinutes} min before departure</span>
              </label>
              {schedulePickup ? (
                <label className="guided-select-inline">
                  <span>Lead time</span>
                  <select
                    value={leadMinutes}
                    onChange={(e) => setLeadMinutes(Number(e.target.value))}
                  >
                    <option value={15}>15 min</option>
                    <option value={30}>30 min</option>
                    <option value={45}>45 min</option>
                  </select>
                </label>
              ) : null}
            </section>
          ) : null}

          {/* Final summary / Booked confirmation */}
          {voiceState.stage === 'review' && selectedJourney ? (
            <section className="card" aria-label="Booking summary">
              <h3>Simulated booking summary</h3>
              <dl className="guided-review">
                <div>
                  <dt>Route</dt>
                  <dd>
                    {voiceState.slots.from} → {voiceState.slots.to} ({voiceState.slots.date} IST)
                  </dd>
                </div>
                <div>
                  <dt>Service</dt>
                  <dd>
                    {selectedJourney.legs.map((l) => l.serviceId).join(' + ')} ({selectedJourney.dep}{' '}
                    → {selectedJourney.arr})
                  </dd>
                </div>
                <div>
                  <dt>Passengers / Class</dt>
                  <dd>
                    {voiceState.slots.party} × {voiceState.slots.classId}
                  </dd>
                </div>
                <div>
                  <dt>Estimated rail total</dt>
                  <dd>₹{estimatedRailTotal} (simulated)</dd>
                </div>
              </dl>
              {bookingError ? (
                <p className="guided-alert guided-alert--danger" role="alert">
                  {bookingError}
                </p>
              ) : null}
            </section>
          ) : null}

          {voiceState.stage === 'booked' && voiceState.bookingId ? (
            <section className="card guided-booked-card" aria-live="polite">
              <div className="guided-booked-head">
                <Icon name="check" size={22} />
                <h3>Simulated booking confirmed</h3>
              </div>
              <p>
                Booking reference: <strong>{voiceState.bookingId}</strong>
              </p>
              <div className="guided-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => navigate(`/ticket/${voiceState.bookingId}`)}
                >
                  <Icon name="ticket" size={18} />
                  <span>Open ticket</span>
                </button>
                <button type="button" className="btn btn-outline" onClick={handleReset}>
                  Book another journey
                </button>
              </div>
            </section>
          ) : null}
        </div>

        {/* Right column: Transcript + accessible keyboard/text fallback */}
        <aside className="card guided-chat" aria-label="Voice transcript and text input">
          <div className="guided-section-head">
            <h3>Transcript</h3>
            <span className="guided-note">Keyboard &amp; voice use the same parser</span>
          </div>

          <div ref={logRef} className="guided-log" aria-live="polite">
            {transcript.map((entry) => (
              <div
                key={entry.id}
                className={`guided-message ${
                  entry.role === 'you'
                    ? 'is-you'
                    : entry.role === 'system'
                      ? 'is-system'
                      : 'is-guide'
                }`}
              >
                <span className="guided-message-label">
                  {entry.role === 'you' ? 'You' : entry.role === 'system' ? 'System' : 'Assistant'}
                </span>
                <p>{entry.text}</p>
              </div>
            ))}
          </div>

          <form
            className="guided-form"
            onSubmit={(e) => {
              e.preventDefault();
              submitUtterance(textInput);
            }}
          >
            <label htmlFor="voice-text-input">Type an answer or command</label>
            <div className="guided-input-row">
              <input
                id="voice-text-input"
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="e.g. Boisar to Ahmedabad on 29 Jan for 2 in CC"
              />
              <button type="submit" className="btn btn-primary" disabled={!textInput.trim()}>
                Send
              </button>
            </div>

            {!voiceSessionActive && dictation.supported ? (
              <div className="guided-form-tools">
                <button
                  type="button"
                  className={`btn btn-outline ${
                    dictation.listening ? 'is-listening' : ''
                  }`}
                  onClick={() => (dictation.listening ? dictation.stop() : dictation.start())}
                >
                  <Icon name="mic" size={18} />
                  <span>
                    {dictation.status === 'listening' ? 'Stop dictation' : 'Dictate into box'}
                  </span>
                </button>
                {dictation.message ? <small className="guided-note">{dictation.message}</small> : null}
              </div>
            ) : null}
          </form>

          <div className="guided-help-commands">
            <h4>Supported voice commands</h4>
            <p>
              Say a route, date, passenger count, class, option number (1–5),{' '}
              <strong>cheapest</strong>, <strong>direct</strong>, <strong>repeat</strong>,{' '}
              <strong>go back</strong>, <strong>pause</strong>, <strong>resume</strong>,{' '}
              <strong>cancel</strong>, <strong>read ticket</strong>, or <strong>stop</strong>.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

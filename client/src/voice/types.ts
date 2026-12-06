export type VoiceLang = 'en' | 'hi' | 'mr' | 'gu';

export type SpeechLang = 'en-IN' | 'hi-IN' | 'mr-IN' | 'gu-IN';

export const VOICE_SPEECH_LANG: Record<VoiceLang, SpeechLang> = {
  en: 'en-IN',
  hi: 'hi-IN',
  mr: 'mr-IN',
  gu: 'gu-IN',
};

export type VoiceControllerState =
  | 'idle'
  | 'permission'
  | 'speaking'
  | 'listening'
  | 'processing'
  | 'paused'
  | 'stopped'
  | 'recoverable_error';

export type VoiceErrorKind =
  | 'unsupported'
  | 'permission-denied'
  | 'no-speech'
  | 'audio-capture'
  | 'network'
  | 'tts-error'
  | 'unknown';

export type StationCode =
  | 'M'
  | 'THN'
  | 'VIR'
  | 'BSR'
  | 'VAP'
  | 'BLM'
  | 'SRT'
  | 'BRC'
  | 'VDD'
  | 'AND'
  | 'ADI'
  | 'SBR';

export type RailMode = 'bullet' | 'regular' | 'all';
export type ClassId = 'EC' | 'CC';
export type MileMode = 'bus' | 'cab' | 'station' | 'none';

export type SlotStatus = 'empty' | 'proposed' | 'confirmed';

export type BookingStage =
  | 'route'
  | 'date'
  | 'party'
  | 'class'
  | 'options'
  | 'seats'
  | 'stops'
  | 'review'
  | 'booked';

export interface VoiceAccessibilityPrefs {
  stepFree: boolean;
  wheelchair?: boolean;
  assistanceRequired?: boolean;
  screenReaderMode?: boolean;
  conciseSpeech?: boolean;
}

export interface VoiceJourneyOption {
  id: string;
  serviceIds: string[];
  from: string;
  to: string;
  dep: string;
  arr: string;
  totalFare: number;
  railFare?: number;
  doorFare?: number;
  transfers: number;
  durationMin?: number;
  score?: number;
  why?: string;
  bookable: boolean;
  stepFreeOk?: boolean;
}

export interface BookingSlots {
  lang: VoiceLang;
  from?: StationCode;
  to?: StationCode;
  date?: string;
  party?: number;
  classId?: ClassId;
  mode?: RailMode;
  budget?: number | null;
  firstMile?: MileMode;
  lastMile?: MileMode;
  pickupAddress?: string;
  dropoffAddress?: string;
  accessibility: VoiceAccessibilityPrefs;
  seatPreference?: string;
  selectedOptionId?: string;
  selectedSeatsConfirmed?: boolean;
  passengerName?: string;
  addOnsOptIn: boolean;
}

export type NavigateTarget =
  | 'home'
  | 'search'
  | 'results'
  | 'my_trips'
  | 'ticket'
  | 'station'
  | 'notifications'
  | 'services'
  | 'help'
  | 'settings';

export type GlobalIntent =
  | { intent: 'navigate'; target: NavigateTarget; requiresConfirmation: false }
  | { intent: 'start_booking'; requiresConfirmation: false }
  | {
      intent: 'select_route';
      ordinal?: number;
      serviceId?: string;
      criteria?: 'cheapest' | 'direct' | 'convenient';
      requiresConfirmation: false;
    }
  | {
      intent: 'select_seat';
      seatLabel?: string;
      acceptSuggested?: boolean;
      nextSuggested?: boolean;
      requiresConfirmation: false;
    }
  | { intent: 'read_ticket'; requiresConfirmation: false }
  | { intent: 'read_notifications'; requiresConfirmation: false }
  | { intent: 'read_platform_coach'; requiresConfirmation: false }
  | { intent: 'next_instruction'; requiresConfirmation: false }
  | { intent: 'repeat'; requiresConfirmation: false }
  | {
      intent: 'accessibility_prefs';
      stepFree?: boolean;
      wheelchair?: boolean;
      assistanceRequired?: boolean;
      requiresConfirmation: false;
    }
  | { intent: 'disruption_alternatives'; requiresConfirmation: false }
  | { intent: 'request_assistance'; requiresConfirmation: true }
  | { intent: 'food_order'; item?: string; requiresConfirmation: true }
  | { intent: 'complaint_draft'; category?: string; requiresConfirmation: true }
  | { intent: 'pause'; requiresConfirmation: false }
  | { intent: 'resume'; requiresConfirmation: false }
  | { intent: 'cancel'; requiresConfirmation: true }
  | { intent: 'go_back'; requiresConfirmation: false }
  | { intent: 'help'; requiresConfirmation: false }
  | { intent: 'stop'; requiresConfirmation: false }
  | { intent: 'change_lang'; lang: VoiceLang; requiresConfirmation: false };

export interface NluAmbiguity {
  type: 'station' | 'date' | 'option' | 'confirmation';
  detail: string;
  choices?: string[];
}

export interface NluResult {
  raw: string;
  normalized: string;
  lang: VoiceLang;
  slots: Partial<Omit<BookingSlots, 'accessibility' | 'addOnsOptIn'>> & {
    accessibility?: Partial<VoiceAccessibilityPrefs>;
    addOnsOptIn?: boolean;
  };
  unknownPlaces: string[];
  ambiguities: NluAmbiguity[];
  confirmation: 'affirmative' | 'negative' | 'none';
  optionSelection?: {
    ordinal?: number;
    serviceId?: string;
    criteria?: 'cheapest' | 'direct' | 'convenient';
    moreOptions?: boolean;
  };
  seatAction?: 'accept' | 'next' | 'manual';
  expressBook?: boolean;
  isCorrection: boolean;
  globalIntent?: GlobalIntent;
  unsupportedCommand: boolean;
}

export interface VoiceHistoryEntry {
  stage: BookingStage;
  slots: BookingSlots;
  pendingQuestion: string | null;
}

export interface PendingConfirmation {
  kind: 'booking' | 'intent';
  summary: string;
  intent?: GlobalIntent;
}

export interface VoiceBookingState {
  stage: BookingStage;
  slots: BookingSlots;
  slotStatus: Partial<Record<keyof BookingSlots, SlotStatus>>;
  pendingQuestion: string | null;
  pendingConfirmation: PendingConfirmation | null;
  options: VoiceJourneyOption[];
  optionsPage: number;
  holdId?: string;
  holdExpiresAt?: string;
  bookingId?: string;
  readyToBook: boolean;
  draftRevision: number;
  lastSpoken: string;
  historyStack: VoiceHistoryEntry[];
  paused: boolean;
  stopped: boolean;
  activeIntent?: GlobalIntent;
  error: string | null;
}

export type VoiceAction =
  | { type: 'UTTERANCE'; text: string; demoToday?: string }
  | { type: 'SET_OPTIONS'; options: VoiceJourneyOption[] }
  | { type: 'SET_HOLD'; holdId: string; expiresAt?: string }
  | { type: 'HOLD_EXPIRED' }
  | { type: 'SET_BOOKED'; bookingId: string }
  | { type: 'SET_LANG'; lang: VoiceLang }
  | { type: 'SET_ACCESSIBILITY'; prefs: Partial<VoiceAccessibilityPrefs> }
  | { type: 'ADVANCE_STAGE'; stage: BookingStage }
  | { type: 'CLEAR_READY_TO_BOOK' }
  | { type: 'EXPRESS_SELECT_ALL_AND_BOOK'; demoToday?: string; autoBook?: boolean }
  | { type: 'RESET' };

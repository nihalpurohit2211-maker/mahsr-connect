/**
 * Shared TypeScript contracts for MAHSR Connect.
 * Matches server.js endpoints, tonight/production.md, and tonight/demo.json.
 */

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
  | 'SBR'
  | (string & {});

export type RailType = 'bullet' | 'regular';
export type SearchMode = 'bullet' | 'regular' | 'both' | 'mixed';
export type SortPreference = 'fastest' | 'cheapest' | 'least_effort';

export interface StationInfo {
  code: StationCode;
  name: string;
  lat?: number;
  lon?: number;
}

export interface ServiceStop {
  station: StationCode;
  dep?: string | null;
  arr?: string | null;
  platform?: number;
}

export interface RailService {
  id: string;
  name?: string;
  railType: RailType;
  stops: ServiceStop[];
  segmentFares?: number[];
  fare?: number;
}

export interface FirstMileBusOption {
  name: string;
  walkMinutes: number;
  bufferMinutes: number;
  fare: number;
  departArrive: [string, string][];
}

export interface FirstMileCabOption {
  estimatedFare: number;
  pickupMinutes: number;
  driveMinutes: number;
}

export interface LastMileBusOption {
  name: string;
  fare: number;
  departures: string[];
  rideMinutes: number;
  walkHomeMinutes: number;
}

export interface LastMileCabOption {
  estimatedFare: number;
  pickupMinutes: number;
  driveMinutes: number;
  externalUrl: string;
}

export interface SeatLayout {
  rows: number[];
  letters: string[];
  aisleBetween: string[];
  windows: string[];
}

export interface ClassInfo {
  id: 'EC' | 'CC';
  name: string;
  formation: string[];
  seatLayout: SeatLayout;
  fareMultiplier: number;
}

export interface Scenario {
  date: string;
  zone: string;
  clock: string;
  stations: [string, string, number, number][];
  minimumInterchangeMinutes: number;
  services: RailService[];
  defaultService: string;
  classes?: ClassInfo[];
  defaultClass?: string;
  formation: string[];
  initialPlatform: number;
  platformZoneOrder: Record<string, string[]>;
  seatLayout: SeatLayout;
  defaultSeat: string;
  boardingOpens: string;
  boardingCloses: string;
  access: any;
  stationMap: any;
  events: any[];
  splitSeatVariant: any;
  arrival: any;
  provenance: string;
  firstMile?: {
    from: string;
    to: string;
    bus: FirstMileBusOption;
    cab: FirstMileCabOption;
    rule?: string;
  };
  lastMile?: {
    from: string;
    to: string;
    exitWalkMinutes: number;
    bus: LastMileBusOption;
    cab: LastMileCabOption;
  };
}

export interface HealthResponse {
  ok: boolean;
  demoDate: string;
  clock: string;
}

export interface JourneyLeg {
  serviceId: string;
  serviceName?: string;
  railType: RailType;
  from: StationCode;
  to: StationCode;
  dep: string;
  arr: string;
  fare: number;
  durationMinutes?: number;
  stops?: ServiceStop[];
}

export interface FeederSummary {
  mode: 'bus' | 'cab' | 'walk' | 'none';
  name: string;
  from: string;
  to: string;
  depart?: string;
  arrive?: string;
  walkMinutes?: number;
  fare: number;
  estimated?: boolean;
  externalUrl?: string;
}

export interface JourneyOption {
  id?: string;
  journeyId?: string;
  legs: JourneyLeg[];
  dep: string;
  arr: string;
  durationMinutes: number;
  railFare: number;
  totalFare?: number;
  doorTotal?: number;
  changes: number;
  transferMinutes?: number | null;
  stepFree?: boolean;
  decidingDifference?: string;
  summary?: string;
  firstMile?: FeederSummary;
  lastMile?: FeederSummary;
  firstMileOption?: {
    mode?: string;
    fare?: number;
    leaveBy?: string;
    arriveEntrance?: string;
    boardingOpens?: string;
    boardingCloses?: string;
    walkMinutes?: number;
    pickupMinutes?: number;
    driveMinutes?: number;
    bufferMinutes?: number;
    reachable?: boolean;
  };
  lastMileOption?: {
    mode?: string;
    fare?: number;
    homeArrival?: string;
    readyAtBay?: string;
    nextDeparture?: string | null;
    rideMinutes?: number;
    walkHomeMinutes?: number;
    pickupMinutes?: number;
    driveMinutes?: number;
  };
  withinBudget?: boolean;
  budgetNote?: string;
  convenience?: ConvenienceScore;
}

export interface SearchResponse {
  from: StationCode;
  to: StationCode;
  date: string;
  mode: string;
  count: number;
  journeys: JourneyOption[];
  excluded?: Array<{ id?: string; journeyId?: string; services?: string[]; reason: string; detail?: string; planningOnly?: boolean; capacity?: number }>;
}

export interface SeatInfo {
  label: string;
  row: number;
  letter: string;
  free: boolean;
  coach: string;
  window: boolean;
}

export interface CoachAvailability {
  coach: string;
  seats: SeatInfo[];
}

export interface SeatsResponse {
  runId: string;
  date?: string;
  classId?: 'EC' | 'CC' | string;
  className?: string;
  fareMultiplier?: number;
  from: StationCode;
  to: StationCode;
  segments: number[];
  formation: string[];
  seatLayout: SeatLayout;
  availability: CoachAvailability[];
}

export interface HoldSeatSpec {
  serviceId: string;
  segmentIndex: number;
  coach: string;
  seat: string;
  classId?: string;
  from?: string;
  to?: string;
  dep?: string;
  arr?: string;
}

export interface HoldRequest {
  journeyId: string;
  revision?: number;
  seats: HoldSeatSpec[];
  ownerSession: string;
  ttlMinutes?: number;
  idempotencyKey?: string;
  date?: string;
}

export interface HoldResponse {
  holdId: string;
  expiresAt: number;
  ttlMinutes: number;
  idempotencyKey: string;
}

export interface PassengerInfo {
  name: string;
  age?: number;
  stepFree?: boolean;
}

export interface BookingRequest {
  holdId: string;
  ownerSession: string;
  passengers: PassengerInfo[];
  idempotencyKey: string;
  firstMileMode?: 'bus' | 'cab' | 'none';
  lastMileMode?: 'bus' | 'cab' | 'none';
}

export interface BookingResponse {
  id: string;
  bookingId: string;
  status: string;
  retried?: boolean;
}

export interface BookingLeg {
  id?: number;
  bookingId?: string;
  legIndex: number;
  serviceId: string;
  from?: StationCode;
  to?: StationCode;
  fromStation?: StationCode;
  toStation?: StationCode;
  dep?: string;
  arr?: string;
  coach: string;
  seat: string;
  classId?: string;
  fare?: number;
}

export type TripStatus = 'confirmed' | 'boarded' | 'arrived' | 'cancelled' | (string & {});

export type TripEventType =
  | 'reminder'
  | 'boarding'
  | 'platform_change'
  | 'delay_minutes'
  | 'lift_closed'
  | 'lift_opened'
  | 'connection_unavailable'
  | 'destination_approaching'
  | 'board'
  | 'arrive'
  | 'arrival'
  | 'reset'
  | (string & {});

export interface TripEvent {
  id: number;
  tripId?: string;
  type: TripEventType;
  previous: string | null;
  current: string | null;
  serviceTime: string | null;
  createdAt: number;
  message?: string;
}

export interface TripEventsResponse {
  tripId: string;
  revision: number;
  events: TripEvent[];
  count: number;
}

export interface StationTimelineStop {
  code: StationCode;
  name: string;
  arr: string | null;
  dep: string | null;
  distanceFromStart: number;
  status: 'passed' | 'current' | 'upcoming';
}

export interface OnboardProgress {
  status: 'pre_boarding' | 'onboard' | 'arrived' | string;
  section: string;
  nextStop: string;
  nextStopId: StationCode;
  eta: string;
  delayedEta: string;
  progressPct: number;
  speedKmh?: number;
  maxSpeedKmh?: number;
  distanceTravelledKm?: number;
  distanceRemainingKm?: number;
  corridorLengthKm?: number;
  stationTimeline?: StationTimelineStop[];
}

export interface TripSnapshot {
  tripId: string;
  bookingId: string;
  status: TripStatus;
  passengers: PassengerInfo[];
  createdAt: number;
  revision: number;
  service: { id: string; railType: RailType } | null;
  legs: BookingLeg[];
  platform: number;
  previousPlatform?: number | null;
  zone: string;
  delayMinutes: number;
  liftClosed?: boolean;
  connectionUnavailable?: boolean;
  date: string;
  clock?: string;
  qrData?: string;
  hmacSignature?: string;
  onboardProgress?: OnboardProgress | null;
}

export interface VerifyTicketResponse {
  valid: boolean;
  bookingId?: string;
  verifiedAt?: number;
  error?: string;
}

export interface DemoEventRequest {
  tripId: string;
  type: TripEventType;
  current?: string;
  previous?: string;
  serviceTime?: string;
  eventId?: string;
}

export interface DemoEventResponse {
  ok: boolean;
  revision: number;
  platform?: number;
  zone?: string;
  delayMinutes?: number;
  liftClosed?: boolean;
  connectionUnavailable?: boolean;
  clock?: string;
}

export interface GuideRequest {
  intent?: string;
  tripId?: string | null;
  lastLandmark?: string;
  query?: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
}

export interface GuideResponse {
  answer: any;
  followups: string[];
  followup?: string | null;
  spoken: string;
  provider?: string;
  parsedFields?: {
    from?: string;
    to?: string;
    date?: string;
    mode?: string;
    party?: number;
    classId?: string;
    budget?: number | null;
    sort?: string;
    stepFree?: boolean;
  };
}

export interface DemoState {
  stageIndex: number;
  clock: string;
  platform: number;
  previousPlatform: number | null;
  delayMinutes: number;
  liftClosed: boolean;
  connectionUnavailable: boolean;
  seenEventIds: string[];
}

export interface AccessibilityProfile {
  stepFreeRequired?: boolean;
  wheelchairSpaceRequired?: boolean;
  boardingAssistanceRequested?: boolean;
  visualGuidance?: boolean;
  hearingVisualAlerts?: boolean;
  limitedMobility?: boolean;
  extraTransferMinutes?: number;
  caregiver?: boolean;
  seatPreference?: 'aisle' | 'window' | 'near_door' | 'any';
  spokenGuidance?: boolean;
}

export interface ConvenienceScore {
  score: number | null;
  status: 'complete' | 'partial' | 'unknown' | 'ineligible';
  factors: Record<string, number | null>;
  reasons: string[];
  unmetRequirements: string[];
  unknownRequirements: string[];
  formulaVersion: string;
}

export interface CalendarResponse {
  start: string;
  end: string;
  defaultDate: string;
  dates: Array<{
    date: string;
    isDefault: boolean;
    isScenarioDate: boolean;
    h1Seats: number;
  }>;
}

export interface StationExplorerSummary {
  id: string;
  name: string;
  network: 'HSR' | 'conventional';
  provenance: { source: string; status: string; note?: string };
  floors: Array<{ id: string; label: string; viewBox: string }>;
  platforms: Array<{ id: string; label: string; zones: string[]; coachOrder: string[]; floor: string }>;
  planningOnly?: boolean;
}

export interface StationExplorerResponse {
  available: boolean;
  station: StationExplorerSummary & {
    geo?: { lat: number; lon: number; accuracy: string; source: string };
    nodes: Array<{ id: string; floor: string; x: number; y: number; label: string; type: string; accessibilityStatus: string }>;
    edges: Array<{ from: string; to: string; minutes: number; meters?: number; stepFree: boolean; kind: string; closed?: boolean }>;
    pois: Array<{ id: string; nodeId: string; label: string; category: string; stepFree: boolean }>;
    entrances: Array<{ id: string; nodeId: string; label: string; stepFree: boolean }>;
    connections?: any[];
  };
}

export interface StationRouteRequest {
  startNode?: string;
  targetNode?: string;
  platform?: number | string;
  zone?: string;
  coach?: string;
  stepFree?: boolean;
  liftClosed?: boolean;
  closedEdges?: string[];
  closedNodes?: string[];
}

export interface StationRouteResponse {
  ok: boolean;
  reachable: boolean;
  requiresAssistance: boolean;
  invalidStart: boolean;
  invalidTarget: boolean;
  stationId: string;
  stationName: string;
  network: string;
  provenance: { source: string; status: string; note?: string };
  stepFree: boolean;
  liftClosed: boolean;
  startNode: string | null;
  targetNode: string | null;
  resolvedPlatform?: string | null;
  resolvedZone?: string | null;
  nodes: string[];
  edges: Array<{ from: string; to: string; minutes: number; meters: number | null; stepFree: boolean; kind: string }>;
  steps: Array<{ index: number; floor: string; instruction: string; nodeId: string; kind?: string }>;
  floorsTraversed: string[];
  floorTransitions: Array<{ fromFloor: string; toFloor: string; via: string; nodeId: string }>;
  totalMinutes: number | null;
  totalMeters: number | null;
  coordinates: Array<{ id: string; floor: string; x: number; y: number; label: string }>;
  instructions: string[];
  helpOptions: Array<{ nodeId: string; label: string; reachable: boolean; totalMinutes: number | null; instructions: string[] }>;
}

export interface AlertPreferencesResponse {
  tripId: string;
  consent: boolean;
  maskedPhone: string | null;
  eventTypes: string[];
  providerStatus: string;
  smsLog: Array<{
    id: string;
    eventId?: string | null;
    eventType: string;
    maskedPhone?: string | null;
    message: string;
    status: string;
    createdAt: number;
  }>;
}

export interface ShareTokenResponse {
  tripId: string;
  token: string;
  shareUrl: string;
  expiresAt: number;
  revoked: boolean;
}

export interface AlternativesResponse {
  tripId: string;
  planningOnly: boolean;
  candidates: Array<{
    id: string;
    label: string;
    railType: string;
    dep: string;
    arr: string;
    fareDeltaInr: number;
    timeDeltaMinutes: number;
    stepFree: boolean;
    eligible: boolean;
    reason?: string;
    planningOnly: boolean;
  }>;
}

export interface ServicesCatalogResponse {
  meals: Array<{ id: string; name: string; category: string; priceInr: number; diet: string; allergens: string[]; available: boolean }>;
  insurance: { id: string; name: string; priceInr: number; simulated: boolean; limits: string[]; exclusions: string[] };
  luggage: { provenance: string; cabinMaxKg: number; notes: string[] };
  localTransport: any[];
}

export interface TripServiceRecord {
  id: string;
  tripId: string;
  type: 'meal' | 'insurance' | 'assistance' | 'lost_found' | 'local_transport';
  status: string;
  simulated: boolean;
  amountInr: number;
  details: any;
  createdAt: number;
}

export interface OfferValidationResponse {
  valid: boolean;
  code: string;
  discountInr: number;
  finalFareInr?: number;
  reason?: string;
}

export interface SupportCase {
  id: string;
  tripId?: string | null;
  stationCode?: string | null;
  category: string;
  subject: string;
  description: string;
  status: string;
  simulated: boolean;
  createdAt: number;
}

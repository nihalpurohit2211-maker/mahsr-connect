import type {
  BookingRequest,
  BookingResponse,
  DemoEventRequest,
  DemoEventResponse,
  GuideRequest,
  GuideResponse,
  HealthResponse,
  HoldRequest,
  HoldResponse,
  Scenario,
  SearchResponse,
  SeatsResponse,
  StationInfo,
  TripEventsResponse,
  TripSnapshot,
  VerifyTicketResponse,
  CalendarResponse,
  StationExplorerResponse,
  StationExplorerSummary,
  StationRouteRequest,
  StationRouteResponse,
  AlertPreferencesResponse,
  ShareTokenResponse,
  AlternativesResponse,
  ServicesCatalogResponse,
  TripServiceRecord,
  OfferValidationResponse,
  SupportCase,
} from '../types/api';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

export function apiUrl(path: string): string {
  if (!API_BASE) return path;
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(apiUrl(path), {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  const body = await res.text();
  if (!res.ok) {
    let msg = body || `HTTP ${res.status}`;
    try {
      const parsed = JSON.parse(body);
      if (parsed && typeof parsed.error === 'string') msg = parsed.error;
    } catch {
      // keep raw body
    }
    throw new ApiError(res.status, msg);
  }
  return (body ? JSON.parse(body) : null) as T;
}

function toSearchParams(
  params: URLSearchParams | Record<string, string | number | boolean | undefined | null>
): URLSearchParams {
  if (params instanceof URLSearchParams) return params;
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      sp.set(k, String(v));
    }
  }
  return sp;
}

export const api = {
  health: () => requestJson<HealthResponse>('/api/health'),
  scenario: () => requestJson<Scenario>('/api/scenario'),
  stations: () => requestJson<StationInfo[]>('/api/stations'),
  search: (
    params: URLSearchParams | Record<string, string | number | boolean | undefined | null>
  ) => requestJson<SearchResponse>('/api/search?' + toSearchParams(params).toString()),
  seats: (runId: string, from: string, to: string, date?: string, classId?: string) =>
    requestJson<SeatsResponse>(
      `/api/runs/${encodeURIComponent(runId)}/seats?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}${date ? `&date=${encodeURIComponent(date)}` : ''}${classId ? `&class=${encodeURIComponent(classId)}` : ''}`
    ),
  hold: (body: HoldRequest) =>
    requestJson<HoldResponse>('/api/holds', { method: 'POST', body: JSON.stringify(body) }),
  book: (body: BookingRequest) =>
    requestJson<BookingResponse>('/api/bookings', { method: 'POST', body: JSON.stringify(body) }),
  trip: (id: string) => requestJson<TripSnapshot>(`/api/trips/${encodeURIComponent(id)}`),
  verifyTicket: (id: string, hmac?: string) =>
    requestJson<VerifyTicketResponse>(
      `/api/tickets/${encodeURIComponent(id)}/verify${hmac ? `?hmac=${encodeURIComponent(hmac)}` : ''}`
    ),
  events: (id: string, after?: string) =>
    requestJson<TripEventsResponse>(
      `/api/trips/${encodeURIComponent(id)}/events${after ? '?after=' + encodeURIComponent(after) : ''}`
    ),
  demoEvent: (body: DemoEventRequest) =>
    requestJson<DemoEventResponse>('/api/demo/events', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  resetDemo: () =>
    requestJson<{ ok: boolean; date: string; clock: string }>('/api/demo/reset', {
      method: 'POST',
    }),
  guide: (body: GuideRequest) =>
    requestJson<GuideResponse>('/api/guide', { method: 'POST', body: JSON.stringify(body) }),
  releaseExpiredHolds: () =>
    requestJson<{ released: number }>('/api/admin/release-expired-holds', { method: 'POST' }),
  calendar: () => requestJson<CalendarResponse>('/api/calendar'),
  stationExplorerList: () => requestJson<{ stations: StationExplorerSummary[] }>('/api/station-explorer'),
  stationExplorer: (code: string) =>
    requestJson<StationExplorerResponse>(`/api/station-explorer/${encodeURIComponent(code)}`),
  stationRoute: (code: string, body: StationRouteRequest) =>
    requestJson<StationRouteResponse>(`/api/station-explorer/${encodeURIComponent(code)}/route`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getAlertPreferences: (tripId: string) =>
    requestJson<AlertPreferencesResponse>(`/api/trips/${encodeURIComponent(tripId)}/alerts/preferences`),
  saveAlertPreferences: (tripId: string, body: { consent: boolean; phone?: string; eventTypes?: string[]; remove?: boolean }) =>
    requestJson<AlertPreferencesResponse>(`/api/trips/${encodeURIComponent(tripId)}/alerts/preferences`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  createShareToken: (tripId: string) =>
    requestJson<ShareTokenResponse>(`/api/trips/${encodeURIComponent(tripId)}/share`, { method: 'POST' }),
  revokeShareToken: (tripId: string) =>
    requestJson<{ revoked: boolean }>(`/api/trips/${encodeURIComponent(tripId)}/share`, { method: 'DELETE' }),
  sharedTrip: (token: string) =>
    requestJson<any>(`/api/shared/${encodeURIComponent(token)}`),
  tripAlternatives: (tripId: string, body?: any) =>
    requestJson<AlternativesResponse>(`/api/trips/${encodeURIComponent(tripId)}/alternatives`, {
      method: 'POST',
      body: JSON.stringify(body || {}),
    }),
  servicesCatalog: () => requestJson<ServicesCatalogResponse>('/api/services/catalog'),
  tripServices: (tripId: string) =>
    requestJson<{ services: TripServiceRecord[] }>(`/api/trips/${encodeURIComponent(tripId)}/services`),
  createTripService: (tripId: string, body: { type: string; details: any; idempotencyKey?: string }) =>
    requestJson<TripServiceRecord>(`/api/trips/${encodeURIComponent(tripId)}/services`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateTripService: (tripId: string, serviceId: string, body: { status?: string; cancel?: boolean }) =>
    requestJson<TripServiceRecord>(`/api/trips/${encodeURIComponent(tripId)}/services/${encodeURIComponent(serviceId)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  validateOffer: (body: { code: string; fareInr?: number; farePaise?: number; bookingId?: string; apply?: boolean }) =>
    requestJson<OfferValidationResponse>('/api/offers/validate', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  supportCases: (tripId?: string) =>
    requestJson<{ cases: SupportCase[] }>(`/api/support/cases${tripId ? `?tripId=${encodeURIComponent(tripId)}` : ''}`),
  createSupportCase: (body: { category: string; subject: string; description: string; tripId?: string; stationCode?: string }) =>
    requestJson<SupportCase>('/api/support/cases', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  whatsappStatus: () =>
    requestJson<{ configured: boolean; provider: string; sandboxFrom: string | null; joinCode: string | null }>(
      '/api/whatsapp/status'
    ),
  sendOtp: (phone: string) =>
    requestJson<{ ok: boolean; maskedPhone: string; provider: string; expiresInSeconds: number; demoOtp?: string }>(
      '/api/auth/otp/send',
      {
        method: 'POST',
        body: JSON.stringify({ phone }),
      }
    ),
  verifyOtp: (phone: string, code: string) =>
    requestJson<{ ok: boolean; verified: boolean; maskedPhone: string; verifiedAt: number }>(
      '/api/auth/otp/verify',
      {
        method: 'POST',
        body: JSON.stringify({ phone, code }),
      }
    ),
};

export * from '../types/api';

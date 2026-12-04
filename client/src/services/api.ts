const BASE = '';
function json(path: string, init?: RequestInit) {
  return fetch(path, { headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) }, ...init })
    .then(async (r) => {
      const body = await r.text();
      if (!r.ok) throw new Error(body || `HTTP ${r.status}`);
      return body ? JSON.parse(body) : null;
    });
}
export const api = {
  health: () => json('/api/health'),
  scenario: () => json('/api/scenario'),
  stations: () => json('/api/stations'),
  search: (params: URLSearchParams) => json('/api/search?' + params.toString()),
  seats: (runId: string, from: string, to: string) => json(`/api/runs/${encodeURIComponent(runId)}/seats?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
  hold: (body: any) => json('/api/holds', { method: 'POST', body: JSON.stringify(body) }),
  book: (body: any) => json('/api/bookings', { method: 'POST', body: JSON.stringify(body) }),
  trip: (id: string) => json(`/api/trips/${encodeURIComponent(id)}`),
  events: (id: string, after?: string) => json(`/api/trips/${encodeURIComponent(id)}/events${after ? '?after=' + after : ''}`),
  demoEvent: (body: any) => json('/api/demo/events', { method: 'POST', body: JSON.stringify(body) }),
  guide: (body: any) => json('/api/guide', { method: 'POST', body: JSON.stringify(body) }),
  releaseExpiredHolds: () => json('/api/admin/release-expired-holds', { method: 'POST' }),
};

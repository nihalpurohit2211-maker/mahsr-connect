import Hero from '../components/Hero';
import Icon from '../components/Icon';
import { useApp } from '../context/AppContext';
import { getHistory } from '../utils/history';
import { appendA11yQueryParams, loadAccessibilityProfile } from '../utils/a11yProfile';

const POPULAR_ROUTES = [
  { from: 'BSR', to: 'ADI', label: 'Boisar to Ahmedabad', note: 'Direct bullet or via Surat' },
  { from: 'SRT', to: 'ADI', label: 'Surat to Ahmedabad', note: 'Frequent corridor service' },
  { from: 'BSR', to: 'SRT', label: 'Boisar to Surat', note: 'Short intercity hop' },
];

const FEATURED_STATIONS = [
  { code: 'M', name: 'Mumbai BKC', detail: 'Terminus & onward rail info' },
  { code: 'BSR', name: 'Boisar', detail: 'Platforms, lifts & bus bay' },
  { code: 'SRT', name: 'Surat', detail: 'Interchange concourse & platforms' },
  { code: 'ADI', name: 'Ahmedabad', detail: 'Arrival exits & Bay B transit' },
];

export default function Home({ navigate }: { navigate: (to: string) => void }) {
  const { user, scenario, a11y } = useApp();
  const history = getHistory(user);
  const latest = history[0];
  const defaultDate = scenario?.date || '2027-01-29';

  const openQuickRoute = (from: string, to: string) => {
    const profile = loadAccessibilityProfile();
    const params = new URLSearchParams({
      from,
      to,
      date: defaultDate,
      party: '1',
      mode: 'both',
    });
    appendA11yQueryParams(params, profile);
    if (a11y.stepFree || profile.stepFreeRequired) {
      params.set('stepFree', 'true');
    }
    navigate(`/results?${params.toString()}`);
  };

  return (
    <div className="home-page">
      <Hero navigate={navigate} />

      <section className="home-quick-strip" aria-label="Quick passenger tools">
        <button
          type="button"
          className="home-quick-card"
          onClick={() => navigate(latest ? `/trip/${latest.tripId}` : '/trip')}
        >
          <Icon name="clock" size={20} />
          <span>
            <strong>Live Status</strong>
            <small>{latest ? `Track ${latest.fromName} → ${latest.toName}` : 'Check active trip & platform'}</small>
          </span>
          <Icon name="chevron-right" size={18} className="home-quick-arrow" />
        </button>

        <button type="button" className="home-quick-card" onClick={() => navigate('/stations')}>
          <Icon name="location" size={20} />
          <span>
            <strong>Station Explorer</strong>
            <small>Floor plans, lifts & exits</small>
          </span>
          <Icon name="chevron-right" size={18} className="home-quick-arrow" />
        </button>

        <button type="button" className="home-quick-card" onClick={() => navigate('/settings')}>
          <Icon name="accessibility" size={20} />
          <span>
            <strong>Accessible Travel</strong>
            <small>Step-free, contrast & assistance</small>
          </span>
          <Icon name="chevron-right" size={18} className="home-quick-arrow" />
        </button>

        <button type="button" className="home-quick-card" onClick={() => navigate('/notifications')}>
          <Icon name="bell" size={20} />
          <span>
            <strong>Travel Updates</strong>
            <small>Platform changes & delay alerts</small>
          </span>
          <Icon name="chevron-right" size={18} className="home-quick-arrow" />
        </button>
      </section>

      {latest && (
        <section className="home-recent" aria-labelledby="home-recent-title">
          <div className="home-recent-copy">
            <span className="home-section-label">Recent trip</span>
            <h2 id="home-recent-title">
              {latest.fromName} → {latest.toName}
            </h2>
            <p>
              {latest.date} · {latest.dep || '—'} departure · {latest.status}
            </p>
          </div>
          <div className="home-recent-actions">
            <button type="button" className="btn" onClick={() => navigate(`/trip/${latest.tripId}`)}>
              Open trip
            </button>
            <button type="button" className="btn-outline" onClick={() => navigate('/history')}>
              My Trips
            </button>
          </div>
        </section>
      )}

      <section className="home-explorer" aria-labelledby="home-explorer-title">
        <div className="home-explorer-col">
          <div className="home-section-head">
            <h2 id="home-explorer-title">Corridor quick search</h2>
            <button type="button" className="btn-ghost" onClick={() => navigate('/search')}>
              Full search
            </button>
          </div>
          <div className="home-list-grid">
            {POPULAR_ROUTES.map((route) => (
              <button
                key={`${route.from}-${route.to}`}
                type="button"
                className="home-list-item"
                onClick={() => openQuickRoute(route.from, route.to)}
              >
                <Icon name="route" size={20} />
                <span>
                  <strong>{route.label}</strong>
                  <small>{route.note}</small>
                </span>
                <span className="home-list-action">Check trains</span>
              </button>
            ))}
          </div>
        </div>

        <div className="home-explorer-col">
          <div className="home-section-head">
            <h2>Station explorer</h2>
            <button type="button" className="btn-ghost" onClick={() => navigate('/stations')}>
              All stations
            </button>
          </div>
          <div className="home-station-grid">
            {FEATURED_STATIONS.map((station) => (
              <button
                key={station.code}
                type="button"
                className="home-station-card"
                onClick={() => navigate(`/stations/${station.code}`)}
              >
                <span className="home-station-code">{station.code}</span>
                <span className="home-station-copy">
                  <strong>{station.name}</strong>
                  <small>{station.detail}</small>
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      <footer className="home-credits">
        <p>
          MAHSR Connect passenger demo · Hero artwork: local corridor asset (
          <code>/art/mahsr-hero-train.webp</code>). All schedules, fares, and alerts are simulated.
        </p>
      </footer>
    </div>
  );
}

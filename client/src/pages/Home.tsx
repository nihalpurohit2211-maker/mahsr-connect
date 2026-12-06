import Hero from '../components/Hero';
import Icon, { type IconName } from '../components/Icon';
import { useApp } from '../context/AppContext';
import { getHistory } from '../utils/history';
import { appendA11yQueryParams, loadAccessibilityProfile } from '../utils/a11yProfile';

interface UtilityTile {
  label: string;
  subtitle: string;
  to: string;
  icon: IconName;
}

const UTILITY_TILES: UtilityTile[] = [
  {
    label: 'Live Status',
    subtitle: 'Track active trip & platform',
    to: '/trip',
    icon: 'clock',
  },
  {
    label: 'Station Explorer',
    subtitle: 'Floor plans, lifts & exits',
    to: '/stations/BSR',
    icon: 'location',
  },
  {
    label: 'Services & Meals',
    subtitle: 'Onboard meals & transfers',
    to: '/services',
    icon: 'grid',
  },
  {
    label: 'Accessible Travel',
    subtitle: 'Step-free, contrast & care',
    to: '/settings',
    icon: 'accessibility',
  },
  {
    label: 'Travel Updates',
    subtitle: 'Platform & delay alerts',
    to: '/notifications',
    icon: 'bell',
  },
  {
    label: 'Help & 139',
    subtitle: 'Support, FAQ & RailMadad',
    to: '/support',
    icon: 'help',
  },
];

const POPULAR_ROUTES = [
  { from: 'BSR', to: 'ADI', label: 'Boisar to Ahmedabad', note: 'Direct bullet or via Surat' },
  { from: 'M', to: 'ADI', label: 'Mumbai BKC to Ahmedabad', note: 'High-speed corridor trunk' },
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
  const { user, scenario, a11y, activeTripId } = useApp();
  const history = getHistory(user);
  const latest = history[0];
  const recentTripId = activeTripId || latest?.tripId || null;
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

      {/* Do More With MAHSR Connect Utility Strip */}
      <section className="home-utility-section" aria-labelledby="home-utility-title">
        <div className="home-section-head">
          <h2 id="home-utility-title">Do More With MAHSR Connect</h2>
        </div>
        <div className="home-utility-grid">
          {UTILITY_TILES.map((tile) => (
            <button
              key={tile.label}
              type="button"
              className="home-utility-tile"
              onClick={() => navigate(tile.to)}
            >
              <span className="home-utility-icon">
                <Icon name={tile.icon} size={20} />
              </span>
              <span className="home-utility-copy">
                <strong>{tile.label}</strong>
                <small>{tile.subtitle}</small>
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Recent Journey (shown when activeTripId or recent history exists) */}
      {recentTripId && (
        <section className="home-recent" aria-labelledby="home-recent-title">
          <div className="home-recent-copy">
            <span className="home-section-label">Recent journey</span>
            <h2 id="home-recent-title">
              {latest ? `${latest.fromName} → ${latest.toName}` : `Active trip ${recentTripId}`}
            </h2>
            <p>
              {latest
                ? `${latest.date} · ${latest.dep || '—'} departure · ${latest.status}`
                : 'Resume your active corridor booking, live platform updates, and boarding pass.'}
            </p>
          </div>
          <div className="home-recent-actions">
            <button
              type="button"
              className="btn home-recent-primary"
              onClick={() => navigate(`/trip/${recentTripId}`)}
            >
              Open trip
            </button>
            <button
              type="button"
              className="btn-outline home-recent-secondary"
              onClick={() => navigate('/history')}
            >
              My Trips
            </button>
          </div>
        </section>
      )}

      {/* Popular Corridor Routes & Station Explorer */}
      <section className="home-explorer" aria-labelledby="home-explorer-title">
        <div className="home-explorer-col">
          <div className="home-section-head">
            <h2 id="home-explorer-title">Popular corridor routes</h2>
            <button type="button" className="btn-ghost home-section-more" onClick={() => navigate('/search')}>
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
            <button type="button" className="btn-ghost home-section-more" onClick={() => navigate('/stations')}>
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

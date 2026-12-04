import { useState, useEffect, useCallback } from 'react';
import { useApp } from './context/AppContext';

// ---------- minimal router ----------
type Route = { path: string; component: React.ComponentType<any> };
function matchRoute(pathname: string, routePath: string): RegExpMatchArray | null {
  const re = new RegExp('^' + routePath.replace(/:(\w+)/g, '([^/?#]+)') + '$');
  return re.exec(pathname);
}

// ---------- pages (lazy-loaded placeholders, filled in phases) ----------
import Home from './pages/Home';
import Search from './pages/Search';
import HelpMePlan from './pages/HelpMePlan';
import Results from './pages/Results';
import SeatSelection from './pages/SeatSelection';
import Review from './pages/Review';
import Ticket from './pages/Ticket';
import MyTrip from './pages/MyTrip';
import StationBoarding from './pages/StationBoarding';
import Onboard from './pages/Onboard';
import Arrival from './pages/Arrival';
import Guide from './pages/Guide';
import DemoControls from './components/DemoControls';

const ROUTES: Route[] = [
  { path: '/', component: Home },
  { path: '/search', component: Search },
  { path: '/plan', component: HelpMePlan },
  { path: '/results', component: Results },
  { path: '/seat', component: SeatSelection },
  { path: '/review', component: Review },
  { path: '/ticket/:id', component: Ticket },
  { path: '/trip/:id', component: MyTrip },
  { path: '/station/:id', component: StationBoarding },
  { path: '/onboard/:id', component: Onboard },
  { path: '/arrival/:id', component: Arrival },
  { path: '/guide', component: Guide },
];
function resolve(pathname: string) {
  for (const r of ROUTES) {
    const m = matchRoute(pathname, r.path);
    if (m) {
      const paramNames = Array.from(r.path.matchAll(/:(\w+)/g), (mm) => mm[1]);
      const params = Object.fromEntries(paramNames.map((name, i) => [name, m[i + 1]]));
      return { Component: r.component, params };
    }
  }
  return { Component: Home, params: {} };
}

export default function App() {
  const { ready } = useApp();
  const [pathname, setPathname] = useState(window.location.pathname);
  const navigate = useCallback((to: string) => { window.history.pushState({}, '', to); setPathname(window.location.pathname); }, []);
  useEffect(() => {
    const on = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  const { Component, params } = resolve(pathname);
  const tripId = sessionStorage.getItem('mahsr_booking_id');
  if (!ready) return null;
  return (
    <div className="shell">
      <header className="header">
        <div className="brand">
          <svg viewBox="0 0 52 28" aria-hidden="true"><path fill="#006B68" d="M2 22C17 17 30 0 43 5c4 2 6 6 8 11-11-7-20-6-31 0L4 25Z"/><path fill="#E79C27" d="M5 26c16-4 25-16 40-11-11-1-19 9-31 11Z"/></svg>
          MAHSR Connect
        </div>
        <nav className="nav">
          <a href="/trip/new" className={`nav-link ${pathname.startsWith('/trip') ? 'active' : ''}`} onClick={(e) => { e.preventDefault(); navigate('/trip/new'); }}>My Trip</a>
          <a href="/search" className={`nav-link ${pathname === '/search' ? 'active' : ''}`} onClick={(e) => { e.preventDefault(); navigate('/search'); }}>Find a train</a>
          <a href="/plan" className={`nav-link ${pathname === '/plan' ? 'active' : ''}`} onClick={(e) => { e.preventDefault(); navigate('/plan'); }}>Help me plan</a>
          <a href="#" className="nav-link utility" title="Voice guide">Voice guide</a>
          {tripId && <DemoControls tripId={tripId} navigate={navigate} />}
        </nav>
      </header>
      <main>
        <Component {...params} navigate={navigate} />
      </main>
    </div>
  );
}

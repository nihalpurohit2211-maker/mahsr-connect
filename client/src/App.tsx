import { useState, useEffect, useCallback, useRef } from 'react';
import { DEMO_SEQUENCE, useApp } from './context/AppContext';
import Home from './pages/Home';
import Search from './pages/Search';
import HelpMePlan from './pages/HelpMePlan';
import Results from './pages/Results';
import SeatSelection from './pages/SeatSelection';
import Review from './pages/Review';
import Ticket from './pages/Ticket';
import MyTrip from './pages/MyTrip';
import StationBoarding from './pages/StationBoarding';
import StationExplorer from './pages/StationExplorer';
import Onboard from './pages/Onboard';
import Arrival from './pages/Arrival';
import Guide from './pages/Guide';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import History from './pages/History';
import Settings from './pages/Settings';
import Notifications from './pages/Notifications';
import Support from './pages/Support';
import Services from './pages/Services';
import SharedTrip from './pages/SharedTrip';
import AppShell from './components/AppShell';
import Icon from './components/Icon';
import { SettingsModal } from './components/SettingsModal';
import NotificationToast from './components/NotificationToast';

type Route = { path: string; component: React.ComponentType<any> };

function matchRoute(pathname: string, routePath: string): RegExpMatchArray | null {
  const re = new RegExp('^' + routePath.replace(/:(\w+)/g, '([^/?#]+)') + '$');
  return re.exec(pathname);
}

const ROUTES: Route[] = [
  { path: '/', component: Home },
  { path: '/search', component: Search },
  { path: '/plan', component: HelpMePlan },
  { path: '/results', component: Results },
  { path: '/seat', component: SeatSelection },
  { path: '/review', component: Review },
  { path: '/ticket/:id', component: Ticket },
  { path: '/trip', component: MyTrip },
  { path: '/trip/:id', component: MyTrip },
  { path: '/stations', component: StationExplorer },
  { path: '/stations/:id', component: StationExplorer },
  { path: '/station/:id', component: StationBoarding },
  { path: '/onboard/:id', component: Onboard },
  { path: '/arrival/:id', component: Arrival },
  { path: '/guide', component: Guide },
  { path: '/login', component: Login },
  { path: '/dashboard', component: Dashboard },
  { path: '/history', component: History },
  { path: '/settings', component: Settings },
  { path: '/notifications', component: Notifications },
  { path: '/services', component: Services },
  { path: '/shared/:token', component: SharedTrip },
  { path: '/support', component: Support },
  { path: '/help', component: Support },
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

function pageSummary(pathname: string, tripId: string | null, platform: number, zone: string, delayMinutes: number): string {
  if (pathname === '/') {
    return 'Welcome to MAHSR Connect. Plan a journey on the Mumbai Ahmedabad corridor, compare bullet and regular trains, and see door to door fares.';
  }
  if (pathname === '/search') {
    return 'Find a train between Boisar, Surat, and Ahmedabad. Choose your date, rail mode, and home or onward travel.';
  }
  if (pathname === '/dashboard') {
    return 'Your travel dashboard. Journey statistics, badges, next trip, notifications and quick actions.';
  }
  if (pathname === '/history') {
    return 'Your journey history. Filter completed, upcoming, active and cancelled journeys, then open a live trip or ticket.';
  }
  if (pathname === '/settings') {
    return 'Settings. Change theme, reduce motion, notification preferences, journey defaults and privacy options.';
  }
  if (pathname === '/notifications') {
    return 'Notifications. Journey events, platform changes, delays and first run tips.';
  }
  if (pathname === '/support') {
    return 'Raise an issue. Choose a category, dictate or type your complaint, and prepare an email draft to send from your own email app.';
  }
  if (pathname === '/plan' || pathname === '/guide') {
    return 'Assisted planning and voice guide. Type a plain-language request or tap a question chip.';
  }
  if (pathname === '/results') {
    return 'Compare matching journeys by cheapest door total, earliest arrival, or least effort. Select an option to inspect the route map, then continue to seats.';
  }
  if (pathname === '/seat') {
    return 'Choose your coach and seat. Gold marks your selected seat; crossed-out seats are taken.';
  }
  if (pathname === '/review') {
    return 'Review your passenger details, rail fare, and external travel estimates before confirming.';
  }
  if (pathname.startsWith('/trip') || pathname.startsWith('/station')) {
    const delayNote = delayMinutes > 0 ? ` Current delay is ${delayMinutes} minutes.` : '';
    return tripId
      ? `My Trip ${tripId}. Current boarding is Platform ${platform}, Zone ${zone}.${delayNote}`
      : 'No active trip yet. Search for a train to start your sample journey.';
  }
  if (pathname.startsWith('/onboard')) {
    return `On board. Check your next stop, expected arrival, and onward connection.${delayMinutes > 0 ? ` Running ${delayMinutes} minutes late.` : ''}`;
  }
  if (pathname.startsWith('/arrival')) {
    return 'Arrived at Ahmedabad. Follow Exit 2 to Bay B for your onward bus or cab.';
  }
  return 'MAHSR Connect sample journey.';
}

export default function App() {
  const {
    ready,
    activeTripId,
    demoState,
    demoActions,
    speak,
    stopSpeaking,
    speaking,
    ttsSupported,
    lang,
    t,
  } = useApp();
  const [location, setLocation] = useState(() => ({
    pathname: window.location.pathname,
    search: window.location.search,
  }));
  const { pathname, search } = location;
  const mainRef = useRef<HTMLElement>(null);
  const isFirstRender = useRef(true);
  const demoStepRunning = useRef(false);
  const [demoError, setDemoError] = useState('');
  const [demoPulse, setDemoPulse] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const fullDemo = new URLSearchParams(search).get('demo') === 'full';

  const navigate = useCallback((to: string) => {
    window.history.pushState({}, '', to);
    setLocation({ pathname: window.location.pathname, search: window.location.search });
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const onPop = () => setLocation({ pathname: window.location.pathname, search: window.location.search });
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const focusSearch = useCallback(() => {
    if (window.location.pathname !== '/search') {
      navigate('/search');
    }
    window.setTimeout(() => {
      const target = document.querySelector<HTMLElement>('#search-from');
      target?.focus();
      target?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 120);
  }, [navigate]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        focusSearch();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'b') {
        event.preventDefault();
        if (window.location.pathname === '/guide') {
          window.dispatchEvent(new CustomEvent('mahsr:voice-spacebar'));
        } else {
          navigate('/guide?autostart=1');
        }
        return;
      }
      if (event.code === 'Space' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        const target = event.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase() || '';
        const isInteractive =
          tag === 'input' ||
          tag === 'textarea' ||
          tag === 'select' ||
          tag === 'button' ||
          tag === 'a' ||
          Boolean(target?.isContentEditable) ||
          Boolean(target?.closest('button, a, [role="button"], [role="tab"], [role="checkbox"], [role="switch"]'));
        if (isInteractive) return;
        event.preventDefault();
        if (window.location.pathname === '/guide') {
          window.dispatchEvent(new CustomEvent('mahsr:voice-spacebar'));
        } else {
          navigate('/guide?autostart=1');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusSearch, navigate]);

  useEffect(() => {
    if (!ready || !fullDemo || !pathname.startsWith('/ticket/') || !activeTripId || demoError) return;
    if (decodeURIComponent(pathname.slice('/ticket/'.length)) !== activeTripId) return;
    if (demoState.stageIndex >= DEMO_SEQUENCE.length) return;
    if (demoStepRunning.current) return;
    const timer = window.setTimeout(async () => {
      demoStepRunning.current = true;
      try {
        await demoActions.nextEvent(activeTripId);
      } catch (error) {
        setDemoError(error instanceof Error ? error.message : 'Demo sequence failed');
      } finally {
        demoStepRunning.current = false;
        setDemoPulse((pulse) => pulse + 1);
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [ready, pathname, fullDemo, activeTripId, demoState.stageIndex, demoActions, demoError, demoPulse]);

  useEffect(() => {
    if (!ready) return;
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const h1 = mainRef.current?.querySelector('h1') as HTMLElement | null;
    const target = h1 || mainRef.current;
    if (target) {
      if (!target.hasAttribute('tabindex')) {
        target.setAttribute('tabindex', '-1');
      }
      target.focus({ preventScroll: true });
    }
  }, [pathname, search, ready]);

  if (!ready) return null;

  const { Component, params } = resolve(pathname);
  const tripId = activeTripId;
  const tripHref = tripId ? `/trip/${tripId}` : '/trip';

  const isFullBleedSearch = pathname === '/search';
  const bookingSteps = [
    { path: '/results', label: t('booking.trains') },
    { path: '/seat', label: t('booking.seats') },
    { path: '/review', label: t('booking.review') },
    { path: '/ticket', label: t('booking.ticket') },
  ];
  const bookingStep = bookingSteps.findIndex(({ path }) => pathname === path || pathname.startsWith(path + '/'));
  const pageKey = `${pathname}${
    pathname === '/results' || pathname === '/search' ? search : ''
  }`;

  const handleVoiceToggle = () => {
    if (!ttsSupported) {
      navigate('/guide');
      return;
    }
    if (speaking) {
      stopSpeaking();
    } else {
      speak(
        pageSummary(
          pathname,
          tripId,
          demoState.platform,
          demoState.platform === 2 ? 'B' : 'D',
          demoState.delayMinutes
        )
      );
    }
  };

  const bookingProgress =
    bookingStep >= 0 ? (
      <ol className="booking-progress" aria-label={t('booking.progress')}>
        {bookingSteps.map((step, index) => {
          const done = index < bookingStep;
          return (
            <li
              key={step.path}
              aria-current={index === bookingStep ? 'step' : undefined}
              className={done ? 'is-complete' : undefined}
            >
              <span className="booking-step-index" aria-hidden="true">
                {done ? <Icon name="check" size={14} /> : index + 1}
              </span>
              <span className="booking-step-label">
                {step.label}
                <small aria-hidden="true">
                  {index + 1}/{bookingSteps.length}
                </small>
              </span>
            </li>
          );
        })}
      </ol>
    ) : null;

  return (
    <>
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <AppShell
        pathname={pathname}
        navigate={navigate}
        tripHref={tripHref}
        activeTripId={activeTripId}
        speaking={speaking}
        onVoiceToggle={handleVoiceToggle}
        onOpenSettings={() => setSettingsOpen(true)}
        demoError={demoError}
        bookingProgress={bookingProgress}
        isFullBleed={isFullBleedSearch}
        mainRef={mainRef}
      >
        <div key={pageKey} className="page-transition">
          <Component {...params} navigate={navigate} />
        </div>
      </AppShell>
      <NotificationToast navigate={navigate} />
    </>
  );
}

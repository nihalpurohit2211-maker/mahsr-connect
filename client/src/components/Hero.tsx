import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useApp } from '../context/AppContext';
import { translateStation } from '../i18n/translations';
import {
  A11Y_PROFILE_EVENT,
  appendA11yQueryParams,
  loadAccessibilityProfile,
  type AccessibilityProfile,
} from '../utils/a11yProfile';
import Icon from './Icon';

export interface HeroProps {
  navigate: (to: string) => void;
}

interface StationOption {
  code: string;
  name: string;
}

const DEFAULT_STATIONS: StationOption[] = [
  { code: 'M', name: 'Mumbai BKC' },
  { code: 'THN', name: 'Thane' },
  { code: 'VIR', name: 'Virar' },
  { code: 'BSR', name: 'Boisar' },
  { code: 'VAP', name: 'Vapi' },
  { code: 'BLM', name: 'Bilimora' },
  { code: 'SRT', name: 'Surat' },
  { code: 'BRC', name: 'Bharuch' },
  { code: 'VDD', name: 'Vadodara' },
  { code: 'AND', name: 'Anand' },
  { code: 'ADI', name: 'Ahmedabad' },
  { code: 'SBR', name: 'Sabarmati' },
];

const MIN_DATE = '2027-01-28';
const MAX_DATE = '2027-03-29';
const DEFAULT_DATE = '2027-01-29';

export default function Hero({ navigate }: HeroProps) {
  const { scenario, user, lang, a11y } = useApp();
  const [profile, setProfile] = useState<AccessibilityProfile>(() => loadAccessibilityProfile());

  useEffect(() => {
    const onProfileChange = (event: Event) => {
      const detail = (event as CustomEvent<AccessibilityProfile>).detail;
      if (detail) {
        setProfile(detail);
      } else {
        setProfile(loadAccessibilityProfile());
      }
    };
    window.addEventListener(A11Y_PROFILE_EVENT, onProfileChange);
    return () => window.removeEventListener(A11Y_PROFILE_EVENT, onProfileChange);
  }, []);

  const stations: StationOption[] = useMemo(() => {
    if (scenario?.stations?.length) {
      return scenario.stations.map(([code, name]) => ({ code, name }));
    }
    return DEFAULT_STATIONS;
  }, [scenario]);

  const [from, setFrom] = useState('BSR');
  const [to, setTo] = useState('ADI');
  const [date, setDate] = useState(scenario?.date || DEFAULT_DATE);
  const [party, setParty] = useState('1');
  const [mode, setMode] = useState<'both' | 'bullet' | 'regular'>('both');
  const [formError, setFormError] = useState('');

  const stepFreeActive = a11y.stepFree || profile.stepFreeRequired;

  const handleSwap = () => {
    setFrom(to);
    setTo(from);
    setFormError('');
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (from === to) {
      setFormError('Select different origin and destination stations.');
      return;
    }
    setFormError('');

    const params = new URLSearchParams({
      from,
      to,
      date: date || DEFAULT_DATE,
      party,
      mode,
    });

    appendA11yQueryParams(params, profile);
    if (stepFreeActive) {
      params.set('stepFree', 'true');
    }

    navigate(`/results?${params.toString()}`);
  };

  return (
    <section className="home-hero" aria-labelledby="home-hero-title">
      <div className="home-hero-grid">
        <div className="home-hero-main">
          <div className="home-hero-header">
            <span className="home-kicker">Mumbai–Ahmedabad High-Speed Rail</span>
            <h1 id="home-hero-title" className="home-hero-title">
              Plan your corridor journey
            </h1>
            <p className="home-hero-lede">
              Compare bullet and regular trains, include first and last mile travel, and view
              door-to-door fares before you book.
              {user ? ` Signed in as ${user.name.split(' ')[0]}.` : ''}
            </p>
          </div>

          <form className="home-planner" onSubmit={handleSubmit} aria-label="Quick journey planner">
            <div className="home-planner-route">
              <div className="home-field">
                <label htmlFor="home-from">From</label>
                <select
                  id="home-from"
                  value={from}
                  onChange={(e) => {
                    setFrom(e.target.value);
                    setFormError('');
                  }}
                >
                  {stations.map((station) => (
                    <option key={station.code} value={station.code}>
                      {translateStation(lang, station.code) || station.name} ({station.code})
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                className="home-swap-btn"
                onClick={handleSwap}
                aria-label="Swap origin and destination stations"
                title="Swap stations"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M7 16V4m0 0-3 3m3-3 3 3M17 8v12m0 0 3-3m-3 3-3-3" />
                </svg>
              </button>

              <div className="home-field">
                <label htmlFor="home-to">To</label>
                <select
                  id="home-to"
                  value={to}
                  onChange={(e) => {
                    setTo(e.target.value);
                    setFormError('');
                  }}
                >
                  {stations.map((station) => (
                    <option key={station.code} value={station.code}>
                      {translateStation(lang, station.code) || station.name} ({station.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="home-planner-meta">
              <div className="home-field">
                <label htmlFor="home-date">Travel date</label>
                <input
                  id="home-date"
                  type="date"
                  min={MIN_DATE}
                  max={MAX_DATE}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>

              <div className="home-field">
                <label htmlFor="home-party">Passengers</label>
                <select id="home-party" value={party} onChange={(e) => setParty(e.target.value)}>
                  <option value="1">1 Adult</option>
                  <option value="2">2 Adults</option>
                  <option value="3">3 Adults</option>
                  <option value="4">4 Adults</option>
                  <option value="5">5 Adults</option>
                  <option value="6">6 Adults</option>
                </select>
              </div>

              <div className="home-field">
                <label htmlFor="home-mode">Train type</label>
                <select
                  id="home-mode"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as 'both' | 'bullet' | 'regular')}
                >
                  <option value="both">All trains</option>
                  <option value="bullet">Bullet (HSR)</option>
                  <option value="regular">Regular rail</option>
                </select>
              </div>
            </div>

            {formError && (
              <p className="home-form-error" role="alert">
                {formError}
              </p>
            )}

            {stepFreeActive && (
              <div className="home-a11y-banner">
                <Icon name="accessibility" size={16} />
                <span>Step-free routing and saved accessibility constraints will be applied.</span>
                <button
                  type="button"
                  className="home-a11y-link"
                  onClick={() => navigate('/settings')}
                >
                  Edit preferences
                </button>
              </div>
            )}

            <div className="home-planner-actions">
              <button type="submit" className="btn home-cta-primary">
                <Icon name="search" size={18} />
                <span>Search Trains</span>
              </button>
              <button
                type="button"
                className="btn-outline home-cta-voice"
                onClick={() => navigate('/guide')}
              >
                <Icon name="mic" size={18} />
                <span>Voice Booking</span>
              </button>
              <button
                type="button"
                className="btn-ghost home-cta-plain"
                onClick={() => navigate('/plan')}
              >
                Plan in plain words
              </button>
            </div>
          </form>
        </div>

        <figure className="home-hero-visual">
          <div className="hero-photo-frame">
            <img
              src="/art/mahsr-hero-train.webp"
              alt="High-speed train on the Mumbai–Ahmedabad corridor"
              width="1374"
              height="1145"
            />
          </div>
          <figcaption className="hero-photo-caption">
            Mumbai–Ahmedabad High-Speed Rail corridor · Demo operating window 28 Jan – 29 Mar 2027
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

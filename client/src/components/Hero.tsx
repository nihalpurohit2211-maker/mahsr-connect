import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useApp } from '../context/AppContext';
import { translateStation } from '../i18n/translations';
import {
  A11Y_PROFILE_EVENT,
  appendA11yQueryParams,
  loadAccessibilityProfile,
  saveAccessibilityProfile,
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

const MIN_DATE = '2027-01-29';
const MAX_DATE = '2027-03-29';
const DEFAULT_DATE = '2027-01-29';

function readSavedAddress(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem('mahsr_demo_address')?.trim() || '';
  } catch {
    return '';
  }
}

export default function Hero({ navigate }: HeroProps) {
  const { scenario, user, lang, a11y, setStepFreeGlobal } = useApp();
  const [profile, setProfile] = useState<AccessibilityProfile>(() => loadAccessibilityProfile());
  const [savedAddress] = useState<string>(() => readSavedAddress());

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
  const [date, setDate] = useState(() => {
    const d = scenario?.date || DEFAULT_DATE;
    return d < MIN_DATE ? MIN_DATE : d > MAX_DATE ? MAX_DATE : d;
  });
  const [party, setParty] = useState('1');
  const [mode, setMode] = useState<'both' | 'bullet' | 'regular'>('bullet');
  const [formError, setFormError] = useState('');

  const stepFreeActive = a11y.stepFree || profile.stepFreeRequired;

  const handleSwap = () => {
    setFrom(to);
    setTo(from);
    setFormError('');
  };

  const toggleStepFree = () => {
    const next = !stepFreeActive;
    setStepFreeGlobal(next);
    const updated = saveAccessibilityProfile({
      ...profile,
      stepFreeRequired: next,
    });
    setProfile(updated);
  };

  const toggleWheelchairSpace = () => {
    const next = !profile.wheelchairSpaceRequired;
    const updated = saveAccessibilityProfile({
      ...profile,
      wheelchairSpaceRequired: next,
    });
    setProfile(updated);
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
    <section className="home-hero-shell" aria-labelledby="home-hero-title">
      {/* Top Navy Banner + Restrained Existing Hero Art */}
      <div className="home-navy-banner">
        <div className="home-banner-copy">
          <span className="home-banner-kicker">MAHSR Connect · Corridor Portal</span>
          <h1 id="home-hero-title" className="home-banner-title">
            Mumbai–Ahmedabad High-Speed Rail
          </h1>
          <p className="home-banner-subtitle">
            Compare bullet and corridor rail, include first and last mile travel, and view
            door-to-door fares before you book.
          </p>

          {(user || savedAddress) && (
            <div className="home-banner-meta">
              {user && (
                <span className="home-banner-meta-item">
                  <Icon name="user" size={16} />
                  <span>Welcome back, {user.name.split(' ')[0]}</span>
                </span>
              )}
              {savedAddress && (
                <span className="home-banner-meta-item">
                  <Icon name="pin" size={16} />
                  <span>Pickup: {savedAddress}</span>
                </span>
              )}
            </div>
          )}
        </div>

        <figure className="home-banner-art">
          <img
            src="/art/mahsr-hero-train.webp"
            alt="High-speed train on the Mumbai–Ahmedabad corridor"
            width="1374"
            height="1145"
          />
        </figure>
      </div>

      {/* Ixigo-style Unified Booking Card */}
      <div className="home-booking-card">
        <div className="home-mode-tabs" role="tablist" aria-label="Booking modes and tools">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'bullet'}
            className={`home-mode-tab${mode === 'bullet' ? ' is-active' : ''}`}
            onClick={() => setMode('bullet')}
          >
            <Icon name="train" size={18} />
            <span>Bullet Trains (HSR)</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode !== 'bullet'}
            className={`home-mode-tab${mode !== 'bullet' ? ' is-active' : ''}`}
            onClick={() => setMode('both')}
          >
            <Icon name="route" size={18} />
            <span>All Corridor Rail</span>
          </button>

          <button
            type="button"
            className="home-mode-tab"
            onClick={() => navigate('/guide')}
          >
            <Icon name="mic" size={18} />
            <span>Voice Booking</span>
          </button>

          <button
            type="button"
            className="home-mode-tab"
            onClick={() => navigate('/stations/BSR')}
          >
            <Icon name="location" size={18} />
            <span>Station Maps</span>
          </button>

          <button
            type="button"
            className="home-mode-tab"
            onClick={() => navigate('/services')}
          >
            <Icon name="grid" size={18} />
            <span>Services &amp; Meals</span>
          </button>
        </div>

        <form className="home-booking-form" onSubmit={handleSubmit} aria-label="Train search">
          <div className="home-search-bar">
            <div className="home-search-field home-search-from">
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

            <div className="home-search-field home-search-to">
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

            <div className="home-search-field home-search-date">
              <label htmlFor="home-date">Travel Date</label>
              <input
                id="home-date"
                type="date"
                min={MIN_DATE}
                max={MAX_DATE}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>

            <div className="home-search-field home-search-party-mode">
              <label htmlFor="home-party">Passengers &amp; Mode</label>
              <div className="home-party-mode-pair">
                <select
                  id="home-party"
                  aria-label="Passengers"
                  value={party}
                  onChange={(e) => setParty(e.target.value)}
                >
                  <option value="1">1 Adult</option>
                  <option value="2">2 Adults</option>
                  <option value="3">3 Adults</option>
                  <option value="4">4 Adults</option>
                  <option value="5">5 Adults</option>
                  <option value="6">6 Adults</option>
                </select>
                <select
                  id="home-mode"
                  aria-label="Train mode"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as 'both' | 'bullet' | 'regular')}
                >
                  <option value="bullet">Bullet (HSR)</option>
                  <option value="both">All Rail</option>
                  <option value="regular">Regular</option>
                </select>
              </div>
            </div>

            <button type="submit" className="home-search-cta">
              <span>Search Trains</span>
              <Icon name="chevron-right" size={18} />
            </button>
          </div>

          {formError && (
            <p className="home-form-error" role="alert">
              {formError}
            </p>
          )}

          {/* Quick Preferences / Accessibility Strip */}
          <div className="home-pref-strip" aria-label="Quick journey preferences">
            <div className="home-pref-toggles">
              <button
                type="button"
                className={`home-pref-toggle${stepFreeActive ? ' is-active' : ''}`}
                aria-pressed={stepFreeActive}
                onClick={toggleStepFree}
              >
                <Icon name="accessibility" size={16} />
                <span>Step-Free Route</span>
              </button>

              <button
                type="button"
                className={`home-pref-toggle${profile.wheelchairSpaceRequired ? ' is-active' : ''}`}
                aria-pressed={profile.wheelchairSpaceRequired}
                onClick={toggleWheelchairSpace}
              >
                <Icon name="seat" size={16} />
                <span>Wheelchair Space</span>
              </button>
            </div>

            <div className="home-pref-links">
              <button
                type="button"
                className="home-pref-link"
                onClick={() => navigate('/guide')}
              >
                <Icon name="mic" size={16} />
                <span>Voice Booking</span>
              </button>

              <button
                type="button"
                className="home-pref-link"
                onClick={() => navigate('/plan')}
              >
                <Icon name="route" size={16} />
                <span>Plan in Plain Words</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import './travel.css';
import Alerts from '../components/Alerts';
import Icon from '../components/Icon';

const STOPS: Record<string, string> = {
  M: 'Mumbai BKC',
  THN: 'Thane',
  VIR: 'Virar',
  BSR: 'Boisar',
  VAP: 'Vapi',
  BLM: 'Bilimora',
  SRT: 'Surat',
  BRC: 'Bharuch',
  VDD: 'Vadodara',
  AND: 'Anand',
  ADI: 'Ahmedabad',
  SBR: 'Sabarmati',
};

function toMinutes(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
  if (!m) return 0;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function addMinutes(hhmm: string, mins: number): string {
  if (!mins) return hhmm;
  let t = toMinutes(hhmm) + mins;
  while (t < 0) t += 1440;
  t = t % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

export default function Arrival({ id, navigate }: { id: string; navigate: (to: string) => void }) {
  const {
    scenario,
    trip,
    refreshTrip,
    demoState,
    speak,
    stopSpeaking,
    speaking,
    ttsSupported,
    lastSpoken,
    lang,
    t,
  } = useApp();

  const [busy, setBusy] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setBusy(true);
    refreshTrip(id)
      .catch(() => {})
      .finally(() => setBusy(false));
  }, [id, refreshTrip]);

  const legs = trip?.legs || [];
  const last = legs[legs.length - 1];
  const destinationName = STOPS[last?.toStation || 'ADI'] || 'Ahmedabad';

  const arrInfo = scenario?.arrival || { exit: 'Exit 2', pickup: 'Bay B', minutes: 4 };
  const lastMile = scenario?.lastMile;
  const exitLabel = arrInfo.exit || 'Exit 2';
  const pickupBay = arrInfo.pickup || 'Bay B';
  const exitWalk = lastMile?.exitWalkMinutes ?? arrInfo.minutes ?? 4;
  const pickupPoint = `${destinationName} ${exitLabel}, ${pickupBay}`;

  const delayMinutes = trip?.delayMinutes ?? demoState.delayMinutes ?? 0;
  const baseArr = last?.arr || '11:00';
  const actualArr = addMinutes(baseArr, delayMinutes);

  const busName = lastMile?.bus?.name || 'Local A2';
  const busFare = lastMile?.bus?.fare ?? 30;
  const busRide = lastMile?.bus?.rideMinutes ?? 20;
  const busWalkHome = lastMile?.bus?.walkHomeMinutes ?? 5;
  const busDepartures = lastMile?.bus?.departures || ['11:06', '11:26', '11:46', '12:06'];

  const normalReachMin = toMinutes(baseArr) + exitWalk;
  const actualReachMin = toMinutes(actualArr) + exitWalk;
  const normalBusDep = busDepartures.find((d) => toMinutes(d) >= normalReachMin) || busDepartures[0];
  const actualBusDep =
    busDepartures.find((d) => toMinutes(d) >= actualReachMin) ||
    busDepartures[busDepartures.length - 1];
  const missedBus = delayMinutes > 0 && actualBusDep !== normalBusDep;
  const homeEta = addMinutes(actualBusDep, busRide + busWalkHome);

  const cabUrl = lastMile?.cab?.externalUrl || 'https://www.rapido.bike/';
  const cabFare = lastMile?.cab?.estimatedFare ?? 180;
  const cabPickupMin = lastMile?.cab?.pickupMinutes ?? 5;
  const cabDriveMin = lastMile?.cab?.driveMinutes ?? 18;

  const spokenText = useMemo(() => {
    const busSentence = missedBus
      ? `${delayMinutes} minute rail delay means you missed the ${normalBusDep} ${busName} bus. Next bus departs at ${actualBusDep}, home ETA ${homeEta}.`
      : `Next ${busName} bus departs at ${actualBusDep} from ${pickupBay}, fare ${busFare} rupees, home ETA ${homeEta}.`;
    return `You have arrived at ${destinationName}. Follow signs to ${exitLabel}, ${pickupBay}, about a ${exitWalk} minute walk. ${busSentence} Or copy pickup point ${pickupPoint} for a cab.`;
  }, [
    missedBus,
    delayMinutes,
    normalBusDep,
    busName,
    actualBusDep,
    homeEta,
    pickupBay,
    busFare,
    destinationName,
    exitLabel,
    exitWalk,
    pickupPoint,
  ]);

  const copyPickup = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(pickupPoint);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(true);
    }
  };

  const finishTrip = () => {
    try {
      sessionStorage.removeItem('mahsr_stage');
    } catch {
      // ignore
    }
    navigate('/');
  };

  if (busy) {
    return (
      <div className="card">
        <div className="card-body empty">Loading arrival details…</div>
      </div>
    );
  }

  return (
    <div className="travel-page">
      <section className="travel-section" aria-label="Arrival and onward travel">
        <div className="travel-sign">
          <div>
            <span className="travel-sim-badge travel-mb-sm">
              <Icon name="location" size={14} />
              Arrival &amp; onward handoff · Simulated
            </span>
            <h1>{exitLabel} · {pickupBay}</h1>
            <p className="travel-sign-context">
              {destinationName} · {t('arrival.title', { exit: exitLabel, bay: pickupBay })} at {actualArr} IST
              {delayMinutes > 0 ? ` (+${delayMinutes} min)` : ''}
            </p>
            <p className="travel-sign-route">
              {lang === 'en'
                ? `${exitWalk}-minute exit walk to pickup bay · Final destination: ${lastMile?.to || 'Sample home, Ahmedabad'}`
                : `${t('arrival.exitWalk', { min: exitWalk })} (${exitWalk} min) · ${lastMile?.to || 'Sample home, Ahmedabad'}`}
            </p>
          </div>
          <div className="travel-sign-actions">
            <button type="button" className="btn" onClick={finishTrip}>
              <Icon name="home" size={18} />
              {t('arrival.imHome')}
            </button>
            <button
              type="button"
              className="btn-outline"
              onClick={() => navigate(`/ticket/${id}`)}
            >
              <Icon name="ticket" size={18} />
              Reopen ticket / QR
            </button>
            <button
              type="button"
              className={speaking ? 'btn' : 'btn-ghost'}
              onClick={() => (speaking ? stopSpeaking() : speak(spokenText))}
            >
              <Icon name={speaking ? 'audio-off' : 'audio'} size={18} />
              {speaking ? t('trip.stopReading') : t('trip.speak')}
            </button>
          </div>
        </div>

        <div className="travel-body">
          {missedBus && (
            <div className="status warn travel-mt-0 travel-mb-md" role="status">
              <span className="travel-inline-icon">
                <Icon name="alert" size={18} />
                <strong>
                  {delayMinutes} min rail delay: missed {normalBusDep} {busName}; next reachable bus{' '}
                  {actualBusDep}, home ETA {homeEta}.
                </strong>
              </span>
            </div>
          )}

          <section className="travel-panel travel-exit" aria-labelledby="exit-directions-title">
            <div className="travel-row-between travel-mb-sm">
              <h2 id="exit-directions-title" className="travel-mb-0">Walk to your pickup point</h2>
              <span className="travel-sim-badge">Exit &amp; bay guide</span>
            </div>
            <ol className="travel-exit-steps">
              <li><span>From the train</span><strong>{destinationName}</strong></li>
              <li><span>Follow station signs</span><strong>{exitLabel}</strong></li>
              <li><span>Pickup · {exitWalk} min walk</span><strong>{pickupBay}</strong></li>
            </ol>
          </section>

          <div className="travel-columns travel-columns--arrival">
            {/* Onward public bus */}
            <div className="travel-panel">
              <div className="travel-row-between travel-mb-sm">
                <h2 className="travel-mb-0 travel-inline-icon">
                  <Icon name="bus" size={20} />
                  {busName} public bus
                </h2>
                <span className="travel-sim-badge">Estimated · Paid separately</span>
              </div>
              <p className="travel-departure tabular">Departs at <strong>{actualBusDep} IST</strong></p>
              <div className="breakdown-row">
                <span>Exit &amp; pickup bay</span>
                <strong>
                  {exitLabel}, {pickupBay} ({exitWalk} min walk)
                </strong>
              </div>
              <div className="breakdown-row">
                <span>Estimated bus fare (paid separately)</span>
                <strong className="tabular">₹{busFare}</strong>
              </div>
              <div className="breakdown-row">
                <span>Ride + walk home (estimate)</span>
                <span className="tabular">
                  {busRide} min ride + {busWalkHome} min walk
                </span>
              </div>
              <div className="breakdown-row total travel-no-border">
                <span>Estimated home arrival</span>
                <span className="tabular">{homeEta}</span>
              </div>
            </div>

            {/* Cab handoff */}
            <div className="travel-panel">
              <div className="travel-row-between travel-mb-sm">
                <h2 className="travel-mb-0 travel-inline-icon">
                  <Icon name="location" size={20} />
                  Continue by cab
                </h2>
                <span className="travel-sim-badge">External estimate</span>
              </div>
              <p className="travel-mb-sm">
                Estimated fare <strong className="tabular">~₹{cabFare}</strong> ·{' '}
                {cabPickupMin} min pickup + {cabDriveMin} min drive. External fare is not added to
                your rail payment.
              </p>

              <div className="travel-pickup-box">
                <div>
                  <div className="travel-text-muted">Pickup point</div>
                  <strong>{pickupPoint}</strong>
                </div>
                <button type="button" className="btn-outline" onClick={copyPickup}>
                  <Icon name={copied ? 'check' : 'location'} size={16} />
                  {copied ? 'Copied' : t('arrival.copyPickup')}
                </button>
              </div>

              <a
                href={cabUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-outline travel-btn-full"
              >
                {t('arrival.openRapido')}
                <Icon name="chevron-right" size={16} />
              </a>
              <p className="travel-text-note">
                External link only — no cab availability or ride confirmation is claimed.
              </p>
            </div>
          </div>

          {/* Voice text fallback */}
          <div className="status travel-mt-md" aria-live="polite">
            <strong>Voice / text guide:</strong> {lastSpoken || spokenText}
            {!ttsSupported && ' (Speech synthesis unavailable — text fallback active.)'}
          </div>

          <div className="travel-row-between travel-mt-lg">
            <div className="travel-actions-row">
              <button type="button" className="btn" onClick={finishTrip}>
                <Icon name="check" size={18} />
                {t('arrival.imHome')}
              </button>
              <button type="button" className="btn-outline" onClick={() => navigate('/services')}>
                <Icon name="grid" size={16} />
                Lost &amp; found / Services
              </button>
              <button type="button" className="btn-outline" onClick={() => navigate('/support')}>
                <Icon name="help" size={16} />
                Support
              </button>
            </div>
            <span className="travel-text-muted">
              All operations simulated. No real messages or bookings are sent.
            </span>
          </div>
        </div>
      </section>

      <Alerts tripId={id} />
    </div>
  );
}

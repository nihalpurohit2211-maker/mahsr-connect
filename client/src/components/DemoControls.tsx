import { useState, useCallback, useEffect, useRef } from 'react';
import { DEMO_SEQUENCE, useApp } from '../context/AppContext';
import Icon from './Icon';

export interface DemoControlsProps {
  tripId?: string;
  navigate: (to: string) => void;
}

const FAST_FORWARD_INTERVAL_MS = 2200;

export default function DemoControls({ tripId: propTripId, navigate }: DemoControlsProps) {
  const { activeTripId, trip, clock, demoState, demoActions } = useApp();
  const tripId = propTripId || activeTripId || '';

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [autoPlay, setAutoPlay] = useState(false);
  const [noBookingNotice, setNoBookingNotice] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [message, setMessage] = useState('');
  const toggleBtnRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const wasOpenRef = useRef(false);
  const busyRef = useRef(false);
  const autoPlayRef = useRef(false);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  useEffect(() => {
    autoPlayRef.current = autoPlay;
  }, [autoPlay]);

  useEffect(() => {
    if (tripId) {
      setNoBookingNotice(false);
    } else if (autoPlay) {
      setAutoPlay(false);
    }
  }, [tripId, autoPlay]);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('mahsr:demo-autoplay-changed', {
        detail: {
          autoPlay,
          stageIndex: demoState.stageIndex,
          total: DEMO_SEQUENCE.length,
          hasTrip: Boolean(tripId),
        },
      })
    );
  }, [autoPlay, demoState.stageIndex, tripId]);

  useEffect(() => {
    if (open) {
      drawerRef.current?.focus();
    } else if (wasOpenRef.current) {
      toggleBtnRef.current?.focus();
    }
    wasOpenRef.current = open;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const status = trip?.status || 'confirmed';
  const isBoarded = status === 'boarded';
  const isArrived = status === 'arrived';

  const nextStep = DEMO_SEQUENCE[demoState.stageIndex] || null;
  const sequenceComplete = demoState.stageIndex >= DEMO_SEQUENCE.length;

  const platformDisabledReason = !tripId
    ? 'Book or open a trip first'
    : isBoarded || isArrived
    ? 'Already on board — platform change unavailable'
    : '';

  const delayDisabledReason = !tripId
    ? 'Book or open a trip first'
    : isArrived
    ? 'Trip already arrived'
    : '';

  const liftDisabledReason = !tripId
    ? 'Book or open a trip first'
    : isBoarded || isArrived
    ? 'Station lift only applies before boarding'
    : '';

  const connectionDisabledReason = !tripId
    ? 'Book or open a trip first'
    : isArrived
    ? 'Trip already arrived'
    : demoState.connectionUnavailable
    ? 'Connection already marked unavailable'
    : '';

  const nextDisabledReason = !nextStep
    ? 'All demo events completed — reset to replay'
    : !tripId && demoState.stageIndex >= 2
    ? 'Book a trip to continue past 08:05'
    : '';

  const runSingleStep = useCallback(
    async (navigateOnMilestone: boolean) => {
      if (busyRef.current) return false;
      busyRef.current = true;
      setBusy(true);
      setMessage('');
      try {
        const step = await demoActions.nextEvent(tripId || undefined);
        if (step) {
          setMessage(`Applied: ${step.label}`);
          if (navigateOnMilestone && tripId) {
            if (step.type === 'board') {
              navigate('/onboard/' + tripId);
            } else if (step.type === 'arrive') {
              navigate('/arrival/' + tripId);
            }
          }
          return true;
        }
        return false;
      } catch (e: unknown) {
        setMessage('Demo control failed: ' + (e instanceof Error ? e.message : String(e)));
        setAutoPlay(false);
        return false;
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [demoActions, tripId, navigate]
  );

  const handleNextEvent = useCallback(async () => {
    if (busy || nextDisabledReason) return;
    if (autoPlay) setAutoPlay(false);
    await runSingleStep(true);
  }, [busy, nextDisabledReason, autoPlay, runSingleStep]);

  const startFastForward = useCallback(() => {
    if (!tripId) {
      setNoBookingNotice(true);
      setAutoPlay(false);
      return;
    }
    if (sequenceComplete) {
      setMessage('All 7 demo stages completed — reset demo to replay.');
      setAutoPlay(false);
      return;
    }
    setNoBookingNotice(false);
    setAutoPlay(true);
  }, [tripId, sequenceComplete]);

  const toggleFastForward = useCallback(() => {
    if (autoPlay) {
      setAutoPlay(false);
      setMessage('Fast-forward paused.');
    } else {
      startFastForward();
    }
  }, [autoPlay, startFastForward]);

  useEffect(() => {
    const onExternalToggle = (event: Event) => {
      const detail = (event as CustomEvent<{ action?: 'toggle' | 'start' | 'pause' }>).detail;
      const action = detail?.action || 'toggle';
      if (action === 'pause') {
        setAutoPlay(false);
      } else if (action === 'start') {
        startFastForward();
      } else {
        toggleFastForward();
      }
    };
    window.addEventListener('mahsr:demo-fast-forward', onExternalToggle);
    return () => window.removeEventListener('mahsr:demo-fast-forward', onExternalToggle);
  }, [startFastForward, toggleFastForward]);

  useEffect(() => {
    if (!autoPlay || !tripId) return;
    if (demoState.stageIndex >= DEMO_SEQUENCE.length) {
      setAutoPlay(false);
      setMessage(`Demo journey complete (${DEMO_SEQUENCE.length}/${DEMO_SEQUENCE.length} stages).`);
      return;
    }

    const delayMs = demoState.stageIndex === 0 ? 250 : FAST_FORWARD_INTERVAL_MS;
    const timer = window.setTimeout(() => {
      if (!autoPlayRef.current) return;
      void runSingleStep(false);
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [autoPlay, tripId, demoState.stageIndex, runSingleStep]);

  const handleChangePlatform = useCallback(async () => {
    if (busy || platformDisabledReason || !tripId) return;
    setBusy(true);
    setMessage('');
    const nextPlatform = demoState.platform === 1 ? 2 : 1;
    try {
      await demoActions.changePlatform(tripId, nextPlatform);
      setMessage(`Platform changed to ${nextPlatform}.`);
    } catch (e: unknown) {
      setMessage('Platform change failed: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(false);
    }
  }, [busy, platformDisabledReason, tripId, demoState.platform, demoActions]);

  const handleDelay = useCallback(async () => {
    if (busy || delayDisabledReason || !tripId) return;
    setBusy(true);
    setMessage('');
    try {
      await demoActions.addDelay(tripId, 5);
      setMessage('Added +5 min delay.');
    } catch (e: unknown) {
      setMessage('Delay failed: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(false);
    }
  }, [busy, delayDisabledReason, tripId, demoActions]);

  const handleToggleLift = useCallback(async () => {
    if (busy || liftDisabledReason || !tripId) return;
    setBusy(true);
    setMessage('');
    const closing = !demoState.liftClosed;
    try {
      await demoActions.toggleLift(tripId);
      setMessage(closing ? 'Station lift closed — assistance required.' : 'Station lift reopened.');
    } catch (e: unknown) {
      setMessage('Lift update failed: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(false);
    }
  }, [busy, liftDisabledReason, tripId, demoState.liftClosed, demoActions]);

  const handleConnectionUnavailable = useCallback(async () => {
    if (busy || connectionDisabledReason || !tripId) return;
    setBusy(true);
    setMessage('');
    try {
      await demoActions.makeConnectionUnavailable(tripId);
      setMessage('Onward connection marked unavailable.');
    } catch (e: unknown) {
      setMessage('Connection update failed: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(false);
    }
  }, [busy, connectionDisabledReason, tripId, demoActions]);

  const disabledReasons = [
    platformDisabledReason,
    liftDisabledReason,
    delayDisabledReason,
    connectionDisabledReason,
  ].filter(Boolean);
  const uniqueReasons = Array.from(new Set(disabledReasons));

  const progressPct = Math.round((demoState.stageIndex / DEMO_SEQUENCE.length) * 100);

  return (
    <div className="demo-controls-wrap">
      <button
        ref={toggleBtnRef}
        type="button"
        className={`btn-outline demo-toggle${tripId ? ' is-live' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="demo-controls-drawer"
        aria-label={
          open
            ? 'Hide demo controls'
            : tripId
            ? `Demo is live at ${clock}. Open demo controls`
            : 'Open demo controls'
        }
        title={open ? 'Hide demo controls' : tripId ? `Demo is live · clock ${clock}` : 'Open demo controls'}
      >
        {tripId && <span className="demo-live-dot" aria-hidden="true" />}
        <span className="demo-clock-pill" aria-label={`Sample time ${clock}`}>
          {clock}
        </span>
        <span className="demo-toggle-label">
          {open ? 'Hide demo' : autoPlay ? 'Auto-playing' : tripId ? 'Demo live' : 'Demo'}
        </span>
      </button>

      <button
        type="button"
        className="btn-outline demo-reset-inline"
        disabled={busy}
        onClick={async () => {
          if (busy) return;
          setBusy(true);
          setAutoPlay(false);
          setMessage('');
          try {
            await demoActions.resetDemo();
            setConfirmReset(false);
            setMessage('Demo & database reset to initial state.');
          } catch (e: unknown) {
            setMessage('Reset failed: ' + (e instanceof Error ? e.message : String(e)));
          } finally {
            setBusy(false);
          }
        }}
        aria-label="Reset demo and database state"
        title="Reset demo and database state"
        style={{ minHeight: 36, padding: '0 10px', fontSize: 12.5, fontWeight: 650 }}
      >
        Reset
      </button>

      {open && (
        <section
          ref={drawerRef}
          tabIndex={-1}
          id="demo-controls-drawer"
          className="demo-drawer"
          aria-label="Simulated journey demo controls"
        >
          <div className="demo-drawer-head">
            <div>
              <h3 className="demo-drawer-title">Demo controls</h3>
              <span className="demo-label">
                Sample journey · Time <strong className="tabular">{clock}</strong> · Stage{' '}
                <strong className="tabular">
                  {demoState.stageIndex}/{DEMO_SEQUENCE.length}
                </strong>
              </span>
            </div>
            <button
              type="button"
              className="btn-close"
              onClick={() => setOpen(false)}
              aria-label="Close demo controls"
            >
              Close
            </button>
          </div>

          <div className="demo-drawer-body">
            <div
              style={{
                border: '1px solid var(--border, #D8E0E8)',
                borderRadius: '6px',
                padding: '10px 12px',
                background: 'var(--bg, #F5F7FA)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <button
                type="button"
                className={autoPlay ? 'btn-outline' : 'btn'}
                disabled={sequenceComplete && Boolean(tripId)}
                onClick={toggleFastForward}
                aria-pressed={autoPlay}
                style={{
                  width: '100%',
                  minHeight: '44px',
                  borderRadius: '4px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  padding: '10px 12px',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                  <Icon name={autoPlay ? 'clock' : 'chevron-right'} size={18} />
                  {autoPlay ? 'Pause fast-forward' : 'Fast-forward demo journey'}
                </span>
                <small style={{ fontSize: '12px', opacity: 0.9 }}>
                  {autoPlay ? 'Every ~2.2s' : `${demoState.stageIndex}/${DEMO_SEQUENCE.length}`}
                </small>
              </button>

              <div
                aria-hidden="true"
                style={{
                  height: '4px',
                  width: '100%',
                  background: 'var(--border, #D8E0E8)',
                  borderRadius: '4px',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${progressPct}%`,
                    background: 'var(--action, #0756C9)',
                    transition: 'width 200ms ease',
                  }}
                />
              </div>
            </div>

            {noBookingNotice && !tripId && (
              <div
                className="demo-reason"
                role="note"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  borderColor: 'var(--warning, #A85D12)',
                }}
              >
                <span>
                  No active booking yet. Book a sample trip first to run the 7-stage fast-forward and stream live notifications.
                </span>
                <button
                  type="button"
                  className="btn"
                  style={{ minHeight: '44px', borderRadius: '4px', width: '100%' }}
                  onClick={() => {
                    setOpen(false);
                    navigate('/search');
                  }}
                >
                  Book a demo trip
                </button>
              </div>
            )}

            <button
              type="button"
              className="btn-outline demo-next-btn"
              disabled={busy || Boolean(nextDisabledReason)}
              title={nextDisabledReason || undefined}
              onClick={handleNextEvent}
            >
              <span>Next event →</span>
              <small className="demo-next-sub">
                {nextStep ? nextStep.label : 'Sequence complete'}
              </small>
            </button>
            {nextDisabledReason && <div className="demo-reason">{nextDisabledReason}</div>}

            <div className="demo-grid">
              <button
                type="button"
                className="btn-outline"
                disabled={busy || Boolean(platformDisabledReason)}
                title={platformDisabledReason || undefined}
                onClick={handleChangePlatform}
              >
                {demoState.platform === 1 ? 'Change platform (1 → 2)' : 'Restore platform (2 → 1)'}
              </button>

              <button
                type="button"
                className="btn-outline"
                disabled={busy || Boolean(delayDisabledReason)}
                title={delayDisabledReason || undefined}
                onClick={handleDelay}
              >
                Delay +5 min
              </button>

              <button
                type="button"
                className="btn-outline"
                disabled={busy || Boolean(liftDisabledReason)}
                title={liftDisabledReason || undefined}
                onClick={handleToggleLift}
              >
                {demoState.liftClosed ? 'Open lift' : 'Close lift'}
              </button>

              <button
                type="button"
                className="btn-outline"
                disabled={busy || Boolean(connectionDisabledReason)}
                title={connectionDisabledReason || undefined}
                onClick={handleConnectionUnavailable}
              >
                Make connection unavailable
              </button>
            </div>

            {uniqueReasons.length > 0 && (
              <div className="demo-reason" role="note">
                Unavailable: {uniqueReasons[0]}
              </div>
            )}

            <div className="demo-reset-row">
              {!confirmReset ? (
                <button
                  type="button"
                  className="btn-outline demo-reset-btn"
                  disabled={busy}
                  onClick={() => setConfirmReset(true)}
                >
                  Reset demo
                </button>
              ) : (
                <div className="demo-confirm-box" role="alert">
                  <span>Reset sample journey &amp; clock?</span>
                  <div className="demo-row">
                    <button
                      type="button"
                      className="btn demo-confirm-yes"
                      disabled={busy}
                      onClick={() => {
                        setAutoPlay(false);
                        setNoBookingNotice(false);
                        setConfirmReset(false);
                        demoActions.resetDemo();
                      }}
                    >
                      Confirm reset
                    </button>
                    <button
                      type="button"
                      className="btn-outline"
                      disabled={busy}
                      onClick={() => setConfirmReset(false)}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>

            {message && (
              <div className="demo-msg" role="status" aria-live="polite">
                {message}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

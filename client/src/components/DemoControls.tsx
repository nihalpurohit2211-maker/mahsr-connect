import { useState, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';

export default function DemoControls({ tripId, navigate }: { tripId: string; navigate: (to: string) => void }) {
  const [open, setOpen] = useState(false);
  const [platform, setPlatform] = useState(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const run = useCallback(async (type: string, current: string, serviceTime: string) => {
    setBusy(true);
    setMessage('');
    try {
      await api.demoEvent({ tripId, type, current, serviceTime });
      if (type === 'platform_change') setPlatform(parseInt(current, 10));
      if (type === 'board') { setMessage('Boarded.'); navigate('/onboard/' + tripId); }
      if (type === 'arrive') { setMessage('Arrived.'); navigate('/arrival/' + tripId); }
      if (!type.match(/^(board|arrive)$/)) setMessage(type.replace('_', ' ') + ' applied.');
    } catch (e: any) {
      setMessage('Demo control failed: ' + (e.message || String(e)));
    } finally {
      setBusy(false);
    }
  }, [tripId, navigate]);

  const reset = useCallback(() => {
    sessionStorage.removeItem('mahsr_booking_id');
    sessionStorage.removeItem('mahsr_stage');
    window.location.href = '/';
  }, []);

  return (
    <>
      <button className="btn-outline demo-toggle" onClick={() => setOpen(!open)} disabled={busy}>
        {open ? 'Hide demo controls' : 'Demo controls'}
      </button>
      {open && (
        <div className="demo-drawer">
          <div className="demo-drawer-head">
            <h3 style={{ margin: 0, fontSize: 15 }}>Demo controls</h3>
            <span className="demo-label">Simulated demo mode</span>
          </div>
          <div className="demo-drawer-body">
            <div className="demo-row">
              <button className="btn" disabled={busy || platform === 2} onClick={() => run('platform_change', '2', '08:10')}>Platform → 2</button>
              <button className="btn" disabled={busy || platform === 1} onClick={() => run('platform_change', '1', '08:10')}>Platform → 1</button>
            </div>
            <div className="demo-row">
              <button className="btn" disabled={busy} onClick={() => run('delay_minutes', '5', '09:30')}>+5 min delay</button>
            </div>
            <div className="demo-row">
              <button className="btn" disabled={busy} onClick={() => run('board', '', '08:05')}>Board train</button>
            </div>
            <div className="demo-row">
              <button className="btn" disabled={busy} onClick={() => run('arrive', '', '11:05')}>Arrive at destination</button>
            </div>
            <div className="demo-row">
              <button className="btn-outline" disabled={busy} onClick={reset}>Reset sample</button>
            </div>
            {message && <div className="demo-msg">{message}</div>}
          </div>
          <button className="btn-close" onClick={() => setOpen(false)}>Close</button>
        </div>
      )}
    </>
  );
}

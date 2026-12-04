import { useState } from 'react';
import { useApp } from '../context/AppContext';

const ICON_SEARCH = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`;
const ICON_PLAN = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`;

export default function Home({ navigate }: { navigate: (to: string) => void }) {
  const { scenario } = useApp();
  const demoDate = scenario?.date || '29 Jan 2027';
  const goSearch = () => navigate('/search');
  const goPlan = () => navigate('/plan');
  const goSample = () => {
    const sp = new URLSearchParams({ from: 'B', to: 'A', mode: 'bullet' });
    navigate('/results?' + sp.toString());
  };
  return (
    <div className="home">
      <div className="hero">
        <h1>MAHSR Connect</h1>
        <p className="hero-intro">Your connected high-speed journey — from searching for a train to stepping off at your destination. Everything is local and simulated; no account or key required.</p>
        <div className="choices">
          <button className="choice kind" onClick={goSearch}>
            <svg className="choice-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            <div className="choice-body">
              <div className="choice-title">Find a train</div>
              <div className="choice-desc">I know my trip — enter origin, destination, date, party and search.</div>
            </div>
          </button>
          <button className="choice" onClick={goPlan}>
            <svg className="choice-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
            <div className="choice-body">
              <div className="choice-title">Help me plan</div>
              <div className="choice-desc">Unsure? Type or speak a rough request; we’ll extract dates, party and budget and show options.</div>
            </div>
          </button>
        </div>
        <div className="demo-bar">
          <span className="lbl">Demo shortcut:</span>
          <button className="btn" onClick={goSample} style={{ padding: '8px 14px', fontSize: 13 }}>Try a sample trip (Boisar → Ahmedabad)</button>
          <span className="lbl">· Sample date {demoDate} · All times IST</span>
        </div>
      </div>

      <div className="dashboard card">
        <h3>My Trip — your everyday dashboard</h3>
        <p style={{ color: '#495E65', fontSize: 13.5, marginBottom: 10 }}>Returning passengers land in their active trip: next action, ticket, platform/coach zone and live service status. No booking yet? Start with Find a train or Help me plan.</p>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn" onClick={goSearch} style={{ flex: 1 }}>Find a train</button>
          <button className="btn-outline" onClick={goPlan} style={{ flex: 1 }}>Help me plan</button>
        </div>
      </div>
    </div>
  );
}

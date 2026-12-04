import { useState } from 'react';

export default function HelpMePlan({ navigate }: { navigate: (to: string) => void }) {
  const [q, setQ] = useState('');
  const handleGo = () => {
    const text = q.toLowerCase();
    let from = 'B', to = 'A';
    if (text.includes('boisar') && text.includes('ahmedabad')) { from = 'B'; to = 'A'; }
    else if (text.includes('ahmedabad') && text.includes('boisar')) { from = 'A'; to = 'B'; }
    const sp = new URLSearchParams({ from, to, mode: 'bullet', party: '1' });
    navigate('/results?' + sp.toString());
  };
  return (
    <div className="card">
      <div className="section" style={{ padding: '16px 22px' }}><h2 style={{ fontSize: 20 }}>Help me plan</h2></div>
      <div className="card-body">
        <div className="breakdown" style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#495E65', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Where would you like to go?</div>
          <p style={{ fontSize: 12.5, color: '#495E65', marginBottom: 10 }}>Tell me where you’d like to go (e.g. “Boisar to Ahmedabad on 29 January”).</p>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Boisar to Ahmedabad" style={{ width: '100%', minHeight: 46, padding: '10px 14px' }} />
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
          <button className="btn-outline" style={{ minHeight: 36, padding: '6px 12px', fontSize: 13 }} onClick={() => { setQ('Boisar to Ahmedabad'); }}>Boisar → Ahmedabad</button>
          <button className="btn-outline" style={{ minHeight: 36, padding: '6px 12px', fontSize: 13 }} onClick={() => { setQ('Ahmedabad to Boisar'); }}>Ahmedabad → Boisar</button>
          <button className="btn-outline" style={{ minHeight: 36, padding: '6px 12px', fontSize: 13 }} onClick={() => { setQ(''); navigate('/results?from=B&to=A&mode=bullet&party=1'); }}>See options</button>
        </div>
        <button className="btn" disabled={!q.trim()} onClick={handleGo} style={{ width: '100%', minHeight: 46 }}>Go to results</button>
        <p style={{ fontSize: 12, color: '#495E65', marginTop: 10 }}>You can edit origin, destination and date on the results page before booking.</p>
      </div>
    </div>
  );
}

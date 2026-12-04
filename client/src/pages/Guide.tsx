import { useState, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';

export default function Guide({ navigate }: { navigate: (to: string) => void }) {
  const { sessionId } = useApp();
  const tripId = sessionStorage.getItem('mahsr_booking_id');
  const [query, setQuery] = useState('');
  const [answer, setAnswer] = useState('');
  const [followups, setFollowups] = useState<string[]>([]);
  const [listening, setListening] = useState(false);
  const [history, setHistory] = useState<{ q: string; a: string }[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const chips = ['Which platform?', 'How do I get there?', 'Repeat', 'Where is my seat?'];

  const ask = async (q: string) => {
    if (!q.trim()) return;
    setListening(true);
    try {
      const res = await api.guide({ intent: q, tripId, lastLandmark: '', query: q });
      setAnswer(res.spoken || res.answer);
      setFollowups(res.followups || chips);
      setHistory((h) => [{ q, a: res.spoken || res.answer }, ...h].slice(0, 8));
    } catch (e: any) {
      setAnswer('Voice guide is unavailable right now. Try: ' + chips.join(', '));
      setFollowups(chips);
    } finally {
      setListening(false);
      if (inputRef.current) inputRef.current.focus();
    }
  };

  useEffect(() => {
    if (inputRef.current) inputRef.current.focus();
  }, []);

  return (
    <div className="card">
      <div className="section" style={{ padding: '16px 22px' }}>
        <div>
          <h2 style={{ fontSize: 20 }}>Voice guide</h2>
          <p style={{ fontSize: 13, color: '#495E65', marginTop: 4 }}>{tripId ? 'Trip ' + tripId.slice(0, 8) : 'No active trip'} · typed input, no microphone required</p>
        </div>
      </div>
      <div className="card-body">
        <div className="breakdown" style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { ask(query); } }}
              placeholder="Ask: Which platform? · How do I get there? · Repeat"
              style={{ flex: 1, minHeight: 46, padding: '10px 14px', minWidth: 0 }}
            />
            <button className="btn" disabled={listening || !query.trim()} onClick={() => ask(query)} style={{ minHeight: 46 }}>
              {listening ? 'Speaking…' : 'Ask'}
            </button>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
            {chips.map((c) => (
              <button key={c} className="btn-outline" onClick={() => { setQuery(c); ask(c); }} style={{ minHeight: 36, padding: '4px 12px', fontSize: 12 }}>{c}</button>
            ))}
          </div>
        </div>
        <div className="breakdown" style={{ minHeight: 80 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#495E65', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Guide</div>
          <div style={{ fontSize: 14, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{answer || 'Ask a question about your current trip. Try “Which platform?” or “How do I get there?”'}</div>
        </div>
        {history.length > 0 && (
          <div style={{ marginTop: 16, borderTop: '1px solid #E8ECE9', paddingTop: 12 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#495E65', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Recent</div>
            {history.map((h, i) => (
              <div key={i} style={{ fontSize: 13, color: '#495E65', marginBottom: 4 }}>
                <span style={{ fontWeight: 700, color: '#006B68' }}>Q:</span> {h.q}<br />
                <span style={{ fontWeight: 700, color: '#132744', marginLeft: 16 }}>A:</span> {h.a}
              </div>
            ))}
          </div>
        )}
        <div style={{ marginTop: 14, fontSize: 12, color: '#495E65' }}>
          Typed input and keyboard work without a microphone or audio. Follow-ups like “Repeat” use the last trip state. No permission is needed to complete the same task.
        </div>
      </div>
    </div>
  );
}

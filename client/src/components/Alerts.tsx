import { useEffect, useState } from 'react';
import { api } from '../services/api';

type Alert = { id: number; type: string; previous: string | null; current: string | null; serviceTime: string | null; createdAt: number };

function alertMessage(a: Alert) {
  const when = a.serviceTime ? ' at ' + a.serviceTime : '';
  switch (a.type) {
    case 'platform_change':
      return `Platform changed${a.previous ? ' from ' + a.previous : ''} to ${a.current}${when}.`;
    case 'delay_minutes':
      return `Delayed by ${a.current} minute${a.current !== '1' ? 's' : ''}${when}.`;
    case 'destination_approaching':
      return 'Destination approaching.';
    case 'arrival':
      return 'You have arrived.' + (when ? ' Expected ' + when : '');
    case 'board':
      return 'You are on board.';
    case 'arrive':
      return 'Arrived at destination.';
    default:
    return a.type + (a.current ? ': ' + a.current : '');
  }
}

export default function Alerts({ tripId }: { tripId: string }) {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [lastId, setLastId] = useState<number | null>(null);

  const load = async () => {
    try {
      const res = await api.events(tripId, lastId != null ? String(lastId) : undefined);
      const list: Alert[] = (res.events || []).map((a: any) => ({
        id: a.id, type: a.type, previous: a.previous, current: a.current, serviceTime: a.serviceTime, createdAt: a.createdAt,
      }));
      if (list.length > 0) {
        setAlerts((prev) => [...prev, ...list]);
        setLastId(Math.max(...list.map((a) => a.id)));
      }
    } catch (_) {
    }
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [tripId, lastId]);

  if (alerts.length === 0) return null;
  return (
    <div className="breakdown" style={{ marginTop: 14, borderLeft: '4px solid var(--teal)', paddingLeft: 10 }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: '#495E65', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Service alerts</div>
      {alerts.map((a) => (
        <div key={a.id} style={{ fontSize: 13, color: '#495E65', marginBottom: 4, padding: 6, background: '#F3F5ED', borderRadius: 8 }}>
          {alertMessage(a)}
        </div>
      ))}
    </div>
  );
}

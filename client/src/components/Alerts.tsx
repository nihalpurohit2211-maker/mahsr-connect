import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import type { TripEvent } from '../types/api';

export interface AlertsProps {
  tripId: string;
}

interface AlertPresentation {
  badge: string;
  tone: 'info' | 'warn' | 'alert';
  text: string;
}

function formatAlert(a: TripEvent): AlertPresentation {
  const when = a.serviceTime ? ` (${a.serviceTime})` : '';
  switch (a.type) {
    case 'departure_in_30':
    case 'reminder':
      return {
        badge: 'Reminder',
        tone: 'info',
        text: a.current || `Departure in 30 minutes from Boisar${when}.`,
      };
    case 'boarding_open':
    case 'boarding':
      return {
        badge: 'Boarding',
        tone: 'info',
        text: a.current || `Proceed to current platform. Boarding closes at 08:25${when}.`,
      };
    case 'platform_change':
      return {
        badge: 'Platform change',
        tone: 'warn',
        text: `Platform changed${a.previous ? ` from ${a.previous}` : ''} to ${a.current}${when}. Previous directions superseded.`,
      };
    case 'delay_minutes': {
      const mins = a.current || '5';
      return {
        badge: 'Delay',
        tone: 'warn',
        text: `Delayed by ${mins} minute${mins !== '1' ? 's' : ''}${when}. Check onward arrival and bus times.`,
      };
    }
    case 'close_lift':
    case 'lift_closed':
      return {
        badge: 'Step-free alert',
        tone: 'alert',
        text: `Station lift closed${when}. Step-free route unavailable — request station assistance.`,
      };
    case 'open_lift':
    case 'lift_opened':
      return {
        badge: 'Lift open',
        tone: 'info',
        text: `Station lift reopened${when}. Step-free route available.`,
      };
    case 'make_connection_unavailable':
    case 'connection_unavailable':
      return {
        badge: 'Connection',
        tone: 'alert',
        text: `Onward connection unavailable${when}. Review alternative feeder options.`,
      };
    case 'destination_approaching':
      return {
        badge: 'Approaching',
        tone: 'info',
        text: `Approaching Ahmedabad${when}. Prepare for Exit 2, Bay B.`,
      };
    case 'board':
      return {
        badge: 'On board',
        tone: 'info',
        text: `You are on board${when}.`,
      };
    case 'arrive':
    case 'arrival':
      return {
        badge: 'Arrived',
        tone: 'info',
        text: `Arrived at Ahmedabad${when}. Follow signs to Exit 2, Bay B.`,
      };
    default:
      return {
        badge: 'Update',
        tone: 'info',
        text: `${a.type}${a.current ? `: ${a.current}` : ''}${when}`,
      };
  }
}

export default function Alerts({ tripId }: AlertsProps) {
  const { tripEvents, demoState } = useApp();
  const [polledAlerts, setPolledAlerts] = useState<TripEvent[]>([]);
  const lastIdRef = useRef<number | null>(null);

  useEffect(() => {
    setPolledAlerts([]);
    lastIdRef.current = null;
  }, [tripId]);

  useEffect(() => {
    if (!tripId) return;
    let cancelled = false;
    const load = async () => {
      try {
        const after = lastIdRef.current != null ? String(lastIdRef.current) : undefined;
        const res = await api.events(tripId, after);
        const list = res.events || [];
        if (!cancelled && list.length > 0) {
          setPolledAlerts((prev) => {
            const seen = new Set(prev.map((x) => x.id));
            const next = [...prev];
            for (const item of list) {
              if (!seen.has(item.id)) next.push(item);
            }
            return next;
          });
          lastIdRef.current = Math.max(lastIdRef.current ?? 0, ...list.map((a) => a.id));
        }
      } catch {
        // ignore transient poll failures
      }
    };
    load();
    const t = setInterval(load, 4000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [tripId, demoState.clock]);

  const alerts = useMemo(() => {
    const map = new Map<number, TripEvent>();
    for (const a of tripEvents) map.set(a.id, a);
    for (const a of polledAlerts) map.set(a.id, a);
    return Array.from(map.values()).sort((a, b) => a.id - b.id);
  }, [tripEvents, polledAlerts]);

  if (alerts.length === 0) return null;

  return (
    <section className="alerts-panel" aria-label="Service alerts" role="status" aria-live="polite">
      <div className="alerts-heading">Service alerts</div>
      <ul className="alerts-list">
        {alerts.map((a) => {
          const info = formatAlert(a);
          return (
            <li key={a.id} className={`alert-item alert-${info.tone}`}>
              <span className="alert-badge">{info.badge}</span>
              <span className="alert-text">{info.text}</span>
              {a.serviceTime && <span className="alert-time tabular">{a.serviceTime}</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

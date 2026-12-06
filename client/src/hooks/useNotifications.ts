import { useCallback, useEffect, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { useLocalStorage } from './useLocalStorage';
import type { TripEvent, TripSnapshot } from '../types/api';

const READ_KEY = 'mahsr_read_notifications';
const SYNC_EVENT = 'mahsr:notifications-changed';

export type NotificationKind =
  | 'platform_change'
  | 'delay'
  | 'boarding'
  | 'arrival'
  | 'step_free'
  | 'connection'
  | 'info';

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  message: string;
  time: string;
  read: boolean;
}

function eventToNotification(event: TripEvent, trip: TripSnapshot | null): AppNotification | null {
  const time = event.serviceTime || '';
  const base = { id: `event-${event.id}`, time, read: false };
  const firstLeg = trip?.legs?.[0];
  const lastLeg = trip?.legs?.[trip.legs.length - 1];
  const coach = firstLeg?.coach || 'C2';
  const zone = trip?.zone || 'B';
  const destinationName = lastLeg?.to === 'ADI' || !lastLeg?.to ? 'Ahmedabad' : lastLeg.to;

  switch (event.type) {
    case 'platform_change': {
      const prevPlat = event.previous ?? '1';
      const nextPlat = event.current ?? '2';
      return {
        ...base,
        kind: 'platform_change',
        title: 'Platform changed',
        message: `Platform changed from ${prevPlat} → ${nextPlat}. Coach ${coach} is now in Zone ${zone}.`,
      };
    }
    case 'delay_minutes': {
      const mins = event.current ?? String(trip?.delayMinutes ?? 5);
      return {
        ...base,
        kind: 'delay',
        title: 'Predictive delay alert',
        message: `Train delayed by +${mins} min — onward bus adjusted to 11:26 Local A2.`,
      };
    }
    case 'departure_in_30':
    case 'reminder':
      return {
        ...base,
        kind: 'boarding',
        title: 'Departure in 30 minutes',
        message: 'Your train departs in 30 minutes.',
      };
    case 'boarding_open':
    case 'boarding': {
      const plat = trip?.platform ?? 1;
      return {
        ...base,
        kind: 'boarding',
        title: 'Boarding open',
        message: `Proceed to Platform ${plat}, Gate 1.`,
      };
    }
    case 'close_lift':
    case 'lift_closed':
      return {
        ...base,
        kind: 'step_free',
        title: 'Step-free route changed',
        message: 'Station lift is closed. Ask at the Help Desk for assistance.',
      };
    case 'open_lift':
    case 'lift_opened':
      return {
        ...base,
        kind: 'step_free',
        title: 'Lift reopened',
        message: 'Step-free routing is available again at the station.',
      };
    case 'make_connection_unavailable':
    case 'connection_unavailable':
      return {
        ...base,
        kind: 'connection',
        title: 'Onward connection unavailable',
        message: 'Review the planning-only alternatives for your last mile.',
      };
    case 'destination_approaching':
      return {
        ...base,
        kind: 'arrival',
        title: 'Destination approaching',
        message: `Your destination ${destinationName} is approaching.`,
      };
    case 'arrive':
    case 'arrival':
      return {
        ...base,
        kind: 'arrival',
        title: `Arrived at ${destinationName}`,
        message: `Arrived at ${destinationName} (Exit 2, Bay B). Onward Rapido / Local A2 ready.`,
      };
    case 'board':
      return {
        ...base,
        kind: 'info',
        title: 'On board',
        message: 'Journey mode is active. Next stop and live ETA are available.',
      };
    default:
      return {
        ...base,
        kind: 'info',
        title: 'Journey update',
        message: event.message || `${event.type}${event.current ? `: ${event.current}` : ''}`,
      };
  }
}

function buildBookingNotifications(trip: TripSnapshot | null, activeTripId: string | null): Omit<AppNotification, 'read'>[] {
  const tripKey = trip?.tripId || activeTripId;
  if (!tripKey || !trip) return [];

  const firstLeg = trip.legs?.[0];
  const lastLeg = trip.legs?.[trip.legs.length - 1];
  const from = firstLeg?.from || firstLeg?.fromStation || 'BSR';
  const to = lastLeg?.to || lastLeg?.toStation || 'ADI';
  const coach = firstLeg?.coach || 'C2';
  const seat = firstLeg?.seat || '14';
  const ticketRef = trip.bookingId || tripKey;

  return [
    {
      id: `feeder-pickup-${tripKey}`,
      kind: 'connection',
      title: 'Feeder pickup reminder',
      message: 'Rapido / Local feeder pickup to Boisar leaves at 07:49',
      time: '07:49',
    },
    {
      id: `booking-confirmed-${tripKey}`,
      kind: 'info',
      title: 'Booking confirmed',
      message: `Ticket ${ticketRef} confirmed (${from} → ${to}, Coach ${coach} Seat ${seat}).`,
      time: trip.clock || '07:35',
    },
  ];
}

const WELCOME_NOTIFICATIONS: Omit<AppNotification, 'read'>[] = [
  {
    id: 'tip-no-account',
    kind: 'info',
    title: 'Search without an account',
    message: 'Explore routes, fares and dates before signing in. No account is needed to search.',
    time: 'Now',
  },
  {
    id: 'tip-offline',
    kind: 'info',
    title: 'Offline-first by design',
    message: 'Maps, fares and guidance run locally — no cloud, no ads, no API keys.',
    time: 'Now',
  },
  {
    id: 'tip-help-plan',
    kind: 'info',
    title: 'Plan in plain words',
    message: 'Try “Boisar to Ahmedabad on 29 Jan under ₹1000” in Help me plan.',
    time: 'Now',
  },
];

export function useNotifications() {
  const { tripEvents, trip, activeTripId } = useApp();
  const [readIds, setReadIds] = useLocalStorage<string[]>(READ_KEY, []);

  useEffect(() => {
    const sync = () => {
      try {
        const raw = localStorage.getItem(READ_KEY);
        setReadIds(raw ? (JSON.parse(raw) as string[]) : []);
      } catch {
        // ignore
      }
    };
    window.addEventListener(SYNC_EVENT, sync);
    return () => window.removeEventListener(SYNC_EVENT, sync);
  }, [setReadIds]);

  const notifications = useMemo<AppNotification[]>(() => {
    const eventNotifications = [...(tripEvents || [])]
      .sort((a, b) => b.id - a.id)
      .map((event) => eventToNotification(event, trip))
      .filter((item): item is AppNotification => Boolean(item));

    const bookingNotifications = buildBookingNotifications(trip, activeTripId);

    const rawList: Omit<AppNotification, 'read'>[] = [
      ...eventNotifications,
      ...bookingNotifications,
      ...WELCOME_NOTIFICATIONS,
    ];

    const seen = new Set<string>();
    const deduped: AppNotification[] = [];
    for (const item of rawList) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      deduped.push({
        ...item,
        read: readIds.includes(item.id),
      });
    }

    return deduped;
  }, [tripEvents, trip, activeTripId, readIds]);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.read).length,
    [notifications]
  );

  // Persist synchronously before notifying other hook instances. The storage
  // effect in useLocalStorage runs after render, so dispatching first made
  // listeners read the stale value and undo "mark all read" / "reset".
  const persistReadIds = useCallback(
    (next: string[]) => {
      const unique = Array.from(new Set(next));
      try {
        localStorage.setItem(READ_KEY, JSON.stringify(unique));
      } catch {
        // ignore storage errors
      }
      setReadIds(unique);
      window.dispatchEvent(new Event(SYNC_EVENT));
    },
    [setReadIds]
  );

  const markRead = useCallback(
    (id: string) => {
      if (readIds.includes(id)) return;
      persistReadIds([...readIds, id]);
    },
    [persistReadIds, readIds]
  );

  const markAllRead = useCallback(() => {
    persistReadIds(notifications.map((item) => item.id));
  }, [notifications, persistReadIds]);

  const clearReadState = useCallback(() => {
    persistReadIds([]);
  }, [persistReadIds]);

  return { notifications, unreadCount, markRead, markAllRead, clearReadState };
}

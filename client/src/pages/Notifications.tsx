import { useEffect, useMemo, useState } from 'react';
import { DEMO_SEQUENCE, useApp } from '../context/AppContext';
import { useNotifications, type NotificationKind } from '../hooks/useNotifications';
import Icon, { type IconName } from '../components/Icon';
import PhoneAlertsCard from '../components/PhoneAlertsCard';
import ShareOfflineCard from '../components/ShareOfflineCard';

const KIND_ICON: Record<NotificationKind, IconName> = {
  platform_change: 'route',
  delay: 'clock',
  boarding: 'train',
  arrival: 'location',
  step_free: 'lift',
  connection: 'route',
  info: 'info',
};

type Filter = 'all' | 'unread';

export default function Notifications({ navigate }: { navigate: (to: string) => void }) {
  const { activeTripId, trip, clock, demoState, demoActions } = useApp();
  const { notifications, unreadCount, markRead, markAllRead, clearReadState } = useNotifications();
  const [filter, setFilter] = useState<Filter>('all');
  const [autoPlay, setAutoPlay] = useState(false);
  const [noBookingNote, setNoBookingNote] = useState(false);
  const [stepBusy, setStepBusy] = useState(false);

  useEffect(() => {
    const onAutoPlayChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ autoPlay?: boolean }>).detail;
      setAutoPlay(Boolean(detail?.autoPlay));
    };
    window.addEventListener('mahsr:demo-autoplay-changed', onAutoPlayChanged);
    return () => window.removeEventListener('mahsr:demo-autoplay-changed', onAutoPlayChanged);
  }, []);

  useEffect(() => {
    if (activeTripId) setNoBookingNote(false);
  }, [activeTripId]);

  const visible = useMemo(
    () => (filter === 'unread' ? notifications.filter((item) => !item.read) : notifications),
    [filter, notifications]
  );

  const journeyCount = notifications.filter((item) => !item.id.startsWith('tip-')).length;
  const sequenceComplete = demoState.stageIndex >= DEMO_SEQUENCE.length;
  const nextStep = DEMO_SEQUENCE[demoState.stageIndex] || null;
  const progressPct = Math.round((demoState.stageIndex / DEMO_SEQUENCE.length) * 100);

  const handleFastForward = () => {
    if (!activeTripId) {
      setNoBookingNote(true);
      return;
    }
    window.dispatchEvent(new CustomEvent('mahsr:demo-fast-forward', { detail: { action: 'toggle' } }));
  };

  const handleStepOnce = async () => {
    if (stepBusy || sequenceComplete || !activeTripId) return;
    if (autoPlay) {
      window.dispatchEvent(new CustomEvent('mahsr:demo-fast-forward', { detail: { action: 'pause' } }));
    }
    setStepBusy(true);
    try {
      await demoActions.nextEvent(activeTripId);
    } finally {
      setStepBusy(false);
    }
  };

  return (
    <div className="account-page notifications-page">
      <header className="account-page-head">
        <div>
          <span className="eyebrow">{unreadCount} unread</span>
          <h1>Notifications</h1>
          <p>Journey events, platform changes and first-run tips, all in one place.</p>
        </div>
        <div className="account-page-actions">
          {unreadCount > 0 && (
            <button type="button" className="btn" onClick={markAllRead}>
              Mark all read
            </button>
          )}
          <button type="button" className="btn-outline" onClick={clearReadState}>
            Reset read state
          </button>
        </div>
      </header>

      <section
        aria-label="Demo journey playback"
        style={{
          background: 'var(--panel, #FFFFFF)',
          border: '1px solid var(--border, #D8E0E8)',
          borderRadius: '6px',
          padding: '14px 16px',
          marginBottom: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <strong style={{ fontSize: '14px', color: 'var(--text, #13233B)' }}>
              Sample journey playback
            </strong>
            <div style={{ fontSize: '13px', color: 'var(--text-muted, #53657B)', marginTop: '2px' }}>
              Time <strong className="tabular">{clock}</strong> · Stage{' '}
              <strong className="tabular">
                {demoState.stageIndex}/{DEMO_SEQUENCE.length}
              </strong>
              {nextStep ? ` · Next: ${nextStep.label}` : ' · Sequence complete'}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={autoPlay ? 'btn-outline' : 'btn'}
              disabled={Boolean(activeTripId) && sequenceComplete}
              aria-pressed={autoPlay}
              onClick={handleFastForward}
              style={{
                minHeight: '44px',
                borderRadius: '4px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <Icon name={autoPlay ? 'clock' : 'chevron-right'} size={16} />
              {autoPlay ? 'Pause fast-forward' : 'Fast-forward demo journey'}
            </button>

            <button
              type="button"
              className="btn-outline"
              disabled={!activeTripId || stepBusy || sequenceComplete}
              onClick={handleStepOnce}
              style={{ minHeight: '44px', borderRadius: '4px' }}
            >
              Next event →
            </button>
          </div>
        </div>

        <div
          aria-hidden="true"
          style={{
            height: '4px',
            width: '100%',
            background: 'var(--bg-soft, #EDF1F6)',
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

        {noBookingNote && !activeTripId && (
          <div
            role="note"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
              padding: '10px 12px',
              borderRadius: '4px',
              border: '1px solid var(--warning, #A85D12)',
              background: 'var(--bg, #F5F7FA)',
              fontSize: '13px',
              color: 'var(--text, #13233B)',
            }}
          >
            <span>
              No active booking yet. Book a sample trip first to run the 7-stage fast-forward and stream live notifications.
            </span>
            <button
              type="button"
              className="btn"
              style={{ minHeight: '44px', borderRadius: '4px' }}
              onClick={() => navigate('/search')}
            >
              Book a demo trip
            </button>
          </div>
        )}
      </section>

      <div className="notifications-summary">
        <span>
          <strong>{notifications.length}</strong>
          <small>Total</small>
        </span>
        <span>
          <strong>{unreadCount}</strong>
          <small>Unread</small>
        </span>
        <span>
          <strong>{journeyCount}</strong>
          <small>Journey events</small>
        </span>
      </div>

      <div className="notifications-toolbar">
        <div className="history-filters" role="group" aria-label="Filter notifications">
          <button
            type="button"
            className="history-filter"
            aria-pressed={filter === 'all'}
            onClick={() => setFilter('all')}
          >
            All <span>{notifications.length}</span>
          </button>
          <button
            type="button"
            className="history-filter"
            aria-pressed={filter === 'unread'}
            onClick={() => setFilter('unread')}
          >
            Unread <span>{unreadCount}</span>
          </button>
        </div>
        <button type="button" className="text-btn" onClick={() => navigate('/settings')}>
          Notification settings →
        </button>
      </div>

      {visible.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-icon" aria-hidden="true">
            <Icon name={filter === 'unread' ? 'check' : 'bell'} size={28} />
          </span>
          <h3>{filter === 'unread' ? 'Nothing unread' : 'No notifications yet'}</h3>
          <p>
            {filter === 'unread'
              ? 'You are all caught up. Switch to All to review earlier updates.'
              : 'Start a sample journey and live events will show up here as they happen.'}
          </p>
          <button
            type="button"
            className="btn"
            onClick={() => (filter === 'unread' ? setFilter('all') : navigate('/search'))}
          >
            {filter === 'unread' ? 'Show all notifications' : 'Find a train'}
          </button>
        </div>
      ) : (
        <ul className="notification-feed">
          {visible.map((item) => (
            <li key={item.id} className={`notification-feed-item${item.read ? ' is-read' : ''}`}>
              <span className={`notification-feed-icon kind-${item.kind}`} aria-hidden="true">
                <Icon name={KIND_ICON[item.kind]} size={20} />
              </span>
              <div className="notification-feed-copy">
                <strong>{item.title}</strong>
                <p>{item.message}</p>
                <small>{item.time || 'Now'}</small>
              </div>
              {!item.read ? (
                <button
                  type="button"
                  className="notification-read-btn"
                  onClick={() => markRead(item.id)}
                >
                  Mark read
                </button>
              ) : (
                <span className="notification-read-tag">Read</span>
              )}
            </li>
          ))}
        </ul>
      )}

      {activeTripId && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: '16px',
            marginTop: '24px',
          }}
        >
          <PhoneAlertsCard tripId={activeTripId} />
          <ShareOfflineCard tripId={activeTripId} trip={trip} />
        </div>
      )}
    </div>
  );
}

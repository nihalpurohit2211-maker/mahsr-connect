import { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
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
  const { activeTripId, trip } = useApp();
  const { notifications, unreadCount, markRead, markAllRead, clearReadState } = useNotifications();
  const [filter, setFilter] = useState<Filter>('all');

  const visible = useMemo(
    () => (filter === 'unread' ? notifications.filter((item) => !item.read) : notifications),
    [filter, notifications]
  );

  const journeyCount = notifications.filter((item) => item.kind !== 'info').length;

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

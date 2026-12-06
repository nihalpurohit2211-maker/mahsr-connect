import { useEffect, useRef, useState } from 'react';
import { DEMO_SEQUENCE, useApp } from '../context/AppContext';
import { useNotifications, type NotificationKind } from '../hooks/useNotifications';
import Icon, { type IconName } from './Icon';

const KIND_ICON: Record<NotificationKind, IconName> = {
  platform_change: 'route',
  delay: 'clock',
  boarding: 'train',
  arrival: 'location',
  step_free: 'lift',
  connection: 'route',
  info: 'info',
};

export interface NotificationsPanelProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (to: string) => void;
}

export default function NotificationsPanel({ open, onClose, onNavigate }: NotificationsPanelProps) {
  const { activeTripId, demoState } = useApp();
  const { notifications, unreadCount, markRead, markAllRead } = useNotifications();
  const panelRef = useRef<HTMLDivElement>(null);
  const [autoPlay, setAutoPlay] = useState(false);
  const [noBookingPrompt, setNoBookingPrompt] = useState(false);

  useEffect(() => {
    const onAutoPlayChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ autoPlay?: boolean }>).detail;
      setAutoPlay(Boolean(detail?.autoPlay));
    };
    window.addEventListener('mahsr:demo-autoplay-changed', onAutoPlayChanged);
    return () => window.removeEventListener('mahsr:demo-autoplay-changed', onAutoPlayChanged);
  }, []);

  useEffect(() => {
    if (activeTripId) setNoBookingPrompt(false);
  }, [activeTripId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (panelRef.current?.contains(target)) return;
      if ((target as HTMLElement).closest?.('.notifications-bell')) return;
      onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const sequenceComplete = demoState.stageIndex >= DEMO_SEQUENCE.length;

  const handleFastForwardClick = () => {
    if (!activeTripId) {
      setNoBookingPrompt(true);
      return;
    }
    window.dispatchEvent(new CustomEvent('mahsr:demo-fast-forward', { detail: { action: 'toggle' } }));
  };

  return (
    <div
      ref={panelRef}
      id="notifications-panel"
      className="notifications-panel animate-slide-down"
      role="region"
      aria-label="Notifications"
    >
      <div className="notifications-panel-head">
        <div>
          <strong>Notifications</strong>
          <span className="notifications-count">{unreadCount} unread</span>
        </div>
        <div className="notifications-head-actions">
          {unreadCount > 0 && (
            <button type="button" className="text-btn" onClick={markAllRead}>
              Mark all read
            </button>
          )}
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close notifications">
            <Icon name="close" size={16} />
          </button>
        </div>
      </div>

      <div
        style={{
          padding: '8px 12px',
          borderBottom: '1px solid var(--border-soft, #E6ECF2)',
          background: 'var(--bg, #F5F7FA)',
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
        }}
      >
        <button
          type="button"
          className={autoPlay ? 'btn-outline' : 'btn'}
          disabled={Boolean(activeTripId) && sequenceComplete}
          onClick={handleFastForwardClick}
          style={{
            width: '100%',
            minHeight: '44px',
            borderRadius: '4px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '8px 12px',
            fontSize: '13px',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
            <Icon name={autoPlay ? 'clock' : 'chevron-right'} size={16} />
            {autoPlay ? 'Pause fast-forward' : 'Fast-forward demo journey'}
          </span>
          <small style={{ fontSize: '12px', opacity: 0.9 }}>
            {demoState.stageIndex}/{DEMO_SEQUENCE.length}
          </small>
        </button>

        {noBookingPrompt && !activeTripId && (
          <div
            role="note"
            style={{
              fontSize: '12.5px',
              color: 'var(--text-muted, #53657B)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
            }}
          >
            <span>Book a demo trip first to stream live alerts.</span>
            <button
              type="button"
              className="text-btn"
              style={{ minHeight: '44px', fontWeight: 600, flexShrink: 0 }}
              onClick={() => {
                onClose();
                onNavigate('/search');
              }}
            >
              Book trip →
            </button>
          </div>
        )}
      </div>

      <ul className="notifications-list">
        {notifications.length === 0 && (
          <li className="notification-empty">You are all caught up.</li>
        )}
        {notifications.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              className={`notification-item${item.read ? ' is-read' : ''} kind-${item.kind}`}
              onClick={() => markRead(item.id)}
            >
              <span className="notification-icon" aria-hidden="true">
                <Icon name={KIND_ICON[item.kind]} size={18} />
              </span>
              <span className="notification-copy">
                <strong>{item.title}</strong>
                <span>{item.message}</span>
                <small>{item.time || 'Now'}</small>
              </span>
              {!item.read && <span className="notification-dot" aria-label="Unread" />}
            </button>
          </li>
        ))}
      </ul>

      <div className="notifications-panel-foot">
        <button
          type="button"
          className="text-btn"
          onClick={() => {
            onClose();
            onNavigate('/notifications');
          }}
        >
          View all notifications →
        </button>
      </div>
    </div>
  );
}

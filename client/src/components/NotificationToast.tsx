import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useNotifications, type AppNotification, type NotificationKind } from '../hooks/useNotifications';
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

function accentForKind(kind: NotificationKind): string {
  switch (kind) {
    case 'platform_change':
    case 'delay':
    case 'step_free':
      return 'var(--warning, #A85D12)';
    case 'arrival':
      return 'var(--positive, #16764B)';
    case 'connection':
      return 'var(--action, #0756C9)';
    default:
      return 'var(--action, #0756C9)';
  }
}

export interface NotificationToastProps {
  navigate?: (to: string) => void;
}

export default function NotificationToast({ navigate }: NotificationToastProps) {
  const { activeTripId, a11y } = useApp();
  const { notifications, markRead } = useNotifications();
  const [activeToast, setActiveToast] = useState<AppNotification | null>(null);
  const [paused, setPaused] = useState(false);

  const initializedRef = useRef(false);
  const seenIdsRef = useRef<Set<string>>(new Set());

  const goTo = useCallback(
    (to: string) => {
      if (navigate) {
        navigate(to);
        return;
      }
      window.history.pushState({}, '', to);
      window.dispatchEvent(new PopStateEvent('popstate'));
      window.scrollTo(0, 0);
    },
    [navigate]
  );

  useEffect(() => {
    if (!initializedRef.current) {
      for (const item of notifications) {
        seenIdsRef.current.add(item.id);
      }
      initializedRef.current = true;
      return;
    }

    const newlyArrived = notifications.find(
      (item) =>
        !item.read &&
        !item.id.startsWith('tip-') &&
        !seenIdsRef.current.has(item.id)
    );

    for (const item of notifications) {
      seenIdsRef.current.add(item.id);
    }

    if (newlyArrived) {
      setActiveToast(newlyArrived);
    }
  }, [notifications]);

  useEffect(() => {
    if (!activeToast || paused) return;
    const timer = window.setTimeout(() => {
      setActiveToast(null);
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [activeToast, paused]);

  const dismiss = useCallback(() => {
    setActiveToast(null);
  }, []);

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      style={{
        position: 'fixed',
        right: '16px',
        bottom: '16px',
        zIndex: 750,
        width: 'min(380px, calc(100vw - 32px))',
        pointerEvents: activeToast ? 'auto' : 'none',
      }}
    >
      {activeToast && (
        <div
          role="status"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
          style={{
            background: 'var(--panel, #FFFFFF)',
            color: 'var(--text, #13233B)',
            border: '1px solid var(--border, #D8E0E8)',
            borderLeft: `4px solid ${accentForKind(activeToast.kind)}`,
            borderRadius: '6px',
            boxShadow: 'var(--shadow-lg, 0 8px 24px rgba(16, 36, 59, 0.14))',
            padding: '12px 14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            transition: a11y.reducedMotion ? 'none' : 'opacity 160ms ease, transform 160ms ease',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
            <span
              aria-hidden="true"
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '4px',
                background: 'var(--bg-soft, #EDF1F6)',
                color: accentForKind(activeToast.kind),
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                marginTop: '2px',
              }}
            >
              <Icon name={KIND_ICON[activeToast.kind]} size={18} />
            </span>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '8px' }}>
                <strong style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text, #13233B)' }}>
                  {activeToast.title}
                </strong>
                <span style={{ fontSize: '12px', color: 'var(--text-muted, #53657B)', flexShrink: 0 }}>
                  {activeToast.time || 'Now'}
                </span>
              </div>
              <p style={{ margin: '4px 0 0', fontSize: '13px', lineHeight: 1.4, color: 'var(--text-muted, #53657B)' }}>
                {activeToast.message}
              </p>
            </div>

            <button
              type="button"
              onClick={dismiss}
              aria-label="Dismiss notification"
              style={{
                minWidth: '44px',
                minHeight: '44px',
                margin: '-6px -8px -6px 0',
                padding: '0',
                border: 'none',
                background: 'transparent',
                color: 'var(--text-muted, #53657B)',
                borderRadius: '4px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Icon name="close" size={16} />
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingLeft: '42px', flexWrap: 'wrap' }}>
            {activeTripId && (
              <button
                type="button"
                className="btn"
                style={{ minHeight: '44px', padding: '8px 12px', fontSize: '13px', borderRadius: '4px' }}
                onClick={() => {
                  markRead(activeToast.id);
                  dismiss();
                  goTo(`/trip/${activeTripId}`);
                }}
              >
                View trip
              </button>
            )}
            <button
              type="button"
              className="btn-outline"
              style={{ minHeight: '44px', padding: '8px 12px', fontSize: '13px', borderRadius: '4px' }}
              onClick={() => {
                markRead(activeToast.id);
                dismiss();
                goTo('/notifications');
              }}
            >
              Open notifications
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

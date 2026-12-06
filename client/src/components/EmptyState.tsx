import type { ReactNode } from 'react';
import Icon, { type IconName } from './Icon';

const VALID_ICON_NAMES = new Set<IconName>([
  'train',
  'route',
  'ticket',
  'mic',
  'location',
  'seat',
  'clock',
  'lift',
  'bus',
  'walk',
  'alert',
  'audio',
  'audio-off',
  'search',
  'home',
  'grid',
  'help',
  'settings',
  'accessibility',
  'bell',
  'user',
  'menu',
  'close',
  'pin',
  'chevron-left',
  'chevron-right',
  'check',
  'info',
  'shield',
]);

const LEGACY_ICON_MAP: Record<string, IconName> = {
  '🚄': 'train',
  '🚆': 'train',
  '🧳': 'ticket',
  '🔎': 'search',
  '🔍': 'search',
  '✅': 'check',
  '🔔': 'bell',
  history: 'ticket',
  notifications: 'bell',
  dashboard: 'train',
};

function resolveEmptyIcon(icon: IconName | string): IconName {
  if (VALID_ICON_NAMES.has(icon as IconName)) {
    return icon as IconName;
  }
  return LEGACY_ICON_MAP[icon] ?? 'info';
}

export interface EmptyStateProps {
  icon: IconName | string;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  secondary?: ReactNode;
}

export default function EmptyState({
  icon,
  title,
  message,
  actionLabel,
  onAction,
  secondary,
}: EmptyStateProps) {
  return (
    <div className="empty-state">
      <span className="empty-state-icon" aria-hidden="true">
        <Icon name={resolveEmptyIcon(icon)} size={32} />
      </span>
      <h3>{title}</h3>
      <p>{message}</p>
      {actionLabel && onAction && (
        <button type="button" className="btn" onClick={onAction}>
          {actionLabel}
        </button>
      )}
      {secondary}
    </div>
  );
}

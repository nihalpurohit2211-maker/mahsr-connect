import type { CSSProperties } from 'react';
import spriteMarkup from '../assets/icons.svg?raw';

export type IconName =
  | 'train'
  | 'route'
  | 'ticket'
  | 'mic'
  | 'location'
  | 'seat'
  | 'clock'
  | 'lift'
  | 'bus'
  | 'walk'
  | 'alert'
  | 'audio'
  | 'audio-off'
  | 'search'
  | 'home'
  | 'grid'
  | 'help'
  | 'settings'
  | 'accessibility'
  | 'bell'
  | 'user'
  | 'menu'
  | 'close'
  | 'pin'
  | 'chevron-left'
  | 'chevron-right'
  | 'check'
  | 'info'
  | 'shield'
  | 'sun'
  | 'moon'
  | 'monitor';

export interface IconProps {
  name: IconName;
  size?: number;
  title?: string;
  className?: string;
  style?: CSSProperties;
}

const SPRITE_HOST_ID = 'mahsr-icon-sprite';

function ensureSprite() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(SPRITE_HOST_ID)) return;
  const host = document.createElement('div');
  host.id = SPRITE_HOST_ID;
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText =
    'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;';
  host.innerHTML = spriteMarkup;
  document.body.prepend(host);
}

export default function Icon({
  name,
  size = 20,
  title,
  className,
  style,
}: IconProps) {
  ensureSprite();

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className ? `mahsr-icon ${className}` : 'mahsr-icon'}
      style={{ flexShrink: 0, ...style }}
      role={title ? 'img' : undefined}
      aria-label={title || undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      <use href={`#mahsr-icon-${name}`} />
    </svg>
  );
}

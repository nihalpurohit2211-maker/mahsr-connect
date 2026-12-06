import { useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { getHistory } from '../utils/history';
import { themeModeLabel } from '../utils/theme';
import Icon from './Icon';

export interface UserAvatarMenuProps {
  onNavigate: (to: string) => void;
  onOpenSettings: () => void;
}

export default function UserAvatarMenu({ onNavigate, onOpenSettings }: UserAvatarMenuProps) {
  const { user, signOut, themeMode, resolvedTheme, t } = useApp();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const bookings = getHistory(user).length;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (wrapRef.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const go = (to: string) => {
    setOpen(false);
    onNavigate(to);
  };

  return (
    <div className="avatar-menu" ref={wrapRef}>
      <button
        type="button"
        className={`avatar-trigger${open ? ' is-open' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={user ? `Account menu for ${user.name}` : 'Account menu'}
        onClick={() => setOpen((value) => !value)}
      >
        {user ? (
          <span className="avatar-initials" aria-hidden="true">
            {user.initials}
          </span>
        ) : (
          <span className="avatar-guest" aria-hidden="true">
            <Icon name="user" size={18} />
          </span>
        )}
        <span className="avatar-name">{user ? user.name.split(' ')[0] : t('shell.signIn')}</span>
        <svg className="avatar-chevron" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className="avatar-dropdown animate-slide-down" role="menu" aria-label="Account">
          <div className="avatar-dropdown-head">
            {user ? (
              <>
                <span className="avatar-large" aria-hidden="true">
                  {user.initials}
                </span>
                <span>
                  <strong>{user.name}</strong>
                  <small>{user.email}</small>
                </span>
              </>
            ) : (
              <>
                <span className="avatar-large is-guest" aria-hidden="true">
                  <Icon name="user" size={20} />
                </span>
                <span>
                  <strong>{t('shell.guestTraveller')}</strong>
                  <small>{t('shell.guestSubtitle')}</small>
                </span>
              </>
            )}
          </div>

          <div className="avatar-stats">
            <span>
              <strong>{bookings}</strong>
              <small>{t('shell.journeysCount')}</small>
            </span>
            <span>
              <strong>{themeModeLabel(themeMode)}</strong>
              <small>{resolvedTheme} {t('shell.theme').toLowerCase()}</small>
            </span>
          </div>

          <div className="avatar-menu-list">
            <button type="button" role="menuitem" onClick={() => go('/dashboard')}>
              <Icon name="grid" size={16} /> {t('nav.dashboard')}
            </button>
            <button type="button" role="menuitem" onClick={() => go('/history')}>
              <Icon name="ticket" size={16} /> {t('nav.history')}
            </button>
            <button type="button" role="menuitem" onClick={() => go('/notifications')}>
              <Icon name="bell" size={16} /> {t('shell.notifications')}
            </button>
            <button type="button" role="menuitem" onClick={() => go('/support')}>
              <Icon name="help" size={16} /> {t('nav.support')}
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenSettings();
              }}
            >
              <Icon name="settings" size={16} /> {t('nav.settings')}
            </button>
          </div>

          <div className="avatar-menu-foot">
            {user ? (
              <button
                type="button"
                role="menuitem"
                className="avatar-signout"
                onClick={() => {
                  signOut();
                  setOpen(false);
                }}
              >
                {t('shell.signOut')}
              </button>
            ) : (
              <button type="button" role="menuitem" className="avatar-signin" onClick={() => go('/login')}>
                {t('shell.signIn')}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

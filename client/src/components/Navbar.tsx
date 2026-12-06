import { useState, type RefObject } from 'react';
import { useApp } from '../context/AppContext';
import { LANG_LABELS, type Lang } from '../i18n/translations';
import DemoControls from './DemoControls';
import A11yControls from './A11yControls';
import ThemeToggle from './ThemeToggle';
import UserAvatarMenu from './UserAvatarMenu';
import NotificationsPanel from './NotificationsPanel';
import Icon from './Icon';
import { useNotifications } from '../hooks/useNotifications';

export interface NavbarProps {
  navigate: (to: string) => void;
  pathname: string;
  tripHref: string;
  speaking: boolean;
  onVoiceToggle: () => void;
  onOpenSettings: () => void;
  activeTripId: string | null;
  mobileOpen?: boolean;
  onToggleMobileMenu?: () => void;
  burgerRef?: RefObject<HTMLButtonElement>;
}

export default function Navbar({
  navigate,
  tripHref,
  speaking,
  onVoiceToggle,
  onOpenSettings,
  activeTripId,
  mobileOpen = false,
  onToggleMobileMenu,
  burgerRef,
}: NavbarProps) {
  const { lang, setLang, t } = useApp();
  const { unreadCount } = useNotifications();
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const go = (to: string) => {
    setNotificationsOpen(false);
    navigate(to);
  };

  const topLinks = [
    { path: '/search', label: 'Plan Travel' },
    { path: tripHref, label: 'My Trips' },
    { path: '/stations/BSR', label: 'Stations' },
    { path: '/services', label: 'Services' },
    { path: '/support', label: 'Help' },
  ];

  return (
    <header className="header navbar">
      <a
        href="/"
        className="brand navbar-brand"
        onClick={(event) => {
          event.preventDefault();
          go('/');
        }}
        aria-label="MAHSR Connect home"
      >
        <svg viewBox="0 0 38 22" width="34" height="20" aria-hidden="true">
          <path
            fill="var(--brand-mark)"
            d="M2 16C13 12 22 2 33 5c2.5.8 4 3 4.5 6.5-8-4.5-15-4-23 0L3 18Z"
          />
          <path fill="var(--brand-stripe)" d="M4 20c12-3 19-11 31-8-8.5-.5-14.5 6.5-24 8Z" />
        </svg>
        <span className="brand-copy">
          <span className="brand-name">MAHSR Connect</span>
          <span className="brand-tagline">Boisar · Surat · Ahmedabad</span>
        </span>
      </a>

      <nav className="nav navbar-links" aria-label="Primary navigation">
        {topLinks.map((item) => (
          <a
            key={item.label}
            href={item.path}
            className="nav-link hide-on-phone"
            onClick={(event) => {
              event.preventDefault();
              go(item.path);
            }}
          >
            {item.label}
          </a>
        ))}
      </nav>

      <div className="header-right navbar-actions">
        <button
          type="button"
          className={`nav-link utility voice-nav-btn${speaking ? ' is-speaking' : ''}`}
          onClick={onVoiceToggle}
          aria-pressed={speaking}
          aria-label={speaking ? 'Stop voice guide' : t('nav.voiceGuide')}
          title={
            speaking
              ? 'Stop voice guide (Ctrl+B)'
              : 'Read the current page summary aloud · Press Ctrl+B for Voice Assistant'
          }
        >
          <Icon name={speaking ? 'audio-off' : 'audio'} size={18} />
          <span className="voice-nav-label">{speaking ? 'Stop voice' : t('nav.voiceGuide')}</span>
        </button>

        <DemoControls tripId={activeTripId || undefined} navigate={navigate} />

        <div className="navbar-notifications">
          <button
            type="button"
            className={`notifications-bell${notificationsOpen ? ' is-open' : ''}`}
            aria-label={`Notifications, ${unreadCount} unread`}
            aria-haspopup="dialog"
            aria-expanded={notificationsOpen}
            aria-controls="notifications-panel"
            onClick={() => setNotificationsOpen((value) => !value)}
          >
            <Icon name="bell" size={18} />
            {unreadCount > 0 && (
              <span className="unread-dot" aria-label={`${unreadCount} unread notifications`}>
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
          <NotificationsPanel
            open={notificationsOpen}
            onClose={() => setNotificationsOpen(false)}
            onNavigate={go}
          />
        </div>

        <div className="navbar-theme">
          <ThemeToggle />
        </div>

        <div className="navbar-a11y">
          <A11yControls />
        </div>

        <UserAvatarMenu onNavigate={go} onOpenSettings={onOpenSettings} />

        <select
          className="lang-select"
          aria-label="Language"
          value={lang}
          onChange={(event) => setLang(event.target.value as Lang)}
        >
          {(Object.keys(LANG_LABELS) as Lang[]).map((code) => (
            <option key={code} value={code}>
              {code === 'en' ? LANG_LABELS[code].code : LANG_LABELS[code].name}
            </option>
          ))}
        </select>

        {onToggleMobileMenu && (
          <button
            ref={burgerRef}
            type="button"
            className={`navbar-burger${mobileOpen ? ' is-open' : ''}`}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={onToggleMobileMenu}
          >
            <Icon name={mobileOpen ? 'close' : 'menu'} size={20} />
          </button>
        )}
      </div>
    </header>
  );
}

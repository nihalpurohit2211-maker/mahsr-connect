import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useApp } from '../context/AppContext';
import Icon, { type IconName } from './Icon';
import Navbar from './Navbar';

export interface AppShellProps {
  pathname: string;
  navigate: (to: string) => void;
  tripHref: string;
  activeTripId: string | null;
  speaking: boolean;
  onVoiceToggle: () => void;
  onOpenSettings: () => void;
  demoError?: string;
  bookingProgress?: ReactNode;
  isFullBleed?: boolean;
  mainRef: React.RefObject<HTMLElement>;
  children: ReactNode;
}

interface RailItem {
  id: string;
  path: string;
  label: string;
  icon: IconName;
  match: (pathname: string) => boolean;
}

interface RailGroup {
  id: string;
  label: string;
  items: RailItem[];
}

const RAIL_PIN_STORAGE_KEY = 'mahsr_rail_pinned';

export default function AppShell({
  pathname,
  navigate,
  tripHref,
  activeTripId,
  speaking,
  onVoiceToggle,
  onOpenSettings,
  demoError,
  bookingProgress,
  isFullBleed,
  mainRef,
  children,
}: AppShellProps) {
  const { t, a11y, toggleStepFree } = useApp();
  const [pinned, setPinned] = useState<boolean>(() => {
    try {
      return localStorage.getItem(RAIL_PIN_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [hovered, setHovered] = useState(false);
  const [focusInside, setFocusInside] = useState(false);
  const [escaped, setEscaped] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const railRef = useRef<HTMLElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const burgerRef = useRef<HTMLButtonElement>(null);

  const railExpanded = pinned || ((hovered || focusInside) && !escaped);

  const togglePin = () => {
    setPinned((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(RAIL_PIN_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors in restricted environments
      }
      if (!next) {
        setEscaped(false);
      }
      return next;
    });
  };

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Mobile drawer: scroll lock, Escape, and focus trap
  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const drawer = drawerRef.current;
    const getFocusable = () =>
      drawer
        ? Array.from(
            drawer.querySelectorAll<HTMLElement>(
              'a[href], button:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
            )
          )
        : [];

    const first = getFocusable()[0];
    first?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMobileOpen(false);
        burgerRef.current?.focus();
        return;
      }
      if (event.key === 'Tab') {
        const focusables = getFocusable();
        if (focusables.length === 0) return;
        const firstEl = focusables[0];
        const lastEl = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === firstEl) {
          event.preventDefault();
          lastEl.focus();
        } else if (!event.shiftKey && document.activeElement === lastEl) {
          event.preventDefault();
          firstEl.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen]);

  const ticketHref = activeTripId ? `/ticket/${activeTripId}` : '/trip';

  const railGroups: RailGroup[] = [
    {
      id: 'travel',
      label: 'Travel',
      items: [
        {
          id: 'home',
          path: '/',
          label: 'Home',
          icon: 'home',
          match: (p) => p === '/',
        },
        {
          id: 'search',
          path: '/search',
          label: t('nav.findTrain'),
          icon: 'search',
          match: (p) => ['/search', '/results', '/seat', '/review'].includes(p),
        },
        {
          id: 'plan',
          path: '/plan',
          label: t('nav.helpPlan'),
          icon: 'route',
          match: (p) => p === '/plan' || p === '/guide',
        },
        {
          id: 'trip',
          path: tripHref,
          label: t('nav.myTrip'),
          icon: 'train',
          match: (p) =>
            p.startsWith('/trip') || p.startsWith('/onboard') || p.startsWith('/arrival'),
        },
        {
          id: 'ticket',
          path: ticketHref,
          label: t('booking.ticket'),
          icon: 'ticket',
          match: (p) => p.startsWith('/ticket'),
        },
      ],
    },
    {
      id: 'stations',
      label: 'Stations',
      items: [
        {
          id: 'stations',
          path: '/stations/BSR',
          label: 'Stations',
          icon: 'location',
          match: (p) => p.startsWith('/station'),
        },
      ],
    },
    {
      id: 'services',
      label: 'Services',
      items: [
        {
          id: 'services',
          path: '/services',
          label: 'Services',
          icon: 'grid',
          match: (p) => p === '/services',
        },
        {
          id: 'account',
          path: '/dashboard',
          label: 'Account',
          icon: 'user',
          match: (p) => p === '/dashboard',
        },
        {
          id: 'history',
          path: '/history',
          label: 'History',
          icon: 'clock',
          match: (p) => p === '/history',
        },
        {
          id: 'notifications',
          path: '/notifications',
          label: 'Alerts',
          icon: 'bell',
          match: (p) => p === '/notifications',
        },
      ],
    },
    {
      id: 'support',
      label: 'Help & Settings',
      items: [
        {
          id: 'support',
          path: '/support',
          label: 'Help',
          icon: 'help',
          match: (p) => p === '/support',
        },
        {
          id: 'settings',
          path: '/settings',
          label: 'Accessible Travel',
          icon: 'accessibility',
          match: (p) => p === '/settings',
        },
      ],
    },
  ];

  const handleRailKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape' && !pinned) {
      event.preventDefault();
      setEscaped(true);
      setHovered(false);
      setFocusInside(false);
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      return;
    }

    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const rail = railRef.current;
    if (!rail) return;
    const items = Array.from(rail.querySelectorAll<HTMLElement>('[data-rail-item="true"]'));
    if (items.length === 0) return;

    const currentIndex = items.indexOf(document.activeElement as HTMLElement);
    if (currentIndex === -1) return;

    event.preventDefault();
    let nextIndex = currentIndex;
    if (event.key === 'ArrowDown') {
      nextIndex = (currentIndex + 1) % items.length;
    } else if (event.key === 'ArrowUp') {
      nextIndex = (currentIndex - 1 + items.length) % items.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = items.length - 1;
    }
    items[nextIndex]?.focus();
  };

  const go = (to: string) => {
    setMobileOpen(false);
    navigate(to);
  };

  const isSearchActive = ['/search', '/results', '/seat', '/review'].includes(pathname);
  const isTripActive =
    pathname.startsWith('/trip') ||
    pathname.startsWith('/onboard') ||
    pathname.startsWith('/arrival');
  const isTicketActive = pathname.startsWith('/ticket');
  const isAccountActive = ['/dashboard', '/history', '/settings', '/notifications', '/support'].includes(pathname);

  return (
    <div className={`shell app-shell${pinned ? ' app-shell--pinned' : ''}`}>
      <a href="#main-content" className="skip">
        Skip to content
      </a>

      <Navbar
        navigate={navigate}
        pathname={pathname}
        tripHref={tripHref}
        speaking={speaking}
        onVoiceToggle={onVoiceToggle}
        onOpenSettings={onOpenSettings}
        activeTripId={activeTripId}
        mobileOpen={mobileOpen}
        onToggleMobileMenu={() => setMobileOpen((prev) => !prev)}
        burgerRef={burgerRef}
      />

      <aside
        ref={railRef}
        className={`app-rail${railExpanded ? ' is-expanded' : ''}${pinned ? ' is-pinned' : ''}`}
        aria-label="Corridor navigation"
        onMouseEnter={() => {
          setEscaped(false);
          setHovered(true);
        }}
        onMouseLeave={() => {
          setHovered(false);
          setEscaped(false);
        }}
        onFocus={() => {
          setEscaped(false);
          setFocusInside(true);
        }}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setFocusInside(false);
            setEscaped(false);
          }
        }}
        onKeyDown={handleRailKeyDown}
      >
        <div className="rail-head">
          <button
            type="button"
            className="rail-pin-btn"
            data-rail-item="true"
            aria-pressed={pinned}
            aria-label={pinned ? 'Unpin navigation rail' : 'Pin navigation rail'}
            title={pinned ? 'Unpin sidebar' : 'Pin sidebar'}
            onClick={togglePin}
          >
            <Icon name={pinned ? 'chevron-left' : 'pin'} size={18} />
            <span className="rail-label">{pinned ? 'Collapse rail' : 'Pin rail'}</span>
          </button>
        </div>

        <nav className="rail-nav" aria-label="Workspace sections">
          {railGroups.map((group) => (
            <div key={group.id} className="rail-group">
              <div className="rail-group-label" aria-hidden={!railExpanded}>
                {group.label}
              </div>
              {group.items.map((item) => {
                const active = item.match(pathname);
                return (
                  <a
                    key={item.id}
                    href={item.path}
                    data-rail-item="true"
                    className={`rail-link${active ? ' is-active' : ''}`}
                    aria-current={active ? 'page' : undefined}
                    title={!railExpanded ? item.label : undefined}
                    onClick={(event) => {
                      event.preventDefault();
                      go(item.path);
                    }}
                  >
                    <Icon name={item.icon} size={20} />
                    <span className="rail-label">{item.label}</span>
                  </a>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>

      {mobileOpen && (
        <div
          className="mobile-drawer-backdrop"
          onClick={() => {
            setMobileOpen(false);
            burgerRef.current?.focus();
          }}
        >
          <div
            ref={drawerRef}
            className="mobile-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mobile-drawer-head">
              <strong>MAHSR Connect</strong>
              <button
                type="button"
                className="mobile-drawer-close"
                aria-label="Close navigation menu"
                onClick={() => {
                  setMobileOpen(false);
                  burgerRef.current?.focus();
                }}
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <nav className="mobile-drawer-nav" aria-label="Mobile menu links">
              {railGroups.map((group) => (
                <div key={group.id} className="mobile-drawer-group">
                  <div className="mobile-drawer-group-label">{group.label}</div>
                  {group.items.map((item) => {
                    const active = item.match(pathname);
                    return (
                      <a
                        key={item.id}
                        href={item.path}
                        className={`mobile-drawer-link${active ? ' is-active' : ''}`}
                        aria-current={active ? 'page' : undefined}
                        onClick={(event) => {
                          event.preventDefault();
                          go(item.path);
                        }}
                      >
                        <Icon name={item.icon} size={18} />
                        <span>{item.label}</span>
                      </a>
                    );
                  })}
                </div>
              ))}
            </nav>

            <div className="mobile-drawer-tools">
              <button
                type="button"
                className="btn-outline"
                onClick={() => {
                  setMobileOpen(false);
                  onVoiceToggle();
                }}
              >
                <Icon name={speaking ? 'audio-off' : 'audio'} size={18} />
                <span>{speaking ? 'Stop voice guide' : t('nav.voiceGuide')}</span>
              </button>
              <button
                type="button"
                className="btn-outline"
                aria-pressed={a11y.stepFree}
                onClick={toggleStepFree}
              >
                <Icon name="accessibility" size={18} />
                <span>{a11y.stepFree ? 'Step-free: On' : 'Step-free: Off'}</span>
              </button>
              <button
                type="button"
                className="btn-outline"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenSettings();
                }}
              >
                <Icon name="settings" size={18} />
                <span>Settings</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <main
        ref={mainRef}
        id="main-content"
        tabIndex={-1}
        className={isFullBleed ? 'app-main main-full-bleed' : 'app-main'}
      >
        {demoError && (
          <div className="status error" role="alert">
            {demoError}
          </div>
        )}
        {bookingProgress}
        <div className="app-main-inner">{children}</div>
      </main>

      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        <a
          href="/search"
          className={isSearchActive ? 'active' : ''}
          aria-current={isSearchActive ? 'page' : undefined}
          onClick={(event) => {
            event.preventDefault();
            go('/search');
          }}
        >
          <Icon name="search" size={20} />
          <span>{t('nav.findTrain')}</span>
        </a>
        <a
          href={tripHref}
          className={isTripActive ? 'active' : ''}
          aria-current={isTripActive ? 'page' : undefined}
          onClick={(event) => {
            event.preventDefault();
            go(tripHref);
          }}
        >
          <Icon name="train" size={20} />
          <span>{t('nav.myTrip')}</span>
        </a>
        <a
          href={ticketHref}
          className={isTicketActive ? 'active' : ''}
          aria-current={isTicketActive ? 'page' : undefined}
          onClick={(event) => {
            event.preventDefault();
            go(ticketHref);
          }}
        >
          <Icon name="ticket" size={20} />
          <span>{t('booking.ticket')}</span>
        </a>
        <a
          href="/dashboard"
          className={isAccountActive ? 'active' : ''}
          aria-current={isAccountActive ? 'page' : undefined}
          onClick={(event) => {
            event.preventDefault();
            go('/dashboard');
          }}
        >
          <Icon name="user" size={20} />
          <span>Account</span>
        </a>
      </nav>
    </div>
  );
}

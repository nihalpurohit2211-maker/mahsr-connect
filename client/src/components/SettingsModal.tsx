import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useLocalStorage } from '../hooks/useLocalStorage';
import {
  A11Y_PROFILE_EVENT,
  DEFAULT_ACCESSIBILITY_PROFILE,
  applyHighContrastClass,
  describeRankingImpact,
  loadAccessibilityProfile,
  resetAccessibilityProfile,
  saveAccessibilityProfile,
  type AccessibilityProfile,
  type ContrastMode,
  type SeatPreference,
  type TextScale,
} from '../utils/a11yProfile';
import { clearHistory } from '../utils/history';
import { THEME_OPTIONS, type ThemeMode } from '../utils/theme';
import Icon, { type IconName } from './Icon';

export interface NotificationPrefs {
  journeyAlerts: boolean;
  platformChanges: boolean;
  delays: boolean;
  stepFree: boolean;
  productTips: boolean;
}

export interface JourneyPrefs {
  autoTrack: boolean;
  rememberSearch: boolean;
  stepFreeByDefault: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  journeyAlerts: true,
  platformChanges: true,
  delays: true,
  stepFree: true,
  productTips: true,
};

export const DEFAULT_JOURNEY_PREFS: JourneyPrefs = {
  autoTrack: true,
  rememberSearch: true,
  stepFreeByDefault: false,
};

const NOTIFICATION_PREFS_KEY = 'mahsr_notification_prefs';
const JOURNEY_PREFS_KEY = 'mahsr_journey_prefs';
const READ_KEY = 'mahsr_read_notifications';

const TRANSFER_BUFFER_OPTIONS = [0, 5, 10, 15, 20, 30];

const SEAT_PREF_OPTIONS: Array<{ value: SeatPreference; label: string }> = [
  { value: 'any', label: 'No preference' },
  { value: 'accessible', label: 'Accessible / wheelchair space' },
  { value: 'near_door', label: 'Near coach door' },
  { value: 'aisle', label: 'Aisle seat' },
  { value: 'window', label: 'Window seat' },
];

const THEME_ICON_MAP: Record<ThemeMode, IconName> = {
  light: 'info',
  dark: 'shield',
  system: 'settings',
};

function Toggle({
  checked,
  onChange,
  label,
  hint,
  id,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  hint?: string;
  id?: string;
}) {
  return (
    <label className="settings-toggle" htmlFor={id}>
      <span className="settings-toggle-copy">
        <strong>{label}</strong>
        {hint && <small>{hint}</small>}
      </span>
      <span className={`switch${checked ? ' is-on' : ''}`}>
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="switch-track" aria-hidden="true">
          <span className="switch-thumb" />
        </span>
      </span>
    </label>
  );
}

export function SettingsPanel({
  compact = false,
  navigate,
}: {
  compact?: boolean;
  navigate?: (to: string) => void;
}) {
  const {
    themeMode,
    resolvedTheme,
    setThemeMode,
    a11y,
    setReducedMotion,
    setStepFreeGlobal,
    cycleFontScale,
    user,
    signOut,
  } = useApp();

  const [profile, setProfile] = useState<AccessibilityProfile>(() => {
    const loaded = loadAccessibilityProfile();
    return {
      ...loaded,
      stepFreeRequired: loaded.stepFreeRequired || a11y.stepFree,
      textScale: a11y.fontScale,
      reduceMotion: a11y.reducedMotion,
    };
  });

  const [saveMessage, setSaveMessage] = useState('');
  const [activeTab, setActiveTab] = useState<'travel' | 'display' | 'alerts'>('travel');

  const [notificationPrefs, setNotificationPrefs] = useLocalStorage<NotificationPrefs>(
    NOTIFICATION_PREFS_KEY,
    DEFAULT_NOTIFICATION_PREFS
  );
  const [journeyPrefs, setJourneyPrefs] = useLocalStorage<JourneyPrefs>(
    JOURNEY_PREFS_KEY,
    DEFAULT_JOURNEY_PREFS
  );
  const [cleared, setCleared] = useState('');

  useEffect(() => {
    const onExternalChange = (event: Event) => {
      const detail = (event as CustomEvent<AccessibilityProfile>).detail;
      if (detail) {
        setProfile(detail);
      }
    };
    window.addEventListener(A11Y_PROFILE_EVENT, onExternalChange);
    return () => window.removeEventListener(A11Y_PROFILE_EVENT, onExternalChange);
  }, []);

  const rankingPreview = useMemo(() => describeRankingImpact(profile), [profile]);

  const updateProfile = <K extends keyof AccessibilityProfile>(
    key: K,
    value: AccessibilityProfile[K]
  ) => {
    setProfile((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'contrast') {
        applyHighContrastClass(value as ContrastMode);
      }
      return next;
    });
    setSaveMessage('');
  };

  const applyScaleToContext = (targetScale: TextScale) => {
    const order: TextScale[] = ['normal', 'large', 'xl'];
    const currentIdx = order.indexOf(a11y.fontScale);
    const targetIdx = order.indexOf(targetScale);
    if (currentIdx === -1 || targetIdx === -1) return;
    const steps = (targetIdx - currentIdx + order.length) % order.length;
    for (let i = 0; i < steps; i++) {
      cycleFontScale();
    }
  };

  const handleSaveProfile = () => {
    const saved = saveAccessibilityProfile(profile);
    setProfile(saved);
    setStepFreeGlobal(saved.stepFreeRequired);
    setReducedMotion(saved.reduceMotion);
    applyScaleToContext(saved.textScale);
    setSaveMessage(
      saved.saveOptIn
        ? 'Preferences saved on this device and applied to journey search.'
        : 'Preferences applied for this session only (not saved to device storage).'
    );
  };

  const handleResetProfile = () => {
    const fresh = resetAccessibilityProfile();
    setProfile(fresh);
    setStepFreeGlobal(false);
    setReducedMotion(false);
    applyScaleToContext('normal');
    setSaveMessage('Accessible travel preferences reset to defaults.');
  };

  const updateNotification = (key: keyof NotificationPrefs, value: boolean) =>
    setNotificationPrefs((previous) => ({ ...previous, [key]: value }));

  const updateJourney = (key: keyof JourneyPrefs, value: boolean) =>
    setJourneyPrefs((previous) => ({ ...previous, [key]: value }));

  const handleClearHistory = () => {
    clearHistory(user);
    setCleared('Journey history cleared.');
    window.setTimeout(() => setCleared(''), 3200);
  };

  const handleClearNotifications = () => {
    try {
      localStorage.removeItem(READ_KEY);
    } catch {
      // ignore
    }
    setCleared('Notification read state reset.');
    window.setTimeout(() => setCleared(''), 3200);
  };

  const openSupportPage = () => {
    if (navigate) {
      navigate('/support');
      return;
    }
    window.history.pushState({}, '', '/support');
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  return (
    <div className={`settings-panel a11y-travel-panel${compact ? ' is-compact' : ''}`}>
      <div className="a11y-tabs" role="tablist" aria-label="Accessible Travel sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'travel'}
          className={`a11y-tab${activeTab === 'travel' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('travel')}
        >
          Travel Preferences
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'display'}
          className={`a11y-tab${activeTab === 'display' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('display')}
        >
          Display &amp; Motion
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'alerts'}
          className={`a11y-tab${activeTab === 'alerts' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('alerts')}
        >
          Alerts &amp; Privacy
        </button>
      </div>

      {activeTab === 'travel' && (
        <div className="a11y-travel-grid">
          <div className="a11y-travel-main">
            <section className="settings-section" aria-labelledby="a11y-mobility-heading">
              <header>
                <h3 id="a11y-mobility-heading">Mobility &amp; Step-Free Routing</h3>
                <p>
                  Hard requirements filter incompatible routes. Operational preferences adjust
                  transfer buffers and convenience scoring.
                </p>
              </header>

              <Toggle
                id="a11y-step-free"
                label="Step-free route required"
                hint="Use lifts, ramps, and wide gates only; exclude routes without verified step-free access."
                checked={profile.stepFreeRequired}
                onChange={(val) => updateProfile('stepFreeRequired', val)}
              />
              <Toggle
                id="a11y-wheelchair"
                label="Wheelchair space required"
                hint="Prioritize coaches with wheelchair spaces and flag unverified formations."
                checked={profile.wheelchairSpaceRequired}
                onChange={(val) => updateProfile('wheelchairSpaceRequired', val)}
              />
              <Toggle
                id="a11y-boarding-assist"
                label="Station boarding assistance"
                hint="Request staff assistance at origin, interchange, and arrival platforms."
                checked={profile.boardingAssistanceRequested}
                onChange={(val) => updateProfile('boardingAssistanceRequested', val)}
              />
              <Toggle
                id="a11y-limited-mobility"
                label="Limited mobility / shorter walks"
                hint="Prefer direct trains, fewer transfers, and shorter station walking distances."
                checked={profile.limitedMobility}
                onChange={(val) => updateProfile('limitedMobility', val)}
              />
              <Toggle
                id="a11y-caregiver"
                label="Travelling with a caregiver"
                hint="Suggest adjacent seats together during coach and seat selection."
                checked={profile.caregiver}
                onChange={(val) => updateProfile('caregiver', val)}
              />

              <div className="a11y-select-row">
                <div className="a11y-field">
                  <label htmlFor="a11y-transfer-buffer">Extra transfer buffer</label>
                  <select
                    id="a11y-transfer-buffer"
                    value={profile.extraTransferMinutes}
                    onChange={(e) => updateProfile('extraTransferMinutes', Number(e.target.value))}
                  >
                    {TRANSFER_BUFFER_OPTIONS.map((mins) => (
                      <option key={mins} value={mins}>
                        {mins === 0 ? 'Standard interchange (0 min)' : `+${mins} minutes`}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="a11y-field">
                  <label htmlFor="a11y-seat-pref">Seat preference</label>
                  <select
                    id="a11y-seat-pref"
                    value={profile.seatPreference}
                    onChange={(e) =>
                      updateProfile('seatPreference', e.target.value as SeatPreference)
                    }
                  >
                    {SEAT_PREF_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </section>

            <section className="settings-section" aria-labelledby="a11y-sensory-heading">
              <header>
                <h3 id="a11y-sensory-heading">Sensory &amp; Guidance Support</h3>
                <p>Configure visual, hearing, and spoken navigation aids for your trip.</p>
              </header>

              <Toggle
                id="a11y-visual-guidance"
                label="Visual guidance &amp; signage emphasis"
                hint="Highlight platform, gate, and exit landmarks with clear visual steps."
                checked={profile.visualGuidance}
                onChange={(val) => updateProfile('visualGuidance', val)}
              />
              <Toggle
                id="a11y-hearing-alerts"
                label="Hearing / visual alerts"
                hint="Show visual banners for boarding, platform changes, and delays."
                checked={profile.hearingVisualAlerts}
                onChange={(val) => updateProfile('hearingVisualAlerts', val)}
              />
              <Toggle
                id="a11y-spoken-guidance"
                label="Spoken guidance"
                hint="Enable voice readouts and screen-reader route summaries."
                checked={profile.spokenGuidance}
                onChange={(val) => updateProfile('spokenGuidance', val)}
              />
            </section>

            <section className="settings-section" aria-labelledby="a11y-save-heading">
              <header>
                <h3 id="a11y-save-heading">Save Preferences</h3>
                <p>Choose whether to store these preferences on this device.</p>
              </header>

              <Toggle
                id="a11y-save-optin"
                label="Save preferences on this device"
                hint="Explicitly opt in to remember your accessible travel profile in local browser storage."
                checked={profile.saveOptIn}
                onChange={(val) => updateProfile('saveOptIn', val)}
              />

              <div className="a11y-save-actions">
                <button type="button" className="btn" onClick={handleSaveProfile}>
                  <Icon name="check" size={18} />
                  <span>Save Preferences</span>
                </button>
                <button type="button" className="btn-outline" onClick={handleResetProfile}>
                  Reset to defaults
                </button>
              </div>

              {saveMessage && (
                <p className="settings-note is-success" role="status">
                  {saveMessage}
                </p>
              )}
            </section>
          </div>

          <aside className="a11y-travel-aside" aria-label="Recommendation preview and support">
            <div className="a11y-preview-card">
              <div className="a11y-preview-head">
                <Icon name="route" size={20} />
                <h3>How Recommendations Change</h3>
              </div>
              <p className="a11y-preview-summary">{rankingPreview.summary}</p>
              {rankingPreview.adjustments.length > 0 ? (
                <ul className="a11y-preview-list">
                  {rankingPreview.adjustments.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              ) : (
                <p className="a11y-preview-empty">
                  Enable any requirement on the left to preview how routes and coaches are filtered
                  and ranked.
                </p>
              )}
              <div className="a11y-preview-coach">
                <Icon name="seat" size={18} />
                <span>
                  <strong>Coach guidance:</strong> {rankingPreview.recommendedCoach}
                </span>
              </div>
            </div>

            <div className="a11y-support-card">
              <div className="a11y-preview-head">
                <Icon name="help" size={20} />
                <h3>Need Assistance?</h3>
              </div>
              <p>
                For station mobility support or urgent help, contact the official Indian Railways
                helpline.
              </p>
              <div className="a11y-support-helpline">
                <strong>Call 139</strong>
                <span>Official Railway Helpline · 24×7 Multilingual</span>
              </div>
              <div className="a11y-support-links">
                <a
                  href="https://railmadad.indianrailways.gov.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-outline"
                >
                  Open RailMadad Portal
                </a>
                <button type="button" className="btn" onClick={openSupportPage}>
                  Help &amp; Support Center
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {activeTab === 'display' && (
        <>
          <section className="settings-section">
            <header>
              <h3>Interface Display &amp; Contrast</h3>
              <p>
                Interface settings apply to this browser and are kept separate from your trip
                requirements.
              </p>
            </header>

            <Toggle
              id="a11y-high-contrast"
              label="High contrast mode"
              hint="Increase border visibility and text contrast across all screens."
              checked={profile.contrast === 'high'}
              onChange={(checked) => {
                const nextContrast: ContrastMode = checked ? 'high' : 'default';
                const updated = { ...profile, contrast: nextContrast };
                setProfile(updated);
                saveAccessibilityProfile(updated);
              }}
            />

            <Toggle
              id="a11y-reduce-motion"
              label="Reduce motion"
              hint="Turn off page and panel animations."
              checked={a11y.reducedMotion}
              onChange={(checked) => {
                setReducedMotion(checked);
                const updated = { ...profile, reduceMotion: checked };
                setProfile(updated);
                saveAccessibilityProfile(updated);
              }}
            />

            <div className="a11y-field" style={{ marginTop: 12 }}>
              <label htmlFor="a11y-text-scale">Text size</label>
              <div className="a11y-scale-group" role="group" aria-label="Text size">
                {(['normal', 'large', 'xl'] as TextScale[]).map((scale) => (
                  <button
                    key={scale}
                    type="button"
                    aria-pressed={a11y.fontScale === scale}
                    className={`a11y-scale-btn${a11y.fontScale === scale ? ' is-selected' : ''}`}
                    onClick={() => {
                      applyScaleToContext(scale);
                      const updated = { ...profile, textScale: scale };
                      setProfile(updated);
                      saveAccessibilityProfile(updated);
                    }}
                  >
                    {scale === 'normal' ? 'Normal (100%)' : scale === 'large' ? 'Large (125%)' : 'Extra Large (150%)'}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="settings-section">
            <header>
              <h3>Color Theme</h3>
              <p>Choose how MAHSR Connect looks on this device.</p>
            </header>
            <div className="theme-options" role="radiogroup" aria-label="Theme">
              {THEME_OPTIONS.map((option) => {
                const selected = themeMode === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`theme-option${selected ? ' is-selected' : ''}`}
                    onClick={() => setThemeMode(option.value as ThemeMode)}
                  >
                    <span className="theme-option-icon" aria-hidden="true">
                      <Icon name={THEME_ICON_MAP[option.value]} size={18} />
                    </span>
                    <span className="theme-option-copy">
                      <strong>{option.label}</strong>
                      <small>{option.description}</small>
                    </span>
                    {selected && (
                      <span className="theme-option-check" aria-hidden="true">
                        <Icon name="check" size={16} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <p className="settings-note">
              Currently showing the <strong>{resolvedTheme}</strong> palette.
            </p>
          </section>
        </>
      )}

      {activeTab === 'alerts' && (
        <>
          <section className="settings-section">
            <header>
              <h3>Notifications</h3>
              <p>Pick the journey updates you want to see.</p>
            </header>
            <Toggle
              label="Journey alerts"
              hint="Boarding, arrival and on-board updates."
              checked={notificationPrefs.journeyAlerts}
              onChange={(value) => updateNotification('journeyAlerts', value)}
            />
            <Toggle
              label="Platform changes"
              hint="Know immediately when your platform moves."
              checked={notificationPrefs.platformChanges}
              onChange={(value) => updateNotification('platformChanges', value)}
            />
            <Toggle
              label="Delay updates"
              hint="Revised arrival and connection estimates."
              checked={notificationPrefs.delays}
              onChange={(value) => updateNotification('delays', value)}
            />
            <Toggle
              label="Step-free access"
              hint="Lift closures and accessible route changes."
              checked={notificationPrefs.stepFree}
              onChange={(value) => updateNotification('stepFree', value)}
            />
            <Toggle
              label="Tips and product updates"
              hint="Occasional guidance while the demo evolves."
              checked={notificationPrefs.productTips}
              onChange={(value) => updateNotification('productTips', value)}
            />
          </section>

          <section className="settings-section">
            <header>
              <h3>Journey Defaults</h3>
              <p>Defaults that make repeat bookings faster.</p>
            </header>
            <Toggle
              label="Auto-track bookings"
              hint="Save each ticket to your journey history."
              checked={journeyPrefs.autoTrack}
              onChange={(value) => updateJourney('autoTrack', value)}
            />
            <Toggle
              label="Remember last search"
              hint="Restore your route and date when you return."
              checked={journeyPrefs.rememberSearch}
              onChange={(value) => updateJourney('rememberSearch', value)}
            />
            <Toggle
              label="Step-free by default"
              hint="Pre-select lifts and ramps only on every search."
              checked={journeyPrefs.stepFreeByDefault}
              onChange={(value) => updateJourney('stepFreeByDefault', value)}
            />
          </section>

          <section className="settings-section">
            <header>
              <h3>Privacy</h3>
              <p>Everything here stays in this browser. No account required.</p>
            </header>
            <div className="settings-account">
              {user ? (
                <>
                  <span className="settings-avatar" aria-hidden="true">
                    {user.initials}
                  </span>
                  <span>
                    <strong>{user.name}</strong>
                    <small>{user.email}</small>
                  </span>
                </>
              ) : (
                <span className="settings-anon">
                  <strong>Guest traveller</strong>
                  <small>Sign in only if you want a demo profile.</small>
                </span>
              )}
            </div>
            <div className="settings-actions">
              <button
                type="button"
                className="btn-outline settings-danger"
                onClick={handleClearHistory}
              >
                Clear journey history
              </button>
              <button type="button" className="btn-outline" onClick={handleClearNotifications}>
                Reset notification read state
              </button>
              {user && (
                <button type="button" className="btn-outline settings-danger" onClick={signOut}>
                  Sign out of demo profile
                </button>
              )}
            </div>
            {cleared && (
              <p className="settings-note is-success" role="status">
                {cleared}
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function SettingsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

    openerRef.current = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusFirst = () => {
      const container = dialogRef.current;
      if (!container) return;
      const focusables = container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        container.focus();
      }
    };

    const timer = window.setTimeout(focusFirst, 20);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key !== 'Tab') return;
      const container = dialogRef.current;
      if (!container) return;

      const focusables = Array.from(
        container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      ).filter((el) => el.offsetParent !== null);

      if (focusables.length === 0) {
        event.preventDefault();
        container.focus();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (event.shiftKey) {
        if (active === first || !container.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else {
        if (active === last || !container.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      window.clearTimeout(timer);
      if (openerRef.current && typeof openerRef.current.focus === 'function') {
        openerRef.current.focus();
      }
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="settings-modal-backdrop" onMouseDown={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        tabIndex={-1}
        className="settings-modal"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="settings-modal-head">
          <div>
            <span className="eyebrow">Accessible Travel &amp; Preferences</span>
            <h2 id="settings-modal-title">Accessible Travel</h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close accessible travel settings"
          >
            <Icon name="close" size={20} />
          </button>
        </header>
        <div className="settings-modal-body">
          <SettingsPanel compact />
        </div>
      </div>
    </div>
  );
}

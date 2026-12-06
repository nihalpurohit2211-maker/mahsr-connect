import { useCallback, useEffect, useState } from 'react';
import { ApiError, api } from '../services/api';
import type { AlertPreferencesResponse } from '../types/api';
import Icon from './Icon';

const EVENT_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'platform_change', label: 'Platform changes' },
  { id: 'delay_minutes', label: 'Delay updates' },
  { id: 'boarding_open', label: 'Boarding open' },
  { id: 'departure_in_30', label: '30-min departure reminder' },
  { id: 'lift_closed', label: 'Lift & step-free closures' },
  { id: 'connection_unavailable', label: 'Onward connection alerts' },
  { id: 'arrival', label: 'Arrival updates' },
];

function validatePhoneInput(raw: string): { valid: boolean; error?: string } {
  const stripped = raw.replace(/[\s\-().]/g, '');
  if (!stripped) {
    return { valid: false, error: 'Enter a mobile number in +91 or E.164 format.' };
  }
  let normalized = stripped;
  if (/^[6-9]\d{9}$/.test(stripped)) {
    normalized = '+91' + stripped;
  } else if (/^0[6-9]\d{9}$/.test(stripped)) {
    normalized = '+91' + stripped.slice(1);
  }
  if (!/^\+[1-9]\d{7,14}$/.test(normalized)) {
    return {
      valid: false,
      error: 'Expected E.164 (e.g. +919876543210) or a 10-digit Indian mobile number.',
    };
  }
  if (normalized.startsWith('+91') && !/^\+91[6-9]\d{9}$/.test(normalized)) {
    return { valid: false, error: 'Invalid +91 mobile number (must start with 6–9).' };
  }
  return { valid: true };
}

function formatTime(ts?: number): string {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export interface PhoneAlertsCardProps {
  tripId: string;
}

export default function PhoneAlertsCard({ tripId }: PhoneAlertsCardProps) {
  const [prefs, setPrefs] = useState<AlertPreferencesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [consent, setConsent] = useState(false);
  const [phoneInput, setPhoneInput] = useState('');
  const [editingPhone, setEditingPhone] = useState(false);
  const [waProvider, setWaProvider] = useState<'twilio-whatsapp' | 'simulated'>('simulated');
  const [sandboxInfo, setSandboxInfo] = useState<{ sandboxFrom?: string | null; joinCode?: string | null }>({});
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [selectedEvents, setSelectedEvents] = useState<string[]>([
    'platform_change',
    'delay_minutes',
    'boarding_open',
  ]);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadPrefs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getAlertPreferences(tripId);
      setPrefs(data);
      setConsent(Boolean(data.consent));
      if (data.eventTypes && data.eventTypes.length > 0) {
        setSelectedEvents(data.eventTypes);
      }
      setEditingPhone(!data.maskedPhone);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load alert preferences.');
    } finally {
      setLoading(false);
    }
  }, [tripId]);

  useEffect(() => {
    void loadPrefs();
    api
      .whatsappStatus()
      .then((status) => {
        setWaProvider(status.configured ? 'twilio-whatsapp' : 'simulated');
        setSandboxInfo({ sandboxFrom: status.sandboxFrom, joinCode: status.joinCode });
      })
      .catch(() => {});
  }, [loadPrefs]);

  const toggleEvent = (eventId: string) => {
    setSelectedEvents((prev) =>
      prev.includes(eventId) ? prev.filter((id) => id !== eventId) : [...prev, eventId]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);

    if (consent && (editingPhone || !prefs?.maskedPhone)) {
      const check = validatePhoneInput(phoneInput);
      if (!check.valid) {
        setError(check.error || 'Invalid phone number.');
        return;
      }
    }

    setSaving(true);
    try {
      const payload: {
        consent: boolean;
        phone?: string;
        eventTypes?: string[];
      } = {
        consent,
        eventTypes: selectedEvents,
      };
      if (consent && (editingPhone || !prefs?.maskedPhone) && phoneInput.trim()) {
        payload.phone = phoneInput.trim();
      }
      const updated = await api.saveAlertPreferences(tripId, payload);
      setPrefs(updated);
      setConsent(Boolean(updated.consent));
      setPhoneInput('');
      setEditingPhone(!updated.maskedPhone);
      setStatusMsg(
        updated.consent
          ? updated.providerStatus === 'twilio-whatsapp'
            ? 'WhatsApp & SMS alert preferences saved.'
            : 'Simulated SMS alert preferences saved.'
          : 'Phone alerts opted out and stored number cleared.'
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save alert preferences.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveNumber = async () => {
    setError(null);
    setStatusMsg(null);
    setSaving(true);
    try {
      const updated = await api.saveAlertPreferences(tripId, {
        consent: false,
        eventTypes: selectedEvents,
        remove: true,
      });
      setPrefs(updated);
      setConsent(false);
      setPhoneInput('');
      setEditingPhone(true);
      setStatusMsg('Stored phone number removed and SMS alerts disabled.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to remove phone number.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      className="card"
      aria-labelledby="phone-alerts-heading"
      style={{
        borderRadius: 'var(--radius)',
        border: '1px solid var(--border)',
        background: 'var(--panel)',
        padding: '16px',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
          marginBottom: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Icon name="bell" size={20} />
          <h2 id="phone-alerts-heading" style={{ margin: 0, fontSize: '1.05rem', color: 'var(--ink)' }}>
            Phone updates &amp; SMS alerts
          </h2>
        </div>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '4px 8px',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--border)',
            background: 'var(--brand-amber-soft)',
            color: 'var(--warning)',
            fontSize: '0.78rem',
            fontWeight: 600,
          }}
        >
          <Icon name="info" size={14} />
          {waProvider === 'twilio-whatsapp' || prefs?.providerStatus === 'twilio-whatsapp'
            ? 'Twilio WhatsApp Sandbox'
            : 'Simulated WhatsApp/SMS'}
        </span>
      </div>

      <p style={{ margin: '0 0 12px', fontSize: '0.88rem', color: 'var(--muted)' }}>
        Opt in to receive{' '}
        {waProvider === 'twilio-whatsapp' || prefs?.providerStatus === 'twilio-whatsapp'
          ? 'live WhatsApp Sandbox'
          : 'simulated WhatsApp/SMS'}{' '}
        notifications for trip <strong>{tripId}</strong>.
        {waProvider === 'twilio-whatsapp' && sandboxInfo.joinCode && sandboxInfo.sandboxFrom && (
          <span>
            {' '}
            First send <strong>{sandboxInfo.joinCode}</strong> to{' '}
            <strong>{sandboxInfo.sandboxFrom.replace(/^whatsapp:/, '')}</strong> on WhatsApp to join the sandbox.
          </span>
        )}
      </p>

      {loading ? (
        <p style={{ margin: 0, color: 'var(--muted)', fontSize: '0.9rem' }}>
          Loading alert preferences…
        </p>
      ) : (
        <form onSubmit={handleSave} noValidate>
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              minHeight: '44px',
              cursor: 'pointer',
              fontSize: '0.95rem',
              color: 'var(--ink)',
              fontWeight: 500,
            }}
          >
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              style={{ width: '18px', height: '18px', accentColor: 'var(--action)' }}
            />
            <span>
              I consent to store my mobile number for{' '}
              {waProvider === 'twilio-whatsapp' || prefs?.providerStatus === 'twilio-whatsapp'
                ? 'WhatsApp & SMS trip updates'
                : 'simulated trip SMS updates'}
            </span>
          </label>

          {prefs?.maskedPhone && !editingPhone ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '8px',
                padding: '10px 12px',
                marginTop: '8px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border)',
                background: 'var(--bg-soft)',
              }}
            >
              <div>
                <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>Saved number</div>
                <div style={{ fontWeight: 600, color: 'var(--ink)', letterSpacing: '0.03em' }}>
                  {prefs.maskedPhone}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn-outline"
                  style={{ minHeight: '44px', borderRadius: 'var(--radius-sm)' }}
                  onClick={() => setEditingPhone(true)}
                  disabled={saving}
                >
                  Edit number
                </button>
                <button
                  type="button"
                  className="btn-outline"
                  style={{
                    minHeight: '44px',
                    borderRadius: 'var(--radius-sm)',
                    color: 'var(--danger)',
                    borderColor: 'var(--danger)',
                  }}
                  onClick={handleRemoveNumber}
                  disabled={saving}
                >
                  Remove
                </button>
              </div>
            </div>
          ) : (
            <div style={{ marginTop: '8px' }}>
              <label
                htmlFor={`phone-input-${tripId}`}
                style={{
                  display: 'block',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  color: 'var(--ink)',
                  marginBottom: '6px',
                }}
              >
                Mobile number (+91 or E.164)
              </label>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <input
                  id={`phone-input-${tripId}`}
                  type="tel"
                  inputMode="tel"
                  placeholder="+919876543210 or 9876543210"
                  value={phoneInput}
                  onChange={(e) => {
                    setPhoneInput(e.target.value);
                    if (otpSent || otpVerified || otpCode || otpNotice) {
                      setOtpSent(false);
                      setOtpVerified(false);
                      setOtpCode('');
                      setOtpNotice(null);
                    }
                  }}
                  disabled={!consent || saving}
                  style={{
                    flex: '1 1 220px',
                    minHeight: '44px',
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-strong)',
                    background: consent ? 'var(--panel)' : 'var(--bg-soft)',
                    color: 'var(--ink)',
                    fontSize: '0.95rem',
                  }}
                />
                {prefs?.maskedPhone && (
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ minHeight: '44px', borderRadius: 'var(--radius-sm)' }}
                    onClick={() => {
                      setEditingPhone(false);
                      setPhoneInput('');
                      setError(null);
                    }}
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="button"
                  className="btn-outline"
                  disabled={!consent || otpBusy || !phoneInput.trim()}
                  style={{ minHeight: '44px', borderRadius: 'var(--radius-sm)' }}
                  onClick={async () => {
                    const check = validatePhoneInput(phoneInput);
                    if (!check.valid) {
                      setError(check.error || 'Enter a valid mobile number first.');
                      return;
                    }
                    setError(null);
                    setOtpBusy(true);
                    setOtpNotice(null);
                    try {
                      const res = await api.sendOtp(phoneInput.trim());
                      setWaProvider(res.provider === 'twilio-whatsapp' ? 'twilio-whatsapp' : 'simulated');
                      setOtpSent(true);
                      setOtpVerified(false);
                      setOtpNotice(
                        res.demoOtp
                          ? `Simulated OTP sent to ${res.maskedPhone} (demo code: ${res.demoOtp}).`
                          : `WhatsApp OTP sent to ${res.maskedPhone}.`
                      );
                    } catch (err: unknown) {
                      setError(err instanceof Error ? err.message : 'Failed to send OTP.');
                    } finally {
                      setOtpBusy(false);
                    }
                  }}
                >
                  {otpBusy ? 'Sending…' : 'Send WhatsApp OTP'}
                </button>
              </div>
              {otpSent && !otpVerified && (
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px', alignItems: 'center' }}>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="6-digit OTP"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    aria-label="6-digit WhatsApp OTP code"
                    style={{
                      width: '140px',
                      minHeight: '44px',
                      padding: '8px 12px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-strong)',
                      background: 'var(--panel)',
                      color: 'var(--ink)',
                      fontSize: '0.95rem',
                    }}
                  />
                  <button
                    type="button"
                    className="btn"
                    disabled={otpBusy || otpCode.trim().length !== 6}
                    style={{ minHeight: '44px', borderRadius: 'var(--radius-sm)' }}
                    onClick={async () => {
                      setError(null);
                      setOtpBusy(true);
                      try {
                        const res = await api.verifyOtp(phoneInput.trim(), otpCode.trim());
                        if (res.verified) {
                          setOtpVerified(true);
                          setOtpNotice(`WhatsApp number ${res.maskedPhone} verified.`);
                        }
                      } catch (err: unknown) {
                        setError(err instanceof Error ? err.message : 'OTP verification failed.');
                      } finally {
                        setOtpBusy(false);
                      }
                    }}
                  >
                    Verify OTP
                  </button>
                </div>
              )}
              {otpNotice && (
                <p style={{ margin: '6px 0 0', fontSize: '0.84rem', color: otpVerified ? 'var(--positive)' : 'var(--muted)' }}>
                  {otpNotice}
                </p>
              )}
            </div>
          )}

          <fieldset
            style={{
              margin: '14px 0',
              padding: '10px 12px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border)',
            }}
          >
            <legend style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--ink)', padding: '0 4px' }}>
              Alert events
            </legend>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '4px 12px',
              }}
            >
              {EVENT_OPTIONS.map((opt) => (
                <label
                  key={opt.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    minHeight: '44px',
                    cursor: 'pointer',
                    fontSize: '0.88rem',
                    color: 'var(--ink)',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={selectedEvents.includes(opt.id)}
                    onChange={() => toggleEvent(opt.id)}
                    disabled={saving}
                    style={{ width: '16px', height: '16px', accentColor: 'var(--action)' }}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {error && (
            <div
              role="alert"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 12px',
                marginBottom: '12px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--danger-soft)',
                color: 'var(--danger)',
                fontSize: '0.88rem',
              }}
            >
              <Icon name="alert" size={16} />
              <span>{error}</span>
            </div>
          )}

          {statusMsg && (
            <div
              role="status"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 12px',
                marginBottom: '12px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--positive-soft)',
                color: 'var(--positive)',
                fontSize: '0.88rem',
              }}
            >
              <Icon name="check" size={16} />
              <span>{statusMsg}</span>
            </div>
          )}

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="submit"
              className="btn"
              disabled={saving}
              style={{ minHeight: '44px', borderRadius: 'var(--radius-sm)' }}
            >
              {saving ? 'Saving…' : 'Save alert preferences'}
            </button>
          </div>
        </form>
      )}

      {prefs && prefs.smsLog && prefs.smsLog.length > 0 && (
        <div style={{ marginTop: '16px', paddingTop: '12px', borderTop: '1px solid var(--border)' }}>
          <h3 style={{ margin: '0 0 8px', fontSize: '0.92rem', color: 'var(--ink)' }}>
            {waProvider === 'twilio-whatsapp' || prefs?.providerStatus === 'twilio-whatsapp'
              ? 'WhatsApp & SMS alert log (by event ID)'
              : 'Simulated SMS log (by event ID)'}
          </h3>
          <ul
            style={{
              listStyle: 'none',
              margin: 0,
              padding: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            {prefs.smsLog.map((entry) => {
              const eventId = (entry as { eventId?: string }).eventId || `sms-${entry.id}`;
              return (
                <li
                  key={entry.id}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border)',
                    background: 'var(--bg-soft)',
                    fontSize: '0.85rem',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: '8px',
                      flexWrap: 'wrap',
                      marginBottom: '4px',
                    }}
                  >
                    <strong style={{ color: 'var(--ink)' }}>
                      {entry.eventType} · <span style={{ fontWeight: 500, color: 'var(--muted)' }}>{eventId}</span>
                    </strong>
                    <span style={{ color: 'var(--positive)', fontWeight: 600 }}>
                      {entry.status} {formatTime(entry.createdAt)}
                    </span>
                  </div>
                  <div style={{ color: 'var(--ink)' }}>{entry.message}</div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useDictation } from '../hooks/useDictation';
import { api } from '../services/api';
import Icon from '../components/Icon';
import './support.css';

const DEFAULT_DRAFT_RECIPIENT = 'support@example.com';
const RECIPIENT_KEY = 'mahsr_support_recipient';
const EMAIL_KEY = 'mahsr_support_email';

const CATEGORIES = [
  {
    id: 'complaint',
    label: 'Booking or service complaint',
    example:
      'I booked a ticket or onboard service that is not showing correctly in My Trip. Booking reference: ____.',
  },
  {
    id: 'refund_query',
    label: 'Payment or refund query',
    example:
      'I have a question about a fare calculation or simulated refund status for booking ____.',
  },
  {
    id: 'delay',
    label: 'Delay or missed connection',
    example:
      'Train H1 was delayed by ____ minutes and affected my onward connection at ____. Please advise.',
  },
  {
    id: 'accessibility',
    label: 'Station or accessibility help',
    example:
      'I need step-free access at ____ station. The lift or boarding path was unavailable.',
  },
  {
    id: 'lost_found',
    label: 'Lost & found item',
    example:
      'I left an item (description: ____) at ____ station / coach ____ around ____ IST.',
  },
  {
    id: 'other',
    label: 'Other inquiry',
    example:
      'Please describe your question here. Include journey date, train service, and booking reference if available.',
  },
] as const;

type CategoryId = (typeof CATEGORIES)[number]['id'];
type SupportTab = 'complaint' | 'lost_found' | 'faq';

interface LocalSupportCase {
  id: string;
  bookingId?: string | null;
  stationCode?: string | null;
  category: string;
  description: string;
  status: string;
  channel?: string;
  createdAt: number;
}

const FAQ_ITEMS = [
  {
    q: 'Are support cases or assistance requests sent to Indian Railways staff?',
    a: 'No. Cases created here receive a local demo case ID and status for testing. For real railway grievances or emergencies, use official helpline 139 or RailMadad.',
  },
  {
    q: 'Is there a live chat operator available?',
    a: 'No live operator is connected in this demo. You can log a local case, prepare an email draft in your own email app, or use official 139 / RailMadad links.',
  },
  {
    q: 'How do I retrieve my ticket or check platform changes?',
    a: 'Open My Trips or Journey History to view your local ticket, QR code, and simulated live platform or delay updates.',
  },
  {
    q: 'How do I request step-free boarding or station guidance?',
    a: 'Use Accessible Travel to save step-free preferences, or open Station Explorer for floor-by-floor lift and ramp routing.',
  },
];

function readStored(key: string, fallback: string): string {
  try {
    return sessionStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export default function Support({ navigate }: { navigate: (to: string) => void }) {
  const { user, lang, activeTripId, scenario } = useApp();

  const [tab, setTab] = useState<SupportTab>('complaint');
  const [passengerEmail, setPassengerEmail] = useState(
    readStored(EMAIL_KEY, user?.email || '')
  );
  const [recipient, setRecipient] = useState(readStored(RECIPIENT_KEY, DEFAULT_DRAFT_RECIPIENT));
  const [category, setCategory] = useState<CategoryId>('complaint');
  const [stationCode, setStationCode] = useState('');
  const [bookingRef, setBookingRef] = useState(activeTripId || '');
  const [complaint, setComplaint] = useState<string>(CATEGORIES[0].example);
  const [subject, setSubject] = useState('');
  const [subjectTouched, setSubjectTouched] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; recipient?: string; complaint?: string }>({});
  const [notice, setNotice] = useState('');
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  // Local support cases from server
  const [cases, setCases] = useState<LocalSupportCase[]>([]);
  const [loadingCases, setLoadingCases] = useState(false);
  const [submittingCase, setSubmittingCase] = useState(false);
  const [caseError, setCaseError] = useState('');

  // Quick Lost & Found tab state
  const [lfItem, setLfItem] = useState('');
  const [lfLocation, setLfLocation] = useState('');
  const [lfTime, setLfTime] = useState('');
  const [submittingLf, setSubmittingLf] = useState(false);

  const emailRef = useRef<HTMLInputElement>(null);
  const recipientRef = useRef<HTMLInputElement>(null);
  const complaintRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (activeTripId && !bookingRef) setBookingRef(activeTripId);
  }, [activeTripId, bookingRef]);

  const loadCases = useCallback(async () => {
    setLoadingCases(true);
    try {
      const res = (await api.supportCases()) as any;
      setCases(Array.isArray(res?.cases) ? res.cases : []);
    } catch {
      // keep existing
    } finally {
      setLoadingCases(false);
    }
  }, []);

  useEffect(() => {
    void loadCases();
  }, [loadCases]);

  const dictationLang =
    lang === 'hi' ? 'hi-IN' : lang === 'mr' ? 'mr-IN' : lang === 'gu' ? 'gu-IN' : 'en-IN';
  const dictation = useDictation({
    lang: dictationLang,
    onFinal: (text) => {
      setComplaint((prev) => (prev.trim() ? `${prev.trimEnd()} ${text}` : text));
      setNotice('Dictation added to the complaint. Review and edit before submitting or drafting.');
    },
  });

  const categoryLabel = useMemo(
    () => CATEGORIES.find((entry) => entry.id === category)?.label || 'Other',
    [category]
  );

  const effectiveSubject = useMemo(() => {
    const base = `[MAHSR Connect] ${categoryLabel}`;
    return subjectTouched && subject.trim() ? subject.trim() : base;
  }, [categoryLabel, subject, subjectTouched]);

  const draftBody = useMemo(
    () =>
      [
        'Hello MAHSR Connect support,',
        '',
        `Passenger email: ${passengerEmail || '(not provided)'}`,
        `Category: ${categoryLabel}`,
        bookingRef ? `Booking reference: ${bookingRef}` : null,
        stationCode ? `Station: ${stationCode}` : null,
        '',
        complaint.trim() || '(no complaint details provided)',
        '',
        'This draft was created in the MAHSR Connect demo support form. It is only sent if you send it from your email app.',
      ]
        .filter((line) => line !== null)
        .join('\n'),
    [passengerEmail, categoryLabel, bookingRef, stationCode, complaint]
  );

  const draftText = useMemo(
    () => `To: ${recipient}\nSubject: ${effectiveSubject}\n\n${draftBody}`,
    [recipient, effectiveSubject, draftBody]
  );

  const chooseCategory = (next: CategoryId) => {
    const previousExample = CATEGORIES.find((entry) => entry.id === category)?.example || '';
    const nextEntry = CATEGORIES.find((entry) => entry.id === next);
    setCategory(next);
    if (nextEntry && (!complaint.trim() || complaint === previousExample)) {
      setComplaint(nextEntry.example);
    }
  };

  const validateDraft = () => {
    const next: typeof errors = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(passengerEmail.trim())) {
      next.email = 'Enter a valid passenger email for the email draft.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient.trim())) {
      next.recipient = 'Enter a valid support recipient email.';
    }
    if (!complaint.trim()) {
      next.complaint = 'Describe the issue before creating a draft.';
    }
    setErrors(next);
    if (next.email) emailRef.current?.focus();
    else if (next.recipient) recipientRef.current?.focus();
    else if (next.complaint) complaintRef.current?.focus();
    return Object.keys(next).length === 0;
  };

  const persistDraftFields = () => {
    try {
      sessionStorage.setItem(EMAIL_KEY, passengerEmail.trim());
      sessionStorage.setItem(RECIPIENT_KEY, recipient.trim());
    } catch {
      // ignore storage limits
    }
  };

  const submitLocalCase = async () => {
    if (!complaint.trim()) {
      setErrors((prev) => ({ ...prev, complaint: 'Describe the issue before logging a local case.' }));
      complaintRef.current?.focus();
      return;
    }
    setSubmittingCase(true);
    setCaseError('');
    setNotice('');
    try {
      const created = (await api.createSupportCase({
        category,
        description: complaint.trim().slice(0, 1000),
        bookingId: bookingRef.trim() || undefined,
        stationCode: stationCode || undefined,
        channel: 'web',
      } as any)) as any;
      setNotice(
        `Local demo case ${created.id} created (status: ${created.status}). Not transmitted to railway staff.`
      );
      await loadCases();
    } catch (err: any) {
      setCaseError(err?.message || 'Could not log local support case.');
    } finally {
      setSubmittingCase(false);
    }
  };

  const submitLostFoundCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lfItem.trim()) {
      setCaseError('Describe the lost item before submitting.');
      return;
    }
    setSubmittingLf(true);
    setCaseError('');
    setNotice('');
    try {
      const desc = `Lost item: ${lfItem.trim()} | Location: ${lfLocation.trim() || 'Unknown'} | Time: ${lfTime.trim() || 'Not specified'}`;
      const created = (await api.createSupportCase({
        category: 'lost_found',
        description: desc.slice(0, 1000),
        bookingId: bookingRef.trim() || undefined,
        stationCode: stationCode || undefined,
      } as any)) as any;
      setLfItem('');
      setLfLocation('');
      setLfTime('');
      setNotice(
        `Lost & found local case ${created.id} logged (status: ${created.status}). No sensitive contact details exposed.`
      );
      await loadCases();
    } catch (err: any) {
      setCaseError(err?.message || 'Could not log lost & found report.');
    } finally {
      setSubmittingLf(false);
    }
  };

  const openDraft = () => {
    if (!validateDraft()) return;
    persistDraftFields();
    const mailto = `mailto:${encodeURIComponent(recipient.trim())}?subject=${encodeURIComponent(
      effectiveSubject
    )}&body=${encodeURIComponent(draftBody)}`;
    setNotice(
      'Opening your email app with the draft. Nothing is sent until you press Send there.'
    );
    window.location.href = mailto;
  };

  const copyDraft = async () => {
    if (!validateDraft()) return;
    persistDraftFields();
    const ok = await copyText(draftText);
    setCopyState(ok ? 'copied' : 'failed');
    setNotice(
      ok
        ? 'Draft copied. Paste it into your email app and review before sending.'
        : 'Could not copy automatically. Select the draft text below and copy it manually.'
    );
  };

  return (
    <div className="account-page support-page">
      <header className="account-page-head">
        <div>
          <span className="eyebrow">Help &amp; Support</span>
          <h1>Support, lost &amp; found, and official help</h1>
          <p>
            Log a local demo support case with a trackable case ID, prepare a user-sent email
            draft, or use verified Indian Railways channels (139 / RailMadad). No live operator is
            connected here.
          </p>
        </div>
        <div className="account-page-actions">
          <button type="button" className="btn-outline" onClick={() => navigate('/services')}>
            <Icon name="grid" size={18} />
            <span>Services hub</span>
          </button>
          <button type="button" className="btn-outline" onClick={() => navigate('/dashboard')}>
            <span>Dashboard</span>
          </button>
        </div>
      </header>

      <div className="support-official-banner" role="region" aria-label="Official railway assistance">
        <div className="support-official-copy">
          <Icon name="info" size={18} />
          <span>
            <strong>Official Indian Railways Assistance:</strong> Dial <strong>139</strong> or visit{' '}
            <a
              href="https://railmadad.indianrailways.gov.in/"
              target="_blank"
              rel="noopener noreferrer"
            >
              RailMadad
            </a>
            . Local demo cases on this page are not transmitted to railway staff.
          </span>
        </div>
        <div className="support-official-actions">
          <a href="tel:139" className="btn-outline">
            Call 139
          </a>
          <a
            href="https://railmadad.indianrailways.gov.in/"
            target="_blank"
            rel="noopener noreferrer"
            className="btn-outline"
          >
            Open RailMadad
          </a>
        </div>
      </div>

      <nav className="support-tabs" role="tablist" aria-label="Help sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'complaint'}
          className={`support-tab${tab === 'complaint' ? ' is-active' : ''}`}
          onClick={() => setTab('complaint')}
        >
          Complaint &amp; Local Case
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'lost_found'}
          className={`support-tab${tab === 'lost_found' ? ' is-active' : ''}`}
          onClick={() => setTab('lost_found')}
        >
          Lost &amp; Found
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'faq'}
          className={`support-tab${tab === 'faq' ? ' is-active' : ''}`}
          onClick={() => setTab('faq')}
        >
          FAQ &amp; Official Links
        </button>
      </nav>

      {notice && (
        <p className="support-status-banner is-success" role="status" aria-live="polite">
          {notice}
        </p>
      )}
      {caseError && (
        <p className="support-status-banner is-error" role="alert">
          {caseError}
        </p>
      )}

      {tab === 'complaint' && (
        <div className="support-layout">
          <section className="panel support-form" aria-labelledby="support-form-title">
            <div className="panel-head">
              <div>
                <span className="eyebrow">Step 1</span>
                <h2 id="support-form-title">Complaint details</h2>
              </div>
            </div>

            <fieldset className="support-categories">
              <legend>Category</legend>
              <div className="support-category-grid" role="radiogroup" aria-label="Issue category">
                {CATEGORIES.map((entry) => (
                  <label
                    key={entry.id}
                    className={`support-category${category === entry.id ? ' is-active' : ''}`}
                  >
                    <input
                      type="radio"
                      name="support-category"
                      value={entry.id}
                      checked={category === entry.id}
                      onChange={() => chooseCategory(entry.id)}
                    />
                    <span>{entry.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="support-context-fields">
              <div className="field">
                <label htmlFor="support-booking-id">Booking ID (optional)</label>
                <input
                  id="support-booking-id"
                  type="text"
                  value={bookingRef}
                  onChange={(e) => setBookingRef(e.target.value)}
                  placeholder="e.g. MAHSR-..."
                />
              </div>
              <div className="field">
                <label htmlFor="support-station">Station (optional)</label>
                <select
                  id="support-station"
                  value={stationCode}
                  onChange={(e) => setStationCode(e.target.value)}
                >
                  <option value="">Any / not station-specific</option>
                  {(scenario?.stations || []).map(([code, name]) => (
                    <option key={code} value={code}>
                      {name} ({code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field">
              <div className="support-field-head">
                <label htmlFor="support-complaint">Complaint</label>
                <button
                  type="button"
                  className={`btn-ghost support-dictate${dictation.listening ? ' is-listening' : ''}`}
                  onClick={() => (dictation.listening ? dictation.stop() : dictation.start())}
                  aria-pressed={dictation.listening}
                >
                  <Icon name="mic" size={16} />
                  <span>{dictation.listening ? 'Stop dictation' : 'Dictate complaint'}</span>
                </button>
              </div>
              <textarea
                id="support-complaint"
                ref={complaintRef}
                rows={6}
                value={complaint}
                aria-invalid={Boolean(errors.complaint)}
                aria-describedby={errors.complaint ? 'support-complaint-error' : 'support-complaint-hint'}
                onChange={(event) => {
                  setComplaint(event.target.value);
                  setErrors((prev) => ({ ...prev, complaint: undefined }));
                }}
              />
              <p id="support-complaint-hint" className="support-hint">
                Editable example. Include journey date, train service, and booking reference where
                applicable.
              </p>
              {errors.complaint && (
                <p id="support-complaint-error" className="support-error" role="alert">
                  {errors.complaint}
                </p>
              )}
              <p className="support-dictation-status" role="status" aria-live="polite">
                {dictation.message ||
                  (dictation.supported
                    ? 'Voice dictation adds text to the complaint. Review before submitting.'
                    : 'Voice dictation is not supported in this browser. Type your complaint instead.')}
              </p>
            </div>

            <div className="support-actions" style={{ marginBottom: 16 }}>
              <button
                type="button"
                className="btn"
                disabled={submittingCase}
                onClick={submitLocalCase}
              >
                {submittingCase ? 'Logging local case...' : 'Log local support case'}
              </button>
            </div>

            <div className="field">
              <label htmlFor="support-email">Passenger email (for optional email draft)</label>
              <input
                id="support-email"
                ref={emailRef}
                type="email"
                autoComplete="email"
                value={passengerEmail}
                placeholder="you@example.com"
                aria-invalid={Boolean(errors.email)}
                onChange={(event) => {
                  setPassengerEmail(event.target.value);
                  setErrors((prev) => ({ ...prev, email: undefined }));
                }}
              />
              {errors.email && (
                <p className="support-error" role="alert">
                  {errors.email}
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="support-subject">Email subject</label>
              <input
                id="support-subject"
                type="text"
                value={subjectTouched ? subject : effectiveSubject}
                onChange={(event) => {
                  setSubjectTouched(true);
                  setSubject(event.target.value);
                }}
              />
            </div>

            <div className="field">
              <label htmlFor="support-recipient">Email draft recipient</label>
              <input
                id="support-recipient"
                ref={recipientRef}
                type="email"
                value={recipient}
                aria-invalid={Boolean(errors.recipient)}
                onChange={(event) => {
                  setRecipient(event.target.value);
                  setErrors((prev) => ({ ...prev, recipient: undefined }));
                }}
              />
              {errors.recipient && (
                <p className="support-error" role="alert">
                  {errors.recipient}
                </p>
              )}
              <p className="support-hint">
                Editable placeholder for user-sent email drafts. Nothing is sent automatically.
              </p>
            </div>
          </section>

          <aside className="support-side-col">
            <section className="panel support-cases-panel" aria-labelledby="support-cases-title">
              <div className="panel-head">
                <div>
                  <span className="eyebrow">Local Case Ledger</span>
                  <h2 id="support-cases-title">Your logged cases</h2>
                </div>
                {loadingCases && <span className="support-case-badge">Loading</span>}
              </div>

              {cases.length === 0 ? (
                <p className="support-hint">
                  No local support cases logged yet. Submit the form to receive a local case ID.
                </p>
              ) : (
                <ul className="support-case-list">
                  {cases.slice(0, 8).map((c) => (
                    <li key={c.id} className="support-case-item">
                      <div className="support-case-head">
                        <code>{c.id}</code>
                        <span className="support-case-badge">{c.status}</span>
                      </div>
                      <small className="support-case-meta">
                        {c.category}
                        {c.stationCode ? ` · ${c.stationCode}` : ''}
                        {c.bookingId ? ` · ${c.bookingId}` : ''} ·{' '}
                        {new Date(c.createdAt).toLocaleString()}
                      </small>
                      <p className="support-case-desc">{c.description}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="panel support-preview" aria-labelledby="support-preview-title">
              <div className="panel-head">
                <div>
                  <span className="eyebrow">Step 2 (Optional)</span>
                  <h2 id="support-preview-title">User-sent email draft</h2>
                </div>
              </div>

              <dl className="support-preview-meta">
                <div>
                  <dt>To</dt>
                  <dd>{recipient || '—'}</dd>
                </div>
                <div>
                  <dt>Subject</dt>
                  <dd>{effectiveSubject}</dd>
                </div>
              </dl>

              <pre className="support-draft" aria-label="Email draft body">
                {draftBody}
              </pre>

              <div className="support-actions">
                <button type="button" className="btn-outline" onClick={openDraft}>
                  Open email draft
                </button>
                <button type="button" className="btn-outline" onClick={() => void copyDraft()}>
                  {copyState === 'copied' ? 'Copied' : 'Copy draft'}
                </button>
              </div>
            </section>
          </aside>
        </div>
      )}

      {tab === 'lost_found' && (
        <div className="support-layout">
          <section className="panel" aria-labelledby="lf-tab-title">
            <div className="panel-head">
              <div>
                <span className="eyebrow">Local demo log</span>
                <h2 id="lf-tab-title">Quick Lost &amp; Found report</h2>
              </div>
            </div>
            <p className="support-hint" style={{ marginBottom: 14 }}>
              Logs a local lost &amp; found case with no sensitive contact exposure. For real-world
              recovery, contact Indian Railways helpline 139.
            </p>
            <form onSubmit={submitLostFoundCase} className="support-lf-form">
              <div className="field">
                <label htmlFor="lf-tab-item">Item description</label>
                <input
                  id="lf-tab-item"
                  type="text"
                  maxLength={300}
                  value={lfItem}
                  onChange={(e) => setLfItem(e.target.value)}
                  placeholder="e.g. Blue umbrella left on overhead rack"
                />
              </div>
              <div className="support-context-fields">
                <div className="field">
                  <label htmlFor="lf-tab-location">Station or coach</label>
                  <input
                    id="lf-tab-location"
                    type="text"
                    maxLength={150}
                    value={lfLocation}
                    onChange={(e) => setLfLocation(e.target.value)}
                    placeholder="e.g. Boisar Platform 1 or Coach C2"
                  />
                </div>
                <div className="field">
                  <label htmlFor="lf-tab-time">Approximate time</label>
                  <input
                    id="lf-tab-time"
                    type="text"
                    maxLength={60}
                    value={lfTime}
                    onChange={(e) => setLfTime(e.target.value)}
                    placeholder="e.g. 08:20 IST"
                  />
                </div>
              </div>
              <button type="submit" className="btn" disabled={submittingLf}>
                {submittingLf ? 'Logging...' : 'Log lost & found case'}
              </button>
            </form>
          </section>

          <section className="panel" aria-labelledby="lf-recent-title">
            <div className="panel-head">
              <div>
                <span className="eyebrow">Recent logs</span>
                <h2 id="lf-recent-title">Lost &amp; found cases</h2>
              </div>
            </div>
            {cases.filter((c) => c.category === 'lost_found').length === 0 ? (
              <p className="support-hint">No lost &amp; found cases logged yet.</p>
            ) : (
              <ul className="support-case-list">
                {cases
                  .filter((c) => c.category === 'lost_found')
                  .map((c) => (
                    <li key={c.id} className="support-case-item">
                      <div className="support-case-head">
                        <code>{c.id}</code>
                        <span className="support-case-badge">{c.status}</span>
                      </div>
                      <p className="support-case-desc">{c.description}</p>
                    </li>
                  ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {tab === 'faq' && (
        <section className="panel support-faq-panel" aria-labelledby="faq-title">
          <div className="panel-head">
            <div>
              <span className="eyebrow">Questions &amp; Official Contacts</span>
              <h2 id="faq-title">Frequently asked questions</h2>
            </div>
          </div>
          <div className="support-faq-list">
            {FAQ_ITEMS.map((item) => (
              <article key={item.q} className="support-faq-item">
                <h3>{item.q}</h3>
                <p>{item.a}</p>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

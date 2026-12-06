import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { api, apiUrl } from '../services/api';
import Icon from '../components/Icon';
import '../styles/dashboard.css';

interface MealCatalogItem {
  id: string;
  name: string;
  category: string;
  diet: string;
  allergens: string[];
  priceInr: number;
  available: boolean;
  eligibleClasses?: string[];
}

interface InsuranceCatalog {
  planId?: string;
  id?: string;
  name: string;
  priceInr: number;
  simulated: boolean;
  limits: string[];
  exclusions: string[];
  disclaimer?: string;
}

interface LuggageCatalog {
  provenance: string;
  carryOnLimitKg?: number;
  cabinMaxKg?: number;
  maxBagsPerPassenger?: number;
  note?: string;
  unknownPolicy?: string;
  notes?: string[];
}

interface LocalTransportCatalog {
  outsideRailPayment?: boolean;
  firstMile?: {
    mode?: string;
    fare?: number;
    leaveBy?: string;
    arriveEntrance?: string;
    walkMinutes?: number;
    pickupMinutes?: number;
    driveMinutes?: number;
    bufferMinutes?: number;
  } | null;
  lastMile?: {
    mode?: string;
    fare?: number;
    homeArrival?: string;
    readyAtBay?: string;
    nextDeparture?: string | null;
    rideMinutes?: number;
    walkHomeMinutes?: number;
    pickupMinutes?: number;
    driveMinutes?: number;
  } | null;
}

interface ServiceRecord {
  id: string;
  tripId: string;
  serviceType: 'meal' | 'insurance' | 'assistance' | 'lost_found' | 'local_transport';
  status: string;
  payload: Record<string, any>;
  totalInr: number;
  createdAt: number;
  updatedAt?: number;
}

const FALLBACK_MEALS: MealCatalogItem[] = [
  {
    id: 'MEAL_VEG_THALI',
    name: 'Corridor Veg Mini Thali',
    category: 'hot_meal',
    diet: 'veg',
    allergens: ['gluten', 'dairy'],
    priceInr: 220,
    available: true,
    eligibleClasses: ['CC', 'EC'],
  },
  {
    id: 'MEAL_JAIN_BOX',
    name: 'Jain Satvik Meal Box',
    category: 'hot_meal',
    diet: 'jain',
    allergens: ['dairy'],
    priceInr: 240,
    available: true,
    eligibleClasses: ['CC', 'EC'],
  },
  {
    id: 'MEAL_MASALA_CHAI',
    name: 'Masala Chai & Biscuit Combo',
    category: 'beverage',
    diet: 'veg',
    allergens: ['gluten', 'dairy'],
    priceInr: 60,
    available: true,
    eligibleClasses: ['CC', 'EC'],
  },
  {
    id: 'MEAL_FRUIT_BOWL',
    name: 'Fresh Seasonal Fruit Bowl',
    category: 'snack',
    diet: 'vegan',
    allergens: [],
    priceInr: 120,
    available: true,
    eligibleClasses: ['CC', 'EC'],
  },
  {
    id: 'MEAL_EC_GOURMET',
    name: 'Executive Gourmet Platter',
    category: 'hot_meal',
    diet: 'non-veg',
    allergens: ['gluten', 'eggs'],
    priceInr: 380,
    available: false,
    eligibleClasses: ['EC'],
  },
];

const FALLBACK_INSURANCE: InsuranceCatalog = {
  planId: 'DEMO_SHIELD_V1',
  name: 'Demo Journey Protection (Simulated)',
  priceInr: 49,
  simulated: true,
  limits: [
    'Simulated delay inconvenience credit up to ₹500 (demo only)',
    'Simulated baggage loss cap up to ₹2,000 (demo only)',
  ],
  exclusions: [
    'Not a real insurance policy; zero real-world coverage or claim payout',
    'Does not cover planning-only or external cab/bus legs',
  ],
  disclaimer: 'Simulated demo protection only; not real insurance enrollment or coverage.',
};

const FALLBACK_LUGGAGE: LuggageCatalog = {
  provenance: 'fixture_demo_guidance',
  carryOnLimitKg: 15,
  maxBagsPerPassenger: 2,
  note: 'Keep cabin bags within overhead rack or under-seat clearance. Bulky items require station luggage office check.',
  unknownPolicy:
    'Oversized, medical mobility equipment, or special cargo rules are unverified in this demo; confirm at station.',
};

type ServiceTab = 'meals' | 'offers' | 'protection' | 'transport' | 'assistance';

const TABS: Array<{ id: ServiceTab; label: string }> = [
  { id: 'meals', label: 'Meals' },
  { id: 'offers', label: 'Offers' },
  { id: 'protection', label: 'Protection & Luggage' },
  { id: 'transport', label: 'Local Transport' },
  { id: 'assistance', label: 'Lost & Found / Assistance' },
];

const ASSISTANCE_OPTIONS = [
  { id: 'boarding', label: 'Boarding support' },
  { id: 'arrival', label: 'Arrival platform support' },
  { id: 'wheelchair', label: 'Wheelchair assistance' },
  { id: 'visual', label: 'Visual / orientation guidance' },
  { id: 'other', label: 'Other assistance' },
];

const DEMO_OFFER_HINTS = ['MAHSR10', 'SURAT50', 'CORRIDOR200', 'EXPIRED20'];

function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function makeIdempotencyKey(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export default function Services({ navigate }: { navigate: (to: string) => void }) {
  const { activeTripId, trip, scenario } = useApp();

  const [tab, setTab] = useState<ServiceTab>('meals');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');

  // Catalog & persisted trip service records
  const [meals, setMeals] = useState<MealCatalogItem[]>(FALLBACK_MEALS);
  const [insurancePlan, setInsurancePlan] = useState<InsuranceCatalog>(FALLBACK_INSURANCE);
  const [luggage, setLuggage] = useState<LuggageCatalog>(FALLBACK_LUGGAGE);
  const [localTransport, setLocalTransport] = useState<LocalTransportCatalog>({});
  const [records, setRecords] = useState<ServiceRecord[]>([]);

  // Meal cart state
  const [cart, setCart] = useState<Record<string, number>>({});
  const [selectedLegIndex, setSelectedLegIndex] = useState(0);
  const [submittingMeal, setSubmittingMeal] = useState(false);

  // Offer validator state
  const [offerCode, setOfferCode] = useState('MAHSR10');
  const [offerFare, setOfferFare] = useState('1200');
  const [offerResult, setOfferResult] = useState<{
    valid: boolean;
    code: string;
    discountInr: number;
    finalFareInr?: number;
    reason?: string;
    description?: string;
  } | null>(null);
  const [validatingOffer, setValidatingOffer] = useState(false);

  // Insurance opt-in state (unchecked by default per services.md)
  const [insuranceChecked, setInsuranceChecked] = useState(false);
  const [submittingInsurance, setSubmittingInsurance] = useState(false);

  // External transport consent state
  const [cabConsentConfirmed, setCabConsentConfirmed] = useState(false);

  // Lost & Found state
  const [lfItem, setLfItem] = useState('');
  const [lfLocation, setLfLocation] = useState('');
  const [lfTime, setLfTime] = useState('');
  const [submittingLf, setSubmittingLf] = useState(false);

  // Assistance state
  const [assistType, setAssistType] = useState('boarding');
  const [assistNotes, setAssistNotes] = useState('');
  const [submittingAssist, setSubmittingAssist] = useState(false);

  const loadServices = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      if (activeTripId) {
        const res = (await api.tripServices(activeTripId)) as any;
        const cat = res?.catalog;
        if (cat?.meals) setMeals(cat.meals);
        if (cat?.insurance) setInsurancePlan(cat.insurance);
        if (cat?.luggageGuidance) setLuggage(cat.luggageGuidance);
        if (cat?.localTransport) setLocalTransport(cat.localTransport);
        const list = Array.isArray(res?.records)
          ? res.records
          : Array.isArray(res?.services)
          ? res.services
          : [];
        setRecords(list);
      } else {
        setRecords([]);
        try {
          const cat = (await api.servicesCatalog()) as any;
          if (cat?.meals) setMeals(cat.meals);
          if (cat?.insurance) setInsurancePlan(cat.insurance);
          if (cat?.luggage) setLuggage(cat.luggage);
        } catch {
          // Server exposes catalog on /api/trips/:id/services; keep deterministic fallback when no trip is active.
        }
      }
    } catch (err: any) {
      setLoadError(err?.message || 'Unable to load trip services.');
    } finally {
      setLoading(false);
    }
  }, [activeTripId]);

  useEffect(() => {
    void loadServices();
  }, [loadServices]);

  useEffect(() => {
    if (trip?.legs?.length) {
      const total = trip.legs.reduce((sum, l) => sum + (l.fare || 0), 0);
      if (total > 0) setOfferFare(String(total));
    }
  }, [trip]);

  const tripClassIds = useMemo(() => {
    if (!trip?.legs?.length) return [] as string[];
    return Array.from(new Set(trip.legs.map((l) => l.classId || 'CC')));
  }, [trip]);

  const activeLeg = trip?.legs?.[selectedLegIndex] || trip?.legs?.[0];

  const mealTotalInr = useMemo(() => {
    return meals.reduce((sum, item) => sum + (cart[item.id] || 0) * item.priceInr, 0);
  }, [meals, cart]);

  const mealItemCount = useMemo(() => {
    return Object.values(cart).reduce((sum, q) => sum + q, 0);
  }, [cart]);

  const activeInsuranceRecord = useMemo(
    () =>
      records.find(
        (r) => r.serviceType === 'insurance' && r.status === 'opted_in_simulated'
      ) || null,
    [records]
  );

  const adjustCart = (id: string, delta: number) => {
    setCart((prev) => {
      const nextQty = Math.max(0, Math.min(10, (prev[id] || 0) + delta));
      const copy = { ...prev };
      if (nextQty === 0) delete copy[id];
      else copy[id] = nextQty;
      return copy;
    });
  };

  const handlePlaceMealOrder = async () => {
    if (!activeTripId) {
      setActionError('Book or select an active trip first to place a simulated meal order.');
      return;
    }
    const items = Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([itemId, quantity]) => ({ itemId, quantity }));
    if (items.length === 0) {
      setActionError('Select at least one available meal item.');
      return;
    }
    setSubmittingMeal(true);
    setActionError('');
    setNotice('');
    try {
      await api.createTripService(activeTripId, {
        serviceType: 'meal',
        items,
        legIndex: selectedLegIndex,
        idempotencyKey: makeIdempotencyKey('meal'),
      } as any);
      setCart({});
      setNotice('Simulated meal order recorded for seat delivery. No real payment or catering dispatch.');
      await loadServices();
    } catch (err: any) {
      setActionError(err?.message || 'Could not place simulated meal order.');
    } finally {
      setSubmittingMeal(false);
    }
  };

  const handleUpdateService = async (serviceId: string, action: 'cancel' | 'remove' | 'update_status', status?: string) => {
    if (!activeTripId) return;
    setActionError('');
    setNotice('');
    try {
      const res = await fetch(apiUrl(`/api/trips/${encodeURIComponent(activeTripId)}/services`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serviceId, action, status }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || `Failed (${res.status})`);
      }
      setNotice(`Service record ${serviceId} updated.`);
      await loadServices();
    } catch (err: any) {
      setActionError(err?.message || 'Could not update service record.');
    }
  };

  const handleValidateOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidatingOffer(true);
    setActionError('');
    try {
      const parsedFare = Math.max(0, Math.round(Number(offerFare) || 0));
      const res = (await api.validateOffer({
        code: offerCode.trim(),
        fareInr: parsedFare,
        bookingId: activeTripId || undefined,
      })) as any;
      setOfferResult(res);
    } catch (err: any) {
      setActionError(err?.message || 'Could not validate offer code.');
    } finally {
      setValidatingOffer(false);
    }
  };

  const handleOptInInsurance = async () => {
    if (!activeTripId) {
      setActionError('Select an active trip first to record simulated protection.');
      return;
    }
    if (!insuranceChecked) {
      setActionError('Check the explicit opt-in box before confirming simulated protection.');
      return;
    }
    setSubmittingInsurance(true);
    setActionError('');
    setNotice('');
    try {
      await api.createTripService(activeTripId, {
        serviceType: 'insurance',
        optIn: true,
        idempotencyKey: makeIdempotencyKey('ins'),
      } as any);
      setInsuranceChecked(false);
      setNotice('Simulated journey protection opted in. This is a demo add-on with zero real coverage.');
      await loadServices();
    } catch (err: any) {
      setActionError(err?.message || 'Could not record simulated protection.');
    } finally {
      setSubmittingInsurance(false);
    }
  };

  const handleLostFoundSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lfItem.trim()) {
      setActionError('Describe the lost item before submitting.');
      return;
    }
    setSubmittingLf(true);
    setActionError('');
    setNotice('');
    try {
      if (activeTripId) {
        await api.createTripService(activeTripId, {
          serviceType: 'lost_found',
          itemDescription: lfItem.trim(),
          location: lfLocation.trim() || 'Unknown',
          reportedTime: lfTime.trim(),
          idempotencyKey: makeIdempotencyKey('lf'),
        } as any);
        await loadServices();
        setNotice('Lost & found report logged locally to this trip.');
      } else {
        const created = (await api.createSupportCase({
          category: 'lost_found',
          description: `${lfItem.trim()} | Location: ${lfLocation.trim() || 'Unknown'} | Time: ${lfTime.trim() || 'Not specified'}`,
        } as any)) as any;
        setNotice(`Lost & found case ${created?.id || ''} logged locally (open).`);
      }
      setLfItem('');
      setLfLocation('');
      setLfTime('');
    } catch (err: any) {
      setActionError(err?.message || 'Could not log lost & found report.');
    } finally {
      setSubmittingLf(false);
    }
  };

  const handleAssistanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTripId) {
      setActionError('Select an active trip first, or use Accessible Travel / Help for general guidance.');
      return;
    }
    setSubmittingAssist(true);
    setActionError('');
    setNotice('');
    try {
      await api.createTripService(activeTripId, {
        serviceType: 'assistance',
        assistanceType: assistType,
        notes: assistNotes.trim(),
        idempotencyKey: makeIdempotencyKey('assist'),
      } as any);
      setAssistNotes('');
      setNotice('Assistance preference acknowledged locally in demo. Not transmitted to station staff.');
      await loadServices();
    } catch (err: any) {
      setActionError(err?.message || 'Could not log assistance request.');
    } finally {
      setSubmittingAssist(false);
    }
  };

  const cabEstimateUrl = scenario?.lastMile?.cab?.externalUrl || 'https://m.uber.com/';

  return (
    <div className="account-page services-page">
      <header className="account-page-head">
        <div>
          <span className="eyebrow">Passenger Services Hub</span>
          <h1>Journey services and add-ons</h1>
          <p>
            Meals, promo codes, simulated protection, luggage rules, local transport estimates, and
            assistance. All actions are local demo simulations unless stated otherwise.
          </p>
        </div>
        <div className="account-page-actions">
          {activeTripId ? (
            <button type="button" className="btn-outline" onClick={() => navigate(`/trip/${activeTripId}`)}>
              <Icon name="train" size={18} />
              <span>Back to active trip</span>
            </button>
          ) : (
            <button type="button" className="btn" onClick={() => navigate('/search')}>
              <Icon name="search" size={18} />
              <span>Search trains</span>
            </button>
          )}
          <button type="button" className="btn-outline" onClick={() => navigate('/support')}>
            <Icon name="help" size={18} />
            <span>Help &amp; complaints</span>
          </button>
        </div>
      </header>

      <section className="panel services-context-bar" aria-label="Trip context">
        {activeTripId && trip ? (
          <div className="services-context-row">
            <div>
              <span className="eyebrow">Active Trip Context</span>
              <strong>
                {trip.bookingId} · {trip.legs?.[0]?.from || 'BSR'} →{' '}
                {trip.legs?.[trip.legs.length - 1]?.to || 'ADI'} ({trip.date})
              </strong>
              <small>
                Seat {activeLeg ? `${activeLeg.coach}/${activeLeg.seat}` : '—'} · Class{' '}
                {activeLeg?.classId || 'CC'} · Status: {trip.status}
              </small>
            </div>
            <span className="services-status-tag is-positive">
              <Icon name="check" size={16} />
              <span>Trip scoped</span>
            </span>
          </div>
        ) : (
          <div className="services-context-row">
            <div>
              <span className="eyebrow">No active trip selected</span>
              <strong>Browsing demo service catalog</strong>
              <small>
                You can validate offer codes, review luggage/transport estimates, or book a sample
                journey to place trip-scoped orders.
              </small>
            </div>
            <button type="button" className="btn-outline" onClick={() => navigate('/search')}>
              Book a journey
            </button>
          </div>
        )}
      </section>

      {notice && (
        <div className="services-banner is-success" role="status" aria-live="polite">
          <Icon name="check" size={18} />
          <span>{notice}</span>
        </div>
      )}
      {(actionError || loadError) && (
        <div className="services-banner is-danger" role="alert">
          <Icon name="alert" size={18} />
          <span>{actionError || loadError}</span>
        </div>
      )}

      <nav className="services-tabs" aria-label="Service categories" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`services-tab${tab === t.id ? ' is-active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <div className="services-grid">
        <div className="services-main">
          {tab === 'meals' && (
            <section className="panel" aria-labelledby="meals-heading">
              <div className="panel-head">
                <div>
                  <span className="eyebrow">Simulated seat delivery</span>
                  <h2 id="meals-heading">Onboard meals menu</h2>
                </div>
                {trip?.legs && trip.legs.length > 1 && (
                  <label className="services-inline-select">
                    <span>Leg</span>
                    <select
                      value={selectedLegIndex}
                      onChange={(e) => setSelectedLegIndex(Number(e.target.value))}
                    >
                      {trip.legs.map((l, idx) => (
                        <option key={l.legIndex ?? idx} value={l.legIndex ?? idx}>
                          {l.from} → {l.to} ({l.coach}/{l.seat})
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>

              <p className="services-note">
                Orders are stored locally for this trip as simulated seat delivery. No real payment
                or external catering integration is active.
              </p>

              <ul className="services-menu-list">
                {meals.map((item) => {
                  const classEligible =
                    tripClassIds.length === 0 ||
                    !item.eligibleClasses?.length ||
                    item.eligibleClasses.some((c) => tripClassIds.includes(c));
                  const canOrder = item.available && classEligible;
                  const qty = cart[item.id] || 0;
                  return (
                    <li
                      key={item.id}
                      className={`services-menu-item${!canOrder ? ' is-unavailable' : ''}`}
                    >
                      <div className="services-menu-info">
                        <div className="services-menu-title">
                          <strong>{item.name}</strong>
                          <span className="services-diet-tag">{item.diet.toUpperCase()}</span>
                          {!item.available && (
                            <span className="services-status-tag is-warning">Unavailable</span>
                          )}
                          {item.available && !classEligible && (
                            <span className="services-status-tag is-warning">
                              {item.eligibleClasses?.join('/')} only
                            </span>
                          )}
                        </div>
                        <small>
                          Allergens:{' '}
                          {item.allergens.length > 0 ? item.allergens.join(', ') : 'None listed'} ·{' '}
                          {item.category.replace('_', ' ')}
                        </small>
                      </div>
                      <div className="services-menu-controls">
                        <strong className="services-price">{formatInr(item.priceInr)}</strong>
                        <div className="services-qty-group">
                          <button
                            type="button"
                            className="btn-outline services-qty-btn"
                            disabled={!canOrder || qty === 0}
                            aria-label={`Decrease quantity of ${item.name}`}
                            onClick={() => adjustCart(item.id, -1)}
                          >
                            −
                          </button>
                          <span className="services-qty-val" aria-live="polite">
                            {qty}
                          </span>
                          <button
                            type="button"
                            className="btn-outline services-qty-btn"
                            disabled={!canOrder || qty >= 10}
                            aria-label={`Increase quantity of ${item.name}`}
                            onClick={() => adjustCart(item.id, 1)}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div className="services-checkout-bar">
                <div>
                  <small>Simulated meal quote ({mealItemCount} items)</small>
                  <strong>{formatInr(mealTotalInr)}</strong>
                </div>
                <button
                  type="button"
                  className="btn"
                  disabled={!activeTripId || mealItemCount === 0 || submittingMeal}
                  onClick={handlePlaceMealOrder}
                >
                  {submittingMeal ? 'Recording order...' : 'Place simulated meal order'}
                </button>
              </div>
            </section>
          )}

          {tab === 'offers' && (
            <section className="panel" aria-labelledby="offers-heading">
              <div className="panel-head">
                <div>
                  <span className="eyebrow">Deterministic promo rules</span>
                  <h2 id="offers-heading">Offers &amp; coupon validator</h2>
                </div>
              </div>
              <p className="services-note">
                Validate demo promo codes against your rail fare. Discounts are capped and never
                produce negative totals.
              </p>

              <form className="services-form" onSubmit={handleValidateOffer}>
                <div className="services-form-row">
                  <div className="field">
                    <label htmlFor="offer-code">Promo code</label>
                    <input
                      id="offer-code"
                      type="text"
                      value={offerCode}
                      onChange={(e) => setOfferCode(e.target.value.toUpperCase())}
                      placeholder="e.g. MAHSR10"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="offer-fare">Rail fare (INR)</label>
                    <input
                      id="offer-fare"
                      type="number"
                      min={0}
                      value={offerFare}
                      onChange={(e) => setOfferFare(e.target.value)}
                    />
                  </div>
                </div>

                <div className="services-hint-codes" aria-label="Sample promo codes">
                  <span>Try demo codes:</span>
                  {DEMO_OFFER_HINTS.map((code) => (
                    <button
                      key={code}
                      type="button"
                      className="btn-outline services-code-btn"
                      onClick={() => setOfferCode(code)}
                    >
                      {code}
                    </button>
                  ))}
                </div>

                <button type="submit" className="btn" disabled={validatingOffer || !offerCode.trim()}>
                  {validatingOffer ? 'Validating...' : 'Validate offer'}
                </button>
              </form>

              {offerResult && (
                <div
                  className={`services-offer-result ${
                    offerResult.valid ? 'is-valid' : 'is-invalid'
                  }`}
                  role="status"
                >
                  <div className="services-offer-head">
                    <Icon name={offerResult.valid ? 'check' : 'alert'} size={18} />
                    <strong>
                      {offerResult.valid
                        ? `${offerResult.code} valid — Save ${formatInr(offerResult.discountInr)}`
                        : `${offerResult.code || 'Code'} rejected (${offerResult.reason || 'invalid'})`}
                    </strong>
                  </div>
                  <p>{offerResult.description}</p>
                  {offerResult.valid && offerResult.finalFareInr != null && (
                    <small>Adjusted rail fare: {formatInr(offerResult.finalFareInr)}</small>
                  )}
                </div>
              )}
            </section>
          )}

          {tab === 'protection' && (
            <div className="services-stack">
              <section className="panel" aria-labelledby="insurance-heading">
                <div className="panel-head">
                  <div>
                    <span className="eyebrow">Optional demo add-on</span>
                    <h2 id="insurance-heading">{insurancePlan.name}</h2>
                  </div>
                  <strong className="services-price">{formatInr(insurancePlan.priceInr)}</strong>
                </div>

                <p className="services-note services-note-warn">
                  <Icon name="shield" size={16} />
                  <span>
                    {insurancePlan.disclaimer ||
                      'Simulated demo protection only; not real insurance enrollment or coverage.'}
                  </span>
                </p>

                <div className="services-two-col">
                  <div>
                    <h3>Demo coverage limits</h3>
                    <ul className="services-bullet-list">
                      {insurancePlan.limits.map((lim, i) => (
                        <li key={i}>{lim}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3>Exclusions</h3>
                    <ul className="services-bullet-list">
                      {insurancePlan.exclusions.map((exc, i) => (
                        <li key={i}>{exc}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {activeInsuranceRecord ? (
                  <div className="services-checkout-bar">
                    <div>
                      <small>Active simulated protection</small>
                      <strong>Opted in ({formatInr(activeInsuranceRecord.totalInr)})</strong>
                    </div>
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={() => handleUpdateService(activeInsuranceRecord.id, 'remove')}
                    >
                      Remove protection
                    </button>
                  </div>
                ) : (
                  <div className="services-optin-box">
                    <label className="services-checkbox">
                      <input
                        type="checkbox"
                        checked={insuranceChecked}
                        onChange={(e) => setInsuranceChecked(e.target.checked)}
                      />
                      <span>
                        I understand this is a fictional demo add-on ({formatInr(insurancePlan.priceInr)})
                        with no real insurance coverage.
                      </span>
                    </label>
                    <button
                      type="button"
                      className="btn"
                      disabled={!activeTripId || !insuranceChecked || submittingInsurance}
                      onClick={handleOptInInsurance}
                    >
                      {submittingInsurance ? 'Saving...' : 'Confirm simulated opt-in'}
                    </button>
                  </div>
                )}
              </section>

              <section className="panel" aria-labelledby="luggage-heading">
                <div className="panel-head">
                  <div>
                    <span className="eyebrow">Provenance: {luggage.provenance}</span>
                    <h2 id="luggage-heading">Luggage guidance</h2>
                  </div>
                </div>
                <dl className="services-kv">
                  <div>
                    <dt>Carry-on allowance</dt>
                    <dd>{luggage.carryOnLimitKg ?? luggage.cabinMaxKg ?? 15} kg per passenger</dd>
                  </div>
                  <div>
                    <dt>Max cabin bags</dt>
                    <dd>{luggage.maxBagsPerPassenger ?? 2} bags</dd>
                  </div>
                </dl>
                {luggage.note && <p className="services-note">{luggage.note}</p>}
                {luggage.unknownPolicy && (
                  <p className="services-note services-note-warn">
                    <Icon name="info" size={16} />
                    <span>{luggage.unknownPolicy}</span>
                  </p>
                )}
              </section>
            </div>
          )}

          {tab === 'transport' && (
            <section className="panel" aria-labelledby="transport-heading">
              <div className="panel-head">
                <div>
                  <span className="eyebrow">Outside rail payment</span>
                  <h2 id="transport-heading">First &amp; last-mile estimates</h2>
                </div>
              </div>
              <p className="services-note">
                Local feeder bus and cab estimates are separate from rail tickets. No cab or bus
                booking is executed inside MAHSR Connect.
              </p>

              <div className="services-two-col">
                <div className="services-subpanel">
                  <h3>
                    <Icon name="bus" size={18} />
                    <span>First-mile feeder</span>
                  </h3>
                  <p>
                    Estimated fare:{' '}
                    <strong>
                      {formatInr(
                        localTransport.firstMile?.fare ?? scenario?.firstMile?.bus?.fare ?? 25
                      )}
                    </strong>
                  </p>
                  <small>
                    Walk {localTransport.firstMile?.walkMinutes ?? scenario?.firstMile?.bus?.walkMinutes ?? 6}{' '}
                    min · Buffer{' '}
                    {localTransport.firstMile?.bufferMinutes ?? scenario?.firstMile?.bus?.bufferMinutes ?? 10}{' '}
                    min
                  </small>
                </div>

                <div className="services-subpanel">
                  <h3>
                    <Icon name="location" size={18} />
                    <span>Last-mile cab estimate</span>
                  </h3>
                  <p>
                    Estimated fare:{' '}
                    <strong>
                      {formatInr(
                        localTransport.lastMile?.fare ?? scenario?.lastMile?.cab?.estimatedFare ?? 280
                      )}
                    </strong>
                  </p>
                  <small>
                    Pickup ~{scenario?.lastMile?.cab?.pickupMinutes ?? 6} min · Drive ~
                    {scenario?.lastMile?.cab?.driveMinutes ?? 22} min
                  </small>
                </div>
              </div>

              <div className="services-optin-box">
                <label className="services-checkbox">
                  <input
                    type="checkbox"
                    checked={cabConsentConfirmed}
                    onChange={(e) => setCabConsentConfirmed(e.target.checked)}
                  />
                  <span>
                    Confirm external handoff: opening the cab link leaves MAHSR Connect and does not
                    share your booking automatically.
                  </span>
                </label>
                {cabConsentConfirmed ? (
                  <a
                    href={cabEstimateUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn"
                  >
                    Open external cab estimate
                  </a>
                ) : (
                  <button type="button" className="btn" disabled>
                    Open external cab estimate
                  </button>
                )}
              </div>
            </section>
          )}

          {tab === 'assistance' && (
            <div className="services-stack">
              <section className="panel" aria-labelledby="lf-heading">
                <div className="panel-head">
                  <div>
                    <span className="eyebrow">Local demo log</span>
                    <h2 id="lf-heading">Report lost &amp; found</h2>
                  </div>
                </div>
                <p className="services-note">
                  Logged locally with no sensitive contact exposure. For real railway property
                  recovery, contact official helpline 139 or RailMadad.
                </p>
                <form className="services-form" onSubmit={handleLostFoundSubmit}>
                  <div className="field">
                    <label htmlFor="lf-item">Item description</label>
                    <input
                      id="lf-item"
                      type="text"
                      maxLength={300}
                      value={lfItem}
                      onChange={(e) => setLfItem(e.target.value)}
                      placeholder="e.g. Black laptop backpack with silver tag"
                    />
                  </div>
                  <div className="services-form-row">
                    <div className="field">
                      <label htmlFor="lf-location">Station or coach</label>
                      <input
                        id="lf-location"
                        type="text"
                        maxLength={150}
                        value={lfLocation}
                        onChange={(e) => setLfLocation(e.target.value)}
                        placeholder="e.g. Surat Platform 2 or Coach C2"
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="lf-time">Approximate time</label>
                      <input
                        id="lf-time"
                        type="text"
                        maxLength={60}
                        value={lfTime}
                        onChange={(e) => setLfTime(e.target.value)}
                        placeholder="e.g. 09:40 IST"
                      />
                    </div>
                  </div>
                  <button type="submit" className="btn" disabled={submittingLf}>
                    {submittingLf ? 'Logging...' : 'Log lost & found report'}
                  </button>
                </form>
              </section>

              <section className="panel" aria-labelledby="assist-heading">
                <div className="panel-head">
                  <div>
                    <span className="eyebrow">Local demo acknowledgment</span>
                    <h2 id="assist-heading">Boarding &amp; arrival assistance</h2>
                  </div>
                </div>
                <p className="services-note services-note-warn">
                  <Icon name="accessibility" size={16} />
                  <span>
                    Local demo acknowledgment only — not dispatched to station staff. Official
                    Indian Railways assistance: <strong>139</strong> or{' '}
                    <a
                      href="https://railmadad.indianrailways.gov.in/"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      RailMadad
                    </a>
                    .
                  </span>
                </p>
                <form className="services-form" onSubmit={handleAssistanceSubmit}>
                  <div className="field">
                    <label htmlFor="assist-type">Assistance preference</label>
                    <select
                      id="assist-type"
                      value={assistType}
                      onChange={(e) => setAssistType(e.target.value)}
                    >
                      {ASSISTANCE_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="assist-notes">Notes (optional)</label>
                    <textarea
                      id="assist-notes"
                      rows={3}
                      maxLength={500}
                      value={assistNotes}
                      onChange={(e) => setAssistNotes(e.target.value)}
                      placeholder="e.g. Need step-free escort from west entrance to lift"
                    />
                  </div>
                  <button
                    type="submit"
                    className="btn"
                    disabled={!activeTripId || submittingAssist}
                  >
                    {submittingAssist ? 'Saving...' : 'Save local assistance request'}
                  </button>
                </form>
              </section>
            </div>
          )}
        </div>

        <aside className="services-side">
          <section className="panel" aria-labelledby="receipts-heading">
            <div className="panel-head">
              <div>
                <span className="eyebrow">Trip ledger</span>
                <h2 id="receipts-heading">Saved service records</h2>
              </div>
              {loading && <span className="services-status-tag">Loading</span>}
            </div>

            {!activeTripId ? (
              <p className="services-note">
                Select or book a trip to view meal receipts, protection opt-ins, and assistance
                logs.
              </p>
            ) : records.length === 0 ? (
              <p className="services-note">No service records added to this trip yet.</p>
            ) : (
              <ul className="services-record-list">
                {records.map((rec) => {
                  const isCancelled = rec.status === 'cancelled' || rec.status === 'removed';
                  return (
                    <li key={rec.id} className="services-record-card">
                      <div className="services-record-head">
                        <strong>{rec.serviceType.replace('_', ' ').toUpperCase()}</strong>
                        <span
                          className={`services-status-tag ${
                            isCancelled ? 'is-warning' : 'is-positive'
                          }`}
                        >
                          {rec.status}
                        </span>
                      </div>
                      <div className="services-record-body">
                        {rec.serviceType === 'meal' && Array.isArray(rec.payload?.items) && (
                          <small>
                            {rec.payload.items
                              .map((i: any) => `${i.quantity}× ${i.name}`)
                              .join(', ')}{' '}
                            · {formatInr(rec.totalInr)}
                          </small>
                        )}
                        {rec.serviceType === 'insurance' && (
                          <small>
                            {rec.payload?.planId || 'DEMO_SHIELD_V1'} · {formatInr(rec.totalInr)}
                          </small>
                        )}
                        {rec.serviceType === 'lost_found' && (
                          <small>
                            {rec.payload?.itemDescription} ({rec.payload?.location || 'Unknown'})
                          </small>
                        )}
                        {rec.serviceType === 'assistance' && (
                          <small>
                            {rec.payload?.assistanceType}
                            {rec.payload?.notes ? ` — ${rec.payload.notes}` : ''}
                          </small>
                        )}
                      </div>
                      {!isCancelled && (
                        <div className="services-record-actions">
                          <button
                            type="button"
                            className="text-btn"
                            onClick={() =>
                              handleUpdateService(
                                rec.id,
                                rec.serviceType === 'insurance' ? 'remove' : 'cancel'
                              )
                            }
                          >
                            {rec.serviceType === 'insurance' ? 'Remove' : 'Cancel'}
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="panel" aria-labelledby="official-rail-heading">
            <div className="panel-head">
              <div>
                <span className="eyebrow">Verified external links</span>
                <h2 id="official-rail-heading">Official railway help</h2>
              </div>
            </div>
            <p className="services-note">
              For real-world Indian Railways assistance, use official channels directly:
            </p>
            <div className="services-official-links">
              <a href="tel:139" className="btn-outline">
                <Icon name="info" size={16} />
                <span>Helpline 139</span>
              </a>
              <a
                href="https://railmadad.indianrailways.gov.in/"
                target="_blank"
                rel="noopener noreferrer"
                className="btn-outline"
              >
                <Icon name="help" size={16} />
                <span>RailMadad Portal</span>
              </a>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

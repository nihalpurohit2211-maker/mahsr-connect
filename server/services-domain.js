// Deterministic passenger services, offers, phone alert preferences, and share helpers.
// All actions are local/simulated unless explicitly integrated; no real payment, SMS, or insurance.

const OFFICIAL_SUPPORT_LINKS = {
  railMadad: 'https://railmadad.indianrailways.gov.in/',
  helpline: '139',
  note: 'Indian Railways official passenger assistance (139 / RailMadad). Local demo actions are not transmitted to railway staff.',
};

const MEALS_MENU = [
  {
    id: 'MEAL_VEG_THALI',
    name: 'Corridor Veg Mini Thali',
    category: 'hot_meal',
    diet: 'veg',
    allergens: ['gluten', 'dairy'],
    priceInr: 220,
    pricePaise: 22000,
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
    pricePaise: 24000,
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
    pricePaise: 6000,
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
    pricePaise: 12000,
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
    pricePaise: 38000,
    available: false, // intentionally unavailable for testing unavailable item handling
    eligibleClasses: ['EC'],
  },
];

const MEALS_BY_ID = Object.fromEntries(MEALS_MENU.map((m) => [m.id, m]));

const SIMULATED_INSURANCE_PLAN = {
  planId: 'DEMO_SHIELD_V1',
  name: 'Demo Journey Protection (Simulated)',
  priceInr: 49,
  pricePaise: 4900,
  defaultChecked: false,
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

const LUGGAGE_GUIDANCE = {
  provenance: 'fixture_demo_guidance',
  carryOnLimitKg: 15,
  maxBagsPerPassenger: 2,
  note: 'Keep cabin bags within overhead rack or under-seat clearance. Bulky items require station luggage office check.',
  unknownPolicy: 'Oversized, medical mobility equipment, or special cargo rules are unverified in this demo; confirm at station.',
};

const DEMO_OFFERS = {
  MAHSR10: {
    code: 'MAHSR10',
    type: 'percent',
    value: 10,
    maxDiscountInr: 150,
    minFareInr: 500,
    expiresAt: '2027-04-01',
    description: '10% off rail fare (up to ₹150, min ₹500)',
  },
  SURAT50: {
    code: 'SURAT50',
    type: 'flat',
    value: 50,
    maxDiscountInr: 50,
    minFareInr: 300,
    expiresAt: '2027-04-01',
    description: 'Flat ₹50 off rail fare (min ₹300)',
  },
  CORRIDOR200: {
    code: 'CORRIDOR200',
    type: 'flat',
    value: 200,
    maxDiscountInr: 200,
    minFareInr: 1500,
    expiresAt: '2027-04-01',
    description: 'Flat ₹200 off rail fare (min ₹1500)',
  },
  EXPIRED20: {
    code: 'EXPIRED20',
    type: 'percent',
    value: 20,
    maxDiscountInr: 300,
    minFareInr: 200,
    expiresAt: '2026-01-01',
    description: 'Expired demo promo',
  },
};

const ALLOWED_ALERT_EVENTS = new Set([
  'platform_change',
  'delay_minutes',
  'boarding_open',
  'departure_in_30',
  'lift_closed',
  'connection_unavailable',
  'arrival',
]);

const ALLOWED_SUPPORT_CATEGORIES = new Set([
  'complaint',
  'delay',
  'accessibility',
  'refund_query',
  'lost_found',
  'other',
]);

const ALLOWED_ASSISTANCE_TYPES = new Set([
  'boarding',
  'arrival',
  'wheelchair',
  'visual',
  'other',
]);

/**
 * Validate and normalize an E.164-ish phone number (supports +91XXXXXXXXXX or 10-digit Indian mobile).
 * Returns { valid, normalized, masked, error }.
 */
function normalizeAndValidatePhone(raw) {
  if (typeof raw !== 'string') {
    return { valid: false, error: 'phone must be a string' };
  }
  const stripped = raw.replace(/[\s\-().]/g, '');
  if (!stripped) {
    return { valid: false, error: 'phone is empty' };
  }

  let normalized = stripped;
  // Support 10-digit Indian mobile numbers (starting 6-9) -> +91
  if (/^[6-9]\d{9}$/.test(stripped)) {
    normalized = '+91' + stripped;
  } else if (/^0[6-9]\d{9}$/.test(stripped)) {
    normalized = '+91' + stripped.slice(1);
  }

  // General E.164: + followed by 8..15 digits, first digit 1-9
  if (!/^\+[1-9]\d{7,14}$/.test(normalized)) {
    return { valid: false, error: 'invalid phone format; expected E.164 (e.g. +919876543210)' };
  }
  // Extra check for +91: must be +91 + 10 digits starting with 6-9
  if (normalized.startsWith('+91') && !/^\+91[6-9]\d{9}$/.test(normalized)) {
    return { valid: false, error: 'invalid +91 mobile number' };
  }

  return {
    valid: true,
    normalized,
    masked: maskPhone(normalized),
  };
}

function maskPhone(normalized) {
  if (!normalized || typeof normalized !== 'string') return null;
  if (normalized.length <= 4) return '••••';
  const prefix = normalized.startsWith('+91') ? '+91' : normalized.slice(0, 2);
  const last4 = normalized.slice(-4);
  const maskLen = Math.max(4, normalized.length - prefix.length - 4);
  return prefix + '•'.repeat(maskLen) + last4;
}

/**
 * Validate offer code against fareInr (and optional tripDate / alreadyUsed).
 */
function evaluateOffer({ code, fareInr, referenceDate = '2027-01-29', alreadyUsed = false }) {
  const cleanCode = String(code || '').trim().toUpperCase();
  if (!cleanCode) {
    return { valid: false, code: cleanCode, discountInr: 0, discountPaise: 0, finalFareInr: fareInr, finalFarePaise: fareInr * 100, reason: 'missing_code', description: 'Offer code is required.' };
  }
  const offer = DEMO_OFFERS[cleanCode];
  if (!offer) {
    return { valid: false, code: cleanCode, discountInr: 0, discountPaise: 0, finalFareInr: fareInr, finalFarePaise: fareInr * 100, reason: 'invalid_code', description: 'Offer code not recognized.' };
  }
  if (referenceDate > offer.expiresAt) {
    return { valid: false, code: cleanCode, discountInr: 0, discountPaise: 0, finalFareInr: fareInr, finalFarePaise: fareInr * 100, reason: 'expired', description: `Offer ${cleanCode} expired on ${offer.expiresAt}.` };
  }
  if (alreadyUsed) {
    return { valid: false, code: cleanCode, discountInr: 0, discountPaise: 0, finalFareInr: fareInr, finalFarePaise: fareInr * 100, reason: 'already_used', description: `Offer ${cleanCode} has already been used for this booking.` };
  }
  if (fareInr < offer.minFareInr) {
    return { valid: false, code: cleanCode, discountInr: 0, discountPaise: 0, finalFareInr: fareInr, finalFarePaise: fareInr * 100, reason: 'below_min_fare', description: `Minimum fare ₹${offer.minFareInr} required for ${cleanCode}.` };
  }

  let rawDiscount = offer.type === 'percent' ? Math.floor((fareInr * offer.value) / 100) : offer.value;
  rawDiscount = Math.min(rawDiscount, offer.maxDiscountInr, fareInr);
  const discountInr = Math.max(0, rawDiscount);
  const finalFareInr = Math.max(0, fareInr - discountInr);

  return {
    valid: true,
    code: cleanCode,
    discountInr,
    discountPaise: discountInr * 100,
    finalFareInr,
    finalFarePaise: finalFareInr * 100,
    reason: 'applied',
    description: offer.description,
  };
}

/**
 * Quote meal order items deterministically on server.
 */
function quoteMealOrder(items, tripClassIds = []) {
  if (!Array.isArray(items) || items.length === 0) {
    return { ok: false, error: 'items array required' };
  }
  if (items.length > 20) {
    return { ok: false, error: 'too many distinct items (max 20)' };
  }
  let totalInr = 0;
  const resolved = [];
  for (const entry of items) {
    if (!entry || typeof entry !== 'object') {
      return { ok: false, error: 'invalid meal item entry' };
    }
    const itemId = String(entry.itemId || '').trim();
    const qty = Number(entry.quantity);
    if (!itemId || !Number.isInteger(qty) || qty < 1 || qty > 10) {
      return { ok: false, error: `invalid itemId or quantity (1..10) for ${itemId || 'item'}` };
    }
    const menuItem = MEALS_BY_ID[itemId];
    if (!menuItem) {
      return { ok: false, error: `unknown meal item: ${itemId}` };
    }
    if (!menuItem.available) {
      return { ok: false, error: `meal item currently unavailable: ${menuItem.name}` };
    }
    if (tripClassIds.length > 0 && !menuItem.eligibleClasses.some((c) => tripClassIds.includes(c))) {
      return { ok: false, error: `${menuItem.name} is not eligible for your booked class` };
    }
    const lineInr = menuItem.priceInr * qty;
    totalInr += lineInr;
    resolved.push({
      itemId: menuItem.id,
      name: menuItem.name,
      quantity: qty,
      unitPriceInr: menuItem.priceInr,
      lineTotalInr: lineInr,
      lineTotalPaise: lineInr * 100,
    });
  }
  return {
    ok: true,
    items: resolved,
    totalInr,
    totalPaise: totalInr * 100,
  };
}

module.exports = {
  OFFICIAL_SUPPORT_LINKS,
  MEALS_MENU,
  MEALS_BY_ID,
  SIMULATED_INSURANCE_PLAN,
  LUGGAGE_GUIDANCE,
  DEMO_OFFERS,
  ALLOWED_ALERT_EVENTS,
  ALLOWED_SUPPORT_CATEGORIES,
  ALLOWED_ASSISTANCE_TYPES,
  normalizeAndValidatePhone,
  maskPhone,
  evaluateOffer,
  quoteMealOrder,
};

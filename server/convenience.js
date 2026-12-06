// Deterministic Convenience Score v1 & Accessibility Profile normalization.
// Pure functions — no database or network side effects.

const FORMULA_VERSION = 'v1';

const BASE_WEIGHTS = {
  change: 0.35,
  walk: 0.30,
  wait: 0.20,
  stairs: 0.15,
};

const VALID_SEAT_PREFS = new Set(['window', 'aisle', 'accessible', 'any']);

/**
 * Normalize and bound accessibility preferences.
 * Keeps UI settings (textScale, contrast, reduceMotion, language) separate from trip requirements.
 */
function normalizeAccessibilityProfile(input = {}) {
  const src = input && typeof input === 'object' ? input : {};
  const rawExtra = src.extraTransferMinutes;
  let extraTransferMinutes = 0;
  if (rawExtra !== undefined && rawExtra !== null && rawExtra !== '') {
    const parsed = Number(rawExtra);
    if (Number.isFinite(parsed)) {
      extraTransferMinutes = Math.max(0, Math.min(60, Math.round(parsed)));
    }
  }
  const seatPrefRaw = typeof src.seatPreference === 'string' ? src.seatPreference.toLowerCase() : 'any';
  const seatPreference = VALID_SEAT_PREFS.has(seatPrefRaw) ? seatPrefRaw : 'any';

  return {
    stepFreeRequired: Boolean(src.stepFreeRequired || src.stepFree),
    wheelchairSpaceRequired: Boolean(src.wheelchairSpaceRequired),
    boardingAssistanceRequested: Boolean(src.boardingAssistanceRequested),
    visualGuidance: Boolean(src.visualGuidance),
    hearingVisualAlerts: Boolean(src.hearingVisualAlerts),
    limitedMobility: Boolean(src.limitedMobility),
    extraTransferMinutes,
    caregiver: Boolean(src.caregiver),
    seatPreference,
    spokenGuidance: Boolean(src.spokenGuidance),
  };
}

function clampScore(val) {
  return Math.max(0, Math.min(100, Math.round(val)));
}

function computeNormalizedWeights(profile) {
  let change = BASE_WEIGHTS.change;
  let walk = BASE_WEIGHTS.walk;
  let wait = BASE_WEIGHTS.wait;
  let stairs = BASE_WEIGHTS.stairs;

  if (profile.stepFreeRequired || profile.wheelchairSpaceRequired || profile.limitedMobility) {
    stairs += 0.15;
    walk += 0.10;
    change += 0.05;
  }
  if (profile.visualGuidance || profile.spokenGuidance || profile.hearingVisualAlerts) {
    change += 0.10;
    wait += 0.05;
  }

  const sum = change + walk + wait + stairs;
  return {
    change: Number((change / sum).toFixed(4)),
    walk: Number((walk / sum).toFixed(4)),
    wait: Number((wait / sum).toFixed(4)),
    stairs: Number((stairs / sum).toFixed(4)),
  };
}

function isFiniteMetric(v) {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

/**
 * Compute deterministic convenience score v1 for a journey candidate.
 *
 * @param {object} metrics - { changes, walkingMinutes, waitMinutes, stairsCount, liftClosed, wheelchairAccessible, minInterchangeMinutes }
 * @param {object} rawProfile - accessibility profile flags
 */
function computeConvenienceScore(metrics = {}, rawProfile = {}) {
  const profile = normalizeAccessibilityProfile(rawProfile);
  const weights = computeNormalizedWeights(profile);

  const changes = metrics.changes;
  const walkingMinutes = metrics.walkingMinutes;
  const waitMinutes = metrics.waitMinutes;
  const stairsCount = metrics.stairsCount;

  const factorEntries = [
    {
      key: 'changeScore',
      weightKey: 'change',
      label: 'transfers',
      value: isFiniteMetric(changes) ? clampScore(100 - 35 * changes) : null,
    },
    {
      key: 'walkScore',
      weightKey: 'walk',
      label: 'walking distance',
      value: isFiniteMetric(walkingMinutes) ? clampScore(100 - 2 * walkingMinutes) : null,
    },
    {
      key: 'waitScore',
      weightKey: 'wait',
      label: 'transfer wait',
      value: isFiniteMetric(waitMinutes) ? clampScore(100 - waitMinutes) : null,
    },
    {
      key: 'stairsScore',
      weightKey: 'stairs',
      label: 'stairs/step-free',
      value: isFiniteMetric(stairsCount) ? clampScore(100 - 25 * stairsCount) : null,
    },
  ];

  const factors = {};
  const missingLabels = [];
  const unknownRequirements = [];
  const unmetRequirements = [];
  const reasons = [];

  for (const f of factorEntries) {
    factors[f.key] = f.value;
    if (f.value === null) {
      missingLabels.push(f.label);
    }
  }

  // Hard constraint checks
  if (profile.stepFreeRequired) {
    if (metrics.liftClosed === true) {
      unmetRequirements.push('stepFreeRequired');
    } else if (stairsCount === null || stairsCount === undefined) {
      unknownRequirements.push('stepFreeRequired');
    } else if (stairsCount > 0) {
      unmetRequirements.push('stepFreeRequired');
    }
  }

  if (profile.wheelchairSpaceRequired) {
    if (metrics.wheelchairAccessible === false) {
      unmetRequirements.push('wheelchairSpaceRequired');
    } else if (metrics.wheelchairAccessible == null) {
      unknownRequirements.push('wheelchairSpaceRequired');
    }
  }

  if (profile.extraTransferMinutes > 0 && isFiniteMetric(changes) && changes > 0) {
    const minIc = isFiniteMetric(metrics.minInterchangeMinutes) ? metrics.minInterchangeMinutes : 12;
    const requiredBuffer = minIc + profile.extraTransferMinutes;
    if (!isFiniteMetric(waitMinutes)) {
      unknownRequirements.push('extraTransferMinutes');
    } else if (waitMinutes < requiredBuffer) {
      unmetRequirements.push('extraTransferMinutes');
    } else {
      reasons.push(`Extra transfer buffer (+${profile.extraTransferMinutes} min) met`);
    }
  }

  // Descriptive reasons
  if (isFiniteMetric(changes)) {
    reasons.push(changes === 0 ? 'Direct journey (0 changes)' : `${changes} transfer(s)`);
  }
  if (isFiniteMetric(walkingMinutes)) {
    reasons.push(`${walkingMinutes} min station walk`);
  }
  if (isFiniteMetric(waitMinutes)) {
    reasons.push(waitMinutes === 0 ? 'No transfer wait' : `${waitMinutes} min transfer wait`);
  }
  if (isFiniteMetric(stairsCount)) {
    reasons.push(stairsCount === 0 ? 'Step-free path' : `${stairsCount} stair transition(s)`);
  }

  if (profile.stepFreeRequired || profile.wheelchairSpaceRequired || profile.limitedMobility) {
    reasons.push('Weighted for mobility / step-free priority');
  } else if (profile.visualGuidance || profile.spokenGuidance || profile.hearingVisualAlerts) {
    reasons.push('Weighted for guided transfer clarity');
  }

  if (missingLabels.length > 0) {
    reasons.push(`Missing evidence (not scored as 100): ${missingLabels.join(', ')}`);
  }
  if (unknownRequirements.length > 0) {
    reasons.push(`Needs verification: ${unknownRequirements.join(', ')}`);
  }
  if (unmetRequirements.length > 0) {
    reasons.push(`Unmet mandatory requirement(s): ${unmetRequirements.join(', ')}`);
  }

  // Determine status and weighted score over known factors
  const knownFactors = factorEntries.filter((f) => f.value !== null);
  let status = 'complete';
  let score = null;

  if (unmetRequirements.length > 0) {
    status = 'ineligible';
    score = null;
  } else if (knownFactors.length === 0) {
    status = 'unknown';
    score = null;
  } else {
    let knownWeightSum = 0;
    let weightedTotal = 0;
    for (const f of knownFactors) {
      const w = weights[f.weightKey];
      knownWeightSum += w;
      weightedTotal += f.value * w;
    }
    score = knownWeightSum > 0 ? clampScore(weightedTotal / knownWeightSum) : null;
    if (knownFactors.length < factorEntries.length || unknownRequirements.length > 0) {
      status = 'partial';
    } else {
      status = 'complete';
    }
  }

  return {
    score,
    status,
    factors,
    weights,
    reasons,
    unmetRequirements,
    unknownRequirements,
    formulaVersion: FORMULA_VERSION,
  };
}

module.exports = {
  FORMULA_VERSION,
  BASE_WEIGHTS,
  normalizeAccessibilityProfile,
  computeConvenienceScore,
};

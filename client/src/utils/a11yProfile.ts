export const A11Y_PROFILE_STORAGE_KEY = 'mahsr_a11y_profile';
export const A11Y_PROFILE_EVENT = 'mahsr-a11y-profile-change';

export type SeatPreference = 'any' | 'aisle' | 'window' | 'near_door' | 'accessible';
export type TextScale = 'normal' | 'large' | 'xl';
export type ContrastMode = 'default' | 'high';

export interface AccessibilityProfile {
  // Operational trip requirements (contracts.md)
  stepFreeRequired: boolean;
  wheelchairSpaceRequired: boolean;
  boardingAssistanceRequested: boolean;
  visualGuidance: boolean;
  hearingVisualAlerts: boolean;
  limitedMobility: boolean;
  extraTransferMinutes: number;
  caregiver: boolean;
  seatPreference: SeatPreference;
  spokenGuidance: boolean;

  // Interface preferences (kept distinct from trip requirements)
  textScale: TextScale;
  contrast: ContrastMode;
  reduceMotion: boolean;

  // Explicit consent to persist on this device
  saveOptIn: boolean;
}

export const DEFAULT_ACCESSIBILITY_PROFILE: AccessibilityProfile = {
  stepFreeRequired: false,
  wheelchairSpaceRequired: false,
  boardingAssistanceRequested: false,
  visualGuidance: false,
  hearingVisualAlerts: false,
  limitedMobility: false,
  extraTransferMinutes: 0,
  caregiver: false,
  seatPreference: 'any',
  spokenGuidance: false,
  textScale: 'normal',
  contrast: 'default',
  reduceMotion: false,
  saveOptIn: false,
};

const VALID_SEAT_PREFS: ReadonlySet<SeatPreference> = new Set([
  'any',
  'aisle',
  'window',
  'near_door',
  'accessible',
]);

function clampTransferMinutes(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(30, Math.round(num)));
}

export function normalizeAccessibilityProfile(
  raw: Partial<AccessibilityProfile> | null | undefined
): AccessibilityProfile {
  const input = raw ?? {};
  const seatPref = VALID_SEAT_PREFS.has(input.seatPreference as SeatPreference)
    ? (input.seatPreference as SeatPreference)
    : 'any';
  const textScale: TextScale =
    input.textScale === 'large' || input.textScale === 'xl' ? input.textScale : 'normal';
  const contrast: ContrastMode = input.contrast === 'high' ? 'high' : 'default';

  return {
    stepFreeRequired: Boolean(input.stepFreeRequired),
    wheelchairSpaceRequired: Boolean(input.wheelchairSpaceRequired),
    boardingAssistanceRequested: Boolean(input.boardingAssistanceRequested),
    visualGuidance: Boolean(input.visualGuidance),
    hearingVisualAlerts: Boolean(input.hearingVisualAlerts),
    limitedMobility: Boolean(input.limitedMobility),
    extraTransferMinutes: clampTransferMinutes(input.extraTransferMinutes),
    caregiver: Boolean(input.caregiver),
    seatPreference: seatPref,
    spokenGuidance: Boolean(input.spokenGuidance),
    textScale,
    contrast,
    reduceMotion: Boolean(input.reduceMotion),
    saveOptIn: Boolean(input.saveOptIn),
  };
}

export function applyHighContrastClass(contrast: ContrastMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('high-contrast', contrast === 'high');
}

export function loadAccessibilityProfile(): AccessibilityProfile {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_ACCESSIBILITY_PROFILE };
  }

  try {
    const persisted = window.localStorage.getItem(A11Y_PROFILE_STORAGE_KEY);
    if (persisted) {
      const parsed = JSON.parse(persisted) as Partial<AccessibilityProfile>;
      const profile = normalizeAccessibilityProfile({ ...parsed, saveOptIn: true });
      applyHighContrastClass(profile.contrast);
      return profile;
    }

    const sessionDraft = window.sessionStorage.getItem(A11Y_PROFILE_STORAGE_KEY);
    if (sessionDraft) {
      const parsed = JSON.parse(sessionDraft) as Partial<AccessibilityProfile>;
      const profile = normalizeAccessibilityProfile({ ...parsed, saveOptIn: false });
      applyHighContrastClass(profile.contrast);
      return profile;
    }

    // Seed from legacy mahsr_a11y if present
    const legacy = window.localStorage.getItem('mahsr_a11y');
    if (legacy) {
      const parsed = JSON.parse(legacy) as {
        fontScale?: TextScale;
        stepFree?: boolean;
        reducedMotion?: boolean;
      };
      const profile = normalizeAccessibilityProfile({
        stepFreeRequired: Boolean(parsed.stepFree),
        textScale: parsed.fontScale,
        reduceMotion: Boolean(parsed.reducedMotion),
        saveOptIn: false,
      });
      applyHighContrastClass(profile.contrast);
      return profile;
    }
  } catch {
    // Ignore storage errors and fall back to defaults
  }

  applyHighContrastClass('default');
  return { ...DEFAULT_ACCESSIBILITY_PROFILE };
}

export function saveAccessibilityProfile(profile: AccessibilityProfile): AccessibilityProfile {
  const normalized = normalizeAccessibilityProfile(profile);

  if (typeof window !== 'undefined') {
    try {
      if (normalized.saveOptIn) {
        window.localStorage.setItem(A11Y_PROFILE_STORAGE_KEY, JSON.stringify(normalized));
        window.sessionStorage.removeItem(A11Y_PROFILE_STORAGE_KEY);
      } else {
        window.localStorage.removeItem(A11Y_PROFILE_STORAGE_KEY);
        window.sessionStorage.setItem(A11Y_PROFILE_STORAGE_KEY, JSON.stringify(normalized));
      }
    } catch {
      // Ignore storage quota / privacy mode errors
    }

    applyHighContrastClass(normalized.contrast);

    window.dispatchEvent(
      new CustomEvent<AccessibilityProfile>(A11Y_PROFILE_EVENT, {
        detail: normalized,
      })
    );
  }

  return normalized;
}

export function resetAccessibilityProfile(): AccessibilityProfile {
  const fresh = { ...DEFAULT_ACCESSIBILITY_PROFILE };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(A11Y_PROFILE_STORAGE_KEY);
      window.sessionStorage.removeItem(A11Y_PROFILE_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    applyHighContrastClass('default');
    window.dispatchEvent(
      new CustomEvent<AccessibilityProfile>(A11Y_PROFILE_EVENT, {
        detail: fresh,
      })
    );
  }
  return fresh;
}

export function toA11yQueryParams(profile: AccessibilityProfile): Record<string, string> {
  const params: Record<string, string> = {};
  if (profile.stepFreeRequired) params.stepFree = 'true';
  if (profile.wheelchairSpaceRequired) params.wheelchairSpaceRequired = 'true';
  if (profile.boardingAssistanceRequested) params.boardingAssistanceRequested = 'true';
  if (profile.visualGuidance) params.visualGuidance = 'true';
  if (profile.hearingVisualAlerts) params.hearingVisualAlerts = 'true';
  if (profile.limitedMobility) params.limitedMobility = 'true';
  if (profile.extraTransferMinutes > 0) {
    params.extraTransferMinutes = String(clampTransferMinutes(profile.extraTransferMinutes));
  }
  if (profile.caregiver) params.caregiver = 'true';
  if (profile.seatPreference && profile.seatPreference !== 'any') {
    params.seatPreference = profile.seatPreference;
  }
  if (profile.spokenGuidance) params.spokenGuidance = 'true';
  return params;
}

export function appendA11yQueryParams(
  searchParams: URLSearchParams,
  profile: AccessibilityProfile
): URLSearchParams {
  const entries = toA11yQueryParams(profile);
  for (const [key, value] of Object.entries(entries)) {
    searchParams.set(key, value);
  }
  return searchParams;
}

export interface RankingImpactPreview {
  summary: string;
  adjustments: string[];
  recommendedCoach: string;
}

export function describeRankingImpact(profile: AccessibilityProfile): RankingImpactPreview {
  const adjustments: string[] = [];

  if (profile.stepFreeRequired) {
    adjustments.push('Filters out routes without verified step-free lift and ramp access.');
  }
  if (profile.wheelchairSpaceRequired) {
    adjustments.push('Prioritizes formations with wheelchair spaces and marks unverified coaches.');
  }
  if (profile.limitedMobility) {
    adjustments.push('Increases ranking weight for fewer transfers and shorter station walking.');
  }
  if (profile.extraTransferMinutes > 0) {
    adjustments.push(
      `Requires at least +${profile.extraTransferMinutes} min extra interchange buffer on connecting trains.`
    );
  }
  if (profile.boardingAssistanceRequested) {
    adjustments.push('Includes station boarding assistance reminder and earlier arrival buffer.');
  }
  if (profile.caregiver) {
    adjustments.push('Suggests adjacent seats when selecting coach berths.');
  }
  if (profile.visualGuidance || profile.spokenGuidance) {
    adjustments.push('Highlights high-contrast step-by-step signage and spoken readout prompts.');
  }
  if (profile.hearingVisualAlerts) {
    adjustments.push('Enables visual platform and delay banners alongside audio alerts.');
  }

  const recommendedCoach =
    profile.wheelchairSpaceRequired ||
    profile.stepFreeRequired ||
    profile.seatPreference === 'accessible'
      ? 'Coach C3 (Accessible / Wide Aisle)'
      : profile.seatPreference === 'near_door'
        ? 'Coach C2 / C3 (Near-door seating)'
        : 'Standard EC / CC coach selection';

  const summary =
    adjustments.length === 0
      ? 'Standard ranking: balances travel time, transfers, walking distance, and fare.'
      : `${adjustments.length} active constraint${adjustments.length === 1 ? '' : 's'} shaping route eligibility and convenience scoring.`;

  return { summary, adjustments, recommendedCoach };
}

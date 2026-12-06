import { parseUtterance, STATION_NAMES } from './nlu';
import type {
  BookingSlots,
  BookingStage,
  SlotStatus,
  VoiceAccessibilityPrefs,
  VoiceAction,
  VoiceBookingState,
  VoiceJourneyOption,
  VoiceLang,
} from './types';

export function createInitialVoiceState(
  lang: VoiceLang = 'en',
  accessibility: Partial<VoiceAccessibilityPrefs> = {}
): VoiceBookingState {
  return {
    stage: 'route',
    slots: {
      lang,
      accessibility: {
        stepFree: Boolean(accessibility.stepFree),
        wheelchair: accessibility.wheelchair,
        assistanceRequired: accessibility.assistanceRequired,
        screenReaderMode: accessibility.screenReaderMode,
        conciseSpeech: accessibility.conciseSpeech,
      },
      addOnsOptIn: false,
    },
    slotStatus: {},
    pendingQuestion: 'from',
    pendingConfirmation: null,
    options: [],
    optionsPage: 0,
    readyToBook: false,
    draftRevision: 1,
    lastSpoken: 'Where are you departing from?',
    historyStack: [],
    paused: false,
    stopped: false,
    error: null,
  };
}

function cloneSlots(slots: BookingSlots): BookingSlots {
  return {
    ...slots,
    accessibility: { ...slots.accessibility },
  };
}

function formatOptionLine(opt: VoiceJourneyOption, index: number): string {
  const tag = opt.bookable ? '' : ' (planning only)';
  return `Option ${index + 1}: ${opt.serviceIds.join(' + ')} departing ${opt.dep}, arriving ${opt.arr}, Rs ${opt.totalFare}, ${opt.transfers} transfers${tag}`;
}

function formatOptionsPage(options: VoiceJourneyOption[], page: number): string {
  if (options.length === 0) {
    return 'No journeys are loaded yet. Searching available trains.';
  }
  const pageSize = 3;
  const start = page * pageSize;
  const slice = options.slice(start, start + pageSize);
  const lines = slice.map((opt, idx) => formatOptionLine(opt, start + idx));
  const hasMore = start + pageSize < options.length;
  const suffix = hasMore
    ? ' Say an option number, or say more options.'
    : ' Say an option number, cheapest, direct, or most convenient.';
  return lines.join('. ') + '.' + suffix;
}

function buildReviewSummary(slots: BookingSlots, options: VoiceJourneyOption[]): string {
  const fromName = slots.from ? STATION_NAMES[slots.from] : 'unknown';
  const toName = slots.to ? STATION_NAMES[slots.to] : 'unknown';
  const chosen = options.find((o) => o.id === slots.selectedOptionId);
  const trainLabel = chosen ? `${chosen.serviceIds.join(' + ')} (${chosen.dep} to ${chosen.arr}, Rs ${chosen.totalFare})` : 'selected train';
  return `Simulated booking summary: ${fromName} to ${toName} on ${slots.date} IST, ${slots.party} passenger(s) in ${slots.classId}, ${trainLabel}, first-mile ${slots.firstMile}, last-mile ${slots.lastMile}. Say confirm booking to proceed, or say cancel.`;
}

function computeNextStep(
  state: VoiceBookingState
): Pick<VoiceBookingState, 'stage' | 'pendingQuestion' | 'pendingConfirmation' | 'lastSpoken'> {
  const { slots, options, optionsPage } = state;

  if (!slots.from) {
    return {
      stage: 'route',
      pendingQuestion: 'from',
      pendingConfirmation: null,
      lastSpoken: 'Where are you departing from?',
    };
  }
  if (!slots.to) {
    return {
      stage: 'route',
      pendingQuestion: 'to',
      pendingConfirmation: null,
      lastSpoken: `Departing from ${STATION_NAMES[slots.from]}. Where are you travelling to?`,
    };
  }
  if (!slots.date) {
    return {
      stage: 'date',
      pendingQuestion: 'date',
      pendingConfirmation: null,
      lastSpoken: 'Which travel date would you like: 28, 29, or 30 January?',
    };
  }
  if (!slots.party) {
    return {
      stage: 'party',
      pendingQuestion: 'party',
      pendingConfirmation: null,
      lastSpoken: 'How many passengers are travelling (1 to 6)?',
    };
  }
  if (!slots.classId) {
    return {
      stage: 'class',
      pendingQuestion: 'classId',
      pendingConfirmation: null,
      lastSpoken: 'Which class would you prefer: Executive (EC) or Chair Car (CC)?',
    };
  }
  if (!slots.selectedOptionId) {
    return {
      stage: 'options',
      pendingQuestion: 'selectedOptionId',
      pendingConfirmation: null,
      lastSpoken: formatOptionsPage(options, optionsPage),
    };
  }
  if (!slots.selectedSeatsConfirmed) {
    return {
      stage: 'seats',
      pendingQuestion: 'selectedSeatsConfirmed',
      pendingConfirmation: null,
      lastSpoken: 'Suggested seats are ready. Say accept seats to hold them, or say other seats.',
    };
  }
  if (!slots.firstMile) {
    return {
      stage: 'stops',
      pendingQuestion: 'firstMile',
      pendingConfirmation: null,
      lastSpoken: 'How will you reach the departure station: cab, bus, or already at station?',
    };
  }
  if (!slots.lastMile) {
    return {
      stage: 'stops',
      pendingQuestion: 'lastMile',
      pendingConfirmation: null,
      lastSpoken: 'How will you travel onward from the arrival station: cab, bus, or at station?',
    };
  }

  const summary = buildReviewSummary(slots, options);
  return {
    stage: 'review',
    pendingQuestion: 'confirmBooking',
    pendingConfirmation: { kind: 'booking', summary },
    lastSpoken: summary,
  };
}

function resolveOptionSelection(
  options: VoiceJourneyOption[],
  selection: NonNullable<ReturnType<typeof parseUtterance>['optionSelection']>
): { option?: VoiceJourneyOption; error?: string } {
  if (options.length === 0) {
    return { error: 'No journey options are available yet.' };
  }
  if (selection.ordinal !== undefined) {
    const idx = selection.ordinal - 1;
    if (idx < 0 || idx >= options.length) {
      return { error: `Option ${selection.ordinal} is not available. There are ${options.length} options.` };
    }
    return { option: options[idx] };
  }
  if (selection.serviceId) {
    const match = options.find((o) =>
      o.serviceIds.some((id) => id.toUpperCase() === selection.serviceId)
    );
    if (!match) {
      return { error: `Service ${selection.serviceId} is not in the current results.` };
    }
    return { option: match };
  }
  if (selection.criteria === 'cheapest') {
    const sorted = [...options].sort((a, b) => a.totalFare - b.totalFare);
    if (sorted.length > 1 && sorted[0].totalFare === sorted[1].totalFare) {
      return { error: `Multiple options tie at Rs ${sorted[0].totalFare}. Please say an option number.` };
    }
    return { option: sorted[0] };
  }
  if (selection.criteria === 'direct') {
    const directs = options.filter((o) => o.transfers === 0);
    if (directs.length === 0) {
      return { error: 'There are no direct options. Please say an option number.' };
    }
    if (directs.length > 1) {
      return { error: `There are ${directs.length} direct options. Please say an option number or service ID.` };
    }
    return { option: directs[0] };
  }
  if (selection.criteria === 'convenient') {
    const sorted = [...options].sort(
      (a, b) => (b.score ?? 0) - (a.score ?? 0) || a.transfers - b.transfers
    );
    return { option: sorted[0] };
  }
  return { error: 'Please specify an option number, service ID, cheapest, direct, or most convenient.' };
}

function applyExpressSelectAll(
  state: VoiceBookingState,
  demoToday: string,
  autoBook: boolean,
  baseSlots?: BookingSlots,
  baseStatus?: Partial<Record<keyof BookingSlots, SlotStatus>>,
  coreSearchChange?: boolean
): VoiceBookingState {
  const nextSlots = cloneSlots(baseSlots ?? state.slots);
  const nextStatus: Partial<Record<keyof BookingSlots, SlotStatus>> = {
    ...(baseStatus ?? state.slotStatus),
  };

  if (!nextSlots.from) {
    nextSlots.from = nextSlots.to === 'BSR' ? 'ADI' : 'BSR';
    nextStatus.from = 'confirmed';
  }
  if (!nextSlots.to) {
    nextSlots.to = nextSlots.from === 'ADI' ? 'BSR' : 'ADI';
    nextStatus.to = 'confirmed';
  }
  if (!nextSlots.date) {
    nextSlots.date = demoToday;
    nextStatus.date = 'confirmed';
  }
  if (!nextSlots.party) {
    nextSlots.party = 1;
    nextStatus.party = 'confirmed';
  }
  if (!nextSlots.classId) {
    nextSlots.classId = 'CC';
    nextStatus.classId = 'confirmed';
  }
  if (!nextSlots.mode) {
    nextSlots.mode = 'bullet';
    nextStatus.mode = 'confirmed';
  }
  if (!nextSlots.firstMile) {
    nextSlots.firstMile = 'bus';
    nextStatus.firstMile = 'confirmed';
  }
  if (!nextSlots.lastMile) {
    nextSlots.lastMile = 'bus';
    nextStatus.lastMile = 'confirmed';
  }

  let nextHoldId = state.holdId;
  let nextHoldExpiresAt = state.holdExpiresAt;
  if (coreSearchChange && (state.slots.selectedOptionId || state.holdId)) {
    nextSlots.selectedOptionId = undefined;
    nextSlots.selectedSeatsConfirmed = false;
    nextHoldId = undefined;
    nextHoldExpiresAt = undefined;
  }

  if (!nextSlots.selectedOptionId && state.options.length > 0 && !coreSearchChange) {
    const preferred = state.options.find((opt) =>
      nextSlots.accessibility.stepFree ? opt.bookable && opt.stepFreeOk !== false : opt.bookable
    );
    if (preferred) {
      nextSlots.selectedOptionId = preferred.id;
      nextSlots.selectedSeatsConfirmed = true;
    }
  } else if (nextSlots.selectedOptionId) {
    nextSlots.selectedSeatsConfirmed = true;
  }

  const intermediate: VoiceBookingState = {
    ...state,
    slots: nextSlots,
    slotStatus: nextStatus,
    holdId: nextHoldId,
    holdExpiresAt: nextHoldExpiresAt,
    pendingConfirmation: null,
    readyToBook: false,
    draftRevision: state.draftRevision + 1,
  };

  if (autoBook && nextSlots.selectedOptionId && nextSlots.selectedSeatsConfirmed) {
    return {
      ...intermediate,
      stage: 'review',
      pendingQuestion: null,
      readyToBook: true,
      lastSpoken: 'All options selected. Submitting your simulated booking now.',
    };
  }

  const stepInfo = computeNextStep(intermediate);
  return {
    ...intermediate,
    ...stepInfo,
    lastSpoken:
      nextSlots.selectedOptionId
        ? stepInfo.lastSpoken
        : `Selected ${STATION_NAMES[nextSlots.from]} to ${STATION_NAMES[nextSlots.to]} on ${nextSlots.date} (${nextSlots.classId}, ${nextSlots.party} passenger). Finding best train and booking now.`,
  };
}

export function voiceReducer(
  state: VoiceBookingState,
  action: VoiceAction
): VoiceBookingState {
  switch (action.type) {
    case 'RESET':
      return createInitialVoiceState(state.slots.lang, state.slots.accessibility);

    case 'CLEAR_READY_TO_BOOK':
      return { ...state, readyToBook: false };

    case 'EXPRESS_SELECT_ALL_AND_BOOK':
      return applyExpressSelectAll(
        state,
        action.demoToday || '2027-01-29',
        Boolean(action.autoBook)
      );

    case 'SET_LANG':
      return {
        ...state,
        slots: { ...cloneSlots(state.slots), lang: action.lang },
      };

    case 'SET_ACCESSIBILITY': {
      const nextSlots = cloneSlots(state.slots);
      nextSlots.accessibility = { ...nextSlots.accessibility, ...action.prefs };
      return {
        ...state,
        slots: nextSlots,
        draftRevision: state.draftRevision + 1,
      };
    }

    case 'SET_OPTIONS': {
      const next: VoiceBookingState = {
        ...state,
        options: action.options.slice(0, 5),
        optionsPage: 0,
      };
      if (state.stage === 'options' && !state.slots.selectedOptionId) {
        return {
          ...next,
          lastSpoken: formatOptionsPage(next.options, 0),
        };
      }
      return next;
    }

    case 'SET_HOLD':
      return {
        ...state,
        holdId: action.holdId,
        holdExpiresAt: action.expiresAt,
      };

    case 'HOLD_EXPIRED': {
      const nextSlots = cloneSlots(state.slots);
      nextSlots.selectedSeatsConfirmed = false;
      return {
        ...state,
        stage: 'seats',
        slots: nextSlots,
        holdId: undefined,
        holdExpiresAt: undefined,
        pendingConfirmation: null,
        readyToBook: false,
        draftRevision: state.draftRevision + 1,
        pendingQuestion: 'selectedSeatsConfirmed',
        lastSpoken: 'Your seat hold expired. Say accept seats to hold again, or choose other seats.',
      };
    }

    case 'SET_BOOKED':
      return {
        ...state,
        stage: 'booked',
        bookingId: action.bookingId,
        readyToBook: false,
        pendingConfirmation: null,
        pendingQuestion: null,
        lastSpoken: `Simulated booking confirmed. Booking reference ${action.bookingId}. Say read ticket or stop.`,
      };

    case 'ADVANCE_STAGE':
      return {
        ...state,
        stage: action.stage as BookingStage,
      };

    case 'UTTERANCE': {
      const nlu = parseUtterance(action.text, {
        lang: state.slots.lang,
        stage: state.stage,
        pendingQuestion: state.pendingQuestion,
        demoToday: action.demoToday,
      });

      // 1. Handle pause / resume / stop / repeat / help / go_back immediately
      if (nlu.globalIntent?.intent === 'repeat') {
        return { ...state, activeIntent: nlu.globalIntent };
      }
      if (nlu.globalIntent?.intent === 'pause') {
        return {
          ...state,
          paused: true,
          activeIntent: nlu.globalIntent,
          lastSpoken: 'Voice booking paused. Say resume when ready.',
        };
      }
      if (nlu.globalIntent?.intent === 'resume') {
        return {
          ...state,
          paused: false,
          stopped: false,
          activeIntent: nlu.globalIntent,
          lastSpoken: state.lastSpoken || 'Resuming.',
        };
      }
      if (nlu.globalIntent?.intent === 'stop') {
        return {
          ...state,
          stopped: true,
          activeIntent: nlu.globalIntent,
          lastSpoken: 'Voice session stopped.',
        };
      }
      if (nlu.globalIntent?.intent === 'help') {
        return {
          ...state,
          activeIntent: nlu.globalIntent,
          lastSpoken:
            'You can say a route, date, passenger count, class, option number, repeat, go back, pause, resume, cancel, read ticket, or stop.',
        };
      }
      if (nlu.globalIntent?.intent === 'go_back') {
        const prev = state.historyStack[state.historyStack.length - 1];
        if (!prev) {
          return {
            ...state,
            activeIntent: nlu.globalIntent,
            lastSpoken: 'Already at the first step. ' + state.lastSpoken,
          };
        }
        return {
          ...state,
          stage: prev.stage,
          slots: cloneSlots(prev.slots),
          pendingQuestion: prev.pendingQuestion,
          pendingConfirmation: null,
          readyToBook: false,
          historyStack: state.historyStack.slice(0, -1),
          activeIntent: nlu.globalIntent,
          lastSpoken: `Going back. ${computeNextStep({ ...state, stage: prev.stage, slots: prev.slots }).lastSpoken}`,
        };
      }

      // 2. If paused, ignore booking utterances until resumed
      if (state.paused) {
        return {
          ...state,
          lastSpoken: 'Voice booking is paused. Say resume to continue.',
        };
      }

      // 3. Pending confirmation gate (booking or non-read-only intent)
      if (state.pendingConfirmation) {
        if (nlu.confirmation === 'negative' || nlu.globalIntent?.intent === 'cancel') {
          return {
            ...state,
            pendingConfirmation: null,
            readyToBook: false,
            lastSpoken: 'Confirmation cancelled. Nothing was submitted. What would you like to change?',
          };
        }
        if (nlu.confirmation === 'affirmative') {
          if (state.pendingConfirmation.kind === 'booking') {
            return {
              ...state,
              pendingConfirmation: null,
              readyToBook: true,
              lastSpoken: 'Confirmed. Submitting your simulated booking now.',
            };
          }
          if (state.pendingConfirmation.kind === 'intent' && state.pendingConfirmation.intent) {
            if (state.pendingConfirmation.intent.intent === 'cancel') {
              return createInitialVoiceState(state.slots.lang, state.slots.accessibility);
            }
            return {
              ...state,
              activeIntent: state.pendingConfirmation.intent,
              pendingConfirmation: null,
              lastSpoken: 'Action confirmed.',
            };
          }
        }
      }

      // 4. Unsupported command
      if (nlu.unsupportedCommand) {
        return {
          ...state,
          lastSpoken:
            'Sorry, that command is not supported. You can answer the current question or say help for supported commands.',
        };
      }

      // 5. Global intents (allowlisted)
      if (
        nlu.globalIntent &&
        Object.keys(nlu.slots).length === 0 &&
        !nlu.optionSelection &&
        !nlu.expressBook
      ) {
        const gi = nlu.globalIntent;
        if (gi.requiresConfirmation) {
          return {
            ...state,
            pendingConfirmation: {
              kind: 'intent',
              intent: gi,
              summary: `Confirm action: ${gi.intent.replace('_', ' ')}? Say yes or no.`,
            },
            lastSpoken: `Do you want to ${gi.intent.replace('_', ' ')}? Say yes to confirm or no to cancel.`,
          };
        }
        if (gi.intent === 'change_lang') {
          const nextSlots = cloneSlots(state.slots);
          nextSlots.lang = gi.lang;
          return {
            ...state,
            slots: nextSlots,
            activeIntent: gi,
            lastSpoken: `Language set to ${gi.lang.toUpperCase()}.`,
          };
        }
        return {
          ...state,
          activeIntent: gi,
        };
      }

      // 6. Unknown places / MMCT vs M BKC / Date ambiguities — NEVER silently coerce
      if (nlu.unknownPlaces.length > 0) {
        if (nlu.unknownPlaces.includes('MMCT')) {
          return {
            ...state,
            lastSpoken:
              'Mumbai Central (MMCT) is a Western Railway hub, not the MAHSR bullet station. Did you mean Mumbai BKC (M), or a corridor station like Boisar?',
          };
        }
        return {
          ...state,
          lastSpoken: `${nlu.unknownPlaces.join(', ')} is outside the 12-station Mumbai BKC to Sabarmati corridor. Please choose a corridor station.`,
        };
      }

      if (nlu.ambiguities.some((a) => a.type === 'date')) {
        return {
          ...state,
          lastSpoken:
            'Please specify a date within the available window: 28, 29, or 30 January (IST).',
        };
      }

      // 7. Apply extracted slots (multi-slot + corrections)
      const prevSlots = cloneSlots(state.slots);
      const nextSlots = cloneSlots(state.slots);
      const nextStatus: Partial<Record<keyof BookingSlots, SlotStatus>> = { ...state.slotStatus };
      let bookingAffectingChange = false;
      let coreSearchChange = false;

      if (nlu.slots.from && nlu.slots.from !== nextSlots.from) {
        nextSlots.from = nlu.slots.from;
        nextStatus.from = 'confirmed';
        bookingAffectingChange = true;
        coreSearchChange = true;
      }
      if (nlu.slots.to && nlu.slots.to !== nextSlots.to) {
        nextSlots.to = nlu.slots.to;
        nextStatus.to = 'confirmed';
        bookingAffectingChange = true;
        coreSearchChange = true;
      }
      if (nextSlots.from && nextSlots.to && nextSlots.from === nextSlots.to) {
        nextSlots.to = undefined;
        nextStatus.to = 'empty';
        return {
          ...state,
          slots: nextSlots,
          slotStatus: nextStatus,
          pendingQuestion: 'to',
          lastSpoken: 'Departure and destination cannot be the same station. Where are you travelling to?',
        };
      }
      if (nlu.slots.date && nlu.slots.date !== nextSlots.date) {
        nextSlots.date = nlu.slots.date;
        nextStatus.date = 'confirmed';
        bookingAffectingChange = true;
        coreSearchChange = true;
      }
      if (nlu.slots.party && nlu.slots.party !== nextSlots.party) {
        nextSlots.party = nlu.slots.party;
        nextStatus.party = 'confirmed';
        bookingAffectingChange = true;
        coreSearchChange = true;
      }
      if (nlu.slots.classId && nlu.slots.classId !== nextSlots.classId) {
        nextSlots.classId = nlu.slots.classId;
        nextStatus.classId = 'confirmed';
        bookingAffectingChange = true;
        coreSearchChange = true;
      }
      if (nlu.slots.mode && nlu.slots.mode !== nextSlots.mode) {
        nextSlots.mode = nlu.slots.mode;
        nextStatus.mode = 'confirmed';
        bookingAffectingChange = true;
        coreSearchChange = true;
      }
      if (nlu.slots.firstMile && nlu.slots.firstMile !== nextSlots.firstMile) {
        nextSlots.firstMile = nlu.slots.firstMile;
        nextStatus.firstMile = 'confirmed';
        bookingAffectingChange = true;
      }
      if (nlu.slots.lastMile && nlu.slots.lastMile !== nextSlots.lastMile) {
        nextSlots.lastMile = nlu.slots.lastMile;
        nextStatus.lastMile = 'confirmed';
        bookingAffectingChange = true;
      }
      if (nlu.slots.accessibility) {
        nextSlots.accessibility = { ...nextSlots.accessibility, ...nlu.slots.accessibility };
        bookingAffectingChange = true;
      }

      // Invalidate downstream option/seat/hold if core search slots changed
      let nextHoldId = state.holdId;
      let nextHoldExpiresAt = state.holdExpiresAt;
      if (coreSearchChange && (state.slots.selectedOptionId || state.holdId)) {
        nextSlots.selectedOptionId = undefined;
        nextSlots.selectedSeatsConfirmed = false;
        nextHoldId = undefined;
        nextHoldExpiresAt = undefined;
      }

      // 8. Option selection / pagination
      let nextOptionsPage = state.optionsPage;
      if (nlu.optionSelection) {
        if (nlu.optionSelection.moreOptions) {
          const nextPage = state.optionsPage + 1;
          if (nextPage * 3 < state.options.length) {
            nextOptionsPage = nextPage;
            return {
              ...state,
              optionsPage: nextOptionsPage,
              lastSpoken: formatOptionsPage(state.options, nextOptionsPage),
            };
          }
          return {
            ...state,
            lastSpoken: 'No more options. ' + formatOptionsPage(state.options, state.optionsPage),
          };
        }

        const resolved = resolveOptionSelection(state.options, nlu.optionSelection);
        if (resolved.error || !resolved.option) {
          return {
            ...state,
            lastSpoken: resolved.error || 'Could not match that option.',
          };
        }
        if (!resolved.option.bookable) {
          return {
            ...state,
            lastSpoken: `Option ${resolved.option.serviceIds.join(' + ')} is planning-only and cannot be booked. Please choose a bookable option or change your route.`,
          };
        }
        if (nextSlots.accessibility.stepFree && resolved.option.stepFreeOk === false) {
          return {
            ...state,
            lastSpoken: `Option ${resolved.option.serviceIds.join(' + ')} does not meet your step-free constraint. Please choose another option.`,
          };
        }
        nextSlots.selectedOptionId = resolved.option.id;
        nextSlots.selectedSeatsConfirmed = false;
        bookingAffectingChange = true;
      }

      // 9. Seat selection stage
      if (state.stage === 'seats' && nlu.seatAction) {
        if (nlu.seatAction === 'accept') {
          nextSlots.selectedSeatsConfirmed = true;
          bookingAffectingChange = true;
        } else if (nlu.seatAction === 'next') {
          return {
            ...state,
            lastSpoken: 'Checking next available seat block. Say accept seats when ready.',
          };
        }
      }

      if (nlu.expressBook) {
        return applyExpressSelectAll(
          state,
          action.demoToday || '2027-01-29',
          true,
          nextSlots,
          nextStatus,
          coreSearchChange
        );
      }

      const historyStack = [
        ...state.historyStack.slice(-15),
        { stage: state.stage, slots: prevSlots, pendingQuestion: state.pendingQuestion },
      ];

      const draftRevision = bookingAffectingChange ? state.draftRevision + 1 : state.draftRevision;
      const intermediate: VoiceBookingState = {
        ...state,
        slots: nextSlots,
        slotStatus: nextStatus,
        optionsPage: nextOptionsPage,
        holdId: nextHoldId,
        holdExpiresAt: nextHoldExpiresAt,
        pendingConfirmation: null,
        readyToBook: false,
        draftRevision,
        historyStack,
      };

      const stepInfo = computeNextStep(intermediate);
      return {
        ...intermediate,
        ...stepInfo,
      };
    }

    default:
      return state;
  }
}

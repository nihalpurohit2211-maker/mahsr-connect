import type {
  BookingStage,
  ClassId,
  GlobalIntent,
  MileMode,
  NavigateTarget,
  NluAmbiguity,
  NluResult,
  RailMode,
  StationCode,
  VoiceLang,
} from './types';

export const DEMO_WINDOW_DATES = ['2027-01-28', '2027-01-29', '2027-01-30'] as const;
export const DEFAULT_DEMO_TODAY = '2027-01-29';

export const STATION_NAMES: Record<StationCode, string> = {
  M: 'Mumbai BKC',
  THN: 'Thane',
  VIR: 'Virar',
  BSR: 'Boisar',
  VAP: 'Vapi',
  BLM: 'Bilimora',
  SRT: 'Surat',
  BRC: 'Bharuch',
  VDD: 'Vadodara',
  AND: 'Anand',
  ADI: 'Ahmedabad',
  SBR: 'Sabarmati',
};

const MMCT_ALIASES = [
  'mumbai central',
  'bombay central',
  'mmct',
  'मुंबई सेंट्रल',
  'મુંબઈ સેન્ટ્રલ',
];

const STATION_ALIASES: Array<{ code: StationCode; aliases: string[] }> = [
  {
    code: 'M',
    aliases: [
      'mumbai bkc',
      'bandra kurla complex',
      'bandra kurla',
      'bkc',
      'mumbai',
      'मुंबई बीकेसी',
      'बीकेसी',
      'मुंबई',
      'મુંબઈ બીકેસી',
      'બીકેસી',
      'મુંબઈ',
    ],
  },
  { code: 'THN', aliases: ['thane', 'ठाणे', 'थाणे', 'થાણે'] },
  { code: 'VIR', aliases: ['virar', 'विरार', 'વિરાર'] },
  { code: 'BSR', aliases: ['boisar', 'बोईसर', 'बोइसर', 'બોઈસર'] },
  { code: 'VAP', aliases: ['vapi', 'वापी', 'वापि', 'વાપી'] },
  { code: 'BLM', aliases: ['bilimora', 'बिलीमोरा', 'बिलिमोरा', 'બિલિમોરા'] },
  { code: 'SRT', aliases: ['surat', 'सूरत', 'सुरत', 'સુરત'] },
  { code: 'BRC', aliases: ['bharuch', 'भरूच', 'भरुच', 'ભરૂચ'] },
  { code: 'VDD', aliases: ['vadodara', 'baroda', 'वडोदरा', 'बड़ौदा', 'बडोदा', 'વડોદરા'] },
  { code: 'AND', aliases: ['anand', 'आनंद', 'आणंद', 'આણંદ'] },
  { code: 'ADI', aliases: ['ahmedabad', 'amdavad', 'अहमदाबाद', 'अमदावाद', 'અમદાવાદ'] },
  { code: 'SBR', aliases: ['sabarmati', 'साबरमती', 'સાબરમતી'] },
];

const UNKNOWN_PLACE_ALIASES: Array<{ label: string; aliases: string[] }> = [
  { label: 'Pune', aliases: ['pune', 'पुणे', 'પુણે'] },
  { label: 'Nashik', aliases: ['nashik', 'नाशिक', 'नासिक', 'નાશિક'] },
  { label: 'Delhi', aliases: ['delhi', 'new delhi', 'दिल्ली', 'દિલ્હી'] },
  { label: 'Rajkot', aliases: ['rajkot', 'राजकोट', 'રાજકોટ'] },
  { label: 'Gandhinagar', aliases: ['gandhinagar', 'गांधीनगर', 'ગાંધીનગર'] },
  { label: 'Nagpur', aliases: ['nagpur', 'नागपुर', 'नागपूर', 'નાગપુર'] },
  { label: 'Indore', aliases: ['indore', 'इंदौर', 'ઇન્દોર'] },
];

const NEGATIVE_PHRASES = [
  "don't confirm",
  'do not confirm',
  "don't book",
  'do not book',
  'not yet',
  'hold on',
  'no',
  'nope',
  'nah',
  'never',
  'wrong',
  'incorrect',
  'नहीं',
  'मत',
  'अभी नहीं',
  'नाही',
  'नको',
  'आत्ता नाही',
  'चुकीचे',
  'ના',
  'નહીં',
  'નહિ',
  'હમણાં નહીં',
  'ખોટું',
];

const AFFIRMATIVE_PHRASES = [
  'confirm booking',
  'book it',
  'go ahead',
  'yes',
  'yeah',
  'yep',
  'confirm',
  'confirmed',
  'correct',
  'right',
  'proceed',
  'ok',
  'okay',
  'हाँ',
  'हां',
  'जी',
  'सही',
  'पक्का',
  'कन्फर्म',
  'बुक करो',
  'हो',
  'होय',
  'बरोबर',
  'नक्की',
  'बुक करा',
  'હા',
  'બરાબર',
  'પાક્કું',
  'કન્ફર્મ',
  'બુક કરો',
];

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  couple: 2,
  solo: 1,
  एक: 1,
  दो: 2,
  तीन: 3,
  चार: 4,
  पांच: 5,
  पाँच: 5,
  छह: 6,
  दोन: 2,
  पाच: 5,
  सहा: 6,
  એક: 1,
  બે: 2,
  ત્રણ: 3,
  ચાર: 4,
  પાંચ: 5,
  છ: 6,
};

const ORDINAL_MAP: Array<{ ordinal: number; phrases: string[] }> = [
  {
    ordinal: 1,
    phrases: [
      'first',
      '1st',
      'option 1',
      'option one',
      'number 1',
      'number one',
      'पहला',
      'पहली',
      'पहिले',
      'पहिला',
      'पहेला',
      'पहेली',
      'પહેલો',
      'પહેલું',
      'પહેલી',
    ],
  },
  {
    ordinal: 2,
    phrases: [
      'second',
      '2nd',
      'option 2',
      'option two',
      'number 2',
      'number two',
      'दूसरा',
      'दूसरी',
      'दुसरे',
      'दुसरा',
      'બીજો',
      'બીજું',
      'બીજી',
    ],
  },
  {
    ordinal: 3,
    phrases: [
      'third',
      '3rd',
      'option 3',
      'option three',
      'number 3',
      'number three',
      'तीसरा',
      'तीसरी',
      'तिसरे',
      'तिसरा',
      'ત્રીજો',
      'ત્રીજું',
      'ત્રીજી',
    ],
  },
  {
    ordinal: 4,
    phrases: [
      'fourth',
      '4th',
      'option 4',
      'option four',
      'number 4',
      'number four',
      'चौथा',
      'चौथी',
      'चौथे',
      'ચોથો',
      'ચોથું',
      'ચોથી',
    ],
  },
  {
    ordinal: 5,
    phrases: [
      'fifth',
      '5th',
      'option 5',
      'option five',
      'number 5',
      'number five',
      'पांचवा',
      'पांचवां',
      'पाचवे',
      'पाचवा',
      'પાંચમો',
      'પાંચમું',
      'પાંચમી',
    ],
  },
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isAsciiPhrase(phrase: string): boolean {
  return /^[\x00-\x7F]+$/.test(phrase);
}

function findPhraseIndex(text: string, phrase: string): number {
  if (isAsciiPhrase(phrase)) {
    const rx = new RegExp(`(?<![a-z0-9])${escapeRegex(phrase)}(?![a-z0-9])`, 'i');
    const match = rx.exec(text);
    return match ? match.index : -1;
  }
  const rx = new RegExp(`(?:^|[\\s,.;:!?।॥"'()])${escapeRegex(phrase)}(?=$|[\\s,.;:!?।॥"'()])`);
  const match = rx.exec(text);
  if (!match) return -1;
  return match.index + (match[0].length - phrase.length);
}

function hasPhrase(text: string, phrase: string): boolean {
  return findPhraseIndex(text, phrase) >= 0;
}

function hasAnyPhrase(text: string, phrases: string[]): boolean {
  return phrases.some((p) => hasPhrase(text, p));
}

function addDaysIso(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

export interface ParseContext {
  lang?: VoiceLang;
  stage?: BookingStage;
  pendingQuestion?: string | null;
  demoToday?: string;
}

function detectGlobalIntent(text: string): GlobalIntent | undefined {
  if (hasAnyPhrase(text, ['repeat', 'say again', 'pardon', 'दोहराओ', 'पुन्हा सांगा', 'ફરીથી કહો'])) {
    return { intent: 'repeat', requiresConfirmation: false };
  }
  if (hasAnyPhrase(text, ['pause', 'pause listening', 'रुको', 'थांबा', 'રોકો'])) {
    return { intent: 'pause', requiresConfirmation: false };
  }
  if (hasAnyPhrase(text, ['resume', 'unpause', 'जारी रखो', 'पुढे चला', 'ચાલુ રાખો'])) {
    return { intent: 'resume', requiresConfirmation: false };
  }
  if (hasAnyPhrase(text, ['go back', 'previous step', 'back', 'पिछला', 'मागे जा', 'પાછળ જાઓ'])) {
    return { intent: 'go_back', requiresConfirmation: false };
  }
  if (hasAnyPhrase(text, ['stop listening', 'stop', 'exit', 'quit', 'बंद करो', 'थांबवा', 'બંધ કરો'])) {
    return { intent: 'stop', requiresConfirmation: false };
  }
  if (hasAnyPhrase(text, ['cancel', 'start over', 'abort', 'रद्द करो', 'रद्द करा', 'રદ કરો'])) {
    return { intent: 'cancel', requiresConfirmation: true };
  }
  if (hasAnyPhrase(text, ['help', 'what can i say', 'मदद', 'मदत', 'મદદ'])) {
    return { intent: 'help', requiresConfirmation: false };
  }

  if (hasAnyPhrase(text, ['read ticket', 'show ticket', 'my ticket'])) {
    return { intent: 'read_ticket', requiresConfirmation: false };
  }
  if (hasAnyPhrase(text, ['read notifications', 'notifications', 'alerts'])) {
    return { intent: 'read_notifications', requiresConfirmation: false };
  }
  if (hasAnyPhrase(text, ['platform', 'which coach', 'read platform', 'take me to coach'])) {
    return { intent: 'read_platform_coach', requiresConfirmation: false };
  }
  if (hasAnyPhrase(text, ['next instruction', 'next step'])) {
    return { intent: 'next_instruction', requiresConfirmation: false };
  }
  if (hasAnyPhrase(text, ['disruption', 'alternatives', 'delayed'])) {
    return { intent: 'disruption_alternatives', requiresConfirmation: false };
  }
  if (hasAnyPhrase(text, ['request assistance', 'need assistance', 'wheelchair assistance'])) {
    return { intent: 'request_assistance', requiresConfirmation: true };
  }
  if (hasAnyPhrase(text, ['order food', 'food order', 'order meal'])) {
    return { intent: 'food_order', requiresConfirmation: true };
  }
  if (hasAnyPhrase(text, ['complaint', 'file complaint', 'report issue'])) {
    return { intent: 'complaint_draft', requiresConfirmation: true };
  }

  if (hasAnyPhrase(text, ['hindi', 'हिन्दी', 'हिंदी'])) {
    return { intent: 'change_lang', lang: 'hi', requiresConfirmation: false };
  }
  if (hasAnyPhrase(text, ['marathi', 'मराठी'])) {
    return { intent: 'change_lang', lang: 'mr', requiresConfirmation: false };
  }
  if (hasAnyPhrase(text, ['gujarati', 'ગુજરાતી'])) {
    return { intent: 'change_lang', lang: 'gu', requiresConfirmation: false };
  }
  if (hasAnyPhrase(text, ['english', 'अंग्रेजी'])) {
    return { intent: 'change_lang', lang: 'en', requiresConfirmation: false };
  }

  const navTargets: Array<{ target: NavigateTarget; phrases: string[] }> = [
    { target: 'home', phrases: ['go home', 'open home', 'home page'] },
    { target: 'search', phrases: ['go to search', 'open search'] },
    { target: 'results', phrases: ['go to results', 'open results', 'show results'] },
    { target: 'my_trips', phrases: ['my trips', 'open my trips', 'go to my trips'] },
    { target: 'ticket', phrases: ['open ticket', 'go to ticket'] },
    { target: 'station', phrases: ['station map', 'open station', 'go to station'] },
    { target: 'services', phrases: ['open services', 'go to services'] },
    { target: 'settings', phrases: ['open settings', 'go to settings'] },
  ];
  for (const entry of navTargets) {
    if (hasAnyPhrase(text, entry.phrases)) {
      return { intent: 'navigate', target: entry.target, requiresConfirmation: false };
    }
  }

  if (hasAnyPhrase(text, ['start booking', 'book a train', 'new booking'])) {
    return { intent: 'start_booking', requiresConfirmation: false };
  }

  return undefined;
}

export function parseUtterance(raw: string, ctx: ParseContext = {}): NluResult {
  const lang: VoiceLang = ctx.lang ?? 'en';
  const demoToday = ctx.demoToday ?? DEFAULT_DEMO_TODAY;
  const normalized = raw.trim().toLowerCase().replace(/\s+/g, ' ');

  const slots: NluResult['slots'] = {};
  const unknownPlaces: string[] = [];
  const ambiguities: NluAmbiguity[] = [];

  // 1. Negative confirmation MUST be checked before affirmative
  let confirmation: NluResult['confirmation'] = 'none';
  if (hasAnyPhrase(normalized, NEGATIVE_PHRASES)) {
    confirmation = 'negative';
  } else if (hasAnyPhrase(normalized, AFFIRMATIVE_PHRASES)) {
    confirmation = 'affirmative';
  }

  // 2. MMCT vs M (Mumbai BKC) distinction
  let stationSearchText = normalized;
  for (const mmctAlias of MMCT_ALIASES) {
    if (hasPhrase(stationSearchText, mmctAlias)) {
      if (!unknownPlaces.includes('MMCT')) {
        unknownPlaces.push('MMCT');
        ambiguities.push({
          type: 'station',
          detail: 'MMCT_VS_BKC',
          choices: ['M'],
        });
      }
      // Strip matched MMCT alias so "mumbai" inside "mumbai central" is not matched as M (BKC)
      stationSearchText = stationSearchText.replace(
        new RegExp(escapeRegex(mmctAlias), 'gi'),
        ' '
      );
    }
  }

  // 3. Unknown places (never coerce to BSR)
  for (const place of UNKNOWN_PLACE_ALIASES) {
    if (hasAnyPhrase(stationSearchText, place.aliases)) {
      unknownPlaces.push(place.label);
    }
  }

  // 4. Corridor stations in order of appearance
  const foundStations: Array<{ code: StationCode; index: number; alias: string }> = [];
  for (const entry of STATION_ALIASES) {
    let bestIdx = -1;
    let bestAlias = '';
    for (const alias of entry.aliases) {
      const idx = findPhraseIndex(stationSearchText, alias);
      if (idx >= 0 && (bestIdx < 0 || idx < bestIdx)) {
        bestIdx = idx;
        bestAlias = alias;
      }
    }
    if (bestIdx >= 0) {
      foundStations.push({ code: entry.code, index: bestIdx, alias: bestAlias });
    }
  }
  foundStations.sort((a, b) => a.index - b.index);

  if (foundStations.length >= 2) {
    slots.from = foundStations[0].code;
    slots.to = foundStations[1].code;
  } else if (foundStations.length === 1) {
    const st = foundStations[0];
    const before = stationSearchText.slice(0, st.index).trim();
    const after = stationSearchText.slice(st.index + st.alias.length).trim();
    const isExplicitTo =
      /(?:^|\s)(?:to|towards|for|तक|के लिए|पर्यंत|સુધી)$/.test(before) ||
      /^(?:के लिए|तक|पर्यंत|સુધી)(?:\s|$)/.test(after);
    const isExplicitFrom =
      /(?:^|\s)(?:from)$/.test(before) || /^(?:से|पासून|થી)(?:\s|$)/.test(after);

    if (isExplicitTo) {
      slots.to = st.code;
    } else if (isExplicitFrom) {
      slots.from = st.code;
    } else if (ctx.pendingQuestion === 'to') {
      slots.to = st.code;
    } else if (ctx.pendingQuestion === 'from') {
      slots.from = st.code;
    } else if (unknownPlaces.length === 0) {
      // Single station without preposition when no unknown place: assign based on stage
      slots.from = st.code;
    }
  }

  // 5. Dates (anchored to demoToday, never silently inferred)
  const isoMatch = /\b(\d{4}-\d{2}-\d{2})\b/.exec(normalized);
  if (isoMatch) {
    if ((DEMO_WINDOW_DATES as readonly string[]).includes(isoMatch[1])) {
      slots.date = isoMatch[1];
    } else {
      ambiguities.push({ type: 'date', detail: 'outside_window', choices: [...DEMO_WINDOW_DATES] });
    }
  } else if (hasAnyPhrase(normalized, ['28', '28th', '28 jan', '28 january'])) {
    slots.date = '2027-01-28';
  } else if (hasAnyPhrase(normalized, ['29', '29th', '29 jan', '29 january'])) {
    slots.date = '2027-01-29';
  } else if (hasAnyPhrase(normalized, ['30', '30th', '30 jan', '30 january'])) {
    slots.date = '2027-01-30';
  } else if (hasAnyPhrase(normalized, ['today', 'आज', 'आजच', 'આજ', 'આજે'])) {
    slots.date = demoToday;
  } else if (hasAnyPhrase(normalized, ['tomorrow', 'उद्या', 'આવતીકાલે'])) {
    const tmrw = addDaysIso(demoToday, 1);
    if ((DEMO_WINDOW_DATES as readonly string[]).includes(tmrw)) {
      slots.date = tmrw;
    } else {
      ambiguities.push({ type: 'date', detail: 'outside_window', choices: [...DEMO_WINDOW_DATES] });
    }
  } else if (hasPhrase(normalized, 'कल')) {
    // Hindi "कल" is ambiguous (yesterday vs tomorrow)
    ambiguities.push({
      type: 'date',
      detail: 'ambiguous_kal',
      choices: [addDaysIso(demoToday, -1), addDaysIso(demoToday, 1)],
    });
  } else if (hasAnyPhrase(normalized, ['yesterday', '31', '31st', '27', '27th', 'next week'])) {
    ambiguities.push({ type: 'date', detail: 'outside_window', choices: [...DEMO_WINDOW_DATES] });
  }

  // 6. Party count (1..6)
  const digitParty = /(\d{1,2})\s*(?:passengers?|people|persons?|adults?|travell?ers?|tickets?|यात्री|लोग|प्रवासी|मुसाफिरો|મુસાફરો)/.exec(
    normalized
  );
  if (digitParty) {
    const n = parseInt(digitParty[1], 10);
    if (n >= 1 && n <= 6) slots.party = n;
  } else if (hasAnyPhrase(normalized, ['just me', 'only me', 'myself', 'solo', 'अकेला', 'एकटा', 'એકલો'])) {
    slots.party = 1;
  } else if (ctx.stage === 'party' || ctx.pendingQuestion === 'party') {
    const bareDigit = /\b([1-6])\b/.exec(normalized);
    if (bareDigit) {
      slots.party = parseInt(bareDigit[1], 10);
    } else {
      for (const [word, val] of Object.entries(NUMBER_WORDS)) {
        if (hasPhrase(normalized, word)) {
          slots.party = val;
          break;
        }
      }
    }
  } else {
    const forParty = /(?:for|party of|with)\s+(one|two|three|four|five|six|1|2|3|4|5|6)\b/.exec(
      normalized
    );
    if (forParty) {
      const tok = forParty[1];
      slots.party = NUMBER_WORDS[tok] ?? parseInt(tok, 10);
    }
  }

  // 7. Class (EC / CC)
  if (hasAnyPhrase(normalized, ['executive', 'first class', 'ec', 'एग्जीक्यूटिव'])) {
    slots.classId = 'EC' as ClassId;
  } else if (hasAnyPhrase(normalized, ['chair car', 'economy', 'cc', 'चेयर कार'])) {
    slots.classId = 'CC' as ClassId;
  }

  // 8. Rail mode
  if (hasAnyPhrase(normalized, ['bullet', 'high speed', 'mahsr', 'बुलेट'])) {
    slots.mode = 'bullet' as RailMode;
  } else if (hasAnyPhrase(normalized, ['local', 'regular', 'लोकल'])) {
    slots.mode = 'regular' as RailMode;
  } else if (hasAnyPhrase(normalized, ['both', 'any train', 'दोनों', 'दोन्ही', 'બંને'])) {
    slots.mode = 'all' as RailMode;
  }

  // 9. First/Last mile
  let mileMode: MileMode | undefined;
  if (hasAnyPhrase(normalized, ['cab', 'taxi', 'auto', 'rickshaw', 'टैक्सी', 'कैब'])) {
    mileMode = 'cab';
  } else if (hasAnyPhrase(normalized, ['bus', 'feeder', 'बस'])) {
    mileMode = 'bus';
  } else if (hasAnyPhrase(normalized, ['at station', 'station', 'already at station', 'walk'])) {
    mileMode = 'station';
  }
  if (mileMode) {
    if (hasAnyPhrase(normalized, ['last mile', 'onward', 'dropoff', 'drop off'])) {
      slots.lastMile = mileMode;
    } else if (hasAnyPhrase(normalized, ['first mile', 'pickup', 'pick up'])) {
      slots.firstMile = mileMode;
    } else if (
      ctx.stage === 'stops' ||
      ctx.pendingQuestion === 'firstMile' ||
      ctx.pendingQuestion === 'lastMile'
    ) {
      if (ctx.pendingQuestion === 'lastMile') slots.lastMile = mileMode;
      else slots.firstMile = mileMode;
    }
  }

  // 10. Accessibility preferences
  if (
    hasAnyPhrase(normalized, [
      'step free',
      'step-free',
      'wheelchair',
      'no stairs',
      'lift',
      'व्हीलचेयर',
      'लिफ्ट',
    ])
  ) {
    slots.accessibility = {
      stepFree: true,
      wheelchair: hasAnyPhrase(normalized, ['wheelchair', 'व्हीलचेयर']) || undefined,
    };
  }

  // 11. Option selection (ordinals 1-5, serviceId, cheapest/direct/convenient, more options)
  let optionSelection: NluResult['optionSelection'];
  if (hasAnyPhrase(normalized, ['more options', 'show more', 'next options', 'और दिखाओ', 'आणखी दाखवा', 'વધુ વિકલ્પો'])) {
    optionSelection = { moreOptions: true };
  } else {
    for (const entry of ORDINAL_MAP) {
      if (hasAnyPhrase(normalized, entry.phrases)) {
        optionSelection = { ...(optionSelection ?? {}), ordinal: entry.ordinal };
        break;
      }
    }
    if (!optionSelection?.ordinal && ctx.stage === 'options') {
      const bareOrd = /\b([1-5])\b/.exec(normalized);
      if (bareOrd) {
        optionSelection = { ordinal: parseInt(bareOrd[1], 10) };
      }
    }
    const serviceMatch = /\b([hrHR]\d{1,2})\b/.exec(normalized);
    if (serviceMatch) {
      optionSelection = { ...(optionSelection ?? {}), serviceId: serviceMatch[1].toUpperCase() };
    }
    if (hasAnyPhrase(normalized, ['cheapest', 'lowest', 'सस्ता', 'स्वस्त', 'સસ્તું'])) {
      optionSelection = { ...(optionSelection ?? {}), criteria: 'cheapest' };
    } else if (hasAnyPhrase(normalized, ['direct', 'nonstop', 'non-stop', 'सीधी', 'थेट', 'સીધી'])) {
      optionSelection = { ...(optionSelection ?? {}), criteria: 'direct' };
    } else if (
      hasAnyPhrase(normalized, [
        'convenient',
        'most convenient',
        'fastest',
        'best',
        'आरामदायक',
        'सुविधाजनक',
        'सोयीस्कर',
        'સગવડભર્યું',
      ])
    ) {
      optionSelection = { ...(optionSelection ?? {}), criteria: 'convenient' };
    }
  }

  // 12. Seat actions
  let seatAction: NluResult['seatAction'];
  if (ctx.stage === 'seats') {
    if (hasAnyPhrase(normalized, ['other seats', 'different seats', 'next seats', 'change seats'])) {
      seatAction = 'next';
    } else if (hasAnyPhrase(normalized, ['seat map', 'choose myself', 'manual'])) {
      seatAction = 'manual';
    } else if (confirmation === 'affirmative' || hasAnyPhrase(normalized, ['use these', 'suggested', 'accept'])) {
      seatAction = 'accept';
    }
  }

  // 13. Express select-all & book
  const expressBook = hasAnyPhrase(normalized, [
    'select all and book',
    'select all',
    'book all',
    'quick book',
    'express book',
    'auto book',
    'book everything',
    'book it all',
    'auto select',
    'complete booking',
    'finish booking',
    'सब चुनो',
    'सब बुक',
    'सगळे निवडा',
    'બધું પસંદ',
  ]);

  // 14. Correction marker
  const isCorrection = hasAnyPhrase(normalized, [
    'actually',
    'change',
    'make it',
    'instead',
    'बदलो',
    'बदला',
    'બદલો',
  ]);

  // 15. Global intent
  const globalIntent = detectGlobalIntent(normalized);

  const hasAnySignal =
    Object.keys(slots).length > 0 ||
    unknownPlaces.length > 0 ||
    ambiguities.length > 0 ||
    confirmation !== 'none' ||
    Boolean(optionSelection) ||
    Boolean(seatAction) ||
    Boolean(expressBook) ||
    Boolean(globalIntent);

  return {
    raw,
    normalized,
    lang,
    slots,
    unknownPlaces,
    ambiguities,
    confirmation,
    optionSelection,
    seatAction,
    expressBook,
    isCorrection,
    globalIntent,
    unsupportedCommand: !hasAnySignal && normalized.length > 0,
  };
}

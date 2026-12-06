# Voice + Accessibility Audit — MAHSR Connect

Scope: `client/src/pages/Guide.tsx`, `client/src/hooks/useDictation.ts`,
`client/src/context/AppContext.tsx`, `server.js` (`/api/guide`, rule engine, LLM fallback),
`client/src/components/A11yControls.tsx`, `client/src/components/SettingsModal.tsx`,
`client/src/i18n/translations.ts`, `client/src/pages/Settings.tsx`.
Method: static read of the files above plus call-site grep across `client/src` and `tests/`.
Read-only; no source modified. Line numbers refer to the current working tree.

---

## 1. Capability summary (what exists today)

- **Push-to-talk dictation only.** `useDictation` wraps Web Speech API, one utterance per click.
- **Read-aloud TTS only.** `AppContext.speak` speaks a supplied string; Guide exposes a per-prompt
  "Read aloud" button. No automatic speech on step change.
- **Step wizard + free-text chat.** `Guide.tsx` has an 8-step enum (`route → date → party → train →
  class → seats → stops → review`) and a text/dictation input that calls a rule-first `/api/guide`.
- **Server rule parser + optional LLM.** Deterministic English keyword parser, whitelist sanitizer,
  optional NVIDIA Nemotron call with rule fallback.
- **Basic a11y plumbing.** Skip link, route-change `h1` focus, `Ctrl/Cmd+K` search focus,
  `aria-pressed` toggles, `role="log" aria-live="polite"`, reduced-motion classes, persisted
  font-scale / step-free / reduced-motion prefs.
- **Text fallback everywhere.** Input remains usable when ASR/TTS/LLM is unavailable; errors tell
  the user to type.

This is a **voice-assisted form**, not a voice-first booking controller.

---

## 2. Recognition lifecycle

`client/src/hooks/useDictation.ts`

| Behaviour | Evidence | Result |
|---|---|---|
| Engine detection | L11–15 (`SpeechRecognition` / `webkitSpeechRecognition`) | Chrome/Edge/Safari only; no polyfill |
| One-shot mode | L57 `recognition.continuous = false` | Mic stops at first pause |
| Interim results on | L56 `interimResults = true` | But Guide never passes `onInterim` (Guide L270–273), so interim text is discarded |
| Alternatives | L58 `maxAlternatives = 1` | No n-best / disambiguation |
| Auto-restart | none; `onend` L102–108 just clears ref + status | **No auto-restart / continuous listening** |
| Error handling | L78–100: `not-allowed`, `no-speech`, `audio-capture`, `network`, `aborted` | Good messages, no retry/backoff, no permission pre-check |
| Start guard | L38 `if (recognitionRef.current) return` | Safe against double start, but no state to distinguish "ended" vs "starting" |
| Teardown | L120–129 `abort()` on unmount | Stops on unmount only; not on step change / route change within Guide |
| Final delivery | L65–76 appends `finalText` via `onFinal` | No dedupe of repeated finals; no auto-submit |
| No `onnomatch` / `onspeechend` / audio-level events | — | No barge-in, no VAD feedback |

Net: the user must click **Dictate → speak → wait → click Send** for every turn. This alone makes
hands-free booking impossible.

---

## 3. TTS lifecycle and TTS/mic echo prevention

`client/src/context/AppContext.tsx`

- `ttsSupported` L395; `speak` L672–693; `stopSpeaking` L660–670.
- `speak` cancels any current utterance (`speechSynthesis.cancel()` L678), sets `u.lang` from
  `LANG_LABELS[lang].speechLang` (L680), fixed `rate = 0.96` (L681), toggles `speaking`.
- `stopSpeaking` cancels and clears state L660–670. Cleanup cancels on provider unmount L695–705.
- **No queue** — each `speak` cancels the previous line.
- **No link to dictation**: `useDictation.start` does not cancel/pause TTS; `speak` does not abort
  recognition. A user can dictate while a prompt is being read, and the mic can capture the TTS
  output (echo). There is no ducking, no "mute mic while speaking", no barge-in.
- **No auto-speak**: Guide's `say()` (L275–277) only appends a chat message; it never calls
  `speak`. The server's `spoken` field is consumed only as fallback text in a few branches
  (L647, L657, L676, L686, L702, L729), never spoken aloud.
- **Language/voice mismatch**: TTS lang follows the app language (L680), but Guide prompts,
  messages, station labels and server responses are English-only (see §11). With `lang=hi`,
  English text is read with a Hindi voice (or a default voice if none is installed). No
  `getVoices()` availability check and no user feedback on voice failure (`onerror` only clears
  `speaking`, L684).
- **No speed/verbosity control**: rate is hard-coded; no per-user speech rate, no "read less".

---

## 4. Booking state machine / slot filling

There is **no formal deterministic slot-filling controller**. State is a set of independent
`useState` values plus a step enum.

- Steps: `STEPS` L27–36; `stepIndex` L316; transitions via `goTo` L475–479 and direct setters.
- `goTo` only guards `train` when `from === to` (L476); there is **no transition table** and no
  "required slots before review" check (review only validates at pay time, L512–520).
- Slots: `from/to/date/party/classId/pickup/dropoff/firstMile/lastMile/...` are separate states
  (L228–251). No single `slots` object, no `confirmed/asked` flags, no "which slot is pending".
- Parsing is **step-gated, not global**: `parseLocalAnswer` (L101–162) extracts everything on every
  utterance, but each `else if (step === ...)` branch consumes only the fields it cares about
  (L603–734). E.g. saying "for two people" at the train step sets nothing because the train branch
  only matches ordinals (L662–680).
- **No correction semantics**: there is no "actually make it three" / "change the date" handler;
  fields are only changed by revisiting a step or by a fresh utterance that happens to parse in the
  current step. `resetBookingAfterChange` (L318–325) resets downstream state but does not reset
  idempotency keys (see §10).
- **No confirmation readback** before advancing: route->train jumps as soon as `date && party`
  parse (L625–627). There is no "I heard Boisar to Ahmedabad on 29 Jan for 2 — correct?" gate.
- Server has no booking state: `/api/guide` returns `parsedFields` + text, not a next-slot/next-action
  contract (server L2009–2118). `Guide` never sends `history` or `tripId` (Guide L594), so even the
  LLM is stateless per turn.
- Multiple sources of truth for the same preference (step-free) and no shared booking draft model.

Verdict: **deterministic-ish wizard, not a slot-filling state machine**; no resumable draft, no
server-side session state, no slot-confirmation protocol.

---

## 5. Options, confirmation, negative confirmation

`Guide.tsx`

- **Option selection is ordinal keyword matching, not option-ID grounding.**
  - Trains: L663–671 regex `/first|1st|^1$|option one/` … `/fourth|4th|^4$|option four/`.
    Unanchored substrings (`first` in "twenty-first", `second` in "secondary"); only supports 1–4;
    no match to spoken service ID.
  - Dates: L105–114 (ISO plus `28/29/30` and "today"); "tomorrow" is **not** handled locally, while
    the server maps "tomorrow" to 30 Jan (server L1828) — client/server disagreement.
  - Party: digits with passenger words, or one–six/couple/just me (L134–153).
  - Class: `executive|first class|ec` / `chair car|economy|cc` (L155–159).
- **Seats** (L691–706): `/accept|yes|ok|use these|suggested/` requires `seatsComplete`; `/next|other|
  different/` bumps `seatRound`; `/map|choose myself|manual/` navigates to `/seat`. No specific seat
  by label/coach, no per-leg choice, no "no" branch.
- **Stops** (L707–723): only first-mile `cab/taxi`, `bus`, `station/already`, and
  `confirm/continue/next`. Last-mile mode, pickup/dropoff address text, and scheduled pickup cannot
  be set by voice — the user must type/select them.
- **Review** (L724–733): `/confirm|yes|book|pay/` only sets `confirmed = true`; it does **not** pay.
  The user must still click the Pay button (L1146–1148).
- **Negative confirmation is absent.** There is no global `no`, `cancel`, `stop`, `undo`, `go back`,
  `start over`, `repeat`, or `help` handler. `no` falls through to `spoken` or a generic fallback
  (e.g. L729–732). Pressing Back is mouse/keyboard only (L771–780). No "are you sure?" for
  destructive changes.
- **Loose substring matching is unsafe.** `yes` matches inside "yesterday"; `ok` matches inside
  "booking"; `book`/`pay` match inside other words. Review confirmation can be ticked by an
  unrelated utterance containing `yes` (L725).
- **Server follow-up ignored.** `/api/guide` returns `followup` and `followups` (server L2133–2134,
  L2187; client type L433–434), but Guide never reads `res.followup` — disambiguation such as
  "28 Jan has 0 H1 seats, check 29 Jan?" is lost.
- **Unknown places can be silently coerced.** For "Pune to Ahmedabad", the rule parser sets
  `unknownPlace` *and* guesses `from=BSR` (server L1862–1868, L2148–2150), while the client's
  `parseLocalAnswer` also produces `to=ADI` with implicit `from=BSR` (Guide L124–132). Guide's route
  branch ignores `spoken` (L603–635), so Pune becomes Boisar without warning.

---

## 6. Can a booking be completed hands-free?

**No.** Required manual interactions after voice input:

1. Click **Dictate**, then **Send** for every utterance (Guide L1202, L1213).
2. Pick train/class/date/party by clicking when ASR fails or ordinals are ambiguous (L860–958).
3. Type pickup/dropoff addresses; choose first/last mile; optionally schedule pickup (L1018–1084).
4. Tick the confirmation checkbox or say "yes" (L1134–1144), then **click Pay** (L1146).
5. TTS prompts are never auto-read (L275–277, L798–806), so a blind user must find and press
   "Read aloud" at each step.

There is no wake word, no continuous session, no "book it" end-to-end command, and no post-payment
voice status. Payment always requires a pointer/tab action.

---

## 7. Global command support

- **Keyboard:** only `Ctrl/Cmd+K` focuses `#search-from` (`App.tsx` L167–176). There is no command
  palette, no skip-to-guide, no global mic shortcut, no `Esc`-to-stop outside modals.
- **Voice:** no global command router. Utterances are only meaningful inside Guide's form and
  Support's complaint box. The navbar "Voice guide" button is **output only** — it reads a page
  summary (`App.tsx` L233–251; `Navbar.tsx` L133–150) or navigates to `/guide` when TTS is missing.
- Guide itself has no "cancel/help/repeat/slower/change language" intents. Server supports
  `repeat`, platform, seat, "how do I get there" only when a `tripId` exists (server L2136–2147); in
  booking mode those are unreachable.
- Search has a text-only "Ask in plain words" box (Search L241–265, L711–734) but no dictation and
  no `speak` of the reply.

---

## 8. Text fallback

- Guide input + Send are always present and remain enabled except while `busy`/`paying`
  (L1195–1205).
- ASR unsupported/denied: explicit "type instead" messages (useDictation L20–22, L40–43, L80–98;
  Guide L1215–1217).
- TTS unsupported: "Speech playback is unavailable… the text prompt stays visible"
  (Guide L806; `ttsSupported` gating L802).
- `/api/guide` failure: Guide catches and continues with `parseLocalAnswer` + `provider='local'`
  (L591–601), and shows "Built-in rules are still guiding" (L1222–1226).
- Search inline plan catches errors with a visible message (Search L260–264).
- Good. Text is a real fallback, not a stub.

---

## 9. Language support

`client/src/i18n/translations.ts`

- Four UI languages: `en`, `hi`, `mr`, `gu` (L1–8); `speechLang` maps to `en-IN/hi-IN/mr-IN/gu-IN`.
- `lang` is persisted in **sessionStorage** (`AppContext` L148–158, L296–303) — resets per tab/profile.
- Recognition lang is derived per page (Guide L270–273; Support L100–101).
- **But the voice/booking surface is English-only:**
  - No `guide.*` keys in `TRANSLATIONS`; Guide strings are hard-coded English (L260, L292–310,
    L603–734, L746–1232).
  - Server parser only matches English tokens/words (`server.js` L1817–1925); no Devanagari,
    Gujarati script, transliteration, or Hindi/Marathi/Gujarati number words.
  - Server `spoken` responses are English templates (L2137–2185).
  - `document.documentElement.lang` is set to the UI lang (`App.tsx` L152–154), but Guide content is
    English — screen readers may use the wrong pronunciation voice.
  - TTS `u.lang` follows UI lang while text is English (AppContext L680) — mispronunciation.
- LLM path can in principle answer multilingual text, but it is optional, server-side only, and
  still returns English-structured JSON; `parsedFields` sanitizer is language-agnostic but the
  system prompt is English (server L1951–1962).
- No per-language voice availability check; no fallback when `hi-IN`/`mr-IN`/`gu-IN` voice is absent.

---

## 10. Stale / duplicate handling

- Client concurrency guard is `busy` React state (`Guide` L254, L587, L735). Because state updates
  are async, two submits in the same tick can both pass; no request AbortController, no sequence
  token, no dedupe of identical consecutive utterances.
- `handleAnswer` captures `step` at call time (L585+). Option buttons are **not** disabled while
  `busy` (only the input/send are, L1200–1202), so a user can change step mid-request; the response
  is then applied using the stale `step` closure (e.g. L603–734).
- Dictation appends every final transcript with no dedupe (Guide L272; useDictation L65–76). Re-clicking
  Dictate after a pause appends to the previous answer rather than starting a new one; no "replace"
  or undo.
- **Idempotency-key staleness (concrete bug):** `holdKeyRef`/`bookKeyRef` are created once per page
  mount and only rotated on a conflict/expired error (`Guide` L267–268, L575–578). They are **not**
  rotated when route/date/party/seats change (`resetBookingAfterChange` L318–325). Server hold
  idempotency looks up only `(idempotencyKey, ownerSession)` and returns the existing hold
  regardless of seats/date/journey (`server.js` L1114–1128); book idempotency returns an existing
  booking by key alone (L1238). So after editing a booking and retrying within the 10-minute hold
  TTL, the client can replay the **old** hold/booking instead of the edited one. Duplicate creation
  is prevented, but stale-booking reuse is not.
- Seat search caching: `searchKeyRef` (L266, L346–348) suppresses refetch for the same key; it is
  only cleared on the "Change route" button (L906), not by `resetBookingAfterChange`.
- No stale-response cancellation on unmount for `/api/guide` (only search/seats effects use
  `cancelled`, L349–374, L378–444).

---

## 11. Accessibility profile fields and hard constraints

`A11yState` (`AppContext` L84–88): `fontScale: normal|large|xl`, `stepFree: boolean`,
`reducedMotion: boolean`. Persisted in `localStorage` under `mahsr_a11y`, applied to `<html>`
(L355–368).

Settings adds:

- `NotificationPrefs.stepFree` (SettingsModal L11, L186–191) — informational only.
- `JourneyPrefs.stepFreeByDefault` (L18, L217–222) — **stored but never read**. Search initializes
  its own `stepFree` to `false` (Search L118), not from this preference. HelpMePlan also has an
  independent `stepFree` (HelpMePlan L40).
- Font scale is exposed only via Settings' cycle button (L157–160); no navbar quick control
  (`A11yControls` comment L3–5).
- `stepFree` global toggle: `A11yControls` L7–37; used by `StationBoarding` initial state
  (L105–108) and its Dijkstra route (L164–165, L422). **Guide ignores `a11y.stepFree` entirely** —
  no accessible filtering, no readback, no constraint on chosen train/coach/seat.
- No profile fields for: wheelchair vs walking aid, assistance needed at station, hearing/audio
  preference, screen-reader verbosity, high contrast, color-blind mode, dyslexia-friendly text,
  motor/one-handed mode, preferred coach near lift, avoid escalators, extra boarding time.
- No "hard constraint" concept: preferences never *block* an inaccessible option or trigger a
  warning during booking, and they are **not attached to the hold/booking payload** (Guide payNow
  L525–558 sends seats/passengers/mileage only). Accessibility needs are not persisted server-side
  or shared with staff/help desk.

Only real hard constraint in the codebase: station-map routing respects `stepFree`/`liftClosed`
(`StationBoarding` L33–53, L164–165, L309–314; `MyTrip` L42–53). Booking does not.

---

## 12. Reduced motion

- Global: `index.css` L2641–2666 honors `prefers-reduced-motion` and `html.reduce-motion *`
  (0.01ms animations/transitions, scroll-behavior auto).
- Guide-specific: `guided.css` L494–499 disables train/progress transitions.
- Toggle: Settings "Reduce motion" (SettingsModal L151–160) → `setReducedMotion` (AppContext
  L390–392) → `html.reduce-motion` (L363).
- Good coverage. Gap: no reduced-motion effect on the *voice* experience (e.g. no "calm/quiet"
  speech mode), and no reduced-transcript mode; but visual motion handling is solid.

---

## 13. Keyboard / focus patterns

Positive:

- Skip link `App.tsx` L255–257.
- Route change focuses first `h1` (or `main`) with `tabindex=-1` (L197–211).
- Global `Ctrl/Cmd+K` search focus (L167–176).
- `index.css` L79, L163–168, L2241–2255 define `:focus-visible` rings for controls.
- Guide progress uses `aria-current="step"` (L788), options use `aria-pressed` (L864, L886, L917,
  L952, L1211), chat is `role="log" aria-live="polite"` (L1177), prompts are `role="status"` (L797).

Gaps:

- **No focus move on step change.** Guide unmounts the focused option button when a step advances;
  focus falls to `<body>`. App's focus effect only fires on `pathname`/`search` change (L197–211),
  and Guide stays on `/guide`. Keyboard/screen-reader users lose their place at every step.
- **No focus trap or focus restore in SettingsModal.** `Escape` closes and it focuses the dialog
  once (L278–294), but Tab can escape the dialog and focus is not returned to the opener
  (L298–321). `Review.tsx` L243–299 shows the correct pattern (trap + restore) that Settings lacks.
- No keyboard shortcut to start/stop dictation; no `Esc` to stop dictation; no shortcut to
  Send/Read aloud. Dictation button is mouse/Enter only.
- Interim transcript is not rendered anywhere (Guide passes no `onInterim`, L270–273), so there is
  no live visual feedback while speaking and no `aria-live` interim region.
- `A11yControls` step-free button has good labels (L17–18) but the "Step-Free" text is a fixed
  English label; it is not translated.
- `lang` attribute mismatch (document lang = hi/mr/gu, content = English) hurts screen-reader
  pronunciation (§9).
- Modal backdrop closes on `mousedown` (L299), which can dismiss on accidental click/drag; not
  keyboard-specific but a motor-accessibility annoyance.

---

## 14. Server `/api/guide` and LLM fallback

`server.js`

- Rule parser `parseGuideQuery` L1817–1926: English keywords; stations L1836–1857; dates
  L1823–1832; party L1885–1902; class L1904–1909; budget L1911–1913; sort L1915–1918; step-free
  L1920–1923; unknown-place list L1872–1878.
- `guideAnswer` L2120–2187: trip Q&A (platform/route/seat/repeat) or search summary; returns
  `{ spoken, followups, followup, parsedFields }`.
- Endpoint L2009–2118:
  - Rule result always computed first (L2023–2031).
  - LLM only if `NVIDIA_API_KEY` present, not disabled, `query` non-empty, and no `intent`
    (L2033–2037).
  - 9s timeout, one downgrade retry to `reasoning_effort: none` if truncated (L2052–2089).
  - Strict JSON parse with fence stripping + brace slicing (L1988–2007).
  - Falls back to rules on: missing key/disabled, non-2xx, timeout, parse failure, missing
    `spoken`, or exception (L2039–2041, L2072, L2093–2095, L2112–2114).
- Guardrail `sanitizeParsedFields` L1965–1986 whitelists stations, dates-in-window, mode, party
  1–6, class, finite positive budget, sort, boolean step-free. LLM values are merged **after** rule
  values (`{ ...ruleResult.parsedFields, ...sanitized }`, L2102), so the LLM can override rules —
  acceptable given sanitization, but no semantic conflict check (e.g. from === to).
- **Gaps for a booking controller:**
  - No booking action intents (`book`, `hold`, `pay`, `cancel`, `change seat`, `go back`,
    `start over`, `confirm`), no slot contract, no next-question contract.
  - Client never sends `history`/`tripId` from Guide (Guide L594), so no multi-turn context.
  - `followup` is not consumed by Guide (only Search displays it).
  - No confidence/ambiguity score; no "did you mean X or Y" for similar stations.
  - No idempotency or rate limiting on `/api/guide`.
  - English-only rules and prompts; no locale parameter on the request (client `GuideRequest` has
    no `lang`, types L423–429).
- Existing tests only cover platform/seat/repeat and basic parsing (tests/server.test.js L78–79;
  booking.test.js L85–91; phase1.test.js L171–183; platform-change.test.js L50–54). No tests for
  Guide's client state machine, ASR lifecycle, TTS, or a11y.

---

## 15. Gap list vs a robust voice-first booking controller

Prioritized. "Robust controller" means: continuous listening with barge-in, deterministic slot
state with confirmations and corrections, negative confirmation, one-shot "book it", global
commands, multilingual end-to-end, and hard accessibility constraints.

### P0 — blocks hands-free use

1. **No continuous/auto-restart recognition.** `continuous=false`, no `onend` restart
   (useDictation L57, L102–108). Every turn needs a click. → Add continuous mode + restart with
   backoff, or VAD-driven session with explicit on/off.
2. **No automatic TTS.** `say()` only logs (Guide L275–277); "Read aloud" is manual (L798–806).
   Blind users cannot hear step prompts/confirmations hands-free. → Speak every guide turn and
   confirmation; add verbosity/repeat controls.
3. **No TTS/ASR echo prevention.** `speak` and `start` are independent (AppContext L672–693;
   useDictation L37–118). Mic can capture TTS. → Abort/pause recognition during speech, resume
   after `onend`; or half-duplex state machine.
4. **Booking cannot be completed by voice.** Payment and several fields require clicks/typing
   (Guide L1018–1084, L1134–1148). → Voice-address capture, last-mile/schedule intents, one-shot
   "confirm and pay".
5. **No negative confirmation / cancel / undo.** No `no`, `cancel`, `stop`, `start over`
   anywhere (Guide L691–733). → Global intent router with confirmation and rollback.
6. **No confirmation readback before side effects.** Route→train jumps without "I heard … correct?"
   (L625–627); review only ticks a box. → Explicit slot confirmation + summary readback.

### P1 — correctness and safety

7. **No deterministic slot-filling state machine.** Independent `useState` values, step-gated
   parsing, no transition table, no required-slot validation (Guide L228–251, L475–479, L603–734).
   → Single draft reducer with `slot`, `value`, `status (unknown|proposed|confirmed)`,
   `pendingQuestion`, and allowed transitions.
8. **No correction handling.** "Actually …, change …" is unparsed; fields only change by revisiting
   a step. → Support "change <slot> to <value>" at any step.
9. **Unsafe substring intent matching.** `yes` in "yesterday", `ok` in "booking", unanchored
   ordinals (L663–671, L693, L725). → Tokenized/anchored matching + confidence + clarify.
10. **Server `followup` ignored** (Guide L591–601 vs server L2133, L2187). → Render/speak
    disambiguation, e.g. 28 Jan H1 full → offer 29/30 Jan.
11. **Unknown place silently coerced to Boisar** (server L1862–1868 + Guide L603–635). → Prefer
    `unknownPlace` over guessed fields; ask for clarification.
12. **No conversation context to server.** Guide never sends `history`/`tripId` (L594) though the
    API supports it (types L423–429; server L2046–2051). → Send rolling history + active draft.
13. **Stale idempotency keys reuse old hold/booking** across edits (Guide L267–268, L318–325,
    L575–578; server L1114–1128, L1238). → Rotate keys on any booking-affecting change, key by
    draft revision/content hash.
14. **In-flight response applied to a changed step** (no abort/sequence token; option buttons not
    disabled while `busy`, L1200–1202). → AbortController + request sequence + disable transitions
    or queue.
15. **No dedupe of repeated final transcripts** (useDictation L65–76; Guide L272). → Track last
    final + timestamp; replace/confirm rather than append blindly.

### P2 — language and accessibility profile

16. **Voice/booking surface is English-only.** No `guide.*` i18n keys (translations L10–362),
    English-only server parser (L1817–1925), English TTS templates. Recognition language changes
    but NLU/UI/TTS text do not. → Localize prompts, add multilingual intents/numbers/station
    aliases, pass `lang` to `/api/guide`.
17. **`document.lang` vs content mismatch** for screen readers (App L152–154 with English Guide).
    → Mark English content `lang="en"` or actually translate.
18. **TTS voice availability unchecked; English text with hi/mr/gu voice** (AppContext L680).
    → `getVoices()` selection, availability fallback, user-visible warning.
19. **`stepFree` is a loose preference, not a hard constraint** (AppContext L84–88, L382–388;
    A11yControls L7–37; Guide ignores it). `journeyPrefs.stepFreeByDefault` is dead config
    (SettingsModal L217–222; Search L118). → One a11y profile consumed by Search/Guide/Booking,
    with enforced "no stairs / lift required" constraints and explicit "no route" handling.
20. **Accessibility needs not persisted or sent with booking** (Guide payNow L525–558). → Attach
    assistance/step-free/seat-preference to hold/book; surface to staff.
21. **Missing profile fields** (wheelchair/assistance/hearing/contrast/motor/verbosity), no
    "extra time", no "prefer coach near lift". → Extend `A11yState` + Settings.
22. **Font-scale only in Settings** (SettingsModal L157–160); navbar only step-free
    (A11yControls L3–5). → Add quick text-size control or expose in navbar.
23. **No per-language voice or speech-rate preference** (AppContext L681 fixed 0.96).

### P3 — keyboard/focus/global commands

24. **Focus lost on every Guide step change** (no focus effect; App focuses only on path change,
    L197–211). → Move focus to new step heading / announce step.
25. **SettingsModal lacks focus trap and restore** (L278–321), unlike Review (L243–299). → Trap
    Tab, restore opener.
26. **No global command layer.** Only `Ctrl/Cmd+K` (App L167–176); navbar "voice" is TTS output
    only (L233–251). → Command palette + global voice intents (help/cancel/repeat/navigate/
    language), wake/PTT shortcut, `Esc` to stop dictation/TTS.
27. **No dictation keyboard shortcut, no interim transcript, no `Esc` stop** (Guide L1207–1214).
    → Shortcut, live interim `aria-live`, stop key.
28. **Inline plan is text-only with no dictation/TTS** (Search L241–265, L711–734). → Reuse
    dictation/speak there or route to Guide.
29. **`role="log"` lacks `aria-atomic`/message focus** (Guide L1177); `say()` messages may be
    announced but the active prompt is not linked to an input `aria-describedby`. → Add
    `aria-describedby`, `aria-atomic`, and a "new message" announcement strategy.
30. **No tests** for voice/a11y/state machine (tests only cover server text responses).

---

## 16. File index (evidence)

- `client/src/hooks/useDictation.ts` — ASR lifecycle (L11–129).
- `client/src/pages/Guide.tsx` — wizard, parser, handlers, UI (L27–36, L101–162, L228–314,
  L475–583, L585–736, L746–1232).
- `client/src/context/AppContext.tsx` — TTS, lang, a11y state (L84–125, L295–303, L352–392,
  L395–398, L660–705).
- `client/src/components/A11yControls.tsx` — step-free toggle (L7–37).
- `client/src/components/SettingsModal.tsx` — a11y/notification/journey prefs, modal focus
  (L7–37, L70–269, L271–324).
- `client/src/pages/Settings.tsx` — Settings page wrapper (L1–18).
- `client/src/i18n/translations.ts` — languages + dictionary (L1–8, L10–362, L391–404).
- `client/src/pages/Search.tsx` — inline plan (text only), step-free default (L118, L241–265,
  L711–734).
- `client/src/pages/Support.tsx` — second dictation consumer (L100–108).
- `client/src/App.tsx` — global shortcut, skip link, route focus, voice navbar handler (L152–176,
  L197–211, L233–251, L255–257).
- `client/src/components/Navbar.tsx` — voice/output button (L133–150).
- `server.js` — parser, endpoint, LLM fallback, hold/book idempotency (L1114–1128, L1238,
  L1817–1926, L1965–1986, L2009–2118, L2120–2187).
- `tests/server.test.js` L78–79; `tests/booking.test.js` L85–91; `tests/phase1.test.js` L171–183;
  `tests/platform-change.test.js` L50–54 — existing guide coverage (text-only).

---

## 17. Bottom line

The app has a solid *text-first* booking wizard with graceful degradation, a rule-first server
with sanitized LLM augmentation, and respectable visual accessibility (skip link, focus rings,
reduced motion, live log). It does **not** meet a voice-first bar: listening is one-shot, prompts
are not auto-spoken, mic and TTS are not coordinated, there is no deterministic slot state or
confirmation/correction protocol, negative commands are unhandled, payment is click-only, the
voice surface is English-only, and accessibility preferences (notably step-free) are not enforced
as constraints on the booking path.

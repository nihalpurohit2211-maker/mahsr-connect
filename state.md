# MAHSR Connect — project state
Updated 4 December 2026. Round-zero ideation. No implementation or operator integration has been verified. Update this same document after each project discussion. Keep settled direction, proposals, and open decisions distinguishable.

## Goal and submission
Build a usable passenger product for NavUtkarsh × Leo Hackathon PS1. Submit a working product plus PPT. A walkthrough video is wanted later. The team intends to hand one consolidated prompt to an overnight coding session once the design is settled. The hackathon brief (pp. 2–4) covers the high-speed passenger journey from planning to arrival, permits sample operations data, and asks for comparison with existing systems. Include a working core flow, differentiation, feasibility and measurable passenger benefit in the PPT.

## Agreed direction
- Keep conventional origin, destination and date search immediately usable. Add speech and text to that same form. The assistant elicits missing preferences through short, editable choices. A chat thread is unnecessary.
- Support terse mixed-language input such as “वसई to Banaras in January.” Preserve unknowns, confirm ambiguous places or dates, and let people browse a month. A wedding is an illustration, never an assumed reason to travel.
- Let people prioritize money, time or energy. Energy means passenger effort such as carrying luggage across stations, walking, early transfers and interrupted sleep. Ask what matters to the particular traveller. Confirmed seats for the whole party can be a separate requirement.
- Support flexible dates, staying with relatives, wide detours, nearby stations, buses and onward connections. Group options by journey type and show actual cost ranges derived from available itineraries. Include a flight comparison when supported. Identify the high-speed leg and what can actually be booked.
- Budget can be a target or an explicit ceiling. Show worthwhile exceptions to a target with the exact extra cost and benefit. Respect ceilings, access needs, deadlines and group seat requirements.
- Connect trip search, comparison, booking, QR pass, station navigation, platform/coach/seat guidance, Journey Mode, live status and destination or onward connection alerts. Make the train-to-seat animation central and reusable at boarding.

## Proposed interaction and decision logic
1. Offer up to five compact controls as needed: dates/deadline, party size, main priority, budget and flexibility. Keep optional controls skippable. Only interrupt voice input after a phrase ends. Ask about staying with family or moving dates when the answer unlocks a materially different trip.
2. Use language interpretation for filling fields. Use a timetable-based routing engine for candidates, inventory for seats, and ranking logic for ordering. Let the passenger inspect and edit the same trip brief in both input modes.
3. Search valid connections with transfer buffers and overnight dates. Widen progressively within the traveller’s permissions. Keep a slower option if it saves money or effort. Distinguish estimated, missing and known charges and show party total versus per-person fare.
4. Explain each alternative in one sentence. Let a traveller tap one concession and see the changed itinerary. Offer an explanation when no full itinerary is feasible.
5. Book from the selected itinerary. Use shared inventory, time-limited seat holds, recheck at confirmation, adjacent-seat suggestions and clearly marked per-leg booking status. Keep a usable offline trip pass.
6. Use the booked service, train formation, orientation, stopping marker and platform layout to map coach to boarding zone and door. Use coach layout to map seat to row. GPS is a possible input for approaching the station. A signed zone, map selection or location QR can anchor indoor guidance. If formation or stopping data is missing, show coach and platform with zone unconfirmed. Sample numbers such as S9/81 are illustrative.
7. Animate route → train → coach → seat. At the station replay it from the passenger’s entrance or zone. Include a direct seat-map shortcut and reduced-motion behaviour. A platform change must recalculate boarding position, directions and time remaining.
8. Link amenities to the route and boarding buffer. During travel, update ETAs and threatened connections. At arrival show the correct next leg, exit or pickup point.

## Candidate acceptance scenarios for the overnight build
- A short Hindi/English request opens an editable form. Searching January alone never quietly fixes the departure day.
- Raising party size removes routes without enough seats on every required leg. Accepting an overnight family stop unlocks a previously excluded itinerary.
- A ₹1,000 target can show a ₹1,200 route with a concrete gain. A strict ₹1,000 ceiling excludes it. Compare the same passenger count and cost basis.
- Booking a seat in one session changes availability in another. A group booking cannot partially succeed without the traveller’s informed choice.
- A simulated platform or formation change moves the coach zone in both trip pass and station view. Unknown coach placement is visibly unconfirmed.
- A delayed incoming leg changes the available transfer time. Show alternatives and which existing bookings remain valid; do not silently rebook.
- A judge can vary one condition or select a repeatable scenario seed. Measure time and accuracy locating a coach in a short usability test. No results claimed yet.

## Open decisions
Choose the initial high-speed corridor dataset, connecting services and direct booking boundaries; decide whether flight comparisons ship in round zero; define supported languages and station layouts; agree on a feasible animation and boarding-zone data source. Label planned capabilities and simulated data in the product and PPT. Later deliverables are the overnight build prompt, the PPT and a walkthrough video. No video requested now.

## Additional passenger features under consideration
These are proposals, not committed scope. Prioritize the first two for round zero.
1. **Leave-by time.** Work backward from the boarding cutoff, coach location, station entrance, security allowance and feeder timetable. Show the last workable bus and one earlier alternative. Explain estimates. Test a station entrance change that makes the originally recommended bus too late.
2. **Seat availability by segment.** A seat can be occupied for only part of a train’s run. If no single seat spans the trip, offer a confirmed journey with one explicit seat change at an intermediate stop where the operator permits it. Confirm both reservations together, avoid overlapping assignments, and penalize the move under effort. Use sample inventory and rules. Prompt the passenger before the change.
3. **Book for someone else.** Separate the person paying from the passenger. Offer a simplified passenger view in their chosen language with the current instruction, coach and seat, plus an offline copy. Test a platform change reaching the traveller’s connected view.
4. **Journey change preview.** Before switching to an alternative, show which legs can be kept, the extra amount payable now, any expected refund and its status, and which outside bookings need passenger action. Use explicit sample fare rules.
5. **Arrival pickup handoff.** With the traveller’s permission, generate a revocable, time-limited view with the expected arrival and agreed exit for the person collecting them. Exclude the ticket QR, fare and seat. Distinguish predicted arrival from passenger-confirmed arrival.

## Passenger dashboard and UI direction
First desktop and phone boarding concept produced. Proposed main navigation: My trip, Search, Tickets. My trip changes with the active journey. With no booking, open on a corridor map and conventional search sheet. Draw comparison routes on selection with transfer stops and door-to-door legs. Before departure show device position (with permission), next feeder and station entrance. Inside use a mapped gate or scanned marker; keep a visible location source. Show a station cutaway with a switchable floor plan, accessible path, time to board and a boarding zone tied to the train formation. Selecting the coach opens a train side view and selectable seat layout. On board, use corridor progress, train feed timestamp, next stop and destination ETA. At arrival, switch to exit and pickup guidance. Keep a persistent ticket control. Use a bottom sheet on mobile and map with trip panel on desktop. Support reduced motion and manual location. Generated artwork is concept art; production routes and seat locations must use structured data. Suggested first interactive slice: change the platform and open the rearranged coach, then locate the same booked seat.

## Webpage visual concepts
Six desktop concepts produced for journey search, route comparison, coach and seat selection, directions to the departure station, on-board progress and destination pickup. Use the earlier Zone D concept between station arrival and boarding. Illustrative fares, place labels, geometry and dates need a single shared itinerary in implementation. In particular the feeder mockup shows a different date and destination. Use one shared navigation and logo component throughout.

## Build handoff and confirmed decisions
The overnight handoff is mahsr-build-kit.zip. Its PRD, design guide, phased checks, original brief, seven visual references, editable boarding-screen HTML/CSS/SVG, icon set and canonical sample scenario travel together. Use PROMPT.md to start the coding session. No application build or live operator integration is claimed by this handoff.
- Three entry points: Find a train for decisive users, Help me plan for uncertain users, My Trip for the selected or booked journey. A booked passenger gets a single next action and ticket. Voice guide works across the same screens, with contextual follow-ups, typed input, accessible forms and screen-reader navigation.
- Start search with Bullet only, Regular rail only or Both. Use real filtering against explicitly simulated timetables and inventory. Regular rail is a supplemental planner mode. Provide an adapter for a future authorized rail provider. No IRCTC key or operator data available.
- Default to a fresh local web app unless the executing session finds an existing repository. Device GPS is optional and permission-based. Use real map tiles where available and local schematics offline. No paid services in default build; Google embedded Street View is disabled without explicit later setup. A chatbot credential is optional and belongs only in the server environment. No key requested in chat.
- Prioritize faithful working responsive UI with real controls and clean small icons. Use rights-cleared location photos when verified. Station formation and geometry are demo inputs. Cinematic animation and walkthrough video remain deferred.
- Core build estimate 6h–9h40m; optional depth 50–120m more. Verify all seven PS1 feature groups and the nine-step flow. Keep timestamped build logs, gate evidence and morning status. On failure diagnose, fall back, continue and revisit.
The kit also includes a working read-only search design reference. Its three filters run against the sample timetable, including mixed-service transfers.

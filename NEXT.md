# MAHSR Connect — next actions

Resume point: core P0 complete and verified end-to-end via UI (direct + group journeys), all 5 test files pass, check:type + build clean, responsive clean at 1440/390/320, keyboard-only path works. Committed at f8aae7d (ahead of origin by 2). Remaining: polish items + commit/push.

Remaining (in priority order):
1. Commit all changes (see git status below). Push to origin only if authorized.
2. Demo controls drawer: fixed clock, delay, platform change, reverse formation, close lift, advance to boarding/arrival, reset sample — demo mode only, labelled "Demo controls".
3. Soft-budget exception UI (T14): search returns both ₹980 (transfer) and ₹1,200 (direct); add a "worthwhile exception" callout showing exact extra cost and gain.
4. Connecting journey booking (per-leg seat selection) OR keep marked planning-only with reason (acceptable per GOAL).
5. Human screen-reader trial = NOT RUN (record if performed).

Git state (as of last check): branch `main`, committed `f8aae7d`, ahead of `origin/main` by 2. Working tree clean except pre-existing untracked `templates/`.

Commit command (run in repo root `mahsr-build-kit`):
  git add -A && git commit -m "..."   (then git push if authorized)

Do NOT force-push, do not change credentials, do not touch production data. Push only if authorized; if push fails, keep local commits and log why.

How to run the demo:
  cd mahsr-build-kit
  npm ci          # one-time
  npm start       # http://localhost:3000
  npm test        # 5/5 (isolated temp DB)
  npm run check:type
  npm run build
  npm run reset   # clears bookings/holds

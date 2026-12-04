# MAHSR Connect — next actions

Resume point: core P0 complete and verified end-to-end via UI (direct + group journeys), all 5 test files pass, check:type + build clean, responsive clean at 1440/390/320, keyboard-only path works. Committed at 765ce3b (ahead of origin by 5). All P0 acceptance criteria verified except human screen-reader trial (no hardware available) and connecting journey booking (marked planning-only with reason, per GOAL).

Remaining (in priority order):
1. Push to origin only if authorized (working tree clean; ahead by 5).
2. Connecting journey booking (per-leg seat selection) OR keep marked planning-only with reason (acceptable per GOAL).
3. Human screen-reader trial = NOT RUN (record if performed).

Git state (as of last check): branch `main`, working tree clean. Ahead of `origin/main` by 5.

Commit command (if making further changes, run in repo root `mahsr-build-kit`):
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

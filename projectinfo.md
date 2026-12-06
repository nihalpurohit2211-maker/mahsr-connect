# MAHSR Connect — Project & Session Handoff Guide

> **Last Updated:** 2026-12-06  
> **Repository:** `https://github.com/nihalpurohit2211-maker/mahsr-connect.git`  
> **Active Branch:** `main` (HEAD: `a2ea714f8f816bc552ca58baa4690cf9be0cc979`)  
> **Local Workspace:** `C:\Users\Intel\Desktop\projects\MAHSR-connect-main\repo`  
> **Problem Statement:** `NavUtkarsh x Leo Hackathon 2026 — Problem Statement 01: MAHSR Connect`

---

## 1. Architecture Overview

- **Frontend:** React + TypeScript + Vite (`client/`), built to `dist/`.
- **Backend:** Node.js + Express (`server.js`), serving REST APIs (`/api/*`) and static `dist/` SPA.
- **Database:** `sql.js` (in-memory SQLite) backed by **Neon PostgreSQL** (`server/db-neon.js`) via snapshot sync (`mahsr_db_snapshots` table) whenever `DATABASE_URL` is set and `MAHSR_DB_PATH` is unset.
- **Voice AI:** **Sarvam AI** (`server/sarvam.js`) using `bulbul:v2` (TTS) and `saarika:v2.5` (STT) across `en-IN`, `hi-IN`, `mr-IN`, and `gu-IN`, with automatic browser Web Speech API fallback.
- **WhatsApp & OTP:** **Twilio WhatsApp Sandbox** (`server/whatsapp.js`) with automatic `simulated_sms_log` fallback when `TWILIO_*` env vars are absent.

---

## 2. Key Features Implemented

### A. Neon PostgreSQL Persistence (`server/db-neon.js`, `neon.ts`)
- Linked to Neon org `org-wild-wildflower-42975175`, project `Mahsr-connect (wandering-mode-35382483)`, branch `production` (`br-lively-surf-bi6xdy9f`).
- Includes `resolveHostWithFallback()` (`8.8.8.8` / `1.1.1.1` DNS fallback with TLS SNI) to prevent local Windows `ENOTFOUND` on `*.aws.neon.tech`.
- Includes serialized `flushSave()` lock so concurrent `saveDb()` calls never race.
- `GET /api/health` reports `"storage": "neon-postgres"` when active (or `"sql.js"` in isolated local test runs).

### B. Sarvam AI Voice Assistant, `Ctrl+B`, & Express "Select all & book"
- **Backend (`server/sarvam.js`, `server.js`):**
  - `GET /api/voice/status` — reports `{ sarvamConfigured, provider, ttsModel: "bulbul:v2", sttModel: "saarika:v2.5", languages }`.
  - `POST /api/voice/tts` — synthesizes WAV audio via Sarvam Bulbul v2.
  - `POST /api/voice/stt` — transcribes base64 audio (8 MB limit) via Sarvam Saarika v2.5.
- **Global Shortcuts (`client/src/App.tsx`):**
  - `Ctrl+B` / `Cmd+B`: works from **any page** (even inside inputs/buttons) to open `/guide?autostart=1` and start the Voice Assistant (or toggle/restart listening if already on `/guide`).
  - `Space`: starts/toggles voice assistant when not focused on an interactive element.
  - `Ctrl+K` / `Cmd+K`: focuses `/search`.
- **Express "Select all & book" (`client/src/voice/nlu.ts`, `reducer.ts`, `types.ts`, `client/src/pages/Guide.tsx`):**
  - Saying/typing `"select all and book"`, `"quick book"`, `"express book"`, `"book all"` (or clicking **`Select all & book`** in `/guide`) auto-fills any missing route/date/party/class/first-last-mile slots, picks the best bookable train & suggested seats, and runs `api.hold` + `api.book` automatically.
- **Global `speak()` (`client/src/context/AppContext.tsx`):** uses `/api/voice/tts` when Sarvam is configured, falling back to `window.speechSynthesis`.

### C. Twilio WhatsApp Sandbox, OTPs, & 1-Click Reset
- **Backend (`server/whatsapp.js`, `server.js`):**
  - `GET /api/whatsapp/status` — reports `twilio-whatsapp` vs `simulated`.
  - `POST /api/auth/otp/send` — stores HMAC-SHA256 hashed 6-digit OTPs (10-min TTL, 5 max attempts) in `otp_challenges` table, dispatches via Twilio WhatsApp Sandbox if configured, or mirrors to `simulated_sms_log` with `demoOtp`.
  - `POST /api/auth/otp/verify` — verifies phone + 6-digit code.
  - `POST /api/demo/reset` — wipes all tables (including `otp_challenges`), re-seeds demo data, and syncs to Neon.
- **UI (`client/src/components/DemoControls.tsx`, `PhoneAlertsCard.tsx`):**
  - Added a 1-click **`Reset`** button in the top header bar next to the `Demo` pill.
  - Added **`Send WhatsApp OTP`** + **`Verify OTP`** inline flow in `PhoneAlertsCard`.

### D. Station Wayfinding & 3D/2D Architectural Maps
- All 5 canonical stations (`BSR`, `SRT`, `M` / Mumbai BKC, `MMCT` / Mumbai Central, `ADI` / Ahmedabad) have illustrated architectural wayfinding maps in `client/public/art/stations/` with `3D Model + Path` and `2D Plan + Path` views (`client/src/components/StationSchematic.tsx`, `StationMapOverlay.tsx`):
  - `bsr-map.jpg`, `bsr-3d.jpg`
  - `srt-map.jpg`
  - `m-bkc-map.jpg`, `m-bkc-3d.jpg`
  - `mmct-map.jpg`
  - `adi-map.jpg`, `adi-3d.jpg`
- Dynamic SVG bounding-box sizing prevents label truncation and platform/target callout overlap.
- `/help` is routed cleanly to `Support` in `client/src/App.tsx`.

### E. Problem Statement Alignment
- Bullet Train scope emphasized across `Results.tsx`, `MyTrip.tsx`, `Onboard.tsx`, with `"Feeder to Bullet"` and `"Step-free lift"` / `"Lift / stairs access"` wording.
- §3F `"Journey Mode Active"` / `"Journey Mode · Live"` summary (`Current Location -> Next Station -> ETA` + `Destination · Coach · Seat`).

---

## 3. Environment Variables

> **Security:** Never commit `.env` or `.neon` (both are in `.gitignore`). Never print secret values in logs or git.

| Variable | Purpose | Where Set |
|---|---|---|
| `DATABASE_URL` | Neon PostgreSQL pooled connection string | `.env` (local) / Render Env |
| `DATABASE_URL_UNPOOLED` | Neon direct connection string | `.env` (local) |
| `NEON_BRANCH`, `NEON_BRANCH_ID`, `NEON_FUNCTION_HOST_SUFFIX` | Neon CLI metadata | `.env` (local) |
| `SARVAM_API_KEY` | Sarvam AI Bulbul TTS + Saarika STT | `.env` (local) / Render Env |
| `NVIDIA_API_KEY` | Optional LLM enrichment on `/api/guide` | Render Env (optional) |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM`, `TWILIO_SANDBOX_JOIN_CODE` | Live Twilio WhatsApp Sandbox + OTPs | Render Env / `.env` (optional; falls back to `simulated_sms_log`) |
| `QR_SECRET` | HMAC secret for ticket QR & OTP hashing | Auto-generated in `render.yaml` |
| `MAHSR_DB_PATH` | **Test-only** isolated SQLite path (bypasses Neon) | Test commands only |
| `MAHSR_DISABLE_LLM` | Set `"1"` during automated tests | Test commands only |

---

## 4. Key Files Map

- `server.js` — Express server, SQLite schema, booking/search/guide/voice/whatsapp/OTP/demo routes
- `server/db-neon.js` — Neon PostgreSQL snapshot loader & saver (with DNS fallback & lock)
- `server/sarvam.js` — Sarvam AI TTS (`bulbul:v2`) & STT (`saarika:v2.5`) proxy
- `server/whatsapp.js` — Twilio WhatsApp Sandbox & OTP hashing helper
- `server/stations/graphEngine.js` & `data/stations/*.js` — Station indoor routing graphs
- `client/src/App.tsx` — Routes (including `/help`), `Ctrl+B`, `Space`, `Ctrl+K` shortcuts
- `client/src/context/AppContext.tsx` — Global state, Sarvam `speak()` + browser fallback
- `client/src/pages/Guide.tsx` & `client/src/voice/{controller,nlu,reducer,types}.ts` — Voice Booking Assistant + Express "Select all & book"
- `client/src/components/{DemoControls,PhoneAlertsCard,StationMapOverlay,StationSchematic}.tsx` — Header Reset button, WhatsApp OTP UI, 3D/2D station overlays
- `neon.ts` — Neon project config (`postgres`)
- `render.yaml` — Render deployment blueprint

---

## 5. Verification & Run Commands (Windows PowerShell)

### Run Live App (Connected to Neon Postgres)
```powershell
Set-Location "C:\Users\Intel\Desktop\projects\MAHSR-connect-main\repo"
$env:PORT="3000"
Remove-Item Env:MAHSR_DB_PATH -ErrorAction SilentlyContinue
node server.js
```
Verify:
- `http://localhost:3000/api/health` -> `{"ok":true,"storage":"neon-postgres",...}`
- `http://localhost:3000/api/voice/status` -> `{"sarvamConfigured":true,"provider":"sarvam",...}`

### Run Full Verification Suite (Isolated Temp DB — Stop Port 3000 First)
```powershell
Set-Location "C:\Users\Intel\Desktop\projects\MAHSR-connect-main\repo"
$env:MAHSR_DB_PATH="$env:TEMP\mahsr_verify.sqlite"
$env:MAHSR_DISABLE_LLM="1"
npm run check:type; if ($LASTEXITCODE -eq 0) { npm run build }; if ($LASTEXITCODE -eq 0) { npm test }; if ($LASTEXITCODE -eq 0) { npm run qr:test }; if ($LASTEXITCODE -eq 0) { npm run test:ui }
```

---

## 6. Pending / Deployment Notes
- On **Render** (`mahsr-connect-8q41.onrender.com`):
  - Ensure `DATABASE_URL` (Neon `production` branch) and `SARVAM_API_KEY` are added in Render -> **Environment** so production matches local.
  - Add `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_WHATSAPP_FROM` in Render -> **Environment** if enabling live Twilio WhatsApp Sandbox delivery.
  - Trigger a manual deploy on Render if auto-deploy didn't pick up the latest `main` commits (`a2ea714`).

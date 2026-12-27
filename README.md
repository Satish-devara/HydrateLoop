# HydrateLoop

A **privacy-first, offline-capable personal Android hydration accountability app** built for the **OnePlus 11** with React Native, Expo SDK 58, TypeScript, SQLite, and an optional Express + TypeScript backend for Email OTP and Gemini AI habit insights.

> **Core Philosophy**: HydrateLoop encourages consistency without ever locking your phone, blocking other apps, recording media, tracking location, or requiring an internet connection for daily reminders and check-ins.

---

## Features

- **Hydration Reminder System (Offline-First)**
  - Default **90-minute** reminder interval (configurable `15–240` min via presets or `−5/+5` stepper).
  - Configurable **active hours** and overnight **quiet hours** (e.g., `22:00 → 08:00`).
  - **Pause & resume** anytime.
  - **Duplicate-free rolling schedule** (up to 12 future `DATE` triggers in a 24-hour window, deterministic `hydrateloop-reminder-*` IDs).
  - **Anti-burst recovery**: stale/missed reminders jump cleanly to the next future window — never replays missed alert floods.
  - Tapping a reminder notification opens the **Hydration Check-In** modal (warm or cold start).
- **Optional Voluntary Camera Check-In Preview**
  - Auto-opens a **live mirror preview** when enabled in Settings and permission is granted (with a **Hide** button to close immediately).
  - Includes a subtle dashed **alignment guide overlay** (visual cue only — no automated motion/swallowing verification).
  - **Zero recording, zero photo capture, zero uploads, zero microphone permission** (`recordAudioAndroid: false` + `RECORD_AUDIO` blocked).
  - Immediately unmounts `<CameraView>` on hide, modal close, focus loss, or app backgrounding.
- **"I don't have water nearby." Workflow**
  - **Snooze**: 10, 20, or 30 minutes.
  - **Skip**: optional reason + optional Email OTP verification; **offline local skip always remains available**.
- **Optional Email OTP Accountability (Backend)**
  - 6-digit CSPRNG OTP (`crypto.randomInt`), salted **HMAC-SHA256** hash only (never plaintext), constant-time verification (`timingSafeEqual`).
  - **5-minute expiration**, **60-second resend cooldown**, **max 5 attempts**, single-use invalidation.
  - Email credentials stay strictly in `backend/.env` — never in the mobile app.
- **Offline SQLite Persistence**
  - Stores settings, countdown state, check-ins, snoozes, skips, and pause/resume events locally (`hydrateloop.db`).
  - Never stores photos, videos, audio, GPS history, or unsolicited sensor data.
  - Includes a **Reset Local Data** option with confirmation in Settings.
- **Modern Dashboard & Themes**
  - Live countdown (`H:MM:SS` / `MM:SS`), status badge (`Active` / `Paused` / `Quiet Hours` / `Snoozed`), today's check-ins, consistency %, progress bar, quick check-in, and **System / Light / Dark** themes.
- **Optional Gemini AI Habit Insights (Backend-Only)**
  - Daily habit summary, weekly consistency analysis, personalized reminder suggestions, and a conversational habit assistant.
  - Sends anonymized aggregate counts only (never email, IDs, or media).
  - Strictly **non-medical** (no diagnoses or prescribed water volumes).
  - Works with a **deterministic local fallback** even without a `GEMINI_API_KEY`.

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| Mobile App | React Native `0.88.2`, Expo **SDK 58**, React `19.3.0`, TypeScript `~6.0` (strict) |
| Navigation | Expo Router (`~58.1.2`) — typed file-based routes |
| Offline Storage | `expo-sqlite` (WAL mode, versioned migrations, parameterized queries) |
| Local Alerts | `expo-notifications` (Android HIGH-importance channel, rolling `DATE` triggers) |
| Camera Preview | `expo-camera` (live mirror only, audio & barcode disabled) |
| Backend API | Node.js **24 LTS**, Express **5**, TypeScript `~5.9`, Helmet, CORS, `express-rate-limit`, Zod |
| Email Provider | Resend REST API (optional; masked dev console fallback) |
| AI Provider | Google Gemini REST API (`gemini-3.8-flash` default; optional local fallback) |
| Build & APK | EAS Build (`preview` APK profile) |
| Tests | Node 24 native test runner (`node:test`) + built-in `node:sqlite` real SQL engine |

---

## Architecture

```mermaid
flowchart LR
    subgraph Android["OnePlus 11 (HydrateLoop Mobile App)"]
        UI["Expo Router UI\n(Dashboard / History / Insights / Settings / Check-In)"]
        Notif["expo-notifications\n(Rolling Anti-Burst Scheduler)"]
        DB["expo-sqlite\n(hydrateloop.db — Offline Source of Truth)"]
        Cam["expo-camera\n(Live Preview Only — No Save/Audio)"]
    end

    subgraph Backend["Optional Express 5 API (backend/)"]
        API["REST API\n(Helmet, CORS, Rate Limit, Zod)"]
        OTP["OTP Service\n(CSPRNG + Salted HMAC-SHA256)"]
        AI["Gemini Service\n(Non-Medical Guardrails)"]
    end

    subgraph External["External Services (Keys Backend-Only)"]
        Email["Resend Email API"]
        Gemini["Google Gemini API"]
    end

    UI <--> DB
    UI <--> Notif
    UI --> Cam
    UI -.->|"Optional (online only)"| API
    API --> OTP --> Email
    API --> AI --> Gemini
```

---

## Folder Structure

```text
HydraLoop/
├── .gitignore                     # Root ignore rules (protects all .env files & secrets)
├── README.md                      # Complete project documentation
├── mobile/                        # Expo SDK 58 React Native app
│   ├── app.json                   # Branding, Android package, minimal permissions & plugins
│   ├── eas.json                   # EAS Build profiles (preview = installable APK)
│   ├── .env.example               # EXPO_PUBLIC_API_URL template (no secrets!)
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── app/                   # File-based Expo Router screens
│       │   ├── _layout.tsx        # Root providers, theme sync, notification tap routing
│       │   ├── check-in.tsx       # Modal check-in, camera preview, snooze/skip/OTP flow
│       │   └── (tabs)/
│       │       ├── _layout.tsx    # Bottom tabs (Dashboard, History, Insights, Settings)
│       │       ├── index.tsx      # Dashboard (countdown, progress, quick check-in)
│       │       ├── history.tsx    # Today's summary & chronological event timeline
│       │       ├── insights.tsx   # Optional Gemini summaries, suggestions & chat
│       │       └── settings.tsx   # Interval, hours, theme, notifications, camera, OTP, reset
│       ├── camera/
│       │   ├── lifecycle.ts       # Pure mount/unmount rules for camera privacy
│       │   └── __tests__/lifecycle.test.ts
│       ├── components/            # Card, ProgressBar, StatusBadge, TabIcon, VoluntaryCameraPreview
│       ├── constants/             # defaults.ts, theme.ts (+ defaults.test.ts)
│       ├── context/               # hydration-context.tsx (app state, SQLite, notification sync)
│       ├── db/                    # client.ts, schema.ts, migrations.ts, repository.ts, types.ts (+ real SQLite tests)
│       ├── hooks/                 # use-theme.ts, use-color-scheme.ts
│       ├── notifications/         # scheduler.ts (pure anti-burst), service.ts (+ scheduler.test.ts)
│       ├── services/              # api.ts (typed optional backend client)
│       ├── types/                 # hydration.ts, css.d.ts
│       └── utils/                 # hydration.ts, aiStats.ts (+ unit tests)
└── backend/                       # Optional Express 5 + TypeScript API
    ├── .env.example               # Backend secrets template (never commit .env!)
    ├── package.json
    ├── tsconfig.json
    └── src/
        ├── app.ts                 # Express app factory (security middleware + routes)
        ├── server.ts              # HTTP entrypoint
        ├── config/env.ts          # Zod-validated environment configuration
        ├── middleware/            # rateLimit.ts, errorHandler.ts
        ├── routes/                # health.ts, otp.ts, ai.ts
        ├── services/              # otpService.ts, emailService.ts, geminiService.ts
        └── __tests__/             # otp.test.ts, ai.test.ts
```

---

## Important Code Files & Responsibilities

| File | Responsibility |
| --- | --- |
| `mobile/src/constants/defaults.ts` | Default 90-min config, snooze options (`10/20/30`), clock validation, interval clamping. |
| `mobile/src/utils/hydration.ts` | Overnight-safe time windows, daily target & consistency math, countdown formatting, status precedence. |
| `mobile/src/utils/aiStats.ts` | Aggregates anonymized daily/7-day counts for AI endpoints (strips emails & IDs). |
| `mobile/src/db/schema.ts` | Versioned SQLite DDL, `CHECK` constraints, and row-to-domain mappers. |
| `mobile/src/db/migrations.ts` | Idempotent transactional migration runner (`schema_migrations`). |
| `mobile/src/db/repository.ts` | Parameterized SQLite queries (`?` placeholders only) inside transactions. |
| `mobile/src/notifications/scheduler.ts` | Pure rolling queue generator enforcing quiet hours, pause, snooze, and anti-burst rules. |
| `mobile/src/notifications/service.ts` | Android channel setup, permission checks, dedupe cancellation, and 3s test notification. |
| `mobile/src/camera/lifecycle.ts` | Pure 5-condition gate ensuring `<CameraView>` unmounts on blur, background, or hide. |
| `mobile/src/components/voluntary-camera-preview.tsx` | Auto-open live mirror preview with alignment guide and zero capture/audio APIs. |
| `mobile/src/context/hydration-context.tsx` | Central state coordinating SQLite hydration, live countdown tick, `AppState`, and OS notifications. |
| `mobile/src/services/api.ts` | Optional HTTP client with timeout & offline fallback (zero secrets). |
| `backend/src/services/otpService.ts` | CSPRNG generation, salted HMAC-SHA256 hashing, `timingSafeEqual`, TTL, cooldown, attempt limits. |
| `backend/src/services/emailService.ts` | Resend transactional email sender + safe masked dev console fallback. |
| `backend/src/services/geminiService.ts` | Gemini REST client (`x-goog-api-key` header), non-medical system instruction, local fallback. |

---

## Installation & Setup

### Prerequisites
- **Node.js `22.13+` or `24.3+` LTS** (tested on `v24.24.0`)
- **Watchman** (recommended on macOS)
- **Expo Go** on your OnePlus 11 (for development) or **EAS CLI** (for standalone APK builds)

### 1. Install dependencies
```bash
# Mobile app
cd mobile
npm install

# Optional backend
cd ../backend
npm install
```

### 2. Environment Configuration

#### Backend (`backend/.env`)
```bash
cp backend/.env.example backend/.env
```
| Variable | Purpose |
| --- | --- |
| `PORT` | Server port (default `4000`). |
| `NODE_ENV` | `development`, `production`, or `test`. |
| `OTP_HMAC_SECRET` | Random secret (`>= 16` chars, **required** in production) used to HMAC-hash OTPs. |
| `ALLOWED_ORIGINS` | Comma-separated CORS origins for web tools (native Android sends no `Origin`). |
| `RESEND_API_KEY` | Optional Resend key. Leave blank in development to print OTPs safely in your terminal. |
| `EMAIL_FROM` | Sender address verified in Resend (e.g. `HydrateLoop <onboarding@resend.dev>`). |
| `GEMINI_API_KEY` | Optional Google AI Studio Gemini key. Leave blank to use the local fallback. |
| `GEMINI_MODEL` | Gemini model name (default `gemini-3.8-flash`). |

#### Mobile (`mobile/.env`)
```bash
cp mobile/.env.example mobile/.env
```
Find your Mac's Wi-Fi LAN IP:
```bash
ipconfig getifaddr en0
```
Set `EXPO_PUBLIC_API_URL` in `mobile/.env` (never put API keys here!):
```env
EXPO_PUBLIC_API_URL=http://<YOUR_MAC_LAN_IP>:4000
```

### 3. Run the Apps
```bash
# Terminal 1 — Optional backend
cd backend && npm run dev

# Terminal 2 — Mobile app
cd mobile && npx expo start -c
```
Scan the QR code in Expo Go on your OnePlus 11 (both devices on the same Wi-Fi).

---

## Backend API Documentation

Base URL: `http://<host>:4000` (all JSON responses; rate-limited; Zod-validated).

### `GET /health`
Returns service status.
```json
{ "service": "hydrateloop-backend", "status": "ok", "timestamp": "2026-12-27T13:50:00.000Z" }
```

### `POST /api/otp/request` (10 req / 15 min + 60s email cooldown)
- **Body**: `{ "email": "you@example.com" }`
- **200 Response**:
  ```json
  {
    "challengeId": "uuid",
    "expiresAt": "2026-12-27T13:55:00.000Z",
    "resendAvailableAt": "2026-12-27T13:51:00.000Z",
    "deliveryProvider": "resend"
  }
  ```
- **Errors**: `400` invalid email · `429` resend cooldown / rate limit.

### `POST /api/otp/verify` (20 req / 15 min + max 5 attempts per challenge)
- **Body**: `{ "challengeId": "uuid", "email": "you@example.com", "code": "123456" }`
- **200 Response**: `{ "verified": true, "challengeId": "uuid", "skipConfirmedAt": "..." }`
- **Errors**: `400` invalid/expired/used code (with `attemptsRemaining`) · `429` max attempts reached.

### AI Endpoints (30 req / 15 min; non-medical habit coaching only)
- `POST /api/ai/daily-summary` — daily stats object
- `POST /api/ai/weekly-analysis` — `{ days: [{ date, completed, snoozed, skipped }], targetCheckInsPerDay, intervalMinutes, activeStartTime, activeEndTime }`
- `POST /api/ai/suggestions` — daily stats + `recentSkipReasons: string[]` (max 5)
- `POST /api/ai/chat` — `{ message: string (1..400), context: dailyStats }`
- **200 Response** (all AI endpoints):
  ```json
  {
    "text": "...",
    "provider": "gemini | local_fallback",
    "model": "gemini-3.8-flash | local-rules",
    "disclaimer": "Habit coaching only — not medical advice, diagnosis, or fluid intake prescription."
  }
  ```

---

## SQLite Database Schema (`hydrateloop.db`)

- `schema_migrations(version PK, name, applied_at)` — versioned migration tracker.
- `settings(id PK CHECK(id=1), interval_minutes, active_start_time, active_end_time, quiet_hours_enabled, quiet_start_time, quiet_end_time, is_paused, camera_preview_enabled, skip_otp_enabled, otp_email, theme_preference, next_reminder_at_ms, snoozed_until_ms, updated_at)`
- `check_ins(id PK, completed_at, source CHECK('manual'|'reminder'|'camera_preview_confirmed'))`
  - Index: `idx_check_ins_completed_at (completed_at DESC)`
- `reminder_events(id PK, type CHECK('completed'|'snoozed'|'skipped'|'paused'|'resumed'), occurred_at, snooze_minutes CHECK(NULL|10|20|30), reason)`
  - Index: `idx_reminder_events_occurred_at (occurred_at DESC)`

No media, audio, GPS, or sensor tables exist.

---

## Privacy & Security Guarantees

- **Android Permissions**: Requests **only** `POST_NOTIFICATIONS` and `CAMERA`. Explicitly blocks `RECORD_AUDIO`, `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, `READ_MEDIA_IMAGES`, `READ_MEDIA_VIDEO`, and `SYSTEM_ALERT_WINDOW`.
- **Camera Privacy**: `recordAudioAndroid: false`, `microphonePermission: false`, `barcodeScannerEnabled: false`. No `takePictureAsync`, `recordAsync`, `MediaLibrary`, or `FileSystem` usage anywhere in `src/`.
- **OTP Security**: CSPRNG 6-digit code, per-challenge random salt, HMAC-SHA256 hash only, `timingSafeEqual`, 5-min TTL, 60s cooldown, 5-attempt cap, single-use deletion.
- **Device Control**: Never locks the phone, blocks other apps, uses Accessibility Services, or prevents dismissing reminders.
- **Secrets Management**: `.env` files are ignored by both root and `mobile/.gitignore`. Gemini API key is passed via `x-goog-api-key` HTTP header (never in URLs).

---

## Testing

```bash
# Mobile: strict TypeScript + 31 unit/SQLite tests + Android Hermes bundle check
cd mobile
npm run typecheck
npm test
npx expo export --platform android --output-dir .smoke-dist && rm -rf .smoke-dist

# Backend: strict TypeScript + build + 11 OTP/AI/HTTP security tests
cd ../backend
npm run typecheck
npm run build
npm test
```

Total automated tests: **42 tests** (31 mobile including real in-memory SQLite via `node:sqlite` + 11 backend including live Express HTTP tests).

---

## Building & Installing the Android APK (OnePlus 11)

This project includes [mobile/eas.json](file:///Users/devarasaisatish/Documents/HydraLoop/mobile/eas.json) with a `preview` profile configured to output a direct-install **Android APK** (`buildType: "apk"`).

1. **Sign in to Expo (free account)**:
   ```bash
   cd mobile
   npx eas-cli login
   ```
2. **Link project & build APK in the cloud**:
   ```bash
   npx eas-cli build -p android --profile preview
   ```
   *(EAS will automatically link a `projectId` into `app.json` on first run and give you a download link + QR code when the build finishes.)*
3. **Install on your OnePlus 11**:
   - Open the EAS build link or scan the QR code on your OnePlus 11 to download the `.apk`.
   - When prompted, allow **Install unknown apps** for your browser, install **HydrateLoop**, and open it.
4. **Recommended OnePlus 11 (OxygenOS) Checklist**:
   - **Settings → Notifications** inside HydrateLoop → tap **Enable Notifications** → test **Send Test Notification (3s)**.
   - Android **Settings → Apps → HydrateLoop → Battery usage**: set to **Unrestricted / Allow background activity** so OxygenOS does not delay reminders during Doze.
   - Android **Settings → Apps → HydrateLoop → Permissions**: confirm only **Notifications** (and optional **Camera**) are granted — **Microphone** and **Location** must never appear.
   - Turn on **Airplane Mode** and verify check-ins, countdown, snooze, skip, and SQLite persistence still work normally.

---

## Troubleshooting

- **Mobile says "Cannot reach backend"**: Verify `backend` is running (`npm run dev`), check Mac LAN IP (`ipconfig getifaddr en0`), ensure OnePlus 11 & Mac are on the same Wi-Fi, update `mobile/.env`, and restart Expo with `npx expo start -c`. Test `http://<LAN_IP>:4000/health` in your phone browser.
- **Notifications delayed on OnePlus 11**: OxygenOS aggressively restricts background apps. Disable battery optimization for HydrateLoop (or Expo Go) and confirm the `Hydration Reminders` channel is set to **High / Alert** in Android notification settings.
- **Camera dot stays off / won't open**: Confirm **Settings → Camera Check-In Preview** is ON and Android camera permission is granted (Settings → Apps → Permissions → Camera).
- **OTP email didn't arrive**: Without `RESEND_API_KEY` in `backend/.env`, OTP codes are printed only in your backend terminal (`dev_console` mode). Add a Resend API key and verified sender address for real inbox delivery.
- **Metro bundler error after interrupted install**: Run `rm -rf mobile/node_modules mobile/package-lock.json && npm --prefix mobile install`.

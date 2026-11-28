# Hip log

A workout log for hip rehab (right cam-type FAI + labral tear). It tracks gym and physio work, the physio pre-workout routine and a return-to-run program. The outcome variable is **hip feel**, not just load.

It's a PWA: open it in a browser, then "Add to Home Screen" on your phone. It works offline.

## Run locally

```sh
npm install
npm run dev      # http://localhost:5173
npm test         # parsing, run-program logic, seed + export round trip
npm run build
```

Pushes to `main` deploy to GitHub Pages (`.github/workflows/deploy.yml`). This needs Settings → Pages → Source: **GitHub Actions** turned on once.

## Stack and why

| Choice | Why | Alternatives considered |
|---|---|---|
| **PWA** (Vite + React + TypeScript) | One codebase for phone and laptop. Installable and offline, with no app store. | Native (only worth it for Apple Health / watch), plain web (no offline or install) |
| **IndexedDB via Dexie** | Logging at the gym must never wait on signal. There's one user, so no server is needed. Dexie adds indexes, transactions and live queries (`useLiveQuery` re-renders when data changes). | localStorage (no indexes, 5 MB cap, sync API), Supabase from day one (needs network + auth) |
| **Recharts** | Declarative charts with two axes (load + hip feel) in a few lines. | Chart.js (imperative), D3 (too low level here) |
| **No router** | Five screens and no deep links. A `useState` tab is enough. | react-router |

Backup and moving between devices go through **Data → Export JSON / Import**. CSV export gives one row per logged exercise for analysis in pandas. If cross-device sync is needed later, the tables map 1:1 to Postgres (e.g. Supabase).

## Data model (`src/db/types.ts`)

- **Exercise**: `variantOf` links a variant to its parent, one level deep. For example, *Side-elevated deadlift* → leg abducted / leg straight, and *Glute bridge* → single-leg on block, with ball squeeze. Categories are **many-to-many**, so Clamshell is both Abduction and External rotation. `watchTags` flags FAI-sensitive positions (deep flexion, flexion + IR, end-range).
- **Session**: a date and **several types** (physio + gym + run…), plus an optional *next-day* hip feel.
- **Entry**: one exercise in a session. Load, sets and reps are typed as free text the way you'd write them ("16–18", "BW", "Band (red)", "2–3", "45 s /side"). They're parsed into `{min, max}` and holds in seconds, and the raw text is kept. Charts use the midpoint, so ranges are never thrown away or forced to one number.
- **Hip feel**: ordinal 1–5 (Sore, Pinchy, Neutral, Good, Very good), with an optional pain location.
- **Routine + RoutineLog**: the physio routine is ticked off in one tap. Only *skipped* items are stored.
- **RunProgramStep + RunLog**: the 40 workouts of the Running Clinic Interval Program I (`src/lib/run.ts`). A run records step, completed, symptoms, cadence and hip feel. The next suggestion follows the program rule (symptoms → back one, stopped early → repeat, otherwise +1). "Repeated / went back" is *derived* by comparing to the previous run, so there's nothing extra to log.

Seed data (`src/db/seed.ts`) contains the 64-item Hip Rehab Activity Tracker, the gym exercises (linked to library parents where they overlap), the Nov 27 2026 physio routine, the run program and the first two Hip Gym Tracker sessions.

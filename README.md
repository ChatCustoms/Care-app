# MaddieLog

A shared caregiving application for iPhone, Android, and the web (installable as a PWA).

Built with React Native, Expo SDK 57, TypeScript, Expo Router, and Supabase.

---

## Development Setup

### Prerequisites

- Node.js 22.13+ (required by Expo SDK 57)
- Xcode (for iOS Simulator and device builds)
- Android Studio (for Android Emulator)
- A free Supabase account at https://supabase.com

### 1. Clone and install

```bash
git clone <repo-url>
cd care-app
npm install
```

### 2. Create your Supabase project

1. Go to https://supabase.com and sign in.
2. Create a new project (choose the free tier).
3. Once the project is ready, go to **Project Settings → API**.
4. Copy:
   - **Project URL** → `EXPO_PUBLIC_SUPABASE_URL`
   - **anon / public key** → `EXPO_PUBLIC_SUPABASE_ANON_KEY`

### 3. Configure environment variables

```bash
cp .env.example .env.local
# Edit .env.local and paste your Supabase URL and anon key
```

Never commit `.env.local`. It is gitignored.

### 4. Run in Expo Go (early development only)

```bash
npx expo start
```

Scan the QR code with the Expo Go app on your phone, or press `i` for iOS Simulator or `a` for Android Emulator.

### 5. Local development build (recommended from Milestone 1 onward)

Local builds let you use native modules (notifications, widgets) that Expo Go cannot run.

**iOS Simulator:**
```bash
npx expo run:ios
```
Requires Xcode installed. Compiles and installs in the iOS Simulator.

**Android Emulator:**
```bash
npx expo run:android
```
Requires Android Studio and a running emulator.

**Physical iPhone (free Personal Team — no Apple Developer Program required):**
```bash
npx expo run:ios --device
```
Connect your iPhone via USB. Xcode will sign with your free Personal Team certificate.
The development build expires after 7 days; just run the command again to reinstall.

### 6. Run checks

```bash
npm run lint        # ESLint
npm run typecheck   # TypeScript (tsc --noEmit)
npm run format      # Prettier (writes in place)
```

---

## Web App (PWA)

The same codebase builds a website that people can open from a link and add to
their home screen.

### Develop

```bash
npm run web
```

Opens the app with live reload. The service worker is off in development.

### Build and preview the real thing

```bash
npm run build:web      # static site in dist/ (gitignored)
npm run preview:web    # serves dist/ at http://localhost:8081
```

To try it on a phone, deploy it to an HTTPS address. Service workers and the
clipboard don't work over plain `http://` except on `localhost`.

### Environment variables

`EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` are read **when
you build**, from `.env.local` or the build machine's environment, and end up in
the public JavaScript. Changing one means rebuilding (`build:web` clears Metro's
cache, which can otherwise keep the old values). The anon key is meant to
be public, because row-level security is what protects the data. Never add a
service-role key.

### Deploy

`dist/` is a plain static site, so any static host works. It needs:

- **HTTPS**, and the site at the **root of a domain** (not `example.com/care/`).
- **Extensionless URLs**: `/sign-in` must serve `sign-in.html`. Some hosts do
  this automatically; on others it is a setting (Vercel: `"cleanUrls": true`).
  Don't rewrite every URL to `index.html`; each page has its own file.
- **No long-term caching of `sw.js`, `manifest.json`, or the HTML files.** Files
  under `_expo/static/` have hashed names and can be cached indefinitely.

If the host builds from Git, use `npm run build:web` as the build command,
`dist` as the output folder, and add both environment variables there.

For **Render**, `render.yaml` already covers all of this. In Render choose **New →
Blueprint**, pick this repository, and paste in the two values from `.env.local`
when asked. Every push to `main` then redeploys the site.

Then, in the Supabase dashboard under **Authentication → URL Configuration**,
set the **Site URL** to the deployed address. Sign-up confirmation emails link
there, and the web app signs the person in when they arrive. Password-reset
emails open the web app too, including those requested from the iPhone or Android
app. Under **Redirect URLs**, add `https://<your-address>/reset-password`, plus
`http://localhost:8081/reset-password` for local testing.

Supabase's built-in email service is for testing: it sends only a few messages an
hour, and only to members of your Supabase organization. Set up custom SMTP
(**Authentication → Emails**) before inviting anyone else.

### Install

- **iPhone/iPad (Safari):** Share → Add to Home Screen
- **Android (Chrome):** menu → Install app / Add to Home screen
- **Desktop (Chrome, Edge):** install icon in the address bar

The web app has no reminders, no widgets, and no offline logging. See
"Web App (PWA)" in `KNOWN_LIMITATIONS.md`.

### Where the web-specific code lives

- `public/`: manifest, icons, and service worker, copied into `dist/` as is
- `src/app/+html.tsx`: the HTML shell around every page
- `*.web.ts(x)`: replaces the file of the same name on web only

---

## Project Structure

```
src/
  app/              # Expo Router file-based routes
    (auth)/         # Sign-in, sign-up (Milestone 1)
    (app)/          # Authenticated tabs: today, timeline, summary, appointments, settings
  components/       # Presentational React Native components (no business logic)
  features/         # Domain logic per feature (no JSX) — feeds, diapers, medications, etc.
  hooks/            # Custom React hooks
  lib/
    supabase/       # Supabase client + generated database types
    dates/          # Timezone-aware date utilities
  services/         # Cross-cutting services (notifications)
  types/            # Shared TypeScript types
  constants/        # Colors, spacing, thresholds
  utils/            # Pure utility functions

supabase/
  migrations/       # Versioned SQL migration files (committed to Git)
  seed/             # Optional dev seed data
```

---

## Look and Feel

- The app is called **MaddieLog**. Internal IDs still say `careapp` (bundle ID,
  `careapp://` links, App Group, Render service). Keep them: changing them would
  make phones treat it as a different app and break the widgets.
- `src/constants/theme.ts`: color palettes, category colors and status colors.
- `src/constants/appearance-style.ts`: the Neutral, Masculine and Feminine styles
  (corner shape, heading typeface, card edge, title mark). A style may change how
  something is drawn, never its content, layout, text size or meaning.
- `src/components/`: build screens from `ScreenHeader`, `CareCard`, `StatusPill`,
  `EmptyState`, `PrimaryButton` and `TextButton` rather than styling one-offs.
- `src/hooks/use-layout.ts` decides navigation (bottom bar, rail or sidebar) and
  how many columns fit, from the available width. Lay out groups of cards with
  `CardColumns`, and screens that are only a form with `FormScreen`.
- Photos (`src/features/profilePhotos/`) are private: files sit in the
  `profile-photos` (caregivers) and `care-recipient-photos` Storage buckets, shown
  through links that expire after an hour. Never make those buckets public or log
  those links.
- A dashed outline always means "nothing on record"; a solid status pill means
  someone is needed now.

## Build Milestones

| # | Milestone | Status |
|---|---|---|
| 0 | Project foundation | Done |
| 1 | Authentication | Done |
| 2 | Household and care recipient | Done |
| 3 | Feeding MVP | Done |
| 4 | Notifications | Done |
| 5 | Multi-caregiver realtime | Done |
| 6 | Diapers | Done |
| 7 | Medications | Done |
| 8 | Care notes / notable events | Done |
| 9 | Timeline | Done |
| 10 | Summary | Done |
| 11 | Appointments | Done |
| 12 | iOS Widget | Done (Live Activity deferred) |
| 13 | Android Widget | Done |
| – | Web app (PWA) | Done |

---

## Key Decisions

- **`EXPO_PUBLIC_*` env vars** are inlined at build time. Safe for public Supabase keys. Never use service-role keys in the app.
- **Local scheduled notifications** only (no push infrastructure in MVP). See `KNOWN_LIMITATIONS.md`.
- **Stable `Tabs` from `expo-router`** — not the experimental `NativeTabs` from the SDK 57 template.
- **`supabase/migrations/`** — all schema changes go here as numbered SQL files, committed to Git.
- **$0/month infrastructure** — Supabase free tier, local builds, no paid services.

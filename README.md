# Redy

Redy is a fitness app for iPhone and Android that brings training, nutrition and recovery together in one place. You log workouts, meals and daily check-ins, and Redy turns them into a daily score, XP and levels, streaks, and achievement badges.

Built with Expo (React Native) and Supabase.

## Features

- **Home:** a daily gauge for each pillar (recovery, nutrition, training), daily goals that award XP, a "what affected your score" breakdown (sleep, protein, steps), and your weight and goal.
- **Train:** quick-start workout kits, saved workouts, a Rookie Path plan, and recent sessions with full summaries.
- **Workout logger:**
  - Set types (warm-up, working set, drop set and others) and reps in reserve.
  - Rest timers and personal-record alerts.
  - Previous-session numbers shown as hints.
  - Separate **left/right** tracking for one-arm and one-leg exercises.
  - Custom exercises.
  - Workouts survive the app closing, and the timer stays accurate while the phone is locked.
- **Food:**
  - Search the Open Food Facts database, or scan a barcode.
  - Identify a meal from a photo (AI, through a server function).
  - Favorites, recent foods, copying meals from another day, and browsing history.
  - Calorie and macro targets calculated from your profile.
- **Progress:** XP, level and rank; weight history chart; current streaks; pillar averages by week, month, 3 months and year; 46 achievement badges with the date each was earned.
- **Friends:** put a finished workout on your story for 24 hours, and see who leads the week by XP, gym time and Link Ups.
- **Accounts:** email and password, magic link, email verification and password reset, plus onboarding that sets your goals.

## Tech stack

| Area | Technology |
|---|---|
| App | Expo SDK 58, React Native 0.88, React 19, TypeScript |
| Navigation | Expo Router, with a custom tab bar |
| Animation | React Native Reanimated 4, React Native SVG |
| Backend | Supabase: Postgres with Row Level Security, Auth, Edge Functions |
| AI food recognition | Claude (Anthropic API), called only from a Supabase Edge Function |
| Food database | Open Food Facts |
| Steps | `expo-sensors` (pedometer) |

## Project structure

```
app/                      Screens (Expo Router: file name = route)
  (tabs)/                 Home, Train, Food, Progress + custom tab bar (_layout.tsx)
  workout.tsx             Live workout logger
  exercise/[id].tsx       Exercise details
  login, signup, …        Auth and onboarding screens
components/               Shared UI (background, back button, toasts, keyboard Done bar)
constants/exercises.ts    Built-in exercise library
lib/
  supabase.ts             Supabase client
  database.ts             Table types and query helpers
  workoutContext.tsx      Active workout state (timer, persistence, sets)
  circle.ts               Friends' stories and the weekly board (shared store)
  progressData.ts         History → stats, streaks, badges, charts (shared store)
  nutritionTargets.ts     Calorie and macro target math
  sets.ts                 Left/right (unilateral) set helpers
  claude.ts               Calls the food-recognition Edge Function
  schema.sql              Base database schema
  migrations/             Database changes to run after schema.sql, in order
supabase/functions/
  identify-food/          Edge Function that sends food photos to Claude
  delete-account/         Edge Function that permanently deletes a user's account and data
```

## Getting started

### Requirements

- Node.js 20 or newer
- The **Expo Go** app on your phone (from the App Store or Google Play), signed in to the same Expo account as the CLI
- A Supabase project

### 1. Install

```bash
npm install
```

### 2. Set up the database

In the Supabase dashboard, open **SQL Editor → New query** and run these files **in order**:

1. `lib/schema.sql`: creates the tables.
2. `lib/migrations/001_security_and_profile_columns.sql`: turns on Row Level Security so each user can only access their own data, and adds the profile columns.
3. `lib/migrations/002_weight_logs.sql`: adds weight history.
4. `lib/migrations/003_friends_and_link_up.sql`: adds friends and Link Up.
5. `lib/migrations/004_reports_and_blocks.sql`: adds reporting, blocking and the function that account deletion uses.
6. `lib/migrations/005_profile_goal_columns.sql`: adds the height, goal and activity columns to a profiles table made before they existed.
7. `lib/migrations/006_stories_and_weekly_board.sql`: adds workout stories and the weekly board.
8. `lib/migrations/007_daily_goal_xp.sql`: adds the function that pays a daily goal's 100 XP, once a day and only for something logged that day.
9. `lib/migrations/008_xp_from_the_database_only.sql`: stops phones writing XP themselves. An app from before 007 can no longer save daily goal XP.
10. `lib/migrations/009_friend_requests_accept_only.sql`: accepting a friend request can no longer change who it came from.
11. `lib/migrations/010_link_up_xp_from_saved_workouts.sql`: pays Link Up XP from the workouts people saved, for one Link Up per calendar day.

Each file is safe to run more than once. If you run 003 again, run 004 and then 010 after it: 003 brings back the functions that do not know about blocking, and the old Link Up XP rules.

### 3. Point the app at your Supabase project

Set `SUPABASE_URL` and `SUPABASE_ANON` in `lib/supabase.ts` to your project's values. You'll find them in **Project Settings → API**. The anon key is public by design; Row Level Security is what protects the data.

### 4. Deploy the food-recognition function (optional)

Photo food recognition needs an Anthropic API key. The key is stored **only** as a Supabase secret and is never built into the app.

```bash
npx supabase login
npx supabase secrets set ANTHROPIC_API_KEY=your-key --project-ref <your-project-ref>
npx supabase functions deploy identify-food --project-ref <your-project-ref>
```

The function only accepts requests from signed-in users. Redeploy it whenever you change `supabase/functions/identify-food/index.ts`.

### 5. Deploy the account-deletion function

Run migration 004 first. The in-app **Delete account** button calls this function. Without it deleting fails with an error. It uses the service-role key that Supabase gives Edge Functions automatically, so there is no secret to set.

```bash
npx supabase functions deploy delete-account --project-ref <your-project-ref>
```

Test it with a throwaway account before release.

### 6. Run the app

```bash
npx expo login        # once — must match the account signed in to Expo Go
npx expo start
```

Then scan the QR code with your phone's camera (iPhone), or open the project from **Development servers** in Expo Go.

To check the code without running the app:

```bash
npx tsc --noEmit      # type check
npm run lint          # lint
npx expo-doctor       # Expo project health check
```

## Backend tests

With Docker running, Node 22.24.x and Deno 2.9.9 installed, run `npm ci` and
`npm run test:backend`. The first run downloads the Supabase containers.
Use a trusted development network or an isolated runner. The Supabase CLI
publishes ports 54321 and 54322 on all interfaces with development credentials.

The tests load `lib/schema.sql` and `lib/migrations/` into a temporary local
database. They exercise email and password sign-up and login, saving workouts,
food and weight, and access to another account's private records. Local sign-up
skips email confirmation. The runner removes its test database on success or
failure. No hosted project credentials are needed.

## Workout browser tests

With Docker running and dependencies installed, run these commands from the project root.

```bash
npx playwright install chromium --only-shell
npm run test:e2e
```

This starts the same disposable Supabase stack as the backend tests and a dedicated
Expo server on port 8096. Leave ports 54321 and 54322 free. Run one suite at a time
on a trusted network. Deno is only needed for the backend suite.

Playwright opens `/phone.html` in dark mode, signs in through the Redy iframe with
a new local account per person and routes Auth, REST and Realtime to loopback. Expo
dotenv loading and dev auto-login are disabled. Failed tests save screenshots under
`test-results/`. To run a single case, use `npm run test:e2e -- --grep "lost save"`.

The Link Up tests open one browser context and one account per person, up to seven
at once. They need Realtime, which the runner starts for this suite only. On the
app's 12 second poll alone the set line and the finish toast never arrive.

A test loses its signal with `net.offline = true`, which cuts Supabase while the app
still loads from Expo, like a phone with no signal. Playwright's `setOffline` does
not work here: the tests answer Supabase requests from Node, so saves still go
through, and the page itself can no longer reload.

## Pull request checks

GitHub Actions runs `app`, `backend` and `e2e` on pull requests and pushes to
`main`. Each job has its own runner, so the two test suites can use the same
ports. Contributors only need Docker to run the suites locally. The
`expo-versions` job reports dependency updates and stays advisory.

The repository owner can import [the required checks ruleset](.github/rulesets/required-checks.json)
once under **Settings → Rules → Rulesets → New ruleset → Import a ruleset**.
After all three checks have run, set enforcement to **Active** and save.
This rule only targets `main` and leaves the review rule in place. Editing
the JSON in Git does not update GitHub's settings.

## Development shortcuts

**Skip login and onboarding.** Copy `.env.example` to `.env.local` and fill in a throwaway test account. In development, a cold start then signs in as that account and goes straight to Home. If that sign-in fails, any other account signed in on that device is signed out and you get the login screen, with a warning that says why. To see the login screen again, remove the two lines and sign out (in the web preview, clear the site's storage in the browser instead, because the Sign Out dialog doesn't open on web). The sign-in code and the values are only read inside `__DEV__`, so production builds leave them out. Never use a real account here: development bundles do contain the values.

**iPhone preview in the browser.** Run `npm run web`, then open http://localhost:8081/phone.html. It shows the web version of the app inside an iPhone 15 Pro frame (393x852, with the Dynamic Island and home indicator safe areas) and reloads as you edit. It's the web build, so phone-only features like the step counter and haptics don't work there; check those in Expo Go on a real iPhone (see "Run the app").

## Notes for contributors

- **Never put secrets in the app.** Any environment variable starting with `EXPO_PUBLIC_` gets bundled into the app, where anyone can read it. Server-side keys belong in Supabase secrets. `.env.local` is git-ignored.
- **Navigation:** import navigation helpers (`useIsFocused`, `ThemeProvider` and so on) from `expo-router`, not `@react-navigation/native`. The custom tab bar must switch tabs with the `navigateToTab` prop it receives, not `navigation.navigate`; on SDK 58 the old way freezes the app.
- **Supabase auth listener:** don't `await` Supabase calls inside `onAuthStateChange`. That can deadlock the auth client. Defer the work, or navigate from the screen that triggered the sign-in.
- **Stacked modals on iOS:** when closing a modal that sits on top of another one, wait for its `onDismiss` before closing or updating the one underneath. Closing both at once leaves a black screen.
- **React Compiler** is currently turned off in `app.json` (`experiments.reactCompiler`). Test on a device before turning it back on.

## Starting a new project

Use [docs/PRD-TEMPLATE.md](docs/PRD-TEMPLATE.md) as the starting requirements document. It carries over what Redy decided and the mistakes it already solved.

## Before releasing

- [ ] Turn **Confirm email** back on in Supabase (**Authentication → Sign In / Providers → Email**) if it was disabled for development.
- [ ] Create a development or production build with EAS. Expo Go is only for development.

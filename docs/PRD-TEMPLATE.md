# PRD template (mobile app)

**Version:** 1.0 · **Date:** 2026-12-11 · **Built from:** Redy (Expo + Supabase)

Copy this file into a new project, fill every `[fill this in: …]`, and log any exception in section 9. Nothing is guessed: an unanswered placeholder blocks the build. The "Redy:" lines are real examples from this repo, there to show the level of detail expected.

**Priority:** `P0` blocks release · `P1` expected at release · `P2` add when needed

---

## 1. Problem and goal

- **One sentence:** [fill this in: who it is for, what they can do, why it matters]
  Redy: a fitness app that brings training, nutrition and recovery together in one place.
- **Success measures:** [fill this in: 3 or fewer, each with a number and a date]
- **Non-goals:** [fill this in: what this version will not do]

## 2. Users and scope

| Item | Answer |
|---|---|
| Primary user | [fill this in] |
| Platforms | [fill this in: iPhone, Android, web preview] |
| Account needed? | [fill this in: email and password, magic link, guest mode] |
| In scope for v1 | [fill this in: a list of features, each with a one-line "done when…"] |
| Out of scope | [fill this in] |

Write each feature as a testable line. Redy: "Workouts survive the app closing, and the timer stays accurate while the phone is locked."

## 3. Tech choices

Change a default only with a note in section 9. State the reason, not only the tool.

| Area | Choice | Reason |
|---|---|---|
| App framework | [fill this in] | [fill this in] |
| Navigation | [fill this in] | [fill this in] |
| Animation | [fill this in] | [fill this in] |
| Backend and auth | [fill this in] | [fill this in] |
| Third-party data and AI | [fill this in] | [fill this in] |
| Device features | [fill this in: camera, pedometer, haptics] | [fill this in] |

Redy: Expo SDK 58 and React Native with TypeScript, Expo Router, Reanimated 4, Supabase (Postgres, Auth, Edge Functions), Open Food Facts, Claude for photo recognition.

## 4. Design

- `P0` Colour, type, spacing, radius and touch size live in **tokens**, not in screens. Every screen works in dark and light.
- `P0` Touch targets at least 44 pt on iOS and 48 dp on Android.
- `P0` Nothing a person has to read is smaller than 13. Digits use a mono face so numbers do not jump.
- `P0` Respect Reduce Motion. Loops and decorative motion must not start when it is on.
- `P1` Motion uses a short list of named springs, and the bounciest one is kept for earned moments.
- `P1` Haptics match the action and do nothing on web.
- `P1` Decide big visual changes on side-by-side review pages (before and after), not on description alone.
- Look and feel: [fill this in: name, accent colour, font, one sentence on the mood]
  Redy: "Walkout", black with lime for the next thing to do and violet for people, Big Shoulders Display and Figtree.

## 5. Data and security

- `P0` **No secrets in the app.** Any `EXPO_PUBLIC_` variable is bundled and readable by anyone. Keep server keys in the backend's secrets and call them only from a server function.
- `P0` Row Level Security on every table, so each user reaches only their own rows. The public client key is safe only because of this.
- `P0` Server functions accept only signed-in users.
- `P0` Test accounts and auto sign-in run only in development (`__DEV__`) with a throwaway account.
- `P1` Database changes are numbered migration files, safe to run more than once, run in order after the base schema.
- Data collected and why: [fill this in]
- Retention and deletion: [fill this in]

## 6. Known traps

Check each against the new project before building. Add new ones as they appear.

| Trap | Rule | Redy source |
|---|---|---|
| Custom tab bar freezes the app | Switch tabs with the `navigateToTab` prop, not `navigation.navigate` | Expo SDK 58 |
| Auth deadlock | Never `await` Supabase calls inside `onAuthStateChange` | Supabase auth client |
| Black screen on iOS | When closing stacked modals, wait for the top one's `onDismiss` first | iOS modals |
| Wrong navigation imports | Import navigation helpers from `expo-router`, not `@react-navigation/native` | Expo Router |
| Cut-off text | Account for text before custom fonts load | Fonts |
| Unproven compiler | React Compiler is off until tested on a device | `app.json` |
| Web preview lies | Pedometer, haptics and similar features need a real phone | Web build |
| [fill this in: new trap] | [fill this in] | [fill this in] |

## 7. Quality gates

**On every change:** type check (`npx tsc --noEmit`), lint, project health check (`npx expo-doctor`).

**Release checklist**
- [ ] Every `P0` met or excepted in writing in section 9
- [ ] Tested on a real iPhone and an Android device, in dark and light, with Reduce Motion on
- [ ] No secrets in the bundle or the git history
- [ ] Access test: user A cannot read or change user B's data
- [ ] Email confirmation is turned back on (if it was off for development)
- [ ] A development or production build exists. The Expo Go app is for development only
- [ ] [fill this in: store listing, privacy policy, support contact]

## 8. Build phases

| Phase | Output | Exit test |
|---|---|---|
| 1. Define | This document, filled in | Owner signs off |
| 2. Design | Tokens and key screens | Reviewed in dark and light |
| 3. Foundation | Auth, database and security | Access test passes |
| 4. Features | Section 2 list, one at a time | Each "done when…" met |
| 5. Release | Section 7 checklist | All pass |

## 9. Decision log

| Date | Decision or exception | Reason | Approved by |
|---|---|---|---|
| [fill this in] | [fill this in] | [fill this in] | [fill this in] |

---

**Starting a project:** copy this file in and tell your builder: "Read PRD-TEMPLATE.md. Interview me on every `[fill this in]`, one question at a time. Do not write code until I approve. Treat every `P0` as a release blocker and report any you cannot meet."

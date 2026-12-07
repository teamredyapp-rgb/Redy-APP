# Handoff: Redy redesign ("Volt")

Project: Redy fitness app (Expo SDK 58, React Native, expo-router, Supabase).
Folder: `C:\Users\Mario\Documents\Programming\Personal Projects\Redy-App` (Windows only).
Branch: `feature/redesign-v2`, cut from `origin/main` at `e934603`. State checked 2026-12-07.

## Goal

Full visual redesign in the "Volt" direction (black, lime `#C6FF3D`, Red Hat Display + Red Hat Mono),
keeping every feature and flow. No logic changes in `lib/` and no database changes.

## Git

- No commits on the branch yet. All work is uncommitted: 51 changed or new entries in the working tree.
- Branch is local only: no upstream, not on `origin`. No open pull requests.
- `feature/ui-redesign` was never opened and must stay unchanged. Do not copy code from it.
- `.claude/launch.json` is in `.git/info/exclude` on purpose.

## Done (code written; how it was checked)

- Tokens and motion: `theme/tokens.ts`, `theme/index.ts`, `theme/motion.ts`. Contrast measured (text 5.0:1 or better, borders 3:1 or better).
- Shared parts: `components/ui/` (Txt, Button, IconButton, Sheet, Segmented, forms, Screen, UndoToast).
- Tab bar with a centre + log menu on every tab: `app/(tabs)/_layout.tsx`, `components/log/`.
- Today: `app/(tabs)/index.tsx`, `components/today/`. Scripted tap-through in the web build passed (opening and validation only, no saves).
- Progress with the dot orb as level gauge: `app/(tabs)/progress.tsx`, `components/VoltOrb.tsx`, `components/progress/`.
- Train, workout logger, Food, sign-in screens, onboarding, launch, Friends, Link Up, Wrapped: `app/**`, `components/{train,workout,food,auth,onboarding,social,wrapped}/`. Checked by screenshot in the web build; the workout logger was also tapped through (add exercise, log a set).
- Fonts loaded in `app/_layout.tsx`; packages added and unused 3D packages removed in `package.json`.
- `npx tsc --noEmit` and `npm run lint` both exited 0 on the last run. The repo has no test suite.
- Review pages: `design/build-1.html`, `design/build-2.html`; mockups in `design/directions*.html`, `design/orb.html`; screenshots in `design/screens/`.

## Not done

- Not committed or pushed. Blocker: waiting for Mario's go-ahead.
- Nothing that saves to the live database was tested (check-in, food, weight, XP goals, finish workout, sign-up, friends).
- No real-device check: fonts, safe areas, haptics, drag gestures, Android keyboard, camera and barcode, step counting, Reduce Motion, Wrapped share image, native alerts.
- Light mode only checked on Today.
- `lib/accountGate.tsx` changed (guest sign-up sheet presentation only, by intent). The diff was not reviewed line by line.
- Known Food gaps: a food added while the day is loading may not show until reload; undoing "Add again" before the save finishes can leave the server entry.
- `__DEV__` "Preview badge unlock" button still in `app/(tabs)/progress.tsx` (around line 208).
- Train's lime Start button sits right above the lime +. Open question: tone it down?
- `npm audit` reports vulnerabilities. Not looked at.

## Next steps

1. Review `git diff -- lib/accountGate.tsx` and confirm only presentation changed.
2. Needs user: say yes to commit on `feature/redesign-v2`, and whether `design/` goes in the commit.
3. Needs user: run `lib/migrations/002_weight_logs.sql` and `003_friends_and_link_up.sql` in Supabase. Until then weight, Friends and Link Up return 404s and show "not set up" states.
4. Needs user: check on a real iPhone and Android phone (list under Not done).
5. Test saves, only against a test database or with Mario's explicit OK.
6. Check light mode on every screen, then fix the two Food gaps.
7. Needs user: decide on the Train Start button colour.

## To resume

- Start: `npx expo start --web`, then open `http://localhost:8081` (config `redy-web` in `.claude/launch.json`; `redy-design` serves `design/` on port 4173).
- The app talks to the live Supabase project. There is no separate test database. Do not save, delete or sign up without Mario's OK.
- Commit and push only when Mario asks. No AI attribution in commits, PRs or branch names.
- Design rules: the `mobile-app-design` skill in `~/.claude/skills/mobile-app-design/`.

## Do not redo

- Direction is settled: Volt (B). Mockups A, C, D, E and F were rejected.
- The orb lives on Progress as a level gauge, not on Home. The old 3D orb, rocket and glow components are deleted on purpose.
- Fonts are Red Hat Display and Red Hat Mono. Geist and Inter were dropped after the design checker flagged them as overused.
- Deletes show an Undo toast for 5 seconds instead of a confirm dialog.
- The level chip is a 44 pt chip with a ring and "Level N" text. The old mono "LV 1" was rejected.
- Friends treats database error `42703` as "not set up on the server" (`app/friends.tsx`).
- Lint on `origin/main` had 122 problems before this work; they are fixed here, not new.

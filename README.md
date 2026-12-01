# Violin Trainer

[![Tests](https://img.shields.io/github/actions/workflow/status/Marquezino/ViolinTrainer/ci.yml?branch=main&label=tests)](https://github.com/Marquezino/ViolinTrainer/actions/workflows/ci.yml?query=branch%3Amain)
[![Open the app](https://img.shields.io/badge/app-open%20in%20browser-2ea44f)](https://marquezino.github.io/ViolinTrainer/)
[![Logic coverage](https://img.shields.io/endpoint?url=https%3A%2F%2Fmarquezino.github.io%2FViolinTrainer%2Fcoverage%2Fbadge.json)](https://marquezino.github.io/ViolinTrainer/coverage/)
[![License: MIT](https://img.shields.io/github/license/Marquezino/ViolinTrainer)](LICENSE)
[![Languages: English, Português](https://img.shields.io/badge/languages-English%20%7C%20Portugu%C3%AAs-blue)](#running-it)
[![Node 24+](https://img.shields.io/badge/node-%E2%89%A5%2024-339933?logo=node.js&logoColor=white)](.node-version)

A practice app for beginner violinists that runs in the browser. You write an exercise in [ABC notation](https://en.wikipedia.org/wiki/ABC_notation), see it as sheet music, and play it on your violin. The app listens through the microphone and moves on only when you play the right note in tune (wait mode). It shows a tuning needle, green, yellow or red feedback, fading fingering hints, and stars at the end. Each learner has a profile with a learning path of built-in units that unlock as stars are earned, two streaks, a daily minutes goal, a weekly family leaderboard, and a tuning screen before practice.

**Status:** early. The core practice loop works, has been checked by hand with a real violin, and is covered by unit and end-to-end tests with generated tones. Profiles, the learning path, streaks and backups work. The parent area (PIN) and the exercise editor come next.

## Running it

Open https://marquezino.github.io/ViolinTrainer/ in Chrome or Firefox. It is rebuilt from `main` after every change that passes the tests. Everything runs in the browser: no audio leaves your computer. The About screen shows which build you have: its version is the build date (UTC) and the commit, stamped automatically by every deploy, so there is no version number to bump by hand.

To run it locally instead (requires Node 24 or later):

```bash
npm install
npm run dev
```

Open the address it prints (usually http://localhost:5173) in Chrome or Firefox, allow the microphone, and tune to A = 440 Hz.

## Install on a tablet

Open the address above in Chrome on the tablet, then use the menu and choose Install app (or Add to home screen). The app opens full screen like any other app. It still needs the network to load; there is no offline mode yet.

## Your data and backups

Profiles and progress are stored only in the browser on that device. Clearing site data erases them. Export a backup from the settings regularly (the app reminds you), and import it to move to another device.

## Development

```bash
npm test             # unit tests (Vitest)
npm run coverage     # unit tests with a coverage report in coverage/index.html
npm run typecheck
npm run build
npm run e2e          # end-to-end tests in Chrome with a fake microphone (Playwright)
```

The coverage badge counts only the logic (`src/analysis`, `src/practice`, `src/progress`, `src/store`, and the rest outside `src/ui` and `src/audio`). The screens and the microphone glue are tested by the end-to-end tests, which coverage does not measure. The [full report](https://marquezino.github.io/ViolinTrainer/coverage/) still lists every file, and is rebuilt with each deploy.

The app is available in English and Brazilian Portuguese; it picks the language from the browser and has a language menu. To add a language, copy `src/i18n/messages/en.ts`, add the locale to `LOCALES`, `LOCALE_LABELS` (in `src/i18n/locales.ts`), the detection table there and `MESSAGES` (in `src/i18n/messages/index.ts`), then fix whatever `npm run typecheck` lists.

The design spec and implementation plans are in [`docs/superpowers/`](docs/superpowers/). Issues are tracked with [Beads](https://github.com/gastownhall/beads): run `bd ready` to see open work.

## License

[MIT](LICENSE)

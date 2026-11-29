# About screen and build version

Beads: ViolinTrainer-095. Short design.

## Why

Users had no way to see who made the app, under which license, or where to help. After a deploy
there was also no way to tell on a tablet whether it already runs the new version.

## Goals

- An **About** screen, opened from the start screen, in English and Portuguese:
  app name, version, author ("Franklin Marquezino"), "free software under the MIT License" (link to
  `LICENSE` on GitHub), an invitation to contribute with a link to the GitHub project and its issues,
  a line saying no audio leaves the device, and how to install the app on a home screen.
- A **version stamped automatically** by every build: the build date (UTC) as `YYYY.MM.DD` plus the
  short commit, e.g. `2026.11.28 (14a6ec7)`, the commit linked to that commit on GitHub.
- Install help: Android with Chrome (⋮ menu → "Install app" or "Add to Home screen"); iPhone/iPad
  with Safari (Share → "Add to Home Screen"); Mac with Safari (File → "Add to Dock"); computer with
  Chrome (install icon in the address bar). Apple's installed app keeps its own data apart from
  Safari, so the help says to move players with a backup (export in Settings, import in the app).

Non-goals: no email address; no hand-maintained version number; no changelog; no service worker
or offline mode.

## Approaches (versioning)

- **Chosen: calendar version from the build.** Fully automatic, nothing to remember, and "is it
  today's build?" is easy to check on a device. Two deploys on one day differ by commit.
- Hand-bumped `0.x.y` with a reminder: goes stale when forgotten.
- release-please: real releases and a changelog, but an extra PR to merge for every release.
  Worth it only if the app gets formal releases later.

## Design

- `src/about/build-info.ts`: pure `buildInfo(now, sha)` → `{ version, commit }` and the GitHub URLs.
  `vite.config.ts` calls it with the build time and `GITHUB_SHA` (CI) or `git rev-parse HEAD`
  (local), and injects the result as the constant `__BUILD_INFO__`. Without git the commit is
  `null` and only the date shows.
- `AboutScreen` with a back button, reached from an "About" button in the start screen header.

## Left to the builder

Wording, layout and styling with the existing tokens.

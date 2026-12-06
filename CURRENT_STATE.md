# Current State

## Status
Mystery Town is a Three Hint Quiz adventure (2026-12-06). Students explore
the town, reveal English hints, and name each mystery by speaking or typing.
A correct answer brings a 3D object to life and changes the town.

## What Exists
- The GitHub Pages site deploys from `main` in `nolancasama/draw-my-wish` via `.github/workflows/deploy-pages.yml`. [Live site](https://nolancasama.github.io/draw-my-wish/)
- Town (houses, closed bakery/cafe "coming soon", park with soccer field, hoop, stage, picnic area, pond, meadow) and an enterable Sato house interior.
- Eight main residents have seeded mystery pools in `src/data/mysteries.ts`.
  Hana and Grandpa Jiro have food, Kenta has rideable objects and animals, Mei
  and Riku have a soccer ball, Yui has a guitar, Ms. Rio has cold treats, and
  Sora and Grandma Ume have pond animals. Ben, Mrs. Kato, Mr. Mori, Aya and her
  dog remain available for optional conversations.
- 78 library objects (22 foods, juice, 40 animals, 4 vehicles, 5 sports items, guitar, 6 toys and other things), each with a 3D model and at least one use.
- The quiz panel shows three hint rows, current potential points, spoken and
  typed answer controls, a live microphone waveform, and per-hint Japanese
  help and audio replay. The resident and speech bubble stay visible beside
  the panel. The reward camera frames the resident and created object together.
- Mr. Mori offers a skippable Japanese-guided practice quiz near the entrance.
  The journal lists encountered residents, revealed hints, completed answers,
  per-resident points, the total, and progress toward the picnic.
- Local saves use schema v3 at the existing storage key. They keep mystery
  assignments, revealed hints, distinct wrong guesses, tutorial progress, and
  settings for slow voice, sound and keyboard-only play. Versions 1 and 2 keep
  completed residents, accepted objects, points, pond animals, picnic progress,
  settings, and conversation history. Old drawing entries become plain text.
- Accepted objects trigger scenes such as Hana eating, Kenta riding, and Mei and Riku playing soccer. Created animals and pond animals can talk and demonstrate abilities. Helping all eight residents triggers the picnic finale.
- The scripted full playthrough (`scripts/play.mjs <dir> all`) uses
  deterministic mysteries to exercise all eight quizzes and the picnic party.

## Current Work
None in progress. The Three Hint Quiz redesign is complete and deployed (2026-12-06).
On the Apple A18 Pro MacBook (hardware GPU), all tiers pass: unit tests (176), Tier 1 (55), visual evidence, and perf (21–30 draw calls, under 17k triangles, 60 FPS desktop). `tests/e2e/reward.spec.ts` checks the reward framing for every pool answer. A known-bad run confirmed that it fails when framing is disabled.

## Known Issues
- The Web Speech API sends audio to the browser vendor's speech service (Google in Chrome). Check school policy. Typing works independently of the service.
- Chromebook performance still needs measurement on a school device.
- The machine port registry (`~/.claude/testing/TESTING_WORKFLOW.md`) does not list 4185 yet (workflow changes are made on NolanPC).

## Next Steps
1. Classroom check of the hint wording: are the first hints too hard to guess and the third hints too easy? Adjust `src/data/mysteries.ts` (the validator test enforces truth and uniqueness).
2. More variety for Yui and Mei/Riku needs new content: another instrument model and stage scene, or a lasting basketball-hoop scene.
3. Run a classroom trial on a school Chromebook. Measure performance with `npm run e2e:perf` on the device and check microphone behaviour and readability at 1366×768.
4. Expand vocabulary beyond the 78 library objects with more classroom words, activities, and concepts.

# Current State

## Status
First playable prototype of the whole plan scope (2026-11-30): three locations (Sato house, park, pond), eight residents with challenges, four ambient residents, creature conversations, the picnic-party finale.

## What Exists
- Live on GitHub Pages: https://nolancasama.github.io/draw-my-wish/ (repo `nolancasama/draw-my-wish`, deployed by `.github/workflows/deploy-pages.yml` on every push to `main`).
- Town (houses, closed bakery/cafe "coming soon", park with soccer field, hoop, stage, picnic area, pond, meadow) and an enterable Sato house interior.
- Residents and challenges (data in `src/data/npcs.ts`):
  Hana (hidden food, investigation: broccoli), Grandpa Jiro (any food but his dislikes), Kenta (investigation -> anything he can ride), Mei and Riku (investigation: soccer ball), Yui (specific: guitar), Ms. Rio (descriptive: cold and sweet), Sora (open riddle: swims, walks, can't fly), Grandma Ume (mystery: penguin). Ambient: Ben, Mrs. Kato, Mr. Mori, Aya with her dog.
- 78 drawable objects (22 foods, juice, 40 animals, 4 vehicles, 5 sports items, guitar, 6 toys/things), each with a 3D model and at least one use.
- Speech (Web Speech API) with real waveform and typed fallback; hints; journal; settings (slow voice, sound, no-mic mode, reset); localStorage save.
- Tests (2026-11-30, Apple A18 Pro GPU via ANGLE/Metal, 1 worker): 73 unit tests pass; `npm run e2e:full` 36/36 pass in 5.3 min (34 functional, perf, visual evidence). Desktop benchmark (MacBook, not a Chromebook figure): 60 FPS vsync-capped, 13-38 draw calls, 9k-21k triangles in a busy town.
- A scripted full playthrough (`scripts/play.mjs all`) solves all eight residents and plays the picnic party with no console errors.

## Current Work
None in progress.

## Known Issues
- Recognition is weaker for dog, bear, bird, mouse, tiger (often confused with horse/panda/duck/zebra); they are never single answers, but children drawing them will see the chooser more often.
- Web Speech API sends audio to the browser vendor's speech service (Chrome: Google); check school policy. Typing works without it.
- Chromebook performance has not been measured on a real device yet (desktop benchmark only: Apple A18 Pro).
- The machine port registry (`~/.claude/testing/TESTING_WORKFLOW.md`) does not list 4185 yet (workflow changes are made on NolanPC).

## Next Steps
1. Classroom trial on a school Chromebook: FPS (`npm run e2e:perf` on the device), microphone behaviour, readability at 1366x768.
2. Retrain the sketch model with missing classroom categories (bed, piano, drums, popsicle, cucumber/tomato, rice ball) to unlock more wishes (see Magic Stationery `tools/sketch-model/`).
3. Teacher-facing journal export (conversation and drawings per student) and more residents/locations (school, shops) as data.

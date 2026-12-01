# Current State

## Status
Mystery Town is a conversation-only deduction adventure (2026-12-01). Students explore the town, ask residents questions in English, and propose answers by speaking or typing. A correct proposal brings a 3D object to life and changes the town.

## What Exists
- The GitHub Pages site deploys from `main` in `nolancasama/draw-my-wish` via `.github/workflows/deploy-pages.yml`. [Live site](https://nolancasama.github.io/draw-my-wish/)
- Town (houses, closed bakery/cafe "coming soon", park with soccer field, hoop, stage, picnic area, pond, meadow) and an enterable Sato house interior.
- Residents and challenges (data in `src/data/npcs.ts`):
  Hana (hidden food, investigation: broccoli), Grandpa Jiro (any food but his dislikes), Kenta (investigation -> anything he can ride), Mei and Riku (investigation: soccer ball), Yui (specific: guitar), Ms. Rio (descriptive: cold and sweet), Sora (open riddle: swims, walks, can't fly), Grandma Ume (mystery: penguin). Ambient: Ben, Mrs. Kato, Mr. Mori, Aya with her dog.
- 78 library objects (22 foods, juice, 40 animals, 4 vehicles, 5 sports items, guitar, 6 toys and other things), each with a 3D model and at least one use.
- Spoken and typed input, a live microphone waveform, Japanese hints, replayable conversation history, a journal, and settings for slow voice, sound, keyboard-only play, and reset. During conversations, the resident and dialogue bubble stay visible beside the right-hand history and talk controls.
- Local saves use schema v2 at the existing storage key. Version 1 saves keep progress, settings, and accepted objects. Old drawing entries become plain text in the conversation history, and obsolete state is discarded.
- Accepted objects trigger scenes such as Hana eating, Kenta riding, and Mei and Riku playing soccer. Created animals and pond animals can talk and demonstrate abilities. Helping all eight residents triggers the picnic finale.
- The scripted full playthrough (`scripts/play.mjs all`) uses English questions and proposals to exercise all eight residents and the picnic party.

## Current Work
None in progress.

## Known Issues
- The Web Speech API sends audio to the browser vendor's speech service (Google in Chrome). Check school policy. Typing works independently of the service.
- Chromebook performance still needs measurement on a school device.
- Polish: during Kenta's success the bicycle materializes at the bottom-right edge of the encounter frame, partly off-screen (seen in `05-materialize.png`, 2026-12-01). Other residents' answers appear in view (plate, hand).
- The machine port registry (`~/.claude/testing/TESTING_WORKFLOW.md`) does not list 4185 yet (workflow changes are made on NolanPC).

## Next Steps
1. Run a classroom trial on a school Chromebook. Measure performance with `npm run e2e:perf` on the device and check microphone behaviour and readability at 1366×768.
2. Expand vocabulary beyond the 78 library objects with more classroom words, activities, and concepts.

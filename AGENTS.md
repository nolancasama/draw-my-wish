# AGENTS.md - Mystery Town

A browser 3D town for Japanese grade 5–6 English learners. Explore the town,
ask residents questions, then speak or type your answer to bring it to life.
Read `CURRENT_STATE.md` and `DESIGN_DECISIONS.md` before changing anything.

## Architecture

| Area | Files | Role |
| --- | --- | --- |
| Data | `src/data/objects.ts`, `npcs.ts`, `layout.ts` | Library objects with curated properties, abilities, and uses. Residents, riddles, wishes, and town layout are data. |
| Conversation | `src/conversation/lexicon.ts`, `nlu.ts`, `engine.ts`, `encounter.ts`, `hints.ts` | Local, rule-based parsing and a truth layer that answers questions and evaluates proposals from data. Each encounter tracks scoring and history. Hints guide questions without naming answers. |
| Speech | `src/speech/input.ts` (+ `recognition.ts`, `tts.ts` copied from Magic Stationery) | Mic states, real waveform, quiet restarts through pauses, TTS echo guard, `?fakemic` scripted recogniser for tests. |
| World | `src/world/` | Renderer, merged-geometry town, rigid-skinned characters and animals (one draw call each, IK limbs), object models, nav/A*, camera, particles. |
| Game | `src/game/world.ts`, `scenes.ts`, `game.ts`, `save.ts`, `config.ts` | Living-world entities, materialization and success scenes, creature demonstrations, game flow, localStorage save migration, and tunables. |
| UI | `src/ui/view.ts`, `styles.css`, `index.html` | Dialogue bubble, conversation history, and talk controls over the live scene. |

A challenge completes only when the truth layer accepts a verbal proposal,
spoken or typed. NPC answers must agree with `npcs.ts` and `objects.ts`.
Every library object has a model and a use. Student guidance is in Japanese
and conversation content is in English.

## Testing

Follow the machine-wide workflow (`~/.claude/testing/TESTING_WORKFLOW.md`).
The repository contains the reusable kit in `tests/support/`.

The preview port is **4185** (registered here as the next free port), or
**4285** in a git worktree. `PREVIEW_PORT` overrides it. Global setup checks
the served HTML against `dist/index.html` (`WRONG_SERVER` on mismatch) and
logs `[WebGL UNMASKED_RENDERER]`. Chromium runs with a fake microphone
(`--use-fake-device-for-media-stream`, a steady tone) so the waveform is
testable; speech results come from the `?fakemic` scripted recogniser.

All browser runs go through the npm scripts (they take the machine-wide test
lock before building). Viewport 1366 x 768, DSF 1, 1 worker.

| Tier / check | Command | Scope |
| --- | --- | --- |
| Unit | `npm test` | `src/**/*.test.ts` covers conversation rules, scoring, hints, and object data |
| Types | `npm run typecheck` | TypeScript |
| 1 Functional | `npm run e2e` | `tests/e2e/` |
| 2 Visual | `npm run e2e:visual` | `tests/visual/` evidence screenshots in `test-results/evidence/<renderer>/` (no baselines) |
| 3 Performance | `npm run e2e:perf` | `tests/perf/` draw calls, triangles, desktop FPS (label the machine) |
| 4 Full | `npm run e2e:full` | all tiers |
| Kit | `npm run test:kit` | lock and server identity self-tests |

Run a single spec with `npm run e2e -- tests/e2e/deduction.spec.ts`.

### Test map

| Spec | Coverage | Source areas |
| --- | --- | --- |
| `src/conversation/conversation.test.ts` | Intent parsing, question and proposal distinction, open/descriptive/riddle/mystery rules, scoring and hint limits, hidden answers, models and uses for all library objects | `src/conversation/`, `src/data/`, `src/world/`, `src/game/scenes.ts` |
| `tests/e2e/explore.spec.ts` | Keys and tap movement, Talk/Go in/Go out actions, house door, ambient walkers, need marks, draw-call/triangle budget | `src/game/game.ts`, `src/game/world.ts`, `src/world/` |
| `tests/e2e/conversation.spec.ts` | Restored history, replay and scroll, progressive hints that hide answers and cannot solve wishes, microphone cancellation on hint open, varied phrasing, recasts, repeat scoring, ambient chat | `src/conversation/`, `src/ui/`, `src/game/game.ts` |
| `tests/e2e/deduction.spec.ts` | Spoken success and eating scene, points and reload, immediate correct proposal, ordinary questions, wrong proposals, no speech result, duplicate submission guard, multiple riddle answers, descriptive wish, creature abilities | `src/conversation/engine.ts`, `src/game/game.ts`, `src/game/scenes.ts`, `src/game/save.ts`, `src/ui/` |
| `tests/e2e/save.spec.ts` | v1 save migration, restored progress, and legacy history display | `src/game/save.ts`, `src/ui/view.ts` |
| `tests/e2e/speech.spec.ts` | Mic state sequence (listening only after audio start), no-speech message without penalty, waveform follows the real (fake-device) signal, microphone-free typing path | `src/speech/`, `src/ui/view.ts` |
| `tests/e2e/layout.spec.ts` | At 1366×768, residents are visible head-to-feet in town and indoors. Dialogue and hint panels leave the resident visible. | `src/world/camera.ts`, `src/ui/`, `src/game/game.ts` (`frameTalk`) |
| `tests/e2e/scenes.spec.ts` | Soccer starts, Kenta rides then joins, scenes rebuild after reload, and Grandpa responds to food he dislikes | `src/game/scenes.ts`, `src/game/game.ts` (`applyCompleted`), `src/game/save.ts` |
| `tests/perf/perf.spec.ts` | Busy town: draw calls < 120, triangles < 350k, desktop FPS sanity | world and scene content |
| `tests/visual/evidence.spec.ts` | Screenshots of the talk view, wrong proposal, materialization, completed scene, and picnic finale | UI, camera, models |

Run **all of Tier 1** after changes to the game loop, input, save, speech,
conversation engine, renderer/camera, UI shell, build
config or test setup. Otherwise run the mapped specs.

### Dev scripts (through the lock)

- Capture a scripted deduction playthrough with `node tests/support/test-lock.mjs -- "npm run build && node scripts/play.mjs <dir> <kenta|hana|pond|all>"`. The `all` scenario helps every resident and plays the picnic party.
- Capture a model and pose lineup (`lineup.html`) with `node tests/support/test-lock.mjs -- "node scripts/shots.mjs <dir> chars poses town interior objects animals"`.

## Deployment

Pushing to `main` runs `.github/workflows/deploy-pages.yml`, which installs
dependencies, runs unit tests, builds, and publishes to GitHub Pages. The
relative `base` in `vite.config.ts` supports the repository sub-path.
[Live site](https://nolancasama.github.io/draw-my-wish/)

After a deploy, check the live site with
`node tests/support/test-lock.mjs -- "node scripts/smoke.mjs https://nolancasama.github.io/draw-my-wish/"`
(loads the game, helps Yui by conversation, and fails on console errors).

## Working rules

- Record meaningful product, UX, and architecture decisions in `DESIGN_DECISIONS.md`.
  Update `CURRENT_STATE.md` when features, known problems, or next steps change.
- Add residents/objects as data. An object may only join the library if the
  object has a model in `world/models.ts` or `world/animals.ts` and a use in
  `game/scenes.ts`.
- Animal abilities are kid-level facts (`true`, `false`, or `"some"`).
  Keep them truthful. Riddles accept `"some"` as "can".

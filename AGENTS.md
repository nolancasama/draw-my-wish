# AGENTS.md - Draw My Wish

A browser 3D town for Japanese grade 5-6 English learners: talk to residents
(speech or typing), find out what they want, draw it, and watch it come to
life. Read `CURRENT_STATE.md` (what is true now) and `DESIGN_DECISIONS.md`
(why) before changing anything.

## Architecture

| Area | Files | Role |
| --- | --- | --- |
| Data | `src/data/objects.ts`, `npcs.ts`, `layout.ts` | The object library (every entry is a real sketch-model label with curated properties, abilities and uses), residents (likes, abilities, challenges), town layout. New residents, riddles and wishes are data. |
| Conversation | `src/conversation/lexicon.ts`, `nlu.ts`, `engine.ts`, `encounter.ts`, `hints.ts` | Rule-based understanding (no AI service); the **truth layer** that answers only from data and judges drawings; scoring and history per encounter; hints that never name the answer. |
| Recognition | `src/recognition/` | Quick, Draw! CNN (copied from Magic Stationery, unchanged) and `policy.ts`, which is **target-agnostic**: it only says what was drawn (sure / chooser of the model's own guesses / unclear). |
| Speech | `src/speech/input.ts` (+ `recognition.ts`, `tts.ts` copied from Magic Stationery) | Mic states, real waveform, quiet restarts through pauses, TTS echo guard, `?fakemic` scripted recogniser for tests. |
| World | `src/world/` | Renderer, merged-geometry town, rigid-skinned characters and animals (one draw call each, IK limbs), object models, nav/A*, camera, particles. |
| Game | `src/game/world.ts`, `scenes.ts`, `game.ts`, `save.ts`, `config.ts` | Living-world entities; what things do (eat, ride, play, demonstrate...); the flow; localStorage save; tunables. |
| UI | `src/ui/view.ts`, `drawpad.ts`, `styles.css`, `index.html` | Floating panels over the live scene. |

Invariants: a challenge completes only when `judge()` accepts a recognised
object; the recogniser never sees the target; NPC answers never contradict
`npcs.ts`/`objects.ts`; every library object has a model and a use; the
Japanese in hints and statuses is for the student, English is the content.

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
| Unit | `npm test` | `src/**/*.test.ts`: conversation rules, scoring, hints, object data, recognition on held-out drawings |
| Types | `npm run typecheck` | TypeScript |
| 1 Functional | `npm run e2e` | `tests/e2e/` (~4 min) |
| 2 Visual | `npm run e2e:visual` | `tests/visual/` evidence screenshots in `test-results/evidence/<renderer>/` (no baselines) |
| 3 Performance | `npm run e2e:perf` | `tests/perf/` draw calls, triangles, desktop FPS (label the machine) |
| 4 Full | `npm run e2e:full` | all tiers |
| Kit | `npm run test:kit` | lock and server identity self-tests |

A single spec: `npm run e2e -- tests/e2e/drawing.spec.ts`.

### Test map

| Spec | Coverage | Source areas |
| --- | --- | --- |
| `src/conversation/conversation.test.ts` | ~50 phrasings to intents, likes-vs-wants consistency, every open/descriptive/riddle/mystery rule, scoring anti-exploit (guesser vs communicator, repeats, cap, hint factor), hints never naming answers, object data integrity | `src/conversation/`, `src/data/` |
| `src/recognition/recognition.test.ts` | Held-out Quick, Draw! drawings: every single-answer target >= 75% reachable, every open challenge has >= 2 well-recognised answers, scribbles unclear, chooser only offers ranked labels | `src/recognition/`, `src/data/objects.ts`, `public/models/` |
| `tests/e2e/explore.spec.ts` | Keys and tap movement, Talk/Go in/Go out actions, house door, ambient walkers, need marks, draw-call/triangle budget | `src/game/game.ts`, `src/game/world.ts`, `src/world/` |
| `tests/e2e/conversation.spec.ts` | Locked canvas until a useful question, history restored on return, replay and scroll, hints (Japanese first, 4 steps, no answer, known topics drop out), hint opening stops recording, varied phrasing and recasts, repeat gives no points, ambient chat and gifts | `src/conversation/`, `src/ui/`, `src/game/game.ts` |
| `tests/e2e/drawing.spec.ts` | Wrong drawing reply/leftover/no life lost, right drawing success/points/persistence after reload, scribble = recognition failure, chooser offers model guesses, open riddle, descriptive wish, creature ability talk | `src/recognition/`, `src/conversation/engine.ts`, `src/game/scenes.ts`, `src/game/save.ts`, `src/ui/drawpad.ts` |
| `tests/e2e/speech.spec.ts` | Mic state sequence (listening only after audio start), no-speech message without penalty, waveform follows the real (fake-device) signal, microphone-free typing path | `src/speech/`, `src/ui/view.ts` |
| `tests/e2e/layout.spec.ts` | 1366x768: residents framed head-to-feet between the panels (town and house), panel sizes | `src/world/camera.ts`, `src/ui/styles.css`, `src/game/game.ts` (`frameTalk`) |
| `tests/e2e/scenes.spec.ts` | Soccer starts, Kenta rides then joins, rebuilt after reload; leftover cap; Grandpa's dislikes | `src/game/scenes.ts`, `src/game/game.ts` (`applyCompleted`), `src/game/save.ts` |
| `tests/perf/perf.spec.ts` | Busy town: draw calls < 120, triangles < 350k, desktop FPS sanity | world and scene content |
| `tests/visual/evidence.spec.ts` | Key-moment screenshots for review | UI, camera, models |

Run **all of Tier 1** after changes to the game loop, input, save, speech,
conversation engine, recognition pipeline, renderer/camera, UI shell, build
config or test setup. Otherwise run the mapped specs.

### Dev scripts (through the lock)

- `node tests/support/test-lock.mjs -- "npm run build && node scripts/play.mjs <dir> <kenta|hana|pond|all>"`: scripted playthrough with screenshots (`all` solves every resident and plays the picnic party).
- `node tests/support/test-lock.mjs -- "node scripts/shots.mjs <dir> chars poses town interior objects animals"`: model/pose lineup (`lineup.html`).
- `node tests/support/test-lock.mjs -- "npm run build && node scripts/recog-check.mjs [labels]"`: in-browser recognition of the fixture drawings drawn with real mouse strokes.

### Recognition data (outside the repo)

`node tools/fetch-heldout.mjs <dir>` downloads held-out Quick, Draw! samples
(Google, CC BY 4.0; past the 3.5 MB prefix the model was trained on).
`tools/eval-recognition.ts`, `tools/dump-rankings.ts` + `tools/sweep-policy.ts`
measure and tune `ID_POLICY`; `tools/build-fixtures.ts` rebuilds
`tests/fixtures/` (unpicked sample + exemplars + special cases).

## Deployment

Pushing to `main` runs `.github/workflows/deploy-pages.yml`: `npm ci`, unit
tests, build, then GitHub Pages (repository public, Pages source "GitHub
Actions"). Live: https://nolancasama.github.io/draw-my-wish/ (relative `base`
in `vite.config.ts`, so the build works under the sub-path). After a deploy,
check the live site with
`node tests/support/test-lock.mjs -- "node scripts/smoke.mjs https://nolancasama.github.io/draw-my-wish/"`
(loads, helps Yui with a real drawing, fails on console errors).

## Working rules

- Record meaningful product/UX/architecture decisions in `DESIGN_DECISIONS.md`;
  update `CURRENT_STATE.md` when features, known problems or next steps change.
- Add residents/objects as data. An object may only join the library if the
  sketch model recognises it, it has a model in `world/models.ts` or
  `world/animals.ts`, and a use in `game/scenes.ts`.
- Animal abilities are kid-level facts (`true` / `false` / `"some"`); keep
  them truthful, and remember riddles accept `"some"` as "can".

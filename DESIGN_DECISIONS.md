# Design Decisions

This file records meaningful product, UX, visual, architectural, or behavioral decisions for this project.

For each significant decision, record:

- Date
- What was decided or changed
- Why
- Previous approach, if relevant
- Rejected alternatives, if useful

Only record decisions that may be useful to understand later.

Do NOT record:
- trivial UI adjustments
- routine bug fixes
- formatting changes
- mechanical refactors with no design consequence
- every individual code modification

Git is the source of truth for detailed code-change history.

A useful rule:

> If a future developer or AI could reasonably ask, "Why is it designed this way?", record the answer here.

---

## 2026-11-30 - Initial build (from the "Draw My Wish - Initial Game Development" plan)

This section records the initial prototype. The drawing and leftover mechanics described here were superseded on 2026-12-01 by conversation-only deduction.

### Recognition: reuse the Magic Stationery Quick, Draw! model
- **What:** copied Magic Stationery's 138-class CNN (`public/models/sketch-model.bin`, int8, plain-TS inference) and its stroke/raster/recognizer code unchanged. Every library object is one of its labels (verified by unit test).
- **Why:** a proven, classroom-tested pipeline (test top-1 80%, top-3 93%) that already covers nearly every food, animal, sport, vehicle and toy the three locations need. Training a new model would cost hours and add no needed category.
- **Not in the dataset/model:** cucumber, tomato, rice and other Japanese foods, bed, piano, drums, popsicle. They are *talk-only* words (NPCs like/dislike/discuss them truthfully) until a retrain adds them.
- **cup + mug -> "juice":** the model confuses them (23% sure-but-wrong) and children draw either for a drink.

### Identity policy is target-agnostic (no "pen helps")
- **What:** `policy.ts` decides only *what* was drawn: sure (p >= 0.8 and a 0.5 lead), a chooser of the model's own top guesses (best >= 0.12), or unclear. Tuned on held-out drawings (`tools/sweep-policy.ts`): 60% sure, 3.6% sure-but-wrong, 89% sure or offered.
- **Rejected:** Magic Stationery's "the third miss is accepted with the pen's help" - it silently turns drawings into the answer, which this plan forbids. Recognition failures (scribbles, too little ink) cost nothing; only identified wrong drawings count as attempts.

### No AI service in v1: rule-based understanding + a truth layer
- **What:** `nlu.ts` parses intents/entities locally (contractions, ASR slips like "can eat swim", fragments, best of 8 recogniser alternatives); `engine.ts` answers only from `npcs.ts`/`objects.ts` and alone decides acceptance.
- **Why:** children's speech never leaves the browser beyond the browser's own speech service; no credentials; works offline; deterministic and testable; answers cannot drift. An AI parser could later be added *in front of* the truth layer, never as the judge.

### "It" can be one thing or a set
- Open, descriptive and riddle challenges answer property questions over *every* library object that satisfies them: all yes -> "Yes", all no -> "No", mixed -> "It can be! Many answers are OK." No property is invented and no legitimate answer is rejected.
- Animal abilities are kid-level facts with three values (`true`, `false`, `"some"` = "a little"); riddles accept `"some"` as "can" (a lion *can* swim a little, so it fits "It can swim").

### Scoring (configurable in `game/config.ts`)
- 40 solution / 30 English / 20 clues / 10 efficiency per resident, as planned, with these rules: English points only for new, understood questions (full 6, partial 4, one word 2; repeats and noise 0; read-from-hint half; tapping a hint sentence 0); clues only from *questions* (facts given away by wrong-drawing feedback don't count); efficiency drops 3 per *identified* wrong drawing.
- **Changed from the plan:** "speed and efficiency" is measured in wrong drawings, not time, so slow careful speakers and microphone trouble are never penalised. A pure guesser scores ~40-50, a communicator ~85-95 (unit-tested).

### Conversation flow
- The canvas is locked ("Talk first!") only for investigations and the mystery riddle (Hana, Kenta, Mei, Ume); stated wishes (Yui, Rio, Grandpa, Sora's riddle) open at once.
- Hints: up to three topics, Japanese first, then key words, a gapped sentence, the full question; topics already answered disappear; example words never name an answer (unit-tested). Opening hints aborts recording.
- Short or non-standard questions are answered with the full form modelled first ("Can it fly? No, it can't.").
- Microphone: press to start, press to finish; "Listening" only after the recogniser reports audio; continuous recognition restarted quietly through pauses; a 3.5 s silence after speech finishes the turn; NPC voice cancelled with a 350 ms tail before listening. Typing is always one tap away and becomes the main input ("マイクなしモード") when the mic is denied or unavailable.

### World and rendering for school Chromebooks
- One shared flat vertex-colour Lambert material; characters and animals are single rigidly skinned meshes (one draw call each) posed procedurally with two-bone IK (hands really reach mouths/handlebars, feet stay on pedals); the static town is merged into 32 m chunks; blob shadows instead of shadow maps; adaptive render scale. ~60-110 draw calls.
- Exploring uses a fixed, north-facing camera (arrow keys never change meaning) and everything faces it. Encounters frame the resident head-to-feet inside the free area between the panels, computed from the panel rectangles; the player avatar is hidden while talking (the resident talks to the camera).
- The Sato house interior is a separate area built far away and shown instead of the town.

### Living town
- Unwanted creations stay (max 6, oldest fades away); water animals float to the pond; up to two leftover pets follow the player; a leftover car gets a driver (Mr. Mori); walkers snack on leftover food they like.
- Every success leaves a lasting scene: Kenta rides a park loop, then joins the soccer game once Mei and Riku have a ball; Yui plays on stage (audible nearby); pond animals stay; Hana and Grandpa are content.
- **The conclusion:** when all eight residents are helped, a picnic-party cinematic tours the creations (accepted foods are eaten again at the picnic). Rejected alternative: a larger story with more steps - the plan asks only for the feeling of interconnected scenes.

### Project setup
- Preview port **4185** (next free in the machine registry; worktrees 4285). The registry table lives in the workflow repo, which is changed only on NolanPC, so it has not been updated from this machine.

### Waveform shows the raw microphone signal (2026-11-30)
- The waveform's audio tap requests the microphone with echo cancellation, noise suppression and auto gain **off**, and its audio context is created inside the student's press. Speech recognition keeps its own processed capture.
- **Why:** the plan requires the waveform to respond to actual input; with noise suppression on, steady sounds were flattened and the display under-reported what the microphone heard.

## 2026-12-01 - Conversation-only deduction (slice 1)

- With drawing removed from the design, English conversation is the whole core loop. Students ask questions to learn clues and make spoken or typed proposals to solve a challenge. An identity or want proposal can complete a challenge immediately. Grandma Ume's mystery takes identity proposals only. The rule-based truth layer evaluates every answer against the existing challenge data.
- Proposals earn at most 6 communication points per encounter (`guessCommCap`), so guessing alone cannot earn the English score. Only incorrect proposals for library objects or mapped activities count against efficiency. Questions, unknown words, talk-only words and speech failures carry no wrong-answer penalty. Feedback from incorrect proposals earns no discovery credit.
- A valid talk-only answer earns praise and a request for another answer. Completion requires a library object with a 3D model.
- Yui describes the instrument and offers a clue about strings. Her opening, revisit, and want line leave the answer for the student to deduce. The plan's scripted “No, I can't” for piano was rejected because Yui can play piano in the resident data.
- This slice implements conversation and scoring. The game, interface, and save migration follow in slice 2.

## 2026-12-01 - Conversation-only deduction (slice 2)

- The display title is Mystery Town. Drawing input and the sketch model were removed so English conversation is the entire play loop. After the truth layer accepts a spoken or typed proposal, the resident confirms it aloud, the object appears through the existing magical effect, and the success scene and scorecard follow. The game locks input for the transition so each success runs once.
- Wrong proposals stay in the conversation. Removing leftover creations keeps a guess from changing the world and ties visible changes to helping a resident. Ambient residents remain available for conversation. Accepted objects and pond animals still support creature conversations and ability demonstrations.
- Save schema v2 keeps the storage key `draw-my-wish.save.v1` so existing classrooms retain progress. Migration preserves encounter records, score, accepted objects, pond animals, picnic progress, and settings. It converts old drawing entries to muted text and discards thumbnails, unlock and canvas state, and leftovers.
- During conversation the full-screen world frames the resident toward the center-left, with the current dialogue bubble above. The right-side history sits above the microphone, text input, and hint controls. Hints open on the right so students can read them and still see the resident.

## 2026-12-06 - Three Hint Quiz (スリーヒントクイズ) replaces mandatory investigation

The core loop is now **explore → meet a resident → read English hints → name the mystery object → bring it to life**. Free-form questioning is no longer required to progress. The 3D town, characters, object library, materialization, reward scenes, journal, and picnic finale stay.

**Accepted from the brief:** three fixed hints per mystery, revealed one at a time with **Next Hint**. An answer can be submitted at any time. A wrong answer never reveals the next hint. Scoring is 100/75/50 points for 1/2/3 hints, minus 10 per recognized wrong guess, with a minimum of 10. There are no timers or lives. Spoken answers, typed answers and the microphone-free mode all remain. Japanese help appears per hint, is hidden by default, and costs nothing. Each new hint is read aloud once with TTS and can be replayed. The pages show no pictures of the answer before it is solved. The panel is compact and the resident stays visible. Hints use elementary-level patterns. Each new game draws a mystery for every resident, and the draw is saved. There is a hands-on tutorial and the save schema is migrated.

**Modified or added (and why):**
- **Each hint is structured as well as written.** Every hint has English text, Japanese text, and a machine-checkable *fact*, using the same vocabulary as `Constraint` and the object properties (kind, tag, colour, size, can/can't, has a part, uses, lives, eats, sweet or cold, and so on). The fact layer is used for three things:
  1. A unit test proves that the target satisfies all three facts. Any **other library object** that satisfies them all must be listed in the mystery's `alsoAccept` *and* be compatible with that resident's reward scene. Otherwise the hints must be rewritten. This enforces the brief's rule "don't reject a logically valid answer" mechanically instead of by hand.
  2. Wrong-answer feedback comes from the first **revealed** hint the guess contradicts ("A duck can fly!"). Locked hints are never used, so feedback cannot leak new information.
  3. A wrong guess that fits every revealed hint gets "Good idea! But it's not that one." This rewards sensible deduction.
- **A recognized wrong guess** is a library object or a known talk-only noun that does not fit the answer. Unknown words, empty input, speech failures, questions ("Can it swim?"), and **repeating the same wrong guess** cost nothing. A talk-only word that fits all revealed hints gets praise and a request for another answer, with no penalty, as before.
- **Mystery pools follow the reward scenes, not the brief's wish for three of everything.** The library has one instrument (guitar), and the soccer game is the only lasting ball scene. Yui (guitar) and Mei and Riku (soccer ball) therefore keep one answer each, with **three alternative hint sets** so replays still differ. Kenta: bicycle, skateboard, horse (all child-rideable and supported by his ride loop). Hana and Grandpa Jiro draw from food pools (Jiro never gets a food he dislikes). Rio draws from cold, sweet treats (ice cream, juice, watermelon). Sora and Grandma Ume draw from pond animals. **No answer repeats between residents in one game.** New instrument or ball scenes are future content and are not forced into this change.
- **Determinism for tests:** mystery selection uses a seeded RNG. The seed is stored in the save, and `?seed=N` (tests) and a `?mystery=npc:id` dev override are supported.
- **Tutorial:** an ambient resident near the start hosts a practice mystery. The instructions are in Japanese and the hints and answer are in English. Each step waits for the action itself (approach, Talk, Next Hint, replay audio, Japanese help, answer). The replay step completes on tap even when voice is off. Practice points are shown but not added to the score. A visible **スキップ** button lets a teacher skip the tutorial for repeat classes. Migrated saves that already have progress count the tutorial as done.
- **Old saves:** completed residents keep their accepted object, their lasting scene and their **old per-resident score** (the old 0–100 scale is close enough to the new one). Unfinished residents get a fresh mystery assignment.
- **Camera:** during the reward sequence the camera frames the bounds of *both* the resident and the materialized object inside the free area beside the panel. This fixes Kenta's bicycle drifting off-screen. It is checked for every pool item, not only the bicycle.
- **Kept but no longer required:** the rule-based conversation engine still handles ambient residents, animals, and optional chat after a mystery is solved. Its noun recognition serves answer matching. The investigative hints panel and the communication/clue scoring are removed from the quiz.

**Rejected:** more objects in a resident's pool than their scene supports (the brief forbids this too). Automatically revealing the next hint after a wrong answer (the brief forbids it). Using an AI service for answer judging (no backend; the rule-based layer is deterministic).

**Slice 1 implementation**

- Mr. Mori hosts the banana practice quiz near the town entrance. The fruit, colour and shape hints identify one library answer.
- A mystery reserves all its accepted answers during the draw. This also prevents a valid alternative from being assigned to another resident. The draw reserves previously accepted objects when migrating a save.
- Speech recognition checks all alternatives for a correct answer, then uses the first recognized guess if none is correct. When a talk-only guess has no known conflict with the revealed hints, it gets an encouraging reply. Missing dictionary facts cannot establish a contradiction.
- Save v3 preserves conversation history and the existing cumulative score. Completed legacy residents keep their accepted object and a total from their saved score breakdown. Unfinished residents get new quiz state. The temporary persistence adapter keeps the current dialogue playable until Slice 2 connects the quiz and its URL overrides.

**Slice 2 implementation (game flow, UI, review corrections)**

- Practice wrong guesses are free. The practice host's points show as "れんしゅうポイント" and are not added to the score, matching "do not permanently penalize tutorial mistakes."
- "You can ride it." is also true for the car and sailboat, since children ride in a car and on a boat. The old fact check gave the false reply "You can't ride a car!". Kenta's skateboard hints changed to *You can ride it. / It has four wheels. / It's small.* so the car is still excluded by fact, not by a technicality.
- Reviewed hint wording: "It isn't very big." (not "It isn't big, and it isn't small."), "It lives in the pond." (not "at the pond"), a guitar set that opens with "It isn't round." instead of "It doesn't have wheels.", and a soccer-ball set that uses "It can roll." instead of "It can float."
- The reward framing stays on from materialization until the points close for the in-place scenes **and Kenta's ride**. It follows the moving resident and the bike beside the panel, replacing the old follow shot that ignored the panel. Mei and Riku (soccer field) and the pond animals keep their wide scene shots after the object appears.
- After a correct answer the resident confirms ("That's right! It's a bicycle!"), the object appears and is used, the resident thanks the player ("Thank you! I like my bicycle!"; Mei and Riku say "We like our..."), and the earned points show in the panel for 3 s before exploring resumes. The old separate score card was removed.
- Empty submissions show a Japanese/English nudge in the panel and cost nothing. Questions get "What do you think it is?"

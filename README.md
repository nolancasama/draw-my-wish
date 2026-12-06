# Mystery Town

Use Chrome or Edge with a microphone or keyboard. [Play Mystery Town](https://nolancasama.github.io/draw-my-wish/)

A browser 3D town for Japanese elementary school English learners (grades 5-6).
Explore the town and play Three Hint Quiz (スリーヒントクイズ) with eight
residents. Read or listen to the first English hint, then speak or type a
guess such as “Is it a guitar?” Reveal another hint whenever you need it.
When a resident accepts your answer, the object appears and the resident uses
it. Solve all eight mysteries to unlock the picnic party.

## Run

```sh
npm install
npm run dev        # http://localhost:5185
npm run build && npm run preview   # production build on port 4185
```

The game switches to マイクなしモード when the microphone is unavailable or
blocked. Development URL options include `?reset` to clear saved progress,
`?test` for instant dialogue, and `?fakemic` for scripted speech input. To
reproduce a new game, use `?seed=314`. To select a specific mystery in a fresh
save, add `&mystery=kenta:kenta-bicycle`. Repeat `mystery` for multiple residents.

## Controls

- Walk with the arrow keys or WASD, or tap the ground. Press Space or Enter,
  select the Talk button, or tap a nearby resident to talk.
- Start with Mr. Mori's practice quiz near the entrance. Follow the Japanese
  instructions or select スキップ to explore right away.
- In a quiz, select 次のヒント / Next Hint to show another clue. Each revealed
  hint has a replay button and a Japanese translation toggle.
- Press the microphone button to start or finish speaking, or type in English
  and submit your answer. Solving with one, two, or three hints earns 100, 75,
  or 50 points before deductions. Each distinct recognized wrong guess costs
  10 points, with a minimum of 10 earned points. Practice is free.
- Open ノート / Journal to check your total, revealed hints, and solved answers.
  Ambient residents, animals, and residents you already helped can still chat.

## Privacy and safety notes for schools

- Players can start without an account. Mystery assignments, quiz progress,
  and conversation history are stored in the browser's localStorage on that
  device.
- Quiz judging and conversation understanding run locally in the page. Speech-to-text uses
  the browser's built-in Web Speech API, which in Chrome sends audio to
  Google's speech service. To use the keyboard only, switch on
  マイクなしモード in Settings.

## Credits

- Speech recognition and text-to-speech adapters reuse code from Magic Stationery.
- The Nunito font (SIL Open Font License) is provided via @fontsource.
- All models, sounds and art are generated in code.

See `AGENTS.md` for architecture and testing, `DESIGN_DECISIONS.md` for why
things are the way they are, and `CURRENT_STATE.md` for status.

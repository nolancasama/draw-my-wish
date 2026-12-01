# Mystery Town

Use Chrome or Edge with a microphone or keyboard. [Play Mystery Town](https://nolancasama.github.io/draw-my-wish/)

A browser 3D town for Japanese elementary school English learners (grades 5-6).
Residents need something - a hungry girl at an empty plate, kids waiting on a
soccer field with no ball, a musician on an empty stage, a riddle by the pond.
Explore the town, talk to residents, and ask questions in English to learn
what they want. Speak or type your answer using a question such as “Is it a
guitar?” or “Do you want an apple?” When a resident accepts your answer, the
object appears and changes the town. Help all eight residents to unlock the
picnic party.

## Run

```sh
npm install
npm run dev        # http://localhost:5185
npm run build && npm run preview   # production build on port 4185
```

The game switches to マイクなしモード when the microphone is unavailable or
blocked. Development URL options include `?reset` to clear saved progress,
`?test` for instant dialogue, and `?fakemic` for scripted speech input.

## Controls

- Walk with the arrow keys or WASD, or tap the ground. Press Space or Enter,
  select the Talk button, or tap a nearby resident to talk.
- In a conversation, press the microphone button to start or finish
  speaking. Use the keyboard button to type, the lightbulb for hints,
  or a resident's line in the history to hear it again.

## Privacy and safety notes for schools

- Players can start without an account. Progress and conversation history are
  stored in the browser's localStorage on that device.
- Conversation understanding runs locally in the page. Speech-to-text uses
  the browser's built-in Web Speech API, which in Chrome sends audio to
  Google's speech service. To use the keyboard only, switch on
  マイクなしモード in Settings.

## Credits

- Speech recognition and text-to-speech adapters reuse code from Magic Stationery.
- The Nunito font (SIL Open Font License) is provided via @fontsource.
- All models, sounds and art are generated in code.

See `AGENTS.md` for architecture and testing, `DESIGN_DECISIONS.md` for why
things are the way they are, and `CURRENT_STATE.md` for status.

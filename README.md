# Draw My Wish

Ask in English. Draw the missing piece. Watch it come to life.

**Play:** https://nolancasama.github.io/draw-my-wish/ (Chrome or Edge; a microphone is optional)

A browser 3D town for Japanese elementary school English learners (grades 5-6).
Residents need something - a hungry girl at an empty plate, kids waiting on a
soccer field with no ball, a musician on an empty stage, a riddle by the pond.
Students find out what they want by asking questions in English (spoken or
typed), then draw it. A real sketch recogniser identifies the drawing; the
resident reacts in English; the right thing comes to life and the town stays
changed. Help everyone and the town holds a picnic party.

## Run

```sh
npm install
npm run dev        # http://localhost:5185
npm run build && npm run preview   # production build on port 4185
```

Chrome or Edge on a Chromebook/PC. A microphone is optional: typing works
everywhere (the game switches to "マイクなしモード" by itself when the mic is
blocked). URL options for development: `?reset` (clear saved progress),
`?test` (instant voice), `?fakemic` (scripted speech recogniser).

## Controls

- Walk: arrow keys / WASD, or tap/click the ground. Talk: Space, Enter or the
  Talk button near someone (or tap them).
- In a conversation: the microphone button (press to start, press to finish),
  the 💡 hint button, the ⌨️ keyboard to type, and the drawing panel
  (Undo, Eraser, Clear, Make it!).

## Privacy and safety notes for schools

- No accounts, no names or personal information are asked for or stored.
  Progress is kept only in the browser's localStorage on that device.
- Conversation understanding runs locally in the page; there is no AI chat
  service. Speech-to-text uses the browser's built-in Web Speech API, which in
  Chrome sends the audio to Google's speech service. If that is not allowed,
  turn on "No microphone (type)" in Settings.

## Credits

- Drawing recognition: a small CNN trained on the
  [Quick, Draw! dataset](https://github.com/googlecreativelab/quickdraw-dataset)
  (Google, CC BY 4.0), reused from the Magic Stationery project.
- Font: Nunito (SIL Open Font License) via @fontsource.
- All models, sounds and art are generated in code.

See `AGENTS.md` for architecture and testing, `DESIGN_DECISIONS.md` for why
things are the way they are, and `CURRENT_STATE.md` for status.

import "@fontsource/nunito/600.css";
import "@fontsource/nunito/800.css";
import "@fontsource/nunito/900.css";
import "./ui/styles.css";
import { Game } from "./game/game.ts";

const params = new URLSearchParams(location.search);
const game = new Game({ test: params.has("test"), fakeMic: params.has("fakemic") });

declare global {
  interface Window {
    /** Test and diagnostics API (set once the game has booted). */
    __dmw: ReturnType<Game["testApi"]>;
    __dmwReady?: boolean;
  }
}

if (params.has("reset")) {
  try {
    localStorage.clear();
  } catch {
    /* ignore */
  }
}

game
  .boot()
  .then(() => {
    window.__dmw = game.testApi();
    window.__dmwReady = true;
  })
  .catch((err: unknown) => {
    console.error(err);
    const start = document.getElementById("startBtn");
    if (start) start.textContent = "Sorry - the game could not load. Please reload. / 読み込めませんでした";
  });

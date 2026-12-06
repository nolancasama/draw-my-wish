// Smoke test of a deployed (or local) build: loads the game, starts it, talks
// to Yui and solves her Three Hint Quiz through the typing UI.
//   node tests/support/test-lock.mjs -- "node scripts/smoke.mjs https://nolancasama.github.io/draw-my-wish/"
// Exits non-zero on failure or console errors.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";

const url = process.argv[2];
if (!url) {
  console.error("usage: node scripts/smoke.mjs <game url>");
  process.exit(2);
}
const browser = await chromium.launch({ channel: "chromium" });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(e.message));
let ok = false;

async function precondition(description, reach) {
  try {
    await reach();
  } catch (error) {
    throw new Error(`HARNESS_PRECONDITION_FAILED: ${description}`, { cause: error });
  }
}

try {
  const target = new URL(url);
  for (const name of ["test", "reset", "fakemic"]) target.searchParams.set(name, "1");
  target.searchParams.set("seed", "314");
  target.searchParams.set("mystery", "yui:yui-guitar-strings");
  await precondition("game starts and the tutorial is skipped", async () => {
    await page.goto(target.href);
    await page.waitForFunction(() => window.__dmwReady === true, null, { timeout: 60_000 });
    await page.click("#startBtn");
    await page.click("#tutorialSkip");
  });
  await precondition("Yui's first hint and typing controls are available", async () => {
    assert(await page.evaluate(() => window.__dmw.goTo("yui") && window.__dmw.talk("yui")));
    await page.locator('#quizHints [data-hint="1"][data-revealed="true"]').waitFor();
    await page.locator("#typeInput").waitFor();
  });
  await page.fill("#typeInput", "Is it a guitar?");
  await page.press("#typeInput", "Enter");
  await precondition("Yui reaches the earned-points display", () => page.locator("#quizPoints").waitFor({ timeout: 60_000 }));
  const st = await page.evaluate(() => window.__dmw.state());
  assert.equal(await page.locator("#quizEarned").innerText(), "+100");
  assert.equal(st.accepted.yui, "guitar");
  assert.equal(st.earnedPoints.yui, 100);
  assert.equal(st.score, 100);
  assert(st.props.some((p) => p.id === "guitar"));
  ok = true;
  const renderer = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const ext = gl?.getExtension("WEBGL_debug_renderer_info");
    return gl && ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "unknown";
  });
  console.log(`[WebGL UNMASKED_RENDERER] ${renderer}`);
  console.log(`Yui solved: ${st.accepted.yui}, score ${st.score}, draw calls ${st.drawCalls}`);
} catch (e) {
  ok = false;
  console.log("FAILED:", e.message);
} finally {
  await browser.close();
  ok &&= errors.length === 0;
  if (errors.length) console.log("console errors:", errors.slice(0, 10));
  console.log(ok ? "SMOKE PASS" : "SMOKE FAIL");
  process.exit(ok ? 0 : 1);
}

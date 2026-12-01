// Smoke test of a deployed (or local) build: loads the game, starts it, talks
// to Yui, asks about her wish and proposes an answer through the typing UI.
//   node tests/support/test-lock.mjs -- "node scripts/smoke.mjs https://nolancasama.github.io/draw-my-wish/"
// Exits non-zero on failure or console errors.
import { chromium } from "@playwright/test";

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
try {
  const sep = url.includes("?") ? "&" : "?";
  await page.goto(`${url}${sep}test&reset`);
  await page.waitForFunction(() => window.__dmwReady === true, null, { timeout: 60_000 });
  await page.click("#startBtn");
  await page.evaluate(() => window.__dmw.goTo("yui"));
  await page.waitForFunction(() => window.__dmw.talk("yui"), null, { timeout: 10_000 });
  await page.locator("#history .msg.npc").first().waitFor();
  if (await page.locator("#typeRow").evaluate((el) => el.classList.contains("collapsed"))) await page.click("#keysBtn");
  for (const [text, reply] of [
    ["What do you want to do?", "I want to play an instrument!"],
    ["Can I have a hint?", "It has strings!"],
    ["Do you want to play the guitar?", "A guitar! Thank you! Listen!"]
  ]) {
    await page.fill("#typeInput", text);
    await page.press("#typeInput", "Enter");
    await page.locator("#history .msg.npc", { hasText: reply }).waitFor({ state: "attached" });
  }
  await page.waitForSelector("#scoreCard:not(.hidden)", { timeout: 60_000 });
  const st = await page.evaluate(() => window.__dmw.state());
  ok = st.records.yui?.status === "done" && st.props.some((p) => p.id === "guitar") && st.score > 0;
  const renderer = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl");
    const ext = gl?.getExtension("WEBGL_debug_renderer_info");
    return gl && ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "unknown";
  });
  console.log(`[WebGL UNMASKED_RENDERER] ${renderer}`);
  console.log(`yui: ${st.records.yui?.status}, score ${st.score}, draw calls ${st.drawCalls}`);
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

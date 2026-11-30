// Smoke test of a deployed (or local) build: loads the game, starts it, talks
// to Yui, draws a real guitar with mouse strokes and waits for her success.
//   node tests/support/test-lock.mjs -- "node scripts/smoke.mjs https://nolancasama.github.io/draw-my-wish/"
// Exits non-zero on failure or console errors.
import { chromium } from "@playwright/test";
import fs from "node:fs";

const url = process.argv[2];
if (!url) {
  console.error("usage: node scripts/smoke.mjs <game url>");
  process.exit(2);
}
const drawings = JSON.parse(fs.readFileSync(new URL("../tests/fixtures/drawings.json", import.meta.url), "utf8"));
const browser = await chromium.launch({ channel: "chromium" });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(e.message));
let ok = false;
try {
  const sep = url.includes("?") ? "&" : "?";
  await page.goto(`${url}${sep}test&fakemic&reset`);
  await page.waitForFunction(() => window.__dmwReady === true, null, { timeout: 60_000 });
  await page.click("#startBtn");
  await page.evaluate(() => window.__dmw.goTo("yui"));
  await page.waitForFunction(() => window.__dmw.talk("yui"), null, { timeout: 10_000 });
  await page.waitForFunction(() => {
    const r = window.__dmw.rects().draw;
    return r && r.left >= 15 && getComputedStyle(document.getElementById("drawPanel")).opacity === "1";
  }, null, { timeout: 20_000 });
  const pad = await page.evaluate(() => window.__dmw.rects().pad);
  const s = pad.width;
  for (const [xs, ys] of drawings.guitar) {
    const pts = xs.map((x, i) => [pad.left + s * 0.08 + (x * s * 0.84) / 255, pad.top + s * 0.08 + (ys[i] * s * 0.84) / 255]);
    await page.mouse.move(pts[0][0], pts[0][1]);
    await page.mouse.down();
    for (const [x, y] of pts.slice(1)) await page.mouse.move(x, y, { steps: 2 });
    await page.mouse.up();
  }
  await page.click("#makeBtn");
  const chooser = await page.waitForSelector("#chooser:not(.hidden)", { timeout: 1200 }).catch(() => null);
  if (chooser) await page.click('#chooserOptions button[data-label="guitar"]');
  await page.waitForSelector("#scoreCard:not(.hidden)", { timeout: 60_000 });
  const st = await page.evaluate(() => window.__dmw.state());
  ok = st.records.yui?.status === "done" && errors.length === 0;
  const renderer = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl");
    const ext = gl?.getExtension("WEBGL_debug_renderer_info");
    return gl && ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "unknown";
  });
  console.log(`[WebGL UNMASKED_RENDERER] ${renderer}`);
  console.log(`yui: ${st.records.yui?.status}, score ${st.score}, draw calls ${st.drawCalls}`);
} catch (e) {
  console.log("FAILED:", e.message);
} finally {
  if (errors.length) console.log("console errors:", errors.slice(0, 10));
  console.log(ok ? "SMOKE PASS" : "SMOKE FAIL");
  await browser.close();
  process.exit(ok ? 0 : 1);
}

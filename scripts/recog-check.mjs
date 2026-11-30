// Compares in-browser recognition of exemplar drawings drawn with real mouse
// strokes against the expected label. Dev aid:
//   node tests/support/test-lock.mjs -- "node scripts/recog-check.mjs label1 label2 ..."
import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import fs from "node:fs";

const labels = process.argv.slice(2);
const port = 5287;
const server = spawn("npx", ["vite", "preview", "--port", String(port), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
const base = `http://127.0.0.1:${port}`;
for (let i = 0; i < 60; i++) {
  try { if ((await fetch(base)).ok) break; } catch {}
  await new Promise((r) => setTimeout(r, 500));
}
const drawings = JSON.parse(fs.readFileSync(new URL("../tests/fixtures/drawings.json", import.meta.url), "utf8"));
const browser = await chromium.launch({ channel: "chromium" });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
try {
  await page.goto(`${base}/?test&fakemic&reset`);
  await page.waitForFunction(() => window.__dmwReady === true);
  await page.click("#startBtn");
  await page.evaluate(() => window.__dmw.goTo("yui"));
  await page.evaluate(() => window.__dmw.talk("yui"));
  await page.waitForTimeout(1500);
  for (const label of labels.length ? labels : Object.keys(drawings)) {
    await page.click("#clearBtn");
    const pad = await page.evaluate(() => window.__dmw.rects().pad);
    const s = pad.width;
    for (const [xs, ys] of drawings[label]) {
      const pts = xs.map((x, i) => [pad.left + s * 0.08 + (x * s * 0.84) / 255, pad.top + s * 0.08 + (ys[i] * s * 0.84) / 255]);
      await page.mouse.move(pts[0][0], pts[0][1]);
      await page.mouse.down();
      for (const [x, y] of pts.slice(1)) await page.mouse.move(x, y, { steps: 2 });
      await page.mouse.up();
    }
    const r = await page.evaluate(() => window.__dmw.identifyPad());
    const id = r.identity.kind === "sure" ? r.identity.label : r.identity.kind === "choose" ? "choose:" + r.identity.options.map((o) => o.label).join("/") : "unclear";
    console.log(label.padEnd(14), id.padEnd(40), r.ranked.map((x) => `${x.label} ${x.p.toFixed(2)}`).join(", "));
  }
} finally {
  await browser.close();
  server.kill();
}

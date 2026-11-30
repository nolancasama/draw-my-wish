// Dev screenshots of lineup views: node scripts/shots.mjs <outDir> view1 view2 ...
// Each view is "name" or "name?query". Run through the test lock (see AGENTS.md).
import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import fs from "node:fs";

const out = process.argv[2];
const views = process.argv.slice(3);
fs.mkdirSync(out, { recursive: true });
const port = 5285;
const server = spawn("npx", ["vite", "--port", String(port), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
const base = `http://127.0.0.1:${port}`;
for (let i = 0; i < 60; i++) {
  try { if ((await fetch(base + "/lineup.html")).ok) break; } catch {}
  await new Promise((r) => setTimeout(r, 500));
}
const browser = await chromium.launch({ channel: "chromium" });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
page.on("console", (m) => { if (m.type() === "error") console.log("console:", m.text()); });
page.on("pageerror", (e) => console.log("pageerror:", e.message));
try {
  for (const v of views) {
    const url = v.startsWith("/") ? base + v : `${base}/lineup.html?view=${v}`;
    await page.goto(url);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
    await page.waitForTimeout(1200); // timed-mechanic: let poses settle
    const name = v.replace(/[^a-z0-9]+/gi, "_").replace(/^_/, "");
    await page.screenshot({ path: `${out}/${name}.png` });
    console.log("shot", name);
  }
  const renderer = await page.evaluate(() => {
    const c = document.createElement("canvas").getContext("webgl");
    const ext = c && c.getExtension("WEBGL_debug_renderer_info");
    return ext ? c.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "unknown";
  });
  console.log("[WebGL UNMASKED_RENDERER]", renderer);
} finally {
  await browser.close();
  server.kill();
}

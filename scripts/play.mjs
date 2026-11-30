// Scripted playthrough with screenshots (dev aid, not a test):
//   node tests/support/test-lock.mjs -- "node scripts/play.mjs <outDir> [scenario]"
// Serves the current build (vite preview) on a dev port.
import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import fs from "node:fs";

const out = process.argv[2] ?? "play-shots";
const scenario = process.argv[3] ?? "kenta";
fs.mkdirSync(out, { recursive: true });
const port = 5286;
const server = spawn("npx", ["vite", "preview", "--port", String(port), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
const base = `http://127.0.0.1:${port}`;
for (let i = 0; i < 60; i++) {
  try { if ((await fetch(base)).ok) break; } catch {}
  await new Promise((r) => setTimeout(r, 500));
}
const drawings = JSON.parse(fs.readFileSync(new URL("../tests/fixtures/drawings.json", import.meta.url), "utf8"));
const browser = await chromium.launch({ channel: "chromium", args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(e.message));
let n = 0;
const shot = async (name) => {
  await page.screenshot({ path: `${out}/${String(++n).padStart(2, "0")}-${name}.png` });
  console.log("shot", name);
};
const state = () => page.evaluate(() => window.__dmw.state());
async function drawLabel(label) {
  const pad = await page.evaluate(() => window.__dmw.rects().pad);
  const strokes = drawings[label];
  if (!strokes) throw new Error("no exemplar " + label);
  const s = pad.width;
  for (const [xs, ys] of strokes) {
    const pts = xs.map((x, i) => [pad.left + s * 0.08 + (x * s * 0.84) / 255, pad.top + s * 0.08 + (ys[i] * s * 0.84) / 255]);
    await page.mouse.move(pts[0][0], pts[0][1]);
    await page.mouse.down();
    for (const [x, y] of pts.slice(1)) await page.mouse.move(x, y, { steps: 2 });
    await page.mouse.up();
  }
}
async function settle() {
  await page.waitForFunction(() => {
    const r = window.__dmw.rects().draw;
    const enc = document.getElementById("encounter");
    return r && r.left >= 15 && !enc.classList.contains("retracted") && getComputedStyle(document.getElementById("drawPanel")).opacity === "1";
  }, null, { timeout: 20000 });
  await page.waitForTimeout(150); // timed-mechanic: last frame of the slide
}
async function solve(id, questions, wrong, right, shots = true) {
  await page.evaluate((i) => window.__dmw.goTo(i), id);
  await page.waitForTimeout(400);
  await page.evaluate((i) => window.__dmw.talk(i), id);
  await page.waitForTimeout(1200);
  await settle();
  if (shots) await shot(`talk-${id}`);
  for (const q of questions) await ask(q);
  for (const label of [...wrong, right]) {
    await settle();
    await drawLabel(label);
    const chooser = await make();
    if (chooser) {
      const opts = await page.$$eval("#chooserOptions button", (bs) => bs.map((b) => b.dataset.label));
      const want = opts.find((o) => o === label || o === label.replace("cup", "juice")) ?? opts[0];
      await page.click(`#chooserOptions button[data-label="${want}"]`);
    }
    if (label !== right) {
      await waitIdle();
      if (shots) await shot(`${id}-wrong-${label}`);
    }
  }
  await page.waitForTimeout(3500);
  if (shots) await shot(`${id}-success`);
  await page.waitForSelector("#scoreCard:not(.hidden)", { timeout: 60000 });
  await page.click("#continueBtn", { force: true });
  await page.waitForTimeout(600);
}
async function make() {
  await page.click("#makeBtn");
  const chooser = await page.waitForSelector("#chooser:not(.hidden)", { timeout: 1500 }).catch(() => null);
  return chooser;
}
async function waitIdle(timeout = 60000) {
  await page.waitForFunction(() => !window.__dmw.busy(), null, { timeout });
}
async function ask(text) {
  await page.evaluate((t) => window.__dmw.say(t, "typed"), text);
  await page.waitForTimeout(250); // timed-mechanic: instant test voice
}
try {
  await page.goto(`${base}/?test&fakemic&reset`);
  await page.waitForFunction(() => window.__dmwReady === true, null, { timeout: 30000 });
  await page.click("#startBtn");
  await page.waitForTimeout(800);
  await shot("explore-start");
  for (let i = 0; i < 20; i++) await page.keyboard.down("ArrowRight"), await page.waitForTimeout(50);
  await page.keyboard.up("ArrowRight");
  await shot("walked");
  const scen = {
    async kenta() {
      await page.evaluate(() => window.__dmw.goTo("kenta"));
      await page.waitForTimeout(700);
      await shot("near-kenta");
      await page.evaluate(() => window.__dmw.talk("kenta"));
      await page.waitForTimeout(1600);
      await shot("talk-kenta");
      await ask("What do you want to do?");
      await ask("Can you ride a horse?");
      await ask("Can you drive a car?");
      await page.waitForTimeout(800);
      await shot("kenta-answers");
      await drawLabel("car");
      await shot("drew-car");
      if (await make()) await page.click("#chooserOptions button");
      await page.waitForTimeout(2500);
      await shot("car-made");
      await waitIdle();
      await page.waitForTimeout(500);
      await shot("car-rejected");
      await drawLabel("bicycle");
      if (await make()) await page.click("#chooserOptions button");
      await page.waitForTimeout(3000);
      await shot("bike-made");
      await page.waitForTimeout(4000);
      await shot("riding");
      await page.waitForSelector("#scoreCard:not(.hidden)", { timeout: 60000 });
      await shot("score");
      await page.click("#continueBtn");
      await page.waitForTimeout(1000);
      await shot("after");
    },
    async hana() {
      await page.evaluate(() => window.__dmw.teleport(-34, 2.6));
      await page.waitForTimeout(600);
      await shot("door");
      await page.keyboard.press("Space");
      await page.waitForTimeout(1500);
      await shot("inside");
      await page.evaluate(() => window.__dmw.talk("hana"));
      await page.waitForTimeout(1500);
      await shot("talk-hana-locked");
      await ask("What do you want to eat?");
      await ask("What color is it?");
      await ask("do you like carrot");
      await page.waitForTimeout(600);
      await shot("hana-unlocked");
      await drawLabel("carrot");
      if (await make()) await page.click("#chooserOptions button");
      await waitIdle();
      await page.waitForTimeout(500);
      await shot("carrot-rejected");
      await drawLabel("broccoli");
      if (await make()) await page.click("#chooserOptions button");
      await page.waitForTimeout(3500);
      await shot("hana-eating");
      await page.waitForSelector("#scoreCard:not(.hidden)", { timeout: 60000 });
      await shot("hana-score");
      await page.click("#continueBtn");
    },
    async pond() {
      await page.evaluate(() => window.__dmw.goTo("sora"));
      await page.evaluate(() => window.__dmw.talk("sora"));
      await page.waitForTimeout(1500);
      await shot("talk-sora");
      await drawLabel("duck");
      if (await make()) await page.click("#chooserOptions button");
      await waitIdle();
      await shot("duck-rejected");
      await drawLabel("frog");
      if (await make()) await page.click("#chooserOptions button");
      await page.waitForTimeout(4000);
      await shot("frog");
      await page.waitForSelector("#scoreCard:not(.hidden)", { timeout: 60000 });
      await shot("sora-score");
      await page.click("#continueBtn");
      await page.waitForTimeout(800);
      await page.evaluate(() => window.__dmw.talkCreature("frog"));
      await page.waitForTimeout(1200);
      await ask("Can you jump?");
      await page.waitForTimeout(1500);
      await shot("frog-jumps");
    }
  };
  scen.all = async () => {
    await solve("yui", ["Can you play the piano?"], ["banana"], "guitar");
    await solve("rio", ["What do you want?", "What fruit do you like?"], ["cake"], "ice cream");
    await solve("mei", ["What do you want to do?", "What sport do you like?", "Do you have a ball?"], ["basketball"], "soccer ball");
    await solve("kenta", ["What do you want to do?"], [], "horse");
    await page.waitForTimeout(3000);
    await shot("kenta-joins-soccer-view");
    await solve("ume", ["Can it fly?", "Can it swim?", "What color is it?", "Is it a bird?"], ["duck"], "penguin");
    await solve("sora", [], ["fish"], "sea turtle");
    await page.evaluate(() => window.__dmw.teleport(-34, 2.6));
    await page.keyboard.press("Space");
    await page.waitForTimeout(1200);
    await solve("jiro", ["What food don't you like?"], ["onion"], "pizza");
    await solve("hana", ["What do you want to eat?", "What color is it?"], ["peas"], "broccoli");
    await page.waitForSelector("#banner:not(.hidden)", { timeout: 30000 });
    await shot("party-banner");
    await page.waitForTimeout(5000);
    await shot("party-picnic");
    await page.waitForTimeout(9000);
    await shot("party-tour");
    await page.waitForFunction(() => window.__dmw.state().partyDone, null, { timeout: 90000 });
    await page.waitForTimeout(4500);
    await shot("party-end");
  };
  await scen[scenario]();
  console.log("state", JSON.stringify(await state()).slice(0, 600));
  const renderer = await page.evaluate(() => {
    const c = document.createElement("canvas").getContext("webgl");
    const ext = c && c.getExtension("WEBGL_debug_renderer_info");
    return ext ? c.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "unknown";
  });
  console.log("[WebGL UNMASKED_RENDERER]", renderer);
} catch (e) {
  console.log("FAILED:", e.message);
  await shot("failure").catch(() => {});
} finally {
  console.log("errors:", errors.slice(0, 10));
  await browser.close();
  server.kill();
}

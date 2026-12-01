// Scripted deduction playthrough with screenshots.
//   node tests/support/test-lock.mjs -- "npm run build && node scripts/play.mjs <outDir> [kenta|hana|pond|all]"
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { preview } from "vite";

const out = process.argv[2] ?? "play-shots";
const scenario = process.argv[3] ?? "kenta";
const port = 5286;
const base = `http://127.0.0.1:${port}`;
const saveKey = "draw-my-wish.save.v1";
const turns = {
  kenta: ["Do you want to ride a bicycle?", "bicycle", [
    "What do you want to do?",
    "Can you ride a bicycle?",
    "Can you drive a car?"
  ], "Do you want a car?"],
  mei: ["Do you want to play soccer?", "soccer ball", [
    "What do you want to do?",
    "Do you like soccer?",
    "Do you have a ball?"
  ], "Do you want to play basketball?"],
  yui: ["Do you want to play the guitar?", "guitar", [
    "What do you want to do?",
    "Does it have strings?",
    "Can you play the piano?"
  ]],
  rio: ["How about ice cream?", "ice cream", [
    "What do you want?",
    "Is it cold?",
    "Do you like ice cream?"
  ], "How about cake?"],
  sora: ["Is it a frog?", "frog", [
    "Can it swim?",
    "Can it walk?",
    "Can it fly?"
  ], "Is it a duck?"],
  ume: ["Is it a penguin?", "penguin", [
    "Can it fly?",
    "Can it swim?",
    "What color is it?",
    "Is it a bird?"
  ], "Is it a duck?"],
  jiro: ["Do you want an apple?", "apple", [
    "What do you want to eat?",
    "What food don't you like?",
    "Do you like apples?"
  ], "Do you want an onion?"],
  hana: ["Is it broccoli?", "broccoli", [
    "What do you want to eat?",
    "What color is it?",
    "What does it look like?"
  ], "Is it a carrot?"]
};
const scenarios = {
  kenta: ["kenta"],
  hana: ["hana"],
  pond: ["sora"],
  all: Object.keys(turns)
};

async function precondition(description, reach) {
  try {
    return await reach();
  } catch (error) {
    throw new Error(`HARNESS_PRECONDITION_FAILED: ${description}`, { cause: error });
  }
}

assert(scenarios[scenario], `Unknown playthrough scenario: ${scenario}`);
await mkdir(out, { recursive: true });
const errors = [];
let server;
let browser;
let page;
let image = 0;
const shot = async (name) => {
  const filename = `${String(++image).padStart(2, "0")}-${name}.png`;
  await page.screenshot({ path: join(out, filename) });
  console.log(filename);
};
const state = () => page.evaluate(() => window.__dmw.state());

async function talkTo(id) {
  await precondition(`conversation with ${id}`, async () => {
    const opened = await page.evaluate((npc) => window.__dmw.goTo(npc) && window.__dmw.talk(npc), id);
    assert(opened);
    await page.waitForFunction((npc) => window.__dmw.state().talking === npc && document.querySelector("#history .msg.npc"), id);
    await page.waitForFunction(() => window.__dmw.state().cameraSettled &&
      !document.getElementById("talkPanel").getAnimations().some((a) => a.playState === "running"));
  });
}

async function ask(text) {
  const history = page.locator("#history .msg.npc");
  const before = await history.count();
  await precondition("typed input in an active conversation", async () => {
    assert.equal((await state()).mode, "talk");
    if (await page.locator("#typeRow").evaluate((el) => el.classList.contains("collapsed"))) await page.click("#keysBtn");
    await page.locator("#typeInput").waitFor();
  });
  await page.fill("#typeInput", text);
  await page.press("#typeInput", "Enter");
  await page.waitForFunction((n) => document.querySelectorAll("#history .msg.npc").length > n, before);
}

async function solve(id) {
  const [answer, objectId, questions, wrong] = turns[id];
  await talkTo(id);
  await shot(`talk-${id}`);
  for (const question of questions) await ask(question);
  if (wrong) {
    const before = await state();
    await ask(wrong);
    const after = await state();
    assert.equal(after.mode, "talk", `${id} should continue after a wrong proposal`);
    assert.equal(after.records[id].wrong, before.records[id].wrong + 1);
    assert.equal(after.props.length, before.props.length);
    assert.equal(after.creatures.length, before.creatures.length);
    const reply = await page.locator("#history .msg.npc").last().evaluate((el) => el.firstChild?.textContent);
    await precondition(`${id} speaks the wrong-answer reply`, () => page.waitForFunction((line) =>
      document.querySelector('#bubbles [data-id="talk"]')?.textContent === line, reply
    ));
    await shot(`wrong-${id}`);
  }
  await ask(answer);
  assert.equal((await state()).records[id].status, "done");
  await precondition(`${id} materializing ${objectId}`, () => page.waitForFunction(() => {
    const { phase, materializeProgress } = window.__dmw.state();
    return phase === "materialize" && materializeProgress >= 0.62;
  }, null, { timeout: 10_000 }));
  await shot(`materialize-${id}`);
  if (id === "kenta") {
    await precondition("Kenta riding the bicycle", () => page.waitForFunction(() =>
      window.__dmw.state().residents.kenta.base === "rideBike"
    ));
    await shot("kenta-riding");
  }
  await page.locator("#scoreCard").waitFor({ timeout: 60_000 });
  const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), saveKey);
  assert.equal(saved.accepted[id], objectId);
  assert(saved.records[id].points.solution > 0);
  await shot(`score-${id}`);
  await page.click("#continueBtn");
  if (id !== "hana" || scenario !== "all") {
    await precondition("return to exploration", () => page.waitForFunction(() => window.__dmw.state().mode === "explore"));
  }
}

async function picnic() {
  const thanks = page.locator("#banner:not(.hidden)", { hasText: "Thank you! The town is full of smiles!" });
  await precondition("picnic starts", () => page.locator("#banner:not(.hidden)", { hasText: "Picnic Party!" }).waitFor());
  await shot("party-banner");
  await precondition("picnic gathering in town", () => page.waitForFunction(() => {
    const { area, mode } = window.__dmw.state();
    return area === "town" && mode === "cinematic" && getComputedStyle(document.getElementById("fade")).opacity === "0";
  }));
  await shot("party-picnic");
  await precondition("picnic finale", () => thanks.waitFor({ timeout: 90_000 }));
  await shot("party-finale");
  assert((await state()).partyDone);
  await precondition("return to exploration after the picnic", () => page.waitForFunction(() => window.__dmw.state().mode === "explore"));
}

try {
  server = await precondition("Vite preview starts", () => preview({ preview: { host: "127.0.0.1", port, strictPort: true } }));
  const local = await readFile(new URL("../dist/index.html", import.meta.url), "utf8");
  const served = await fetch(base, { signal: AbortSignal.timeout(10_000) });
  assert(served.ok && await served.text() === local, `WRONG_SERVER: port ${port} is not serving this build`);
  browser = await precondition("hardware Chromium launches", () => chromium.launch({ channel: "chromium" }));
  page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  const renderer = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const ext = gl?.getExtension("WEBGL_debug_renderer_info");
    return gl && ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "unknown";
  });
  console.log("[WebGL UNMASKED_RENDERER]", renderer);
  await mkdir(".tmp", { recursive: true });
  await writeFile(".tmp/renderer.txt", `${renderer}\n`);
  await precondition("Mystery Town starts and renders", async () => {
    await page.goto(`${base}/?test&reset`);
    await page.waitForFunction(() => window.__dmwReady === true, null, { timeout: 60_000 });
    await page.click("#startBtn");
    await page.waitForFunction(() => {
      const { mode, drawCalls } = window.__dmw.state();
      return mode === "explore" && drawCalls > 0;
    });
  });
  await shot("explore-start");
  for (const id of scenarios[scenario]) await solve(id);
  if (scenario === "all") await picnic();
  if (scenario === "pond") {
    await precondition("conversation with the pond frog", async () => {
      assert(await page.evaluate(() => window.__dmw.talkCreature("frog")));
      await page.locator("#history .msg.npc").first().waitFor();
    });
    await ask("Can you jump?");
    await precondition("frog demonstrates jumping", () => page.waitForFunction(() =>
      window.__dmw.state().creatures.some((c) => c.id === "frog" && c.lift > 0.2)
    ));
    await shot("frog-jumps");
  }
  const result = await state();
  console.log(`Solved ${Object.values(result.records).filter((r) => r.status === "done").length}, score ${Math.round(result.score)}, picnic complete ${result.partyDone}`);
} catch (error) {
  console.error(error);
  if (page) await shot("failure").catch(() => {});
  process.exitCode = 1;
} finally {
  if (errors.length) {
    console.error("Browser errors:", errors.slice(0, 10));
    process.exitCode = 1;
  }
  await browser?.close();
  await server?.close();
}

// Scripted Three Hint Quiz playthrough with screenshots.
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
  kenta: { mystery: "kenta-bicycle", answer: "Is it a bicycle?", objectId: "bicycle", hints: 2, wrong: "car" },
  mei: { mystery: "mei-ball-colors", answer: "soccer ball", objectId: "soccer ball", hints: 1 },
  yui: { mystery: "yui-guitar-strings", answer: "guitar", objectId: "guitar", hints: 2 },
  rio: { mystery: "rio-ice-cream", answer: "ice cream", objectId: "ice cream", hints: 3 },
  sora: { mystery: "sora-frog", answer: "Is it a frog?", objectId: "frog", hints: 2 },
  ume: { mystery: "ume-penguin", answer: "Is it a penguin?", objectId: "penguin", hints: 1 },
  jiro: { mystery: "jiro-bread", answer: "donut", objectId: "donut", hints: 3 },
  hana: { mystery: "hana-broccoli", answer: "Is it broccoli?", objectId: "broccoli", hints: 2 }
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

async function talkToQuiz(id, mystery) {
  await precondition(`open ${mystery} with ${id}`, async () => {
    const opened = await page.evaluate((npc) => window.__dmw.goTo(npc) && window.__dmw.talk(npc), id);
    assert(opened);
    await page.locator("#quiz").waitFor();
    await page.waitForFunction(({ npc, mysteryId }) => {
      const { cameraSettled, quizzes, talking } = window.__dmw.state();
      return cameraSettled && talking === npc && quizzes[npc]?.mysteryId === mysteryId && quizzes[npc].revealed === 1;
    }, { npc: id, mysteryId: mystery });
  });
}

async function type(text) {
  await precondition("typed input in an active encounter", async () => {
    assert.equal((await state()).mode, "talk");
    if (await page.locator("#typeRow").evaluate((el) => el.classList.contains("collapsed"))) await page.click("#keysBtn");
    await page.locator("#typeInput").waitFor();
  });
  await page.fill("#typeInput", text);
  await page.press("#typeInput", "Enter");
}

async function solve(id) {
  const { mystery, answer, objectId, hints, wrong } = turns[id];
  await talkToQuiz(id, mystery);
  await shot(`quiz-${id}`);
  for (let revealed = 2; revealed <= hints; revealed++) {
    await page.click("#nextHint");
    await precondition(`hint ${revealed} is visible for ${id}`, () => page.waitForFunction(({ npc, count }) =>
      window.__dmw.state().quizzes[npc].revealed === count, { npc: id, count: revealed }
    ));
  }
  if (wrong) {
    const hint = await page.locator(`#quizHints [data-hint="${hints}"] .hint-en`).innerText();
    await precondition(`${id} has read the latest hint`, () => page.waitForFunction((text) => window.__dmw.state().line === text, hint));
    const before = await state();
    await type(wrong);
    await precondition(`${id} replies to the wrong answer`, () => page.waitForFunction(({ npc, serial, guess }) => {
      const { lineSerial, quizzes } = window.__dmw.state();
      return lineSerial > serial && quizzes[npc].wrong.includes(guess);
    }, { npc: id, serial: before.lineSerial, guess: wrong }));
    const after = await state();
    assert.equal(after.mode, "talk", `${id} should continue after a wrong answer`);
    assert.equal(after.quizzes[id].revealed, hints);
    assert.equal(after.potentialPoints, before.potentialPoints - 10);
    assert.equal(after.props.length, before.props.length);
    assert.equal(after.creatures.length, before.creatures.length);
    await precondition(`${id}'s reply is visible`, () => page.waitForFunction(() => {
      const { line } = window.__dmw.state();
      return line && document.querySelector('#bubbles [data-id="talk"]')?.textContent === line;
    }));
    await shot(`wrong-answer-${id}`);
  }
  const { potentialPoints } = await state();
  await type(answer);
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
  await precondition(`earned points are visible for ${id}`, () => page.locator("#quizPoints").waitFor({ timeout: 60_000 }));
  assert.equal(await page.locator("#quizEarned").innerText(), `+${potentialPoints}`);
  await shot(`score-${id}`);
  const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), saveKey);
  assert.equal(saved.accepted[id], objectId);
  assert.equal(saved.earnedPoints[id], potentialPoints);
  if (id !== "hana" || scenario !== "all") {
    await precondition("return to exploration", () => page.waitForFunction(() => window.__dmw.state().mode === "explore"));
  }
}

async function picnic() {
  const thanks = page.locator("#banner:not(.hidden)", { hasText: "Thank you! The town is full of smiles!" });
  await precondition("picnic starts", () => page.locator("#banner:not(.hidden)", { hasText: "Picnic Party!" }).waitFor());
  await shot("party-banner");
  await precondition("picnic gathering in town", () => page.waitForFunction(() => {
    const { area, mode, residents } = window.__dmw.state();
    return area === "town" && mode === "cinematic" && residents.hana.area === "town" &&
      getComputedStyle(document.getElementById("fade")).opacity === "0";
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
    const params = new URLSearchParams("test&fakemic&reset&seed=314");
    for (const [id, { mystery }] of Object.entries(turns)) params.append("mystery", `${id}:${mystery}`);
    await page.goto(`${base}/?${params}`);
    await page.waitForFunction(() => window.__dmwReady === true, null, { timeout: 60_000 });
    await page.click("#startBtn");
    await page.click("#tutorialSkip");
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
    await type("Can you jump?");
    await precondition("frog demonstrates jumping", () => page.waitForFunction(() =>
      window.__dmw.state().creatures.some((c) => c.id === "frog" && c.lift > 0.2)
    ));
    await shot("frog-jumps");
  }
  const result = await state();
  console.log(`Solved ${Object.keys(result.accepted).length}, score ${Math.round(result.score)}, picnic complete ${result.partyDone}`);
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

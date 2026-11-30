import { expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

type QDStroke = [number[], number[]];

export const drawings = JSON.parse(readFileSync(new URL("../fixtures/drawings.json", import.meta.url), "utf8")) as Record<string, QDStroke[]>;
export const special = JSON.parse(readFileSync(new URL("../fixtures/special.json", import.meta.url), "utf8")) as Record<string, { label: string; strokes: QDStroke[] }>;

/** Open the game (fake microphone, instant test voice, fresh save) and press Start. */
export async function open(page: Page, query = "test&fakemic&reset"): Promise<void> {
  await page.goto(`/?${query}`);
  await page.waitForFunction(() => window.__dmwReady === true, null, { timeout: 60_000 });
  await page.click("#startBtn");
  await expect(page.locator("#title")).toBeHidden();
}

export async function state(page: Page) {
  return page.evaluate(() => window.__dmw.state());
}

/** Wait until the floating panels have finished sliding in. */
export async function settle(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const r = window.__dmw.rects().draw;
    const enc = document.getElementById("encounter")!;
    return r && r.left >= 15 && !enc.classList.contains("hidden") && !enc.classList.contains("retracted") && getComputedStyle(document.getElementById("drawPanel")!).opacity === "1";
  }, null, { timeout: 20_000 });
}

export async function talkTo(page: Page, id: string): Promise<void> {
  await page.evaluate((i) => window.__dmw.goTo(i), id);
  await expect.poll(() => page.evaluate((i) => window.__dmw.talk(i), id)).toBe(true);
  await expect.poll(async () => (await state(page)).talking).toBe(id);
  await settle(page);
}

/** Type a question (the microphone-free path; voice uses the same pipeline). */
export async function ask(page: Page, text: string): Promise<void> {
  const before = await page.locator("#history .msg.npc").count();
  await page.locator("#keysBtn").click();
  const row = page.locator("#typeRow");
  if (await row.evaluate((el) => el.classList.contains("collapsed"))) await page.locator("#keysBtn").click();
  await page.fill("#typeInput", text);
  await page.press("#typeInput", "Enter");
  await expect.poll(() => page.locator("#history .msg.npc").count()).toBeGreaterThan(before);
}

export async function lastNpcLines(page: Page, n = 2): Promise<string> {
  const all = await page.locator("#history .msg.npc").allInnerTexts();
  return all.slice(-n).join(" ").replace(/🔊/g, "").trim();
}

/** Draw a Quick, Draw!-style drawing on the real canvas with mouse strokes. */
export async function drawStrokes(page: Page, strokes: QDStroke[]): Promise<void> {
  await settle(page);
  const pad = (await page.evaluate(() => window.__dmw.rects().pad))!;
  const s = pad.width;
  for (const [xs, ys] of strokes) {
    const pts = xs.map((x, i) => [pad.left + s * 0.08 + (x * s * 0.84) / 255, pad.top + s * 0.08 + (ys[i] * s * 0.84) / 255]);
    await page.mouse.move(pts[0][0], pts[0][1]);
    await page.mouse.down();
    for (const [x, y] of pts.slice(1)) await page.mouse.move(x, y, { steps: 2 });
    await page.mouse.up();
  }
}

export async function draw(page: Page, label: string): Promise<void> {
  const strokes = drawings[label];
  if (!strokes) throw new Error(`no fixture drawing for ${label}`);
  await drawStrokes(page, strokes);
}

/** Press Make it! and, if the chooser opens, pick `pick` (or the first option). */
export async function make(page: Page, pick?: string): Promise<{ chooser: string[] }> {
  await page.click("#makeBtn");
  const chooser = page.locator("#chooser:not(.hidden)");
  const opened = await chooser.waitFor({ timeout: 1200 }).then(() => true, () => false);
  if (!opened) return { chooser: [] };
  const labels = await page.$$eval("#chooserOptions button", (bs) => bs.map((b) => (b as HTMLElement).dataset.label!));
  const want = pick && labels.includes(pick) ? pick : labels[0];
  await page.click(`#chooserOptions button[data-label="${want}"]`);
  return { chooser: labels };
}

export async function waitIdle(page: Page, timeout = 60_000): Promise<void> {
  await page.waitForFunction(() => !window.__dmw.busy(), null, { timeout });
}

export async function finishSuccess(page: Page): Promise<void> {
  await expect(page.locator("#scoreCard")).toBeVisible({ timeout: 60_000 });
  await page.locator("#continueBtn").click({ force: true });
  await expect.poll(async () => (await state(page)).mode).toBe("explore");
}

/** Solve one resident's challenge with the given (correct) drawing. */
export async function solve(page: Page, id: string, questions: string[], label: string, pick?: string): Promise<void> {
  await talkTo(page, id);
  for (const q of questions) await ask(page, q);
  await draw(page, label);
  await make(page, pick);
  await finishSuccess(page);
}

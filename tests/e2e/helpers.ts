import { expect, type Page } from "@playwright/test";

/** Open the game and press Start or Continue. Defaults to a fresh test save. */
export async function open(page: Page, query = "test&fakemic&reset"): Promise<void> {
  await page.goto(`/?${query}`);
  await expect.poll(() => page.evaluate(() => window.__dmwReady), {
    message: "HARNESS_PRECONDITION_FAILED: game did not boot",
    timeout: 60_000
  }).toBe(true);
  await page.click("#startBtn");
  await expect(page.locator("#title")).toBeHidden();
}

export async function state(page: Page) {
  return page.evaluate(() => window.__dmw.state());
}

/** Wait until the floating panels have finished sliding in. */
export async function settle(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(() => {
    const panel = document.getElementById("talkPanel")!;
    const rect = panel.getBoundingClientRect();
    return rect.width > 0 && rect.right <= window.innerWidth && getComputedStyle(panel).opacity === "1";
  }), { message: "HARNESS_PRECONDITION_FAILED: conversation panel did not settle", timeout: 20_000 }).toBe(true);
}

export async function talkTo(page: Page, id: string): Promise<void> {
  await page.evaluate((i) => window.__dmw.goTo(i), id);
  await expect.poll(() => page.evaluate((i) => window.__dmw.talk(i), id), {
    message: `HARNESS_PRECONDITION_FAILED: could not start talking to ${id}`
  }).toBe(true);
  await expect.poll(async () => (await state(page)).talking, {
    message: `HARNESS_PRECONDITION_FAILED: did not enter conversation with ${id}`
  }).toBe(id);
  await settle(page);
}

/** Type a question or proposal through the microphone-free controls. */
export async function ask(page: Page, text: string): Promise<void> {
  const before = await page.locator("#history .msg.npc").count();
  if (await page.locator("#typeInput").isHidden()) await page.locator("#keysBtn").click();
  await page.fill("#typeInput", text);
  await page.press("#typeInput", "Enter");
  await expect.poll(() => page.locator("#history .msg.npc").count()).toBeGreaterThan(before);
}

export async function lastNpcLines(page: Page, n = 2): Promise<string> {
  const all = await page.locator("#history .msg.npc").allInnerTexts();
  return all.slice(-n).join(" ").replace(/🔊/g, "").trim();
}

export async function finishSuccess(page: Page): Promise<void> {
  await expect(page.locator("#scoreCard")).toBeVisible({ timeout: 60_000 });
  await page.locator("#continueBtn").click();
  await expect.poll(async () => (await state(page)).mode, { timeout: 90_000 }).toBe("explore");
}

/** Solve one resident's challenge after asking the supplied questions. */
export async function solve(page: Page, id: string, questions: string[], answer: string): Promise<void> {
  await talkTo(page, id);
  for (const q of questions) await ask(page, q);
  await ask(page, answer);
  await finishSuccess(page);
}

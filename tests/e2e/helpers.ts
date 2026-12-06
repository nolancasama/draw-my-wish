import { expect, type Page } from "@playwright/test";

export const SAVE_KEY = "draw-my-wish.save.v1";
export const FRESH = "test&fakemic&reset&seed=12";
export const BUBBLE = '.bubble[data-id="talk"]';

/** Deterministic fixtures for a game that exercises all eight reward scenes. */
export const PICNIC_QUIZZES = [
  { npc: "kenta", id: "kenta-bicycle", answer: "bicycle" },
  { npc: "mei", id: "mei-ball-colors", answer: "soccer ball" },
  { npc: "yui", id: "yui-guitar-strings", answer: "guitar" },
  { npc: "rio", id: "rio-ice-cream", answer: "ice cream" },
  { npc: "sora", id: "sora-frog", answer: "frog" },
  { npc: "ume", id: "ume-penguin", answer: "penguin" },
  { npc: "jiro", id: "jiro-hamburger", answer: "hamburger" },
  { npc: "hana", id: "hana-broccoli", answer: "broccoli" }
];

export function quizQuery(...mysteries: { npc: string; id: string }[]): string {
  return new URLSearchParams(mysteries.map(({ npc, id }) => ["mystery", `${npc}:${id}`])).toString();
}

export async function precondition<T>(description: string, reach: () => PromiseLike<T>): Promise<T> {
  try {
    return await reach();
  } catch (error) {
    throw new Error(`HARNESS_PRECONDITION_FAILED: ${description}`, { cause: error });
  }
}

export async function open(page: Page, query = FRESH, tutorial: "skip" | "keep" = "skip"): Promise<void> {
  await precondition("game boots and starts", async () => {
    await page.goto(`/?${query}`);
    await page.waitForFunction(() => window.__dmwReady, null, { timeout: 60_000 });
    await page.click("#startBtn");
    await expect(page.locator("#title")).toBeHidden();
  });
  if (tutorial === "skip" && !(await state(page)).tutorial.done) {
    await precondition("tutorial can be skipped", () => page.locator("#tutorialSkip").click());
    await precondition("exploration after skip", () => expect.poll(async () => (await state(page)).tutorial.done).toBe(true));
  }
}

export async function state(page: Page) {
  return page.evaluate(() => window.__dmw.state());
}

export function hintRow(page: Page, n: number) {
  return page.locator(`#quizHints .quiz-hint[data-hint="${n}"]`);
}

export async function settle(page: Page): Promise<void> {
  await precondition("encounter panel and camera settle", () => page.waitForFunction(() => {
    const panel = document.getElementById("talkPanel")!;
    const rect = panel.getBoundingClientRect();
    return rect.width > 0 && rect.right <= window.innerWidth && getComputedStyle(panel).opacity === "1" &&
      window.__dmw.state().cameraSettled;
  }, null, { timeout: 20_000 }));
}

export async function talkTo(page: Page, id: string): Promise<void> {
  await precondition(`encounter with ${id}`, async () => {
    await expect.poll(async () => (await state(page)).mode, { timeout: 20_000 }).toBe("explore");
    expect(await page.evaluate((i) => window.__dmw.goTo(i) && window.__dmw.talk(i), id)).toBe(true);
    await expect.poll(async () => (await state(page)).talking).toBe(id);
  });
  await settle(page);
}

export async function submit(page: Page, text: string): Promise<void> {
  await precondition("answer input is ready", async () => {
    await expect(page.locator("#typeInput")).toBeEditable();
    await expect(page.locator("#typeSend")).toBeEnabled();
  });
  await page.fill("#typeInput", text);
  await page.locator("#typeSend").click();
}

export async function ask(page: Page, text: string): Promise<string> {
  const replies = page.locator("#history .msg.npc");
  await precondition("optional conversation is open", async () => {
    await expect(replies.first()).toBeVisible();
    if (await page.locator("#typeInput").isHidden()) await page.locator("#keysBtn").click();
  });
  const before = await replies.count();
  await submit(page, text);
  await expect.poll(() => replies.count()).toBeGreaterThan(before);
  return (await replies.allInnerTexts()).slice(before).join(" ").replace(/🔊/g, "").trim();
}

export async function finishSuccess(page: Page, points?: number, finale = false): Promise<void> {
  const card = page.locator("#quizPoints");
  await precondition("earned points displayed", () => expect(card).toBeVisible({ timeout: 60_000 }));
  if (points !== undefined) await expect(card.locator("#quizEarned")).toHaveText(`+${points}`);
  if (!finale) {
    await expect.poll(async () => (await state(page)).mode, { timeout: 15_000 }).toBe("explore");
    await expect(card).toBeHidden();
  }
}

export async function solve(page: Page, id: string, answer: string, finale = false): Promise<void> {
  await talkTo(page, id);
  await precondition(`quiz for ${id} is visible`, () => expect(page.locator("#quiz")).toBeVisible());
  await submit(page, answer);
  await finishSuccess(page, 100, finale);
  expect((await state(page)).accepted[id]).toBe(answer);
}

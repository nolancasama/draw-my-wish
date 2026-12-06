import { expect, test, type Page } from "@playwright/test";
import { open, state, talkTo } from "./helpers.ts";

type Bounds = { left: number; right: number; top: number; bottom: number };

function overlaps(a: Bounds, b: Bounds): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

async function assertFraming(page: Page, id: string, maxOcclusion: number): Promise<void> {
  await talkTo(page, id);
  await expect.poll(async () => (await state(page)).cameraSettled, {
    message: "HARNESS_PRECONDITION_FAILED: camera did not finish framing"
  }).toBe(true);
  await expect(page.locator('.bubble[data-id="talk"]')).toBeVisible();
  const { box, rects, occlusion } = await page.evaluate((resident) => ({
    box: window.__dmw.npcBox(resident)!,
    rects: window.__dmw.rects(),
    occlusion: window.__dmw.npcOcclusion(resident)
  }), id);
  const { free, talk, speak, bubble, mic } = rects;
  expect(box.left).toBeGreaterThanOrEqual(free.left - 4);
  expect(box.right).toBeLessThanOrEqual(free.right + 4);
  expect((box.left + box.right) / 2, "resident centered in the free area").toBeLessThanOrEqual(683);
  expect(box.top, "head visible").toBeGreaterThanOrEqual(free.top - 4);
  expect(box.bottom, "feet visible").toBeLessThanOrEqual(free.bottom + 4);
  expect(occlusion).toBeLessThanOrEqual(maxOcclusion);
  expect(bubble!.bottom, "bubble above the resident").toBeLessThanOrEqual(box.top + 10);
  expect(bubble!.top, "bubble inside the viewport").toBeGreaterThanOrEqual(0);
  expect(overlaps(bubble!, talk!)).toBe(false);
  expect(mic!.width).toBeGreaterThanOrEqual(56);
  expect(speak!.bottom).toBeLessThanOrEqual(768);
}

async function assertQuizPanel(page: Page): Promise<void> {
  await expect(page.locator("#quiz")).toBeVisible();
  await expect(page.locator("#history")).toBeHidden();
  // Reveal everything and open all Japanese help: the panel must still fit.
  await page.locator("#nextHint").click();
  await page.locator("#nextHint").click();
  for (const n of [1, 2, 3]) await page.locator(`#quizHints .quiz-hint[data-hint="${n}"] .hint-translate`).click();
  const size = await page.locator("#quizHints .hint-en").first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(size, "hint sentences are large").toBeGreaterThanOrEqual(24);
  for (const selector of ["#quizHints .quiz-hint[data-hint=\"3\"] .hint-ja", "#nextHint", "#quizPotential", "#typeInput", "#typeSend", "#micBtn"]) {
    const r = (await page.locator(selector).boundingBox())!;
    expect(r.y + r.height, `${selector} on screen`).toBeLessThanOrEqual(768);
    expect(r.x + r.width, `${selector} on screen`).toBeLessThanOrEqual(1366);
  }
  const quiz = (await page.locator("#quiz").boundingBox())!;
  const speak = (await page.locator("#speak").boundingBox())!;
  expect(quiz.y + quiz.height, "quiz above the answer controls").toBeLessThanOrEqual(speak.y + 1);
}

test.describe("Chromebook layout (1366x768)", () => {
  for (const id of ["kenta", "yui", "rio", "mei", "ume"]) {
    test(`${id} is framed head-to-feet beside the quiz panel`, async ({ page }) => {
      await open(page);
      await assertFraming(page, id, 0.2);
      await assertQuizPanel(page);
      // The resident stays in view with every hint open.
      const box = await page.evaluate((resident) => window.__dmw.npcBox(resident)!, id);
      const talk = (await page.evaluate(() => window.__dmw.rects().talk))!;
      expect(overlaps(box, talk)).toBe(false);
    });
  }

  test("ben (ambient) is framed beside the conversation panels", async ({ page }) => {
    await open(page);
    await assertFraming(page, "ben", 0.2);
    await expect(page.locator("#history")).toBeVisible();
    await expect(page.locator("#quiz")).toBeHidden();
  });

  test("Hana at the table is framed inside the house", async ({ page }) => {
    await open(page);
    // The table can hide seated legs while the head and body stay clear.
    await assertFraming(page, "hana", 0.5);
    expect((await state(page)).area).toBe("house");
    await assertQuizPanel(page);
  });
});

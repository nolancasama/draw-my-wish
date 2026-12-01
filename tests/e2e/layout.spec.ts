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
  const { free, talk, history, speak, bubble, mic } = rects;
  expect(box.left).toBeGreaterThanOrEqual(free.left - 4);
  expect(box.right).toBeLessThanOrEqual(free.right + 4);
  expect((box.left + box.right) / 2, "resident centered in the free area").toBeLessThanOrEqual(683);
  expect(box.top, "head visible").toBeGreaterThanOrEqual(free.top - 4);
  expect(box.bottom, "feet visible").toBeLessThanOrEqual(free.bottom + 4);
  expect(occlusion).toBeLessThanOrEqual(maxOcclusion);
  expect(bubble!.bottom, "bubble above the resident").toBeLessThanOrEqual(box.top + 10);
  expect(bubble!.top, "bubble inside the viewport").toBeGreaterThanOrEqual(0);
  expect(overlaps(bubble!, talk!)).toBe(false);
  expect(history!.bottom).toBeLessThanOrEqual(speak!.top + 1);
  expect(history!.width).toBeGreaterThanOrEqual(300);
  expect(mic!.width).toBeGreaterThanOrEqual(56);
  const messageFontSize = await page.locator("#history .msg.npc").first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(messageFontSize).toBeGreaterThanOrEqual(16);

  await page.click("#hintBtn");
  await expect(page.locator("#hints")).toBeVisible();
  const withHints = await page.evaluate((resident) => ({
    hints: window.__dmw.rects().hints!,
    box: window.__dmw.npcBox(resident)!
  }), id);
  expect(overlaps(withHints.hints, withHints.box), "hint panel clear of the resident").toBe(false);
}

test.describe("Chromebook layout (1366x768)", () => {
  for (const id of ["kenta", "yui", "rio", "mei", "ume", "ben"]) {
    test(`${id} is framed head-to-feet beside the conversation panels`, async ({ page }) => {
      await open(page);
      await assertFraming(page, id, 0.2);
    });
  }

  test("Hana at the table is framed inside the house", async ({ page }) => {
    await open(page);
    // The table can hide seated legs while the head and body stay clear.
    await assertFraming(page, "hana", 0.5);
    expect((await state(page)).area).toBe("house");
  });
});

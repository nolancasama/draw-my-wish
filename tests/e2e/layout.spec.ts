import { expect, test } from "@playwright/test";
import { open, state, talkTo } from "./helpers.ts";

type Box = { left: number; right: number; top: number; bottom: number; width: number; height: number };

/** At Chromebook size, the resident must stay fully visible between the panels. */
test.describe("Chromebook layout (1366x768)", () => {
  for (const id of ["kenta", "yui", "rio", "mei", "ume", "ben"]) {
    test(`${id} is framed head-to-feet in the free area`, async ({ page }) => {
      await open(page);
      await talkTo(page, id);
      await page.waitForTimeout(2200); // timed-mechanic: the damped camera finishes framing
      const rects = (await page.evaluate(() => window.__dmw.rects())) as Record<"draw" | "talk" | "pad" | "mic", Box>;
      const box = (await page.evaluate((i) => window.__dmw.npcBox(i), id))!;
      expect(box.left, "not under the drawing panel").toBeGreaterThanOrEqual(rects.draw.right - 4);
      expect(box.right, "not under the conversation panel").toBeLessThanOrEqual(rects.talk.left + 4);
      expect(box.top, "head visible").toBeGreaterThanOrEqual(40);
      expect(box.bottom, "feet visible").toBeLessThanOrEqual(768);
      // Nothing in the scenery stands between the camera and the resident.
      expect(await page.evaluate((i) => window.__dmw.npcOcclusion(i), id), "not hidden by scenery").toBeLessThanOrEqual(0.2);
      // Panels never overlap each other.
      expect(rects.draw.right).toBeLessThan(rects.talk.left);
      expect(rects.pad.width).toBeGreaterThanOrEqual(260);
      expect(rects.mic.width).toBeGreaterThanOrEqual(56);
    });
  }

  test("Hana at the table is framed inside the house", async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.__dmw.teleport(300, 3, "house"));
    await talkTo(page, "hana");
    await page.waitForTimeout(2200); // timed-mechanic: camera framing
    const rects = (await page.evaluate(() => window.__dmw.rects())) as Record<"draw" | "talk" | "pad" | "mic", Box>;
    const box = (await page.evaluate(() => window.__dmw.npcBox("hana")))!;
    expect(box.left).toBeGreaterThanOrEqual(rects.draw.right - 4);
    expect(box.right).toBeLessThanOrEqual(rects.talk.left + 4);
    expect(box.top).toBeGreaterThanOrEqual(40);
    expect((await state(page)).area).toBe("house");
    // Sitting behind the table: legs may be hidden, head and body must not be.
    expect(await page.evaluate(() => window.__dmw.npcOcclusion("hana"))).toBeLessThanOrEqual(0.5);
  });
});

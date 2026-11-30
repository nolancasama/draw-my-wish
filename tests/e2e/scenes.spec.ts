import { expect, test } from "@playwright/test";
import { ask, open, settle, solve, state, talkTo, draw, make, waitIdle } from "./helpers.ts";

test.describe("lasting scenes", () => {
  test("Kenta rides off and keeps riding; the soccer friends start playing and Kenta joins", async ({ page }) => {
    await open(page);
    await solve(page, "mei", ["What do you want to do?", "What sport do you like?"], "soccer ball");
    expect((await state(page)).soccer).toBe(true);
    await solve(page, "kenta", ["What do you want to do?"], "bicycle");
    let s = await state(page);
    expect(s.records.kenta.status).toBe("done");
    // Kenta heads to the field, parks the bike and plays.
    await expect.poll(async () => (await state(page)).residents.kenta.mount, { timeout: 90_000 }).toBeNull();
    s = await state(page);
    expect(s.props.some((p: { id: string }) => p.id === "bicycle")).toBe(true);
    // After a reload the scenes are rebuilt.
    await page.goto("/?test&fakemic");
    await page.waitForFunction(() => window.__dmwReady === true);
    await page.click("#startBtn");
    s = await state(page);
    expect(s.soccer).toBe(true);
    expect(s.props.some((p: { id: string }) => p.id === "soccer ball")).toBe(true);
  });

  test("unwanted creations are tidied away beyond the limit", async ({ page }) => {
    await open(page);
    await talkTo(page, "yui");
    for (const label of ["apple", "banana", "carrot", "pizza", "donut", "cookie", "hamburger", "lollipop"]) {
      await draw(page, label);
      await make(page, label);
      await waitIdle(page);
      await settle(page);
    }
    await page.waitForTimeout(5500); // timed-mechanic: tidy-up runs every 5 s of game time
    const left = (await state(page)).props.filter((p: { leftover: boolean }) => p.leftover).length;
    expect(left).toBeLessThanOrEqual(6);
  });

  test("Grandpa: any food he likes, not the ones he doesn't", async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.__dmw.teleport(300, 3, "house"));
    await talkTo(page, "jiro");
    await ask(page, "What food don't you like?");
    await expect(page.locator("#history .msg.npc").last()).toContainText("mushrooms");
    await draw(page, "mushroom");
    await make(page, "mushroom");
    await waitIdle(page);
    await expect(page.locator("#history .msg.npc").last()).toContainText("I don't like mushrooms");
    await settle(page);
    await draw(page, "pizza");
    await make(page, "pizza");
    await expect(page.locator("#scoreCard")).toBeVisible({ timeout: 60_000 });
  });
});

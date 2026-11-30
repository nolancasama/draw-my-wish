import { expect, test } from "@playwright/test";
import { ask, draw, drawStrokes, finishSuccess, lastNpcLines, make, open, settle, special, state, talkTo, waitIdle } from "./helpers.ts";

test.describe("drawing", () => {
  test("a wrong drawing gets a natural reply, stays in the world, and costs no 'life'", async ({ page }) => {
    await open(page);
    await talkTo(page, "yui");
    await draw(page, "banana");
    await make(page, "banana");
    await waitIdle(page);
    expect(await lastNpcLines(page, 2)).toMatch(/A banana\? No, thank you|can't play with a banana/);
    const s = await state(page);
    expect(s.records.yui.status).toBe("active");
    expect(s.records.yui.wrong).toBe(1);
    expect(s.props.some((p: { id: string; leftover: boolean }) => p.id === "banana" && p.leftover)).toBe(true);
    await expect(page.locator("#history .msg.drawing img")).toHaveCount(1);
    // Panels come back for another try.
    await settle(page);
    await expect(page.locator("#makeBtn")).toBeDisabled();
  });

  test("the right drawing comes to life, earns points and lasts", async ({ page }) => {
    await open(page);
    await talkTo(page, "yui");
    await ask(page, "Can you play the piano?");
    await draw(page, "guitar");
    await make(page, "guitar");
    await expect(page.locator("#encounter")).toHaveClass(/retracted/);
    await finishSuccess(page);
    const s = await state(page);
    expect(s.records.yui.status).toBe("done");
    expect(s.records.yui.points.solution).toBe(40);
    expect(s.residents.yui.arms).toBe("strum");
    await expect(page.locator("#picnic .chip.done")).toContainText("Yui");
    // The town remembers after a reload.
    await page.goto("/?test&fakemic");
    await page.waitForFunction(() => window.__dmwReady === true);
    await page.click("#startBtn");
    const after = await state(page);
    expect(after.records.yui.status).toBe("done");
    expect(after.score).toBe(s.score);
    await expect.poll(async () => (await state(page)).residents.yui.arms).toBe("strum");
  });

  test("a scribble is a recognition failure, not a wrong answer", async ({ page }) => {
    await open(page);
    await talkTo(page, "yui");
    await drawStrokes(page, special.unclear.strokes);
    await page.click("#makeBtn");
    await expect(page.locator("#history .msg.system").last()).toContainText(/what is it|can't tell|Draw a little more/);
    const s = await state(page);
    expect(s.records.yui.wrong).toBe(0);
    await expect(page.locator("#history .msg.drawing")).toHaveCount(0);
  });

  test("an uncertain drawing offers only the model's own guesses", async ({ page }) => {
    await open(page);
    await talkTo(page, "rio");
    await drawStrokes(page, special.choose.strokes);
    const { chooser } = await make(page, special.choose.label);
    expect(chooser.length).toBeGreaterThanOrEqual(2);
    expect(chooser).toContain(special.choose.label);
    await waitIdle(page);
    await expect(page.locator("#history .msg.drawing").last()).toContainText(special.choose.label);
  });

  test("open riddle: any animal that fits is right, feedback says why others aren't", async ({ page }) => {
    await open(page);
    await talkTo(page, "sora");
    await draw(page, "fish");
    await make(page, "fish");
    await waitIdle(page);
    expect(await lastNpcLines(page, 1)).toContain("A fish can swim, but it can't walk");
    await settle(page);
    await draw(page, "frog");
    await make(page, "frog");
    await finishSuccess(page);
    const s = await state(page);
    expect(s.records.sora.status).toBe("done");
    expect(s.creatures.some((c: { id: string; owner: string | null }) => c.id === "frog" && c.owner === "pond")).toBe(true);
  });

  test("descriptive wish: cold and sweet", async ({ page }) => {
    await open(page);
    await talkTo(page, "rio");
    await draw(page, "cake");
    await make(page, "cake");
    await waitIdle(page);
    expect(await lastNpcLines(page, 1)).toContain("Cake is sweet, but it isn't cold");
    await settle(page);
    await draw(page, "ice cream");
    await make(page, "ice cream");
    await finishSuccess(page);
    expect((await state(page)).records.rio.status).toBe("done");
  });

  test("talking to a created animal: it shows what it can do", async ({ page }) => {
    await open(page);
    await talkTo(page, "sora");
    await draw(page, "frog");
    await make(page, "frog");
    await finishSuccess(page);
    await expect.poll(() => page.evaluate(() => window.__dmw.talkCreature("frog"))).toBe(true);
    await settle(page);
    await ask(page, "Can you jump?");
    expect(await lastNpcLines(page, 1)).toContain("Yes, I can");
    await ask(page, "Can you fly?");
    expect(await lastNpcLines(page, 1)).toContain("No, I can't");
  });
});

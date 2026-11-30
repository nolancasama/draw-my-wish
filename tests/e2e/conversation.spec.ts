import { expect, test } from "@playwright/test";
import { ask, draw, lastNpcLines, make, open, settle, state, talkTo, waitIdle } from "./helpers.ts";

test.describe("talking", () => {
  test("Hana's canvas opens after the first useful question; history stays when you come back", async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.__dmw.teleport(-34, 2.6));
    await page.keyboard.press("Space");
    await expect.poll(async () => (await state(page)).area).toBe("house");
    await talkTo(page, "hana");
    await expect(page.locator("#history")).toContainText("I'm hungry");
    await expect(page.locator("#padLock")).toBeVisible();
    expect((await state(page)).canvasOpen).toBe(false);
    await ask(page, "What do you want to eat?");
    expect(await lastNpcLines(page, 1)).toContain("vegetable");
    await expect(page.locator("#padLock")).toBeHidden();
    expect((await state(page)).canvasOpen).toBe(true);
    // Permanent likes vs today's wish, in any natural form.
    await ask(page, "you like carrot?");
    expect(await lastNpcLines(page, 1)).toMatch(/Yes, I do/);
    await ask(page, "Do you want a carrot?");
    expect(await lastNpcLines(page, 1)).toMatch(/I like carrots, but I don't want carrots today/);
    await ask(page, "What colour is it?");
    expect(await lastNpcLines(page, 1)).toContain("green");
    const count = await page.locator("#history li").count();
    // Leave and come back: everything is still there, and the canvas is still open.
    await page.click("#leaveBtn");
    await expect(page.locator("#encounter")).toBeHidden();
    await talkTo(page, "hana");
    expect(await page.locator("#history li").count()).toBeGreaterThanOrEqual(count);
    await expect(page.locator("#history")).toContainText("What colour is it?");
    await expect(page.locator("#padLock")).toBeHidden();
  });

  test("NPC lines can be replayed and the history scrolls back", async ({ page }) => {
    await open(page);
    await talkTo(page, "ume");
    for (const q of ["Can it fly?", "Can it swim?", "Is it big?", "What color is it?", "How many legs does it have?", "Is it a bird?", "Where does it live?"]) await ask(page, q);
    await expect(page.locator("#history .replay").first()).toBeVisible();
    const scrollable = await page.locator("#history").evaluate((el) => el.scrollHeight > el.clientHeight);
    expect(scrollable).toBe(true);
    await page.locator("#history").evaluate((el) => (el.scrollTop = 0));
    await expect(page.locator("#history .msg").first()).toBeInViewport();
  });

  test("hints suggest what to ask (Japanese first), unfold step by step, and never name the answer", async ({ page }) => {
    await open(page);
    await talkTo(page, "ume");
    await page.click("#hintBtn");
    await expect(page.locator("#hints")).toBeVisible();
    const first = page.locator(".hint").first();
    await expect(first.locator(".topic")).toHaveText(/[ぁ-んァ-ン一-龥]/);
    await expect(first.locator(".full")).toHaveCount(0);
    for (let i = 0; i < 3; i++) await page.locator(".hint").first().click();
    await expect(page.locator(".hint").first().locator(".full")).toBeVisible();
    const text = (await page.locator("#hints").innerText()).toLowerCase();
    expect(text).not.toContain("penguin");
    // A known answer drops out of the hints.
    const asked = await page.locator(".hint").first().locator(".full").innerText();
    await page.click("#hintsClose");
    await ask(page, asked);
    await page.click("#hintBtn");
    await expect(page.locator("#hints")).not.toContainText(asked);
  });

  test("opening hints stops an active recording", async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.__dmw.fakeSpeech({ alternatives: [], delayMs: 99999 }));
    await talkTo(page, "ume");
    await page.click("#micBtn");
    await expect.poll(async () => (await state(page)).mic).toBe("listening");
    await page.click("#hintBtn");
    await expect(page.locator("#hints")).toBeVisible();
    await expect.poll(async () => (await state(page)).mic).toBe("ready");
  });

  test("understands varied phrasing and recasts short questions", async ({ page }) => {
    await open(page);
    await talkTo(page, "ume");
    await ask(page, "it can fly?");
    expect(await lastNpcLines(page, 1)).toMatch(/Can it fly\? No, it can't/);
    await ask(page, "Swim?");
    expect(await lastNpcLines(page, 1)).toMatch(/Yes, it can/);
    await ask(page, "um is it a bird");
    expect(await lastNpcLines(page, 1)).toMatch(/Yes, it is/);
    await ask(page, "blah banana phone yesterday seven");
    expect(await lastNpcLines(page, 1)).toMatch(/Sorry|say it again/);
  });

  test("a repeated question earns nothing more", async ({ page }) => {
    await open(page);
    await talkTo(page, "ume");
    await ask(page, "Can it fly?");
    const s1 = (await state(page)).score;
    expect(s1).toBeGreaterThan(0);
    await ask(page, "Can it fly?");
    await ask(page, "can it fly");
    expect((await state(page)).score).toBe(s1);
  });

  test("ambient residents chat and accept a drawing they like", async ({ page }) => {
    await open(page);
    await talkTo(page, "ben");
    await ask(page, "What's your name?");
    expect(await lastNpcLines(page, 1)).toContain("Ben");
    await ask(page, "What food do you like?");
    expect(await lastNpcLines(page, 1)).toMatch(/bananas/);
    await draw(page, "banana");
    await make(page, "banana");
    await waitIdle(page);
    await expect(page.locator("#history")).toContainText("I love bananas");
    await settle(page);
  });
});

import { expect, test } from "@playwright/test";
import { ask, lastNpcLines, open, state, talkTo } from "./helpers.ts";

test.describe("talking", () => {
  test("Hana's history and deduction state stay when you come back", async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.__dmw.teleport(-34, 2.6));
    await page.keyboard.press("Space");
    await expect.poll(async () => (await state(page)).area).toBe("house");
    await talkTo(page, "hana");
    await expect(page.locator("#history")).toContainText("I'm hungry");
    await ask(page, "What do you want to eat?");
    expect(await lastNpcLines(page, 1)).toContain("vegetable");
    // Permanent likes vs today's wish, in any natural form.
    await ask(page, "you like carrot?");
    expect(await lastNpcLines(page, 1)).toMatch(/Yes, I do/);
    await ask(page, "Do you want a carrot?");
    expect(await lastNpcLines(page, 2)).toMatch(/I like carrots, but I don't want carrots today/);
    await ask(page, "What colour is it?");
    expect(await lastNpcLines(page, 1)).toContain("green");
    const count = await page.locator("#history li").count();
    const before = await state(page);
    await page.click("#leaveBtn");
    await expect(page.locator("#encounter")).toBeHidden();
    await talkTo(page, "hana");
    expect(await page.locator("#history li").count()).toBeGreaterThanOrEqual(count);
    await expect(page.locator("#history")).toContainText("What colour is it?");
    await expect(page.locator("#history")).toContainText("Do you want a carrot?");
    expect((await state(page)).records.hana.wrong).toBe(1);
    await ask(page, "What colour is it?");
    expect((await state(page)).score).toBe(before.score);
  });

  test("NPC lines can be replayed and the history scrolls back", async ({ page }) => {
    await open(page);
    await talkTo(page, "ume");
    for (const q of ["Can it fly?", "Can it swim?", "Is it big?", "What color is it?", "How many legs does it have?", "Is it a bird?", "Where does it live?"]) await ask(page, q);
    const scrollable = await page.locator("#history").evaluate((el) => el.scrollHeight > el.clientHeight);
    expect(scrollable).toBe(true);
    await page.locator("#history").evaluate((el) => (el.scrollTop = 0));
    await expect(page.locator("#history .msg").first()).toBeInViewport();
    await page.locator("#history .msg.npc").first().getByRole("button", { name: "Play again" }).click();
    await expect(page.locator('.bubble[data-id="talk"]')).toHaveText("Hello, dear.");
  });

  test("hints suggest what to ask (Japanese first), unfold step by step, and never name the answer", async ({ page }) => {
    await open(page);
    await talkTo(page, "ume");
    await page.click("#hintBtn");
    await expect(page.locator("#hints")).toBeVisible();
    const first = page.locator(".hint").first();
    await expect(first.locator(".topic")).toHaveText(/[ぁ-んァ-ン一-龥]/);
    await expect(first.locator(".full")).toHaveCount(0);
    const topics = await page.locator(".hint").count();
    for (let i = 0; i < topics; i++) {
      const hint = page.locator(".hint").nth(i);
      for (let step = 0; step < 3; step++) await hint.click();
      await expect(hint.locator(".full")).toBeVisible();
    }
    await expect(page.locator("#hints")).not.toContainText(/penguin/i);
    // A known answer drops out of the hints.
    const asked = await page.locator(".hint").first().locator(".full").innerText();
    await page.click("#hintsClose");
    await ask(page, asked);
    await page.click("#hintBtn");
    await expect(page.locator("#hints")).not.toContainText(asked);
  });

  test("asking a hint never solves the challenge and answer guidance leaves the word blank", async ({ page }) => {
    await open(page);
    await talkTo(page, "ume");
    await page.click("#hintBtn");
    const hint = page.locator('.hint[data-topic="can_it_yn"]');
    for (let i = 0; i < 3; i++) await hint.click();
    await expect(hint.locator(".full")).toHaveText("Can it fly?");
    await hint.locator(".say").click();
    await expect(page.locator("#history .msg.player").last()).toContainText("Can it fly?");
    await expect(page.locator("#history .msg.player .via").last()).toHaveText("💡");
    expect(await lastNpcLines(page, 1)).toContain("No, it can't");
    expect((await state(page)).records.ume).toMatchObject({ status: "active", wrong: 0, points: { solution: 0 } });
    await expect(page.locator("#scoreCard")).toBeHidden();

    await ask(page, "Can it swim?");
    await ask(page, "What color is it?");
    await page.click("#hintBtn");
    const prompt = page.locator('.hint[data-topic="answer_prompt"]');
    for (let i = 0; i < 3; i++) await prompt.click();
    await expect(prompt.locator(".full")).toContainText("Is it a ...?");
    await expect(prompt.locator(".say")).toHaveCount(0);
    await expect(page.locator("#hints")).not.toContainText(/penguin/i);
    expect((await state(page)).mode).toBe("talk");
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

  test("ambient residents chat about their preferences", async ({ page }) => {
    await open(page);
    await talkTo(page, "ben");
    await ask(page, "What's your name?");
    expect(await lastNpcLines(page, 1)).toContain("Ben");
    await ask(page, "What food do you like?");
    expect(await lastNpcLines(page, 1)).toMatch(/bananas/);
    await ask(page, "Do you want a banana?");
    expect(await lastNpcLines(page, 1)).toContain("I like bananas");
    const s = await state(page);
    expect(s.mode).toBe("talk");
    expect(s.props.some((p) => p.id === "banana")).toBe(false);
  });
});

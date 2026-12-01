import { expect, test } from "@playwright/test";
import { ask, finishSuccess, lastNpcLines, open, settle, solve, state, talkTo } from "./helpers.ts";

test.describe("deduction", () => {
  test("a spoken answer helps Hana, who eats the broccoli, earns points and stays helped after reload", async ({ page }) => {
    await open(page);
    await talkTo(page, "hana");
    await ask(page, "What do you want to eat?");
    await ask(page, "What does it look like?");
    await page.evaluate(() => window.__dmw.fakeSpeech({ alternatives: ["is it broccoli", "is it broccoli", "is it broccoli today"] }));
    await page.click("#micBtn");
    await expect(page.locator("#micStatus")).toHaveAttribute("data-state", "listening");
    // The scripted student answers aloud; the normal silence finish submits the turn.
    await expect(page.locator("#history .msg.player").last()).toContainText("is it broccoli", { timeout: 10_000 });
    await expect(page.locator("#history .msg.player .via").last()).toHaveText("🎤");
    await expect(page.locator("#history .msg.npc").last()).toContainText(/Broccoli! Yes! Thank you!/);
    await expect(page.locator("#encounter")).toHaveClass(/retracted/);
    await expect.poll(async () => (await state(page)).props.filter((p) => p.id === "broccoli"), { timeout: 15_000 }).toHaveLength(1);
    await expect.poll(async () => (await state(page)).residents.hana.arms, { timeout: 15_000 }).toBe("eat");
    await finishSuccess(page);
    const solved = await state(page);
    expect(solved.records.hana).toMatchObject({ status: "done", accepted: "broccoli", points: { solution: 40, efficiency: 10 } });
    expect(solved.score).toBeGreaterThan(50);
    await expect(page.locator("#picnic .chip.done")).toContainText("Hana");

    await open(page, "test&fakemic");
    const restored = await state(page);
    expect(restored.records.hana).toEqual(solved.records.hana);
    expect(restored.score).toBe(solved.score);
    await talkTo(page, "hana");
    await expect(page.locator("#history")).toContainText("is it broccoli");
    await expect(page.locator("#history")).toContainText("Broccoli! Yes! Thank you!");
  });

  test("the correct guess right after the opening completes the challenge", async ({ page }) => {
    await open(page);
    await talkTo(page, "yui");
    await expect(page.locator("#history")).toContainText("I want to play music!");
    await expect(page.locator("#history .msg.player")).toHaveCount(0);
    await ask(page, "Is it a guitar?");
    await finishSuccess(page);
    expect((await state(page)).records.yui).toMatchObject({ status: "done", accepted: "guitar", wrong: 0 });
  });

  test("preferences and properties provide clues without making a proposal", async ({ page }) => {
    await open(page);
    await talkTo(page, "hana");
    for (const question of ["Do you like broccoli?", "Is it green?"]) {
      await ask(page, question);
      expect(await lastNpcLines(page, 1)).toMatch(/^Yes/);
      const s = await state(page);
      expect(s.mode).toBe("talk");
      expect(s.records.hana).toMatchObject({ status: "active", wrong: 0, points: { solution: 0 } });
      expect(s.props.some((p) => p.id === "broccoli")).toBe(false);
    }
  });

  test("a wrong proposal gets a natural reply and the conversation continues without creating anything", async ({ page }) => {
    await open(page);
    await talkTo(page, "yui");
    const before = await state(page);
    await ask(page, "Do you want a banana?");
    expect(await lastNpcLines(page, 2)).toMatch(/can't play with a banana|No, thank you/);
    const after = await state(page);
    expect(after.records.yui).toMatchObject({ status: "active", wrong: 1, points: { solution: 0 } });
    expect(after.mode).toBe("talk");
    expect(after.props).toHaveLength(before.props.length);
    expect(after.creatures).toHaveLength(before.creatures.length);
    await expect(page.locator("#history .msg.player").last()).toContainText("Do you want a banana?");
    await ask(page, "Does it have strings?");
    expect(await lastNpcLines(page, 1)).toMatch(/Yes/);
    await ask(page, "Do you want a guitar?");
    await finishSuccess(page);
    expect((await state(page)).records.yui).toMatchObject({ status: "done", accepted: "guitar", wrong: 1 });
  });

  test("a speech turn with no result does not count as a wrong answer", async ({ page }) => {
    await open(page);
    await talkTo(page, "hana");
    await page.evaluate(() => window.__dmw.fakeSpeech({ alternatives: [] }));
    const before = await state(page);
    await page.click("#micBtn");
    await expect(page.locator("#micStatus")).toHaveAttribute("data-state", "listening");
    await page.click("#micBtn");
    await expect(page.locator("#micStatus")).toHaveAttribute("data-state", "nospeech");
    const after = await state(page);
    expect(after.records.hana).toEqual(before.records.hana);
    expect(after.score).toBe(before.score);
    expect(after.mode).toBe("talk");
    await expect(page.locator("#history .msg.player")).toHaveCount(0);
  });

  test("two immediate answer submissions produce one history turn, one scene and one reward", async ({ page }) => {
    await open(page);
    await talkTo(page, "yui");
    const before = await state(page);
    await page.click("#keysBtn");
    await expect(page.locator("#typeInput")).toBeEditable();
    await expect(page.locator("#typeSend")).toBeEnabled();
    await page.locator("#typeRow").evaluate((element) => {
      const input = element.querySelector<HTMLInputElement>("#typeInput")!;
      for (let i = 0; i < 2; i++) {
        input.value = "Is it a guitar?";
        element.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      }
    });
    await expect(page.locator("#encounter")).toHaveJSProperty("inert", true);
    await expect(page.locator("#scoreCard")).toBeVisible({ timeout: 60_000 });
    await expect(page.locator("#history .msg.player")).toHaveCount(1);
    await expect(page.locator("#history .msg.npc").filter({ hasText: /guitar! Thank you! Listen!/i })).toHaveCount(1);
    await finishSuccess(page);
    await expect(page.locator("#scoreCard")).toBeHidden();
    const after = await state(page);
    const record = after.records.yui;
    expect(record.points).toMatchObject({ solution: 40, communication: 6, efficiency: 10 });
    expect(after.score - before.score).toBe(56);
    expect(after.props.filter((p) => p.id === "guitar")).toHaveLength(1);
    await expect(page.locator("#picnic .chip.done")).toHaveCount(1);
  });

  test("Sora's open riddle explains a wrong guess and accepts different animals across resets", async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.__dmw.setTimeScale(2));
    await talkTo(page, "sora");
    await ask(page, "Is it a fish?");
    expect(await lastNpcLines(page, 1)).toContain("A fish can swim, but it can't walk.");
    expect((await state(page)).creatures.some((c) => c.id === "fish")).toBe(false);
    await ask(page, "Is it a frog?");
    await finishSuccess(page);
    expect((await state(page)).records.sora.accepted).toBe("frog");
    expect((await state(page)).creatures).toEqual(expect.arrayContaining([expect.objectContaining({ id: "frog", owner: "pond" })]));

    await open(page);
    await page.evaluate(() => window.__dmw.setTimeScale(2));
    await talkTo(page, "sora");
    expect((await state(page)).records.sora).toMatchObject({ status: "active", wrong: 0 });
    expect((await state(page)).creatures.some((c) => c.id === "frog")).toBe(false);
    await ask(page, "Is it a turtle?");
    await finishSuccess(page);
    const s = await state(page);
    expect(s.records.sora).toMatchObject({ status: "done", accepted: "turtle" });
    expect(s.creatures).toEqual(expect.arrayContaining([expect.objectContaining({ id: "turtle", owner: "pond" })]));
  });

  test("Ms. Rio accepts a cold and sweet answer and explains why others do not fit", async ({ page }) => {
    await open(page);
    await talkTo(page, "rio");
    await ask(page, "Is it cake?");
    expect(await lastNpcLines(page, 1)).toContain("Cake is sweet, but it isn't cold.");
    await ask(page, "Do you want ice cream?");
    await finishSuccess(page);
    expect((await state(page)).records.rio).toMatchObject({ status: "done", accepted: "ice cream" });
  });

  test("a pond animal answers questions about what it can do and demonstrates an ability", async ({ page }) => {
    await open(page);
    await solve(page, "sora", [], "Is it a frog?");
    await expect.poll(() => page.evaluate(() => window.__dmw.talkCreature("frog")), {
      message: "HARNESS_PRECONDITION_FAILED: could not talk to the frog"
    }).toBe(true);
    await settle(page);
    await ask(page, "Can you jump?");
    expect(await lastNpcLines(page, 1)).toContain("Yes, I can");
    const frog = async () => (await state(page)).creatures.find((c) => c.id === "frog");
    await expect.poll(async () => (await frog())?.lift ?? 0, {
      intervals: [100],
      message: "HARNESS_PRECONDITION_FAILED: did not observe the frog jump before checking its landing"
    }).toBeGreaterThan(0.4);
    await expect.poll(async () => {
      const creature = await frog();
      return creature && !creature.busy ? Math.abs(creature.lift) : Infinity;
    }, { message: "frog returns to its pond resting height after the jump sequence" }).toBeLessThan(0.1);
    await ask(page, "Can you fly?");
    expect(await lastNpcLines(page, 1)).toContain("No, I can't");
  });
});

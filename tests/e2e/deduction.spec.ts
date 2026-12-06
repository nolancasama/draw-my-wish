import { expect, test, type Page } from "@playwright/test";
import { ask, BUBBLE, finishSuccess, FRESH, hintRow, open, precondition, quizQuery, settle, solve, state, submit, talkTo } from "./helpers.ts";

async function reveal(page: Page, count: number): Promise<void> {
  for (let hint = 2; hint <= count; hint++) {
    await precondition(`hint ${hint} can be requested`, () => expect(page.locator("#nextHint")).toBeEnabled());
    await page.locator("#nextHint").click();
    await expect(hintRow(page, hint)).toHaveAttribute("data-revealed", "true");
  }
}

test.describe("three hint scoring", () => {
  for (const [hints, points] of [[1, 100], [2, 75], [3, 50]]) {
    test(`${hints} hint(s) shows +${points} for a correct typed answer`, async ({ page }) => {
      await open(page, `${FRESH}&${quizQuery({ npc: "ume", id: "ume-penguin" })}`);
      await page.evaluate(() => window.__dmw.setTimeScale(3));
      await talkTo(page, "ume");
      await precondition("penguin quiz is open", () => expect(hintRow(page, 1)).toHaveAttribute("data-revealed", "true"));
      await reveal(page, hints);
      await expect(page.locator("#quizPotential")).toHaveText(String(points));
      await submit(page, "Is it a penguin?");
      await expect(page.locator("#encounter")).toHaveJSProperty("inert", true);
      await expect(page.locator(BUBBLE)).toHaveText("That's right! It's a penguin!");
      await expect(page.locator(BUBBLE)).toHaveText("Thank you! I like my penguin!", { timeout: 30_000 });
      await finishSuccess(page, points);
      const s = await state(page);
      expect(s.score).toBe(points);
      expect(s.earnedPoints.ume).toBe(points);
      expect(s.quizzes.ume).toMatchObject({ mysteryId: "ume-penguin", revealed: hints, status: "done", points });
      expect(s.accepted.ume).toBe("penguin");
      expect(s.creatures.filter((c) => c.id === "penguin" && c.owner === "pond")).toHaveLength(1);
    });
  }

  test("recognized wrong guesses give a reply, cost ten once each, and cannot go below ten", async ({ page }) => {
    await open(page, `${FRESH}&${quizQuery({ npc: "sora", id: "sora-penguin" })}`);
    await page.evaluate(() => window.__dmw.setTimeScale(3));
    await talkTo(page, "sora");
    await precondition("first hint and locked second hint are shown", async () => {
      await expect(hintRow(page, 1)).toHaveAttribute("data-revealed", "true");
      await expect(hintRow(page, 2)).toHaveAttribute("data-revealed", "false");
    });
    const before = await state(page);
    await submit(page, "duck");
    await expect(page.locator(BUBBLE)).toHaveText("Good idea! But it's not that one.");
    await expect(hintRow(page, 2).locator(".hint-en")).toHaveText("?????");
    await expect(page.locator("#quizPotential")).toHaveText("90");
    const firstWrong = await state(page);
    expect(firstWrong.mode).toBe("talk");
    expect(firstWrong.props).toHaveLength(before.props.length);
    expect(firstWrong.creatures).toHaveLength(before.creatures.length);
    expect(firstWrong.score).toBe(0);

    await reveal(page, 3);
    await submit(page, "Is it a duck?");
    await expect(page.locator(BUBBLE)).toHaveText("A duck can fly!");
    await expect(page.locator("#quizPotential")).toHaveText("40");
    for (const [guess, remaining] of [["swan", 30], ["eagle", 20], ["frog", 10], ["sailboat", 10]] as const) {
      await submit(page, guess);
      await expect.poll(async () => (await state(page)).quizzes.sora.wrong).toContain(guess);
      await expect(page.locator("#quizPotential")).toHaveText(String(remaining));
    }
    await submit(page, "Can it swim?");
    await expect(page.locator(BUBBLE)).toHaveText("What do you think it is?");
    expect((await state(page)).quizzes.sora.wrong).toEqual(["duck", "swan", "eagle", "frog", "sailboat"]);
    await submit(page, "penguin");
    await finishSuccess(page, 10);
    expect((await state(page)).score).toBe(10);
  });

  test("an alternative answer is accepted, and the journal records only the actual solved object", async ({ page }) => {
    await open(page, `${FRESH}&${quizQuery({ npc: "jiro", id: "jiro-bread" })}`);
    await page.evaluate(() => window.__dmw.setTimeScale(3));
    await talkTo(page, "jiro");
    await precondition("bread mystery first hint is visible", () => expect(hintRow(page, 1).locator(".hint-en")).toHaveText("You can eat it."));
    await reveal(page, 2);
    await submit(page, "a donut");
    await expect(page.locator(BUBBLE)).toHaveText("That's right! It's a donut!");
    await finishSuccess(page, 75);
    expect((await state(page)).accepted.jiro).toBe("donut");
    await page.locator("#journalBtn").click();
    const jiro = page.locator("#journal .journal-entry").filter({ hasText: "Grandpa Jiro" });
    await precondition("Grandpa's journal entry is visible", () => expect(jiro).toBeVisible());
    await expect(jiro).toContainText("donut");
    await expect(jiro).toContainText("75");
    await expect(jiro).not.toContainText("bread");
  });
});

test("a solved animal still chats and demonstrates its abilities", async ({ page }) => {
  await open(page, `${FRESH}&${quizQuery({ npc: "sora", id: "sora-frog" })}`);
  await page.evaluate(() => window.__dmw.setTimeScale(3));
  await solve(page, "sora", "frog");
  await page.evaluate(() => window.__dmw.setTimeScale(1));
  await precondition("conversation with the pond frog", async () => {
    expect(await page.evaluate(() => window.__dmw.talkCreature("frog"))).toBe(true);
    await settle(page);
  });
  expect(await ask(page, "Can you jump?")).toContain("Yes, I can");
  const frog = async () => (await state(page)).creatures.find((c) => c.id === "frog");
  await precondition("frog reaches the top of its jump", () => expect.poll(async () => (await frog())?.lift ?? 0, {
    intervals: [50], timeout: 10_000
  }).toBeGreaterThan(0.4));
  await expect.poll(async () => {
    const creature = await frog();
    return creature && !creature.busy ? Math.abs(creature.lift) : Infinity;
  }).toBeLessThan(0.1);
  expect(await ask(page, "Can you fly?")).toContain("No, I can't");
});

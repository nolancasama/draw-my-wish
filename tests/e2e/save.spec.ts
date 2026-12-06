import { expect, test } from "@playwright/test";
import { open, state, talkTo } from "./helpers.ts";

const SAVE_KEY = "draw-my-wish.save.v1";

test("a v1 save keeps solved scenes, pond animals, settings and legacy history as text", async ({ page }) => {
  const settings = { slow: true, sound: false, typeOnly: true };
  const legacy = {
    v: 1,
    score: 56,
    accepted: { yui: "guitar" },
    partyDone: true,
    settings,
    records: {
      yui: {
        id: "yui", status: "done", accepted: "guitar", unlocked: true,
        canvas: { strokes: [] }, facts: ["has:strings"], feedbackFacts: [], asked: [], socialAsked: [],
        wrong: 0, points: { solution: 40, communication: 6, discovery: 0, efficiency: 10 },
        feeling: "happy", turn: 1, hintKeys: [],
        history: [
          { who: "npc", text: "I want to play music!", t: 1 },
          { who: "drawing", text: "broccoli", label: "broccoli", thumb: "data:image/png;base64,AA==", accepted: false, t: 2 },
          { who: "drawing", text: "guitar", label: "guitar", thumb: "data:image/png;base64,AA==", accepted: true, t: 3 }
        ]
      }
    },
    leftovers: [{ id: "car", x: 20, z: 5, area: "town" }, { id: "duck", x: 21, z: 5, area: "town" }],
    pondAnimals: [{ id: "frog", x: 30, z: -20 }],
    obsolete: { canvas: true }
  };
  await page.addInitScript(({ key, save }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(save));
  }, { key: SAVE_KEY, save: legacy });
  await open(page, "test&fakemic");
  const restored = await state(page);
  expect(restored.score).toBe(legacy.score);
  expect(restored.partyDone).toBe(true);
  expect(restored.records.yui).toMatchObject({
    status: "done", accepted: "guitar", points: legacy.records.yui.points, history: 3
  });
  expect(restored.props.some((p) => p.id === "guitar")).toBe(true);
  expect(restored.props.some((p) => p.id === "car")).toBe(false);
  expect(restored.creatures).toEqual(expect.arrayContaining([expect.objectContaining({ id: "frog", owner: "pond" })]));
  expect(restored.creatures.some((c) => c.id === "duck")).toBe(false);
  await expect.poll(async () => (await state(page)).residents.yui.arms).toBe("strum");

  await page.click("#settingsBtn");
  await expect(page.locator("#setSlow")).toBeChecked();
  await expect(page.locator("#setSound")).not.toBeChecked();
  await expect(page.locator("#setTypeOnly")).toBeChecked();
  await page.click("#settingsClose");
  await talkTo(page, "yui");
  await expect(page.locator("#history .msg.legacy")).toHaveText(["(drawing) broccoli", "(drawing) guitar"]);
  await expect(page.locator("#history img")).toHaveCount(0);
  await expect(page.locator("#history .msg.npc").first().getByRole("button", { name: "Play again" })).toBeVisible();
  await page.click("#leaveBtn");
  await expect(page.locator("#encounter")).toBeHidden();

  const written = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), SAVE_KEY);
  expect(written).toMatchObject({ v: 3, accepted: legacy.accepted, score: legacy.score, partyDone: true, settings, tutorial: { done: true } });
  // The old per-resident score is kept; every unfinished resident gets a quiz.
  expect(written.earnedPoints).toEqual({ yui: 56 });
  for (const id of ["hana", "jiro", "kenta", "mei", "rio", "sora", "ume"]) {
    expect(written.assignments[id], id).toMatch(new RegExp(`^${id}-`));
    expect(written.quizzes[id]).toMatchObject({ revealed: 1, wrong: [], status: "open" });
  }
  expect(written.pondAnimals).toEqual([expect.objectContaining({ id: "frog" })]);
  expect(written).not.toHaveProperty("leftovers");
  expect(written.records.yui).not.toHaveProperty("unlocked");
  expect(written.records.yui).not.toHaveProperty("canvas");
  expect(written.records.yui.history.filter((item: { who: string }) => item.who === "legacy")).toEqual([
    { who: "legacy", text: "(drawing) broccoli", t: 2 },
    { who: "legacy", text: "(drawing) guitar", t: 3 }
  ]);
});

test("revealed hints, wrong guesses and the assigned mystery survive a reload; a new seed draws differently", async ({ page }) => {
  await open(page, "test&fakemic&reset&seed=12");
  const first = (await state(page)).assignments;
  await talkTo(page, "kenta");
  await page.locator("#nextHint").click();
  await expect(page.locator('#quizHints .quiz-hint[data-hint="2"]')).toHaveAttribute("data-revealed", "true");
  await page.fill("#typeInput", "a car");
  await page.locator("#typeSend").click();
  await expect.poll(async () => (await state(page)).quizzes.kenta.wrong).toEqual(["car"]);
  await page.click("#leaveBtn");

  await open(page, "test&fakemic");
  const restored = await state(page);
  expect(restored.assignments).toEqual(first);
  expect(restored.quizzes.kenta).toMatchObject({ revealed: 2, wrong: ["car"], status: "open" });
  await talkTo(page, "kenta");
  await expect(page.locator('#quizHints .quiz-hint[data-hint="2"]')).toHaveAttribute("data-revealed", "true");
  await expect(page.locator('#quizHints .quiz-hint[data-hint="3"]')).toHaveAttribute("data-revealed", "false");
  await expect(page.locator("#quizPotential")).toHaveText("65");

  const draws = new Set([JSON.stringify(first)]);
  for (const seed of [1, 2, 3]) {
    await open(page, `test&fakemic&reset&seed=${seed}`);
    draws.add(JSON.stringify((await state(page)).assignments));
  }
  expect(draws.size).toBeGreaterThan(1);
});

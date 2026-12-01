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
  expect(written).toMatchObject({ v: 2, accepted: legacy.accepted, score: legacy.score, partyDone: true, settings });
  expect(written.pondAnimals).toEqual([expect.objectContaining({ id: "frog" })]);
  expect(written).not.toHaveProperty("leftovers");
  expect(written.records.yui).not.toHaveProperty("unlocked");
  expect(written.records.yui).not.toHaveProperty("canvas");
  expect(written.records.yui.history.filter((item: { who: string }) => item.who === "legacy")).toEqual([
    { who: "legacy", text: "(drawing) broccoli", t: 2 },
    { who: "legacy", text: "(drawing) guitar", t: 3 }
  ]);
});

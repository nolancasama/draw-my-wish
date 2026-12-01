import { expect, test } from "@playwright/test";
import { ask, finishSuccess, open, solve, state, talkTo } from "./helpers.ts";

test.describe("lasting scenes", () => {
  test("Kenta rides off and keeps riding; the soccer friends start playing and Kenta joins", async ({ page }) => {
    await open(page);
    await solve(page, "mei", ["What do you want to do?", "What sport do you like?"], "Is it a soccer ball?");
    expect((await state(page)).soccerPlayers).toEqual(expect.arrayContaining(["mei", "riku"]));
    await talkTo(page, "kenta");
    await ask(page, "What do you want to do?");
    await ask(page, "Do you want a bicycle?");
    await expect.poll(async () => (await state(page)).residents.kenta.mount, { timeout: 20_000 }).toBe("bicycle");
    await finishSuccess(page);
    let s = await state(page);
    expect(s.records.kenta.status).toBe("done");
    // Kenta heads to the field, parks the bike and plays.
    await expect.poll(async () => (await state(page)).soccerPlayers, { timeout: 90_000 }).toContain("kenta");
    s = await state(page);
    expect(s.residents.kenta.mount).toBeNull();
    expect(s.props.some((p: { id: string }) => p.id === "bicycle")).toBe(true);
    // After a reload the scenes are rebuilt.
    await open(page, "test&fakemic");
    s = await state(page);
    expect(s.soccer).toBe(true);
    expect(s.props.some((p: { id: string }) => p.id === "soccer ball")).toBe(true);
    expect(s.records.kenta.accepted).toBe("bicycle");
    expect(s.props.some((p) => p.id === "bicycle")).toBe(true);
  });

  test("Grandpa: any food he likes, not the ones he doesn't", async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.__dmw.teleport(300, 3, "house"));
    await talkTo(page, "jiro");
    await ask(page, "What food don't you like?");
    await expect(page.locator("#history .msg.npc").last()).toContainText("mushrooms");
    await ask(page, "Do you want a mushroom?");
    await expect(page.locator("#history .msg.npc").last()).toContainText("I don't like mushrooms");
    expect((await state(page)).records.jiro).toMatchObject({ status: "active", wrong: 1 });
    await ask(page, "Do you want pizza?");
    await finishSuccess(page);
    expect((await state(page)).records.jiro).toMatchObject({ status: "done", accepted: "pizza" });
  });
});

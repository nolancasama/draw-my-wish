import { expect, test } from "@playwright/test";
import { FRESH, open, PICNIC_QUIZZES, quizQuery, solve, state } from "./helpers.ts";

const QUIZZES = `${FRESH}&${quizQuery(...PICNIC_QUIZZES)}`;

test.describe("lasting scenes", () => {
  test("Kenta rides off and keeps riding; the soccer friends start playing and Kenta joins", async ({ page }) => {
    await open(page, QUIZZES);
    await page.evaluate(() => window.__dmw.setTimeScale(3));
    await solve(page, "mei", "soccer ball");
    expect((await state(page)).soccerPlayers).toEqual(expect.arrayContaining(["mei", "riku"]));
    await solve(page, "kenta", "bicycle");
    let s = await state(page);
    expect(s.records.kenta.status).toBe("done");
    // Kenta heads to the field, parks the bike and plays.
    await expect.poll(async () => (await state(page)).soccerPlayers, { timeout: 90_000 }).toContain("kenta");
    s = await state(page);
    expect(s.residents.kenta.mount).toBeNull();
    expect(s.props.some((p) => p.id === "bicycle")).toBe(true);
    // After a reload the scenes are rebuilt.
    await open(page, "test&fakemic");
    s = await state(page);
    expect(s.soccer).toBe(true);
    expect(s.props.some((p) => p.id === "soccer ball")).toBe(true);
    expect(s.accepted.kenta).toBe("bicycle");
    expect(s.props.some((p) => p.id === "bicycle")).toBe(true);
  });

  test("Grandpa eats the food from his quiz in the house", async ({ page }) => {
    await open(page, QUIZZES);
    await page.evaluate(() => window.__dmw.setTimeScale(3));
    await page.evaluate(() => window.__dmw.teleport(300, 3, "house"));
    await solve(page, "jiro", "hamburger");
    expect((await state(page)).records.jiro).toMatchObject({ status: "done", accepted: "hamburger" });
  });
});

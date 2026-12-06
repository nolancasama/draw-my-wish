/**
 * Tier 2: captures evidence screenshots for review.
 * Files go to test-results/evidence/<renderer>/.
 */
import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { BUBBLE, FRESH, finishSuccess, open, PICNIC_QUIZZES, precondition, quizQuery, solve, state, submit, talkTo } from "../e2e/helpers.ts";

test("tutorial, quiz, materialization and picnic", async ({ page }) => {
  const renderer = (process.env.CB_WEBGL_RENDERER ?? "gpu").replace(/[^a-z0-9]+/gi, "-").slice(0, 40);
  const dir = `test-results/evidence/${renderer}`;
  mkdirSync(dir, { recursive: true });
  const shot = (name: string) => page.screenshot({ path: `${dir}/${name}.png` });
  const bubble = page.locator(BUBBLE);
  await precondition("town renders with the practice guide", async () => {
    await open(page, `${FRESH}&${quizQuery(...PICNIC_QUIZZES)}`, "keep");
    await expect.poll(async () => (await state(page)).drawCalls).toBeGreaterThan(0);
    await expect(page.locator("#tutorial")).toBeVisible();
  });
  await shot("00-tutorial");
  await page.locator("#tutorialSkip").click();
  await shot("01-explore");

  await precondition("Kenta's quiz opens and the camera settles", () => talkTo(page, "kenta"));
  await precondition("hint 1 is read", () => expect(bubble).toHaveText("You can ride it.", { timeout: 15_000 }));
  await shot("02-quiz");
  await page.locator("#nextHint").click();
  await page.locator("#nextHint").click();
  await page.locator('#quizHints .quiz-hint[data-hint="2"] .hint-translate').click();
  await shot("03-three-hints-japanese");

  await submit(page, "a car");
  await precondition("Kenta's wrong-answer reply is visible", () => expect(bubble).toContainText("car"));
  await shot("04-wrong-answer");

  await submit(page, "bicycle");
  await precondition("the bicycle is nearly there", () => page.waitForFunction(() => {
    const { phase, materializeProgress } = window.__dmw.state();
    return phase === "materialize" && materializeProgress !== null && materializeProgress >= 0.62;
  }, null, { timeout: 10_000 }));
  await shot("05-materialize");
  await precondition("Kenta is riding", () => page.waitForFunction(() =>
    window.__dmw.state().residents.kenta.base === "rideBike"
  ));
  await shot("06-riding");
  await precondition("the earned points are visible", () => expect(page.locator("#quizPoints")).toBeVisible({ timeout: 60_000 }));
  await shot("07-points");
  await finishSuccess(page, 40);

  await page.evaluate(() => window.__dmw.setTimeScale(3));
  await precondition("Mei and Riku are helped", () => solve(page, "mei", "soccer ball"));
  await precondition("Yui is helped", () => solve(page, "yui", "guitar"));
  await page.evaluate(() => window.__dmw.setTimeScale(1));
  await precondition("Yui keeps playing after returning to exploration", () => page.waitForFunction(() => {
    const { cameraSettled, residents } = window.__dmw.state();
    return cameraSettled && residents.yui.arms === "strum";
  }));
  await shot("08-yui-playing");
  await page.evaluate(() => window.__dmw.setTimeScale(3));
  await precondition("Rio is helped", () => solve(page, "rio", "ice cream"));
  await precondition("Sora is helped", () => solve(page, "sora", "frog"));
  await precondition("Ume is helped", () => solve(page, "ume", "penguin"));
  await precondition("Grandpa is helped", () => solve(page, "jiro", "hamburger"));
  await page.locator("#journalBtn").click();
  await shot("09-journal");
  await page.locator("#journalClose").click();
  await page.evaluate(() => window.__dmw.setTimeScale(1));
  await precondition("Hana is helped", () => solve(page, "hana", "broccoli", true));
  await precondition("the picnic begins", () =>
    expect(page.locator("#banner", { hasText: "Picnic Party!" })).toBeVisible({ timeout: 15_000 })
  );
  await precondition("the picnic gathering is visible in town", () => page.waitForFunction(() => {
    const { area, mode } = window.__dmw.state();
    const fade = document.getElementById("fade")!;
    return area === "town" && mode === "cinematic" && getComputedStyle(fade).opacity === "0";
  }));
  await shot("10-picnic");
  await precondition("the finale banner is visible", () =>
    expect(page.locator("#banner", { hasText: "Thank you! The town is full of smiles!" })).toBeVisible({ timeout: 90_000 })
  );
  expect((await state(page)).partyDone).toBe(true);
  await shot("11-picnic-finale");
  await precondition("exploration resumes after the party", () =>
    expect.poll(async () => (await state(page)).mode, { timeout: 10_000 }).toBe("explore")
  );
});

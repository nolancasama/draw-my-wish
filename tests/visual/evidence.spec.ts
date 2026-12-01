/**
 * Tier 2: captures evidence screenshots for review.
 * Files go to test-results/evidence/<renderer>/.
 */
import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { ask, open, solve, state, talkTo } from "../e2e/helpers.ts";

async function precondition(description: string, reach: () => PromiseLike<unknown>): Promise<void> {
  try {
    await reach();
  } catch (error) {
    throw new Error(`HARNESS_PRECONDITION_FAILED: ${description}`, { cause: error });
  }
}

test("conversation, materialization and picnic", async ({ page }) => {
  const renderer = (process.env.CB_WEBGL_RENDERER ?? "gpu").replace(/[^a-z0-9]+/gi, "-").slice(0, 40);
  const dir = `test-results/evidence/${renderer}`;
  mkdirSync(dir, { recursive: true });
  const shot = (name: string) => page.screenshot({ path: `${dir}/${name}.png` });
  const bubble = page.locator('#bubbles [data-id="talk"]');
  await precondition("town renders", async () => {
    await open(page);
    await expect.poll(async () => (await state(page)).drawCalls).toBeGreaterThan(0);
  });
  await shot("01-explore");

  await precondition("Kenta's conversation opens and the camera settles", async () => {
    await talkTo(page, "kenta");
    await page.waitForFunction(() => window.__dmw.state().cameraSettled);
  });
  await ask(page, "What do you want to do?");
  await precondition("Kenta's reply is visible", () => expect(bubble).toHaveText("I want to ride something!"));
  await shot("02-talk");
  await page.click("#hintBtn");
  await precondition("hints are open", () => expect(page.locator("#hints")).toBeVisible());
  for (let i = 0; i < 3; i++) await page.locator("button.hint").first().click();
  await shot("03-hints");
  await page.click("#hintsClose");

  const before = await state(page);
  await ask(page, "Do you want a car?");
  expect((await state(page)).records.kenta.wrong).toBe(before.records.kenta.wrong + 1);
  await precondition("Kenta's wrong-answer reply is visible", () =>
    expect(bubble).toHaveText("A car? I can't drive! I'm a kid.")
  );
  await shot("04-wrong-answer");

  await ask(page, "Do you want to ride a bicycle?");
  expect((await state(page)).records.kenta.status).toBe("done");
  await precondition("the bicycle is halfway through appearing", () => page.waitForFunction(() => {
    const { phase, materializeProgress } = window.__dmw.state();
    return phase === "materialize" && materializeProgress !== null && materializeProgress >= 0.62;
  }, null, { timeout: 10_000 }));
  await shot("05-materialize");
  await precondition("Kenta is riding", () => page.waitForFunction(() =>
    window.__dmw.state().residents.kenta.base === "rideBike"
  ));
  await shot("06-riding");
  await precondition("the scorecard is visible", () => expect(page.locator("#scoreCard")).toBeVisible({ timeout: 60_000 }));
  await shot("07-score");
  await page.click("#continueBtn");
  await precondition("exploration resumes", () => expect.poll(async () => (await state(page)).mode).toBe("explore"));

  await precondition("Mei and Riku are helped", () => solve(page, "mei", [], "Do you want to play soccer?"));
  await precondition("Yui is helped", () => solve(page, "yui", [], "Do you want to play the guitar?"));
  await precondition("Yui keeps playing after returning to exploration", () => page.waitForFunction(() => {
    const { cameraSettled, residents } = window.__dmw.state();
    return cameraSettled && residents.yui.arms === "strum";
  }));
  await shot("08-yui-playing");
  await precondition("Rio is helped", () => solve(page, "rio", [], "How about ice cream?"));
  await precondition("Sora is helped", () => solve(page, "sora", [], "Is it a frog?"));
  await precondition("Ume is helped", () => solve(page, "ume", [], "Is it a penguin?"));
  await precondition("Grandpa is helped", () => solve(page, "jiro", [], "Do you want an apple?"));
  await precondition("Hana's conversation opens", () => talkTo(page, "hana"));
  await ask(page, "Is it broccoli?");
  await precondition("the last scorecard is visible", () => expect(page.locator("#scoreCard")).toBeVisible({ timeout: 60_000 }));
  await page.click("#continueBtn");
  await precondition("the picnic begins", () =>
    expect(page.locator("#banner", { hasText: "Picnic Party!" })).toBeVisible({ timeout: 15_000 })
  );
  await precondition("the picnic gathering is visible in town", () => page.waitForFunction(() => {
    const { area, mode } = window.__dmw.state();
    const fade = document.getElementById("fade")!;
    return area === "town" && mode === "cinematic" && getComputedStyle(fade).opacity === "0";
  }));
  await shot("09-picnic");
  await precondition("the finale banner is visible", () =>
    expect(page.locator("#banner", { hasText: "Thank you! The town is full of smiles!" })).toBeVisible({ timeout: 90_000 })
  );
  expect((await state(page)).partyDone).toBe(true);
  await shot("10-picnic-finale");
  await precondition("exploration resumes after the party", () =>
    expect.poll(async () => (await state(page)).mode, { timeout: 10_000 }).toBe("explore")
  );
});

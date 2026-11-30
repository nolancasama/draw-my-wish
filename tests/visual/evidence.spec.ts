/**
 * Tier 2: captures evidence screenshots of key moments for human/controller
 * review (no pixel baselines). Files go to test-results/evidence/<renderer>/.
 */
import { test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { ask, draw, make, open, settle, talkTo, waitIdle } from "../e2e/helpers.ts";

test("key moments", async ({ page }) => {
  const renderer = (process.env.CB_WEBGL_RENDERER ?? "gpu").replace(/[^a-z0-9]+/gi, "-").slice(0, 40);
  const dir = `test-results/evidence/${renderer}`;
  mkdirSync(dir, { recursive: true });
  const shot = (name: string) => page.screenshot({ path: `${dir}/${name}.png` });
  await open(page);
  await page.waitForTimeout(800); // timed-mechanic: first frames
  await shot("01-explore");
  await talkTo(page, "kenta");
  await page.waitForTimeout(1500); // timed-mechanic: camera framing
  await shot("02-talk-locked");
  await ask(page, "What do you want to do?");
  await shot("03-talk-unlocked");
  await page.click("#hintBtn");
  for (let i = 0; i < 3; i++) await page.locator(".hint").first().click();
  await shot("04-hints");
  await page.click("#hintsClose");
  await draw(page, "car");
  await shot("05-drawing");
  await make(page, "car");
  await page.waitForTimeout(1600); // timed-mechanic: magic creation
  await shot("06-creation");
  await waitIdle(page);
  await settle(page);
  await shot("07-rejected");
  await draw(page, "bicycle");
  await make(page, "bicycle");
  await page.waitForTimeout(6000); // timed-mechanic: the ride
  await shot("08-riding");
  await page.locator("#scoreCard").waitFor({ timeout: 60_000 });
  await shot("09-score");
  await page.click("#continueBtn", { force: true });
  await page.evaluate(() => window.__dmw.goTo("yui"));
  await talkTo(page, "yui");
  await draw(page, "guitar");
  await make(page, "guitar");
  await page.waitForTimeout(5000); // timed-mechanic: Yui starts playing
  await shot("10-yui-playing");
});

import { expect, test, type Page } from "@playwright/test";
import { MYSTERIES } from "../../src/data/mysteries.ts";
import { FRESH, open, precondition, quizQuery, submit, talkTo } from "./helpers.ts";

/** One case per resident and answer: every reward object the game can create. */
const CASES = [...new Map(MYSTERIES.filter((m) => m.npc !== "mori").map((m) => [`${m.npc}:${m.answer}`, m])).values()];
/** Residents whose success scene keeps the reward framing (in place, or Kenta riding). */
const IN_PLACE = new Set(["hana", "jiro", "rio", "yui", "kenta"]);

type Shot = NonNullable<ReturnType<Window["__dmw"]["rewardShot"]>>;

async function expectFramed(page: Page, label: string): Promise<void> {
  const shot = await page.evaluate(() => window.__dmw.rewardShot());
  expect(shot, `${label}: reward is being framed`).not.toBeNull();
  expectInside(shot!, label);
}

function expectInside({ box, free }: Shot, label: string): void {
  const m = 6;
  expect(box.left, `${label}: left edge`).toBeGreaterThanOrEqual(free.left - m);
  expect(box.right, `${label}: right edge`).toBeLessThanOrEqual(free.right + m);
  expect(box.top, `${label}: top edge`).toBeGreaterThanOrEqual(free.top - m);
  expect(box.bottom, `${label}: bottom edge`).toBeLessThanOrEqual(free.bottom + m);
}

for (const mystery of CASES) {
  test(`${mystery.npc}: the ${mystery.answer} and the resident stay in frame as it appears`, async ({ page }) => {
    await open(page, `${FRESH}&${quizQuery(mystery)}`);
    await page.evaluate(() => window.__dmw.setTimeScale(2));
    await talkTo(page, mystery.npc);
    await submit(page, mystery.answer);
    // Sample in the same frame that sees the object nearly complete.
    const appearing = await precondition("materialization is nearly complete", async () => (await page.waitForFunction(() => {
      const { phase, materializeProgress } = window.__dmw.state();
      return phase === "materialize" && (materializeProgress ?? 0) >= 0.85 && window.__dmw.rewardShot();
    }, null, { timeout: 30_000, polling: "raf" })).jsonValue());
    expectInside(appearing as Shot, "appearing");
    if (IN_PLACE.has(mystery.npc)) {
      await precondition("success scene is playing", () => page.waitForFunction(() => window.__dmw.state().phase === "scene", null, { timeout: 15_000 }));
      await page.waitForTimeout(1200); // timed-mechanic: sample the scene once it is under way
      await expectFramed(page, "using it");
      await precondition("earned points are shown", () => page.waitForFunction(() => window.__dmw.state().phase === "score", null, { timeout: 30_000 }));
      await page.waitForTimeout(500); // timed-mechanic: the resident keeps moving while points show
      await expectFramed(page, "points");
    }
  });
}

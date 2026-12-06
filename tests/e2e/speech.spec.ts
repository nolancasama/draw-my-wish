import { expect, test } from "@playwright/test";
import { BUBBLE, finishSuccess, FRESH, open, quizQuery, state, talkTo } from "./helpers.ts";

const PENGUIN = `${FRESH}&${quizQuery({ npc: "ume", id: "ume-penguin" })}`;

test.describe("speaking", () => {
  test("microphone states: ready, getting ready, listening (only once audio starts), processing, answer", async ({ page }) => {
    await open(page, PENGUIN);
    await page.evaluate(() => window.__dmw.fakeSpeech({ alternatives: ["is it a duck", "is it a dog"], delayMs: 900 }));
    await talkTo(page, "ume");
    await expect(page.locator("#micStatus")).toHaveAttribute("data-state", "ready");
    const seen: string[] = [];
    await page.exposeFunction("__seenMic", (s: string) => seen.push(s));
    await page.evaluate(() => {
      new MutationObserver(() => (window as unknown as { __seenMic: (s: string) => void }).__seenMic(document.getElementById("micStatus")!.dataset.state!)).observe(document.getElementById("micStatus")!, { attributes: true });
    });
    await page.click("#micBtn");
    await expect(page.locator("#micStatus")).toHaveAttribute("data-state", "listening");
    expect(seen[0]).toBe("starting");
    // The words arrive; the student presses again to finish.
    await page.waitForTimeout(1300); // timed-mechanic: scripted speech arrives after 900 ms
    await page.click("#micBtn");
    // A duck fits "It can swim", so the reply encourages without a new clue.
    await expect(page.locator(BUBBLE)).toHaveText("Good idea! But it's not that one.");
    expect(seen).toContain("processing");
    expect((await state(page)).quizzes.ume.wrong).toEqual(["duck"]);
  });

  test("no speech: a friendly retry message, and no points lost", async ({ page }) => {
    await open(page, PENGUIN);
    await page.evaluate(() => window.__dmw.fakeSpeech({ alternatives: [] }));
    await talkTo(page, "ume");
    await page.click("#micBtn");
    await expect(page.locator("#micStatus")).toHaveAttribute("data-state", "listening");
    await page.click("#micBtn");
    await expect(page.locator("#micStatus")).toHaveAttribute("data-state", "nospeech");
    await expect(page.locator("#micStatus")).toContainText("I couldn't hear you");
    expect((await state(page)).quizzes.ume.wrong).toEqual([]);
    await expect(page.locator("#quizPotential")).toHaveText("100");
  });

  test("the waveform follows the real microphone signal", async ({ page }) => {
    await open(page, PENGUIN);
    await page.evaluate(() => window.__dmw.fakeSpeech({ alternatives: [], delayMs: 99999 }));
    await talkTo(page, "ume");
    await page.click("#micBtn");
    await expect(page.locator("#micStatus")).toHaveAttribute("data-state", "listening");
    // Chromium's fake microphone beeps once a second: the analyser must see it.
    await expect.poll(() => page.evaluate(() => window.__dmw.micWave(2500)), { timeout: 12_000 }).toBeGreaterThan(20);
  });

  test("without a microphone the quiz is fully playable by typing", async ({ page }) => {
    await open(page, PENGUIN);
    await page.evaluate(() => window.__dmw.fakeSpeech({ error: "not-allowed" }));
    await talkTo(page, "ume");
    await page.click("#micBtn");
    await expect(page.locator("#micStatus")).toHaveAttribute("data-state", "unavailable");
    await expect(page.locator("#micStatus")).toContainText("マイクなしモード");
    await expect(page.locator("#quizPotential")).toHaveText("100");
    await expect(page.locator("#typeInput")).toBeVisible();
    await page.evaluate(() => window.__dmw.setTimeScale(3));
    await page.fill("#typeInput", "It's a penguin.");
    await page.press("#typeInput", "Enter");
    await finishSuccess(page, 100);
    expect((await state(page)).accepted.ume).toBe("penguin");
  });
});

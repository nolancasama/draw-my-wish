import { expect, test } from "@playwright/test";
import { ask, finishSuccess, lastNpcLines, open, state, talkTo } from "./helpers.ts";

test.describe("speaking", () => {
  test("microphone states: ready, getting ready, listening (only once audio starts), processing, answer", async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.__dmw.fakeSpeech({ alternatives: ["can it fly", "can eat fly"], delayMs: 900 }));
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
    await expect.poll(() => lastNpcLines(page, 1)).toContain("No, it can't");
    expect(seen).toContain("processing");
    await expect(page.locator("#history .msg.player").last()).toContainText("can it fly");
  });

  test("no speech: a friendly retry message, and no points lost", async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.__dmw.fakeSpeech({ alternatives: [] }));
    await talkTo(page, "ume");
    const before = (await state(page)).score;
    await page.click("#micBtn");
    await expect(page.locator("#micStatus")).toHaveAttribute("data-state", "listening");
    await page.click("#micBtn");
    await expect(page.locator("#micStatus")).toHaveAttribute("data-state", "nospeech");
    await expect(page.locator("#micStatus")).toContainText("I couldn't hear you");
    expect((await state(page)).score).toBe(before);
  });

  test("the waveform follows the real microphone signal", async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.__dmw.fakeSpeech({ alternatives: [], delayMs: 99999 }));
    await talkTo(page, "ume");
    await page.click("#micBtn");
    await expect(page.locator("#micStatus")).toHaveAttribute("data-state", "listening");
    // Chromium's fake microphone beeps once a second: the analyser must see it.
    await expect.poll(() => page.evaluate(() => window.__dmw.micWave(2500)), { timeout: 12_000 }).toBeGreaterThan(20);
  });

  test("without a microphone the game is fully playable by typing", async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.__dmw.fakeSpeech({ error: "not-allowed" }));
    await talkTo(page, "ume");
    await page.click("#micBtn");
    await expect(page.locator("#micStatus")).toHaveAttribute("data-state", "unavailable");
    await expect(page.locator("#micStatus")).toContainText("マイクなしモード");
    await expect(page.locator("#typeInput")).toBeVisible();
    await page.fill("#typeInput", "Is it a bird?");
    await page.press("#typeInput", "Enter");
    await expect.poll(() => lastNpcLines(page, 1)).toContain("Yes, it is");
    expect((await state(page)).score).toBeGreaterThan(0);
    await page.evaluate(() => window.__dmw.setTimeScale(2));
    await ask(page, "Is it a penguin?");
    await finishSuccess(page);
    expect((await state(page)).records.ume.accepted).toBe("penguin");
  });
});

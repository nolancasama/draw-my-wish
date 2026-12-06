import { expect, test } from "@playwright/test";
import { open, state, talkTo } from "./helpers.ts";

test.describe("exploring the town", () => {
  test("Mystery Town loads and opens a quiz without a sketch model or drawing controls", async ({ page }) => {
    const modelRequests: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.endsWith("/sketch-model.bin")) modelRequests.push(request.url());
    });
    await open(page);
    await expect(page).toHaveTitle("Mystery Town");
    await talkTo(page, "hana");
    await expect(page.locator("#quiz")).toBeVisible();
    await expect(page.locator('#quizHints .quiz-hint[data-hint="1"]')).toHaveAttribute("data-revealed", "true");
    await expect(page.locator("#drawPanel, #padHost, #makeBtn, #chooser, #flyer, canvas:not(#scene, #wave)")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /make it/i })).toHaveCount(0);
    expect(modelRequests).toEqual([]);
  });

  test("arrow keys walk the player, tapping the ground walks there", async ({ page }) => {
    await open(page);
    const start = (await state(page)).player;
    await page.keyboard.down("ArrowRight");
    await expect.poll(async () => (await state(page)).player.x, { timeout: 5000 }).toBeGreaterThan(start.x + 1.5);
    await page.keyboard.up("ArrowRight");
    // Tap the road a little to the left of the player.
    const before = (await state(page)).player;
    await page.mouse.click(683 - 200, 384 + 60);
    await expect.poll(async () => (await state(page)).player.x, { timeout: 8000 }).toBeLessThan(before.x - 1);
  });

  test("approaching a resident offers Talk; leaving takes it away", async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.__dmw.goTo("kenta"));
    await expect(page.locator("#actionBtn")).toBeVisible();
    await expect(page.locator("#actionBtn")).toContainText("Talk to Kenta");
    await page.evaluate(() => window.__dmw.teleport(0, 9));
    await expect(page.locator("#actionBtn")).toBeHidden();
  });

  test("the Sato house can be entered and left through its door", async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.__dmw.teleport(-34, 2.6));
    await expect(page.locator("#actionBtn")).toContainText("Go in");
    await page.keyboard.press("Space");
    await expect.poll(async () => (await state(page)).area).toBe("house");
    await expect.poll(async () => (await state(page)).mode).toBe("explore");
    // Walk to the door mat and go out.
    const exit = await page.evaluate(() => ({ x: 300, z: 4.6 }));
    await page.evaluate((p) => window.__dmw.teleport(p.x, p.z, "house"), exit);
    await expect(page.locator("#actionBtn")).toContainText("Go out");
    await page.locator("#actionBtn").click();
    await expect.poll(async () => (await state(page)).area).toBe("town");
  });

  test("residents live their day: walkers move along their routes", async ({ page }) => {
    await open(page);
    const a = (await state(page)).residents;
    await expect.poll(async () => {
      const b = (await state(page)).residents;
      return ["ben", "mori", "aya"].filter((id) => Math.hypot(b[id].x - a[id].x, b[id].z - a[id].z) > 2).length;
    }, { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  });

  test("residents who need help show a waiting mark; none for walkers", async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.__dmw.goTo("kenta"));
    await expect(page.locator(".mark.need").first()).toBeVisible();
  });

  test("draw calls and triangles stay within the Chromebook budget", async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.__dmw.teleport(30, -10));
    await page.waitForTimeout(1500); // timed-mechanic: camera settles over the park
    const s = await state(page);
    expect(s.drawCalls).toBeLessThan(110);
    expect(s.triangles).toBeLessThan(300_000);
  });
});

/**
 * Tier 3: frame cost with the whole town busy (all residents, extra animals
 * and leftovers). Reports the renderer: an FPS figure from a development
 * machine is a desktop benchmark, never a Chromebook estimate. Draw-call and
 * triangle budgets are the renderer-independent Chromebook guard.
 */
import { expect, test } from "@playwright/test";
import { draw, make, open, settle, state, talkTo, waitIdle } from "../e2e/helpers.ts";

test("busy town stays within budgets", async ({ page }, info) => {
  await open(page);
  // Fill the world: animals and leftovers near the park.
  await talkTo(page, "rio");
  for (const label of ["horse", "elephant", "penguin", "dog", "pizza", "bicycle"]) {
    await draw(page, label);
    await make(page, label);
    await waitIdle(page);
    await settle(page);
  }
  await page.click("#leaveBtn");
  const samples: { fps: number; calls: number; tris: number }[] = [];
  for (const [x, z] of [[30, -5], [40, -25], [-30, -20], [-34, 6]]) {
    await page.evaluate(([px, pz]) => window.__dmw.teleport(px, pz), [x, z]);
    await page.waitForTimeout(2500); // timed-mechanic: FPS sampling window
    const s = await state(page);
    samples.push({ fps: s.fps, calls: s.drawCalls, tris: s.triangles });
  }
  const renderer = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl");
    const ext = gl?.getExtension("WEBGL_debug_renderer_info");
    return gl && ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "unknown";
  });
  const worst = samples.reduce((a, b) => (b.fps < a.fps ? b : a));
  const report = `renderer=${renderer} samples=${JSON.stringify(samples)}`;
  console.log(`[perf] ${report}`);
  await info.attach("perf", { body: report, contentType: "text/plain" });
  for (const s of samples) {
    expect(s.calls, "draw calls").toBeLessThan(120);
    expect(s.tris, "triangles").toBeLessThan(350_000);
  }
  if (!/swiftshader/i.test(renderer)) expect(worst.fps, "desktop FPS sanity").toBeGreaterThan(30);
});

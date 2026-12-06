import { expect, test, type Page } from "@playwright/test";
import { TUTORIAL } from "../../src/data/mysteries.ts";
import { ask, BUBBLE, finishSuccess, FRESH, hintRow, open, precondition, quizQuery, settle, state, submit, talkTo } from "./helpers.ts";

test("English hints reveal in order, each plays once, and Japanese help and replay are free", async ({ page }) => {
  await page.addInitScript(() => {
    const lines: string[] = [];
    Object.defineProperty(window, "__testSpokenLines", { value: lines });
    speechSynthesis.speak = (utterance) => {
      lines.push(utterance.text);
      utterance.dispatchEvent(new Event("end"));
    };
  });
  const spoken = () => page.evaluate(() =>
    (window as unknown as { __testSpokenLines: string[] }).__testSpokenLines
  );
  await open(page, `fakemic&reset&seed=12&${quizQuery({ npc: "kenta", id: "kenta-bicycle" })}`);
  await talkTo(page, "kenta");
  const quiz = page.locator("#quiz");
  await precondition("first quiz hint is available", () => expect(hintRow(page, 1)).toHaveAttribute("data-revealed", "true"));
  await expect(quiz).toContainText("What is it?");
  await expect(page.locator("#talkName")).toHaveText("Kenta");
  await expect(page.locator("#history")).toBeHidden();
  await expect(hintRow(page, 1).locator(".hint-en")).toHaveText("You can ride it.");
  await expect(hintRow(page, 2).locator(".hint-en")).toHaveText("?????");
  await expect(hintRow(page, 3).locator(".hint-en")).toHaveText("?????");
  await expect(hintRow(page, 1).locator(".hint-ja")).toBeHidden();
  await expect(quiz.locator("img, svg, canvas")).toHaveCount(0);
  await expect(quiz).not.toContainText(/bicycle/i);
  await expect.poll(spoken).toContain("You can ride it.");
  const firstLines = await spoken();
  expect(firstLines.indexOf("You can ride it.")).toBeGreaterThan(0);
  expect(firstLines.filter((line) => line === "You can ride it.")).toHaveLength(1);

  await hintRow(page, 1).locator(".hint-translate").click();
  await expect(hintRow(page, 1).locator(".hint-ja")).toHaveText("乗ることができます。");
  await expect(hintRow(page, 1).locator(".hint-ja")).toBeVisible();
  await expect(page.locator("#quizPotential")).toHaveText("100");
  await hintRow(page, 1).locator(".hint-translate").click();
  await expect(hintRow(page, 1).locator(".hint-ja")).toBeHidden();
  await page.locator("#nextHint").click();
  await expect(hintRow(page, 2).locator(".hint-en")).toHaveText("It has wheels.");
  await expect(page.locator("#quizPotential")).toHaveText("75");
  await expect.poll(spoken).toEqual([...firstLines, "It has wheels."]);

  await hintRow(page, 1).locator(".hint-replay").click();
  await expect.poll(spoken).toEqual([...firstLines, "It has wheels.", "You can ride it."]);
  await expect(page.locator(BUBBLE)).toHaveText("You can ride it.");
  await expect(page.locator("#quizPotential")).toHaveText("75");
  await page.locator("#nextHint").click();
  await expect(hintRow(page, 3).locator(".hint-en")).toHaveText("It has two wheels.");
  await expect.poll(spoken).toEqual([...firstLines, "It has wheels.", "You can ride it.", "It has two wheels."]);
  await expect(page.locator("#quizPotential")).toHaveText("50");
  await expect(page.locator("#nextHint")).toBeDisabled();
});

async function expectStep(page: Page, name: string): Promise<void> {
  await expect(page.locator("#tutorial")).toHaveAttribute("data-step", name);
}

async function approachHost(page: Page): Promise<void> {
  await precondition("practice host is in town", async () => {
    expect(await page.evaluate((npc) => window.__dmw.goTo(npc), TUTORIAL.npc)).toBe(true);
    await expect(page.locator("#actionBtn")).toContainText("Talk to Mr. Mori");
  });
}

test("practice waits for each action, resumes after reload, and shows points without adding to the score", async ({ page }) => {
  await open(page, FRESH, "keep");
  await expectStep(page, "approach");
  await expect(page.locator("#tutorialSkip")).toHaveText("スキップ");
  await page.locator("#settingsBtn").click();
  await page.locator("#setSound").uncheck();
  await page.locator("#settingsClose").click();

  await approachHost(page);
  await expectStep(page, "talk");
  await page.locator("#actionBtn").click();
  await settle(page);
  await expectStep(page, "next");
  await expect(hintRow(page, 1).locator(".hint-en")).toHaveText(TUTORIAL.hints[0].en);
  await expect(page.locator("#typeSend")).toBeDisabled();
  await page.locator("#nextHint").click();
  await expectStep(page, "replay");
  await expect(hintRow(page, 2).locator(".hint-en")).toHaveText(TUTORIAL.hints[1].en);

  await open(page, "test&fakemic&seed=12", "keep");
  await approachHost(page);
  await page.locator("#actionBtn").click();
  await settle(page);
  await expectStep(page, "replay");
  await expect(hintRow(page, 2).locator(".hint-en")).toHaveText(TUTORIAL.hints[1].en);
  await hintRow(page, 1).locator(".hint-replay").click();
  await expectStep(page, "japanese");
  await expect(hintRow(page, 1).locator(".hint-ja")).toBeHidden();
  await hintRow(page, 1).locator(".hint-translate").click();
  await expectStep(page, "answer");
  await expect(hintRow(page, 1).locator(".hint-ja")).toBeVisible();
  await submit(page, "strawberry");
  await expect(page.locator(BUBBLE)).toHaveText("A strawberry isn't yellow!");
  await expect(page.locator("#quizPotential")).toHaveText("75");
  await expectStep(page, "answer");
  await submit(page, "Is it a banana?");
  await finishSuccess(page, 75);
  await expect(page.locator("#tutorial")).toBeHidden();
  const complete = await state(page);
  expect(complete.tutorial.done).toBe(true);
  expect(complete.score).toBe(0);
  expect(complete.accepted).toEqual({});
});

test("the visible tutorial skip sticks after reload and leaves the host available for chat", async ({ page }) => {
  await open(page, FRESH, "keep");
  await expectStep(page, "approach");
  await page.locator("#tutorialSkip").click();
  await expect(page.locator("#tutorial")).toBeHidden();
  await open(page, "test&fakemic", "keep");
  expect((await state(page)).tutorial.done).toBe(true);
  await expect(page.locator("#tutorial")).toBeHidden();
  await talkTo(page, TUTORIAL.npc);
  await expect(page.locator("#quiz")).toBeHidden();
  expect(await ask(page, "What's your name?")).toContain("Mr. Mori");
});

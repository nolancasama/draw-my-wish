import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assignMysteries, getMystery, newQuizState } from "../conversation/quiz.ts";
import { createSave, loadSave, writeSave } from "./save.ts";

const KEY = "draw-my-wish.save.v1";
const settings = { slow: true, sound: false, typeOnly: true };
const pondAnimals = [{ id: "penguin", x: 30.5, z: -20 }];
const points = { solution: 40, communication: 12, discovery: 7.5, efficiency: 10 };

const v2 = {
  v: 2,
  score: 145.5,
  accepted: { ume: "penguin", jiro: "ice cream" },
  partyDone: true,
  pondAnimals,
  settings,
  records: {
    ume: { status: "done", accepted: "penguin", points },
    jiro: { status: "done", points: { solution: 40, communication: 6, efficiency: 10 } },
    yui: {
      status: "active", turn: 1, wrong: 2, points: { communication: 6 },
      history: [{ who: "player", text: "Can you sing?", via: "typed", t: 10 }]
    }
  }
};

function storeFixture(fixture: unknown): void {
  localStorage.setItem(KEY, JSON.stringify(fixture));
}

beforeEach(() => {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key)
  });
});

afterEach(() => vi.unstubAllGlobals());

describe("v3 saves", () => {
  it("migrates v2 progress and freezes completed points while starting unfinished quizzes", () => {
    storeFixture(v2);
    const save = loadSave()!;
    expect(save).toMatchObject({
      v: 3, score: v2.score, accepted: v2.accepted, pondAnimals, settings, partyDone: true,
      tutorial: { done: true }, earnedPoints: { ume: 69.5, jiro: 56 }
    });
    expect(Object.keys(save.earnedPoints).sort()).toEqual(["jiro", "ume"]);
    expect(save.records.ume).toMatchObject({ status: "done", accepted: "penguin", points });
    expect(save.records.yui.history).toEqual(v2.records.yui.history);
    expect(save.assignments).toEqual(assignMysteries(save.seed, v2.accepted));
    expect(Object.keys(save.assignments)).toHaveLength(6);
    expect(save.quizzes.yui).toEqual(newQuizState(save.assignments.yui));
    expect(getMystery(save.assignments.sora)?.answer).not.toBe("penguin");
    expect(getMystery(save.assignments.rio)?.answer).not.toBe("ice cream");

    writeSave(save);
    expect(JSON.parse(localStorage.getItem(KEY)!).v).toBe(3);
    expect(loadSave()).toEqual(save);
  });

  it("converts v1 drawing history and preserves completion recorded only on a resident", () => {
    storeFixture({
      v: 1, score: 69.5, settings, pondAnimals, partyDone: true,
      records: {
        ume: {
          status: "done", accepted: "penguin", points, unlocked: true, canvas: { strokes: [] },
          history: [
            { who: "npc", text: "Guess my animal!", t: 1 },
            { who: "drawing", text: "penguin", t: 2, thumb: "obsolete" }
          ]
        }
      },
      leftovers: [{ id: "car", x: 1, z: 2 }]
    });
    const save = loadSave()!;
    expect(save).toMatchObject({
      v: 3, score: 69.5, accepted: { ume: "penguin" }, settings, pondAnimals, partyDone: true,
      tutorial: { done: true }, earnedPoints: { ume: 69.5 }
    });
    expect(save.records.ume.history).toEqual([
      { who: "npc", text: "Guess my animal!", t: 1 },
      { who: "legacy", text: "(drawing) penguin", t: 2 }
    ]);
    expect(save.records.ume).not.toHaveProperty("canvas");
    expect(save.records.ume).not.toHaveProperty("unlocked");
    expect(save).not.toHaveProperty("leftovers");
    expect(save.assignments).not.toHaveProperty("ume");
  });

  it("skips the tutorial for a previous encounter and keeps it for an untouched save", () => {
    storeFixture({ v: 2, records: { ben: { status: "done", history: [{ who: "npc", text: "Hello!", t: 1 }] } } });
    expect(loadSave()?.tutorial).toEqual({ done: true });
    storeFixture({ v: 2, records: { yui: { status: "new" } } });
    const save = loadSave()!;
    expect(save.tutorial).toEqual({ done: false });
    expect(Object.keys(save.assignments)).toHaveLength(8);
    expect(save.earnedPoints).toEqual({});
  });

  it("round-trips the seed, assignments, revealed hints, guesses, earned points and tutorial step", () => {
    const save = createSave(123);
    save.tutorial = { done: false, step: 2 };
    save.quizzes.sora = { ...save.quizzes.sora, revealed: 2, wrong: ["duck"] };
    save.quizzes.yui = { ...save.quizzes.yui, status: "done", points: 100 };
    save.accepted.yui = "guitar";
    save.earnedPoints.yui = 100;
    save.score = 100;
    writeSave(save);
    const loaded = loadSave()!;
    expect(loaded).toMatchObject({
      v: 3, seed: 123, score: 100, accepted: save.accepted, assignments: save.assignments,
      quizzes: save.quizzes, earnedPoints: { yui: 100 }, tutorial: { done: false, step: 2 }
    });
    expect(loaded.records.yui.status).toBe("done");
  });

  it("reserves valid overrides alongside the seeded draw and keeps them on reload", () => {
    const save = createSave(123, ["ume:ume-penguin", "sora:ume-swan", "kenta:kenta-horse"]);
    expect(save.assignments).toMatchObject({ ume: "ume-penguin", kenta: "kenta-horse" });
    expect(Object.keys(save.assignments)).toHaveLength(8);
    expect(getMystery(save.assignments.sora)?.answer).not.toBe("penguin");
    expect(save.quizzes.kenta).toEqual(newQuizState("kenta-horse"));
    writeSave(save);
    expect(loadSave()).toEqual(save);
  });
});

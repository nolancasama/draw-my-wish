import { describe, expect, it } from "vitest";
import { MYSTERIES, MYSTERY_POOLS, TUTORIAL } from "../data/mysteries.ts";
import { aName, obj } from "../data/objects.ts";
import { applyJudgment, assignMysteries, getMystery, judge, newQuizState, potentialPoints, revealNext } from "./quiz.ts";

const penguin = () => newQuizState("sora-penguin");

describe("quiz answers", () => {
  it.each(["Penguin", "a penguin", "It's a penguin.", "Is it a penguin?", "penguins", "I think it’s a penguin."])(
    "accepts %s at the first hint", (text) => {
      expect(judge(penguin(), text)).toEqual({ kind: "correct", objectId: "penguin", reply: "That's right! It's a penguin!" });
    }
  );

  it("accepts every declared answer and models its article or phrase", () => {
    for (const mystery of MYSTERIES) {
      for (const id of [mystery.answer, ...(mystery.alsoAccept ?? [])]) {
        const phrase = aName(obj(id));
        const reply = id === "grapes" ? "That's right! They're grapes!" : `That's right! It's ${phrase}!`;
        expect(judge(newQuizState(mystery.id), `It's ${phrase}.`), mystery.id).toEqual({
          kind: "correct", objectId: id, reply
        });
      }
    }
    expect(judge(newQuizState("rio-juice"), "some juice").reply).toBe("That's right! It's a cup of juice!");
    expect(judge(newQuizState("rio-ice-cream"), "ice cream").reply).toBe("That's right! It's an ice cream!");
    expect(judge(newQuizState(MYSTERY_POOLS.mei[0].id), "football").kind).toBe("correct");
  });

  it("finds a correct ASR alternative and otherwise judges one recognized guess", () => {
    const state = penguin();
    expect(judge(state, ["", "Can it swim?", "a duck", "a penguin"])).toMatchObject({ kind: "correct", objectId: "penguin" });
    expect(judge(state, ["unclear", "Can it swim?", "banana", "a duck"])).toEqual(judge(state, "banana"));
    expect(judge(state, []).kind).toBe("none");
  });

  it.each(["", "pengoom", "Is it a blarg?", "Can it swim?", "Is it a bird or a penguin?", "Is it not a penguin?",
    "Does a penguin have wings?", "I like penguins.", "What color is it?", "Is it white?", "Is it orange?", "Is it an animal?", "penguin yesterday"])(
    "takes no points for %j", (text) => {
      const state = penguin();
      const result = judge(state, text);
      expect(result.kind).toBe("none");
      expect(applyJudgment(state, result)).toBe(state);
    }
  );

  it("explains the first revealed contradiction and leaves later hints locked", () => {
    const state = penguin();
    const duck = judge(state, "duck");
    expect(duck).toEqual({ kind: "fitsButNotIt", guess: "duck", reply: "Good idea! But it's not that one.", penalized: true });
    const wrong = applyJudgment(state, duck);
    expect(wrong.revealed).toBe(1);
    expect(judge(revealNext(wrong), "Is it a duck?")).toEqual({ kind: "wrong", guess: "duck", reply: "A duck can fly!", penalized: false });
    expect(judge(revealNext(revealNext(state)), "a butterfly")).toMatchObject({ kind: "wrong", reply: "A butterfly can't swim!" });
    expect(judge(revealNext(newQuizState(TUTORIAL.id)), "a strawberry")).toMatchObject({ kind: "wrong", reply: "A strawberry isn't yellow!" });
  });

  it("encourages known talk-only guesses that fit and penalizes a known contradiction", () => {
    const state = penguin();
    const hippo = judge(state, "hippos");
    expect(hippo).toMatchObject({ kind: "fitsButNotIt", guess: "hippo", penalized: false, reply: "Good idea! Can you think of another answer?" });
    expect(applyJudgment(state, hippo)).toBe(state);
    expect(judge(state, "eagle")).toMatchObject({ kind: "wrong", guess: "eagle", reply: "An eagle can't swim!", penalized: true });
    expect(judge(newQuizState(TUTORIAL.id), "oranges")).toMatchObject({ kind: "fitsButNotIt", guess: "orange", penalized: false });
    expect(judge(newQuizState("yui-guitar-music"), "pianos")).toMatchObject({ kind: "fitsButNotIt", guess: "piano", penalized: false });
  });

  it("describes size contradictions for a medium-sized answer", () => {
    const state = newQuizState("yui-guitar-size");
    expect(judge(state, "a car").reply).toBe("A car is too big!");
    expect(judge(state, "a strawberry").reply).toBe("A strawberry is too small!");
  });
});

describe("quiz progress and points", () => {
  it("starts with one hint, caps reveals at three, and scores each hint level", () => {
    const first = penguin();
    const second = revealNext(first);
    const third = revealNext(second);
    expect([first.revealed, second.revealed, third.revealed]).toEqual([1, 2, 3]);
    expect([first, second, third].map(potentialPoints)).toEqual([100, 75, 50]);
    expect(revealNext(third)).toBe(third);
  });

  it("deducts for distinct recognized wrong guesses, including guesses that fit every revealed hint", () => {
    const first = penguin();
    const duck = applyJudgment(first, judge(first, "Duck!"));
    expect(duck.wrong).toEqual(["duck"]);
    expect(first.wrong).toEqual([]);
    expect(judge(duck, "a duckling")).toMatchObject({ guess: "duck", penalized: false });
    expect(applyJudgment(duck, judge(duck, "ducks"))).toBe(duck);
    const two = applyJudgment(duck, judge(duck, "Eagle"));
    expect(two.wrong).toEqual(["duck", "eagle"]);
    expect(potentialPoints(two)).toBe(80);
    expect(potentialPoints(revealNext(two))).toBe(55);
  });

  it("keeps at least ten points and records earned points once", () => {
    const lastHint = revealNext(revealNext(penguin()));
    const state = ["duck", "swan", "eagle", "frog", "sailboat"].reduce((s, text) => applyJudgment(s, judge(s, text)), lastHint);
    expect(state.wrong).toHaveLength(5);
    expect(potentialPoints(state)).toBe(10);
    const correct = judge(state, "penguin");
    const done = applyJudgment(state, correct);
    expect(done).toEqual({ ...state, status: "done", points: 10 });
    expect(judge(done, "penguin").kind).toBe("none");
    expect(applyJudgment(done, correct)).toBe(done);
    expect(revealNext(applyJudgment(penguin(), correct)).revealed).toBe(1);
  });
});

describe("assigning mysteries", () => {
  it("draws a reproducible mystery from each pool and varies each pool across seeds", () => {
    const seeds = Array.from({ length: 32 }, (_, seed) => assignMysteries(seed, {}));
    expect(assignMysteries(0, {})).toEqual(seeds[0]);
    expect(Object.keys(seeds[0]).sort()).toEqual(Object.keys(MYSTERY_POOLS).sort());
    for (const [npc, pool] of Object.entries(MYSTERY_POOLS)) {
      const selections = new Set(seeds.map((assignment) => assignment[npc]));
      expect(selections.size, npc).toBeGreaterThan(1);
      for (const selection of selections) expect(pool.map((m) => m.id)).toContain(selection);
    }
  });

  it("skips completed residents and reserves accepted objects, including legacy choices and alternatives", () => {
    const done = { hana: "watermelon", sora: "penguin", yui: "guitar" };
    const completionCases: Record<string, string>[] = [{}, done, { sora: "whale", hana: "donut" }, { hana: "" }];
    for (const completed of completionCases) {
      for (let seed = 0; seed < 32; seed++) {
        const assignments = assignMysteries(seed, completed);
        expect(Object.keys(assignments).sort()).toEqual(Object.keys(MYSTERY_POOLS).filter((id) => !Object.hasOwn(completed, id)).sort());
        const used = new Set(Object.values(completed));
        for (const id of Object.values(assignments)) {
          const mystery = getMystery(id)!;
          for (const answer of [mystery.answer, ...(mystery.alsoAccept ?? [])]) {
            expect(used.has(answer), `${seed}: ${id}, ${answer}`).toBe(false);
            used.add(answer);
          }
        }
      }
    }
  });
});

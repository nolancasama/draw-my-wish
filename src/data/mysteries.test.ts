import { describe, expect, it } from "vitest";
import { talkThing } from "../conversation/lexicon.ts";
import { checkHint, matchesHint, MYSTERIES, MYSTERY_POOLS, TUTORIAL } from "./mysteries.ts";
import { CHALLENGE_NPCS, npc } from "./npcs.ts";
import { canDo, OBJECTS, obj, type ObjectDef } from "./objects.ts";

// These constraints come from the resident-specific reward and lasting scenes.
function sceneSupports(resident: string, object: ObjectDef): boolean {
  switch (resident) {
    case "mori":
    case "hana":
      return object.kind === "food" && object.uses.includes("eat");
    case "jiro":
      return object.kind === "food" && object.uses.includes("eat") && !npc("jiro").dislikes.food?.includes(object.id);
    case "rio":
      return (object.uses.includes("eat") || object.uses.includes("drink")) && object.cold === true && object.sweet === true;
    case "kenta":
      return ["bicycle", "skateboard", "horse"].includes(object.id)
        && object.rider === "child" && object.uses.includes("ride");
    case "mei":
      return object.id === "soccer ball";
    case "yui":
      return object.id === "guitar";
    case "sora":
    case "ume":
      return object.kind === "animal" && object.tags.includes("water") && canDo(object, "swim") !== false
        && (resident !== "sora" || canDo(object, "walk") !== false && canDo(object, "fly") === false);
    default:
      return false;
  }
}

describe("mystery hints", () => {
  it.each(MYSTERIES)("$id gives progressively narrower, truthful hints", ({ npc: resident, answer, alsoAccept, hints }) => {
    const target = obj(answer);
    expect(hints).toHaveLength(3);
    let candidates = OBJECTS;
    for (const [index, { en, ja, fact }] of hints.entries()) {
      expect(en.trim()).toBeTruthy();
      expect(ja.trim()).toBeTruthy();
      expect(en).not.toMatch(/\busually\b/i);
      expect(matchesHint(target, fact), en).toBe(true);
      const matching = candidates.filter((object) => matchesHint(object, fact));
      expect(matching.length, en).toBeLessThan(candidates.length);
      if (index === 0) expect(matching.length, en).toBeGreaterThanOrEqual(3);
      candidates = matching;
    }

    const expected = [answer, ...(alsoAccept ?? [])];
    expect(candidates.map((object) => object.id).sort()).toEqual(expected.sort());
    for (const id of expected) expect(sceneSupports(resident, obj(id)), id).toBe(true);
  });

  it("distinguishes partial abilities from missing talk facts", () => {
    expect(checkHint(obj("frog"), { type: "can", ability: "walk", value: true })).toBe(true);
    expect(checkHint(obj("frog"), { type: "can", ability: "walk", value: false })).toBe(false);
    expect(checkHint(talkThing("otter")!, { type: "can", ability: "fly", value: false })).toBe(true);
    expect(checkHint(talkThing("otter")!, { type: "part", part: "tail", value: false })).toBeUndefined();
    expect(checkHint(talkThing("cherry")!, { type: "use", value: "eat" })).toBe(true);
  });
});

describe("resident mystery pools", () => {
  it("has one pool for each main resident and one practice mystery", () => {
    expect(Object.keys(MYSTERY_POOLS).sort()).toEqual([...CHALLENGE_NPCS].sort());
    expect(Object.values(MYSTERY_POOLS).flat()).toHaveLength(MYSTERIES.length - 1);
    expect(new Set(MYSTERIES.map((mystery) => mystery.id)).size).toBe(MYSTERIES.length);
    expect(MYSTERIES.filter((mystery) => !CHALLENGE_NPCS.includes(mystery.npc))).toEqual([TUTORIAL]);
    expect(npc(TUTORIAL.npc).challenge).toBeUndefined();
  });

  it("varies hint sets where only one reward is available", () => {
    for (const [resident, answer] of [["yui", "guitar"], ["mei", "soccer ball"]]) {
      const pool = MYSTERY_POOLS[resident];
      expect(pool.map((mystery) => mystery.answer)).toEqual([answer, answer, answer]);
      expect(new Set(pool.map((mystery) => JSON.stringify(mystery.hints))).size).toBe(3);
    }
  });

  it("offers different answers in the other pools", () => {
    const answers = (resident: string) => MYSTERY_POOLS[resident].map((mystery) => mystery.answer);
    expect(answers("kenta").sort()).toEqual(["bicycle", "horse", "skateboard"]);
    expect(answers("rio").sort()).toEqual(["ice cream", "juice", "watermelon"]);
    for (const resident of ["hana", "jiro", "sora", "ume"]) {
      expect(new Set(answers(resident)).size).toBeGreaterThanOrEqual(resident === "hana" || resident === "jiro" ? 4 : 3);
    }
  });
});

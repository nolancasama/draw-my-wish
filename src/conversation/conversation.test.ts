import { describe, expect, it } from "vitest";
import { OBJECTS, obj, objectForLabel } from "../data/objects.ts";
import { npc } from "../data/npcs.ts";
import { parse, bestParse } from "./nlu.ts";
import { begin, canvasOpen, draw, newRecord, noteHint, say, total, type EncounterRecord } from "./encounter.ts";
import { hintNamesAnswer, hintTopics } from "./hints.ts";
import { check } from "./engine.ts";

function start(id: string): EncounterRecord {
  const n = npc(id);
  const rec = newRecord(id, n.feeling);
  begin(rec, n);
  return rec;
}

function ask(rec: EncounterRecord, text: string, via: "voice" | "typed" | "hint" = "voice") {
  const n = npc(rec.id);
  return say(rec, n, parse(text, { names: [n.name] }), via);
}

function give(rec: EncounterRecord, id: string) {
  const o = obj(id);
  return draw(rec, npc(rec.id), { o, label: o.labels[0] }, undefined);
}

describe("understanding questions", () => {
  const cases: [string, string, Partial<Record<string, unknown>>?][] = [
    ["What do you want to eat?", "want_what", { aspect: "eat", form: "full" }],
    ["what you want to eat", "want_what", { aspect: "eat", form: "partial" }],
    ["What food do you want?", "want_what", { aspect: "eat" }],
    ["What would you like?", "want_what"],
    ["What do you want to do?", "want_what", { aspect: "do" }],
    ["Where do you want to go?", "want_what", { aspect: "go" }],
    ["Do you want a carrot?", "want_yn"],
    ["Would you like some grapes?", "want_yn"],
    ["How about a banana?", "want_yn"],
    ["Do you want to ride a horse?", "want_yn", { verb: "ride" }],
    ["Do you want to play soccer?", "want_yn", { sport: "soccer" }],
    ["Do you like carrots?", "like_yn"],
    ["You like carrot?", "like_yn", { form: "partial" }],
    ["What food do you like?", "like_what", { aspect: "food" }],
    ["What's your favorite animal?", "like_what", { aspect: "animal" }],
    ["What sport do you like?", "like_what", { aspect: "sports" }],
    ["What food don't you like?", "dislike_what", { aspect: "food" }],
    ["Can you swim?", "can_you_yn", { verb: "swim" }],
    ["Can you ride a bike?", "can_you_yn", { verb: "ride" }],
    ["can you write a bike", "can_you_yn", { verb: "ride" }],
    ["Can it fly?", "can_it_yn", { verb: "fly" }],
    ["can eat swim", "can_it_yn", { verb: "swim" }],
    ["Can a penguin fly?", "can_it_yn", { about: "named" }],
    ["What can it do?", "can_it_what"],
    ["Is it green?", "is_it_yn", { colors: ["green"] }],
    ["Is it long?", "is_it_yn"],
    ["Is it sweet?", "is_it_yn", { categories: [] }],
    ["Is it an animal?", "is_it_yn", { categories: ["animal"] }],
    ["Is it a fruit or a vegetable?", "is_it_yn", { either: true }],
    ["Is it orange?", "is_it_yn", { colors: ["orange"] }],
    ["Is it an orange?", "guess"],
    ["Is it a cucumber?", "guess"],
    ["What color is it?", "what_color", { form: "full" }],
    ["What colour?", "what_color", { form: "fragment" }],
    ["Does it have wings?", "has_yn", { part: "wings" }],
    ["How many legs does it have?", "how_many", { part: "legs" }],
    ["Where does it live?", "where_live"],
    ["What does it eat?", "what_eat"],
    ["Are you hungry?", "feeling_yn", { feeling: "hungry" }],
    ["How are you?", "how_are_you"],
    ["What's your name?", "name"],
    ["Do you have a ball?", "have_you_yn"],
    ["Can I have a hint?", "what_is_it"],
    ["Pardon?", "repeat"],
    ["Carrot?", "guess", { form: "fragment" }],
    ["Green?", "is_it_yn", { form: "fragment" }],
    ["It's a penguin!", "guess", { form: "full" }],
    ["Hello! What do you want to eat?", "want_what", { greeted: true }],
    ["Hana, what do you want?", "want_what"],
    ["um what color is it", "what_color"],
    ["blah blah banana phone yesterday", "unknown"]
  ];
  for (const [text, intent, extra] of cases) {
    it(`"${text}" -> ${intent}`, () => {
      const p = parse(text, { names: ["Hana"] });
      expect(p.intent).toBe(intent);
      for (const [k, v] of Object.entries(extra ?? {})) expect((p as unknown as Record<string, unknown>)[k]).toEqual(v);
    });
  }

  it("picks the most meaningful recogniser alternative", () => {
    const p = bestParse(["is it agreed", "is it green", "is it a green"]);
    expect(p.intent).toBe("is_it_yn");
    expect(p.colors).toEqual(["green"]);
  });
});

describe("Hana: hidden food (likes are permanent, wants are today)", () => {
  it("opens the canvas only after a first useful question", () => {
    const rec = start("hana");
    expect(canvasOpen(rec, npc("hana"))).toBe(false);
    const r = ask(rec, "What do you want to eat?");
    expect(r.reply.lines.join(" ")).toMatch(/vegetable/);
    expect(r.opened).toBe(true);
    expect(canvasOpen(rec, npc("hana"))).toBe(true);
  });

  it("answers 'do you like' from preferences and 'do you want' from today's wish", () => {
    const rec = start("hana");
    expect(ask(rec, "Do you like carrots?").reply.lines[0]).toMatch(/^Yes, I do/);
    const want = ask(rec, "Do you want a carrot?").reply.lines[0];
    expect(want).toMatch(/No, thank you/);
    expect(want).toMatch(/I like carrots, but I don't want carrots today/);
    expect(ask(rec, "Do you like mushrooms?").reply.lines[0]).toMatch(/^No, I don't/);
    // Still consistent later in the conversation.
    expect(ask(rec, "do you like carrot?").reply.lines.join(" ")).toMatch(/Yes, I do/);
  });

  it("describes the hidden food truthfully", () => {
    const rec = start("hana");
    expect(ask(rec, "What color is it?").reply.lines[0]).toBe("It's green.");
    expect(ask(rec, "Is it long?").reply.lines[0]).toBe("No, it isn't.");
    expect(ask(rec, "Is it a vegetable?").reply.lines[0]).toBe("Yes, it is.");
    expect(ask(rec, "Is it big?").reply.lines[0]).toMatch(/No, it isn't. It's small/);
    expect(ask(rec, "What does it look like?").reply.lines[0]).toMatch(/tree/);
    expect(ask(rec, "Is it a cucumber?").reply.lines[0]).toBe("No, it isn't.");
    expect(ask(rec, "Is it broccoli?").reply.lines[0]).toMatch(/Yes/);
  });

  it("reacts naturally to wrong drawings and accepts only the answer", () => {
    const rec = start("hana");
    ask(rec, "What do you want to eat?");
    const bike = give(rec, "bicycle");
    expect(bike.verdict.accept).toBe(false);
    expect(bike.verdict.lines[0]).toMatch(/can't eat a bicycle/);
    const carrot = give(rec, "carrot");
    expect(carrot.verdict.accept).toBe(false);
    expect(carrot.verdict.lines.join(" ")).toMatch(/I like carrots, but I don't want carrots today/);
    const mush = give(rec, "mushroom");
    expect(mush.verdict.lines[0]).toMatch(/don't like mushrooms/);
    const ok = give(rec, "broccoli");
    expect(ok.verdict.accept).toBe(true);
    expect(ok.solved).toBe(true);
    expect(rec.status).toBe("done");
  });
});

describe("open, descriptive and riddle challenges accept every legitimate answer", () => {
  it("Grandpa accepts any food except what he dislikes", () => {
    for (const o of OBJECTS.filter((x) => x.kind === "food")) {
      const rec = start("jiro");
      const r = give(rec, o.id);
      const disliked = ["mushroom", "onion", "peas"].includes(o.id);
      expect(r.verdict.accept, o.id).toBe(!disliked);
    }
    const rec = start("jiro");
    expect(give(rec, "fish").verdict.accept).toBe(false);
  });

  it("Ms. Rio accepts exactly the cold and sweet things, and explains the rest", () => {
    const accepted = OBJECTS.filter((o) => check(o, npc("rio").challenge!.accept!, npc("rio")).ok).map((o) => o.id).sort();
    expect(accepted).toEqual(["ice cream", "juice", "watermelon"]);
    const rec = start("rio");
    expect(give(rec, "cake").verdict.lines[0]).toBe("Cake is sweet, but it isn't cold.");
    expect(give(rec, "pizza").verdict.lines[0]).toBe("Pizza isn't cold and sweet.");
    expect(give(rec, "ice cream").verdict.accept).toBe(true);
  });

  it("Sora's riddle accepts any animal that can swim and walk but can't fly", () => {
    const n = npc("sora");
    const answers = OBJECTS.filter((o) => check(o, n.challenge!.accept!, n).ok).map((o) => o.id);
    expect(answers).toEqual(expect.arrayContaining(["frog", "turtle", "penguin", "crocodile", "dog", "elephant"]));
    for (const no of ["duck", "fish", "swan", "giraffe", "snake", "bird"]) expect(answers).not.toContain(no);
    const rec = start("sora");
    expect(give(rec, "fish").verdict.lines[0]).toBe("A fish can swim, but it can't walk!");
    expect(give(rec, "duck").verdict.lines[0]).toBe("A duck can swim and walk, but it can fly!");
    expect(ask(rec, "Can it fly?").reply.lines[0]).toBe("No, it can't.");
    expect(ask(rec, "Is it big?").reply.lines[0]).toMatch(/It can be/);
    expect(ask(rec, "Is it a frog?").reply.lines[0]).toMatch(/Yes/);
    expect(give(rec, "turtle").verdict.accept).toBe(true);
  });

  it("Kenta can ride what he can ride; a car is a no for a kid", () => {
    const rec = start("kenta");
    expect(canvasOpen(rec, npc("kenta"))).toBe(false);
    expect(ask(rec, "What do you want to do?").reply.lines[0]).toMatch(/ride something/);
    expect(ask(rec, "Can you drive a car?").reply.lines[0]).toMatch(/No, I can't/);
    expect(ask(rec, "Can you ride a horse?").reply.lines[0]).toMatch(/Yes, I can/);
    expect(give(rec, "car").verdict.lines[0]).toMatch(/can't drive/);
    expect(give(rec, "giraffe").verdict.accept).toBe(false);
    expect(give(rec, "horse").verdict.accept).toBe(true);
  });
});

describe("mystery riddle", () => {
  it("answers about the secret animal and only the secret completes it", () => {
    const rec = start("ume");
    expect(ask(rec, "Can it fly?").reply.lines[0]).toBe("No, it can't.");
    expect(ask(rec, "Can it swim?").reply.lines[0]).toBe("Yes, it can.");
    expect(ask(rec, "Is it big?").reply.lines[0]).toMatch(/No, it isn't/);
    expect(ask(rec, "What color is it?").reply.lines[0]).toBe("It's black and white.");
    expect(ask(rec, "How many legs does it have?").reply.lines[0]).toBe("It has two legs.");
    expect(ask(rec, "Is it a bird?").reply.lines[0]).toBe("Yes, it is.");
    const duck = give(rec, "duck");
    expect(duck.verdict.accept).toBe(false);
    expect(duck.verdict.lines.join(" ")).toMatch(/Close|No, it isn't/);
    const frog = give(rec, "frog");
    expect(frog.verdict.accept).toBe(false);
    expect(give(rec, "penguin").verdict.accept).toBe(true);
  });
});

describe("scoring", () => {
  it("does not reward guessing more than asking", () => {
    // A guesser who never speaks: random foods until it works.
    const g = start("hana");
    g.unlocked = true;
    for (const id of ["apple", "banana", "carrot", "pizza", "cake", "potato", "broccoli"]) give(g, id);
    // A communicator: useful questions, then one drawing.
    const c = start("hana");
    for (const q of ["What do you want to eat?", "What color is it?", "Is it long?", "Is it big?", "What does it look like?", "Do you like carrots?"]) ask(c, q);
    give(c, "broccoli");
    expect(g.status).toBe("done");
    expect(c.status).toBe("done");
    expect(total(c.points)).toBeGreaterThan(total(g.points) + 30);
    expect(g.points.communication).toBe(0);
    expect(g.points.discovery).toBe(0);
  });

  it("gives nothing for repeating a question or for noise, and caps English points", () => {
    const rec = start("ume");
    const first = ask(rec, "Can it fly?");
    expect(first.gained.communication).toBeGreaterThan(0);
    expect(ask(rec, "Can it fly?").gained.communication ?? 0).toBe(0);
    expect(ask(rec, "can it fly").gained.communication ?? 0).toBe(0);
    expect(ask(rec, "banana phone yesterday").gained.communication ?? 0).toBe(0);
    for (const q of ["Can it swim?", "Can it walk?", "Can it jump?", "Can it run?", "Can it climb?", "Is it big?", "Is it small?", "Is it black?", "Is it white?", "Is it a bird?", "Does it have wings?", "How many legs does it have?"]) ask(rec, q);
    expect(rec.points.communication).toBeLessThanOrEqual(30);
  });

  it("counts a full sentence above a single word, and a read hint at half", () => {
    const a = start("ume");
    const full = ask(a, "Can it swim?").gained.communication ?? 0;
    const b = start("ume");
    const frag = ask(b, "Swim?").gained.communication ?? 0;
    const c = start("ume");
    noteHint(c, "Can it swim?");
    const hinted = ask(c, "Can it swim?").gained.communication ?? 0;
    expect(full).toBeGreaterThan(frag);
    expect(hinted).toBe(full / 2);
  });

  it("charges wrong drawings, never recognition failures or time", () => {
    const rec = start("yui");
    give(rec, "banana");
    give(rec, "guitar");
    expect(rec.points.efficiency).toBe(7);
  });
});

describe("hints", () => {
  it("never name the answer and drop what is already known", () => {
    for (const id of ["hana", "jiro", "kenta", "mei", "rio", "sora", "ume"]) {
      const rec = start(id);
      for (let step = 0; step < 4; step++) {
        const topics = hintTopics(rec, npc(id));
        for (const t of topics) expect(hintNamesAnswer(t, rec, npc(id)), `${id}: ${t.full}`).toBe(false);
        if (topics[0]) ask(rec, topics[0].full);
      }
    }
    const rec = start("ume");
    expect(hintTopics(rec, npc("ume")).map((t) => t.full)).toContain("Can it fly?");
    ask(rec, "Can it fly?");
    expect(hintTopics(rec, npc("ume")).map((t) => t.full)).not.toContain("Can it fly?");
  });
});

describe("object library", () => {
  it("maps every model label it uses to exactly one object", () => {
    for (const o of OBJECTS) for (const l of o.labels) expect(objectForLabel(l)?.id).toBe(o.id);
  });
  it("gives every object at least one use and animals a full ability row", () => {
    for (const o of OBJECTS) {
      expect(o.uses.length, o.id).toBeGreaterThan(0);
      if (o.kind === "animal") for (const a of ["walk", "run", "jump", "swim", "fly", "climb"]) expect(o.can, `${o.id}.${a}`).toHaveProperty(a);
    }
  });
});

import { describe, expect, it } from "vitest";
import { OBJECTS, aName, obj } from "../data/objects.ts";
import { NPCS, npc } from "../data/npcs.ts";
import { parse, bestParse } from "./nlu.ts";
import { begin, ctxFor, newRecord, noteHint, say, total, type EncounterRecord } from "./encounter.ts";
import { hintNamesAnswer, hintTopics } from "./hints.ts";
import { check, classifyTurn, evaluateAnswer } from "./engine.ts";
import { SCORING } from "../game/config.ts";
import { hasAnimal } from "../world/animals.ts";
import { hasModel } from "../world/models.ts";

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

function propose(rec: EncounterRecord, id: string) {
  return ask(rec, `Is it ${aName(obj(id))}?`);
}

describe("understanding questions and proposals", () => {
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
    ["Do you want to play soccer?", "want_yn", { answer: { kind: "activity", verb: "play", thing: "soccer" } }],
    ["You want to eat broccoli.", "want_yn", { form: "full", answer: { kind: "object", id: "broccoli" } }],
    ["You want broccoli.", "want_yn", { form: "full", answer: { kind: "object", id: "broccoli" } }],
    ["Do you want to ride?", "want_yn", { verb: "ride", answer: undefined }],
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
  it.each(["Is it broccoli?", "Do you want to eat broccoli?", "You want broccoli.", "It's broccoli."])("solves immediately with %s", (text) => {
    const rec = start("hana");
    const result = ask(rec, text);
    expect(result).toMatchObject({ kind: "proposal", understood: true, correct: true, acceptedObjectId: "broccoli", solved: true });
    expect(result.reply.lines).toEqual(["Broccoli! Yes! Thank you! I love broccoli!"]);
    expect(rec).toMatchObject({ status: "done", accepted: "broccoli", feeling: "happy" });
    expect(result.gained).toEqual({ solution: 40, efficiency: 10, communication: 6 });
    expect(rec.history.map((h) => h.who)).toEqual(["npc", "player", "npc"]);
  });

  it("answers 'do you like' from preferences and 'do you want' from today's wish", () => {
    const rec = start("hana");
    expect(ask(rec, "Do you like carrots?").reply.lines[0]).toMatch(/^Yes, I do/);
    const want = ask(rec, "Do you want a carrot?").reply.lines[0];
    expect(want).toMatch(/No, thank you/);
    expect(want).toMatch(/I like carrots, but I don't want carrots today/);
    expect(ask(rec, "Do you like mushrooms?").reply.lines[0]).toMatch(/^No, I don't/);
    expect(ask(rec, "do you like carrot?").reply.lines.join(" ")).toMatch(/Yes, I do/);
  });

  it("describes the hidden food truthfully", () => {
    const rec = start("hana");
    expect(ask(rec, "What do you want to eat?").reply.lines.join(" ")).toMatch(/vegetable/);
    expect(ask(rec, "What color is it?").reply.lines[0]).toBe("It's green.");
    expect(ask(rec, "Is it long?").reply.lines[0]).toBe("No, it isn't.");
    expect(ask(rec, "Is it a vegetable?").reply.lines[0]).toBe("Yes, it is.");
    expect(ask(rec, "Is it big?").reply.lines[0]).toMatch(/No, it isn't. It's small/);
    expect(ask(rec, "What does it look like?").reply.lines[0]).toMatch(/tree/);
    expect(ask(rec, "Is it a cucumber?").reply.lines[0]).toBe("No, it isn't.");
  });

  it("reacts naturally to wrong proposals and tracks the feedback separately", () => {
    const rec = start("hana");
    const bike = propose(rec, "bicycle");
    expect(bike).toMatchObject({ solved: false, correct: false });
    expect(bike.reply.lines[0]).toMatch(/can't eat a bicycle/);
    expect(bike.acceptedObjectId).toBeUndefined();
    const carrot = propose(rec, "carrot");
    expect(carrot).toMatchObject({ solved: false, correct: false });
    expect(carrot.reply.lines).toEqual(["No, it isn't.", "It's green."]);
    expect(carrot.acceptedObjectId).toBeUndefined();
    expect(propose(rec, "mushroom").reply.lines[0]).toMatch(/don't like mushrooms/);
    expect(rec.wrong).toBe(3);
    expect(rec.feedbackFacts).toEqual(["color", "dislikes"]);
    expect(ask(rec, "What color is it?").gained.discovery).toBeUndefined();
    expect(propose(rec, "broccoli").solved).toBe(true);
    expect(rec.points.efficiency).toBe(1);
    expect(rec.points.discovery).toBe(0);
  });
});

describe("separating questions, proposals, and chat", () => {
  it.each([
    ["hana", "Do you like broccoli?"],
    ["hana", "Is it green?"],
    ["hana", "Is it red?"],
    ["hana", "What color is broccoli?"],
    ["ume", "Can a penguin swim?"],
    ["ume", "Is it an animal?"],
    ["ume", "Does a penguin have wings?"],
    ["ume", "How many legs does a penguin have?"],
    ["kenta", "Can you ride a bicycle?"],
    ["kenta", "Do you want to ride?"]
  ])("%s keeps %s as a question", (id, text) => {
    const rec = start(id);
    const result = ask(rec, text);
    expect(result).toMatchObject({ kind: "question", understood: true, solved: false });
    expect(result.acceptedObjectId).toBeUndefined();
    expect(rec.wrong).toBe(0);
  });

  it.each(["I like broccoli.", "Broccoli yesterday?", "Maybe my friend eats broccoli.", "It's my favorite food, broccoli.",
    "Is it not broccoli?", "Is it bigger than broccoli?", "Do you want to eat at the park with broccoli?", "Do you want broccoli or a carrot?"])(
    "does not solve with an incidental answer in %s", (text) => {
      const rec = start("hana");
      expect(ask(rec, text).solved).toBe(false);
      expect(rec.wrong).toBe(0);
    });

  it("separates a negative question from an incorrect proposal", () => {
    const rec = start("hana");
    expect(ask(rec, "Is it red?").reply.lines).toEqual(["No, it isn't."]);
    expect(rec.wrong).toBe(0);
    expect(ask(rec, "Is it a carrot?").correct).toBe(false);
    expect(rec.wrong).toBe(1);
  });

  it("treats proposals to ambient residents and creatures as conversation", () => {
    const ambient = start("ben");
    const animal = obj("penguin");
    const creature = newRecord("creature:penguin", "happy");
    begin(creature, npc("ume"), animal);
    expect(ask(ambient, "Do you want a banana?")).toMatchObject({ kind: "social", solved: false });
    expect(say(creature, npc("ume"), parse("Is it a penguin?"), "voice", animal)).toMatchObject({ kind: "social", solved: false });
    expect(ambient.accepted).toBeUndefined();
    expect(creature.accepted).toBeUndefined();
  });

  it("only awards a solution once, even if speech reports the answer again", () => {
    const rec = start("ume");
    expect(ask(rec, "Penguin?").solved).toBe(true);
    expect(ask(rec, "Penguin?")).toMatchObject({ solved: false, gained: {} });
    expect(rec.points.communication).toBe(2);
  });

  it("never accepts a proposal tapped from a hint", () => {
    const rec = start("hana");
    expect(ask(rec, "Is it broccoli?", "hint")).toMatchObject({ solved: false, gained: {} });
    expect(ask(rec, "Is it a carrot?", "hint")).toMatchObject({ solved: false, gained: {} });
    expect(rec.status).toBe("active");
    expect(rec.wrong).toBe(0);
    expect(ask(rec, "Is it broccoli?", "typed").solved).toBe(true);
  });
});

describe("every challenge can be solved by a verbal proposal", () => {
  const solutions: Record<string, [string, string]> = {
    hana: ["Is it broccoli?", "broccoli"],
    jiro: ["Do you want an apple?", "apple"],
    kenta: ["Do you want to ride a bicycle?", "bicycle"],
    mei: ["Do you want to play soccer?", "soccer ball"],
    yui: ["Do you want to play the guitar?", "guitar"],
    rio: ["How about ice cream?", "ice cream"],
    sora: ["Is it a turtle?", "turtle"],
    ume: ["Is it a penguin?", "penguin"]
  };

  it.each(NPCS.filter((n) => n.challenge).map((n) => n.id))("%s accepts a solution right after the opening", (id) => {
    const [phrase, object] = solutions[id];
    expect(ask(start(id), phrase, "typed")).toMatchObject({ kind: "proposal", correct: true, solved: true, acceptedObjectId: object });
  });

  it("resolves Mei and Riku's shared proposal to their soccer ball", () => {
    const mei = npc("mei");
    expect(mei.challenge?.partners).toContain("riku");
    const ctx = ctxFor(start("mei"), mei);
    expect(evaluateAnswer(ctx, { kind: "activity", verb: "play", thing: "soccer" })).toMatchObject({ accept: true, objectId: "soccer ball" });
    expect(ask(start("mei"), "Do you want to play basketball?")).toMatchObject({ kind: "proposal", correct: false, solved: false });
  });

  it("still accepts a configured alternative through the same evaluator", () => {
    const ctx = ctxFor(start("hana"), npc("hana"));
    const withAlternative = { ...ctx, challenge: { ...ctx.challenge!, alternatives: ["carrot"] } };
    expect(evaluateAnswer(withAlternative, { kind: "object", id: "carrot" })).toMatchObject({ accept: true, objectId: "carrot" });
  });

  it("keeps Yui's opening, revisit and want line clues and answers piano truthfully", () => {
    const rec = start("yui");
    const n = npc("yui");
    expect(rec.history.map((h) => h.text).join(" ")).not.toMatch(/guitar/i);
    expect(begin(rec, n).join(" ")).not.toMatch(/guitar/i);
    const want = ask(rec, "What do you want to do?");
    expect(want.reply.lines).toEqual(["I want to play an instrument!"]);
    expect(want.reply.facts).toEqual(["want", "category"]);
    expect(ask(rec, "Can I have a hint?").reply.lines).toEqual(["It has strings!"]);
    expect(ask(rec, "Can you play the piano?").reply.lines).toEqual(["Yes, I can!"]);
  });
});

describe("constraint challenges accept every legitimate library answer", () => {
  it.each(NPCS.filter((n) => n.challenge?.accept).map((n) => n.id))("%s matches its constraints for every object", (id) => {
    const n = npc(id);
    for (const o of OBJECTS) {
      const expected = check(o, n.challenge!.accept!, n).ok;
      const result = propose(start(id), o.id);
      expect(result.solved, o.id).toBe(expected);
      expect(result.acceptedObjectId, o.id).toBe(expected ? o.id : undefined);
    }
  });

  it("Grandpa accepts multiple foods and turns down his dislikes", () => {
    for (const id of ["apple", "banana", "bread"]) expect(propose(start("jiro"), id).solved).toBe(true);
    for (const id of ["mushroom", "onion", "peas", "fish"]) expect(propose(start("jiro"), id).solved).toBe(false);
  });

  it("Ms. Rio accepts cold and sweet things and explains the rest", () => {
    const n = npc("rio");
    const accepted = OBJECTS.filter((o) => check(o, n.challenge!.accept!, n).ok).map((o) => o.id).sort();
    expect(accepted).toEqual(["ice cream", "juice", "watermelon"]);
    const rec = start("rio");
    expect(propose(rec, "cake").reply.lines[0]).toBe("Cake is sweet, but it isn't cold.");
    expect(ask(rec, "Do you want pizza?").reply.lines[0]).toBe("No, thank you. I want something cold.");
    expect(propose(rec, "ice cream").solved).toBe(true);
  });

  it("Sora's riddle accepts animals that swim and walk but can't fly", () => {
    const n = npc("sora");
    const answers = OBJECTS.filter((o) => check(o, n.challenge!.accept!, n).ok).map((o) => o.id);
    expect(answers).toEqual(expect.arrayContaining(["frog", "turtle", "penguin", "crocodile", "dog", "elephant"]));
    for (const no of ["duck", "fish", "swan", "giraffe", "snake", "bird"]) expect(answers).not.toContain(no);
    const rec = start("sora");
    expect(propose(rec, "fish").reply.lines[0]).toBe("A fish can swim, but it can't walk.");
    expect(propose(rec, "duck").reply.lines[0]).toBe("A duck can swim and walk, but it can fly.");
    expect(ask(rec, "Can it fly?").reply.lines[0]).toBe("No, it can't.");
    expect(ask(rec, "Is it big?").reply.lines[0]).toBe("It can be! Many answers are OK.");
    expect(ask(rec, "Is it a frog?").solved).toBe(true);
  });

  it("praises valid talk-only answers and leaves the challenge open", () => {
    const rec = start("sora");
    const otter = ask(rec, "Is it an otter?");
    expect(otter.reply.lines).toEqual(["An otter? Good answer!", "Can you think of another answer?"]);
    expect(otter).toMatchObject({ kind: "proposal", understood: true, solved: false });
    expect(otter.acceptedObjectId).toBeUndefined();
    expect(ask(rec, "Is it a hamster?").reply.lines).not.toContain("A hamster? Good answer!");
    expect(ask(rec, "Is it a dragon?").solved).toBe(false);
    expect(ask(rec, "Is it a blorple?")).toMatchObject({ kind: "proposal", understood: false, solved: false });
    expect(ask(rec, "").solved).toBe(false);
    expect(rec.wrong).toBe(0);
    expect(rec.status).toBe("active");
    expect(ask(start("rio"), "Do you want a popsicle?").reply.lines[0]).toBe("A popsicle? Good answer!");
    expect(ask(start("jiro"), "Do you want rice?").reply.lines[0]).toBe("Rice? Good answer!");
  });

  it("Kenta can ride what he can ride and cannot drive a car", () => {
    const rec = start("kenta");
    expect(ask(rec, "What do you want to do?").reply.lines[0]).toMatch(/ride something/);
    expect(ask(rec, "Can you drive a car?").reply.lines[0]).toMatch(/No, I can't/);
    expect(ask(rec, "Can you ride a horse?").reply.lines[0]).toMatch(/Yes, I can/);
    expect(propose(rec, "car").reply.lines[0]).toMatch(/can't drive/);
    expect(propose(rec, "giraffe").solved).toBe(false);
    expect(propose(rec, "horse").solved).toBe(true);
  });
});

describe("mystery riddle", () => {
  it("answers about the secret animal and only a penguin identity proposal completes it", () => {
    const rec = start("ume");
    expect(ask(rec, "Can it fly?").reply.lines[0]).toBe("No, it can't.");
    expect(ask(rec, "Can it swim?").reply.lines[0]).toBe("Yes, it can.");
    expect(ask(rec, "Is it big?").reply.lines[0]).toMatch(/No, it isn't/);
    expect(ask(rec, "What color is it?").reply.lines[0]).toBe("It's black and white.");
    expect(ask(rec, "How many legs does it have?").reply.lines[0]).toBe("It has two legs.");
    expect(ask(rec, "Is it a bird?").reply.lines[0]).toBe("Yes, it is.");
    const want = ask(rec, "Do you want a penguin?");
    expect(want).toMatchObject({ kind: "question", solved: false });
    expect(want.reply.lines[0]).toMatch(/^Ha ha! No/);
    expect(rec.wrong).toBe(0);
    const duck = propose(rec, "duck");
    expect(duck.solved).toBe(false);
    expect(duck.reply.lines.join(" ")).toMatch(/Close|No, it isn't/);
    expect(propose(rec, "frog").solved).toBe(false);
    for (const o of OBJECTS) expect(propose(start("ume"), o.id).solved, o.id).toBe(o.id === "penguin");
  });
});

describe("scoring", () => {
  it("rewards a communicator more than a pure guesser", () => {
    const g = start("hana");
    for (const id of ["apple", "banana", "carrot", "pizza", "cake", "potato", "broccoli"]) propose(g, id);
    const c = start("hana");
    for (const q of ["What do you want to eat?", "What color is it?", "Is it long?", "Is it big?", "What does it look like?", "Do you like carrots?"]) ask(c, q);
    propose(c, "broccoli");
    expect(g.status).toBe("done");
    expect(c.status).toBe("done");
    expect(total(g.points)).toBeLessThanOrEqual(60);
    expect(total(c.points)).toBeGreaterThanOrEqual(80);
    expect(total(c.points)).toBeGreaterThan(total(g.points) + 30);
    expect(g.points.communication).toBe(SCORING.guessCommCap);
    expect(g.points.discovery).toBe(0);
  });

  it("gives nothing for repeated questions or proposals and caps English points", () => {
    const rec = start("ume");
    const first = ask(rec, "Can it fly?");
    expect(first.gained.communication).toBeGreaterThan(0);
    expect(ask(rec, "Can it fly?").gained.communication ?? 0).toBe(0);
    expect(ask(rec, "can it fly").gained.communication ?? 0).toBe(0);
    expect(ask(rec, "banana phone yesterday").gained.communication ?? 0).toBe(0);
    expect(ask(rec, "Duck?").gained.communication).toBe(2);
    expect(ask(rec, "Duck?").gained.communication ?? 0).toBe(0);
    expect(ask(rec, "Fish?").gained.communication).toBe(2);
    expect(ask(rec, "Is it a swan?").gained.communication).toBe(2);
    expect(ask(rec, "Is it a turtle?").gained.communication ?? 0).toBe(0);
    expect(rec.guessCommunication).toBe(SCORING.guessCommCap);
    for (const q of ["Can it swim?", "Can it walk?", "Can it jump?", "Can it run?", "Can it climb?", "Is it big?", "Is it small?", "Is it black?", "Is it white?", "Is it a bird?", "Does it have wings?", "How many legs does it have?"]) ask(rec, q);
    expect(rec.points.communication).toBe(30);
  });

  it("scores full sentences above fragments for both questions and proposals", () => {
    expect(ask(start("ume"), "Can it swim?").gained.communication).toBe(6);
    expect(ask(start("ume"), "Swim?").gained.communication).toBe(2);
    expect(ask(start("ume"), "Is it a penguin?").gained.communication).toBe(6);
    expect(ask(start("ume"), "Penguin?").gained.communication).toBe(2);
  });

  it("gives half credit for reading a hint and no English points for tapping it", () => {
    const spoken = start("ume");
    noteHint(spoken, "Can it swim?");
    expect(ask(spoken, "Can it swim?").gained.communication).toBe(3);
    const tapped = start("ume");
    expect(ask(tapped, "Can it swim?", "hint").gained).toEqual({ discovery: 2.5 });
  });
});

describe("hints", () => {
  it("never name an answer or mention drawing, and tapped questions cannot solve", () => {
    for (const n of NPCS.filter((n) => n.challenge)) {
      const rec = start(n.id);
      for (let step = 0; step < 6; step++) {
        const topics = hintTopics(rec, n);
        for (const topic of topics) {
          expect(hintNamesAnswer(topic, rec, n), `${n.id}: ${topic.full}`).toBe(false);
          expect(Object.values(topic).flat().join(" ")).not.toMatch(/draw|canvas|描/i);
          expect(classifyTurn(parse(topic.full), ctxFor(rec, n)).kind).not.toBe("proposal");
        }
        const question = topics.find((t) => t.id !== "answer_prompt");
        if (question) expect(ask(rec, question.full, "hint").solved).toBe(false);
      }
      expect(rec.wrong).toBe(0);
    }
  });

  it("drops known topics and adds general answer scaffolds after several clues", () => {
    const rec = start("ume");
    const n = npc("ume");
    expect(hintTopics(rec, n).map((t) => t.full)).toContain("Can it fly?");
    for (const question of ["Can it fly?", "Can it swim?", "What color is it?"]) ask(rec, question);
    const topics = hintTopics(rec, n);
    expect(topics.map((t) => t.full)).not.toContain("Can it fly?");
    expect(topics[0]).toMatchObject({
      ja: "答えを英語で聞いてみよう！",
      full: "Is it a ...? / Do you want ...? / Do you want to ...?"
    });
  });
});

describe("object library", () => {
  it("gives every object a 3D model and at least one use", () => {
    for (const o of OBJECTS) {
      expect(o.kind === "animal" ? hasAnimal(o.id) : hasModel(o.id), o.id).toBe(true);
      expect(o.uses.length, o.id).toBeGreaterThan(0);
    }
  });

  it("gives every animal a full ability row", () => {
    for (const o of OBJECTS.filter((object) => object.kind === "animal")) {
      for (const a of ["walk", "run", "jump", "swim", "fly", "climb"]) expect(o.can, `${o.id}.${a}`).toHaveProperty(a);
    }
  });
});

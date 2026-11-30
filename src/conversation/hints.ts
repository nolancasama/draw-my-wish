/**
 * Optional hints: what to ASK, never what to draw. Each topic unfolds in four
 * steps - a Japanese topic, the key English words, a sentence with gaps, the
 * full question - and topics whose answers the student already knows are left
 * out. Example words are chosen so they never name the answer.
 */
import { OBJECTS, aName, type ObjectDef } from "../data/objects.ts";
import type { NpcDef } from "../data/npcs.ts";
import { check, generic, subjectOf } from "./engine.ts";
import { ctxFor, type EncounterRecord } from "./encounter.ts";

export interface HintTopic {
  id: string;
  ja: string;
  words: string[];
  partial: string;
  full: string;
  /** Facts this question would reveal (topic hidden once any is known). */
  facts: string[];
}

function topic(id: string, ja: string, words: string[], partial: string, full: string, facts: string[]): HintTopic {
  return { id, ja, words, partial, full, facts };
}

/** A liked or disliked thing of the right kind that is NOT the answer. */
function exampleThing(npc: NpcDef, avoid: (id: string) => boolean, kind: "food" | "animal"): string | null {
  const pool = kind === "food" ? [...npc.likes.food, ...(npc.dislikes.food ?? [])] : [...npc.likes.animal, ...(npc.dislikes.animal ?? [])];
  for (const id of pool) if (!avoid(id)) return id;
  return null;
}

export function hintTopics(rec: EncounterRecord, npc: NpcDef, creature?: ObjectDef): HintTopic[] {
  const ctx = ctxFor(rec, npc, creature);
  const known = new Set([...rec.facts, ...rec.feedbackFacts]);
  const out: HintTopic[] = [];
  const add = (t: HintTopic) => {
    if (t.facts.length && t.facts.some((f) => known.has(f))) return;
    if (rec.asked.some((k) => k.startsWith(t.id + "|"))) return;
    out.push(t);
  };

  if (creature) {
    add(topic("can_you_yn", "できることを聞いてみよう", ["can", "swim"], "Can you ___?", "Can you swim?", ["can:swim"]));
    add(topic("can_you_yn_fly", "飛べるか聞いてみよう", ["can", "fly"], "Can you ___?", "Can you fly?", ["can:fly"]));
    add(topic("like_what", "好きな食べ物を聞いてみよう", ["like", "food"], "What food do you ___?", "What food do you like?", ["eats"]));
    return out.slice(0, 3);
  }

  const ch = npc.challenge;
  if (!ch || rec.status === "done") {
    add(topic("name", "名前を聞いてみよう", ["name"], "What's your ___?", "What's your name?", ["name"]));
    add(topic("like_what", "好きな食べ物を聞いてみよう", ["like", "food"], "What food do you ___?", "What food do you like?", []));
    add(topic("want_what_go", "行きたい場所を聞いてみよう", ["want", "go"], "Where do you want to ___?", "Where do you want to go?", ["go"]));
    add(topic("can_you_yn", "できることを聞いてみよう", ["can", "swim"], "Can you ___?", "Can you swim?", []));
    return out.slice(0, 3);
  }

  const s = subjectOf(ctx);
  const isAnswer = (id: string) => {
    const o = OBJECTS.find((x) => x.id === id);
    if (!o) return false;
    if (s.kind === "one") return s.o.id === id;
    if (s.kind === "set") return check(o, ch.accept!, npc).ok;
    return false;
  };

  if (ch.requiresExchange && !rec.unlocked) {
    if (ch.verb === "eat") add(topic("want_what", "何が食べたいか聞いてみよう", ["what", "want", "eat"], "What do you want to ___?", "What do you want to eat?", ["want"]));
    else if (ch.verb === "guess") add(topic("can_it_yn", "その動物ができることを聞いてみよう", ["can", "fly"], "Can it ___?", "Can it fly?", ["can:fly"]));
    else add(topic("want_what", "何がしたいか聞いてみよう", ["what", "want", "do"], "What do you want to ___?", "What do you want to do?", ["want"]));
    add(topic("how_are_you", "様子を聞いてみよう", ["how", "you"], "How are ___?", "How are you?", []));
    return out.slice(0, 3);
  }

  switch (ch.type) {
    case "investigation":
    case "specific": {
      if (ch.verb === "eat") {
        add(topic("want_what", "何が食べたいか聞いてみよう", ["what", "want", "eat"], "What do you want to ___?", "What do you want to eat?", ["want"]));
        add(topic("what_color", "色を聞いてみよう", ["color"], "What ___ is it?", "What color is it?", ["color"]));
        add(topic("is_it_yn_shape", "形や大きさを聞いてみよう", ["long", "round", "big"], "Is it ___?", "Is it long?", ["long", "round", "size"]));
        const ex = exampleThing(npc, isAnswer, "food");
        if (ex) add(topic("like_yn", "好きな食べ物か聞いてみよう", ["like", generic(ex)], `Do you ___ ${generic(ex)}?`, `Do you like ${generic(ex)}?`, [`likes:${ex}`, "dislikes"]));
        add(topic("what_is_it", "ヒントをお願いしよう", ["what", "look like"], "What does it ___ like?", "What does it look like?", ["looks"]));
      } else if (ch.verb === "play" && ch.target === "soccer ball") {
        add(topic("want_what", "何がしたいか聞いてみよう", ["what", "want", "do"], "What do you want to ___?", "What do you want to do?", ["want"]));
        add(topic("like_what", "好きなスポーツを聞いてみよう", ["sport", "like"], "What ___ do you like?", "What sport do you like?", ["likes:sports", "sport"]));
        add(topic("have_you_yn", "持っているものを聞いてみよう", ["have", "ball"], "Do you ___ a ball?", "Do you have a ball?", []));
        add(topic("what_is_it", "ヒントをお願いしよう", ["hint"], "Can I have a ___?", "Can I have a hint?", ["use"]));
      } else if (ch.verb === "ride") {
        add(topic("want_what", "何がしたいか聞いてみよう", ["what", "want", "do"], "What do you want to ___?", "What do you want to do?", ["want"]));
        add(topic("can_you_yn_drive", "できることを聞いてみよう", ["can", "drive", "car"], "Can you ___ a car?", "Can you drive a car?", ["can:drive:car"]));
        add(topic("like_what", "好きな動物を聞いてみよう", ["animal", "like"], "What ___ do you like?", "What animal do you like?", ["likes:animal"]));
      } else {
        add(topic("can_you_yn", "できることを聞いてみよう", ["can", "play", "piano"], "Can you ___ the piano?", "Can you play the piano?", []));
        add(topic("like_what", "好きなものを聞いてみよう", ["like"], "What do you ___?", "What do you like?", []));
        add(topic("have_you_yn", "持っているものを聞いてみよう", ["have", "guitar"], "Do you ___ a guitar?", "Do you have a guitar?", []));
      }
      break;
    }
    case "open": {
      add(topic("dislike_what", "きらいな食べ物を聞いてみよう", ["don't", "like"], "What food don't you ___?", "What food don't you like?", ["dislikes"]));
      add(topic("like_what", "好きな食べ物を聞いてみよう", ["food", "like"], "What food do you ___?", "What food do you like?", ["likes:food"]));
      const ex = exampleThing(npc, () => false, "food");
      if (ex) add(topic("like_yn", "好きか聞いてみよう", ["like", generic(ex)], `Do you ___ ${generic(ex)}?`, `Do you like ${generic(ex)}?`, [`likes:${ex}`]));
      break;
    }
    case "descriptive": {
      add(topic("like_what", "好きな果物を聞いてみよう", ["fruit", "like"], "What ___ do you like?", "What fruit do you like?", ["likes:fruit"]));
      add(topic("like_what_sweets", "好きなおやつを聞いてみよう", ["sweets", "like"], "What ___ do you like?", "What sweets do you like?", ["likes:sweets"]));
      add(topic("want_yn", "欲しいか確かめよう", ["want", "cake"], "Do you ___ cake?", "Do you want cake?", []));
      break;
    }
    case "riddle": {
      add(topic("repeat", "もう一度言ってもらおう", ["one more time"], "One more ___, please.", "One more time, please.", []));
      const wrongExample: ObjectDef | undefined = OBJECTS.find((o) => o.kind === "animal" && !isAnswer(o.id) && ["duck", "fish", "bird"].includes(o.id));
      if (wrongExample) add(topic("guess", "答えを確かめよう", ["is it", wrongExample.name], "Is it ___?", `Is it ${aName(wrongExample)}?`, ["identity"]));
      add(topic("can_it_yn", "その動物ができることを聞いてみよう", ["can", "jump"], "Can it ___?", "Can it jump?", ["can:jump"]));
      break;
    }
    case "mystery": {
      add(topic("can_it_yn", "その動物ができることを聞いてみよう", ["can", "fly"], "Can it ___?", "Can it fly?", ["can:fly"]));
      add(topic("can_it_yn_swim", "泳げるか聞いてみよう", ["can", "swim"], "Can it ___?", "Can it swim?", ["can:swim"]));
      add(topic("what_color", "色を聞いてみよう", ["color"], "What ___ is it?", "What color is it?", ["color"]));
      add(topic("is_it_yn", "どんな動物か聞いてみよう", ["bird"], "Is it a ___?", "Is it a bird?", ["category"]));
      add(topic("how_many", "足の数を聞いてみよう", ["how many", "legs"], "How many ___ does it have?", "How many legs does it have?", ["legs"]));
      add(topic("where_live", "住んでいる場所を聞いてみよう", ["where", "live"], "Where does it ___?", "Where does it live?", ["lives"]));
      add(topic("what_eat", "食べるものを聞いてみよう", ["what", "eat"], "What does it ___?", "What does it eat?", ["eats"]));
      break;
    }
  }
  return out.slice(0, 3);
}

/** Does a hint's example sentence name an answer? (Must never happen, except where the resident already said it.) */
export function hintNamesAnswer(t: HintTopic, rec: EncounterRecord, npc: NpcDef): boolean {
  const ch = npc.challenge;
  if (!ch || ch.type === "specific") return false;
  const s = subjectOf(ctxFor(rec, npc));
  const text = ` ${t.full.toLowerCase()} `;
  const names = (o: ObjectDef) => [o.name, o.plural, generic(o)].some((w) => text.includes(` ${w.toLowerCase()}`));
  if (s.kind === "one") return names(s.o);
  if (s.kind === "set") return s.options.some(names);
  return false;
}

/**
 * Optional hints about what to ask. Each topic unfolds in four
 * steps - a Japanese topic, the key English words, a sentence with gaps, the
 * full question - and topics whose answers the student already knows are left
 * out. Example words are chosen so they never name the answer.
 */
import type { ObjectDef } from "../data/objects.ts";
import type { NpcDef } from "../data/npcs.ts";
import { evaluateAnswer, generic } from "./engine.ts";
import { ctxFor, type EncounterRecord } from "./encounter.ts";
import { scan } from "./lexicon.ts";
import { normalize, parse } from "./nlu.ts";

export interface HintTopic {
  id: string;
  ja: string;
  words: string[];
  partial: string;
  full: string;
  /** A sentence scaffold is for reading, while a complete question can be tapped. */
  askable?: boolean;
  /** Facts this question would reveal (topic hidden once any is known). */
  facts: string[];
}

function topic(id: string, ja: string, words: string[], partial: string, full: string, facts: string[]): HintTopic {
  return { id, ja, words, partial, full, facts };
}

const ANSWER_PROMPT: HintTopic = {
  ...topic("answer_prompt", "答えを英語で聞いてみよう！", ["is it", "do you want", "do you want to"],
    "Is it a ___? / Do you want ___? / Do you want to ___?", "Is it a ...? / Do you want ...? / Do you want to ...?", []),
  askable: false
};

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
    if (rec.asked.includes(parse(t.full).key)) return;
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

  const isAnswer = (id: string) => evaluateAnswer(ctx, { kind: "object", id }).accept;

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
        add(topic("want_what", "何がしたいか聞いてみよう", ["what", "want", "do"], "What do you want to ___?", "What do you want to do?", ["want"]));
        add(topic("has_yn", "何がついているか聞いてみよう", ["have", "strings"], "Does it ___ strings?", "Does it have strings?", ["has:strings"]));
        add(topic("can_you_yn", "できることを聞いてみよう", ["can", "play", "piano"], "Can you ___ the piano?", "Can you play the piano?", ["can:play:piano"]));
      }
      break;
    }
    case "open": {
      add(topic("dislike_what", "きらいな食べ物を聞いてみよう", ["don't", "like"], "What food don't you ___?", "What food don't you like?", ["dislikes"]));
      add(topic("like_what", "好きな食べ物を聞いてみよう", ["food", "like"], "What food do you ___?", "What food do you like?", ["likes:food"]));
      const ex = exampleThing(npc, isAnswer, "food");
      if (ex) add(topic("like_yn", "好きか聞いてみよう", ["like", generic(ex)], `Do you ___ ${generic(ex)}?`, `Do you like ${generic(ex)}?`, [`likes:${ex}`]));
      break;
    }
    case "descriptive": {
      add(topic("like_what", "好きな果物を聞いてみよう", ["fruit", "like"], "What ___ do you like?", "What fruit do you like?", ["likes:fruit"]));
      add(topic("like_what_sweets", "好きなおやつを聞いてみよう", ["sweets", "like"], "What ___ do you like?", "What sweets do you like?", ["likes:sweets"]));
      add(topic("is_it_yn", "冷たいものか聞いてみよう", ["is it", "cold"], "Is it ___?", "Is it cold?", ["cold"]));
      break;
    }
    case "riddle": {
      add(topic("repeat", "もう一度言ってもらおう", ["one more time"], "One more ___, please.", "One more time, please.", []));
      add(topic("is_it_yn", "大きさを聞いてみよう", ["is it", "big"], "Is it ___?", "Is it big?", ["size"]));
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
  if (known.size >= 3 || out.length === 0) out.unshift(ANSWER_PROMPT);
  return out.slice(0, 3);
}

/** Does a hint name any accepted library object? */
export function hintNamesAnswer(t: HintTopic, rec: EncounterRecord, npc: NpcDef): boolean {
  const ctx = { ...ctxFor(rec, npc), done: false };
  return [t.full, t.partial, ...t.words].some((line) => scan(normalize(line).text.split(" ")).some((f) =>
    f.entities.some((e) => e.type === "object" && evaluateAnswer(ctx, { kind: "object", id: e.id }).accept)));
}

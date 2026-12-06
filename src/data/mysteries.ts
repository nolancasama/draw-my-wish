import type { TalkThing } from "../conversation/lexicon.ts";
import { CHALLENGE_NPCS } from "./npcs.ts";
import { canDo, isA, type Ability, type Kind, type ObjectDef, type Part, type Size, type Use } from "./objects.ts";

export type HintFact =
  | { type: "kind"; value: Kind }
  | { type: "tag" | "color" | "lives" | "eats"; value: string }
  | { type: "size"; value: Size }
  | { type: "prop"; prop: "sweet" | "cold" | "hot" | "round" | "long" | "soft"; value: boolean }
  | { type: "can"; ability: Ability; value: boolean }
  | { type: "part"; part: Part; value: boolean }
  | { type: "use"; value: Use }
  | { type: "count"; part: "legs" | "wheels"; value: number };

export interface Hint {
  en: string;
  ja: string;
  fact: HintFact;
}

export interface MysteryDef {
  id: string;
  npc: string;
  answer: string;
  alsoAccept?: string[];
  hints: [Hint, Hint, Hint];
  intro?: string;
}

/** Talk-only words have sparse facts. Unknown facts cannot justify feedback. */
export function checkHint(thing: ObjectDef | TalkThing, fact: HintFact): boolean | undefined {
  const library = "id" in thing;
  switch (fact.type) {
    case "kind": return thing.kind === fact.value;
    case "tag": return library ? isA(thing, fact.value) : thing.tags.includes(fact.value);
    case "color": return thing.colors?.includes(fact.value);
    case "size": return thing.size === undefined ? undefined : thing.size === fact.value;
    case "prop": {
      const value = library ? Boolean(thing[fact.prop]) : fact.prop === "soft" ? undefined : thing[fact.prop];
      return value === undefined ? undefined : value === fact.value;
    }
    case "can": {
      const value = library ? canDo(thing, fact.ability) : thing.can?.[fact.ability];
      return value === undefined ? undefined : (value !== false) === fact.value;
    }
    case "part": return library ? (thing.parts?.includes(fact.part) ?? false) === fact.value : undefined;
    case "use": {
      // Children ride in a car and on a sailboat too ("You can ride it.").
      if (library) return thing.uses.includes(fact.value) || (fact.value === "ride" && (thing.uses.includes("drive") || thing.uses.includes("sail")));
      if (fact.value === "eat") return thing.kind === "food";
      if (fact.value === "drink") return thing.kind === "drink";
      if (fact.value === "play") return thing.kind === "instrument";
      return undefined;
    }
    case "lives": return library ? thing.lives === fact.value : undefined;
    case "eats": return library ? thing.eats?.includes(fact.value) ?? false : undefined;
    case "count": return library ? (thing[fact.part] ?? 0) === fact.value : undefined;
  }
}

export function matchesHint(thing: ObjectDef | TalkThing, fact: HintFact): boolean {
  return checkHint(thing, fact) === true;
}

function hint(en: string, ja: string, fact: HintFact): Hint {
  return { en, ja, fact };
}

const fruit = hint("It's a fruit.", "果物です。", { type: "tag", value: "fruit" });
const red = hint("It's red.", "赤いです。", { type: "color", value: "red" });
const white = hint("It's white.", "白いです。", { type: "color", value: "white" });
const brown = hint("It's brown.", "茶色です。", { type: "color", value: "brown" });
const black = hint("It's black.", "黒いです。", { type: "color", value: "black" });
const small = hint("It's small.", "小さいです。", { type: "size", value: "small" });
const long = hint("It's long.", "長いです。", { type: "prop", prop: "long", value: true });
const round = hint("It's round.", "丸いです。", { type: "prop", prop: "round", value: true });
const notRound = hint("It isn't round.", "丸くありません。", { type: "prop", prop: "round", value: false });
const hot = hint("It's hot.", "熱いです。", { type: "prop", prop: "hot", value: true });
const soft = hint("It's soft.", "やわらかいです。", { type: "prop", prop: "soft", value: true });
const sweet = hint("It's sweet.", "甘いです。", { type: "prop", prop: "sweet", value: true });
const cold = hint("It's cold.", "冷たいです。", { type: "prop", prop: "cold", value: true });
const strings = hint("It has strings.", "弦があります。", { type: "part", part: "strings", value: true });
const roll = hint("It can roll.", "転がります。", { type: "can", ability: "roll", value: true });
const swim = hint("It can swim.", "泳げます。", { type: "can", ability: "swim", value: true });
const jump = hint("It can jump.", "ジャンプできます。", { type: "can", ability: "jump", value: true });
const kick = hint("You can kick it.", "けることができます。", { type: "use", value: "kick" });
const ride = hint("You can ride it.", "乗ることができます。", { type: "use", value: "ride" });
const eat = hint("You can eat it.", "食べられます。", { type: "use", value: "eat" });

export const TUTORIAL: MysteryDef = {
  id: "tutorial-banana", npc: "mori", answer: "banana", intro: "Let's play!",
  hints: [fruit, hint("It's yellow.", "黄色です。", { type: "color", value: "yellow" }), long]
};

export const MYSTERIES: readonly MysteryDef[] = [
  {
    id: "yui-guitar-size", npc: "yui", answer: "guitar", hints: [
      hint("It isn't very big.", "あまり大きくありません。", { type: "size", value: "medium" }),
      brown, strings
    ]
  },
  {
    id: "yui-guitar-music", npc: "yui", answer: "guitar", hints: [
      brown, notRound,
      hint("You use it to play music.", "音楽を演奏するときに使います。", { type: "use", value: "play" })
    ]
  },
  {
    id: "yui-guitar-strings", npc: "yui", answer: "guitar", hints: [notRound, strings, brown]
  },
  {
    id: "mei-ball-colors", npc: "mei", answer: "soccer ball", hints: [
      hint("It's a ball.", "ボールです。", { type: "tag", value: "ball" }),
      white, black
    ]
  },
  {
    id: "mei-ball-bounce", npc: "mei", answer: "soccer ball", hints: [
      round,
      hint("It can bounce.", "はずみます。", { type: "can", ability: "bounce", value: true }),
      kick
    ]
  },
  {
    id: "mei-ball-roll", npc: "mei", answer: "soccer ball", hints: [
      small,
      roll,
      black
    ]
  },
  {
    id: "kenta-bicycle", npc: "kenta", answer: "bicycle", hints: [
      ride,
      hint("It has wheels.", "車輪があります。", { type: "part", part: "wheels", value: true }),
      hint("It has two wheels.", "車輪が二つあります。", { type: "count", part: "wheels", value: 2 })
    ]
  },
  {
    id: "kenta-skateboard", npc: "kenta", answer: "skateboard", hints: [
      ride,
      hint("It has four wheels.", "車輪が四つあります。", { type: "count", part: "wheels", value: 4 }),
      small
    ]
  },
  {
    id: "kenta-horse", npc: "kenta", answer: "horse", hints: [
      hint("It's an animal.", "動物です。", { type: "kind", value: "animal" }),
      hint("It eats carrots.", "にんじんを食べます。", { type: "eats", value: "carrot" }),
      ride
    ]
  },
  {
    id: "hana-broccoli", npc: "hana", answer: "broccoli", hints: [
      hint("It's a vegetable.", "野菜です。", { type: "tag", value: "vegetable" }),
      hint("It's green.", "緑色です。", { type: "color", value: "green" }), notRound
    ]
  },
  {
    id: "hana-carrot", npc: "hana", answer: "carrot", hints: [
      long, eat, hint("It's orange.", "オレンジ色です。", { type: "color", value: "orange" })
    ]
  },
  {
    id: "hana-strawberry", npc: "hana", answer: "strawberry", hints: [
      fruit, red, hint("It has leaves.", "葉っぱがあります。", { type: "part", part: "leaves", value: true })
    ]
  },
  {
    id: "hana-grapes", npc: "hana", answer: "grapes", hints: [
      fruit, small, hint("It's purple.", "むらさき色です。", { type: "color", value: "purple" })
    ]
  },
  {
    id: "jiro-bread", npc: "jiro", answer: "bread", alsoAccept: ["donut"], hints: [eat, soft, brown]
  },
  {
    id: "jiro-cake", npc: "jiro", answer: "cake", hints: [sweet, soft, white]
  },
  {
    id: "jiro-pizza", npc: "jiro", answer: "pizza", hints: [hot, round, red]
  },
  {
    id: "jiro-hamburger", npc: "jiro", answer: "hamburger", hints: [hot, round, brown]
  },
  {
    id: "rio-ice-cream", npc: "rio", answer: "ice cream", hints: [sweet, cold, white]
  },
  {
    id: "rio-juice", npc: "rio", answer: "juice", hints: [
      sweet, cold, hint("You can drink it.", "飲めます。", { type: "use", value: "drink" })
    ]
  },
  {
    id: "rio-watermelon", npc: "rio", answer: "watermelon", hints: [
      sweet, cold, hint("It's big.", "大きいです。", { type: "size", value: "big" })
    ]
  },
  {
    id: "sora-penguin", npc: "sora", answer: "penguin", hints: [
      swim,
      hint("It can't fly.", "空は飛べません。", { type: "can", ability: "fly", value: false }),
      hint("It lives in cold places.", "寒いところにすんでいます。", { type: "lives", value: "cold places" })
    ]
  },
  {
    id: "sora-frog", npc: "sora", answer: "frog", hints: [
      swim, jump,
      hint("It lives in the pond.", "池にすんでいます。", { type: "lives", value: "the pond" })
    ]
  },
  {
    id: "sora-turtle", npc: "sora", answer: "turtle", hints: [
      swim,
      hint("It has a shell.", "こうらがあります。", { type: "part", part: "shell", value: true }),
      hint("It eats leaves.", "葉っぱを食べます。", { type: "eats", value: "leaves" })
    ]
  },
  {
    id: "sora-crocodile", npc: "sora", answer: "crocodile", hints: [
      swim, long,
      hint("It lives in the river.", "川にすんでいます。", { type: "lives", value: "the river" })
    ]
  },
  {
    id: "ume-penguin", npc: "ume", answer: "penguin", hints: [
      swim,
      hint("It eats fish.", "魚を食べます。", { type: "eats", value: "fish" }),
      hint("It has wings.", "つばさがあります。", { type: "part", part: "wings", value: true })
    ]
  },
  {
    id: "ume-duck", npc: "ume", answer: "duck", hints: [
      hint("It's a bird.", "鳥です。", { type: "tag", value: "bird" }), swim,
      hint("It lives in the pond.", "池にすんでいます。", { type: "lives", value: "the pond" })
    ]
  },
  {
    id: "ume-swan", npc: "ume", answer: "swan", hints: [
      white, swim,
      hint("It has a long neck.", "首が長いです。", { type: "part", part: "long neck", value: true })
    ]
  },
  {
    id: "ume-dolphin", npc: "ume", answer: "dolphin", alsoAccept: ["whale"], hints: [
      swim, hint("It lives in the sea.", "海にすんでいます。", { type: "lives", value: "the sea" }), jump
    ]
  },
  TUTORIAL
];

export const MYSTERY_POOLS: Readonly<Record<string, readonly MysteryDef[]>> = Object.fromEntries(
  CHALLENGE_NPCS.map((id) => [id, MYSTERIES.filter((mystery) => mystery.npc === id)])
);

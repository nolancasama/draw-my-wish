import { MYSTERIES, MYSTERY_POOLS, checkHint, type HintFact, type MysteryDef } from "../data/mysteries.ts";
import { aName, maybeObj, type Kind, type ObjectDef } from "../data/objects.ts";
import { QUIZ_SCORING } from "../game/config.ts";
import { refName } from "./engine.ts";
import { talkThing, type TalkThing } from "./lexicon.ts";
import { quizAnswer } from "./nlu.ts";

export interface QuizState {
  mysteryId: string;
  revealed: 1 | 2 | 3;
  wrong: string[];
  status: "open" | "done";
  points?: number;
}

export type Judgment =
  | { kind: "correct"; objectId: string; reply: string }
  | { kind: "wrong" | "fitsButNotIt"; guess: string; reply: string; penalized: boolean }
  | { kind: "none"; reply: string };

const BY_ID = new Map(MYSTERIES.map((mystery) => [mystery.id, mystery]));

export function getMystery(id: string): MysteryDef | undefined {
  return BY_ID.get(id);
}

export function newQuizState(mysteryId: string): QuizState {
  return { mysteryId, revealed: 1, wrong: [], status: "open" };
}

export function revealNext(state: QuizState): QuizState {
  if (state.status === "done" || state.revealed === 3) return state;
  return { ...state, revealed: state.revealed === 1 ? 2 : 3 };
}

export function potentialPoints(state: QuizState): number {
  const { base, wrongPenalty, minimum } = QUIZ_SCORING;
  return Math.max(minimum, base[state.revealed] - wrongPenalty * state.wrong.length);
}

type Guess = ObjectDef | TalkThing;
const pluralNames = new Set(["grapes", "peas", "french fries"]);

function recognize(utterance: string): Guess | undefined {
  const answer = quizAnswer(utterance);
  if (answer?.kind === "object") return maybeObj(answer.id);
  if (answer?.kind === "talk") return talkThing(answer.word);
}

const kindPhrase: Record<Kind, string> = {
  food: "food", drink: "a drink", animal: "an animal", vehicle: "a vehicle", sports: "sports gear",
  instrument: "a musical instrument", toy: "a toy", clothing: "clothing", plant: "a plant", thing: "a thing"
};

function withArticle(word: string): string {
  return `${/^[aeiou]/.test(word) ? "an" : "a"} ${word}`;
}

function contradiction(guess: Guess, fact: HintFact): string {
  const noun = "id" in guess ? guess.name : guess.word;
  const plural = pluralNames.has(noun);
  const name = plural ? noun : "id" in guess ? aName(guess) : refName({ type: "talk", word: guess.word });
  const subject = name[0].toUpperCase() + name.slice(1);
  const be = plural ? "are" : "is";
  const have = plural ? "have" : "has";
  const does = plural ? "do" : "does";

  switch (fact.type) {
    case "kind": return `${subject} ${be}n't ${kindPhrase[fact.value]}!`;
    case "tag": return `${subject} ${be}n't ${fact.value === "sweets" ? "a sweet treat" : withArticle(fact.value)}!`;
    case "color": return `${subject} ${be}n't ${fact.value}!`;
    case "size":
      if (fact.value === "medium") return `${subject} ${be} too ${guess.size === "big" ? "big" : "small"}!`;
      return `${subject} ${be}n't ${fact.value}!`;
    case "prop": return `${subject} ${be}${fact.value ? "n't" : ""} ${fact.prop}!`;
    case "can": return `${subject} ${fact.value ? "can't" : "can"} ${fact.ability}!`;
    case "part": {
      const part = /s$/.test(fact.part) ? fact.part : withArticle(fact.part);
      return `${subject} ${fact.value ? `${does}n't have` : have} ${part}!`;
    }
    case "use": return `You can't ${fact.value} ${name}!`;
    case "lives": return `${subject} ${does}n't live in ${fact.value}!`;
    case "eats": {
      const food = maybeObj(fact.value) ?? talkThing(fact.value);
      return `${subject} ${does}n't eat ${food?.plural ?? fact.value}!`;
    }
    case "count": {
      const count = "id" in guess ? guess[fact.part] ?? 0 : 0;
      return `${subject} ${have} ${count || "no"} ${count === 1 ? fact.part.slice(0, -1) : fact.part}!`;
    }
  }
}

/** Judge an answer without changing progress. A submission incurs at most one penalty. */
export function judge(state: QuizState, utterance: string | readonly string[]): Judgment {
  const mystery = getMystery(state.mysteryId);
  if (state.status === "done") return { kind: "none", reply: "You already got it!" };
  if (!mystery) return { kind: "none", reply: "Let's try another quiz." };

  const alternatives = typeof utterance === "string" ? [utterance] : utterance;
  const guesses = alternatives.map(recognize).filter((guess): guess is Guess => guess !== undefined);
  const answers = [mystery.answer, ...(mystery.alsoAccept ?? [])];
  for (const guess of guesses) {
    if ("id" in guess && answers.includes(guess.id)) {
      const identification = pluralNames.has(guess.name) ? `They're ${guess.name}` : `It's ${aName(guess)}`;
      return { kind: "correct", objectId: guess.id, reply: `That's right! ${identification}!` };
    }
  }

  const guess = guesses[0];
  if (!guess) return { kind: "none", reply: "What do you think it is?" };
  const library = "id" in guess;
  const id = library ? guess.id : guess.word;
  const penalized = !state.wrong.includes(id);
  const revealed = mystery.hints.slice(0, state.revealed);
  const contradicted = revealed.find((hint) => checkHint(guess, hint.fact) === false);
  if (contradicted) return { kind: "wrong", guess: id, reply: contradiction(guess, contradicted.fact), penalized };

  return {
    kind: "fitsButNotIt", guess: id, penalized: library && penalized,
    reply: library ? "Good idea! But it's not that one." : "Good idea! Can you think of another answer?"
  };
}

export function applyJudgment(state: QuizState, result: Judgment): QuizState {
  if (state.status === "done" || result.kind === "none") return state;
  if (result.kind === "correct") return { ...state, status: "done", points: potentialPoints(state) };
  if (!result.penalized || state.wrong.includes(result.guess)) return state;
  return { ...state, wrong: [...state.wrong, result.guess] };
}

/** Draw a seeded set of mysteries, reserving the answers already accepted in this game. */
export function assignMysteries(seed: number, done: Record<string, string>): Record<string, string> {
  let randomState = seed >>> 0;
  function random(): number {
    randomState = (randomState + 0x6D2B79F5) | 0;
    let n = Math.imul(randomState ^ (randomState >>> 15), randomState | 1);
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
    return ((n ^ (n >>> 14)) >>> 0) / 0x100000000;
  }

  const pools = Object.entries(MYSTERY_POOLS)
    .filter(([npc]) => !Object.hasOwn(done, npc))
    .map(([npc, pool]) => {
      const choices = [...pool];
      for (let i = choices.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [choices[i], choices[j]] = [choices[j], choices[i]];
      }
      return { npc, choices };
    });
  const used = new Set(Object.values(done));
  const assignments: Record<string, string> = {};

  // Backtrack if a choice would leave a later resident without an eligible answer.
  function assign(index: number): boolean {
    const entry = pools[index];
    if (!entry) return true;
    for (const mystery of entry.choices) {
      const answers = [mystery.answer, ...(mystery.alsoAccept ?? [])];
      if (answers.some((id) => used.has(id))) continue;
      for (const id of answers) used.add(id);
      assignments[entry.npc] = mystery.id;
      if (assign(index + 1)) return true;
      for (const id of answers) used.delete(id);
      delete assignments[entry.npc];
    }
    return false;
  }

  if (!assign(0)) throw new Error("No unique mystery assignment for the remaining residents");
  return assignments;
}

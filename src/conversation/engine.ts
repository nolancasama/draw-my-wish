/**
 * The truth layer answers questions and evaluates proposed answers from
 * structured data (data/npcs.ts, data/objects.ts and talk-only vocabulary).
 *
 * "It" means the thing the resident wants or is thinking of:
 * - one particular object (Hana's hidden food, Ume's secret animal), or
 * - every library object that satisfies the challenge (Sora's riddle,
 *   Ms. Rio's "cold and sweet"): a property true for all of them is "yes",
 *   false for all is "no", and mixed is "it can be!" - so a legitimate answer
 *   is never rejected and a property is never made up.
 */
import { OBJECTS, aName, canDo, isA, maybeObj, obj, shortName, type Ability, type Can, type ObjectDef } from "../data/objects.ts";
import type { ChallengeDef, Constraint, Likes, NpcDef } from "../data/npcs.ts";
import { SPORT_GEAR, talkThing, type TalkThing } from "./lexicon.ts";
import type { AnswerRef, Parsed, Ref } from "./nlu.ts";
export type { AnswerRef } from "./nlu.ts";

export type Emotion = "happy" | "sad" | "think" | "surprised" | "neutral" | "excited" | "no" | "yes" | "laugh";

export interface Reply {
  lines: string[];
  emotion: Emotion;
  /** Fact keys revealed by this answer. */
  facts: string[];
  /** A question about the task: the desire, the subject, preferences or abilities. */
  relevant: boolean;
  /** Small talk (hello, name, thanks...). */
  social: boolean;
  understood: boolean;
  /** A created animal shows (or tries) this ability. */
  demonstrate?: { ability: Ability; can: Can };
  end?: boolean;
}

export interface Ctx {
  npc: NpcDef;
  /** Active challenge (null when chatting). */
  challenge: ChallengeDef | null;
  /** Talking to a created animal instead of a resident. */
  creature?: ObjectDef;
  done: boolean;
  /** NPC's current feeling. */
  feeling: string;
  /** Lines last spoken (for "Pardon?"). */
  last: string[];
  /** Rotates phrasings deterministically. */
  turn: number;
}

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "carrots", "broccoli", "ice cream" - the form used for liking things in general. */
const GENERIC: Record<string, string> = { "ice cream": "ice cream", pizza: "pizza", cake: "cake", watermelon: "watermelon", juice: "juice", fish: "fish", bread: "bread" };

export function generic(r: Ref | ObjectDef | TalkThing | string): string {
  if (typeof r === "string") {
    const o = maybeObj(r);
    if (o) return generic(o);
    const t = talkThing(r);
    return t ? t.plural : r;
  }
  if ("type" in r) return r.type === "object" ? generic(obj(r.id)) : generic(talkThing(r.word) ?? r.word);
  if ("labels" in r) return GENERIC[r.id] ?? r.plural;
  return r.plural;
}

function aTalk(t: TalkThing): string {
  if (t.plural === t.word) return t.word;
  return `${/^[aeiou]/.test(t.word) ? "an" : "a"} ${t.word}`;
}

export function refName(r: Ref): string {
  if (r.type === "object") return aName(obj(r.id));
  const t = talkThing(r.word);
  return t ? aTalk(t) : r.word;
}

function refShort(r: Ref): string {
  if (r.type === "object") return shortName(obj(r.id));
  return cap(refName(r));
}

function list(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function I(ctx: Ctx): { I: string; my: string; am: string; do: string; dont: string; can: string; cant: string; have: string } {
  return ctx.npc.speaksAs === "we" && !ctx.creature
    ? { I: "we", my: "our", am: "are", do: "do", dont: "don't", can: "can", cant: "can't", have: "have" }
    : { I: "I", my: "my", am: "am", do: "do", dont: "don't", can: "can", cant: "can't", have: "have" };
}

const FAST = new Set(["horse", "lion", "tiger", "zebra", "dog", "rabbit", "kangaroo", "dolphin", "shark", "giraffe", "car", "bicycle", "skateboard", "cat", "bird", "mouse", "parrot", "owl"]);
const SLOW = new Set(["turtle", "snail", "panda", "crocodile", "cow", "sheep", "pig", "elephant", "camel", "penguin", "frog", "spider", "bee", "butterfly", "octopus", "crab", "snake", "duck", "swan", "flamingo", "monkey", "bear", "rhinoceros", "whale", "fish", "sailboat"]);
const SCARY = new Set(["shark", "crocodile", "lion", "tiger", "bear", "spider", "snake", "bee", "rhinoceros"]);
const STRONG = new Set(["elephant", "lion", "tiger", "bear", "horse", "rhinoceros", "whale", "shark", "crocodile", "camel", "cow", "kangaroo"]);
const MAMMALS = new Set(["lion", "tiger", "elephant", "giraffe", "zebra", "horse", "camel", "cow", "pig", "sheep", "cat", "dog", "mouse", "rabbit", "monkey", "panda", "bear", "kangaroo", "rhinoceros", "whale", "dolphin"]);

type Value = boolean | "some" | string | undefined;

/** A property of one thing, from data. undefined = not something this thing has. */
function prop(o: ObjectDef | TalkThing, name: string): Value {
  switch (name) {
    case "size": return o.size ?? "small";
    case "long": return Boolean(o.long);
    case "round": return Boolean(o.round);
    case "sweet": return Boolean(o.sweet);
    case "cold": return Boolean(o.cold);
    case "hot": return Boolean(o.hot);
    case "soft": return Boolean("soft" in o && o.soft);
    case "sour": return "word" in o && o.word === "lemon";
    case "salty": return "word" in o && o.word === "french fries";
    case "spicy": return "word" in o && o.word === "curry";
    case "bitter": return "word" in o && o.word === "coffee";
    case "fast": return FAST.has(idOf(o)) ? true : SLOW.has(idOf(o)) ? false : undefined;
    case "scary": return SCARY.has(idOf(o));
    case "strong": return STRONG.has(idOf(o));
    case "heavy": return o.size === "big";
    case "cute": return !SCARY.has(idOf(o));
    case "tasty": return o.kind === "food" || o.kind === "drink";
    case "real": return !("fantasy" in o && o.fantasy);
    case "alive": return o.kind === "animal";
  }
  return undefined;
}

function idOf(o: ObjectDef | TalkThing): string {
  return "id" in o ? o.id : o.word;
}

function colorsOf(o: ObjectDef | TalkThing): { colors: string[]; any: boolean } {
  return { colors: o.colors ?? [], any: Boolean("anyColor" in o && o.anyColor) };
}

function abilityOf(o: ObjectDef | TalkThing, a: Ability): Can | undefined {
  if ("labels" in o) return canDo(o, a);
  return o.can?.[a];
}

const ANIMAL_DEFAULT_PARTS = new Set(["eyes", "mouth"]);

function hasPart(o: ObjectDef, part: string, n?: number): boolean {
  if (part === "legs") return n !== undefined ? (o.legs ?? 0) === n : (o.legs ?? 0) > 0;
  if (part === "wheels") return n !== undefined ? (o.wheels ?? 0) === n : (o.wheels ?? 0) > 0;
  if (part === "arms") return o.id === "monkey" || o.id === "octopus";
  if (part === "humps") return o.id === "camel";
  if (o.kind === "animal" && ANIMAL_DEFAULT_PARTS.has(part)) return true;
  if (part === "teeth") return MAMMALS.has(o.id) || o.id === "crocodile" || o.id === "shark";
  if (part === "nose") return MAMMALS.has(o.id);
  if (part === "ears") return MAMMALS.has(o.id) && o.id !== "whale" && o.id !== "dolphin";
  if (part === "long ears") return o.id === "rabbit" || (o.parts ?? []).includes("long ears");
  if (part === "big ears") return (o.parts ?? []).includes("big ears");
  if (part === "fur") return (o.parts ?? []).includes("fur") || (o.parts ?? []).includes("wool");
  return (o.parts ?? []).includes(part as never);
}

function countOf(o: ObjectDef, part: string): number | undefined {
  switch (part) {
    case "legs": return o.legs ?? (o.kind === "animal" ? 0 : undefined);
    case "wheels": return o.wheels ?? 0;
    case "wings": return hasPart(o, "wings") ? (o.tags.includes("insect") ? 4 : 2) : 0;
    case "eyes": return o.kind === "animal" ? 2 : undefined;
    case "ears": return hasPart(o, "ears") ? 2 : 0;
    case "arms": return o.id === "monkey" ? 2 : o.id === "octopus" ? 8 : 0;
    case "humps": return o.id === "camel" ? 1 : 0;
    case "tail": return hasPart(o, "tail") ? 1 : 0;
  }
  return undefined;
}

const NUM_WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

// ---------------------------------------------------------------------------
// The subject ("it")
// ---------------------------------------------------------------------------

export type Subject = { kind: "one"; o: ObjectDef } | { kind: "set"; options: ObjectDef[] } | { kind: "none" };

export function subjectOf(ctx: Ctx): Subject {
  if (ctx.creature) return { kind: "one", o: ctx.creature };
  const ch = ctx.challenge;
  if (!ch) return { kind: "none" };
  if (ch.target) return { kind: "one", o: obj(ch.target) };
  if (ch.accept) return { kind: "set", options: OBJECTS.filter((o) => check(o, ch.accept!, ctx.npc).ok) };
  return { kind: "none" };
}

/** Evaluate a yes/no question over the subject: true/false for all, "mixed" otherwise. */
function over(s: Subject, f: (o: ObjectDef) => boolean | "some" | undefined): boolean | "some" | "mixed" | undefined {
  if (s.kind === "one") return f(s.o);
  if (s.kind === "none" || !s.options.length) return undefined;
  const vals = s.options.map((o) => {
    const v = f(o);
    return v === "some" ? true : v;
  });
  if (vals.every((v) => v === true)) return true;
  if (vals.every((v) => v === false || v === undefined)) return false;
  return "mixed";
}

// ---------------------------------------------------------------------------
// Constraint checks (shared by questions and proposals)
// ---------------------------------------------------------------------------

export type Fail =
  | { type: "kind" }
  | { type: "disliked" }
  | { type: "prop"; prop: string; want: unknown }
  | { type: "can"; ability: Ability; want: boolean; has: Can | undefined }
  | { type: "use"; use: string };

export function npcLikes(npc: NpcDef, id: string): boolean {
  return Object.values(npc.likes).some((v) => Array.isArray(v) && v.includes(id));
}

export function npcDislikes(npc: NpcDef, id: string): boolean {
  return Object.values(npc.dislikes).some((v) => Array.isArray(v) && v.includes(id));
}

/** Can this resident do `verb` (with `thing`)? Explicit lists first, then defaults for their age. */
export function npcCan(npc: NpcDef, verb: string, thing?: string): boolean | undefined {
  const key = thing ? `${verb}:${thing}` : verb;
  if (npc.cannot.includes(key)) return false;
  if (npc.can.includes(key)) return true;
  if (thing && npc.cannot.includes(verb)) return false;
  if (!thing && npc.can.some((c) => c.startsWith(verb + ":"))) return true;
  if (verb === "fly") return false;
  if (verb === "drive") return npc.age !== "child" ? undefined : false;
  if (["walk", "run", "jump", "sing", "read", "write", "draw", "talk", "dance", "play", "eat", "drink", "sleep"].includes(verb) && !thing) return npc.age === "elder" && verb === "run" ? undefined : true;
  return undefined;
}

export function check(o: ObjectDef | TalkThing, c: Constraint, npc: NpcDef): { ok: boolean; fails: Fail[] } {
  const fails: Fail[] = [];
  if (c.kind && !c.kind.includes(o.kind)) fails.push({ type: "kind" });
  else {
    if (c.tag && !c.tag.some((t) => "labels" in o ? isA(o, t) : o.kind === t || o.tags.includes(t))) fails.push({ type: "kind" });
    if (c.excludeDisliked && npcDislikes(npc, idOf(o))) fails.push({ type: "disliked" });
    for (const [k, v] of Object.entries(c.props ?? {})) if (prop(o, k) !== v) fails.push({ type: "prop", prop: k, want: v });
    for (const [a, want] of Object.entries(c.can ?? {}) as [Ability, boolean][]) {
      const has = abilityOf(o, a);
      const able = has === true || has === "some";
      if (want ? !able : has !== false) fails.push({ type: "can", ability: a, want, has });
    }
    if (c.use) {
      const usable = "uses" in o && o.uses.includes(c.use) && (c.use !== "ride" || npcCan(npc, "ride", o.id) === true);
      if (!usable) fails.push({ type: "use", use: c.use });
    }
  }
  return { ok: fails.length === 0, fails };
}

// ---------------------------------------------------------------------------
// Describing a difference without giving the answer away
// ---------------------------------------------------------------------------

const PROP_WORD: Record<string, [string, string]> = {
  sweet: ["sweet", "not sweet"], cold: ["cold", "not cold"], hot: ["hot", "not hot"], long: ["long", "not long"],
  round: ["round", "not round"], soft: ["soft", "hard"]
};

/** One sentence about the wanted thing that the proposal gets wrong. Facts named in the order a child would ask. */
function differenceClue(proposed: ObjectDef, target: ObjectDef, ctx: Ctx): { line: string; fact: string } | null {
  const mine = ctx.challenge?.verb === "guess" ? "My animal" : "It";
  const isWord = mine === "It" ? "It's" : `${mine} is`;
  const cats = ["vegetable", "fruit", "sweets", "meal", "bird", "insect"];
  for (const c of cats) {
    if (isA(target, c) && !isA(proposed, c)) return { line: c === "sweets" ? "I want something sweet." : `${mine === "It" ? "I want" : "It's"} ${c === "insect" ? "an insect" : c === "meal" ? "a meal" : `a ${c}`}${mine === "It" ? "." : "!"}`, fact: "category" };
  }
  const tc = target.colors;
  if (!target.anyColor && !tc.some((c) => proposed.colors.includes(c))) return { line: `${isWord} ${list(tc)}.`, fact: "color" };
  if (target.kind === "animal") {
    for (const a of ["fly", "swim", "walk", "jump"] as Ability[]) {
      const t = canDo(target, a);
      const d = canDo(proposed, a);
      const tAble = t === true || t === "some";
      const dAble = d === true || d === "some";
      if (tAble !== dAble) return { line: `${mine} ${tAble ? "can" : "can't"} ${a}.`, fact: `can:${a}` };
    }
    if ((target.legs ?? 0) !== (proposed.legs ?? 0)) return { line: `${mine} has ${NUM_WORDS[target.legs ?? 0] ?? target.legs} legs.`, fact: "legs" };
  }
  if (target.size !== proposed.size) return { line: target.size === "medium" ? `${mine} isn't big. ${mine} isn't small.` : `${isWord} ${target.size}.`, fact: "size" };
  for (const p of ["long", "round", "sweet", "cold"]) {
    if (Boolean(prop(target, p)) !== Boolean(prop(proposed, p))) {
      const [y, n] = PROP_WORD[p];
      return { line: `${isWord} ${prop(target, p) ? y : n}.`, fact: p };
    }
  }
  if (target.looksLike) return { line: target.looksLike, fact: "looks" };
  return null;
}

function failLine(o: ObjectDef, f: Fail, ctx: Ctx): string {
  const ch = ctx.challenge!;
  const who = I(ctx);
  switch (f.type) {
    case "kind": {
      const v = ch.verb === "guess" ? null : ch.verb === "play" ? "play with" : ch.verb;
      if (!v) return ch.accept?.kind?.includes("animal") ? `That's not an animal!` : "That's not it!";
      return `${cap(who.I)} can't ${v} ${aName(o)}!`;
    }
    case "disliked":
      return `${cap(who.I)} don't like ${generic(o)}.`;
    case "prop": {
      const word = PROP_WORD[f.prop]?.[0] ?? f.prop;
      return f.want ? `${cap(o.name)} isn't ${word}.` : `${cap(o.name)} is ${word}.`;
    }
    case "can": {
      const name = shortName(o);
      if (f.want) return `${name} can't ${f.ability}.`;
      return f.has === "some" ? `${name} can ${f.ability} a little!` : `${name} can ${f.ability}!`;
    }
    case "use":
      if (f.use === "ride" && o.uses.includes("drive")) return ctx.npc.age === "child" ? `I can't drive! I'm a kid.` : `I don't want to drive.`;
      if (f.use === "ride" && o.uses.includes("sail")) return "We're not on the water!";
      if (f.use === "ride" && o.uses.includes("ride")) return `I can't ride ${aName(o)}.`;
      return `I can't ${f.use} ${aName(o)}!`;
  }
}

/** Riddle feedback: say what's right, then what's wrong ("A fish can swim, but it can't walk."). */
function riddleFeedback(o: ObjectDef, c: Constraint, fails: Fail[]): string {
  const goods: string[] = [];
  for (const [a, want] of Object.entries(c.can ?? {}) as [Ability, boolean][]) {
    if (want && !fails.some((f) => f.type === "can" && f.ability === a)) goods.push(a);
  }
  const bad = fails.find((f) => f.type === "can") as Extract<Fail, { type: "can" }> | undefined;
  const name = shortName(o);
  if (!bad) return `${name}? Hmm, no.`;
  const badText = bad.want ? `it can't ${bad.ability}` : bad.has === "some" ? `it can ${bad.ability} a little` : `it can ${bad.ability}`;
  if (!goods.length) return `${name}? No... ${cap(badText)}!`;
  return `${name} can ${list(goods)}, but ${badText}.`;
}

// ---------------------------------------------------------------------------
// Evaluating proposed answers
// ---------------------------------------------------------------------------

export interface Verdict {
  accept: boolean;
  objectId?: string;
  lines: string[];
  emotion: Emotion;
  reason: "ok" | "kind" | "disliked" | "prop" | "ability" | "use" | "wrong" | "unsupported" | "unknown" | "social";
  /** Facts supplied by the feedback. */
  facts: string[];
}

export function evaluateAnswer(ctx: Ctx, answer: AnswerRef): Verdict {
  if (!ctx.challenge || ctx.creature || ctx.done) {
    return { accept: false, lines: ["Oh, really?"], emotion: "think", reason: "social", facts: [] };
  }
  if (answer.kind === "activity") {
    const gear = SPORT_GEAR[answer.thing] ?? [];
    const verdicts = gear.map((id) => evaluateAnswer(ctx, { kind: "object", id }));
    const verdict = verdicts.find((v) => v.accept) ?? verdicts[0];
    if (verdict) return verdict;
  }
  if (answer.kind === "object") {
    const o = maybeObj(answer.id);
    if (o) return evaluateObject(ctx, ctx.challenge, o);
  }
  if (answer.kind === "talk") {
    const t = talkThing(answer.word);
    if (t?.fantasy) return { accept: false, lines: [`${cap(aTalk(t))}? Wow! But it isn't real!`], emotion: "laugh", reason: "unsupported", facts: [] };
    if (t && ctx.challenge.accept && check(t, ctx.challenge.accept, ctx.npc).ok) {
      return { accept: false, lines: [`${cap(aTalk(t))}? Good answer!`, "Can you think of another answer?"], emotion: "happy", reason: "unsupported", facts: [] };
    }
    if (t) {
      if (ctx.challenge.verb === "eat" && npcDislikes(ctx.npc, t.word)) {
        return { accept: false, lines: [`No, thank you. ${cap(I(ctx).I)} don't like ${generic(t)}.`], emotion: "no", reason: "unsupported", facts: ["dislikes"] };
      }
      return { accept: false, lines: ["No, it isn't."], emotion: "no", reason: "unsupported", facts: [] };
    }
  }
  return { accept: false, lines: ["Hmm, I don't know that word."], emotion: "think", reason: "unknown", facts: [] };
}

function evaluateObject(ctx: Ctx, ch: ChallengeDef, o: ObjectDef): Verdict {
  const who = I(ctx);
  if (ch.target) {
    const target = obj(ch.target);
    if (o.id === target.id || ch.alternatives?.includes(o.id)) return accepted(ctx, o);
    if (o.kind !== target.kind && !(target.kind === "food" && o.kind === "drink")) {
      const v = ch.verb === "guess" ? null : ch.verb === "play" ? "play with" : ch.verb;
      const line = v ? `${shortName(o)}? ${cap(who.I)} can't ${v} ${aName(o)}!` : `${shortName(o)}? That's not an animal!`;
      return { accept: false, lines: [line], emotion: "laugh", reason: "kind", facts: [] };
    }
    if (npcDislikes(ctx.npc, o.id) && ch.verb !== "guess") {
      return { accept: false, lines: [`No, thank you. ${cap(who.I)} don't like ${generic(o)}.`], emotion: "no", reason: "disliked", facts: ["dislikes"] };
    }
    const diff = differenceClue(o, target, ctx);
    const lines = [ch.verb === "guess" && close(o, target) ? "Close! But no." : "No, it isn't."];
    if (diff) lines.push(diff.line);
    return { accept: false, lines, emotion: "no", reason: "wrong", facts: diff ? [diff.fact] : [] };
  }

  if (ch.accept) {
    const { ok, fails } = check(o, ch.accept, ctx.npc);
    if (ok) return accepted(ctx, o);
    const first = fails[0];
    if (first.type === "kind") return { accept: false, lines: [`${shortName(o)}? ${failLine(o, first, ctx)}`], emotion: "laugh", reason: "kind", facts: [] };
    if (first.type === "disliked") return { accept: false, lines: [`No, thank you. ${failLine(o, first, ctx)}`], emotion: "no", reason: "disliked", facts: ["dislikes"] };
    if (first.type === "can") return { accept: false, lines: [riddleFeedback(o, ch.accept, fails)], emotion: "think", reason: "ability", facts: [] };
    if (first.type === "use") return { accept: false, lines: [`${shortName(o)}? ${failLine(o, first, ctx)}`], emotion: "no", reason: "use", facts: [] };
    if (first.type === "prop" && first.prop === "cold" && first.want === true && o.hot) {
      return { accept: false, lines: ["No, thank you. I want something cold."], emotion: "no", reason: "prop", facts: ["cold"] };
    }
    const props = fails.filter((f) => f.type === "prop");
    const desired = Object.entries(ch.accept.props ?? {});
    const good = desired.filter(([k]) => !props.some((p) => p.prop === k)).map(([k, v]) => (v ? PROP_WORD[k]?.[0] ?? k : PROP_WORD[k]?.[1] ?? k));
    const bad = props.map((p) => (p.want ? PROP_WORD[p.prop]?.[0] ?? p.prop : PROP_WORD[p.prop]?.[1] ?? p.prop));
    const name = cap(o.name);
    const line = good.length ? `${name} is ${list(good)}, but it isn't ${list(bad)}.` : `${name} isn't ${list(bad)}.`;
    return { accept: false, lines: [line], emotion: "no", reason: "prop", facts: desired.map(([key]) => key) };
  }
  return { accept: false, lines: ["Hmm, no."], emotion: "think", reason: "wrong", facts: [] };
}

function close(a: ObjectDef, b: ObjectDef): boolean {
  if (a.kind !== b.kind) return false;
  if (b.tags.includes("bird") && a.tags.includes("bird")) return true;
  const shared = (["swim", "walk", "fly"] as Ability[]).filter((x) => Boolean(canDo(a, x)) === Boolean(canDo(b, x))).length;
  return shared === 3 && a.colors.some((c) => b.colors.includes(c));
}

function fill(template: string, o: ObjectDef): string {
  return template.replace(/\{Obj\}/g, shortName(o)).replace(/\{obj\}/g, aName(o)).replace(/\{gen\}/g, generic(o));
}

function accepted(ctx: Ctx, o: ObjectDef): Verdict {
  const ch = ctx.challenge!;
  const lines = [fill(ch.success, o)];
  if (ch.type === "riddle" && ch.accept?.can) {
    const parts = Object.entries(ch.accept.can).map(([a, want]) => (want ? `it can ${a}` : `it can't ${a}`));
    lines.push(`${shortName(o)}... ${list(parts)}!`);
  } else if (ch.type === "open" && npcLikes(ctx.npc, o.id)) lines.push(`I love ${generic(o)}!`);
  return { accept: true, objectId: o.id, lines, emotion: "excited", reason: "ok", facts: [] };
}

export type ClassifiedTurn =
  | { kind: "proposal"; answer: AnswerRef }
  | { kind: "question" | "social" | "unknown" };

export function classifyTurn(parsed: Parsed, ctx: Ctx): ClassifiedTurn {
  if (parsed.answer && (parsed.intent === "guess" || parsed.intent === "want_yn")) {
    if (!ctx.challenge || ctx.creature || ctx.done) return { kind: "social" };
    if (!parsed.negative && (parsed.intent === "guess" || ctx.challenge.type !== "mystery")) {
      return { kind: "proposal", answer: parsed.answer };
    }
  }
  switch (parsed.intent) {
    case "unknown": return { kind: "unknown" };
    case "greet": case "thanks": case "bye": case "name": case "how_are_you":
    case "repeat": case "dont_know": case "statement": case "yes": case "no":
      return { kind: "social" };
    default: return { kind: "question" };
  }
}

export function proposalReply(ctx: Ctx, p: Parsed, verdict: Verdict): Reply {
  let lines = verdict.lines;
  if (p.intent === "want_yn" && verdict.reason === "wrong" && ctx.challenge?.target) {
    const who = I(ctx);
    const id = p.answer?.kind === "object" ? p.answer.id : undefined;
    const preference = id && npcLikes(ctx.npc, id) ? ` ${cap(who.I)} like ${generic(id)}, but ${who.I} don't want ${generic(id)} today.` : "";
    lines = [`No, thank you.${preference}`, ...lines.slice(1)];
  } else if (p.intent === "want_yn" && lines[0] === "No, it isn't.") {
    lines = ["No, thank you.", ...lines.slice(1)];
  }
  return reply(lines, { relevant: true, emotion: verdict.emotion, facts: verdict.facts, understood: verdict.reason !== "unknown" });
}

// Answering
// ---------------------------------------------------------------------------

function reply(lines: string[], extra: Partial<Reply> = {}): Reply {
  return { lines, emotion: "neutral", facts: [], relevant: false, social: false, understood: true, ...extra };
}

/** A corrected model of the question, said before the answer, when the student used a short or non-standard form. */
function recast(p: Parsed, ctx: Ctx): string | null {
  if (p.form === "full") return null;
  const you = ctx.creature ? "I" : I(ctx).I === "we" ? "we" : "I";
  const sub = ctx.creature ? "I" : "it";
  switch (p.intent) {
    case "like_yn": {
      const r = p.objects[0];
      const thing = r ? generic(r) : p.sport ?? p.categories[0] ?? p.colors[0];
      return thing ? `Do ${you} like ${thing}?` : null;
    }
    case "want_yn": {
      const r = p.objects[0];
      if (r) return `Do ${you} want ${refName(r)}?`;
      if (p.sport) return `Do ${you} want to play ${p.sport}?`;
      return null;
    }
    case "is_it_yn": {
      const adj = p.adjectives[0]?.word ?? p.colors[0];
      if (adj) return ctx.creature ? `Am I ${adj}?` : `Is ${sub} ${adj}?`;
      const c = p.categories[0];
      return c ? (ctx.creature ? `Am I ${articleFor(c)} ${c}?` : `Is it ${articleFor(c)} ${c === "sweets" ? "sweet" : c}?`) : null;
    }
    case "can_it_yn": return p.verb ? (ctx.creature ? `Can I ${p.verb}?` : `Can it ${p.verb}?`) : null;
    case "can_you_yn": return p.verb ? `Can ${you} ${p.verb}${p.objects[0] ? " " + refName(p.objects[0]) : ""}?` : null;
    case "what_color": return ctx.creature ? null : "What color is it?";
    case "has_yn": return p.part ? `Does ${ctx.creature ? "it" : "it"} have ${p.part}?` : null;
    case "how_many": return p.part ? `How many ${p.part} does it have?` : null;
    case "feeling_yn": return p.feeling ? `Am I ${p.feeling}?` : null;
  }
  return null;
}

function articleFor(word: string): string {
  return /^[aeiou]/.test(word) ? "an" : "a";
}

export function respond(ctx: Ctx, p: Parsed): Reply {
  const r = answer(ctx, p);
  const rc = r.understood ? recast(p, ctx) : null;
  if (rc && r.lines.length) r.lines = [`${rc} ${r.lines[0]}`, ...r.lines.slice(1)];
  return r;
}

function answer(ctx: Ctx, p: Parsed): Reply {
  const who = I(ctx);
  const ch = ctx.challenge;
  const active = Boolean(ch && !ctx.done);
  const s = subjectOf(ctx);
  const youIsCreature = Boolean(ctx.creature);
  const turn = ctx.turn;

  switch (p.intent) {
    case "greet":
      return reply([ctx.creature ? "Hello! Hello!" : active ? `Hello! ${ch!.revisit[0]}` : "Hello!"], { social: true, emotion: "happy" });
    case "thanks":
      return reply(["You're welcome!"], { social: true, emotion: "happy" });
    case "bye":
      return reply(["Bye! See you!"], { social: true, emotion: "happy", end: true });
    case "name":
      return reply([ctx.creature ? `I'm ${aName(ctx.creature)}!` : ctx.npc.intro], { social: true, emotion: "happy", facts: ["name"] });
    case "how_are_you": {
      const f = ctx.creature ? "happy" : ctx.feeling;
      return reply([feelingLine(f, who)], { social: true, emotion: f === "happy" || f === "fine" ? "happy" : "sad", facts: ["feeling"] });
    }
    case "feeling_yn": {
      const f = ctx.creature ? "happy" : ctx.feeling;
      const asked = p.feeling ?? "";
      const same = asked === f || (asked === "sleepy" && f === "tired") || (asked === "tired" && f === "sleepy") || (asked === "fine" && f === "happy");
      return reply([same ? `Yes, ${who.I} ${who.am}! ${feelingLine(f, who)}` : `No, ${who.I}'m not. ${feelingLine(f, who)}`.replace("we'm", "we're")], {
        relevant: true, emotion: same ? "yes" : "no", facts: ["feeling"]
      });
    }
    case "want_what": return wantWhat(ctx, p);
    case "want_yn": return wantYn(ctx, p);
    case "like_what": return likeWhat(ctx, p);
    case "dislike_what": {
      const cat = p.aspect ?? "food";
      const items = filterCat(ctx.npc.dislikes, cat).slice(0, 2);
      if (ctx.creature) return reply(["Hmm... I don't know!"], { social: true });
      return reply([items.length ? `${cap(who.I)} don't like ${list(items.map(generic))}.` : `Hmm... ${who.I} like everything!`], {
        relevant: true, emotion: "no", facts: items.length ? ["dislikes"] : []
      });
    }
    case "like_yn": return likeYn(ctx, p);
    case "can_you_what": {
      if (ctx.creature) {
        const can = (["swim", "fly", "run", "jump", "climb", "walk", "talk", "sing"] as Ability[]).filter((a) => canDo(ctx.creature!, a) === true).slice(0, 3);
        return reply([can.length ? `I can ${list(can)}!` : "Hmm... not much!"], { relevant: true, emotion: "happy", facts: can.map((a) => `can:${a}`) });
      }
      const items = ctx.npc.can.slice(0, 3).map(abilityText);
      return reply([`${cap(who.I)} can ${list(items)}!`], { relevant: true, emotion: "happy" });
    }
    case "can_you_yn": return canYou(ctx, p);
    case "can_it_what": {
      if (s.kind !== "one") return s.kind === "set" ? reply(["That's the riddle! Many animals can do it."], { relevant: true }) : notAbout(ctx);
      const can = (["walk", "run", "jump", "swim", "fly", "climb"] as Ability[]).filter((a) => canDo(s.o, a) === true).slice(0, 3);
      return reply([can.length ? `It can ${list(can)}.` : "Hmm, it can't do much!"], { relevant: true, emotion: "think", facts: can.map((a) => `can:${a}`)});
    }
    case "can_it_yn": return canIt(ctx, p, s);
    case "is_it_yn": return isIt(ctx, p, s);
    case "what_color": {
      if (p.named) return describeNamed(p.named, (t) => colorLine(t));
      if (youIsCreature) return reply([colorLine(ctx.creature!)], { relevant: true });
      if (s.kind === "none") return notAbout(ctx);
      if (s.kind === "set") {
        const common = s.options.length ? s.options[0].colors.filter((c) => s.options.every((o) => !o.anyColor && o.colors.includes(c))) : [];
        return reply([common.length ? `It's ${list(common)}.` : "Any color is OK!"], { relevant: true, emotion: "think", facts: ["color"]});
      }
      return reply([colorLine(s.o)], { relevant: true, emotion: "think", facts: ["color"]});
    }
    case "what_size": {
      if (s.kind === "none") return notAbout(ctx);
      const v = over(s, (o) => o.size === "big");
      const sm = over(s, (o) => o.size === "small");
      const line = v === true ? "It's big!" : sm === true ? "It's small." : v === false && sm === false ? "It isn't big. It isn't small." : "It can be big or small!";
      return reply([line], { relevant: true, emotion: "think", facts: ["size"]});
    }
    case "what_shape": {
      if (s.kind === "none") return notAbout(ctx);
      const round = over(s, (o) => Boolean(o.round));
      const long = over(s, (o) => Boolean(o.long));
      const line = round === true ? "It's round." : long === true ? "It's long." : s.kind === "one" && s.o.looksLike ? s.o.looksLike : round === false && long === false ? "It isn't round. It isn't long." : "Many shapes are OK!";
      return reply([line], { relevant: true, emotion: "think", facts: round === true ? ["round"] : long === true ? ["long"] : ["round", "long"]});
    }
    case "has_yn": return hasIt(ctx, p, s);
    case "how_many": return howMany(ctx, p, s);
    case "where_live": {
      if (s.kind !== "one" || !s.o.lives) return s.kind === "set" ? reply(["It can live in many places!"], { relevant: true }) : notAbout(ctx);
      const o = s.o;
      const lives = o.lives ?? "";
      if (p.place) {
        const water = o.tags.includes("water") || o.needsWater;
        const yes = /water|pond|sea|river|lake/.test(p.place) ? Boolean(water) : lives.includes(p.place.replace(/^the /, ""));
        return reply([yes ? `Yes, it does. It lives in ${lives}.` : `No, it doesn't.`], { relevant: true, facts: ["lives"], emotion: yes ? "yes" : "no" });
      }
      return reply([`It lives in ${lives}.`], { relevant: true, facts: ["lives"], emotion: "think" });
    }
    case "what_eat": {
      if (s.kind !== "one" || !s.o.eats) return s.kind === "set" ? reply(["Many things!"], { relevant: true }) : notAbout(ctx);
      const pre = youIsCreature ? "I eat" : "It eats";
      return reply([`${pre} ${list(s.o.eats.slice(0, 2).map(generic))}.`], { relevant: true, facts: ["eats"], emotion: "think" });
    }
    case "eat_yn": {
      if (s.kind !== "one" || !s.o.eats || !p.objects[0]) return notAbout(ctx);
      const id = p.objects[0].type === "object" ? p.objects[0].id : p.objects[0].word;
      const yes = s.o.eats.includes(id);
      return reply([yes ? "Yes, it does!" : "No, it doesn't."], { relevant: true, facts: ["eats"], emotion: yes ? "yes" : "no" });
    }
    case "have_you_yn": {
      if (ctx.creature) return reply(["No, I don't! I'm an animal!"], { social: true, emotion: "laugh" });
      const r = p.objects[0];
      const id = r ? (r.type === "object" ? r.id : r.word) : p.categories[0] === "ball" ? "ball" : undefined;
      if (!id) return reply([ctx.npc.has.length ? `${cap(who.I)} have ${list(ctx.npc.has.slice(0, 2).map((h) => withArticle(h)))}.` : `${cap(who.I)} have nothing!`], { relevant: true });
      const has = ctx.npc.has.includes(id) || (id === "ball" && ctx.npc.has.some((h) => maybeObj(h)?.tags.includes("ball")));
      const isTarget = active && s.kind === "one" && (s.o.id === id || (id === "ball" && s.o.tags.includes("ball")));
      const lines = [has ? `Yes, ${who.I} ${who.do}.` : `No, ${who.I} ${who.dont}.`];
      if (!has && isTarget && ch!.verb !== "guess") lines.push(`${cap(who.I)} want one!`);
      return reply(lines, { relevant: true, emotion: has ? "yes" : "sad", facts: isTarget ? ["identity"] : []});
    }
    case "have_you_what":
      if (ctx.creature) return reply(["Nothing! I'm an animal!"], { social: true, emotion: "laugh" });
      return reply([ctx.npc.has.length ? `${cap(who.I)} have ${list(ctx.npc.has.slice(0, 2).map((h) => withArticle(h)))}.` : `${cap(who.I)} have nothing!`], { relevant: true, emotion: "sad" });
    case "what_is_it": {
      if (ctx.done && ch) return reply(["You did it! Thank you!"], { social: true, emotion: "happy" });
      if (ctx.creature) return reply([`I'm ${aName(ctx.creature)}!`], { social: true });
      if (!ch) return reply(["Hmm? What do you mean?"], { understood: false, emotion: "think" });
      if (ch.type === "mystery" || ch.type === "investigation") {
        if (!p.text.match(/hint|clue|look like/) && ch.type === "mystery") return reply(["That's a secret! Ask me questions.", ch.clue?.line ?? ""].filter(Boolean), { relevant: true, facts: ch.clue?.facts ?? [], emotion: "think" });
      }
      return reply([ch.clue?.line ?? ch.want.line], { relevant: true, facts: ch.clue?.facts ?? [], emotion: "think" });
    }
    case "guess": return chatGuess(ctx, p);
    case "repeat":
      return reply(ctx.last.length ? ctx.last : ["Hello!"], { social: true, emotion: "neutral" });
    case "dont_know":
      return reply(["That's OK! Take your time."], { social: true, emotion: "happy" });
    case "statement": return statement(ctx, p);
    case "yes":
      return reply(["OK!"], { social: true, emotion: "happy" });
    case "no":
      return reply(["Oh, OK."], { social: true, emotion: "neutral" });
    case "unknown":
    default:
      return reply([turn % 2 === 0 ? "Sorry? I don't understand." : "Hmm? Can you say it again?"], { understood: false, emotion: "think" });
  }
}

function withArticle(word: string): string {
  const o = maybeObj(word);
  if (o) return aName(o);
  const t = talkThing(word);
  if (t) return aTalk(t);
  if (/s$/.test(word) || /^(tea|water|milk)$/.test(word)) return word;
  return `${articleFor(word)} ${word}`;
}

function abilityText(key: string): string {
  const [verb, thing] = key.split(":");
  if (!thing) return verb;
  if (verb === "ride") return `ride ${aName(maybeObj(thing) ?? obj("bicycle"))}`.replace("a bicycle", "a bike");
  if (verb === "play") return maybeObj(thing)?.kind === "instrument" || talkThing(thing)?.kind === "instrument" ? `play the ${thing}` : `play ${thing}`;
  return `${verb} ${thing}`;
}

function feelingLine(f: string, who: ReturnType<typeof I>): string {
  const am = who.I === "we" ? "We're" : "I'm";
  if (f === "fine" || f === "happy") return `${am} great!`;
  return `${am} ${f}.`;
}

function notAbout(ctx: Ctx): Reply {
  if (!ctx.challenge || ctx.done) return reply(["Hmm? What do you mean?"], { understood: true, social: true, emotion: "think" });
  return reply(["Hmm? What do you mean?"], { understood: false, emotion: "think" });
}

function colorLine(o: ObjectDef | TalkThing): string {
  const { colors, any } = colorsOf(o);
  if (any) return `It can be many colors! Like ${list(colors.slice(0, 2))}.`;
  if (!colors.length) return "Hmm, I'm not sure!";
  return `It's ${list(colors)}.`;
}

/** A general-knowledge question about a named thing ("What color is a penguin?"). */
function describeNamed(r: Ref, f: (t: ObjectDef | TalkThing) => string): Reply {
  const t = r.type === "object" ? obj(r.id) : talkThing(r.word);
  if (!t) return reply(["Hmm, I'm not sure!"], { social: true });
  return reply([f(t)], { social: true, emotion: "think" });
}

function gerund(verb: string): string {
  if (/[^aeiou][aeiou][bdgmnprt]$/.test(verb) && verb.length <= 4) return verb + verb.slice(-1) + "ing";
  if (/[^e]e$/.test(verb)) return verb.slice(0, -1) + "ing";
  return verb + "ing";
}

function filterCat(l: Partial<Likes>, cat: string): string[] {
  const food = l.food ?? [];
  const pick = (ids: string[], c: string) => ids.filter((id) => {
    const o = maybeObj(id);
    if (o) return isA(o, c);
    const t = talkThing(id);
    return t ? t.tags.includes(c) || t.kind === c : false;
  });
  switch (cat) {
    case "food": case "meal": return food;
    case "fruit": case "vegetable": case "sweets": return pick(food, cat);
    case "drink": return l.drink ?? [];
    case "animal": case "pet": case "bird": case "insect": return cat === "animal" ? l.animal ?? [] : pick(l.animal ?? [], cat);
    case "sports": return l.sports ?? [];
    case "color": return l.color ?? [];
    case "subject": return l.subject ?? [];
    case "instrument": return l.instrument ?? [];
    case "activity": return (l.activity ?? []).map(gerund);
  }
  return [];
}

function relatedCats(ctx: Ctx): string[] {
  const ch = ctx.challenge;
  if (!ch) return [];
  if (ch.verb === "eat" || ch.verb === "drink") return ["food", "fruit", "vegetable", "sweets", "drink", "meal"];
  if (ch.verb === "play") return ["sports", "instrument", "activity"];
  if (ch.verb === "ride") return ["activity", "animal"];
  if (ch.verb === "guess") return ["animal", "bird", "insect", "pet"];
  return [];
}

function likeWhat(ctx: Ctx, p: Parsed): Reply {
  const who = I(ctx);
  if (ctx.creature) {
    const eats = ctx.creature.eats ?? [];
    return reply([eats.length ? `I like ${list(eats.slice(0, 2).map(generic))}!` : "I like playing!"], { relevant: true, emotion: "happy", facts: ["eats"] });
  }
  let cat = p.aspect ?? "any";
  if (cat === "any") {
    if (ctx.npc.likes.summary) {
      const rel = relatedCats(ctx);
      return reply([ctx.npc.likes.summary], { relevant: true, emotion: "happy", facts: rel.length ? [`likes:${rel[0]}`] : []});
    }
    cat = relatedCats(ctx)[0] ?? "food";
  }
  const items = filterCat(ctx.npc.likes, cat);
  const shown = items.slice(0, 2);
  const rel = relatedCats(ctx).includes(cat);
  const facts = rel ? [`likes:${cat}`] : [];
  if (ctx.challenge?.verb === "play" && cat === "sports" && ctx.challenge.target) facts.push("sport");
  if (!shown.length) return reply([`Hmm... ${who.I} don't know!`], { relevant: true, emotion: "think" });
  const pronoun = who.I === "we" ? "We" : "I";
  let line = `${pronoun} like ${list(shown.map((x) => (cat === "subject" || cat === "color" || cat === "sports" || cat === "activity" ? x : generic(x))))}!`;
  if (who.I === "we" && ctx.challenge?.partners?.length && cat === "sports") line = `I like ${shown[0]}! ${cap(ctx.challenge.partners[0])} likes ${shown[0]}, too.`;
  return reply([line], { relevant: true, emotion: "happy", facts});
}

function likeYn(ctx: Ctx, p: Parsed): Reply {
  const who = I(ctx);
  const r = p.objects[0];
  if (ctx.creature) {
    if (r) {
      const id = r.type === "object" ? r.id : r.word;
      const yes = (ctx.creature.eats ?? []).includes(id);
      return reply([yes ? `Yes, I do! I like ${generic(r)}!` : `No, I don't.`], { relevant: true, emotion: yes ? "excited" : "no", facts: ["eats"] });
    }
    return reply(["Yes! I like everything!"], { social: true, emotion: "happy" });
  }
  let id: string | undefined;
  let word = "";
  if (r) {
    id = r.type === "object" ? r.id : r.word;
    word = generic(r);
  } else if (p.sport) {
    id = p.sport;
    word = p.sport;
  } else if (p.subject) {
    id = p.subject;
    word = p.subject;
  } else if (p.colors[0]) {
    id = p.colors[0];
    word = p.colors[0];
  } else if (p.categories[0]) {
    const cat = p.categories[0];
    const liked = filterCat(ctx.npc.likes, cat);
    const disliked = filterCat(ctx.npc.dislikes, cat);
    const yes = liked.length >= 2 || (liked.length >= 1 && !disliked.length) || cat === "animal" && liked.length > 0;
    const rel = relatedCats(ctx).includes(cat);
    const catWord = cat === "sweets" ? "sweets" : cat === "sports" ? "sports" : cat === "vegetable" ? "vegetables" : cat === "fruit" ? "fruit" : cat === "animal" ? "animals" : cat;
    return reply([yes ? `Yes, ${who.I} ${who.do}! ${cap(who.I)} like ${catWord}.` : disliked.length ? `No, ${who.I} ${who.dont}.` : `They're OK.`], {
      relevant: true, emotion: yes ? "yes" : "no", facts: rel ? [`likes:${cat}`] : []
    });
  } else if (p.verb) {
    id = p.verb;
    const act = ctx.npc.likes.activity.includes(p.verb) || ctx.npc.likes.sports.some((s2) => s2.startsWith(p.verb!));
    return reply([act ? `Yes, ${who.I} ${who.do}!` : `It's OK.`], { relevant: true, emotion: act ? "yes" : "neutral"});
  }
  if (!id) return reply(["Do I like it? Hmm..."], { understood: false, emotion: "think" });
  const liked = npcLikes(ctx.npc, id);
  const disliked = npcDislikes(ctx.npc, id);
  const relevantThing = isRelevantThing(ctx, id);
  const facts = relevantThing ? [disliked ? "dislikes" : `likes:${id}`] : [];
  if (liked) return reply([`Yes, ${who.I} ${who.do}! ${cap(who.I)} like ${word}.`], { relevant: true, emotion: "yes", facts});
  if (disliked) return reply([`No, ${who.I} ${who.dont}. ${cap(who.I)} don't like ${word}.`], { relevant: true, emotion: "no", facts});
  return reply([/s$/.test(word) ? "They're OK." : "It's OK."], { relevant: true, emotion: "neutral", facts});
}

function isRelevantThing(ctx: Ctx, id: string): boolean {
  const ch = ctx.challenge;
  if (!ch) return false;
  const o = maybeObj(id);
  const t = talkThing(id);
  const kind = o?.kind ?? t?.kind;
  if (ch.verb === "eat" || ch.verb === "drink") return kind === "food" || kind === "drink";
  if (ch.verb === "guess") return kind === "animal";
  if (ch.verb === "play") return Boolean(SPORT_GEAR[id]) || kind === "instrument" || kind === "sports" || id === "soccer" || id === "basketball";
  if (ch.verb === "ride") return Boolean(o?.uses.includes("ride"));
  return false;
}

function wantWhat(ctx: Ctx, p: Parsed): Reply {
  const who = I(ctx);
  const ch = ctx.challenge;
  if (ctx.creature) {
    const eats = ctx.creature.eats ?? [];
    return reply([p.aspect === "eat" && eats.length ? `I want to eat ${generic(eats[0])}!` : "I want to play!"], { relevant: true, emotion: "happy" });
  }
  if (p.aspect === "go") {
    return reply([ctx.npc.wantGo ? `${cap(who.I)} want to go to ${ctx.npc.wantGo}!` : `${cap(who.I)} want to stay here.`], { relevant: true, emotion: "happy", facts: ["go"] });
  }
  if (!ch || ctx.done) return reply([ctx.done ? `Nothing! ${cap(who.I)}'m happy now. Thank you!`.replace("We'm", "We're") : `Hmm... nothing! ${feelingLine(ctx.feeling, who)}`], { social: true, emotion: "happy" });
  const s = subjectOf(ctx);
  const aspect = p.aspect ?? "thing";
  const cat = p.categories.find((c) => c !== "food" && c !== "drink");
  if (cat && s.kind === "one") {
    if (isA(s.o, cat)) {
      if (ch.type === "investigation" || ch.type === "mystery") return reply(["That's a secret! Ask me questions."], { relevant: true, emotion: "laugh", facts: ["category"] });
      return reply([ch.want.line], { relevant: true, emotion: "think", facts: ch.want.facts});
    }
    return reply([`Not ${cat === "vegetable" ? "vegetables" : cat}. ${ch.want.line}`], { relevant: true, emotion: "no", facts: ch.want.facts});
  }
  if (ch.want.aspects.includes(aspect) || aspect === "thing") {
    return reply([ch.want.line], { relevant: true, emotion: "think", facts: ch.want.facts});
  }
  const not: Record<string, string> = { eat: "not hungry", drink: "not thirsty", ride: "", play: "", do: "" };
  const prefix = not[aspect] ? `${cap(who.I)}'m ${not[aspect]}. `.replace("We'm", "We're") : "";
  return reply([`${prefix}${ch.want.line}`], { relevant: true, emotion: "think", facts: ch.want.facts});
}

function wantYn(ctx: Ctx, p: Parsed): Reply {
  const who = I(ctx);
  const ch = ctx.challenge;
  const answer = p.answer;
  if (ctx.creature) {
    if (answer?.kind === "object" && (ctx.creature.eats ?? []).includes(answer.id)) {
      return reply([`I like ${generic(answer.id)}!`], { social: true, emotion: "happy" });
    }
    return reply(["Hmm, no thanks!"], { social: true, emotion: "no" });
  }
  if (!ch || ctx.done) {
    const id = answer?.kind === "object" ? answer.id : answer?.kind === "activity" ? answer.thing : answer?.word;
    return reply([id && npcLikes(ctx.npc, id) ? `I like ${generic(id)}!` : "No, thank you."], { social: true, emotion: "happy" });
  }
  if (ch.type === "mystery" && answer) {
    return reply(["Ha ha! No. I'm thinking of an animal. Ask me about it!"], { relevant: true, emotion: "laugh" });
  }
  if (p.verb) {
    const yes = p.verb === ch.verb;
    return reply([yes ? `Yes, ${who.I} ${who.do}!` : `No, ${who.I} ${who.dont}. ${ch.want.line}`], { relevant: true, emotion: yes ? "yes" : "no", facts: ["want"] });
  }
  return reply([ch.want.line], { relevant: true, emotion: "think", facts: ch.want.facts });
}

function canYou(ctx: Ctx, p: Parsed): Reply {
  const who = I(ctx);
  if (ctx.creature) {
    const verb = p.verb as Ability | undefined;
    if (!verb) return reply(["Can I what?"], { understood: false, emotion: "think" });
    const v = canDo(ctx.creature, verb);
    const line = v === true ? "Yes, I can!" : v === "some" ? "Yes, a little!" : "No, I can't.";
    return reply([line], { relevant: true, emotion: v ? "excited" : "sad", facts: [`can:${verb}`], demonstrate: { ability: verb, can: v } });
  }
  const verb = p.verb;
  if (!verb) return reply(["Can I what?"], { understood: false, emotion: "think" });
  const r = p.objects[0];
  let thing = r ? (r.type === "object" ? r.id : r.word) : p.sport;
  if (verb === "cycle") thing = "bicycle";
  const v = verb === "cycle" ? "ride" : verb === "skate" && !thing ? "skate" : verb;
  const ans = npcCan(ctx.npc, v, thing);
  const rel = ctx.challenge?.verb === "ride" && v === "ride" || ctx.challenge?.verb === "play" && v === "play";
  if (ans === true) return reply([`Yes, ${who.I} can!`], { relevant: true, emotion: "yes", facts: rel ? [`can:${v}:${thing ?? ""}`] : []});
  if (ans === false) {
    const why = v === "fly" ? ` ${who.I === "we" ? "We're" : "I'm"} not a bird!` : v === "drive" && ctx.npc.age === "child" ? ` ${who.I === "we" ? "We're" : "I'm"} a kid!` : "";
    return reply([`No, ${who.I} can't.${why}`], { relevant: true, emotion: "no", facts: rel ? [`can:${v}:${thing ?? ""}`] : []});
  }
  return reply([`Hmm... a little!`], { relevant: true, emotion: "think" });
}

function canIt(ctx: Ctx, p: Parsed, s: Subject): Reply {
  const verb = p.verb as Ability | undefined;
  if (!verb) return reply(["Can it what?"], { understood: false, emotion: "think" });
  if (p.named) {
    const t = p.named.type === "object" ? obj(p.named.id) : talkThing(p.named.word);
    const v = t ? abilityOf(t, verb) : undefined;
    const name = refShort(p.named).replace(/^(A|An|Some) /, (m) => m);
    if (v === undefined) return reply(["Hmm, I'm not sure!"], { social: true, emotion: "think" });
    return reply([`${name}? ${v === true ? "Yes, it can." : v === "some" ? "Yes, a little." : "No, it can't."}`], { social: true, emotion: "think" });
  }
  if (ctx.creature) return canYou(ctx, p);
  if (s.kind === "none") return notAbout(ctx);
  const v = over(s, (o) => canDo(o, verb));
  if (v === undefined) return notAbout(ctx);
  if (v === "mixed") return reply(["Hmm... maybe! Many answers are OK."], { relevant: true, emotion: "think", facts: [`can:${verb}`]});
  const line = v === true ? "Yes, it can." : v === "some" ? "Yes, a little." : "No, it can't.";
  return reply([line], { relevant: true, emotion: v ? "yes" : "no", facts: [`can:${verb}`]});
}

function isIt(ctx: Ctx, p: Parsed, s: Subject): Reply {
  if (ctx.creature) {
    const o = ctx.creature;
    const a = p.adjectives[0];
    if (a) {
      const v = prop(o, a.prop);
      const yes = a.prop === "size" ? v === a.value : v === a.value;
      return reply([yes ? "Yes, I am!" : "No, I'm not."], { relevant: true, emotion: yes ? "yes" : "no" });
    }
    const c = p.colors[0];
    if (c) return reply([o.colors.includes(c) || o.anyColor ? "Yes, I am!" : "No, I'm not."], { relevant: true });
    const cat = p.categories[0];
    if (cat) return reply([isA(o, cat) ? "Yes, I am!" : "No, I'm not."], { relevant: true });
    return reply(["Hmm?"], { understood: false });
  }
  if (s.kind === "none") return notAbout(ctx);
  const be = (v: boolean | "some" | "mixed" | undefined, noun?: string) =>
    v === "mixed" ? "It can be! Many answers are OK." : v === true || v === "some" ? (noun ? `Yes, it is. It's ${noun}.` : "Yes, it is.") : v === undefined ? "Hmm, I'm not sure." : "No, it isn't.";
  // "Is it a fruit or a vegetable?"
  if (p.either && p.categories.length >= 2) {
    const trueOne = p.categories.find((c) => over(s, (o) => isA(o, c)) === true);
    return reply([trueOne ? `It's ${articleFor(trueOne)} ${trueOne}.` : "Neither!"], { relevant: true, emotion: "think", facts: ["category"]});
  }
  if (p.either && p.adjectives.length >= 2 && p.adjectives.every((a) => a.prop === "size")) {
    return answer(ctx, { ...p, intent: "what_size" });
  }
  const facts: string[] = [];
  const lines: string[] = [];
  let emotion: Emotion = "think";
  const cat = p.categories.find((c) => c !== "color");
  if (cat) {
    const v = over(s, (o) => isA(o, cat));
    lines.push(be(v));
    facts.push("category");
    emotion = v === true ? "yes" : v === false ? "no" : "think";
  } else if (p.colors.length) {
    const c = p.colors[0];
    const v = over(s, (o) => (o.anyColor ? "some" : o.colors.includes(c)));
    lines.push(s.kind === "one" && s.o.anyColor ? "It can be!" : be(v));
    facts.push("color");
    emotion = v === true ? "yes" : v === false ? "no" : "think";
  } else if (p.adjectives.length) {
    const a = p.adjectives[0];
    if (a.prop === "size") {
      const v = over(s, (o) => o.size === a.value);
      let line = be(v);
      if (v === false && s.kind === "one") line = s.o.size === "medium" ? `No, it isn't. It isn't big. It isn't small.` : `No, it isn't. It's ${s.o.size}.`;
      lines.push(line);
      facts.push("size");
      emotion = v === true ? "yes" : v === false ? "no" : "think";
    } else if (a.prop === "cute") {
      lines.push("I think so!");
    } else {
      const v = over(s, (o) => {
        const x = prop(o, a.prop);
        return x === undefined ? undefined : x === a.value;
      });
      lines.push(be(v));
      facts.push(a.prop);
      emotion = v === true ? "yes" : v === false ? "no" : "think";
    }
  } else return reply(["Is it what?"], { understood: false, emotion: "think" });
  return reply(lines, { relevant: true, emotion, facts});
}

function hasIt(ctx: Ctx, p: Parsed, s: Subject): Reply {
  const part = p.part;
  if (!part) return reply(["Does it have what?"], { understood: false, emotion: "think" });
  if (p.named) {
    const o = p.named.type === "object" ? obj(p.named.id) : null;
    if (!o) return reply(["Hmm, I'm not sure!"], { social: true });
    const yes = hasPart(o, part, p.number);
    return reply([yes ? "Yes, it does." : "No, it doesn't."], { social: true, emotion: "think" });
  }
  if (s.kind === "none") return notAbout(ctx);
  const v = over(s, (o) => hasPart(o, part, p.number));
  const you = Boolean(ctx.creature);
  const line = v === "mixed" ? "It can! Many answers are OK." : v ? (you ? "Yes, I do!" : "Yes, it does.") : you ? "No, I don't." : "No, it doesn't.";
  return reply([line], { relevant: true, emotion: v === true ? "yes" : v === false ? "no" : "think", facts: [`has:${part}`]});
}

function howMany(ctx: Ctx, p: Parsed, s: Subject): Reply {
  const part = p.part ?? (p.text.match(/how many (\w+)/)?.[1] ?? "");
  const target = p.named ? (p.named.type === "object" ? obj(p.named.id) : null) : s.kind === "one" ? s.o : null;
  if (!target) {
    if (s.kind === "set") return reply(["It can be different! Many answers are OK."], { relevant: true, emotion: "think" });
    return notAbout(ctx);
  }
  const n = countOf(target, part);
  if (n === undefined) return reply(["Hmm, I don't know!"], { relevant: true, emotion: "think" });
  const word = part === "tail" ? "tails" : part;
  const sub = ctx.creature ? "I have" : "It has";
  const line = n === 0 ? `${sub} no ${word}!` : `${sub} ${NUM_WORDS[n] ?? n} ${n === 1 ? word.replace(/s$/, "") : word}.`;
  return reply([line], { relevant: !p.named, social: Boolean(p.named), emotion: "think", facts: p.named ? [] : [part === "legs" ? "legs" : `has:${part}`]});
}

function chatGuess(ctx: Ctx, p: Parsed): Reply {
  const answer = p.answer;
  if (!answer || answer.kind === "activity") return reply(["Hmm?"], { understood: false });
  if (ctx.creature) {
    const yes = answer.kind === "object" && ctx.creature.id === answer.id;
    return reply([`${yes ? "Yes" : "No"}! I'm ${aName(ctx.creature)}!`], { social: true, emotion: "laugh" });
  }
  if (ctx.challenge && !ctx.done) return reply(["What do you think it is?"], { relevant: true, emotion: "think" });
  const id = answer.kind === "object" ? answer.id : answer.word;
  return reply([`${cap(withArticle(id))}? ${npcLikes(ctx.npc, id) ? "I like it!" : "Hmm."}`], { social: true, emotion: "think" });
}

function statement(ctx: Ctx, p: Parsed): Reply {
  const t = p.text;
  if (/^i (?:like|love)\b/.test(t)) {
    const r = p.objects[0];
    const id = r ? (r.type === "object" ? r.id : r.word) : p.sport ?? p.colors[0] ?? p.subject;
    if (id && npcLikes(ctx.npc, id)) return reply(["Me too!"], { social: true, emotion: "excited" });
    return reply(["Oh, nice!"], { social: true, emotion: "happy" });
  }
  if (/^i am\b/.test(t)) {
    if (p.feeling && p.feeling === ctx.feeling) return reply(["Me too!"], { social: true, emotion: "laugh" });
    if (p.feeling) return reply([p.feeling === "hungry" || p.feeling === "tired" || p.feeling === "sad" ? "Oh no!" : "Oh, really?"], { social: true, emotion: "surprised" });
    return reply(["Nice to meet you!"], { social: true, emotion: "happy" });
  }
  if (/^i can\b/.test(t)) return reply(["Wow! Great!"], { social: true, emotion: "excited" });
  if (/^i have\b/.test(t)) return reply(["Really? Nice!"], { social: true, emotion: "happy" });
  return reply(["Oh, really?"], { social: true, emotion: "surprised" });
}

// ---------------------------------------------------------------------------
// Openings
// ---------------------------------------------------------------------------

export function openingLines(ctx: Ctx, returning: boolean): string[] {
  if (ctx.creature) return [`Hi! I'm ${aName(ctx.creature)}!`];
  const ch = ctx.challenge;
  if (!ch) return [ctx.npc.chat[0] ?? "Hello!"];
  if (ctx.done) return [ctx.npc.chat[ctx.turn % ctx.npc.chat.length] ?? "Thank you!"];
  return returning ? ch.revisit : ch.opening;
}

/**
 * One conversation's lasting record and the rules that score it.
 *
 * Scoring follows the plan's priorities:
 * - solving earns the same points however you got there;
 * - English earns points only for new, understood, useful questions (repeats,
 *   noise and filibustering earn nothing; a capped amount overall);
 * - discovery counts facts learned by asking, never facts given away by a
 *   wrong drawing, so guessing can't harvest clues;
 * - efficiency drops only for drawings the resident turned down, never for
 *   time, microphone trouble or recognition failures.
 */
import { NON_DISCOVERY_FACTS, SCORING } from "../game/config.ts";
import type { NpcDef } from "../data/npcs.ts";
import { judge, openingLines, respond, type Ctx, type Drawn, type Reply, type Verdict } from "./engine.ts";
import { parse, type Parsed } from "./nlu.ts";
import type { ObjectDef } from "../data/objects.ts";

export type Via = "voice" | "typed" | "hint";

export interface HistoryItem {
  who: "npc" | "player" | "drawing" | "system";
  text: string;
  via?: Via;
  label?: string;
  objectId?: string;
  accepted?: boolean;
  /** Small PNG data URL of the student's drawing. */
  thumb?: string;
  t: number;
}

export interface Points {
  solution: number;
  communication: number;
  discovery: number;
  efficiency: number;
}

export interface EncounterRecord {
  /** NPC id, or "creature:<uid>" for a created animal. */
  id: string;
  status: "new" | "active" | "done";
  unlocked: boolean;
  facts: string[];
  feedbackFacts: string[];
  asked: string[];
  socialAsked: string[];
  wrong: number;
  history: HistoryItem[];
  points: Points;
  accepted?: string;
  feeling: string;
  turn: number;
  /** Parse keys of fully revealed hint sentences. */
  hintKeys: string[];
}

export function newRecord(id: string, feeling: string): EncounterRecord {
  return {
    id, status: "new", unlocked: false, facts: [], feedbackFacts: [], asked: [], socialAsked: [], wrong: 0, history: [],
    points: { solution: 0, communication: 0, discovery: 0, efficiency: 0 }, feeling, turn: 0, hintKeys: []
  };
}

export function total(p: Points): number {
  return p.solution + p.communication + p.discovery + p.efficiency;
}

export function ctxFor(rec: EncounterRecord, npc: NpcDef, creature?: ObjectDef): Ctx {
  const last: string[] = [];
  for (let i = rec.history.length - 1; i >= 0; i--) {
    const h = rec.history[i];
    if (h.who === "npc") last.unshift(h.text);
    else if (last.length) break;
  }
  return { npc, challenge: creature ? null : npc.challenge ?? null, creature, done: rec.status === "done", feeling: rec.feeling, last, turn: rec.turn };
}

/** Is the drawing canvas open? */
export function canvasOpen(rec: EncounterRecord, npc: NpcDef, creature?: ObjectDef): boolean {
  if (creature || !npc.challenge || rec.status === "done") return true;
  return !npc.challenge.requiresExchange || rec.unlocked;
}

export function begin(rec: EncounterRecord, npc: NpcDef, creature?: ObjectDef): string[] {
  const returning = rec.status !== "new";
  if (rec.status === "new") rec.status = creature || !npc.challenge ? "done" : "active";
  const lines = openingLines(ctxFor(rec, npc, creature), returning);
  for (const text of lines) rec.history.push({ who: "npc", text, t: Date.now() });
  return lines;
}

export interface TurnResult {
  parsed: Parsed;
  reply: Reply;
  /** Points earned by this turn (already added to the record). */
  gained: Partial<Points>;
  /** The canvas opened on this turn. */
  opened: boolean;
}

function isChat(npc: NpcDef, creature?: ObjectDef): boolean {
  return Boolean(creature) || !npc.challenge;
}

export function say(rec: EncounterRecord, npc: NpcDef, parsed: Parsed, via: Via, creature?: ObjectDef): TurnResult {
  const ctx = ctxFor(rec, npc, creature);
  const reply = respond(ctx, parsed);
  rec.turn++;
  rec.history.push({ who: "player", text: parsed.raw, via, t: Date.now() });
  for (const text of reply.lines) rec.history.push({ who: "npc", text, t: Date.now() });

  const gained: Partial<Points> = {};
  const chat = isChat(npc, creature) || rec.status === "done";
  const commCap = chat ? SCORING.chatCap : SCORING.weights.communication;
  let comm = 0;
  if (reply.understood && parsed.intent !== "unknown") {
    if (reply.social && !reply.relevant) {
      if (!rec.socialAsked.includes(parsed.intent)) {
        rec.socialAsked.push(parsed.intent);
        comm = SCORING.social;
      }
    } else if (!rec.asked.includes(parsed.key)) {
      const hinted = via === "hint" || rec.hintKeys.includes(parsed.key);
      comm = SCORING.perQuestion[parsed.form] * (hinted ? SCORING.hintFactor : 1);
      if (via === "hint") comm = 0;
    }
    if (!rec.asked.includes(parsed.key)) rec.asked.push(parsed.key);
  }
  comm = Math.max(0, Math.min(comm, commCap - rec.points.communication));
  if (comm) {
    rec.points.communication += comm;
    gained.communication = comm;
  }

  if (!chat) {
    let disc = 0;
    for (const f of reply.facts) {
      if (NON_DISCOVERY_FACTS.has(f) || f.startsWith("not:") || rec.facts.includes(f)) continue;
      rec.facts.push(f);
      if (!rec.feedbackFacts.includes(f)) disc += SCORING.perFact;
    }
    // Tapping a hint sentence (not speaking it) finds things out, but earns less.
    if (via === "hint") disc *= 0.5;
    disc = Math.max(0, Math.min(disc, SCORING.weights.discovery - rec.points.discovery));
    if (disc) {
      rec.points.discovery += disc;
      gained.discovery = disc;
    }
  }

  let opened = false;
  if (reply.unlock && !rec.unlocked) {
    rec.unlocked = true;
    opened = npc.challenge?.requiresExchange === true && rec.status === "active";
  }
  return { parsed, reply, gained, opened };
}

export interface DrawResult {
  verdict: Verdict;
  gained: Partial<Points>;
  solved: boolean;
}

export function draw(rec: EncounterRecord, npc: NpcDef, drawn: Drawn, thumb: string | undefined, creature?: ObjectDef): DrawResult {
  const ctx = ctxFor(rec, npc, creature);
  const verdict = judge(ctx, drawn);
  rec.turn++;
  rec.history.push({ who: "drawing", text: drawn.o ? drawn.o.name : drawn.label, label: drawn.label, objectId: drawn.o?.id, accepted: verdict.accept, thumb, t: Date.now() });
  for (const text of verdict.lines) rec.history.push({ who: "npc", text, t: Date.now() });
  const gained: Partial<Points> = {};
  const solving = rec.status === "active" && Boolean(npc.challenge) && !creature;
  if (!solving) return { verdict, gained, solved: false };
  for (const f of verdict.facts) if (!rec.facts.includes(f) && !rec.feedbackFacts.includes(f)) rec.feedbackFacts.push(f);
  if (verdict.accept) {
    rec.status = "done";
    rec.accepted = drawn.o?.id;
    rec.feeling = "happy";
    rec.unlocked = true;
    gained.solution = SCORING.weights.solution;
    gained.efficiency = Math.max(0, SCORING.weights.efficiency - rec.wrong * SCORING.wrongPenalty);
    rec.points.solution = gained.solution;
    rec.points.efficiency = gained.efficiency;
    return { verdict, gained, solved: true };
  }
  rec.wrong++;
  return { verdict, gained, solved: false };
}

/** Record a fully revealed hint sentence, so asking it is "hint-assisted". */
export function noteHint(rec: EncounterRecord, sentence: string): void {
  const key = parse(sentence).key;
  if (!rec.hintKeys.includes(key)) rec.hintKeys.push(key);
}

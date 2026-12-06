/** Chat history and the legacy game flow. Three Hint Quiz owns its progress and scoring in quiz.ts. */
import { NON_DISCOVERY_FACTS, SCORING } from "../game/config.ts";
import type { NpcDef } from "../data/npcs.ts";
import type { ObjectDef } from "../data/objects.ts";
import { classifyTurn, evaluateAnswer, openingLines, proposalReply, respond, type Ctx, type Reply } from "./engine.ts";
import { parse, type Parsed } from "./nlu.ts";

export type Via = "voice" | "typed" | "hint";

export interface HistoryItem {
  who: "npc" | "player" | "system" | "legacy";
  text: string;
  via?: Via;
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
  facts: string[];
  feedbackFacts: string[];
  asked: string[];
  socialAsked: string[];
  wrong: number;
  history: HistoryItem[];
  points: Points;
  /** Communication points already earned by proposals. Older saves omit it. */
  guessCommunication?: number;
  accepted?: string;
  feeling: string;
  turn: number;
  /** Parse keys of fully revealed hint sentences. */
  hintKeys: string[];
}

export function newRecord(id: string, feeling: string): EncounterRecord {
  return {
    id, status: "new", facts: [], feedbackFacts: [], asked: [], socialAsked: [], wrong: 0, history: [],
    points: { solution: 0, communication: 0, discovery: 0, efficiency: 0 },
    guessCommunication: 0, feeling, turn: 0, hintKeys: []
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
  gained: Partial<Points>;
  understood: boolean;
  kind: "question" | "proposal" | "social" | "unknown";
  correct?: boolean;
  acceptedObjectId?: string;
  solved: boolean;
}

export function say(rec: EncounterRecord, npc: NpcDef, parsed: Parsed, via: Via, creature?: ObjectDef): TurnResult {
  const ctx = ctxFor(rec, npc, creature);
  const turn = classifyTurn(parsed, ctx);
  const proposal = turn.kind === "proposal";
  const verdict = proposal && via !== "hint" ? evaluateAnswer(ctx, turn.answer) : undefined;
  const reply = verdict
    ? proposalReply(ctx, parsed, verdict)
    : proposal
      ? { lines: ["What do you think it is?"], emotion: "think", facts: [], relevant: true, social: false, understood: true } satisfies Reply
      : respond(ctx, parsed);

  if (rec.status === "new" && ctx.challenge) rec.status = "active";
  rec.turn++;
  rec.history.push({ who: "player", text: parsed.raw, via, t: Date.now() });
  for (const text of reply.lines) rec.history.push({ who: "npc", text, t: Date.now() });

  const gained: Partial<Points> = {};
  const chat = !ctx.challenge || ctx.done;
  if (reply.understood && turn.kind !== "unknown") {
    // A tapped proposal cannot reserve credit for an answer the student could give later.
    if (!proposal || verdict) scoreCommunication(rec, parsed, via, turn.kind, chat, gained);
    if (!chat && turn.kind === "question") scoreDiscovery(rec, reply.facts, via, gained);
  }

  const result: TurnResult = { parsed, reply, gained, understood: reply.understood, kind: turn.kind, solved: false };
  if (verdict?.accept && verdict.objectId) {
    complete(rec, verdict.objectId, gained);
    return { ...result, correct: true, acceptedObjectId: verdict.objectId, solved: true };
  }
  if (verdict) {
    for (const fact of verdict.facts) {
      if (!rec.feedbackFacts.includes(fact)) rec.feedbackFacts.push(fact);
    }
    if (verdict.reason !== "unsupported" && verdict.reason !== "unknown") {
      rec.wrong++;
      result.correct = false;
    }
  }
  return result;
}

function scoreCommunication(rec: EncounterRecord, parsed: Parsed, via: Via, kind: TurnResult["kind"], chat: boolean, gained: Partial<Points>): void {
  if (rec.asked.includes(parsed.key)) return;
  rec.asked.push(parsed.key);
  if (via === "hint") return;

  let comm: number;
  if (kind === "social") {
    if (rec.socialAsked.includes(parsed.intent)) return;
    rec.socialAsked.push(parsed.intent);
    comm = SCORING.social;
  } else {
    const hinted = rec.hintKeys.includes(parsed.key);
    comm = SCORING.perQuestion[parsed.form] * (hinted ? SCORING.hintFactor : 1);
  }
  const cap = chat ? SCORING.chatCap : SCORING.weights.communication;
  comm = Math.min(comm, cap - rec.points.communication);
  if (kind === "proposal") comm = Math.min(comm, SCORING.guessCommCap - (rec.guessCommunication ?? 0));
  if (comm <= 0) return;
  rec.points.communication += comm;
  gained.communication = comm;
  if (kind === "proposal") rec.guessCommunication = (rec.guessCommunication ?? 0) + comm;
}

function scoreDiscovery(rec: EncounterRecord, facts: string[], via: Via, gained: Partial<Points>): void {
  let disc = 0;
  for (const f of facts) {
    if (NON_DISCOVERY_FACTS.has(f) || f.startsWith("not:") || rec.facts.includes(f)) continue;
    rec.facts.push(f);
    if (!rec.feedbackFacts.includes(f)) disc += SCORING.perFact;
  }
  // Hint taps still reveal facts, at half the discovery credit.
  if (via === "hint") disc *= 0.5;
  disc = Math.min(disc, SCORING.weights.discovery - rec.points.discovery);
  if (disc <= 0) return;
  rec.points.discovery += disc;
  gained.discovery = disc;
}

function complete(rec: EncounterRecord, id: string, gained: Partial<Points>): void {
  rec.status = "done";
  rec.accepted = id;
  rec.feeling = "happy";
  gained.solution = rec.points.solution = SCORING.weights.solution;
  gained.efficiency = rec.points.efficiency = Math.max(0, SCORING.weights.efficiency - rec.wrong * SCORING.wrongPenalty);
}


/** Record a fully revealed hint sentence, so asking it is hint-assisted. */
export function noteHint(rec: EncounterRecord, sentence: string): void {
  const key = parse(sentence).key;
  if (!rec.hintKeys.includes(key)) rec.hintKeys.push(key);
}

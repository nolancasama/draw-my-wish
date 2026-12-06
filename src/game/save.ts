/**
 * Progress in localStorage. Every access is guarded: a blocked or full store
 * (private window, school policy) just means the game doesn't remember.
 */
import { newRecord, total, type EncounterRecord, type HistoryItem } from "../conversation/encounter.ts";
import { assignMysteries, getMystery, newQuizState, type QuizState } from "../conversation/quiz.ts";
import { TUTORIAL } from "../data/mysteries.ts";
import { NPCS } from "../data/npcs.ts";
import { maybeObj } from "../data/objects.ts";

export interface Settings {
  slow: boolean;
  sound: boolean;
  typeOnly: boolean;
}

interface Progress {
  records: Record<string, EncounterRecord>;
  score: number;
  /** The object each resident accepted (their lasting scene). */
  accepted: Record<string, string>;
  pondAnimals: { id: string; x: number; z: number }[];
  partyDone: boolean;
  settings: Settings;
}

export interface SaveData extends Progress {
  v: 3;
  seed: number;
  /** Older completions have an accepted object and points without a quiz assignment. */
  assignments: Record<string, string>;
  quizzes: Record<string, QuizState>;
  earnedPoints: Record<string, number>;
  /** The practice quiz is kept until it is finished or skipped. */
  tutorial: { done: boolean; step?: number; quiz?: QuizState };
}

const KEY = "draw-my-wish.save.v1";
const residents = new Map(NPCS.map((npc) => [npc.id, npc]));

function fields(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function finiteNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function readHistory(value: unknown, legacy: boolean): HistoryItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): HistoryItem[] => {
    const { who, text, t, via } = fields(item);
    if (typeof text !== "string") return [];
    if (legacy && who === "drawing") return [{ who: "legacy", text: `(drawing) ${text}`, t: finiteNumber(t) }];
    if (who !== "npc" && who !== "player" && who !== "system" && who !== "legacy") return [];
    return [{ who, text, t: finiteNumber(t), via: via === "typed" || via === "voice" || via === "hint" ? via : undefined }];
  });
}

/** Read persisted fields explicitly so obsolete fields never enter runtime state. */
function readProgress(data: Record<string, unknown>, legacy: boolean): Progress {
  const records = Object.fromEntries(Object.entries(fields(data.records)).flatMap(([id, value]): [string, EncounterRecord][] => {
    const npc = residents.get(id);
    if (!npc && !id.startsWith("creature:")) return [];
    const r = fields(value);
    const points = fields(r.points);
    const record = newRecord(id, typeof r.feeling === "string" ? r.feeling : npc?.feeling ?? "happy");
    record.status = r.status === "active" || r.status === "done" ? r.status : "new";
    record.history = readHistory(r.history, legacy);
    for (const key of ["facts", "feedbackFacts", "asked", "socialAsked", "hintKeys"] as const) record[key] = strings(r[key]);
    for (const key of ["solution", "communication", "discovery", "efficiency"] as const) record.points[key] = finiteNumber(points[key]);
    record.turn = finiteNumber(r.turn);
    record.wrong = finiteNumber(r.wrong);
    record.guessCommunication = finiteNumber(r.guessCommunication);
    if (typeof r.accepted === "string") record.accepted = r.accepted;
    return [[id, record]];
  }));
  const accepted = Object.fromEntries(Object.entries(fields(data.accepted)).filter(([id, objectId]) =>
    residents.get(id)?.challenge && typeof objectId === "string" && maybeObj(objectId))) as Progress["accepted"];
  for (const npc of NPCS) {
    if (!npc.challenge) continue;
    const record = records[npc.id];
    if (record?.status === "done" && record.accepted && maybeObj(record.accepted)) accepted[npc.id] ??= record.accepted;
    if (accepted[npc.id]) {
      const completed = records[npc.id] ??= newRecord(npc.id, "happy");
      completed.status = "done";
      completed.accepted = accepted[npc.id];
    }
  }
  const pondAnimals = Array.isArray(data.pondAnimals) ? data.pondAnimals.flatMap((item) => {
    const { id, x, z } = fields(item);
    return typeof id === "string" && maybeObj(id)?.kind === "animal" &&
      typeof x === "number" && Number.isFinite(x) && typeof z === "number" && Number.isFinite(z) ? [{ id, x, z }] : [];
  }) : [];
  const settings = fields(data.settings);
  return {
    records, accepted, pondAnimals,
    score: finiteNumber(data.score), partyDone: data.partyDone === true,
    settings: { slow: settings.slow === true, sound: settings.sound !== false, typeOnly: settings.typeOnly === true }
  };
}

function newSeed(): number {
  return Math.floor(Math.random() * 2 ** 32);
}

function completedResidents(progress: Progress): Record<string, string> {
  const done = { ...progress.accepted };
  for (const npc of NPCS) {
    if (npc.challenge && progress.records[npc.id]?.status === "done") done[npc.id] ??= "";
  }
  return done;
}

function hasEncountered(progress: Progress): boolean {
  return NPCS.some(({ id }) => {
    const record = progress.records[id];
    return !!record && (record.status !== "new" || record.history.length > 0 || record.turn > 0);
  }) || Object.keys(progress.accepted).length > 0;
}

function readQuiz(value: unknown, mysteryId: string): QuizState {
  const quiz = fields(value);
  if (quiz.mysteryId !== mysteryId) return newQuizState(mysteryId);
  const revealed = quiz.revealed === 2 || quiz.revealed === 3 ? quiz.revealed : 1;
  const wrong = [...new Set(strings(quiz.wrong))];
  if (quiz.status !== "done") return { mysteryId, revealed, wrong, status: "open" };
  const state: QuizState = { mysteryId, revealed, wrong, status: "done" };
  if (typeof quiz.points === "number" && Number.isFinite(quiz.points)) state.points = quiz.points;
  return state;
}

function quizProgress(
  progress: Progress,
  seed: number,
  savedAssignments: Record<string, unknown> = {},
  savedQuizzes: Record<string, unknown> = {},
  savedPoints: Record<string, unknown> = {}
): Pick<SaveData, "assignments" | "quizzes" | "earnedPoints"> {
  const assignments: SaveData["assignments"] = {};
  const quizzes: SaveData["quizzes"] = {};
  const earnedPoints: SaveData["earnedPoints"] = {};
  const done = completedResidents(progress);
  const reserved = { ...done };
  const used = new Set(Object.values(done));

  for (const [id, assignment] of Object.entries(savedAssignments)) {
    const mystery = typeof assignment === "string" ? getMystery(assignment) : undefined;
    if (!residents.get(id)?.challenge || mystery?.npc !== id) continue;
    const quiz = readQuiz(savedQuizzes[id], mystery.id);
    const answers = [mystery.answer, ...(mystery.alsoAccept ?? [])];
    if (Object.hasOwn(done, id)) {
      if (quiz.status !== "done" || !answers.includes(done[id])) continue;
    } else {
      if (quiz.status !== "open" || answers.some((answer) => used.has(answer))) continue;
      reserved[id] = mystery.answer;
      for (const answer of answers) {
        used.add(answer);
        // Reserve alternatives without telling the assigner that another resident finished.
        reserved[`answer:${answer}`] = answer;
      }
    }
    assignments[id] = mystery.id;
    quizzes[id] = quiz;
  }

  for (const [id, mysteryId] of Object.entries(assignMysteries(seed, reserved))) {
    assignments[id] = mysteryId;
    quizzes[id] = newQuizState(mysteryId);
  }
  for (const id of Object.keys(done)) {
    const points = savedPoints[id];
    const record = progress.records[id];
    earnedPoints[id] = typeof points === "number" && Number.isFinite(points)
      ? points : quizzes[id]?.points ?? (record ? total(record.points) : 0);
  }
  return { assignments, quizzes, earnedPoints };
}

function migrate(progress: Progress, seed = newSeed()): SaveData {
  return { v: 3, ...progress, seed, ...quizProgress(progress, seed), tutorial: { done: hasEncountered(progress) } };
}

export function createSave(seed = newSeed(), overrides: readonly string[] = []): SaveData {
  const progress: Progress = {
    records: {}, score: 0, accepted: {}, pondAnimals: [], partyDone: false,
    settings: { slow: false, sound: true, typeOnly: false }
  };
  const assignments: SaveData["assignments"] = {};
  for (const override of overrides) {
    const [id, mysteryId] = override.split(":");
    const mystery = getMystery(mysteryId);
    if (residents.get(id)?.challenge && mystery?.npc === id) assignments[id] = mystery.id;
  }
  return { v: 3, ...progress, seed, ...quizProgress(progress, seed, assignments), tutorial: { done: false } };
}

function readV3(data: Record<string, unknown>, progress: Progress): SaveData {
  const seed = typeof data.seed === "number" && Number.isSafeInteger(data.seed) ? data.seed : newSeed();
  const { done, step, quiz } = fields(data.tutorial);
  const tutorial: SaveData["tutorial"] = { done: done === true };
  if (typeof step === "number" && Number.isSafeInteger(step) && step >= 0) tutorial.step = step;
  if (!tutorial.done && quiz) tutorial.quiz = readQuiz(quiz, TUTORIAL.id);
  return {
    v: 3, ...progress, seed,
    ...quizProgress(progress, seed, fields(data.assignments), fields(data.quizzes), fields(data.earnedPoints)),
    tutorial
  };
}

export function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = fields(JSON.parse(raw));
    if (data.v === 1 || data.v === 2) return migrate(readProgress(data, data.v === 1));
    return data.v === 3 ? readV3(data, readProgress(data, false)) : null;
  } catch {
    return null;
  }
}

export function writeSave(d: SaveData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    /* storage unavailable: play on without saving */
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

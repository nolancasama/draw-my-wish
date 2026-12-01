/**
 * Progress in localStorage. Every access is guarded: a blocked or full store
 * (private window, school policy) just means the game doesn't remember.
 */
import { newRecord, type EncounterRecord, type HistoryItem } from "../conversation/encounter.ts";
import { NPCS } from "../data/npcs.ts";
import { maybeObj } from "../data/objects.ts";

export interface Settings {
  slow: boolean;
  sound: boolean;
  typeOnly: boolean;
}

export interface SaveData {
  v: 2;
  records: Record<string, EncounterRecord>;
  score: number;
  /** The object each resident accepted (their lasting scene). */
  accepted: Record<string, string>;
  pondAnimals: { id: string; x: number; z: number }[];
  partyDone: boolean;
  settings: Settings;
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
function readSave(data: Record<string, unknown>, legacy: boolean): SaveData {
  const records = Object.entries(fields(data.records)).flatMap(([id, value]): [string, EncounterRecord][] => {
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
  });
  const accepted = Object.fromEntries(Object.entries(fields(data.accepted)).filter(([id, objectId]) =>
    residents.get(id)?.challenge && typeof objectId === "string" && maybeObj(objectId))) as SaveData["accepted"];
  const pondAnimals = Array.isArray(data.pondAnimals) ? data.pondAnimals.flatMap((item) => {
    const { id, x, z } = fields(item);
    return typeof id === "string" && maybeObj(id)?.kind === "animal" &&
      typeof x === "number" && Number.isFinite(x) && typeof z === "number" && Number.isFinite(z) ? [{ id, x, z }] : [];
  }) : [];
  const settings = fields(data.settings);
  return {
    v: 2, records: Object.fromEntries(records), accepted, pondAnimals,
    score: finiteNumber(data.score), partyDone: data.partyDone === true,
    settings: { slow: settings.slow === true, sound: settings.sound !== false, typeOnly: settings.typeOnly === true }
  };
}

/** Preserve progress and convert old drawing history to plain text. */
function migrate(v1: Record<string, unknown>): SaveData {
  return readSave(v1, true);
}

export function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = fields(JSON.parse(raw));
    if (data.v === 1) return migrate(data);
    return data.v === 2 ? readSave(data, false) : null;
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

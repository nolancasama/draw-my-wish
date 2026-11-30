/**
 * Progress in localStorage. Every access is guarded: a blocked or full store
 * (private window, school policy) just means the game doesn't remember.
 */
import type { EncounterRecord } from "../conversation/encounter.ts";
import type { Area } from "../data/npcs.ts";

export interface Settings {
  slow: boolean;
  sound: boolean;
  typeOnly: boolean;
}

export interface SaveData {
  v: 1;
  records: Record<string, EncounterRecord>;
  score: number;
  /** The object each resident accepted (their lasting scene). */
  accepted: Record<string, string>;
  leftovers: { id: string; x: number; z: number; area: Area }[];
  pondAnimals: { id: string; x: number; z: number }[];
  partyDone: boolean;
  settings: Settings;
}

const KEY = "draw-my-wish.save.v1";

export function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as SaveData;
    return d && d.v === 1 ? d : null;
  } catch {
    return null;
  }
}

export function writeSave(d: SaveData): void {
  try {
    // Keep the store small: only the latest drawings keep their pictures.
    const copy: SaveData = JSON.parse(JSON.stringify(d));
    let thumbs = 0;
    for (const r of Object.values(copy.records).reverse()) {
      for (let i = r.history.length - 1; i >= 0; i--) {
        if (r.history[i].thumb && ++thumbs > 40) delete r.history[i].thumb;
      }
    }
    localStorage.setItem(KEY, JSON.stringify(copy));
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

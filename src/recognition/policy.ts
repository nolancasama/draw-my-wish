/**
 * What did the student draw? Deliberately target-agnostic: this module never
 * sees the puzzle, so a drawing can't be nudged toward the expected answer.
 * The game judges the identity afterwards (conversation/challenge.ts).
 *
 * - "sure": one confident identity.
 * - "choose": a few likely identities, all taken from the model's own ranking,
 *   for the student to confirm ("Did you draw...?"). Never adds the answer.
 * - "unclear": too little ink, a plain shape/scribble, or nothing likely.
 *   A recognition failure, not a wrong answer: it costs nothing.
 */
import type { Recognition } from "./recognizer.ts";

/** Labels that mean "not a real object yet". */
export const SHAPE_LABELS: ReadonlySet<string> = new Set(["circle", "square", "triangle", "line", "squiggle", "zigzag"]);

export const ID_POLICY = {
  /** Below this much ink (canvas px) or box size, the drawing has not started. */
  minInk: 60,
  minSize: 26,
  /** A plain shape this likely makes the drawing unclear. */
  shapeP: 0.4,
  /**
   * Identified outright from this probability, when it leads the next real
   * object by at least `sureMargin`. Tuned on held-out Quick, Draw! drawings
   * (tools/sweep-policy.ts, 2026-11-30): library drawings are 60% sure,
   * 3.6% sure-but-wrong, 89% sure or offered in the chooser.
   */
  sureP: 0.8,
  sureMargin: 0.5,
  /** The chooser opens when the best real object reaches this probability. */
  chooseP: 0.12,
  /** Further options must reach this probability. */
  optionP: 0.04,
  maxOptions: 3
};

export interface Option {
  label: string;
  p: number;
}

export type Identity =
  | { kind: "sure"; label: string; p: number }
  | { kind: "choose"; options: Option[] }
  | { kind: "unclear"; reason: "empty" | "shape" | "unsure" };

/**
 * `canonical` maps labels that make the same thing to one identity (the game
 * makes juice from both "cup" and "mug"), so their probabilities add up.
 */
export function identify(rec: Recognition, canonical: (label: string) => string = (l) => l): Identity {
  if (rec.ink < ID_POLICY.minInk || rec.size < ID_POLICY.minSize) return { kind: "unclear", reason: "empty" };
  const merged = new Map<string, number>();
  for (const r of rec.ranked) {
    const key = SHAPE_LABELS.has(r.label) ? r.label : canonical(r.label);
    merged.set(key, (merged.get(key) ?? 0) + r.p);
  }
  const ranked = [...merged.entries()].map(([label, p]) => ({ label, p })).sort((a, b) => b.p - a.p);
  const top = ranked[0];
  if (top && SHAPE_LABELS.has(top.label) && top.p >= ID_POLICY.shapeP) return { kind: "unclear", reason: "shape" };
  const real = ranked.filter((r) => !SHAPE_LABELS.has(r.label));
  const best = real[0];
  if (!best || best.p < ID_POLICY.chooseP) return { kind: "unclear", reason: "unsure" };
  const second = real[1]?.p ?? 0;
  if (best.p >= ID_POLICY.sureP && best.p - second >= ID_POLICY.sureMargin) return { kind: "sure", label: best.label, p: best.p };
  const options = real.filter((r, i) => i === 0 || r.p >= ID_POLICY.optionP).slice(0, ID_POLICY.maxOptions);
  return { kind: "choose", options: options.map((o) => ({ label: o.label, p: o.p })) };
}

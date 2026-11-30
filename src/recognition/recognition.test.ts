/**
 * Genuine recognition on unseen children's-style drawings (held-out Quick,
 * Draw! data, sampled at a fixed stride, not picked). "Reachable" = identified
 * outright or offered in the "Did you draw...?" chooser.
 */
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { parseModel } from "./model.ts";
import { Recognizer } from "./recognizer.ts";
import { fromQD, type QDStroke } from "./strokes.ts";
import { identify, type Identity } from "./policy.ts";
import { OBJECTS, objectForLabel } from "../data/objects.ts";
import { NPCS } from "../data/npcs.ts";
import { check } from "../conversation/engine.ts";

const buf = fs.readFileSync(new URL("../../public/models/sketch-model.bin", import.meta.url));
const recognizer = new Recognizer(parseModel(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)));
const heldout = JSON.parse(fs.readFileSync(new URL("../../tests/fixtures/heldout.json", import.meta.url), "utf8")) as Record<string, QDStroke[][]>;
const canonical = (l: string) => objectForLabel(l)?.id ?? l;

function idOf(d: QDStroke[]): Identity {
  const strokes = fromQD(d).map((s) => s.map(([x, y]) => [20 + (x * 380) / 255, 20 + (y * 380) / 255] as [number, number]));
  return identify(recognizer.recognize(strokes), canonical);
}

function reachable(id: Identity, objectId: string): boolean {
  if (id.kind === "sure") return id.label === objectId;
  if (id.kind === "choose") return id.options.some((o) => o.label === objectId);
  return false;
}

function rate(label: string): number {
  const objectId = canonical(label);
  const sample = heldout[label] ?? [];
  return sample.filter((d) => reachable(idOf(d), objectId)).length / Math.max(1, sample.length);
}

describe("drawing recognition (held-out drawings)", () => {
  it("knows every library label", () => {
    for (const o of OBJECTS) for (const l of o.labels) expect(recognizer.has(l), l).toBe(true);
  });

  it("recognises every single-answer puzzle target from most real drawings", () => {
    const targets = NPCS.flatMap((n) => (n.challenge?.target ? [n.challenge.target] : []));
    expect(targets.length).toBeGreaterThan(2);
    for (const t of targets) {
      const label = OBJECTS.find((o) => o.id === t)!.labels[0];
      expect(rate(label), t).toBeGreaterThanOrEqual(0.75);
    }
  });

  it("lets every open challenge be solved with at least two well-recognised answers", () => {
    for (const n of NPCS.filter((x) => x.challenge?.accept)) {
      const good = OBJECTS.filter((o) => check(o, n.challenge!.accept!, n).ok).filter((o) => o.labels.some((l) => rate(l) >= 0.75));
      expect(good.length, n.id).toBeGreaterThanOrEqual(2);
    }
  });

  it("reaches most library drawings overall and treats scribbles as unclear, not as answers", () => {
    const labels = OBJECTS.flatMap((o) => o.labels);
    const mean = labels.reduce((a, l) => a + rate(l), 0) / labels.length;
    expect(mean).toBeGreaterThanOrEqual(0.8);
    const scribbles = (heldout.squiggle ?? []).map(idOf);
    expect(scribbles.filter((i) => i.kind === "sure").length).toBeLessThanOrEqual(2);
  });

  it("never adds an option the model didn't rank", () => {
    for (const d of (heldout.carrot ?? []).slice(0, 6)) {
      const strokes = fromQD(d).map((s) => s.map(([x, y]) => [x + 20, y + 20] as [number, number]));
      const rec = recognizer.recognize(strokes);
      const id = identify(rec, canonical);
      if (id.kind === "choose") for (const o of id.options) expect(rec.ranked.some((r) => canonical(r.label) === o.label)).toBe(true);
    }
  });
});

// Builds recognition test fixtures from held-out Quick, Draw! drawings
// (fetch-heldout.mjs). Drawings are taken from beyond the ranges used to tune
// the policy, at a fixed stride, so the sample is not cherry-picked.
//
//   node tools/build-fixtures.ts <heldoutDir>
//
// Writes tests/fixtures/heldout.json (unpicked sample: N per library label)
// and tests/fixtures/drawings.json (one confidently recognised exemplar per
// label, for browser tests that draw on the real canvas).
// Quick, Draw! dataset: Google, CC BY 4.0.
import fs from "node:fs";
import path from "node:path";
import { parseModel } from "../src/recognition/model.ts";
import { Recognizer } from "../src/recognition/recognizer.ts";
import { fromQD, type QDStroke } from "../src/recognition/strokes.ts";
import { identify } from "../src/recognition/policy.ts";
import { OBJECTS, objectForLabel } from "../src/data/objects.ts";

const dir = process.argv[2];
const PER_LABEL = 12;
const START = 450;
const STRIDE = 5;
const buf = fs.readFileSync(new URL("../public/models/sketch-model.bin", import.meta.url));
const recognizer = new Recognizer(parseModel(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)));
const canonical = (l: string) => objectForLabel(l)?.id ?? l;

const labels = [...new Set([...OBJECTS.flatMap((o) => o.labels), "pencil", "dragon", "house", "squiggle", "circle"])];
const heldout: Record<string, QDStroke[][]> = {};
const exemplars: Record<string, QDStroke[]> = {};
for (const label of labels) {
  const lines = fs.readFileSync(path.join(dir, label.replace(/ /g, "_") + ".ndjson"), "utf8").split("\n").filter(Boolean);
  const sample: QDStroke[][] = [];
  for (let i = START; i < lines.length && sample.length < PER_LABEL; i += STRIDE) sample.push((JSON.parse(lines[i]) as { drawing: QDStroke[] }).drawing);
  heldout[label] = sample;
  for (let i = START + 1; i < lines.length; i += STRIDE) {
    const d = (JSON.parse(lines[i]) as { drawing: QDStroke[] }).drawing;
    const strokes = fromQD(d).map((s) => s.map(([x, y]) => [20 + (x * 380) / 255, 20 + (y * 380) / 255] as [number, number]));
    const id = identify(recognizer.recognize(strokes), canonical);
    if (id.kind === "sure" && id.label === canonical(label) && d.length <= 24) {
      exemplars[label] = d;
      break;
    }
  }
  if (!exemplars[label] && !["squiggle", "circle"].includes(label)) console.warn("no exemplar for", label);
}
// Special cases for browser tests: a scribble the game should call unclear, and
// an ambiguous drawing that should open the chooser with its true label offered.
const special: Record<string, { label: string; strokes: QDStroke[] }> = {};
outer: for (const label of labels) {
  const lines = fs.readFileSync(path.join(dir, label.replace(/ /g, "_") + ".ndjson"), "utf8").split("\n").filter(Boolean);
  for (let i = START + 2; i < lines.length; i += STRIDE) {
    const d = (JSON.parse(lines[i]) as { drawing: QDStroke[] }).drawing;
    const strokes = fromQD(d).map((s) => s.map(([x, y]) => [20 + (x * 380) / 255, 20 + (y * 380) / 255] as [number, number]));
    const id = identify(recognizer.recognize(strokes), canonical);
    if (label === "squiggle" && id.kind === "unclear" && !special.unclear) special.unclear = { label, strokes: d };
    if (label !== "squiggle" && label !== "circle" && id.kind === "choose" && id.options[0].label === canonical(label) && id.options.length >= 2 && d.length <= 10 && !special.choose) special.choose = { label: canonical(label), strokes: d };
    if (special.unclear && special.choose) break outer;
  }
}
fs.writeFileSync(new URL("../tests/fixtures/special.json", import.meta.url), JSON.stringify(special));
console.log("special", Object.entries(special).map(([k, v]) => `${k}=${v.label}`).join(" "));
fs.writeFileSync(new URL("../tests/fixtures/heldout.json", import.meta.url), JSON.stringify(heldout));
fs.writeFileSync(new URL("../tests/fixtures/drawings.json", import.meta.url), JSON.stringify(exemplars));
console.log("labels", labels.length, "exemplars", Object.keys(exemplars).length);

// Dumps the recogniser's top-8 ranking (plus ink and size) for held-out drawings,
// so identity-policy thresholds can be swept without re-running the model.
//
//   node tools/dump-rankings.ts <heldoutDir> <out.json> [perLabel] [skip]
import fs from "node:fs";
import path from "node:path";
import { parseModel } from "../src/recognition/model.ts";
import { Recognizer } from "../src/recognition/recognizer.ts";
import { fromQD, type QDStroke } from "../src/recognition/strokes.ts";

const [dir, out] = [process.argv[2], process.argv[3]];
const perLabel = Number(process.argv[4] ?? 150);
const skip = Number(process.argv[5] ?? 250);
const buf = fs.readFileSync(new URL("../public/models/sketch-model.bin", import.meta.url));
const recognizer = new Recognizer(parseModel(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)));
const rows: { label: string; ink: number; size: number; ranked: [string, number][] }[] = [];
for (const label of recognizer.labels) {
  const file = path.join(dir, label.replace(/ /g, "_") + ".ndjson");
  if (!fs.existsSync(file)) continue;
  const lines = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).slice(skip, skip + perLabel);
  for (const line of lines) {
    const d = JSON.parse(line) as { drawing: QDStroke[] };
    const strokes = fromQD(d.drawing).map((s) => s.map(([x, y]) => [20 + (x * 380) / 255, 20 + (y * 380) / 255] as [number, number]));
    const rec = recognizer.recognize(strokes);
    rows.push({ label, ink: Math.round(rec.ink), size: Math.round(rec.size), ranked: rec.ranked.map((r) => [r.label, Number(r.p.toFixed(4))]) });
  }
}
fs.writeFileSync(out, JSON.stringify(rows));
console.log("rows", rows.length);

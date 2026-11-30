// Runs the game's own recogniser and identity policy on held-out Quick, Draw!
// drawings (see fetch-heldout.mjs) and reports, per label, how often a real
// drawing is identified outright, offered in the "Did you draw...?" chooser,
// or not understood - and how often it is confidently mistaken for something else.
//
//   node tools/eval-recognition.ts <heldoutDir> [perLabel] [--labels a,b,c] [--json out.json]
//
// Drawings are scaled into a 380 px box first, the size a child draws at on
// the game's canvas, so the ink thresholds see realistic numbers.
import fs from "node:fs";
import path from "node:path";
import { parseModel } from "../src/recognition/model.ts";
import { Recognizer } from "../src/recognition/recognizer.ts";
import { fromQD, type QDStroke, type Stroke } from "../src/recognition/strokes.ts";
import { identify } from "../src/recognition/policy.ts";

const dir = process.argv[2];
if (!dir) {
  console.error("usage: node tools/eval-recognition.ts <heldoutDir> [perLabel] [--labels a,b] [--json out.json]");
  process.exit(1);
}
const perLabel = Number(process.argv[3] && !process.argv[3].startsWith("--") ? process.argv[3] : 300);
const labelsArg = process.argv.indexOf("--labels");
const jsonArg = process.argv.indexOf("--json");

const buf = fs.readFileSync(new URL("../public/models/sketch-model.bin", import.meta.url));
const recognizer = new Recognizer(parseModel(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)));
const labels = labelsArg > 0 ? process.argv[labelsArg + 1].split(",") : [...recognizer.labels];

function toCanvas(strokes: Stroke[]): Stroke[] {
  return strokes.map((s) => s.map(([x, y]) => [20 + (x * 380) / 255, 20 + (y * 380) / 255]));
}

interface Row {
  label: string;
  n: number;
  sure: number;
  sureWrong: number;
  chooseHas: number;
  chooseMiss: number;
  unclear: number;
  top1: number;
  top3: number;
  confusedWith: string;
}

const rows: Row[] = [];
for (const label of labels) {
  const file = path.join(dir, label.replace(/ /g, "_") + ".ndjson");
  if (!fs.existsSync(file)) continue;
  const lines = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).slice(0, perLabel);
  const row: Row = { label, n: 0, sure: 0, sureWrong: 0, chooseHas: 0, chooseMiss: 0, unclear: 0, top1: 0, top3: 0, confusedWith: "" };
  const confusion = new Map<string, number>();
  for (const line of lines) {
    const d = JSON.parse(line) as { drawing: QDStroke[] };
    const rec = recognizer.recognize(toCanvas(fromQD(d.drawing)));
    const id = identify(rec);
    row.n++;
    if (rec.ranked[0]?.label === label) row.top1++;
    if (rec.ranked.slice(0, 3).some((r) => r.label === label)) row.top3++;
    if (id.kind === "sure") {
      if (id.label === label) row.sure++;
      else {
        row.sureWrong++;
        confusion.set(id.label, (confusion.get(id.label) ?? 0) + 1);
      }
    } else if (id.kind === "choose") {
      if (id.options.some((o) => o.label === label)) row.chooseHas++;
      else row.chooseMiss++;
    } else row.unclear++;
  }
  const worst = [...confusion.entries()].sort((a, b) => b[1] - a[1])[0];
  row.confusedWith = worst ? `${worst[0]} ${worst[1]}` : "";
  rows.push(row);
}

const pct = (a: number, n: number) => (n ? ((100 * a) / n).toFixed(0).padStart(3) : "  -");
console.log("label              n  sure wrong choose(has) choose(miss) unclear  top1 top3  most confused");
for (const r of rows) {
  console.log(
    `${r.label.padEnd(16)} ${String(r.n).padStart(4)}  ${pct(r.sure, r.n)}%  ${pct(r.sureWrong, r.n)}%     ${pct(r.chooseHas, r.n)}%        ${pct(r.chooseMiss, r.n)}%     ${pct(r.unclear, r.n)}%  ${pct(r.top1, r.n)}% ${pct(r.top3, r.n)}%  ${r.confusedWith}`
  );
}
const tot = rows.reduce((a, r) => ({ n: a.n + r.n, sure: a.sure + r.sure, wrong: a.wrong + r.sureWrong, has: a.has + r.chooseHas }), { n: 0, sure: 0, wrong: 0, has: 0 });
console.log(`ALL ${tot.n}: sure ${pct(tot.sure, tot.n)}%, sure-but-wrong ${pct(tot.wrong, tot.n)}%, reachable (sure or chooser) ${pct(tot.sure + tot.has, tot.n)}%`);
if (jsonArg > 0) fs.writeFileSync(process.argv[jsonArg + 1], JSON.stringify(rows, null, 1));

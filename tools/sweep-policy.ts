// Sweeps identity-policy thresholds over a rankings dump (dump-rankings.ts).
// Labels that make the same library object (cup and mug) count as one identity.
//   node tools/sweep-policy.ts <rankings.json>
import fs from "node:fs";
import { OBJECTS, objectForLabel } from "../src/data/objects.ts";

const SHAPES = new Set(["circle", "square", "triangle", "line", "squiggle", "zigzag"]);
const rows = JSON.parse(fs.readFileSync(process.argv[2], "utf8")) as { label: string; ink: number; size: number; ranked: [string, number][] }[];
const libLabels = new Set(OBJECTS.flatMap((o) => o.labels));
const ident = (l: string) => objectForLabel(l)?.id ?? l;

function merged(ranked: [string, number][]): [string, number][] {
  const m = new Map<string, number>();
  for (const [l, p] of ranked) m.set(ident(l), (m.get(ident(l)) ?? 0) + p);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

function run(sureP: number, margin: number, chooseP: number, shapeP: number, onlyLib: boolean) {
  let n = 0, sure = 0, wrong = 0, has = 0, miss = 0, unclear = 0;
  for (const r of rows) {
    if (onlyLib && !libLabels.has(r.label)) continue;
    if (SHAPES.has(r.label)) continue;
    n++;
    const truth = ident(r.label);
    const m = merged(r.ranked);
    if (m[0] && SHAPES.has(m[0][0]) && m[0][1] >= shapeP) { unclear++; continue; }
    const real = m.filter(([l]) => !SHAPES.has(l));
    if (!real[0] || real[0][1] < chooseP) { unclear++; continue; }
    if (real[0][1] >= sureP && real[0][1] - (real[1]?.[1] ?? 0) >= margin) {
      if (real[0][0] === truth) sure++; else wrong++;
      continue;
    }
    const opts = real.filter((x, i) => i === 0 || x[1] >= 0.04).slice(0, 3);
    if (opts.some(([l]) => l === truth)) has++; else miss++;
  }
  const f = (x: number) => ((100 * x) / n).toFixed(1).padStart(5);
  console.log(`sure>=${sureP} margin>=${margin} choose>=${chooseP}: sure ${f(sure)}  WRONG ${f(wrong)}  chooser-has ${f(has)}  chooser-miss ${f(miss)}  unclear ${f(unclear)}  reachable ${f(sure + has)}`);
}
for (const onlyLib of [true]) {
  console.log(onlyLib ? "== library labels" : "== all labels");
  for (const sureP of [0.6, 0.7, 0.8, 0.85]) for (const margin of [0.3, 0.5, 0.65]) run(sureP, margin, 0.12, 0.4, onlyLib);
  run(0.8, 0.65, 0.08, 0.4, onlyLib);
  run(0.8, 0.65, 0.15, 0.4, onlyLib);
}

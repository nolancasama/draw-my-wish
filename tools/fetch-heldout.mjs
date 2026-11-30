// Downloads a held-out sample of Quick, Draw! drawings for each model label.
//
//   node tools/fetch-heldout.mjs <outDir> [offsetBytes] [bytes]
//
// The sketch model (copied from Magic Stationery) was trained on the first
// 3.5 MB of each category's simplified ndjson, so a range far past that prefix
// is unseen data. Keeps only drawings Google's game recognised. Data: Quick,
// Draw! dataset (Google, CC BY 4.0). Keep the output outside the repository.
import fs from "node:fs";
import path from "node:path";

const outDir = path.resolve(process.argv[2] ?? "");
const offset = Number(process.argv[3] ?? 8_000_000);
const bytes = Number(process.argv[4] ?? 400_000);
if (!process.argv[2]) {
  console.error("usage: node tools/fetch-heldout.mjs <outDir> [offsetBytes] [bytes]");
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });

const model = fs.readFileSync(new URL("../public/models/sketch-model.bin", import.meta.url));
const headerLen = model.readUInt32LE(4);
const labels = JSON.parse(model.subarray(8, 8 + headerLen).toString()).labels;
const BASE = "https://storage.googleapis.com/quickdraw_dataset/full/simplified/";

async function one(name) {
  const file = path.join(outDir, name.replace(/ /g, "_") + ".ndjson");
  if (fs.existsSync(file) && fs.statSync(file).size > 1000) return "kept";
  const url = BASE + encodeURIComponent(name) + ".ndjson";
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      let res = await fetch(url, { headers: { Range: `bytes=${offset}-${offset + bytes - 1}` } });
      if (res.status === 416) res = await fetch(url, { headers: { Range: `bytes=-${bytes}` } });
      if (res.status !== 206 && res.status !== 200) throw new Error("HTTP " + res.status);
      const text = await res.text();
      const lines = text.split("\n").slice(1, -1); // drop partial first and last lines
      const kept = [];
      for (const line of lines) {
        try {
          const d = JSON.parse(line);
          if (d.recognized) kept.push(JSON.stringify({ word: d.word, drawing: d.drawing }));
        } catch { /* partial line */ }
      }
      fs.writeFileSync(file, kept.join("\n") + "\n");
      return `ok ${kept.length}`;
    } catch (e) {
      if (attempt === 4) throw new Error(`${name}: ${e.message}`);
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
}

let next = 0;
const failures = [];
async function worker() {
  while (next < labels.length) {
    const name = labels[next++];
    try {
      console.log(name, await one(name));
    } catch (e) {
      failures.push(e.message);
    }
  }
}
await Promise.all(Array.from({ length: 6 }, worker));
if (failures.length) {
  console.error("failed:", failures.join("; "));
  process.exit(1);
}

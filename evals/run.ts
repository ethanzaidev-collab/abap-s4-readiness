import { existsSync, writeFileSync } from "node:fs";
import { rulesDigest, score } from "./score.js";

/**
 *   npm run eval -- dev                 score the development snippets
 *   npm run eval -- dev --store         and keep the result
 *   npm run eval -- held-out --store    once, when the rules are frozen
 */
const [split, option] = process.argv.slice(2);
if (split !== "dev" && split !== "held-out") {
  console.error("Say which split: dev or held-out");
  process.exit(2);
}
const file = `evals/results/${split}.json`;
if (split === "held-out" && option === "--store" && existsSync(file)) {
  console.error(`${file} exists. The held-out snippets are scored once. A second result would no longer say how the rules do on code they have not been fitted to.`);
  process.exit(2);
}
const report = await score(split);
const show = (x: number | null): string => (x === null ? "    -" : x.toFixed(3));
console.log(`${"".padEnd(26)} labels  found  missed  wrong  precision  recall`);
for (const [name, s] of [...Object.entries(report.rules), ["all", report.total] as const]) {
  console.log(`${name.padEnd(26)} ${String(s.labels).padStart(6)} ${String(s.found).padStart(6)} ${String(s.missed).padStart(7)} ${String(s.wrong).padStart(6)}  ${show(s.precision).padStart(9)}  ${show(s.recall).padStart(6)}`);
}
console.log(`Effect named as labelled: ${report.effectRight} of ${report.total.found}`);
for (const m of report.missed) console.log(`missed  ${m.file}:${m.row} ${m.rule}`);
for (const m of report.wrong) console.log(`wrong   ${m.file}:${m.row} ${m.rule}`);
for (const m of report.wrongEffect) console.log(`effect  ${m.file}:${m.row} ${m.rule}: ${m.got}, labelled ${m.expected}`);
if (option === "--store") {
  writeFileSync(file, `${JSON.stringify({ digest: rulesDigest(), ...report }, null, 2)}\n`);
  console.log(`Wrote ${file}`);
}

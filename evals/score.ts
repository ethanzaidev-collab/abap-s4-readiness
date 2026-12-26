import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { analyse } from "../src/engine.js";
import { parse, readFolder, type SourceFile } from "../src/load.js";
import type { Finding } from "../src/model.js";
import { RULES } from "../src/rules/index.js";

export interface Label {
  file: string;
  row: number;
  rule: string;
  effect: string;
}

export interface RuleScore {
  labels: number;
  found: number;
  missed: number;
  wrong: number;
  /** Null where the denominator is zero. */
  precision: number | null;
  recall: number | null;
}

export interface Miss {
  file: string;
  row: number;
  rule: string;
}

export interface Report {
  split: string;
  objects: number;
  total: RuleScore;
  effectRight: number;
  rules: Record<string, RuleScore>;
  missed: Miss[];
  wrong: Miss[];
  wrongEffect: (Miss & { expected: string; got: string })[];
}

/** Everything here is started from the root of the repository. */
export const folderOf = (split: string): string => `evals/snippets/${split}`;

export function labelsOf(files: readonly SourceFile[]): Label[] {
  const ids = new Set(RULES.map((r) => r.id));
  return files.flatMap((f) =>
    f.text.split("\n").flatMap((line, i) => {
      const text = /(?:"|\/\/|<!--)@ (.*?)(?: -->)?$/.exec(line)?.[1];
      if (text === undefined) return [];
      return text.split(";").map((part) => {
        const [rule = "", effect = ""] = part.trim().split(/\s+/);
        if (!ids.has(rule)) throw new Error(`${f.name}:${i + 1}: no rule "${rule}"`);
        return { file: f.name, row: i + 1, rule, effect };
      });
    }),
  );
}

/** A label in a CDS source or an XML file stands for the object, one in ABAP for the statement it is on. */
const matches = (l: Label, f: Finding): boolean =>
  l.file === f.file && l.rule === f.rule && (!l.file.endsWith(".abap") || (l.row >= f.statement.startRow && l.row <= f.statement.endRow));

const ratio = (a: number, b: number): number | null => (b === 0 ? null : Math.round((a / b) * 1000) / 1000);

export async function score(split: string): Promise<Report> {
  const files = readFolder(folderOf(split));
  const labels = labelsOf(files);
  const result = analyse(await parse(files));
  const findings = [...result.findings];
  const open = new Set(findings);
  const missed: Label[] = [];
  const wrongEffect: Report["wrongEffect"] = [];
  let effectRight = 0;
  const found: Label[] = [];
  for (const l of labels) {
    const hit = [...open].find((f) => matches(l, f));
    if (hit === undefined) {
      missed.push(l);
      continue;
    }
    open.delete(hit);
    found.push(l);
    if (hit.effect === l.effect) effectRight += 1;
    else wrongEffect.push({ file: l.file, row: l.row, rule: l.rule, expected: l.effect, got: hit.effect });
  }
  const scoreOf = (rule?: string): RuleScore => {
    const mine = (x: { rule: string }): boolean => rule === undefined || x.rule === rule;
    const tp = found.filter(mine).length;
    const fn = missed.filter(mine).length;
    const fp = [...open].filter(mine).length;
    return { labels: tp + fn, found: tp, missed: fn, wrong: fp, precision: ratio(tp, tp + fp), recall: ratio(tp, tp + fn) };
  };
  return {
    split,
    objects: result.objects,
    total: scoreOf(),
    effectRight,
    rules: Object.fromEntries(RULES.map((r) => [r.id, scoreOf(r.id)])),
    missed: missed.map(({ file, row, rule }) => ({ file, row, rule })),
    wrong: [...open].map((f) => ({ file: f.file, row: f.range.startRow, rule: f.rule })),
    wrongEffect,
  };
}

/** Changes whenever the checker changes, so that a stored result can say which checker it belongs to. */
export function rulesDigest(): string {
  const root = "src/";
  const hash = createHash("sha256");
  const parts = ["catalog.ts", "engine.ts", "load.ts", ...["abap", "rules"].flatMap((d) => readdirSync(root + d).sort().map((f) => `${d}/${f}`))];
  for (const p of parts) hash.update(p).update(readFileSync(root + p));
  return hash.digest("hex").slice(0, 16);
}

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, test } from "vitest";
import type { Report } from "../evals/score.js";
import { rulesMarkdown } from "../src/report/rules.js";
import { RULES } from "../src/rules/index.js";

const read = (path: string): string => readFileSync(path, "utf8");

test("docs/rules.md is what s4r rules --markdown prints", () => {
  expect(read("docs/rules.md")).toBe(rulesMarkdown());
});

test("the DDIC stubs are what their script writes", () => {
  execFileSync(process.execPath, ["scripts/generate-ddic.mjs", "--check"], { stdio: "pipe" });
});

describe("the README", () => {
  const readme = read("README.md");
  const rows = (first: string): string[][] => readme.split("\n").filter((l) => l.startsWith(`| ${first}`)).map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));

  test("gives the stored scores, and names every rule that missed something", () => {
    for (const [split, title] of [["dev", "Development set"], ["held-out", "Held-out set"]] as const) {
      const { total } = JSON.parse(read(`evals/results/${split}.json`)) as Report;
      expect(rows(title)).toEqual([[title, String(total.labels), String(total.found), String(total.missed), String(total.wrong), total.precision!.toFixed(3), total.recall!.toFixed(3)]]);
    }
    const { rules, objects } = JSON.parse(read("evals/results/held-out.json")) as Report;
    const missed = Object.entries(rules).filter(([, s]) => s.missed > 0);
    for (const [id, s] of missed) expect(rows(`\`${id}\` | ${s.labels}`)[0]?.slice(0, 4), id).toEqual([`\`${id}\``, String(s.labels), String(s.found), s.recall!.toFixed(3)]);
    const others = Object.values(rules).filter((s) => s.missed === 0).map((s) => s.labels);
    expect(readme).toContain(`The other ${others.length} found all of their labels, ${Math.min(...others)} to ${Math.max(...others)} each`);
    expect(readme).toContain(`${objects + (JSON.parse(read("evals/results/dev.json")) as Report).objects} small ABAP objects`);
  });
  test("lists every rule, and says which ones make patches", () => {
    const table = readme.slice(readme.indexOf("| Rule | What happens"), readme.indexOf("There is also a small **RAP"));
    for (const r of RULES) expect(table, r.id).toContain(`\`${r.id}\``);
    expect(readme).toContain(`**Checks ${RULES.length} patterns**`);
    expect(RULES.filter((r) => r.patch !== undefined)).toHaveLength(5);
  });
  test("links to files that exist", () => {
    for (const file of ["README.md", ...readdirSync("docs").filter((f) => f.endsWith(".md")).map((f) => `docs/${f}`), "evals/LABELING.md"]) {
      for (const [, target] of read(file).matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/g)) {
        if (!target!.startsWith("http")) expect(existsSync(join(dirname(file), target!)), `${file}: ${target!}`).toBe(true);
      }
    }
  });
  test("is not longer than 2,500 words", () => {
    expect(readme.split(/\s+/).length).toBeLessThanOrEqual(2500);
  });
});

describe("the portfolio entry", () => {
  const entry = read("docs/portfolio_entry.md");
  const lines = entry.split("\n");

  test("says how long its fields are, and they fit", () => {
    const counts: [text: string, said: number][] = [];
    for (const [i, line] of lines.entries()) {
      const below = /^\((\d+) characters/.exec(line);
      if (below !== null) counts.push([lines[i - 2]!, Number(below[1])]);
      const behind = /^Shorter: (.*) \((\d+) characters\)$/.exec(line);
      if (behind !== null) counts.push([behind[1]!, Number(behind[2])]);
    }
    expect(counts.map(([text]) => text.length)).toEqual(counts.map(([, said]) => said));
    const [title, short, role, description, shortDescription] = counts.map(([, said]) => said);
    expect([title! <= 70, short! <= 40, role! <= 100, description! <= 600, shortDescription! <= 300]).toEqual(Array(5).fill(true));
  });
  test("gives the figures of the README", () => {
    const readme = read("README.md");
    expect(entry).toContain("81 of 86");
    expect(readme).toContain("| Held-out set | 86 | 81 |");
    for (const [here, there] of [
      ["passes all 19 unit tests in the old world and 7 in the S/4-like one", "| old code | S/4-like | 7 of 19 |"],
      ["The 8 patches that were accepted bring it to 15", "| old code with the 8 accepted patches | S/4-like | 15 of 19 |"],
      ["240 random programs", "240 random programs"],
      ["all 68 that really depend on it", "68 print something else"],
    ] as const) {
      expect(entry).toContain(here);
      expect(readme).toContain(there);
    }
  });
});

import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { labelsOf, folderOf, score, type Report } from "../evals/score.js";
import { readFolder } from "../src/load.js";
import { RULES } from "../src/rules/index.js";

/** The digest says which state of the rules was scored. See evals/LABELING.md for what has changed since. */
const stored = (split: string): Report => {
  const { digest, ...report } = JSON.parse(readFileSync(`evals/results/${split}.json`, "utf8")) as Report & { digest: string };
  expect(digest).toMatch(/^[0-9a-f]{16}$/);
  return report;
};

describe("the labelled snippets", () => {
  test.each(["dev", "held-out"])("%s: each rule has labels, and the parser reads all of it", async (split) => {
    const labels = labelsOf(readFolder(folderOf(split)));
    for (const r of RULES) expect(labels.filter((l) => l.rule === r.id).length, r.id).toBeGreaterThanOrEqual(2);
    expect((await score(split)).objects).toBeGreaterThan(20);
  });
  test("dev: every label is found, and nothing else", async () => {
    const r = await score("dev");
    expect([r.missed, r.wrong, r.wrongEffect]).toEqual([[], [], []]);
  });
  test.each(["dev", "held-out"])("%s: the rules still give the stored score", async (split) => {
    expect(await score(split)).toEqual(stored(split));
  });
});

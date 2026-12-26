import { describe, expect, test } from "vitest";
import { analyse } from "../src/engine.js";
import { diffFiles } from "../src/fix/diff.js";
import { applyEdits, overlaps } from "../src/fix/edits.js";
import { gate, patchesOf, type Patch, type Runner } from "../src/fix/gate.js";
import type { TestRun } from "../src/fix/harness.js";
import { parse, type SourceFile } from "../src/load.js";
import type { Edit } from "../src/model.js";

/** The gate itself, with a runner that only pretends. Each test breaks one thing and expects one check to notice. */

const NAME = "zcl_a.clas.abap";
const SOURCE = `CLASS zcl_a DEFINITION PUBLIC.
  PUBLIC SECTION.
    METHODS m.
ENDCLASS.
CLASS zcl_a IMPLEMENTATION.
  METHOD m.
    SELECT kposn FROM konv INTO TABLE lt WHERE knumv = '1'.
    WRITE 'done'.
  ENDMETHOD.
ENDCLASS.
`;
const files: SourceFile[] = [{ name: NAME, text: SOURCE }];
const green = (...passed: string[]): TestRun => ({ complete: true, passed, failed: [] });
const red = (test: string, message = "no", ...passed: string[]): TestRun => ({ complete: true, passed, failed: [{ test, message }] });
const text = (list: readonly SourceFile[]): string => list[0]!.text;
const probed = (list: readonly SourceFile[]): boolean => text(list).includes("ASSERT 1 = 2");

/** A test that is red as long as KONV is read, and that runs the statement. */
const honest: Runner = (list) => Promise.resolve(probed(list) ? red("t", "assertion") : text(list).includes("v_konv") ? green("t") : red("t", "0 rows"));

/** The finding of the sample, with another change than the one the rule proposes. */
async function withEdit(change: Partial<Edit>): Promise<Patch> {
  const patch = patchesOf(analyse(await parse(files)))[0]!;
  return { ...patch, edits: [{ ...patch.edits[0]!, ...change }] };
}
const failing = (r: { patches: { checks: { name: string; ok: boolean }[] }[] }): string[] => r.patches[0]!.checks.filter((c) => !c.ok).map((c) => c.name);

describe("a patch is accepted", () => {
  test("if every check passes, and it says which tests need it", async () => {
    const r = await gate(files, honest);
    expect(r.patches.map((p) => [p.verdict, p.neededBy])).toEqual([["accepted", ["t"]]]);
    expect(r.patches[0]!.checks.map((c) => c.name)).toEqual(["parses", "finding gone", "nothing new", "tests", "executed"]);
    expect([text(r.files).includes("FROM v_konv"), r.after.findings.length]).toEqual([true, 0]);
  });
});

describe("a patch is rejected", () => {
  test("if the code no longer parses", async () => {
    const r = await gate(files, honest, [await withEdit({ text: "v_konv (( FROM" })]);
    expect([r.patches[0]!.verdict, failing(r)]).toEqual(["rejected", ["parses"]]);
    expect(text(r.files)).toBe(SOURCE);
  });
  test("if the finding is still there", async () => {
    const r = await gate(files, honest, [await withEdit({ text: "KONV" })]);
    expect([r.patches[0]!.verdict, failing(r)]).toEqual(["rejected", ["finding gone"]]);
  });
  test("if it brings a new finding, of another rule or in another place", async () => {
    const r = await gate(files, honest, [await withEdit({ text: "vbuk" })]);
    expect([r.patches[0]!.verdict, failing(r)]).toEqual(["rejected", ["nothing new"]]);
  });
  test("if it only hides the finding behind a comment", async () => {
    const patch = await withEdit({ startCol: 1, endCol: 1, text: '    "s4r:ignore konv-read because I say so\n' });
    const r = await gate(files, honest, [patch]);
    expect(r.patches[0]!.verdict).toBe("rejected");
    expect(r.patches[0]!.checks.find((c) => c.name === "nothing new")).toMatchObject({ ok: false, detail: "The patch suppresses a finding." });
  });
  test("if a test that was green turns red", async () => {
    const r = await gate(files, (list) => Promise.resolve(text(list).includes("v_konv") ? red("a", "broken", "t") : red("t", "0 rows", "a")));
    expect([r.patches[0]!.verdict, failing(r)]).toEqual(["rejected", ["tests"]]);
    expect(r.patches[0]!.checks.at(-1)!.detail).toBe("Red now, green before: a");
  });
  test("if a test disappears", async () => {
    const r = await gate(files, (list) => Promise.resolve(text(list).includes("v_konv") ? green("t") : green("t", "a")));
    expect([r.patches[0]!.verdict, failing(r)]).toEqual(["rejected", ["tests"]]);
  });
  test("if the tests can no longer be run", async () => {
    const r = await gate(files, (list) => Promise.resolve(text(list).includes("v_konv") ? { complete: false, passed: [], failed: [], problem: "does not translate" } : green("t")));
    expect([r.patches[0]!.verdict, r.patches[0]!.checks.at(-1)!.detail]).toEqual(["rejected", "does not translate"]);
  });
  test("if it touches what an accepted one has changed", async () => {
    const one = await withEdit({});
    const r = await gate(files, honest, [one, { ...one }]);
    expect(r.patches.map((p) => p.verdict).sort()).toEqual(["accepted", "rejected"]);
  });
});

describe("a patch is not proven", () => {
  test("if no test runs the statement, however green they are", async () => {
    const r = await gate(files, () => Promise.resolve(green("t", "u")));
    expect([r.patches[0]!.verdict, failing(r)]).toEqual(["unproven", ["executed"]]);
    expect(text(r.files)).toBe(SOURCE);
  });
  test("if the probe cannot be run", async () => {
    const r = await gate(files, (list) => (probed(list) ? Promise.resolve({ complete: false, passed: [], failed: [], problem: "x" }) : honest(list)));
    expect([r.patches[0]!.verdict, failing(r)]).toEqual(["unproven", ["executed"]]);
  });
  test("without a world, without tests, or if the original does not run", async () => {
    const none = await gate(files, undefined);
    expect([none.patches[0]!.verdict, none.note]).toEqual(["unproven", "No world was given, so no unit test was run."]);
    const empty = await gate(files, () => Promise.resolve(green()));
    expect([empty.patches[0]!.verdict, empty.note]).toEqual(["unproven", "The package has no unit tests."]);
    const broken = await gate(files, () => Promise.resolve({ complete: false, passed: ["t"], failed: [], problem: "stopped early" }));
    expect([broken.patches[0]!.verdict, broken.note]).toContain("unproven");
    expect(broken.note).toContain("stopped early");
  });
});

describe("a red test proves nothing", () => {
  test("if it is red with the patch as well, even though it runs the statement", async () => {
    const r = await gate(files, (list) => Promise.resolve(red("t", probed(list) ? "assertion" : text(list).includes("v_konv") ? "other rows" : "0 rows", "u")));
    expect([r.patches[0]!.verdict, r.patches[0]!.checks.at(-1)!.detail]).toEqual(["unproven", "Only run by tests that are red with the patch as well: t"]);
    expect([text(r.files), r.after.findings.length]).toEqual([SOURCE, 1]);
  });
  test("but two patches that turn it green only together are both proven", async () => {
    const two = [{ name: NAME, text: SOURCE.replace("    WRITE 'done'.", "    DELETE FROM zt WHERE a = 1.\n    SELECT kposn FROM konv INTO TABLE l2 WHERE knumv = '2'.") }];
    const both: Runner = (list) => Promise.resolve(probed(list) ? red("t", "assertion") : text(list).split("v_konv").length === 3 ? green("t") : red("t", "0 rows"));
    const r = await gate(two, both);
    expect(r.patches.map((p) => [p.verdict, p.neededBy])).toEqual([["accepted", ["t"]], ["accepted", ["t"]]]);
  });
});

describe("edits and diffs", () => {
  const edit = (startRow: number, startCol: number, endRow: number, endCol: number, t = "X"): Edit => ({ file: "f", startRow, startCol, endRow, endCol, text: t });
  test("edits are given in positions of the original, in any order", () => {
    const f = [{ name: "f", text: "abc\ndef\nghi\n" }];
    expect(applyEdits(f, [edit(1, 2, 1, 3), edit(3, 1, 3, 4, "Y\nZ"), edit(2, 4, 2, 4, "!")])[0]!.text).toBe("aXc\ndef!\nY\nZ\n");
    expect(() => applyEdits(f, [edit(9, 1, 9, 1)])).toThrow("no line 9");
    expect(() => applyEdits([], [edit(1, 1, 1, 1)])).toThrow("No file f");
  });
  test("overlap", () => {
    expect(overlaps(edit(1, 1, 1, 5), edit(1, 4, 1, 6))).toBe(true);
    expect(overlaps(edit(1, 4, 1, 6), edit(1, 1, 1, 5))).toBe(true);
    expect(overlaps(edit(1, 1, 1, 5), edit(1, 5, 1, 6))).toBe(false);
    expect(overlaps(edit(1, 1, 3, 1), edit(2, 1, 2, 2))).toBe(true);
    expect(overlaps(edit(1, 1, 1, 5), { ...edit(1, 1, 1, 5), file: "g" })).toBe(false);
  });
  test("a diff turns the old text into the new one", () => {
    // Applied here by a few lines of its own, so that diff.ts is not checked with itself.
    const apply = (before: string, diff: string): string => {
      const old = before.replace(/\n$/, "").split("\n");
      const out: string[] = [];
      let at = 0;
      for (const l of diff.split("\n").slice(2, -1)) {
        const head = /^@@ -(\d+),(\d+) \+(\d+),(\d+) @@$/.exec(l);
        if (head !== null) {
          while (at < Number(head[1]) - 1) out.push(old[at++]!);
          expect(out.length).toBe(Number(head[3]) - 1);
        } else if (l.startsWith("+")) out.push(l.slice(1));
        else {
          expect(old[at]).toBe(l.slice(1));
          if (l.startsWith(" ")) out.push(old[at]!);
          at += 1;
        }
      }
      return [...out, ...old.slice(at)].join("\n") + "\n";
    };
    let seed = 7;
    const next = (n: number): number => (seed = (seed * 48271) % 2147483647) % n;
    for (let round = 0; round < 400; round++) {
      const lines = Array.from({ length: 1 + next(25) }, () => String(next(6)));
      const other = lines.flatMap((l) => (next(6) === 0 ? [] : next(6) === 0 ? [l, String(next(6))] : [l]));
      const [a, b] = [lines, other.length === 0 ? ["0"] : other].map((x) => x.join("\n") + "\n") as [string, string];
      const diff = diffFiles([{ name: "f", text: a }], [{ name: "f", text: b }]);
      expect(diff === "" ? a : apply(a, diff)).toBe(b);
    }
  });
});

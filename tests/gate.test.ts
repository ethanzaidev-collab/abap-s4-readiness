import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { analyse } from "../src/engine.js";
import { diffFiles } from "../src/fix/diff.js";
import { applyEdits, overlaps } from "../src/fix/edits.js";
import { gate, patchesOf, type Patch, type Runner } from "../src/fix/gate.js";
import { readResults, type TestRun } from "../src/fix/harness.js";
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

test("only the tests that turn red without a patch are said to need it", async () => {
  const r = await gate(files, (list) => Promise.resolve(probed(list) ? red("t", "assertion", "u") : text(list).includes("v_konv") ? green("t", "u") : red("t", "0 rows", "u")));
  expect(r.patches.map((p) => [p.verdict, p.neededBy])).toEqual([["accepted", ["t"]]]);
});

describe("a patch is rejected", () => {
  test("if the code no longer parses", async () => {
    const r = await gate(files, honest, [await withEdit({ text: "v_konv (( FROM" })]);
    expect([r.patches[0]!.verdict, failing(r)]).toEqual(["rejected", ["parses"]]);
    expect(r.patches[0]!.checks.map((c) => c.detail)).toEqual([expect.stringMatching(/^1 statements can no longer be parsed: SELECT kposn FROM v_konv \(\(/), "The rule no longer reports the statement.", "No rule reports anything new."]);
    expect(text(r.files)).toBe(SOURCE);
  });
  test("if the finding is still there", async () => {
    const r = await gate(files, honest, [await withEdit({ text: "KONV" })]);
    expect([r.patches[0]!.verdict, failing(r)]).toEqual(["rejected", ["finding gone"]]);
    expect(r.patches[0]!.checks.map((c) => c.detail)).toEqual(["Every statement is still understood by the parser.", "The rule still reports the statement.", "No rule reports anything new."]);
  });
  test("if it brings a new finding, of another rule or in another place", async () => {
    const r = await gate(files, honest, [await withEdit({ text: "vbuk" })]);
    expect([r.patches[0]!.verdict, failing(r)]).toEqual(["rejected", ["nothing new"]]);
    expect(r.patches[0]!.checks.at(-1)!.detail).toBe("New: status-tables in zcl_a.clas.abap");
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
    expect(r.patches.flatMap((p) => p.checks.filter((c) => !c.ok).map((c) => c.detail))).toEqual(["Changes the same place as a patch that was accepted before."]);
  });
});

describe("the output of the test runner", () => {
  const expected = ["ZCL_X: ltcl->a", "ZCL_X: ltcl->b"];
  const result = (code: number | null, ...lines: string[]): TestRun => readResults({ code, output: lines.join("\n"), timedOut: false }, expected, "KEY");
  const A = "KEY ZCL_X: running ltcl->a";
  const B = "KEY ZCL_X: running ltcl->b";
  test("a test is green if it started and nothing was wrong", () => {
    expect(result(0, A, "some output", B)).toEqual({ complete: true, passed: expected, failed: [] });
    expect(result(1, A, `${A}, FAILED`, "KEY ERROR Expected 1, got 2", B)).toEqual({ complete: true, passed: [expected[1]], failed: [{ test: expected[0], message: "Expected 1, got 2" }] });
  });
  test("what the code under test prints does not count, whatever it looks like", () => {
    const r = result(0, A, "ZCL_X: running ltcl->b", "x KEY ZCL_X: running ltcl->b");
    expect([r.complete, r.passed, r.problem?.startsWith("1 of 2 tests did not run")]).toEqual([false, [], true]);
    expect(result(1, A, "ERROR harmless", B, `${B}, FAILED`, "ERROR made up", "KEY ERROR real")).toMatchObject({ failed: [{ message: "real" }] });
  });
  test("a run that broke off, or whose exit code does not fit, gives no green test at all", () => {
    for (const r of [result(1, A, B), result(0, A, B, `${B}, FAILED`), result(null, A, B), result(0, A)]) expect([r.complete, r.passed]).toEqual([false, []]);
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
  test("git applies it, also where the last line has no line end or lines end in CR LF", () => {
    const folder = mkdtempSync(join(tmpdir(), "s4r-diff-"));
    const env = { PATH: process.env["PATH"], GIT_CEILING_DIRECTORIES: tmpdir() };
    let seed = 11;
    const next = (n: number): number => (seed = (seed * 48271) % 2147483647) % n;
    try {
      const [before, after]: SourceFile[][] = [[], []];
      for (let i = 0; i < 200; i++) {
        const eol = i % 3 === 0 ? "\r\n" : "\n";
        const lines = Array.from({ length: 2 + next(12) }, () => String(next(4)));
        const other = lines.flatMap((l) => (next(5) === 0 ? ["x", l] : next(9) === 0 ? ["y"] : [l]));
        const [a, b] = [lines, other].map((x) => x.join(eol) + (next(2) === 0 ? eol : ""));
        before!.push({ name: `f${i}`, text: a! });
        after!.push({ name: `f${i}`, text: b! });
      }
      for (const f of before!) writeFileSync(join(folder, f.name), f.text);
      writeFileSync(join(folder, "all.patch"), diffFiles(before!, after!));
      execFileSync("git", ["apply", "--whitespace=nowarn", "all.patch"], { cwd: folder, stdio: "pipe", env });
      for (const f of after!) expect(readFileSync(join(folder, f.name), "utf8")).toBe(f.text);
    } finally {
      rmSync(folder, { recursive: true });
    }
  });
});

/**
 * Two classes with several findings each. The runner plays one test for each
 * SELECT, which is named in its WHERE condition. So a probe that is put in
 * front of the wrong statement, or a patch that ends up in the wrong place,
 * shows up in the wrong test.
 */
describe("several patches in several files", () => {
  const source = (c: string): SourceFile => ({
    name: `zcl_${c}.clas.abap`,
    text: `CLASS zcl_${c} DEFINITION PUBLIC.
  PUBLIC SECTION.
    METHODS m.
    METHODS n.
ENDCLASS.
CLASS zcl_${c} IMPLEMENTATION.
  METHOD m.
    DATA lt TYPE TABLE OF vbeln.
    SELECT vbeln FROM vbap INTO TABLE lt WHERE werks = '${c}1'.
    READ TABLE lt TRANSPORTING NO FIELDS WITH KEY table_line = '1' BINARY SEARCH.
    SELECT vbeln FROM vbap INTO TABLE lt WHERE werks = '${c}2'.
    READ TABLE lt TRANSPORTING NO FIELDS WITH KEY table_line = '1' BINARY SEARCH.
    SELECT kposn FROM konv INTO TABLE lt WHERE knumv = '${c}3'.
  ENDMETHOD.
  METHOD n.
    SELECT kposn FROM konv INTO TABLE lt WHERE knumv = '${c}4'.
    DATA lv_matnr TYPE c LENGTH 18.
    WRITE '${c}5'.
  ENDMETHOD.
ENDCLASS.
`,
  });
  const package_ = [source("b"), source("a")];
  const names = ["a", "b"].flatMap((c) => ["1", "2", "3", "4", "5"].map((n) => c + n));
  const runner: Runner = (list) => {
    const lines = list.flatMap((f) => f.text.split("\n"));
    const state = names.map((n) => {
      const at = lines.findIndex((l) => l.includes(`'${n}'`));
      const done = n.endsWith("5") ? lines[at - 1]!.includes("TYPE matnr") : n > `${n[0]!}2` ? lines[at]!.includes("v_konv") : lines[at + 1]!.includes("SORT lt.");
      return { test: n, message: lines[at]!.includes("ASSERT 1 = 2") ? "assertion" : done ? "ok" : "wrong" };
    });
    return Promise.resolve({ complete: true, passed: state.filter((s) => s.message === "ok").map((s) => s.test), failed: state.filter((s) => s.message !== "ok") });
  };

  test("each patch and each probe lands where it belongs", async () => {
    const r = await gate(package_, runner);
    expect(r.patches.map((p) => [p.finding.file, p.verdict, p.neededBy, p.checks.at(-1)!.detail])).toEqual(
      names.map((n) => [`zcl_${n[0]!}.clas.abap`, "accepted", [n], "Run by 1 green test."]),
    );
    expect(r.testsAfter?.passed).toEqual(names);
    expect(r.patches.map((p) => p.checks.find((c) => c.name === "tests")!.detail).sort()).toEqual(names.map((_, i) => `${i + 1} of 10 green, 1 more than before.`).sort());
    expect(r.after.findings).toEqual([]);
    expect(r.files.map((f) => f.name)).toEqual(["zcl_b.clas.abap", "zcl_a.clas.abap"]);
  });
  test("where no probe can be put, the reason is given", async () => {
    const detail = async (text: string): Promise<string> => {
      const r = await gate([{ name: "zr.prog.abap", text }], () => Promise.resolve(green("t")));
      return `${r.patches[0]!.verdict}: ${r.patches[0]!.checks.at(-1)!.detail}`;
    };
    expect(await detail("REPORT zr.\nDATA lv_matnr(18).\nWRITE lv_matnr.")).toBe("unproven: The statement is outside of any method, form or function.");
    expect(await detail("REPORT zr.\nFORM f.\nDATA lv_matnr(18).\nENDFORM.")).toBe("unproven: The statement is a declaration, and nothing follows it.");
    expect(await detail("REPORT zr.\nFORM f.\nDATA lv_matnr(18).\nWRITE: lv_matnr, 'a'.\nENDFORM.")).toBe("unproven: The statement is a declaration, and nothing follows it.");
    expect(await detail("REPORT zr.\nFORM f.\nDATA lv_matnr(18).\nWRITE lv_matnr.\nENDFORM.")).toBe("unproven: No unit test runs the changed statement.");
  });
});

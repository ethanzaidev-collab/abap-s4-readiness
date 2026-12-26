import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, test } from "vitest";
import { analyse } from "../src/engine.js";
import { diffFiles } from "../src/fix/diff.js";
import { fix, type FixResult } from "../src/fix/gate.js";
import { loadWorld, runUnitTests, type TestRun, type World } from "../src/fix/harness.js";
import { parse, readFolder, type SourceFile } from "../src/load.js";

/** The sample package before and after, really executed. */

const legacy = readFolder("abap/legacy");
const migrated = readFolder("abap/migrated");
const ecc = loadWorld("abap/worlds/ecc");
const s4 = loadWorld("abap/worlds/s4");
const names = (r: TestRun): string[] => r.failed.map((f) => f.test.replace(/^.*->/, "")).sort();

/** What each group of findings breaks, and nothing else. */
const BROKEN = {
  "the material number is cut": ["bar_code_holds_whole_number", "label_shows_whole_number"],
  "the write to MSEG is lost": ["remark_replaces_text"],
  "KONV is empty": ["condition_of_first_item", "condition_of_last_item", "net_value_adds_all_items"],
  "the order is another one": ["each_document_once", "first_receipt_is_earliest"],
  "a database view is not redirected": ["items_are_counted"],
  "VBUK and VBUP have no rows for new orders": ["new_order_is_completed", "open_items_of_new_order", "open_orders_of_customer"],
};

describe("the old code", () => {
  test("passes all of its tests in the ECC-like world", async () => {
    const r = await runUnitTests(legacy, ecc);
    expect([r.complete, r.failed, r.passed.length]).toEqual([true, [], 19]);
  });
  test("fails in the S/4-like world exactly where the findings say so", async () => {
    const r = await runUnitTests(legacy, s4);
    expect([r.complete, r.passed.length]).toEqual([true, 7]);
    expect(names(r)).toEqual(Object.values(BROKEN).flat().sort());
  });
});

describe("the migrated code", () => {
  test("passes the same tests in the S/4-like world", async () => {
    const r = await runUnitTests(migrated, s4);
    expect([r.complete, r.failed, r.passed.length]).toEqual([true, [], 19]);
  });
  test("has not one character changed in its tests", () => {
    const tests = (list: SourceFile[]): SourceFile[] => list.filter((f) => f.name.includes("testclasses"));
    expect(tests(migrated)).toEqual(tests(legacy));
    expect(tests(legacy)).toHaveLength(5);
  });
  test("has only findings left that say that the code works", async () => {
    const left = analyse(await parse(migrated)).findings;
    expect(new Set(left.map((f) => f.effect))).toEqual(new Set(["slower"]));
  });
});

describe("s4r fix on the old code", () => {
  let result: FixResult;
  beforeAll(async () => {
    result = await fix(legacy, s4);
  });

  test("proves eight patches and holds back the one no test runs", () => {
    expect(result.patches.map((p) => `${p.verdict} ${p.finding.rule} ${p.finding.file}:${p.finding.range.startRow}`)).toEqual([
      "accepted material-number-length zcl_od_label.clas.abap:23",
      "accepted material-number-length zcl_od_label.clas.abap:31",
      "accepted konv-read zcl_od_price.clas.abap:35",
      "accepted implicit-order zcl_od_price.clas.abap:55",
      "accepted konv-read zcl_od_price.clas.abap:55",
      "accepted implicit-order zcl_od_receipt.clas.abap:64",
      "accepted status-tables zcl_od_status.clas.abap:32",
      "accepted status-tables zcl_od_status.clas.abap:40",
      "unproven database-hints zod_cockpit.prog.abap:19",
    ]);
  });
  test("each accepted patch is needed by at least one test", () => {
    for (const p of result.patches.filter((x) => x.verdict === "accepted")) expect(p.neededBy.length, p.title).toBeGreaterThan(0);
  });
  test("brings the green tests from 7 to 15, and the last four need a person", () => {
    expect([result.testsBefore!.passed.length, result.testsAfter!.passed.length]).toEqual([7, 15]);
    expect(names(result.testsAfter!)).toEqual(["first_receipt_is_earliest", "items_are_counted", "open_orders_of_customer", "remark_replaces_text"]);
  });
  test("gives the migrated files, where nothing else had to be done", () => {
    const text = (list: readonly SourceFile[], name: string): string => list.find((f) => f.name === name)!.text;
    for (const name of ["zcl_od_label.clas.abap", "zcl_od_price.clas.abap"]) expect(text(result.files, name)).toBe(text(migrated, name));
  });
  test("writes a patch that git accepts", () => {
    const folder = mkdtempSync(join(tmpdir(), "s4r-git-"));
    try {
      for (const f of legacy) writeFileSync(join(folder, f.name), f.text);
      writeFileSync(join(folder, "all.patch"), diffFiles(legacy, result.files));
      execFileSync("git", ["apply", "--verbose", "all.patch"], { cwd: folder, stdio: "pipe", env: { PATH: process.env["PATH"], GIT_CEILING_DIRECTORIES: tmpdir() } });
      for (const f of result.files) expect(readFileSync(join(folder, f.name), "utf8")).toBe(f.text);
    } finally {
      rmSync(folder, { recursive: true });
    }
  });
});

describe("wrong patches do not get through the real gate", () => {
  const attempt = async (file: string, from: string, to: string, rule: string): Promise<string> => {
    const found = analyse(await parse(legacy)).findings.find((f) => f.rule === rule && f.file === file)!;
    const rows = legacy.find((f) => f.name === file)!.text.split("\n");
    const row = rows.findIndex((l, i) => i + 1 >= found.statement.startRow && l.includes(from));
    const col = rows[row]!.indexOf(from) + 1;
    const edits = [{ file, startRow: row + 1, startCol: col, endRow: row + 1, endCol: col + from.length, text: to }];
    const p = (await fix(legacy, s4, [{ finding: found, title: "wrong", edits }])).patches[0]!;
    return `${p.verdict}: ${p.checks.find((c) => !c.ok)?.detail ?? "all passed"}`;
  };
  test("the status from a table where the number does not exist", async () => {
    // Plausible, parses, removes the finding. LIKP is not even in the stub dictionary.
    expect(await attempt("zcl_od_status.clas.abap", "vbuk", "likp", "status-tables")).toMatch(/^rejected: The code could not be translated/);
  });
  test("a field name that is wrong", async () => {
    expect(await attempt("zcl_od_status.clas.abap", "gbstk FROM vbuk", "gbsta FROM vbak", "status-tables")).toMatch(/^rejected: The code could not be translated/);
  });
  test("the status compared with the wrong value breaks a test that was green", async () => {
    expect(await attempt("zcl_od_status.clas.abap", "SELECT SINGLE gbstk FROM vbuk INTO lv_gbstk WHERE vbeln = iv_vbeln.", "SELECT SINGLE gbstk FROM vbak INTO lv_gbstk WHERE vbeln <> iv_vbeln.", "status-tables")).toMatch(/^rejected: Red now, green before/);
  });
});

describe("code under test is kept in", () => {
  const run = (method: string, limitMs?: number): Promise<TestRun> => {
    const world: World = { ...ecc, files: [] };
    return runUnitTests(
      [
        { name: "zcl_x.clas.abap", text: `CLASS zcl_x DEFINITION PUBLIC.\n PUBLIC SECTION.\n  METHODS m.\nENDCLASS.\nCLASS zcl_x IMPLEMENTATION.\n METHOD m.\n${method}\n ENDMETHOD.\nENDCLASS.\n` },
        { name: "zcl_x.clas.testclasses.abap", text: "CLASS ltcl DEFINITION FOR TESTING RISK LEVEL HARMLESS DURATION SHORT FINAL.\n PRIVATE SECTION.\n  METHODS t FOR TESTING.\nENDCLASS.\nCLASS ltcl IMPLEMENTATION.\n METHOD t.\n  DATA o TYPE REF TO zcl_x.\n  CREATE OBJECT o.\n  o->m( ).\n ENDMETHOD.\nENDCLASS.\n" },
      ],
      world,
      limitMs,
    );
  };
  test("it runs at all", async () => {
    expect(await run("  WRITE 'x'.")).toEqual({ complete: true, passed: ["ZCL_X: ltcl->t"], failed: [] });
  });
  test("JavaScript inside of ABAP is not executed", async () => {
    expect((await run("  WRITE '@KERNEL process.exit(0);'.")).problem).toContain("which would run JavaScript");
    // Put together from two literals, it passes the first look and is stopped by the translator or does nothing.
    const split = await run("  WRITE '@KER' & 'NEL throw new Error(1);'.");
    expect(split.failed).toEqual([]);
  });
  test("a class with a standard name is refused, because the library may run JavaScript", async () => {
    const r = await runUnitTests([{ name: "cl_evil.clas.abap", text: "CLASS cl_evil DEFINITION PUBLIC. ENDCLASS. CLASS cl_evil IMPLEMENTATION. ENDCLASS." }], ecc);
    expect(r.problem).toContain("standard object");
  });
  test("printing what the runner prints does not make a red test green", async () => {
    const r = await run("  WRITE / 'ZCL_X: running ltcl->t'.\n  ASSERT 1 = 2.");
    expect([r.passed, r.failed.length]).toEqual([[], 1]);
  });
  test("ending the program early is not a pass", async () => {
    const r = await run("  LEAVE PROGRAM.");
    expect(r.passed.length === 0 || !r.complete).toBe(true);
  });
  test("an endless loop is stopped", async () => {
    const r = await run("  WHILE 1 = 1.\n  ENDWHILE.", 3000);
    expect(r).toEqual({ complete: false, passed: [], failed: [], problem: "The tests did not end within 3 seconds." });
  });
  test("files outside cannot be written, and the environment is empty", async () => {
    const secret: World = { ...ecc, files: [], setup: `import { writeFileSync, readFileSync } from "node:fs";\nexport async function setup() {
      let out = Object.keys(process.env).join(",") + ";";
      try { writeFileSync("x.txt", "x"); out += "wrote;"; } catch (e) { out += e.code + ";"; }
      try { readFileSync("/etc/passwd"); out += "read;"; } catch (e) { out += e.code + ";"; }
      try { (await import("node:child_process")).execSync("id"); out += "ran"; } catch (e) { out += e.code; }
      throw new Error(out);
    }` };
    process.env["S4R_TEST_SECRET"] = "hush";
    const plain = [{ name: "zcl_y.clas.abap", text: "CLASS zcl_y DEFINITION PUBLIC.\nENDCLASS.\nCLASS zcl_y IMPLEMENTATION.\nENDCLASS.\n" }];
    const r = await runUnitTests(plain, secret);
    delete process.env["S4R_TEST_SECRET"];
    expect(r.complete).toBe(false);
    expect(r.problem).toContain("PATH;ERR_ACCESS_DENIED;ERR_ACCESS_DENIED;ERR_ACCESS_DENIED");
  });
});

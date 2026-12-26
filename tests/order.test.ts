import { beforeAll, describe, expect, test } from "vitest";
import { analyse } from "../src/engine.js";
import { applyEdits } from "../src/fix/edits.js";
import { runUnitTests, type World } from "../src/fix/harness.js";
import { parse, type SourceFile } from "../src/load.js";
import type { Finding } from "../src/model.js";

/**
 * Is the rule implicit-order right? The judge here is not a second opinion on
 * paper but the code itself. Random programs are translated and run twice, on a
 * database that returns rows in the order of the key and on one that does not.
 * If a program prints something else the second time, it counts on the order,
 * and the rule must have reported it. After the patches it must print the same.
 */

const PROGRAMS = Number(process.env["S4R_PROGRAMS"] ?? 240);
const SEED = Number(process.env["S4R_SEED"] ?? 20261226);

/** Small and repeatable, so that a failure can be run again. */
function random(seed: number): (n: number) => number {
  let s = seed;
  return (n) => {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    return Math.floor((s / 2 ** 32) * n);
  };
}

const FILL = [
  "SELECT a b FROM zgen INTO TABLE @T.",
  "SELECT a b FROM zgen INTO TABLE @T WHERE a > 1.",
  "SELECT a b FROM zgen APPENDING TABLE @T WHERE b = 7.",
  "SELECT a b FROM zgen INTO TABLE @T ORDER BY a b.",
  "SELECT a b FROM zgen INTO CORRESPONDING FIELDS OF TABLE @T.",
];
const CHANGE = [
  "SORT @T BY a b.",
  "SORT @T BY b a.",
  "CLEAR @T.",
  "REFRESH @T.",
  "@O = @T.",
  "APPEND LINES OF @T TO @O.",
  "INSERT LINES OF @O INTO TABLE @T.",
  "DELETE @T WHERE b = 7.",
  "ts = @T.",
];
// What is read is a value that does not depend on which of several equal rows is found.
const USE = [
  "READ TABLE @T INTO ls WITH KEY a = 3 BINARY SEARCH. rv = |{ rv }/{ sy-subrc }|.",
  "READ TABLE @T INTO ls WITH KEY a = 2 b = 5 BINARY SEARCH. rv = |{ rv }/{ sy-subrc }|.",
  "DELETE ADJACENT DUPLICATES FROM @T COMPARING a. rv = |{ rv }/{ lines( @T ) }|.",
  "DELETE ADJACENT DUPLICATES FROM @T COMPARING a b. rv = |{ rv }/{ lines( @T ) }|.",
  "CLEAR ls. READ TABLE @T INTO ls INDEX 1. rv = |{ rv }/{ ls-a }{ ls-b }|.",
  "LOOP AT @T INTO ls. AT NEW a. lv = lv + 1. ENDAT. ENDLOOP. rv = |{ rv }/{ lv }|.",
];
const NEUTRAL = [
  "LOOP AT @T INTO ls. lv = lv + ls-b. ENDLOOP. rv = |{ rv }/{ lv }|.",
  "rv = |{ rv }/{ lines( @T ) }|.",
  "READ TABLE @T INTO ls WITH KEY a = 3 b = 7. rv = |{ rv }/{ sy-subrc }|.",
  "CLEAR ls. READ TABLE ts INTO ls INDEX 1. rv = |{ rv }/{ ls-a }{ ls-b }|.",
];

function program(next: (n: number) => number): string[] {
  const pick = (list: string[]): string => {
    const [t, o] = next(3) === 0 ? ["lt_two", "lt_one"] : ["lt_one", "lt_two"];
    return list[next(list.length)]!.replaceAll("@T", t).replaceAll("@O", o);
  };
  const lines = [pick(FILL)];
  for (let i = 0, n = 1 + next(4); i < n; i++) lines.push(pick([FILL, CHANGE, CHANGE, USE, NEUTRAL][next(5)]!));
  lines.push(pick(next(4) === 0 ? NEUTRAL : USE));
  return lines;
}

const next = random(SEED);
const programs = Array.from({ length: PROGRAMS }, () => program(next));

const source = (bodies: string[][]): string => `CLASS zcl_gen DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_row, a TYPE zgen-a, b TYPE zgen-b, END OF ty_row.
    TYPES tt_row TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
    TYPES tt_sorted TYPE SORTED TABLE OF ty_row WITH NON-UNIQUE KEY a b.
${bodies.map((_, i) => `    METHODS m${i} RETURNING VALUE(rv) TYPE string.`).join("\n")}
ENDCLASS.
CLASS zcl_gen IMPLEMENTATION.
${bodies
  .map(
    (b, i) => `  METHOD m${i}.
    DATA lt_one TYPE tt_row.
    DATA lt_two TYPE tt_row.
    DATA ts TYPE tt_sorted.
    DATA ls TYPE ty_row.
    DATA lv TYPE i.
${b.map((l) => `    ${l}`).join("\n")}
  ENDMETHOD.`,
  )
  .join("\n")}
ENDCLASS.
`;

/** The assertion always fails, and its message says what the method returned. */
const probes = `CLASS ltcl_gen DEFINITION FINAL FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
${programs.map((_, i) => `    METHODS t${i} FOR TESTING.`).join("\n")}
ENDCLASS.
CLASS ltcl_gen IMPLEMENTATION.
${programs
  .map(
    (_, i) => `  METHOD t${i}.
    DATA lo TYPE REF TO zcl_gen.
    CREATE OBJECT lo.
    cl_abap_unit_assert=>assert_equals( act = lo->m${i}( ) exp = 'never' ).
  ENDMETHOD.`,
  )
  .join("\n")}
ENDCLASS.
`;

const table = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0"><asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0"><asx:values>
<DD02V><TABNAME>ZGEN</TABNAME><DDLANGUAGE>E</DDLANGUAGE><TABCLASS>TRANSP</TABCLASS><CONTFLAG>A</CONTFLAG></DD02V>
<DD03P_TABLE>${["A", "B"].map((f, i) => `<DD03P><TABNAME>ZGEN</TABNAME><FIELDNAME>${f}</FIELDNAME><POSITION>000${i + 1}</POSITION><KEYFLAG>X</KEYFLAG><NOTNULL>X</NOTNULL><DATATYPE>NUMC</DATATYPE><LENG>000001</LENG></DD03P>`).join("")}</DD03P_TABLE>
</asx:values></asx:abap></abapGit>`;

const ROWS = [[1, 5], [1, 7], [2, 4], [2, 5], [2, 7], [3, 5], [3, 7], [4, 2]];

const world = (name: string, select: string): World => ({
  name,
  about: "",
  files: [{ name: "zgen.tabl.xml", text: table }],
  setup: `import { SQLiteDatabaseClient } from "@abaplint/database-sqlite";
class Client extends SQLiteDatabaseClient { async select(options) { const { rows } = await super.select(options); ${select} } }
export async function setup(abap, schemas) {
  const client = new Client();
  abap.context.databaseConnections["DEFAULT"] = client;
  await client.connect();
  await client.execute(schemas.sqlite);
  await client.execute("INSERT INTO zgen VALUES ${ROWS.map(([a, b]) => `('${a}','${b}')`).join(",")}");
}`,
});
const byKey = world("by key", "return { rows };");
// Turned around, and neighbours pulled apart, unless the program asked for an order.
const mixed = world("mixed", "if (/ ORDER BY /i.test(options.select)) return { rows }; rows.reverse(); return { rows: [...rows.filter((_, i) => i % 2 === 0), ...rows.filter((_, i) => i % 2 === 1)] };");

const files = (text: string): SourceFile[] => [{ name: "zcl_gen.clas.abap", text }, { name: "zcl_gen.clas.testclasses.abap", text: probes }];

async function results(list: SourceFile[], w: World): Promise<string[]> {
  const run = await runUnitTests(list, w);
  expect(run.problem).toBeUndefined();
  expect(run.failed).toHaveLength(PROGRAMS);
  const by = new Map(run.failed.map((f) => [f.test, f.message]));
  return programs.map((_, i) => /got '(.*)'$/.exec(by.get(`ZCL_GEN: ltcl_gen->t${i}`) ?? "")?.[1] ?? "?");
}

const methodOf = (text: string, row: number): number =>
  Number(/METHOD m(\d+)/.exec(text.split("\n").slice(0, row).findLast((l) => l.includes("  METHOD m")) ?? "")?.[1]);

describe("implicit-order, judged by running the code", () => {
  const text = source(programs);
  let findings: Finding[] = [];
  let flagged = new Set<number>();
  let differs = new Set<number>();

  beforeAll(async () => {
    findings = analyse(await parse(files(text))).findings;
    flagged = new Set(findings.map((f) => methodOf(text, f.range.startRow)));
    const [a, b] = await Promise.all([results(files(text), byKey), results(files(text), mixed)]);
    differs = new Set(programs.flatMap((_, i) => (a[i] === b[i] ? [] : [i])));
  });

  test("the programs are a fair mix", () => {
    expect(findings.every((f) => f.rule === "implicit-order")).toBe(true);
    expect(differs.size).toBeGreaterThan(PROGRAMS / 5);
    expect(programs.length - flagged.size).toBeGreaterThan(PROGRAMS / 5);
  });

  test("whatever prints something else on the other database is reported", () => {
    const missed = [...differs].filter((i) => !flagged.has(i));
    expect(missed.map((i) => programs[i])).toEqual([]);
  });

  test("most of what is reported really does print something else", () => {
    const real = [...flagged].filter((i) => differs.has(i)).length;
    console.log(`implicit-order on ${PROGRAMS} random programs: ${differs.size} depend on the order, ${flagged.size} reported, ${real} of these depend on it`);
    expect(real / flagged.size).toBeGreaterThan(0.6);
    // The figures in the README.
    if (SEED === 20261226 && PROGRAMS === 240) expect([differs.size, flagged.size, real]).toEqual([68, 96, 68]);
  });

  test("a patched program prints the same on both", async () => {
    const fixable = new Set([...flagged].filter((i) => findings.filter((f) => methodOf(text, f.range.startRow) === i).every((f) => f.fix !== undefined)));
    expect(fixable.size).toBeGreaterThan(20);
    const patched = applyEdits(files(text), findings.flatMap((f) => f.fix?.edits ?? []));
    const [a, b, before] = await Promise.all([results(patched, byKey), results(patched, mixed), results(files(text), byKey)]);
    const open = [...fixable].filter((i) => a[i] !== b[i]);
    expect(open.map((i) => programs[i])).toEqual([]);
    // And it prints what it used to print when the rows came in the order of the key.
    const changed = [...fixable].filter((i) => a[i] !== before[i]);
    expect(changed.map((i) => [programs[i], before[i], a[i]])).toEqual([]);
  });
});

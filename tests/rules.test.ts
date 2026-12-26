import { describe, expect, test } from "vitest";
import { analyse } from "../src/engine.js";
import { parse } from "../src/load.js";
import { RULES } from "../src/rules/index.js";
import { SOURCES } from "../src/sources.js";
import { at, body, check, patched } from "./helpers.js";

const rules = async (lines: string): Promise<string[]> => (await body(lines)).map((f) => f.rule);

describe("names that look alike", () => {
  test("an internal table hides the database table only where ABAP says so", async () => {
    const itab = "DATA konv TYPE TABLE OF konv WITH HEADER LINE. DATA ls TYPE konv.";
    expect(await rules(`${itab} MODIFY konv FROM ls. MODIFY konv. DELETE konv. DELETE konv FROM 3. DELETE konv WHERE kposn = 1. APPEND ls TO konv.`)).toEqual([]);
    expect(await rules(`${itab} UPDATE konv SET kwert = 0. INSERT konv FROM ls. DELETE FROM konv. MODIFY konv FROM TABLE konv.`)).toEqual(Array(4).fill("konv-write"));
  });
  test("a short MODIFY means the database only with TABLES", async () => {
    expect(await rules("TABLES bsis. MODIFY bsis.")).toEqual(["fi-index-write"]);
    expect(await rules("MODIFY bsis.")).toEqual([]);
    expect(await rules("DATA bsis TYPE TABLE OF bsis WITH HEADER LINE. MODIFY bsis.")).toEqual([]);
  });
  test("types, literals and comments are not accesses", async () => {
    expect(await rules(`DATA ls TYPE konv. DATA lt TYPE TABLE OF mseg. TYPES ty TYPE vbuk-gbstk. WRITE 'SELECT * FROM konv'. "SELECT * FROM konv.\n* UPDATE mseg SET sgtxt = 'x'.\n`)).toEqual([]);
  });
  test("a result named like a table is not that table", async () => {
    expect(await rules("SELECT vbeln FROM vbak INTO TABLE @DATA(konv). SELECT * FROM @konv AS konv INTO TABLE @DATA(lt). WITH +konv AS ( SELECT vbeln FROM vbak ) SELECT * FROM +konv INTO TABLE @DATA(l2).")).toEqual([]);
  });
});

describe("dynamic table names", () => {
  test("a literal, a constant and a join in a literal are read", async () => {
    expect(await rules("SELECT * FROM ('konv') INTO TABLE lt.")).toEqual(["konv-read"]);
    expect(await rules("CONSTANTS gc TYPE c LENGTH 4 VALUE 'KONV'. SELECT * FROM (gc) INTO TABLE lt.")).toEqual(["konv-read"]);
    expect(await rules("SELECT * FROM ('vbak AS h INNER JOIN vbuk AS s ON s~vbeln = h~vbeln') INTO TABLE lt.")).toEqual(["status-tables"]);
  });
  test("a variable is not guessed at", async () => {
    expect(await rules("DATA gv TYPE tabname VALUE 'KONV'. SELECT * FROM (gv) INTO TABLE lt.")).toEqual([]);
  });
});

describe("konv-read", () => {
  const plan = async (lines: string): Promise<string | undefined> => {
    const f = (await body(lines, "konv-read"))[0]!;
    return f.fix?.title ?? f.noFix?.slice(0, 20);
  };
  test("SELECT * into a table by position is left to a person", async () => {
    expect(await plan("SELECT * FROM konv INTO TABLE lt.")).toBe("SELECT * fills the t");
    expect(await plan("TABLES konv. SELECT * FROM konv WHERE knumv = '1'. ENDSELECT.")).toBe("SELECT * fills the t");
  });
  test("SELECT * by name, or in a subquery, can be patched", async () => {
    expect(await plan("SELECT * FROM konv INTO CORRESPONDING FIELDS OF TABLE lt.")).toBe("Read V_KONV instead of KONV");
    expect(await plan("SELECT vbeln FROM vbak INTO TABLE lt WHERE EXISTS ( SELECT * FROM konv WHERE knumv = vbak~knumv ).")).toBe("Read V_KONV instead of KONV");
  });
  test("the prefix of the fields follows the table, an alias stays", async () => {
    expect(await patched("REPORT z.\nSELECT konv~kposn FROM vbak INNER JOIN konv ON konv~knumv = vbak~knumv INTO TABLE lt WHERE konv~kschl = 'KONV'.")).toBe(
      "REPORT z.\nSELECT v_konv~kposn FROM vbak INNER JOIN v_konv ON v_konv~knumv = vbak~knumv INTO TABLE lt WHERE v_konv~kschl = 'KONV'.",
    );
    expect(await patched("REPORT z.\nSELECT k~kposn FROM KONV AS k INTO TABLE lt.")).toBe("REPORT z.\nSELECT k~kposn FROM V_KONV AS k INTO TABLE lt.");
  });
});

describe("status-tables", () => {
  const home = async (declaration: string, select: string): Promise<string> => {
    const f = (await body(`${declaration} ${select}`, "status-tables"))[0]!;
    return /from (\w+)/.exec(f.fix?.title ?? "")?.[1] ?? "-";
  };
  const header = "SELECT SINGLE gbstk FROM vbuk INTO lv WHERE vbeln = x.";
  test.each([
    ["DATA x TYPE vbeln_va.", "VBAK"], ["DATA x TYPE vbak-vbeln.", "VBAK"], ["DATA x LIKE vbap-vbeln.", "VBAK"],
    ["DATA x TYPE vbeln_vl.", "LIKP"], ["DATA x TYPE lips-vbeln.", "LIKP"],
    ["DATA x TYPE vbeln_vf.", "VBRK"], ["DATA x TYPE vbrk-vbeln.", "VBRK"],
    ["TYPES ty TYPE vbeln_vl. TYPES t2 TYPE ty. DATA x TYPE t2.", "LIKP"],
    ["DATA x TYPE vbeln.", "-"], ["DATA x TYPE c LENGTH 10.", "-"], ["DATA x TYPE vbfa-vbelv.", "-"], ["", "-"],
  ])("%s", async (declaration, expected) => {
    expect(await home(declaration, header)).toBe(expected);
  });
  test("the number can be a component, a row or a header line", async () => {
    const select = (n: string): string => `SELECT SINGLE gbstk FROM vbuk INTO lv WHERE vbeln = ${n}.`;
    expect(await home("DATA ls TYPE likp.", select("ls-vbeln"))).toBe("LIKP");
    expect(await home("DATA lt TYPE TABLE OF vbrk WITH HEADER LINE.", select("lt-vbeln"))).toBe("VBRK");
    expect(await home("DATA lt TYPE TABLE OF vbak.", "LOOP AT lt INTO DATA(ls). SELECT SINGLE gbstk FROM vbuk INTO @DATA(lv) WHERE vbeln = @ls-vbeln. ENDLOOP.")).toBe("VBAK");
    expect(await home("FIELD-SYMBOLS <f> TYPE likp.", select("<f>-vbeln"))).toBe("LIKP");
    expect(await home("DATA lt TYPE TABLE OF likp.", "SELECT vbeln gbstk FROM vbuk INTO TABLE gt FOR ALL ENTRIES IN lt WHERE vbeln = lt-vbeln.")).toBe("LIKP");
  });
  test("items of a billing document have no known home", async () => {
    expect(await home("DATA x TYPE vbeln_vf.", "SELECT gbsta FROM vbup INTO TABLE lt WHERE vbeln = x.")).toBe("-");
    expect(await home("DATA x TYPE vbeln_vl.", "SELECT gbsta FROM vbup INTO TABLE lt WHERE vbeln = x.")).toBe("LIPS");
  });
  test("joins, SELECT * and other fields are left to a person", async () => {
    const x = "DATA x TYPE vbeln_va.";
    expect(await home(x, "SELECT * FROM vbuk INTO TABLE lt WHERE vbeln = x.")).toBe("-");
    expect(await home(x, "SELECT SINGLE vbtyp FROM vbuk INTO lv WHERE vbeln = x.")).toBe("-");
    expect(await home(x, "SELECT SINGLE gbstk FROM vbuk INTO lv WHERE vbeln = x AND vbtyp = 'C'.")).toBe("-");
    expect(await home(x, "SELECT s~gbstk FROM vbak AS h INNER JOIN vbuk AS s ON s~vbeln = h~vbeln INTO TABLE lt WHERE h~vbeln = x.")).toBe("-");
    expect(await home(x, "SELECT SINGLE gbstk FROM vbuk INTO lv WHERE vbeln <> x.")).toBe("-");
  });
});

describe("condition-vakey", () => {
  test.each(["KONH", "NACH", "KOND3", "KONDN", "KONHM", "J_3GPRLHD", "WIND"])("%s", async (t) => {
    expect(await rules(`SELECT vakey FROM ${t} INTO TABLE lt.`)).toEqual(["condition-vakey"]);
    expect(await rules(`SELECT knumh FROM ${t} INTO TABLE lt WHERE vadat = 'A'.`)).toEqual(["condition-vakey"]);
    expect(await rules(`DATA lv TYPE ${t}-vakey.`)).toEqual(["condition-vakey"]);
    expect(await rules(`DATA ls TYPE ${t}. ls-vakey = 'A'.`)).toEqual(["condition-vakey"]);
    expect(await rules(`SELECT knumh kschl FROM ${t} INTO TABLE lt.`)).toEqual([]);
  });
  test("the field of another table in a join is not meant", async () => {
    expect(await rules("SELECT z~vakey h~knumh FROM konh AS h INNER JOIN zkeys AS z ON z~knumh = h~knumh INTO TABLE lt.")).toEqual([]);
    expect(await rules("SELECT h~vakey FROM konh AS h INNER JOIN zkeys AS z ON z~knumh = h~knumh INTO TABLE lt.")).toEqual(["condition-vakey"]);
  });
});

describe("material-number-length", () => {
  const T = "DATA ls TYPE mara.";
  test.each([
    ["DATA x TYPE c LENGTH 18.", 1], ["DATA x(18) TYPE c.", 1], ["DATA x(18).", 1], ["DATA x TYPE char18.", 1],
    ["TYPES ty TYPE c LENGTH 18. DATA x TYPE ty.", 1],
    ["DATA x TYPE c LENGTH 17.", 0], ["DATA x TYPE c LENGTH 40.", 0], ["DATA x TYPE n LENGTH 18.", 0], ["DATA x TYPE matnr.", 0], ["DATA x TYPE string.", 0],
  ])("%s", async (declaration, n) => {
    expect(await rules(`${T} ${declaration} x = ls-matnr.`)).toHaveLength(n);
    expect(await rules(`${T} ${declaration} MOVE ls-matnr TO x.`)).toHaveLength(n);
    expect(await rules(`${T} ${declaration} x = ls-ernam.`)).toHaveLength(0);
    expect(await rules(`${T} ${declaration} SELECT SINGLE matnr FROM vbap INTO x WHERE vbeln = '1'.`)).toHaveLength(n);
    expect(await rules(`${T} ${declaration} SELECT SINGLE vbeln matnr FROM vbap INTO (lv, x) WHERE vbeln = '1'.`)).toHaveLength(n);
  });
  test("a local variable hides a global one of the same name", async () => {
    const program = "DATA gx(18). DATA ls TYPE mara. FORM a. DATA gx TYPE matnr. gx = ls-matnr. ENDFORM. FORM b. gx = sy-uname. ENDFORM.";
    expect(await rules(program)).toEqual([]);
  });
  test("one variable is reported once", async () => {
    expect(await rules(`${T} DATA x(18). x = ls-matnr. x = ls-matnr. x = ls-matnr.`)).toEqual(["material-number-length"]);
  });
  test("the patch keeps the rest of a chain", async () => {
    expect(await patched("REPORT z.\nDATA: a(5), x(18) TYPE c, b TYPE i.\nDATA ls TYPE mara.\nx = ls-matnr.")).toBe("REPORT z.\nDATA: a(5), x TYPE matnr, b TYPE i.\nDATA ls TYPE mara.\nx = ls-matnr.");
    expect(await patched("REPORT z.\ndata x type c length 18.\ndata ls type mara.\nx = ls-matnr.")).toBe("REPORT z.\ndata x type matnr.\ndata ls type mara.\nx = ls-matnr.");
  });
  test("a declaration with a VALUE and a component are left to a person", async () => {
    const value = (await body(`${T} DATA x(18) TYPE c VALUE 'A'. x = ls-matnr.`))[0]!;
    expect(value.fix).toBeUndefined();
    const component = (await body("TYPES: BEGIN OF ty, old_matnr TYPE c LENGTH 18, END OF ty."))[0]!;
    expect(component.noFix).toContain("moves everything behind it");
  });
  test("a cut is reported at 18 only, and patched only in an assignment", async () => {
    expect(await rules(`${T} x = ls-matnr(18). x = ls-matnr+0(18).`)).toHaveLength(2);
    expect(await rules(`${T} x = ls-matnr(10). x = ls-matnr+8(18). x = ls-ernam(18). x = sy-repid(18).`)).toHaveLength(0);
    expect((await body(`${T} CONCATENATE ls-matnr(18) 'A' INTO x.`))[0]!.fix).toBeUndefined();
    expect(await patched("REPORT z.\nDATA ls TYPE mara.\nx = ls-matnr+0(18).")).toBe("REPORT z.\nDATA ls TYPE mara.\nx = ls-matnr.");
  });
});

describe("implicit-order", () => {
  const S = "DATA: BEGIN OF ls, a TYPE vbap-vbeln, b TYPE vbap-posnr, END OF ls, lt LIKE TABLE OF ls.";
  const Q = "\nSELECT vbeln posnr FROM vbap INTO TABLE lt.\n";
  const count = async (rest: string, declare = S): Promise<number> => (await body(`${declare}${Q}${rest}`, "implicit-order")).length;
  test("what counts as relying on the order", async () => {
    for (const use of [
      "READ TABLE lt INTO ls WITH KEY a = '1' BINARY SEARCH.",
      "READ TABLE lt INTO ls INDEX 1.",
      "DELETE ADJACENT DUPLICATES FROM lt.",
      "DELETE ADJACENT DUPLICATES FROM lt COMPARING a.",
      "LOOP AT lt INTO ls. AT NEW a. ENDAT. ENDLOOP.",
      "LOOP AT lt INTO ls. AT END OF a. ENDAT. ENDLOOP.",
      "WRITE lt[ 1 ]-a.",
      "lt2 = lt. READ TABLE lt2 INTO ls INDEX 1.",
      "APPEND LINES OF lt TO lt2. READ TABLE lt2 INTO ls INDEX 1.",
    ]) expect([use, await count(use)]).toEqual([use, 1]);
  });
  test("and what does not", async () => {
    for (const use of [
      "SORT lt BY a. READ TABLE lt INTO ls WITH KEY a = '1' BINARY SEARCH.",
      "READ TABLE lt INTO ls WITH KEY a = '1'.",
      "READ TABLE lt INTO ls INDEX sy-tabix.",
      "LOOP AT lt INTO ls. AT FIRST. ENDAT. AT LAST. ENDAT. ENDLOOP.",
      "CLEAR lt. READ TABLE lt INTO ls INDEX 1.",
      "REFRESH lt. READ TABLE lt INTO ls INDEX 1.",
      "lt = other. READ TABLE lt INTO ls INDEX 1.",
      "PERFORM sort_it TABLES lt. READ TABLE lt INTO ls INDEX 1.",
      "LOOP AT lt INTO ls. ENDLOOP. LOOP AT zz INTO ls. AT NEW a. ENDAT. ENDLOOP.",
    ]) expect([use, await count(use)]).toEqual([use, 0]);
  });
  test("sorted and hashed tables keep their own order", async () => {
    for (const kind of ["SORTED TABLE OF vbap WITH UNIQUE KEY vbeln posnr", "HASHED TABLE OF vbap WITH UNIQUE KEY vbeln posnr"]) {
      expect(await count("READ TABLE lt INTO ls INDEX 1.", `DATA lt TYPE ${kind}.`)).toBe(0);
      expect(await count("READ TABLE lt INTO ls INDEX 1.", `TYPES tt TYPE ${kind}. DATA lt TYPE tt.`)).toBe(0);
    }
  });
  test("CLEAR on a table with a header line clears the header line", async () => {
    const h = "DATA lt TYPE TABLE OF vbap WITH HEADER LINE.";
    expect(await count("CLEAR lt. READ TABLE lt INDEX 1.", h)).toBe(1);
    expect(await count("CLEAR lt[]. READ TABLE lt INDEX 1.", h)).toBe(0);
  });
  test("the patch sorts by the key and then by the other columns", async () => {
    const text = `REPORT z.\n${S}\n  SELECT vbeln posnr FROM vbap INTO TABLE lt. "all\nREAD TABLE lt INTO ls WITH KEY b = '1' BINARY SEARCH.`;
    expect((await patched(text)).split("\n").slice(2, 4)).toEqual(['  SELECT vbeln posnr FROM vbap INTO TABLE lt. "all', "  SORT lt BY b a."]);
  });
  test("line ends stay as they are", async () => {
    const text = `REPORT z.\r\n${S}\r\nSELECT vbeln posnr FROM vbap INTO TABLE lt.\r\nREAD TABLE lt INTO ls WITH KEY a = '1' BINARY SEARCH.\r\n`;
    const out = await patched(text);
    expect(out).toContain("lt.\r\nSORT lt BY a b.\r\nREAD");
    expect(out.replaceAll("\r\n", "")).not.toMatch(/[\r\n]/);
  });
  test("no patch where one order cannot be right for certain", async () => {
    const reason = async (rest: string, declare = S, select = Q): Promise<string> => (await body(`${declare}${select}${rest}`, "implicit-order"))[0]?.noFix ?? "patch";
    expect(await reason("READ TABLE lt INTO ls WITH KEY a = 1 BINARY SEARCH. READ TABLE lt INTO ls WITH KEY b = 1 BINARY SEARCH.")).toContain("different keys");
    expect(await reason("READ TABLE lt INTO ls WITH KEY a = 1 BINARY SEARCH.", "DATA lt TYPE TABLE OF vbap.", "\nSELECT * FROM vbap INTO TABLE lt.\n")).toContain("if that identifies a row");
    expect(await reason("READ TABLE lt INTO ls WITH KEY (f) = 1 BINARY SEARCH.")).toContain("plain field names");
    expect(await reason("DELETE ADJACENT DUPLICATES FROM lt.")).toContain("table key");
    expect(await reason("DELETE ADJACENT DUPLICATES FROM lt COMPARING a. READ TABLE lt INTO ls WITH KEY a = 1 b = 2 BINARY SEARCH.")).toBe("patch");
  });
});

describe("native-sql", () => {
  test("tables whose data has moved are named, host variables are not", async () => {
    const effect = async (sql: string): Promise<string> => (await body(`EXEC SQL.\n${sql}\nENDEXEC.`))[0]!.effect;
    expect(await effect("SELECT a INTO :x FROM SAPR3.MSEG WHERE b = 1")).toBe("wrong-result");
    expect(await effect('SELECT a INTO :x FROM "KONV" WHERE b = 1')).toBe("wrong-result");
    expect(await effect("SELECT a INTO :mseg FROM zorders WHERE b = 1")).toBe("check");
    expect(await effect("SELECT a INTO :x FROM zmseg WHERE b = 1")).toBe("check");
  });
  test("ADBC in all the ways to create it", async () => {
    expect(await rules("DATA o TYPE REF TO cl_sql_statement. CREATE OBJECT o.")).toEqual(["native-sql"]);
    expect(await rules("DATA o TYPE REF TO cl_sql_connection. o = cl_sql_connection=>get_connection( ).")).toEqual(["native-sql"]);
    expect(await rules("DATA(o) = NEW cl_sql_prepared_statement( `SELECT 1` ).")).toEqual(["native-sql"]);
    expect(await rules("DATA o TYPE REF TO zcl_sql_statement. CREATE OBJECT o. DATA x TYPE REF TO cl_sql_statement.")).toEqual([]);
  });
});

describe("database-hints", () => {
  test("only what is meant for another database goes", async () => {
    const q = "REPORT z.\nSELECT * FROM t INTO TABLE lt";
    expect(await patched(`${q}\n  %_HINTS ORACLE 'A'.`)).toBe(`${q}.`);
    expect(await patched(`${q} %_HINTS HDB 'A' ORACLE 'B'.`)).toBe(`${q} %_HINTS HDB 'A'.`);
    expect(await patched(`${q} %_HINTS ORACLE 'B' HDB 'A'.`)).toBe(`${q} %_HINTS HDB 'A'.`);
    expect(await patched(`${q} "why\n  %_HINTS ORACLE 'A'.`)).toBe(`${q} "why\n  .`);
  });
});

describe("views on moved tables", () => {
  const cds = async (from: string): Promise<string[]> =>
    at(await check(`define view entity ZV as select from vbak as h ${from} { key h.vbeln }`, "zv.ddls.asddls"));
  test("CDS views", async () => {
    expect(await cds("inner join konv as k on k.knumv = h.knumv")).toEqual(["view-not-redirected@1"]);
    expect(await cds("inner join vbap as i on i.vbeln = h.vbeln")).toEqual([]);
    expect(await cds("inner join prcd_elements as k on k.knumv = h.knumv")).toEqual([]);
  });
  test("projection and maintenance views are read through ABAP SQL", async () => {
    const view = (cls: string): string => `<abapGit><asx:abap xmlns:asx="http://www.sap.com/abapxml"><asx:values><DD25V><VIEWNAME>ZV</VIEWNAME><VIEWCLASS>${cls}</VIEWCLASS></DD25V><DD26V_TABLE><DD26V><VIEWNAME>ZV</VIEWNAME><TABNAME>MSEG</TABNAME></DD26V></DD26V_TABLE></asx:values></asx:abap></abapGit>`;
    expect((await check(view("D"), "zv.view.xml")).findings).toHaveLength(1);
    expect((await check(view("P"), "zv.view.xml")).findings).toHaveLength(0);
    expect((await check(view("C"), "zv.view.xml")).findings).toHaveLength(0);
  });
});

describe("macros", () => {
  test("a finding points to the call and is never patched", async () => {
    const r = await check("REPORT z.\nDEFINE m.\n  SELECT kposn FROM konv INTO TABLE lt WHERE knumv = &1.\nEND-OF-DEFINITION.\nm '1'.\nm '2'.");
    expect(at(r)).toEqual(["konv-read@5", "konv-read@6"]);
    expect(r.findings.every((f) => f.fix === undefined && f.noFix?.includes("macro") === true)).toBe(true);
  });
});

describe("suppressing a finding", () => {
  const q = "SELECT kposn FROM konv INTO TABLE lt.";
  test("needs the right rule and a reason", async () => {
    const good = await check(`REPORT z.\n${q} "s4r:ignore konv-read archive report, reads old rows only`);
    expect([good.findings.length, good.suppressed[0]?.reason]).toEqual([0, "archive report, reads old rows only"]);
    const above = await check(`REPORT z.\n* s4r:ignore konv-read: archive report\n${q}`);
    expect(above.findings).toHaveLength(0);
    const other = await check(`REPORT z.\n${q} "s4r:ignore konv-write no`);
    expect(other.findings).toHaveLength(1);
    const silent = await check(`REPORT z.\n${q} "s4r:ignore konv-read`);
    expect([silent.findings.length, silent.badSuppressions[0]?.text]).toEqual([1, "The reason is missing."]);
    const typo = await check(`REPORT z.\n${q} "s4r:ignore konv-reed because`);
    expect([typo.findings.length, typo.badSuppressions[0]?.text]).toEqual([1, 'There is no rule "konv-reed".']);
  });
  test("counts for one part of a chain, for a CDS view, and behind a literal with a quote", async () => {
    const chain = await check('REPORT z.\nDELETE FROM: konv WHERE knumv = 1, "s4r:ignore konv-write tidy up\n  konv WHERE knumv = 2,\n\n  konv WHERE knumv = 3.');
    // The comment also covers the line below it.
    expect([at(chain), chain.suppressed.length]).toEqual([["konv-write@5"], 2]);
    const cds = await check("// s4r:ignore view-not-redirected old rows only\ndefine view entity ZV as select from mseg { key mblnr }", "zv.ddls.asddls");
    expect([cds.findings.length, cds.suppressed.length]).toEqual([0, 1]);
    const quotes = await check(`REPORT z.\nWRITE: '"', 'it''s', |"|, \`"\`. ${q} "s4r:ignore konv-read reads the archive`);
    expect([quotes.findings.length, quotes.suppressed[0]?.reason]).toEqual([0, "reads the archive"]);
  });
  test("does not reach further than one line", async () => {
    expect((await check(`REPORT z.\n"s4r:ignore konv-read because\n\n${q}`)).findings).toHaveLength(1);
    expect((await check(`REPORT z.\n${q}\n"s4r:ignore konv-read because`)).findings).toHaveLength(1);
  });
  test("does not work from inside a literal", async () => {
    for (const quote of ["'", "`", "|"]) expect((await check(`REPORT z.\nWRITE ${quote}a"s4r:ignore konv-read because${quote}. ${q}`)).findings).toHaveLength(1);
  });
});

describe("the engine", () => {
  test("says what it could not read", async () => {
    const r = await check("REPORT z.\nSELECT FROM konv ,, nonsense here.\nWRITE 'a'.");
    expect(r.unread.map((u) => u.row)).toEqual([2]);
    const cds = await check("define view ZV as nonsense", "zv.ddls.asddls");
    expect(cds.unread).toHaveLength(1);
  });
  test("a fingerprint survives lines above it, and tells equal statements apart", async () => {
    const q = "SELECT kposn FROM konv INTO TABLE lt.\nCLEAR lt.\nSELECT kposn FROM konv INTO TABLE lt.";
    const a = (await check(`REPORT z.\n${q}`)).findings.map((f) => f.fingerprint);
    const b = (await check(`REPORT z.\nDATA lt TYPE TABLE OF konv.\n\n${q.toLowerCase()}`)).findings.map((f) => f.fingerprint);
    expect(b).toEqual(a);
    expect(new Set(a).size).toBe(2);
  });
  test("findings are in the order of the text, each of them once", async () => {
    const twice = await check("REPORT z.\nDEFINE m.\n  DELETE FROM konv WHERE knumv = &1.\n  DELETE FROM konv WHERE knumv = &1.\nEND-OF-DEFINITION.\nm '1'.");
    expect(at(twice)).toEqual(["konv-write@6"]);
    const r = await check("REPORT z.\nSELECT kposn FROM konv INTO TABLE lt. DELETE FROM mseg. DELETE FROM konv.\nREAD TABLE lt INTO ls INDEX 1.\nDATA lv_matnr(18).\nDELETE FROM bsis.");
    expect(at(r)).toEqual(["implicit-order@2", "konv-read@2", "material-document-write@2", "konv-write@2", "material-number-length@4", "fi-index-write@5"]);
    expect(r.findings.every((f) => "fix" in f !== "noFix" in f || f.effect === "slower")).toBe(true);
  });
  test("two runs give the same result", async () => {
    const files = [{ name: "zb.prog.abap", text: "REPORT zb. DELETE FROM konv." }, { name: "za.prog.abap", text: "REPORT za. DELETE FROM mseg." }];
    const one = analyse(await parse(files)).findings;
    const two = analyse(await parse([...files].reverse())).findings;
    expect(two).toEqual(one);
  });
  test("each rule has a source from SAP itself, and each source is used", () => {
    for (const r of RULES) expect(r.sources.some((s) => SOURCES[s].kind === "SAP documentation"), r.id).toBe(true);
    const used = new Set(RULES.flatMap((r) => r.sources));
    expect(Object.keys(SOURCES).filter((s) => !used.has(s as never))).toEqual([]);
    for (const s of Object.values(SOURCES)) expect(new URL(s.url).hostname).toMatch(/(^|\.)sap\.com$/);
  });
});

import { describe, expect, test } from "vitest";
import { analyse } from "../src/engine.js";
import { parse } from "../src/load.js";
import type { Finding } from "../src/model.js";
import { at, body, check, patched } from "./helpers.js";

/**
 * One rule says different things in different cases. A report that names the
 * wrong reason, or offers a patch where none is safe, is as bad as a wrong
 * finding, so each case is written down here with what has to come out.
 */

const only = async (code: string, rule: string): Promise<Finding> => {
  const found = await body(code, rule);
  expect(found.map((f) => f.rule), code).toEqual([rule]);
  return found[0]!;
};
const none = async (code: string): Promise<void> => {
  expect((await body(code)).map((f) => `${f.rule}: ${f.message}`), code).toEqual([]);
};

type Case = [code: string, effect: string, effort: string, message: string, advice: string, noFix: string | undefined];
const cases = (rule: string, list: Case[]): void => {
  test.each(list)(`${rule}: %s`, async (code, effect, effort, message, advice, noFix) => {
    const f = await only(code, rule);
    expect([f.effect, f.effort]).toEqual([effect, effort]);
    // A sentence that is given with its period has to be the last one.
    expect(f.message).toMatch(message.endsWith(".") ? new RegExp(`${message.replaceAll(".", "\\.")}$`) : message);
    expect(f.advice).toContain(advice);
    if (noFix === undefined) expect(f.noFix).toBeUndefined();
    else expect(f.noFix).toContain(noFix);
    expect(f.fix === undefined).toBe(noFix !== undefined);
  });
};

describe("what a finding says, and why there is no patch", () => {
  const VA = "DATA x TYPE vbeln_va.";
  cases("konv-read", [
    ["SELECT kposn FROM konv INTO TABLE lt.", "wrong-result", "small", "which is empty", "V_KONV", undefined],
    ["SELECT SINGLE FOR UPDATE kposn FROM konv INTO lv WHERE knumv = '1'.", "wrong-result", "small", "which is empty", "V_KONV", "FOR UPDATE does not work on a view"],
    ["SELECT kposn FROM ('KONV') INTO TABLE lt.", "wrong-result", "small", "which is empty", "V_KONV", "in a literal"],
  ]);
  cases("status-tables", [
    [`${VA} SELECT SINGLE gbstk FROM vbuk INTO lv WHERE vbeln = x.`, "wrong-result", "small", "Reads VBUK, which gets no rows for new documents", "Read the status", undefined],
    [`${VA} SELECT SINGLE * FROM vbuk INTO ls WHERE vbeln = x.`, "wrong-result", "medium", "Reads VBUK", "Read the status", "SELECT * would fill"],
    ["SELECT SINGLE gbstk FROM vbuk INTO lv WHERE vbeln = y.", "wrong-result", "medium", "VBAK, LIKP and VBRK", "Read the status", "does not say whether"],
    ["SELECT s~gbstk FROM vbak AS h INNER JOIN vbuk AS s ON s~vbeln = h~vbeln INTO TABLE lt.", "wrong-result", "medium", "Reads VBUK", "Read the status", "drop the join"],
    ["SELECT k~gbstk FROM vbuk AS k INNER JOIN vbup AS p ON p~vbeln = k~vbeln INTO TABLE lt.", "wrong-result", "medium", "Reads VBUK and VBUP", "Read the status", "Needs a decision"],
    [`${VA} SELECT vbeln FROM vbak INTO TABLE lt WHERE EXISTS ( SELECT vbeln FROM vbuk WHERE vbeln = x ).`, "wrong-result", "medium", "Reads VBUK", "Read the status", "in a subquery"],
    [`${VA} SELECT gbstk FROM vbuk WHERE vbeln = @x UNION SELECT gbstk FROM zold INTO TABLE @DATA(lt).`, "wrong-result", "medium", "Reads VBUK", "Read the status", "part of a UNION"],
    [`${VA} SELECT SINGLE gbstk FROM ('VBUK') INTO lv WHERE vbeln = x.`, "wrong-result", "medium", "Reads VBUK", "Read the status", "Needs a decision"],
    [`${VA} SELECT SINGLE FOR UPDATE gbstk FROM vbuk INTO lv WHERE vbeln = x.`, "wrong-result", "medium", "Reads VBUK", "Read the status", "Needs a decision"],
    [`${VA} SELECT (lt_fields) FROM vbuk INTO CORRESPONDING FIELDS OF TABLE lt WHERE vbeln = x.`, "wrong-result", "medium", "Reads VBUK", "Read the status", "only known at run time"],
    ["UPDATE vbup SET gbsta = 'C' WHERE vbeln = '1'.", "no-effect", "large", "Changes VBUP. The status that counts is in VBAP and LIPS", "Let the application set the status", "cannot be written past it"],
  ]);
  cases("fi-index-write", [
    ["DELETE FROM bsis WHERE bukrs = '1'.", "fails", "large", "Writes to BSIS, which is a view now", "accounting document", "Which posting"],
    ["DELETE FROM coep WHERE kokrs = '1'.", "no-effect", "large", "Writes to COEP. Reads are redirected to ACDOCA", "accounting document", "Which posting"],
  ]);
  cases("material-ledger-tables", [
    ["SELECT * FROM ckmlpp INTO TABLE lt.", "changed", "large", "SAP says that it must no longer be accessed", "CKMS_PERIOD_READ_WITH_ITAB", "another interface"],
    ["SELECT * FROM ckmlcr INTO TABLE lt.", "changed", "large", "SAP says that it must no longer be accessed", "CKMS_PERIOD_READ_WITH_ITAB", "another interface"],
    ["SELECT * FROM mlhd INTO TABLE lt.", "changed", "large", "From SAP S/4HANA 1909 on", "CKML_F_DOCUMENT_READ_MLHD", "another interface"],
    ["SELECT * FROM mlit INTO TABLE lt.", "changed", "large", "From SAP S/4HANA 1909 on", "CKML_F_DOCUMENT_READ_MLHD", "another interface"],
    ["SELECT * FROM ckmi1 INTO TABLE lt.", "changed", "large", "From SAP S/4HANA 1909 on", "no access function", "another interface"],
    ["SELECT * FROM mlkeph INTO TABLE lt.", "changed", "large", "SAP says that it must no longer be accessed", "no access function", "another interface"],
  ]);
  cases("replaced-transactions", [
    ["CALL TRANSACTION 'XD01'.", "changed", "medium", "Calls XD01, which leads to transaction BP.", "transaction BP", "other parameters"],
    ["CALL TRANSACTION 'MB01'.", "changed", "medium", "Calls MB01, which custom code should no longer use.", "BAPI_GOODSMVT_CREATE", "other parameters"],
    ["CALL TRANSACTION 'MB01' USING lt_bdc MODE 'N'.", "changed", "large", "The batch input was recorded for other screens", "BAPI_GOODSMVT_CREATE", "other parameters"],
    ["LEAVE TO TRANSACTION 'FD32'.", "fails", "medium", "not available any more", "UKM_BP", "other parameters"],
    ["CALL FUNCTION 'ABAP4_CALL_TRANSACTION' EXPORTING tcode = 'MB03' TABLES using_tab = lt_bdc.", "changed", "large", "The batch input was recorded", "MIGO_DIALOG", "other parameters"],
  ]);
  cases("native-sql", [
    ["EXEC SQL.\nSELECT a FROM mseg, ska1 WHERE b = 1\nENDEXEC.", "wrong-result", "medium", "Native SQL on MSEG. It is not redirected", "ABAP SQL", "not parsed"],
    ["EXEC SQL.\nSELECT a FROM bsid WHERE b = 1\nENDEXEC.", "check", "medium", "has to be checked", "ABAP SQL", "not parsed"],
    ["CREATE OBJECT o TYPE cl_sql_statement.", "check", "medium", "has to be checked", "ABAP SQL", "not parsed"],
  ]);
  const M = "DATA ls TYPE mara.";
  cases("material-number-length", [
    [`${M} DATA x(18). x = ls-matnr.`, "wrong-result", "small", "X takes a material number and has 18 characters", "TYPE matnr", undefined],
    ["DATA lv_matnr TYPE c LENGTH 18.", "wrong-result", "small", "LV_MATNR takes a material number", "TYPE matnr", undefined],
    [`${M} DATA x\n  TYPE c LENGTH 18. x = ls-matnr.`, "wrong-result", "small", "X takes", "TYPE matnr", "over several lines"],
    ["TYPES: BEGIN OF ty, matnr(18), END OF ty.", "wrong-result", "medium", "Component MATNR holds a material number in 18", "TYPE matnr", "moves everything behind it"],
    [`${M} TYPES: BEGIN OF ty, item(18), END OF ty. DATA l2 TYPE ty. l2-item = ls-matnr.`, "wrong-result", "medium", "Component ITEM holds", "TYPE matnr", "moves everything behind it"],
    [`${M} x = ls-matnr(18).`, "wrong-result", "small", "Cuts LS-MATNR at 18 characters", "Use the field as a whole", undefined],
    [`${M} x = ls-matnr(18) && 'A'.`, "wrong-result", "medium", "Cuts LS-MATNR", "Use the field as a whole", "part of a layout"],
  ]);
});

describe("nothing is patched that comes from a macro", () => {
  test.each([
    ["status-tables", "SELECT SINGLE gbstk FROM vbuk INTO lv WHERE vbeln = x."],
    ["database-hints", "SELECT * FROM t INTO TABLE lt %_HINTS ORACLE 'A'."],
    ["material-number-length", "DATA lv_matnr TYPE c LENGTH 18."],
    ["implicit-order", "SELECT vbeln FROM vbap INTO TABLE lt.\nREAD TABLE lt INTO lv INDEX 1."],
    ["implicit-order", "SELECT vbeln FROM vbap INTO TABLE lt.\nREAD TABLE lt INTO lv WITH KEY table_line = '1' BINARY SEARCH."],
  ])("%s: %s", async (rule, code) => {
    const r = await check(`REPORT z.\nDATA x TYPE vbeln_va.\nDATA ls TYPE mara.\nDATA lt TYPE TABLE OF vbeln.\nDEFINE m.\n${code}\nEND-OF-DEFINITION.\nm.`);
    const f = r.findings.filter((y) => y.rule === rule);
    expect(f).toHaveLength(1);
    expect([f[0]!.fix, f[0]!.noFix?.length ?? 0]).toEqual([undefined, expect.any(Number)]);
    expect(f[0]!.noFix).toBeTruthy();
  });
  test("a SELECT from a macro whose result is searched outside of it", async () => {
    const r = await check("REPORT z.\nDEFINE m.\n  SELECT vbeln, posnr FROM vbap INTO TABLE @DATA(lt).\nEND-OF-DEFINITION.\nm.\nREAD TABLE lt INTO ls WITH KEY vbeln = '1' BINARY SEARCH.");
    expect(r.findings.map((f) => [f.rule, f.noFix])).toEqual([["implicit-order", "The statement comes from a macro. Change the macro."]]);
  });
});

describe("close, but not meant", () => {
  test.each([
    ["the key of a structure of one's own", "DATA ls TYPE zown. ls-vakey = 'A'."],
    ["a field without a prefix in a join: either table may have it", "SELECT vakey FROM konh AS h INNER JOIN zkeys AS z ON z~knumh = h~knumh INTO TABLE lt."],
    ["a function that takes a transaction code and does something else", "CALL FUNCTION 'Z_SHOW' EXPORTING tcode = 'XD01'."],
    ["the call function without a code", "CALL FUNCTION 'ABAP4_CALL_TRANSACTION' EXPORTING skip_screen = 'X'."],
    ["a variable that has the name of a container", "DATA atab TYPE TABLE OF zown. CLEAR atab. LOOP AT atab INTO ls. ENDLOOP."],
    ["a constant with a material number", "CONSTANTS gc_matnr TYPE c LENGTH 18 VALUE 'A'."],
    ["a longer expression", "DATA ls TYPE mara. DATA x(18). x = ls-matnr && 'A'."],
    ["a component that is long enough", "DATA ls TYPE mara. TYPES: BEGIN OF ty, item(40), num(17), END OF ty. DATA l2 TYPE ty. l2-item = ls-matnr. l2-num = ls-matnr."],
    ["master data in a table that also has stock", "UPDATE mard SET lgpbe = 'A1' WHERE matnr = '1'."],
  ])("%s", async (_, code) => none(code));
});

describe("found in less common places", () => {
  test("the field of a work area that is declared elsewhere, and a type behind a variable of the same name", async () => {
    expect((await only("WRITE konh-vakey.", "condition-vakey")).subjects).toEqual(["KONH-VAKEY"]);
    expect((await only("DATA konh TYPE zown. DATA x TYPE konh-vakey.", "condition-vakey")).subjects).toEqual(["KONH-VAKEY"]);
  });
  test("a container in TABLES", async () => {
    expect((await only("TABLES dd06l.", "pool-cluster-container")).message).toBe("Refers to DD06L, which no longer exists.");
  });
  test("the document number is not the first condition", async () => {
    const f = await only("DATA x TYPE vbeln_vl. DATA ls TYPE vbak. SELECT SINGLE gbstk FROM vbuk INTO lv WHERE gbstk = ls-vbeln AND vbeln = x.", "status-tables");
    expect(f.fix?.title).toContain("LIKP");
  });
  test("tables in a database view: only the moved ones are named", async () => {
    const view = (...tables: string[]): string => `<abapGit><asx:abap xmlns:asx="http://www.sap.com/abapxml"><asx:values><DD25V><VIEWNAME>ZV</VIEWNAME><VIEWCLASS>D</VIEWCLASS></DD25V><DD26V_TABLE>${tables.map((t) => `<DD26V><VIEWNAME>ZV</VIEWNAME><TABNAME>${t}</TABNAME></DD26V>`).join("")}</DD26V_TABLE></asx:values></asx:abap></abapGit>`;
    const r = await check(view("VBAK", "MSEG", "KONV"), "zv.view.xml");
    expect(r.findings.map((f) => f.subjects)).toEqual([["MSEG", "KONV"]]);
    expect(r.findings[0]!.message).toContain("The database view reads MSEG and KONV");
    expect((await check(view("VBAK", "VBAP"), "zv.view.xml")).findings).toEqual([]);
  });
  test("a database procedure names the tables it uses", async () => {
    const amdp = (method: string): Promise<string[]> =>
      check(`CLASS zcl_p DEFINITION PUBLIC.\n PUBLIC SECTION.\n  INTERFACES if_amdp_marker_hdb.\n  METHODS m.\nENDCLASS.\nCLASS zcl_p IMPLEMENTATION.\n ${method}\n  lt = select * from x;\n ENDMETHOD.\nENDCLASS.`, "zcl_p.clas.abap").then((r) => r.findings.map((f) => `${at({ ...r, findings: [f] })[0]!}:${f.range.startCol} ${f.message.split(" on ")[0]!}`));
    expect(await amdp("METHOD m BY DATABASE PROCEDURE FOR HDB LANGUAGE SQLSCRIPT USING vbak mseg vbuk.")).toEqual(["view-not-redirected@7:71 The database procedure reads MSEG and VBUK"]);
    expect(await amdp("METHOD m BY DATABASE FUNCTION FOR HDB LANGUAGE SQLSCRIPT OPTIONS READ-ONLY USING konv.")).toHaveLength(1);
    expect(await amdp("METHOD m BY DATABASE PROCEDURE FOR HDB LANGUAGE SQLSCRIPT USING vbak.")).toEqual([]);
    expect(await amdp("METHOD m BY DATABASE PROCEDURE FOR HDB LANGUAGE SQLSCRIPT.")).toEqual([]);
  });
});

describe("a longer way round", () => {
  test("names are followed through types, LIKE, includes and header lines", async () => {
    const kind = async (declare: string, chain: string): Promise<string> =>
      (await body(`${declare} SELECT SINGLE gbstk FROM vbuk INTO lv WHERE vbeln = ${chain}.`, "status-tables"))[0]!.fix?.title.split(" ")[4]?.replace(",", "") ?? "-";
    expect(await kind("TYPES: BEGIN OF ty, a TYPE vbeln_va, END OF ty. DATA ls TYPE ty.", "ls-a")).toBe("VBAK");
    expect(await kind("TYPES: BEGIN OF ty, a TYPE vbeln_va, END OF ty. DATA x TYPE ty-a.", "x")).toBe("VBAK");
    expect(await kind("DATA: BEGIN OF ls, a TYPE vbeln_vl, END OF ls. DATA x LIKE ls-a.", "x")).toBe("LIKP");
    expect(await kind("DATA: BEGIN OF ls, BEGIN OF inner, a TYPE vbeln_vl, END OF inner, END OF ls.", "ls-inner-a")).toBe("LIKP");
    expect(await kind("DATA BEGIN OF ls. INCLUDE TYPE vbrk. DATA END OF ls.", "ls-vbeln")).toBe("VBRK");
    expect(await kind("DATA lt TYPE TABLE OF likp. DATA ls LIKE LINE OF lt.", "ls-vbeln")).toBe("LIKP");
    expect(await kind("TYPES tt TYPE TABLE OF likp. DATA ls TYPE LINE OF tt.", "ls-vbeln")).toBe("LIKP");
    expect(await kind("DATA: BEGIN OF lt OCCURS 0, a TYPE vbeln_vf, END OF lt.", "lt-a")).toBe("VBRK");
    expect(await kind("DATA lt TYPE TABLE OF likp. READ TABLE lt INTO DATA(ls) INDEX 1.", "@ls-vbeln")).toBe("LIKP");
    expect(await kind("DATA ls TYPE likp. DATA(l2) = ls.", "@l2-vbeln")).toBe("LIKP");
    expect(await kind("DATA ls TYPE likp. DATA(l2) = 1 + ls.", "@l2-vbeln")).toBe("-");
    expect(await kind("SELECT SINGLE vbeln FROM likp INTO @DATA(l2).", "@l2")).toBe("LIKP");
    expect(await kind("SELECT SINGLE * FROM likp INTO @DATA(l2).", "@l2-vbeln")).toBe("LIKP");
    expect(await kind("DATA lt TYPE TABLE OF vbeln_vl.", "@lt[ 1 ]")).toBe("LIKP");
    expect(await kind("SELECT vbeln, erdat FROM likp INTO TABLE @DATA(lt).", "@lt[ 1 ]-vbeln")).toBe("LIKP");
    expect(await kind("SELECT SINGLE erdat, vbeln FROM likp INTO ( @DATA(d), @DATA(n) ).", "@n")).toBe("LIKP");
    expect(await kind("SELECT SINGLE erdat, vbeln FROM likp INTO ( @DATA(d), @DATA(n) ).", "@d")).toBe("-");
    // Types that refer to each other must not hang the checker.
    expect(await kind("TYPES a TYPE b. TYPES b TYPE a. DATA x TYPE a.", "x")).toBe("-");
  });
  test("parameters of methods, forms and function modules", async () => {
    const method = `CLASS zcl_a DEFINITION PUBLIC.\n PUBLIC SECTION.\n  METHODS m IMPORTING !iv TYPE vbeln_va RETURNING VALUE(rv) TYPE vbak-gbstk.\nENDCLASS.\nCLASS zcl_a IMPLEMENTATION.\n METHOD m.\n  SELECT SINGLE gbstk FROM vbuk INTO rv WHERE vbeln = iv.\n ENDMETHOD.\nENDCLASS.`;
    expect((await check(method, "zcl_a.clas.abap")).findings[0]!.fix?.title).toContain("VBAK");
    const form = (p: string, n: string): Promise<Finding[]> => body(`FORM f ${p}. SELECT SINGLE gbstk FROM vbuk INTO lv WHERE vbeln = ${n}. ENDFORM.`);
    expect((await form("USING p TYPE vbeln_vl", "p"))[0]!.fix?.title).toContain("LIKP");
    expect((await form("TABLES t STRUCTURE vbrk", "t-vbeln"))[0]!.fix?.title).toContain("VBRK");
    expect((await form("USING p", "p"))[0]!.fix).toBeUndefined();
  });
  test("a class constant is seen in its methods, and a local name comes first", async () => {
    const source = (local: string): string => `CLASS zcl_a DEFINITION PUBLIC.\n PUBLIC SECTION.\n  CONSTANTS: BEGIN OF gc, create TYPE sy-tcode VALUE 'XD01', END OF gc.\n  CONSTANTS c TYPE sy-tcode VALUE 'XD02'.\n  METHODS m.\nENDCLASS.\nCLASS zcl_a IMPLEMENTATION.\n METHOD m.\n${local}  CALL TRANSACTION gc-create.\n  CALL TRANSACTION c.\n ENDMETHOD.\nENDCLASS.`;
    expect((await check(source(""), "zcl_a.clas.abap")).findings.map((f) => f.subjects[0])).toEqual(["XD01", "XD02"]);
    expect((await check(source("  DATA c TYPE sy-tcode VALUE 'XD02'.\n"), "zcl_a.clas.abap")).findings.map((f) => f.subjects[0])).toEqual(["XD01"]);
  });
  test("a function module takes the types of its parameters from the XML of the group", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>\n<abapGit version="v1.0.0" serializer="LCL_OBJECT_FUGR" serializer_version="v1.0.0"><asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0"><asx:values><AREAT>x</AREAT><INCLUDES><SOBJ_NAME>LZFGTOP</SOBJ_NAME><SOBJ_NAME>SAPLZFG</SOBJ_NAME></INCLUDES><FUNCTIONS><item><FUNCNAME>Z_STATUS</FUNCNAME>
      <IMPORT><RSIMP><PARAMETER>IV</PARAMETER><TYP>VBELN_VL</TYP></RSIMP></IMPORT><TABLES><RSTBL><PARAMETER>T_BILL</PARAMETER><DBSTRUCT>VBRK</DBSTRUCT></RSTBL><RSTBL><PARAMETER>KONV</PARAMETER><DBSTRUCT>KONV</DBSTRUCT></RSTBL></TABLES></item></FUNCTIONS></asx:values></asx:abap></abapGit>`;
    const run = async (code: string): Promise<(string | undefined)[]> => {
      const r = analyse(await parse([
        { name: "zfg.fugr.xml", text: xml },
        { name: "zfg.fugr.lzfgtop.abap", text: "FUNCTION-POOL zfg." },
        { name: "zfg.fugr.saplzfg.abap", text: "INCLUDE lzfgtop.\nINCLUDE lzfguxx." },
        { name: "zfg.fugr.z_status.abap", text: `FUNCTION z_status.\n${code}\nENDFUNCTION.` },
      ]));
      return r.findings.map((f) => f.fix?.title ?? f.noFix);
    };
    expect((await run("SELECT SINGLE gbstk FROM vbuk INTO lv WHERE vbeln = iv."))[0]).toContain("LIKP");
    expect((await run("SELECT SINGLE gbstk FROM vbuk INTO lv WHERE vbeln = t_bill-vbeln."))[0]).toContain("VBRK");
    expect((await run("SELECT SINGLE gbstk FROM vbuk INTO lv WHERE vbeln = other."))[0]).toContain("does not say whether");
    expect((await run("DATA iv TYPE vbeln_vf. SELECT SINGLE gbstk FROM vbuk INTO lv WHERE vbeln = iv."))[0]).toContain("VBRK");
    // The parameter KONV is an internal table and hides the database table of that name.
    expect(await run("MODIFY konv FROM ls.")).toEqual([]);
    expect(await run("SELECT vbeln FROM vbrk INTO TABLE t_bill. CLEAR t_bill. READ TABLE t_bill INDEX 1.")).toHaveLength(1);
  });
  test("what an interface declares is not global, and what a class declares does not reach the next one", async () => {
    const at = async (first: string): Promise<number> =>
      (await check(`REPORT z.\n${first}\nCLASS lcl_b DEFINITION.\n PUBLIC SECTION.\n  METHODS m.\nENDCLASS.\nCLASS lcl_b IMPLEMENTATION.\n METHOD m.\n  CALL TRANSACTION c.\n ENDMETHOD.\nENDCLASS.\nCALL TRANSACTION c.`)).findings.length;
    const c = "CONSTANTS c TYPE sy-tcode VALUE 'XD01'.";
    expect(await at(c)).toBe(2);
    expect(await at(`INTERFACE lif. ${c} ENDINTERFACE.`)).toBe(0);
    expect(await at(`CLASS lcl_a DEFINITION. PUBLIC SECTION. ${c} ENDCLASS.`)).toBe(0);
    expect(await at(`FORM f. ${c} ENDFORM.`)).toBe(0);
  });
  test("the locals of one procedure are not those of the next", async () => {
    const local = "DATA konv TYPE TABLE OF zown WITH HEADER LINE. MODIFY konv FROM ls.";
    expect(await body(`FORM a. ${local} ENDFORM. FORM b. MODIFY konv FROM ls. ENDFORM.`, "konv-write")).toHaveLength(1);
    expect(await body(`FORM a. ${local} ENDFORM. MODIFY konv FROM ls.`, "konv-write")).toHaveLength(1);
    expect(await body(`CLASS lcl DEFINITION. PUBLIC SECTION. METHODS m. ENDCLASS. CLASS lcl IMPLEMENTATION. METHOD m. ${local} ENDMETHOD. ENDCLASS. MODIFY konv FROM ls.`, "konv-write")).toHaveLength(1);
    expect(await body("FORM a. TYPES ty TYPE c LENGTH 18. DATA lv_matnr TYPE ty. ENDFORM.", "material-number-length")).toHaveLength(1);
  });
  test("a component is not a variable, and OCCURS makes a table", async () => {
    expect(await body("DATA: BEGIN OF ls, konv TYPE TABLE OF zown WITH DEFAULT KEY, END OF ls. MODIFY konv FROM wa.", "konv-write")).toHaveLength(1);
    expect(await body("DATA BEGIN OF konv OCCURS 0. INCLUDE STRUCTURE konv. DATA END OF konv. MODIFY konv FROM wa. MODIFY konv.")).toEqual([]);
    expect(await body("DATA konv LIKE zown OCCURS 0 WITH HEADER LINE. MODIFY konv FROM wa.")).toEqual([]);
  });
});

describe("a subquery is a SELECT of its own", () => {
  test("its fields and tables are not those of the outer one", async () => {
    const order = (await body("\nSELECT vbeln, posnr FROM vbap WHERE EXISTS ( SELECT kposn, stunr FROM zcond WHERE knumv = vbap~knumv ) INTO TABLE @DATA(lt).\nREAD TABLE lt INTO ls WITH KEY posnr = '1' BINARY SEARCH.", "implicit-order"))[0]!;
    expect(order.fix?.title).toBe("Sort lt after the SELECT, by posnr, vbeln");
    const star = (await body("SELECT * FROM vbak INTO TABLE lt WHERE EXISTS ( SELECT kposn FROM konv WHERE knumv = vbak~knumv ).", "konv-read"))[0]!;
    expect(star.fix?.title).toBe("Read V_KONV instead of KONV");
    const short = await body("DATA x(18). SELECT SINGLE matnr FROM vbap INTO x WHERE vbeln IN ( SELECT vbeln FROM vbak WHERE vkorg = '1' ).");
    expect(short.map((f) => f.rule)).toEqual(["material-number-length"]);
    const ref = "DATA lv TYPE i. SELECT SINGLE vbeln FROM likp WHERE vbeln IN ( SELECT vbeln FROM lips ) INTO @DATA(x). SELECT SINGLE gbstk FROM vbuk INTO lv WHERE vbeln = x.";
    expect((await body(ref, "status-tables"))[0]!.fix?.title).toContain("LIKP");
  });
  test("it can use the tables around it, and a name of its own comes first", async () => {
    const vakey = async (sub: string): Promise<string[]> =>
      (await body(`SELECT knumh FROM konh AS h INTO TABLE lt WHERE EXISTS ( SELECT knumh FROM ${sub} ).`, "condition-vakey")).flatMap((f) => f.subjects);
    expect(await vakey("zkeys AS z WHERE z~knumh = h~knumh AND h~vakey = 'A'")).toEqual(["KONH-VAKEY"]);
    expect(await vakey("zkeys AS h WHERE h~vakey = 'A'")).toEqual([]);
    expect(await vakey("nach AS n WHERE n~vakey = 'A'")).toEqual(["NACH-VAKEY"]);
    expect(await vakey("nach WHERE vakey = 'A'")).toEqual(["NACH-VAKEY"]);
    expect(await vakey("zkeys WHERE vakey = 'A'")).toEqual([]);
  });
});

describe("implicit-order, the way of the data", () => {
  const S = "DATA: BEGIN OF ls, a TYPE vbap-vbeln, b TYPE vbap-posnr, END OF ls, lt LIKE TABLE OF ls, l2 LIKE TABLE OF ls.";
  const Q = "\nSELECT vbeln posnr FROM vbap INTO TABLE lt.\n";
  const found = (code: string): Promise<Finding[]> => body(`${S}${code}`, "implicit-order");
  const message = async (use: string): Promise<string> => (await found(`${Q}${use}`))[0]?.message ?? "-";
  test("the message names the lines and what they do", async () => {
    expect(await message("READ TABLE lt INTO ls WITH KEY a = 1 BINARY SEARCH.")).toBe("No ORDER BY, but line 3 depends on the order of lt: BINARY SEARCH needs the table sorted by its key.");
    expect(await message("READ TABLE lt INTO ls INDEX 1.\nWRITE lt[ 2 ]-a.")).toContain("line 3, 4 depends on the order of lt: takes the row at a fixed position.");
    expect(await message("LOOP AT lt INTO ls. AT NEW a. ENDAT. ENDLOOP.")).toContain("forms groups from neighbouring rows");
    expect(await message("DELETE ADJACENT DUPLICATES FROM lt COMPARING a.")).toContain("finds duplicates only where they are next to each other");
  });
  test("why there is no patch, or which one", async () => {
    const plan = async (use: string, select = Q, declare = S): Promise<string> => {
      const f = (await body(`${declare}${select}${use}`, "implicit-order"))[0]!;
      expect(f.effort).toBe(f.fix === undefined ? "medium" : "small");
      return f.fix?.title ?? f.noFix!;
    };
    const B = "READ TABLE lt INTO ls WITH KEY a = 1 BINARY SEARCH.";
    expect(await plan(B)).toBe("Sort lt after the SELECT, by a, b");
    expect(await plan("READ TABLE lt INTO ls INDEX 1.")).toContain("someone who knows the process");
    expect(await plan("LOOP AT lt INTO ls. AT NEW a. ENDAT. ENDLOOP.")).toContain("inside the loop");
    expect(await plan("DELETE ADJACENT DUPLICATES FROM lt COMPARING ALL FIELDS.")).toContain("every field");
    expect(await plan("DELETE ADJACENT DUPLICATES FROM lt COMPARING (f).")).toContain("plain field names");
    expect(await plan("DELETE ADJACENT DUPLICATES FROM lt USING KEY k COMPARING a.")).toContain("plain field names");
    expect(await plan(`${B} READ TABLE lt INTO ls WITH KEY a = 1 b = 2 BINARY SEARCH.`)).toBe("Sort lt after the SELECT, by a, b");
    expect(await plan("READ TABLE lt INTO ls WITH KEY b = 1 a = 2 BINARY SEARCH. READ TABLE lt INTO ls WITH KEY b = 1 BINARY SEARCH.")).toBe("Sort lt after the SELECT, by b, a");
    expect(await plan("READ TABLE lt INTO ls WITH KEY zz = 1 BINARY SEARCH.")).toContain("does not fit the columns");
    expect(await plan(B, "\nSELECT vbeln posnr FROM vbap APPENDING TABLE lt.\n")).toContain("several steps");
    expect(await plan(B, "\nSELECT vbeln posnr FROM vbap INTO TABLE lt. ")).toContain("same line");
    const C = "DATA: BEGIN OF ls, posnr TYPE vbap-posnr, vbeln TYPE vbap-vbeln, more TYPE i, END OF ls, lt LIKE TABLE OF ls.";
    expect(await plan("READ TABLE lt INTO ls WITH KEY vbeln = 1 BINARY SEARCH.", "\nSELECT vbeln posnr netwr FROM vbap INTO CORRESPONDING FIELDS OF TABLE lt.\n", C)).toBe("Sort lt after the SELECT, by vbeln, posnr");
    expect(await plan("READ TABLE lt INTO ls WITH KEY posnr = 1 BINARY SEARCH.", "\nSELECT posnr vbeln FROM vbap INTO TABLE lt.\n", C)).toBe("Sort lt after the SELECT, by posnr, vbeln");
    const ONE = "DATA lt TYPE TABLE OF vbeln.";
    expect(await plan("READ TABLE lt INTO lv WITH KEY table_line = '1' BINARY SEARCH.", "\nSELECT vbeln FROM vbap INTO TABLE lt.\n", ONE)).toBe("Sort lt after the SELECT");
    expect(await plan("DELETE ADJACENT DUPLICATES FROM lt.", "\nSELECT vbeln FROM vbap INTO TABLE lt.\n", ONE)).toBe("Sort lt after the SELECT");
    expect(await plan("READ TABLE lt INTO lv WITH KEY a = '1' BINARY SEARCH.", "\nSELECT vbeln FROM vbap INTO TABLE lt.\n", ONE)).toContain("does not fit the table");
    // What an include brings along is not known, nor what comes first in the row.
    const INC = "DATA BEGIN OF ls. INCLUDE TYPE zmore. DATA a TYPE i. DATA b TYPE i. DATA END OF ls. DATA lt LIKE TABLE OF ls.";
    expect(await plan(B, Q, INC)).toContain("if that identifies a row");
    expect(await plan(B, "\nSELECT vbeln posnr netwr FROM vbap INTO TABLE lt.\n")).toContain("if that identifies a row");
    const V = "READ TABLE lt INTO ls WITH KEY posnr = 1 BINARY SEARCH.";
    expect(await plan(V, "\nSELECT vbeln posnr FROM vbap INTO TABLE lt.\n", "DATA lt TYPE TABLE OF vbap.")).toContain("if that identifies a row");
    expect(await plan(V, "\nSELECT vbeln posnr FROM vbap INTO CORRESPONDING FIELDS OF TABLE lt.\n", "DATA lt TYPE TABLE OF vbap.")).toBe("Sort lt after the SELECT, by posnr, vbeln");
    expect(await plan("READ TABLE lt INTO lv WITH KEY table_line = '1' BINARY SEARCH.", "\nSELECT vbeln FROM vbap INTO TABLE lt.\n", "DATA lt TYPE TABLE OF char10.")).toBe("Sort lt after the SELECT");
    // In an inline table the columns have the names that the SELECT gives them.
    expect(await plan("READ TABLE lt INTO ls WITH KEY doc = 1 BINARY SEARCH.", "\nSELECT i~vbeln AS doc, i~posnr, COUNT( * ) AS n FROM vbap AS i GROUP BY i~vbeln, i~posnr INTO TABLE @DATA(lt).\n", "")).toBe("Sort lt after the SELECT, by doc, posnr, n");
  });
  test("a second SELECT, an ORDER BY, a copy and a lost copy", async () => {
    const B = "READ TABLE lt INTO ls WITH KEY a = 1 BINARY SEARCH.";
    expect(await found(`\nSELECT vbeln posnr FROM vbap INTO TABLE lt ORDER BY vbeln posnr.\n${B}`)).toHaveLength(0);
    expect(await found(`${Q}SELECT vbeln posnr FROM vbap INTO TABLE lt ORDER BY vbeln posnr.\n${B}`)).toHaveLength(0);
    expect(await found(`${Q}SELECT vbeln posnr FROM vbap APPENDING TABLE lt.\n${B}`)).toHaveLength(2);
    expect(await found(`${Q}SELECT vbeln posnr FROM vbap INTO TABLE lt.\n${B}`)).toHaveLength(1);
    expect(await found(`${Q}l2 = lt.\nSORT lt.\nREAD TABLE l2 INTO ls INDEX 1.`)).toHaveLength(1);
    expect(await found(`${Q}lt = lt.\n${B}`)).toHaveLength(1);
    expect(await found(`${Q}INSERT LINES OF lt INTO TABLE l2.\nREAD TABLE l2 INTO ls INDEX 1.`)).toHaveLength(1);
    expect(await found(`${Q}FREE lt.\n${B}`)).toHaveLength(0);
    expect(await found(`${Q}CALL FUNCTION 'Z_SORT' TABLES t = lt.\n${B}`)).toHaveLength(0);
    expect(await found(`${Q}CALL FUNCTION 'Z_USE' EXPORTING i = 1.\n${B}`)).toHaveLength(1);
    for (const call of ["CALL FUNCTION 'Z_SORT' CHANGING c = lt[].", "CALL FUNCTION 'Z_GET' IMPORTING e = lt.", "PERFORM f CHANGING lt.", "sort_it( CHANGING c = lt ).", "lo->sort_it( EXPORTING i = 1 CHANGING c = me->lt ).", "zcl_x=>get( IMPORTING e = lt ).", "CALL METHOD lo->sort_it CHANGING c = lt.", "ok = lo->sort_it( CHANGING c = lt )."]) {
      expect([call, (await found(`${Q}${call}\n${B}`)).length]).toEqual([call, 0]);
    }
    expect(await found(`${Q}lo->use_it( EXPORTING i = lt CHANGING c = l2 ).\n${B}`)).toHaveLength(1);
    expect(await found(`${Q}lo->use_it( i = lt ).\n${B}`)).toHaveLength(1);
    expect(await found(`${Q}LOOP AT lt INTO ls.\nLOOP AT l2 INTO ls. ENDLOOP.\nAT NEW a. ENDAT.\nENDLOOP.`)).toHaveLength(1);
  });
  test("a table with a header line: which statements mean the header only", async () => {
    const H = ["DATA lt TYPE TABLE OF vbap WITH HEADER LINE.", "DATA: BEGIN OF lt OCCURS 0, a TYPE i, END OF lt.", "FORM f TABLES lt STRUCTURE vbap."];
    for (const h of H) {
      const rest = async (code: string): Promise<number> => (await body(`${h}\nSELECT vbeln FROM vbap INTO TABLE lt.\n${code}\nREAD TABLE lt INDEX 1.${h.startsWith("FORM") ? " ENDFORM." : ""}`, "implicit-order")).length;
      expect([h, await rest("CLEAR lt."), await rest("lt = ls."), await rest("CLEAR lt[]."), await rest("lt[] = l2[]."), await rest("REFRESH lt.")]).toEqual([h, 1, 1, 0, 0, 0]);
    }
  });
  test("the places that depend on the order are linked", async () => {
    const f = (await found(`${Q}READ TABLE lt INTO ls WITH KEY a = 1 BINARY SEARCH.\nREAD TABLE lt INTO ls INDEX 1.`))[0]!;
    expect(f.related.map((r) => [r.startRow, r.message])).toEqual([[3, "This statement searches with BINARY SEARCH."], [4, "This statement takes the row at a fixed position."]]);
  });
  test("lower case stays lower case", async () => {
    expect(await patched(`report z.\n${S.toLowerCase()}\n  select vbeln posnr from vbap into table lt.\nread table lt into ls with key a = '1' binary search.`)).toContain("\n  sort lt by a b.\n");
  });
});

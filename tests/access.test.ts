import { describe, expect, test } from "vitest";
import { allTransactions, tablesOf } from "../src/catalog.js";
import { at, check } from "./helpers.js";

/**
 * Every table of the catalogue in every form of statement. What is expected
 * was written down here by hand from the SAP pages, not taken from the
 * catalogue, so that a slip there shows up.
 *
 * Columns: what a read, a read FOR UPDATE and a write have to report.
 */
const EXPECTED: [string, string, string, string][] = [
  ["KONV", "konv-read wrong-result", "konv-read wrong-result", "konv-write no-effect"],
  ["VBUK VBUP", "status-tables wrong-result", "status-tables wrong-result", "status-tables no-effect"],
  ["MKPF MSEG MSSA MSSL MSSQ MSTB MSTE MSTQ", "material-document-read slower", "material-document-read wrong-result", "material-document-write no-effect"],
  // Master data and stock in one table: a write can be fine, so only UPDATE ... SET of a stock field counts. See below.
  ["MARD MCHB MKOL MSLB MSKA MSPR MSKU", "material-document-read slower", "material-document-read wrong-result", ""],
  ["MBEW MBEWH EBEW EBEWH OBEW OBEWH QBEW QBEWH", "", "", ""],
  ["BSAD BSAK BSAS BSID BSIK BSIS FAGLBSAS FAGLBSIS GLT0 KNC1 KNC3 LFC1 LFC3 COSP COSS FAGLFLEXT", "", "", "fi-index-write fails"],
  ["ANEA ANEK ANEP ANLC ANLP BSIM COEP FAGLFLEXA T012K T012T FMGLFLEXA FMGLFLEXT PSGLFLEXA PSGLFLEXT JVGLFLEXA JVGLFLEXT", "", "", "fi-index-write no-effect"],
  ["CKMLPP CKMLCR MLHD MLIT MLPP MLPPF MLCR MLCRF MLCRP MLMST MLKEPH MLPRKEKO MLPRKEPH CKMI1 MLCD", "material-ledger-tables changed", "material-ledger-tables changed", "material-ledger-tables changed"],
  ["ATAB CDCLS RFBLG DOKCLU DD06L DD06T DD16S DD06V DD06VV DD16V", "pool-cluster-container fails", "pool-cluster-container fails", "pool-cluster-container fails"],
  // Tables that stay as they are, or that are the new place.
  ["VBAK VBAP LIKP LIPS VBRK VBRP VBFA MARA MARC MAKT KNA1 LFA1 BKPF BSEG ANLA ANLZ COBK CKMLHD KONH KONP PRCD_ELEMENTS V_KONV MATDOC ACDOCA MLDOC ZKONV ZMSEG KONVX CDPOS DD02L", "", "", ""],
];

const READ = [
  "SELECT * FROM # INTO TABLE lt_x WHERE f1 = '1'.",
  "SELECT f1 f2 INTO CORRESPONDING FIELDS OF TABLE lt_x FROM # WHERE f1 = '1'.",
  "SELECT SINGLE f1 FROM # INTO lv_x WHERE f1 = '1'.",
  "SELECT f1, f2 FROM # WHERE f1 = @lv_x INTO TABLE @DATA(lt_new).",
  "SELECT COUNT( * ) FROM # INTO lv_x.",
  "SELECT h~f1 FROM zhead AS h INNER JOIN # AS k ON k~f1 = h~f1 INTO TABLE lt_x.",
  "SELECT h~f1 FROM zhead AS h LEFT OUTER JOIN # AS k ON k~f1 = h~f1 INTO TABLE lt_x.",
  "SELECT f1 FROM zhead INTO TABLE lt_x WHERE f1 IN ( SELECT f1 FROM # WHERE f2 = 'A' ).",
  "SELECT f1 FROM zhead INTO TABLE lt_x WHERE EXISTS ( SELECT * FROM # WHERE f1 = zhead~f1 ).",
  "SELECT f1 FROM # INTO TABLE lt_x FOR ALL ENTRIES IN lt_y WHERE f1 = lt_y-f1.",
  "OPEN CURSOR c1 FOR SELECT * FROM # WHERE f1 = '1'.",
  "SELECT f1 FROM ('#') INTO TABLE lt_x.",
  "SELECT f1 FROM zhead UNION ALL SELECT f1 FROM # INTO TABLE @DATA(lt_all).",
  "WITH +a AS ( SELECT f1 FROM # ) SELECT f1 FROM +a INTO TABLE @DATA(lt_cte).",
  "INSERT zcopy FROM ( SELECT f1 FROM # ).",
  "SELECT f1 FROM zhead INTO TABLE lt_x WHERE f1 > ( SELECT MAX( f1 ) FROM # ).",
  "SELECT f1 FROM zhead INTO TABLE lt_x WHERE f1 IN ( SELECT f1 FROM zitem WHERE f2 IN ( SELECT f2 FROM # ) ).",
  "DELETE FROM zcopy WHERE f1 IN ( SELECT f1 FROM # ).",
  "UPDATE zcopy SET f2 = '1' WHERE EXISTS ( SELECT * FROM # WHERE f1 = zcopy~f1 ).",
];
const LOCK = ["SELECT SINGLE FOR UPDATE * FROM # INTO ls_x WHERE f1 = '1'."];
const WRITE = [
  "UPDATE # SET f1 = '1' WHERE f2 = '2'.",
  "UPDATE # FROM ls_x.",
  "UPDATE # FROM TABLE lt_x.",
  "INSERT # FROM ls_x.",
  "INSERT INTO # VALUES ls_x.",
  "INSERT # FROM TABLE lt_x ACCEPTING DUPLICATE KEYS.",
  "MODIFY # FROM ls_x.",
  "MODIFY # FROM TABLE lt_x.",
  "DELETE FROM # WHERE f1 = '1'.",
  "DELETE # FROM ls_x.",
  "DELETE # FROM TABLE lt_x.",
  "DELETE FROM ('#') WHERE f1 = '1'.",
];

/** The same statement written by somebody else. None of these may change what is found. */
const STYLES: [string, (s: string) => string][] = [
  ["as it is", (s) => s],
  ["lower case", (s) => s.toLowerCase()],
  ["one word on each line", (s) => s.replaceAll(" ", "\n  ")],
  ["comments in between", (s) => s.replace(" ", ' "SELECT * FROM konv\n* UPDATE mseg\n  ')],
  ["behind another statement", (s) => `CLEAR lv_x. ${s} CLEAR lv_x.`],
];

const HEAD = `REPORT ztest.
DATA: lt_x TYPE TABLE OF zrow, ls_x TYPE zrow, lv_x TYPE i, lt_y TYPE TABLE OF zrow, c1 TYPE cursor.
`;

describe("each table in each form of statement", () => {
  for (const [style, write] of STYLES) {
    test(style, async () => {
      const files: { table: string; statement: string; expected: string }[] = [];
      for (const [names, read, lock, change] of EXPECTED) {
        for (const table of names.split(" ")) {
          for (const [statements, expected] of [[READ, read], [LOCK, lock], [WRITE, change]] as const) {
            for (const statement of statements) files.push({ table, statement: write(statement.replaceAll("#", table)), expected });
          }
        }
      }
      const wrong: string[] = [];
      // One long program is much faster than thousands of short ones.
      let text = HEAD;
      const rows: number[] = [];
      for (const f of files) {
        rows.push(text.split("\n").length);
        text += `${f.statement}\n`;
      }
      const result = await check(text);
      expect(result.unread).toEqual([]);
      for (const [i, f] of files.entries()) {
        const end = rows[i + 1] ?? Infinity;
        const found = result.findings.filter((x) => x.range.startRow >= rows[i]! && x.range.startRow < end).map((x) => `${x.rule} ${x.effect}`).join(", ");
        if (found !== f.expected) wrong.push(`${f.statement.replace(/\s+/g, " ")} => ${found || "nothing"}, expected ${f.expected || "nothing"}`);
      }
      expect(wrong).toEqual([]);
      expect(files.length).toBeGreaterThan(3000);
    });
  }

  test("the list above and the catalogue name the same tables", () => {
    const here = EXPECTED.slice(0, -1).flatMap(([names]) => names.split(" ")).sort();
    const there = tablesOf("pricing", "status", "document", "stock", "hybrid", "valuation", "fi-view", "fi-redirect", "ledger", "container").sort();
    expect(there).toEqual(here);
  });
});

describe("stock and value fields of tables that also hold master data", () => {
  const set = async (statement: string): Promise<string[]> => at(await check(`${HEAD}${statement}`));
  test.each(["MBEW", "MBEWH", "EBEW", "EBEWH", "OBEW", "OBEWH", "QBEW", "QBEWH"])("%s", async (table) => {
    for (const field of ["lbkum", "salk3", "salkv", "vksal"]) {
      expect(await set(`UPDATE ${table} SET ${field} = 0 WHERE matnr = 'A'.`)).toEqual(["material-document-write@3"]);
    }
    expect(await set(`UPDATE ${table} SET bklas = '3000' WHERE lbkum = 0.`)).toEqual([]);
  });
  test("MARD", async () => {
    expect(await set("UPDATE mard SET labst = 0 WHERE matnr = 'A'.")).toEqual(["material-document-write@3"]);
    expect(await set("UPDATE mard SET lgpbe = 'A' labst = labst + 1 WHERE matnr = 'A'.")).toEqual(["material-document-write@3"]);
    expect(await set("UPDATE mard SET lgpbe = 'A' WHERE labst = 0.")).toEqual([]);
  });
});

describe("transactions", () => {
  // Written down by hand as well: what the pages list as redirected, replaced or not available.
  const REDIRECTED = "FD01 FD02 FD03 FK01 FK02 FK03 MAP1 MAP2 MAP3 MK01 MK02 MK03 V-03 V-04 V-05 V-06 V-07 V-08 V-09 V-11 VAP1 VAP2 VAP3 VD01 VD02 VD03 XD01 XD02 XD03 XK01 XK02 XK03 XK06 XK07".split(" ");
  const REPLACED = "MB01 MB02 MB03 MB04 MB05 MB0A MB11 MB1A MB1B MB1C MB31 MBNL MBRL MBSF MBSL MBST MBSU".split(" ");
  const GONE = "FD06 FK06 MK06 MK12 MK18 MK19 VD06 XD06 V+21 V+22 V+23 F.28 F.31 F.32 F.33 F.34 FCV1 FCV2 FCV3 FD24 FD32 FDK43 S_ALR_87012215 S_ALR_87012218 VKM1 VKM2 VKM3 VKM4 VKM5".split(" ");
  const FINE = "BP MIGO VA01 VA02 VA03 ME21N FB60 FD33 MMBE SE16 UKM_BP ZXD01 XD".split(" ");
  const FORMS = [
    (c: string) => `CALL TRANSACTION '${c}'.`,
    (c: string) => `CALL TRANSACTION '${c}' AND SKIP FIRST SCREEN.`,
    (c: string) => `CALL TRANSACTION '${c}' WITH AUTHORITY-CHECK USING lt_x MODE 'N'.`,
    (c: string) => `LEAVE TO TRANSACTION '${c}'.`,
    (c: string) => `CALL FUNCTION 'ABAP4_CALL_TRANSACTION' EXPORTING tcode = '${c}'.`,
    (c: string) => `CONSTANTS gc_${c.toLowerCase().replace(/\W/g, "_")} TYPE sy-tcode VALUE '${c}'. CALL TRANSACTION gc_${c.toLowerCase().replace(/\W/g, "_")}.`,
  ];
  test("each code in each form", async () => {
    const wrong: string[] = [];
    for (const [codes, effect] of [[REDIRECTED, "changed"], [REPLACED, "changed"], [GONE, "fails"], [FINE, ""]] as const) {
      const lines = codes.flatMap((c) => FORMS.map((f) => f(c)));
      const result = await check(HEAD + lines.join("\n"));
      for (const [i, line] of lines.entries()) {
        const found = result.findings.filter((f) => f.range.startRow === i + 3).map((f) => (f.rule === "replaced-transactions" ? f.effect : f.rule)).join(", ");
        if (found !== effect) wrong.push(`${line} => ${found}`);
      }
    }
    expect(wrong).toEqual([]);
  });
  test("the lists above and the catalogue name the same codes", () => {
    expect(allTransactions().sort()).toEqual([...REDIRECTED, ...REPLACED, ...GONE].sort());
  });
});

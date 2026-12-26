import { describe, expect, test } from "vitest";
import { loadWorld, runUnitTests } from "../src/fix/harness.js";
import { readFolder, type SourceFile } from "../src/load.js";

/**
 * The RAP object cannot be activated here. abaplint reads each file on its own
 * and does not compare the behavior definition with the table, the views and
 * the class, so that is done here: every name one file uses has to exist in
 * the file it belongs to.
 */
const files = readFolder("abap/rap");

const matches = (text: string, pattern: RegExp): string[] => [...text.matchAll(pattern)].map((m) => m[1]!.toUpperCase());

function problems(list: readonly SourceFile[]): string[] {
  const text = (name: string): string => (list.find((f) => f.name === name)?.text ?? "").replace(/\/\/.*$/gm, "");
  const out: string[] = [];
  const need = (what: string, names: string[], known: string[]): void => {
    for (const n of names) if (!known.includes(n)) out.push(`${what}: ${n}`);
  };
  const table = matches(text("zs4r_finding.tabl.xml"), /<FIELDNAME>(\w+)</g);
  const base = text("zr_s4r_finding.ddls.asddls");
  const elements = matches(base, /\bas (\w+),?$/gm);
  const projection = text("zc_s4r_finding.ddls.asddls");
  const exposed = matches(projection, /^\s+(?:key )?(\w+),?$/gm);
  const bdef = text("zr_s4r_finding.bdef.asbdef");
  const use = text("zc_s4r_finding.bdef.asbdef");
  const handler = text("zbp_r_s4r_finding.clas.locals_imp.abap");
  const entities = list.filter((f) => f.name.endsWith(".asddls")).map((f) => f.name.split(".")[0]!.toUpperCase());

  need("table of the view", matches(base, /select from (\w+)/g), matches(text("zs4r_finding.tabl.xml"), /<DD02V>\s*<TABNAME>(\w+)</g));
  need("persistent table", matches(bdef, /persistent table (\w+)/g), matches(text("zs4r_finding.tabl.xml"), /<DD02V>\s*<TABNAME>(\w+)</g));
  need("column of the view", matches(base, /^\s+(?:key )?(\w+)\s+as /gm), table);
  need("mapping, left side", matches(bdef, /^\s+(\w+)\s*= \w+;/gm), elements);
  need("mapping, right side", matches(bdef, /^\s+\w+\s*= (\w+);/gm), table);
  need("element without a mapping", elements, matches(bdef, /^\s+(\w+)\s*= \w+;/gm));
  need("etag", matches(bdef, /etag master (\w+)/g), elements);
  need("field of a characteristic", matches(bdef, /field \([^)]*\) ([\w, ]+);/g).flatMap((l) => l.split(/,\s*/)), elements);
  need("projected element", exposed, elements);
  need("entity of a behavior", [...matches(bdef, /define behavior for (\w+)/g), ...matches(use, /define behavior for (\w+)/g)], entities);
  need("parameter entity", matches(bdef, /parameter (\w+)/g), entities);
  need("exposed entity", matches(text("zui_s4r_finding.srvd.srvdsrv"), /expose (\w+)/g), entities);

  const actions = matches(bdef, /\baction (?:\([^)]*\) )?(\w+)/g);
  const others = [...matches(bdef, /\bdetermination (\w+)/g), ...matches(bdef, /\bvalidation (\w+)/g)];
  const handled = matches(handler, /FOR ACTION finding~(\w+)/gi);
  const called = matches(handler, /IMPORTING keys FOR finding~(\w+)/gi);
  need("action without a handler", actions, handled);
  need("handler without an action", handled, actions);
  need("determination or validation without a handler", others, called);
  need("handler without a determination or validation", called, others);
  need("used action", matches(use, /use action (\w+)/g), actions);
  need("button", matches(projection, /dataAction: '(\w+)'/g), matches(use, /use action (\w+)/g));
  need("implementation class", matches(bdef, /implementation in class (\w+)/g), list.map((f) => f.name.split(".")[0]!.toUpperCase()));
  need("feature control", matches(handler, /%action-(\w+)/g), actions);
  return [...new Set(out)];
}

describe("the names in the RAP object", () => {
  test("fit together", () => {
    expect(problems(files)).toEqual([]);
    // Guards against a pattern above that no longer matches anything.
    expect(files.length).toBeGreaterThan(15);
  });

  test.each([
    ["zr_s4r_finding.bdef.asbdef", "    RuleId             =", "    RuleIdent          ="],
    ["zr_s4r_finding.bdef.asbdef", "= rule_id;", "= rule_ident;"],
    ["zr_s4r_finding.bdef.asbdef", "persistent table zs4r_finding", "persistent table zs4r_findings"],
    ["zr_s4r_finding.bdef.asbdef", "validation checkFingerprint", "validation checkFinger"],
    ["zr_s4r_finding.bdef.asbdef", "determination setInitialStatus", "determination setStatus"],
    ["zr_s4r_finding.bdef.asbdef", ") reopen result", ") openAgain result"],
    ["zr_s4r_finding.bdef.asbdef", "etag master LocalLastChangedAt", "etag master LocalChangedAt"],
    ["zr_s4r_finding.bdef.asbdef", "mandatory : create ) Fingerprint", "mandatory : create ) Finger"],
    ["zr_s4r_finding.bdef.asbdef", "parameter ZA_S4R_REASON", "parameter ZA_S4R_REASONS"],
    ["zr_s4r_finding.bdef.asbdef", "in class zbp_r_s4r_finding", "in class zbp_s4r_finding"],
    ["zr_s4r_finding.ddls.asddls", "rule_id               as RuleId", "rule_ident            as RuleId"],
    ["zr_s4r_finding.ddls.asddls", "select from zs4r_finding", "select from zs4r_findings"],
    ["zc_s4r_finding.ddls.asddls", "      Reason,", "      Reasons,"],
    ["zc_s4r_finding.ddls.asddls", "dataAction: 'resolve'", "dataAction: 'resolved'"],
    ["zc_s4r_finding.bdef.asbdef", "use action resolve;", "use action resolved;"],
    ["zui_s4r_finding.srvd.srvdsrv", "expose ZC_S4R_FINDING", "expose ZC_S4R_FINDINGS"],
    ["zbp_r_s4r_finding.clas.locals_imp.abap", "FOR ACTION finding~resolve RESULT", "FOR ACTION finding~resolved RESULT"],
    ["zbp_r_s4r_finding.clas.locals_imp.abap", "%action-reopen     =", "%action-reopened   ="],
  ])("are missed if one of them changes: %s, %s", (name, from, to) => {
    const changed = files.map((f) => (f.name === name ? { ...f, text: f.text.replace(from, to) } : f));
    expect(changed).not.toEqual(files);
    expect(problems(changed).length).toBeGreaterThan(0);
  });
});

test("the rules for the status are executed", async () => {
  const run = await runUnitTests(files.filter((f) => f.name.startsWith("zcl_s4r_finding_status")), { ...loadWorld("abap/worlds/ecc"), files: [] });
  expect([run.complete, run.failed, run.passed.length]).toEqual([true, [], 3]);
});

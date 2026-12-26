import { analyse } from "../src/engine.js";
import { applyEdits } from "../src/fix/edits.js";
import { parse } from "../src/load.js";
import type { AnalysisResult, Finding } from "../src/model.js";

export const check = async (text: string, name = "ztest.prog.abap"): Promise<AnalysisResult> => analyse(await parse([{ name, text }]));

/** `rule@row` for each finding, in the order of the file. */
export const at = (r: AnalysisResult): string[] => r.findings.map((f) => `${f.rule}@${f.range.startRow}`);

/** Findings of a program body. Row 1 is the first line of the body. */
export async function body(lines: string, rule?: string): Promise<Finding[]> {
  const r = await check(`REPORT ztest. ${lines}`);
  if (r.unread.length > 0) throw new Error(`not parsed: ${r.unread.map((u) => u.text).join("; ")}`);
  return r.findings.filter((f) => rule === undefined || f.rule === rule);
}

/** The text after the patches of all findings (or of one rule) were applied. */
export async function patched(text: string, rule?: string, name = "ztest.prog.abap"): Promise<string> {
  const r = await check(text, name);
  const edits = r.findings.filter((f) => rule === undefined || f.rule === rule).flatMap((f) => f.fix?.edits ?? []);
  return applyEdits([{ name, text }], edits)[0]!.text;
}

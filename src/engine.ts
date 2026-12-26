import * as abaplint from "@abaplint/core";
import { createHash } from "node:crypto";
import { rangeOfNode, type StatementNode } from "./abap/nodes.js";
import { buildModel } from "./abap/scope.js";
import { SEVERITY_OF_EFFECT, type AnalysisResult, type Finding, type Range, type Unread } from "./model.js";
import { RULE_BY_ID, RULES } from "./rules/index.js";
import type { RawFinding, Rule } from "./rules/rule.js";

export interface AnalyseOptions {
  rules?: readonly Rule[];
}

/** `s4r:ignore rule-id reason`, in a comment on the statement or on the line above it. */
const SUPPRESS = /\bs4r:ignore\b[\s:]*([\w-]*)[\s:-]*(.*)$/i;

export function analyse(registry: abaplint.IRegistry, options: AnalyseOptions = {}): AnalysisResult {
  const rules = options.rules ?? RULES;
  const result: AnalysisResult = { findings: [], suppressed: [], unread: [], badSuppressions: [], objects: 0, files: 0, statements: 0 };
  const seen = new Map<string, number>();

  for (const object of registry.getObjects()) {
    result.objects += 1;
    result.files += object.getFiles().length;
    const model = buildModel(object);
    for (const p of model.procedures) result.statements += p.statements.length;
    result.unread.push(...unreadOf(object));
    const comments = suppressionsOf(object, result.badSuppressions);

    for (const rule of rules) {
      for (const raw of once(rule.check({ model, registry }))) {
        const finding = complete(rule, raw, object, seen);
        const reason = comments.get(finding.file)?.find((c) => c.rule === rule.id && c.row >= finding.statement.startRow - 1 && c.row <= finding.statement.endRow);
        if (reason === undefined) result.findings.push(finding);
        else result.suppressed.push({ finding, reason: reason.reason });
      }
    }
  }
  result.findings.sort(byPosition);
  return result;
}

const byPosition = (a: Finding, b: Finding): number =>
  a.file < b.file ? -1 : a.file > b.file ? 1 : a.range.startRow - b.range.startRow || a.range.startCol - b.range.startCol || (a.rule < b.rule ? -1 : 1);

/** A macro that is called twice on one line, or a statement seen from two sides, is one finding. */
function once(found: RawFinding[]): RawFinding[] {
  const keys = new Set<string>();
  return found.filter((f) => {
    const key = [f.file, f.range.startRow, f.range.startCol, f.message].join("|");
    if (keys.has(key)) return false;
    keys.add(key);
    return true;
  });
}

function complete(rule: Rule, raw: RawFinding, object: abaplint.IObject, seen: Map<string, number>): Finding {
  const statement: Range = raw.at === undefined ? raw.range : statementRange(raw.at, raw.range);
  const text = raw.at === undefined ? raw.subjects.join(" ") : raw.at.concatTokens().toUpperCase().replace(/\s+/g, " ");
  const base = [rule.id, object.getType(), object.getName().toUpperCase(), text].join("|");
  const n = seen.get(base) ?? 0;
  seen.set(base, n + 1);
  return {
    rule: rule.id,
    effect: raw.effect,
    severity: raw.severity ?? SEVERITY_OF_EFFECT[raw.effect],
    effort: raw.effort,
    objectType: object.getType(),
    objectName: object.getName().toUpperCase(),
    file: raw.file,
    range: raw.range,
    statement,
    message: raw.message,
    advice: raw.advice,
    subjects: raw.subjects,
    related: raw.related ?? [],
    ...(raw.fix === undefined ? {} : { fix: raw.fix }),
    ...(raw.noFix === undefined ? {} : { noFix: raw.noFix }),
    fingerprint: createHash("sha256").update(`${base}|${n}`).digest("hex").slice(0, 16),
  };
}

/** Statements of a chain share the first keyword. Only the part that was reported counts. */
function statementRange(st: StatementNode, range: Range): Range {
  const whole = rangeOfNode(st);
  const colon = st.getColon();
  if (colon === undefined) return whole;
  const second = st.getTokens().find((t) => t.getStart().isAfter(colon.getStart()));
  if (second === undefined) return whole;
  const start = second.getStart();
  return { ...whole, startRow: Math.min(start.getRow(), range.startRow), startCol: start.getCol() };
}

/** Statements the parser did not understand. The rules did not see them. */
function unreadOf(object: abaplint.IObject): Unread[] {
  const out: Unread[] = [];
  if (object instanceof abaplint.ABAPObject) {
    for (const file of object.getABAPFiles()) {
      for (const st of file.getStatements()) {
        if (st.get().constructor.name !== "Unknown") continue; // the class is not exported
        out.push({ file: file.getFilename(), row: st.getStart().getRow(), text: st.concatTokens().slice(0, 120) });
      }
    }
  } else if (object instanceof abaplint.Objects.DataDefinition && object.getTree() === undefined) {
    out.push({ file: object.findSourceFile()?.getFilename() ?? object.getName(), row: 1, text: "The CDS source could not be parsed." });
  }
  return out;
}

interface Suppression {
  row: number;
  rule: string;
  reason: string;
}

function suppressionsOf(object: abaplint.IObject, bad: Unread[]): Map<string, Suppression[]> {
  const out = new Map<string, Suppression[]>();
  for (const file of object.getFiles()) {
    const rows: Suppression[] = [];
    for (const [i, line] of file.getRaw().split("\n").entries()) {
      const comment = commentOf(line, file.getFilename());
      const m = comment === undefined ? null : SUPPRESS.exec(comment);
      if (m === null) continue;
      const rule = (m[1] ?? "").toLowerCase();
      const reason = (m[2] ?? "").trim();
      if (!RULE_BY_ID.has(rule) || reason === "") {
        bad.push({ file: file.getFilename(), row: i + 1, text: RULE_BY_ID.has(rule) ? "The reason is missing." : `There is no rule "${rule}".` });
      } else {
        rows.push({ row: i + 1, rule, reason });
      }
    }
    if (rows.length > 0) out.set(file.getFilename(), rows);
  }
  return out;
}

function commentOf(line: string, file: string): string | undefined {
  if (!file.endsWith(".abap")) return line;
  if (line.startsWith("*")) return line;
  // A double quote inside a literal does not start a comment.
  let quote: string | undefined;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (quote !== undefined) quote = c === quote ? undefined : quote;
    else if (c === "'" || c === "`" || c === "|") quote = c;
    else if (c === '"') return line.slice(i);
  }
  return undefined;
}


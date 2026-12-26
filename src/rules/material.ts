import { all, direct, directs, E, first, fromMacro, is, rangeOfToken, S, upper, type StatementNode, type Token } from "../abap/nodes.js";
import { refOf, resolve, shapeOf, type Declaration, type Procedure } from "../abap/scope.js";
import { fieldsOf, targetsOf } from "../abap/sql.js";
import type { Edit } from "../model.js";
import { at, inCaseOf, type RawFinding, type Rule } from "./rule.js";

const OLD_LENGTH = 18;

/** `MATNR`, or the field MATNR of any table that is not declared here. */
const isMaterialRef = (ref: string | undefined): boolean => ref !== undefined && /^(?:[^-]+-)?MATNR$/.test(ref);
const isMaterialName = (name: string): boolean => /(^|_)MATNR(_|$)/.test(name);

interface Flow {
  target: string;
  source: string;
}

/** Plain assignments in a statement: MOVE, `=`, WRITE TO, and a SELECT into variables. */
function flows(st: StatementNode, p: Procedure): Flow[] {
  if (is(st, S.Move)) {
    const source = direct(st, E.Source);
    const chain = source === undefined || source.getChildren().length !== 1 ? undefined : directs(source, E.FieldChain)[0];
    if (chain === undefined) return [];
    return directs(st, E.Target).map((t) => ({ target: upper(t), source: refOf(chain.concatTokens(), p.scope) ?? "" }));
  }
  if (is(st, S.Select, S.SelectLoop)) {
    const select = first(st, E.Select);
    if (select === undefined) return [];
    const fields = fieldsOf(select);
    return targetsOf(select).flatMap((t) => {
      const field = fields[t.index ?? 0];
      return t.kind === "table" || fields.length > 1 && t.kind === "structure" ? [] : [{ target: t.name, source: field?.ref ?? "" }];
    });
  }
  return [];
}

/** The type part of a declaration, from the end of the name to the end of the statement without VALUE. */
function typeEdit(d: Declaration): Edit | undefined {
  const tokens = d.statement.getTokens();
  const name = nameToken(d);
  if (name === undefined || fromMacro(d.statement)) return undefined;
  const rest = tokens.slice(tokens.indexOf(name) + 1);
  const valueAt = rest.findIndex((t) => t.getStr().toUpperCase() === "VALUE");
  if (valueAt >= 0) return undefined;
  const last = rest.filter((t) => !/^[.,]$/.test(t.getStr())).at(-1);
  if (last === undefined) return undefined;
  const from = name.getEnd();
  const to = last.getEnd();
  if (from.getRow() !== to.getRow()) return undefined; // there may be comments in between
  const lower = tokens[0]!.getStr() !== tokens[0]!.getStr().toUpperCase();
  return {
    file: d.file.getFilename(),
    startRow: from.getRow(), startCol: from.getCol(), endRow: to.getRow(), endCol: to.getCol(),
    text: lower ? " type matnr" : " TYPE matnr",
  };
}

function nameToken(d: Declaration): Token | undefined {
  return d.statement.getTokens().find((t) => t.getStr().toUpperCase() === d.name);
}

const ADVICE = "Declare it with TYPE matnr, so that it follows the length of the data element.";

function declarationFinding(d: Declaration, p: Procedure | undefined, component: boolean): RawFinding | undefined {
  const token = nameToken(d);
  if (token === undefined) return undefined;
  const edit = component ? undefined : typeEdit(d);
  const base = { file: d.file.getFilename(), range: rangeOfToken(token), at: d.statement };
  return {
    ...(p === undefined ? base : at(p, d.statement, token)),
    effect: "wrong-result",
    effort: component ? "medium" : "small",
    message: component
      ? `Component ${d.name} holds a material number in ${OLD_LENGTH} characters. MATNR has 40.`
      : `${d.name} takes a material number and has ${OLD_LENGTH} characters. MATNR has 40, and what is longer gets cut off.`,
    advice: ADVICE,
    subjects: ["MATNR"],
    ...(component
      ? { noFix: "A longer component moves everything behind it. If the structure describes a file or an interface, the other side has to agree." }
      : edit === undefined
        ? { noFix: "The declaration has a VALUE, runs over several lines or comes from a macro." }
        : { fix: { title: `Declare ${d.name.toLowerCase()} with TYPE matnr`, edits: [edit] } }),
  };
}

/** `ls_mara-matnr(18)` and `ls_mara-matnr+0(18)`. */
function cutFinding(st: StatementNode, p: Procedure): RawFinding | undefined {
  for (const chain of all(st, E.FieldChain)) {
    const length = direct(chain, E.FieldLength);
    const offset = direct(chain, E.FieldOffset);
    if (length === undefined || length.concatTokens().replace(/\s/g, "") !== `(${OLD_LENGTH})`) continue;
    if (offset !== undefined && offset.concatTokens().replace(/\s/g, "") !== "+0") continue;
    const text = chain.concatTokens().replace(/[+(].*$/, "");
    if (!isMaterialRef(refOf(text, p.scope))) continue;
    const from = (offset ?? length).getFirstToken().getStart();
    const to = length.getLastToken().getEnd();
    // Only where the whole value is assigned: in a key or a file line, a longer value moves what follows.
    const plain = is(st, S.Move) && direct(st, E.Source)?.getChildren().length === 1 && !fromMacro(st);
    return {
      ...at(p, st, chain.getFirstToken()),
      effect: "wrong-result",
      effort: plain ? "small" : "medium",
      message: `Cuts ${text.toUpperCase()} at ${OLD_LENGTH} characters. MATNR has 40.`,
      advice: "Use the field as a whole. If only the number of characters in the output matters, format the output.",
      subjects: ["MATNR"],
      ...(plain
        ? {
            fix: {
              title: `Use ${inCaseOf(text, text)} without the length`,
              edits: [{ file: p.file.getFilename(), startRow: from.getRow(), startCol: from.getCol(), endRow: to.getRow(), endCol: to.getCol(), text: "" }],
            },
          }
        : { noFix: "The length may be part of a layout, for example a key or a line of a file." }),
    };
  }
  return undefined;
}

export const materialNumberLength: Rule = {
  id: "material-number-length",
  title: "Material numbers cut at 18 characters",
  about:
    "The material number has 40 characters instead of 18 in every table. A variable with a fixed length of 18 or an offset access keeps the first 18 and drops the rest without a message. Numbers stay short until longer ones are switched on, so this can go unnoticed for years; SAP asks for the change either way.",
  leavesAlone: "18-character fields that hold something else, numeric fields (TYPE n), and longer ones.",
  patch: "Declares the variable with TYPE matnr, or removes the length from an assignment. Components of structures are left to a person.",
  sources: ["material", "materialSwitch"],
  check: (ctx) => {
    const out: RawFinding[] = [];
    const reported = new Set<Declaration>();
    const isOld = (d: Declaration, p: Procedure | undefined): boolean => {
      const shape = p === undefined ? d.shape : resolve(d.shape, p.scope);
      return shape.kind === "char" && shape.length === OLD_LENGTH;
    };
    const report = (d: Declaration, component: boolean): void => {
      if (reported.has(d)) return;
      reported.add(d);
      const finding = declarationFinding(d, d.procedure, component);
      if (finding !== undefined) out.push(finding);
    };
    for (const d of ctx.model.declarations) {
      const component = d.origin === "component";
      if ((component || d.origin === "data") && isMaterialName(d.name) && isOld(d, d.procedure)) report(d, component);
    }
    for (const p of ctx.model.procedures) {
      for (const st of p.statements) {
        const cut = cutFinding(st, p);
        if (cut !== undefined) out.push(cut);
        for (const f of flows(st, p)) {
          if (!isMaterialRef(f.source)) continue;
          const variable = p.scope.variable(f.target);
          if (variable !== undefined && variable.origin === "data" && isOld(variable, p)) report(variable, false);
          else if (variable === undefined && f.target.includes("-")) {
            const shape = shapeOf(f.target, p.scope);
            if (shape?.kind !== "char" || shape.length !== OLD_LENGTH) continue;
            const [, name] = /-([^-]+)$/.exec(f.target) ?? [];
            const component = ctx.model.declarations.find((d) => d.origin === "component" && d.name === name && d.shape === shape);
            if (component !== undefined) report(component, true);
          }
        }
      }
    }
    return out;
  },
};

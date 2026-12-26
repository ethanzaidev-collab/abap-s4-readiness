import * as abaplint from "@abaplint/core";
import type { Range } from "../model.js";

export type StatementNode = abaplint.Nodes.StatementNode;
export type ExpressionNode = abaplint.Nodes.ExpressionNode;
export type AbapFile = abaplint.ABAPFile;
export type Token = abaplint.Token;

export const S = abaplint.Statements;
export const E = abaplint.Expressions;

type StatementClass = new () => unknown;
export const is = (st: StatementNode, ...types: StatementClass[]): boolean => types.some((t) => st.get() instanceof t);

/** Upper case, single blanks. ABAP does not care about the case of names. */
export const upper = (node: StatementNode | ExpressionNode): string => node.concatTokens().toUpperCase();

export const words = (node: StatementNode | ExpressionNode): string[] => upper(node).split(/\s+/).filter((w) => w !== "");

/** The text of the chained part only, without the keyword a chain shares and without the final comma or period. */
export function partText(st: StatementNode): string {
  return st.concatTokens().replace(/\s*[.,]\s*$/, "");
}

export function rangeOfToken(token: Token): Range {
  const start = token.getStart();
  const end = token.getEnd();
  return { startRow: start.getRow(), startCol: start.getCol(), endRow: end.getRow(), endCol: end.getCol() };
}

export function rangeOfNode(node: StatementNode | ExpressionNode): Range {
  const start = node.getFirstToken().getStart();
  const end = node.getLastToken().getEnd();
  return { startRow: start.getRow(), startCol: start.getCol(), endRow: end.getRow(), endCol: end.getCol() };
}

/** Code that came out of a macro has no position of its own in the file, so it must never be edited. */
export function fromMacro(st: StatementNode): boolean {
  return "vrow" in st.getFirstToken().getStart();
}

/** The content of a character literal, or undefined for anything else. */
export function literal(text: string): string | undefined {
  const m = /^(?:'((?:[^']|'')*)'|`((?:[^`]|``)*)`)$/.exec(text.trim());
  if (m === null) return undefined;
  return m[1] !== undefined ? m[1].replaceAll("''", "'") : (m[2] ?? "").replaceAll("``", "`");
}

/** Every descendant of the given type, also below another one of the same type. */
export function all(node: StatementNode | ExpressionNode, type: new () => object): readonly ExpressionNode[] {
  return node.findAllExpressionsRecursive(type as never);
}

export function first(node: StatementNode | ExpressionNode, type: new () => object): ExpressionNode | undefined {
  return node.findFirstExpression(type as never);
}

export function direct(node: StatementNode | ExpressionNode, type: new () => object): ExpressionNode | undefined {
  return node.findDirectExpression(type as never);
}

export function directs(node: StatementNode | ExpressionNode, type: new () => object): readonly ExpressionNode[] {
  return node.findDirectExpressions(type as never);
}

/** Descendants of a type, without looking into nodes for which `stop` is true. The start node itself is not tested. */
export function own(node: StatementNode | ExpressionNode, type: new () => object, stop: (node: ExpressionNode) => boolean): ExpressionNode[] {
  const out: ExpressionNode[] = [];
  const walk = (n: StatementNode | ExpressionNode): void => {
    for (const c of n.getChildren()) {
      if (!(c instanceof abaplint.Nodes.ExpressionNode)) continue;
      if (c.get() instanceof type) out.push(c);
      if (!stop(c)) walk(c);
    }
  };
  walk(node);
  return out;
}

/** Expressions of a statement for which `test` is true, in the order of the text. */
export function where(node: StatementNode | ExpressionNode, test: (node: ExpressionNode) => boolean): ExpressionNode[] {
  return node.getChildren().flatMap((c) => (c instanceof abaplint.Nodes.ExpressionNode ? [...(test(c) ? [c] : []), ...where(c, test)] : []));
}

/** True if one of the direct children is this keyword. */
export const hasKeyword = (node: ExpressionNode, keyword: string): boolean =>
  node.getChildren().some((c) => c instanceof abaplint.Nodes.TokenNode && c.getFirstToken().getStr().toUpperCase() === keyword);

/** The source text of a range. */
export function textOf(file: AbapFile, r: Range): string {
  const rows = file.getRawRows().slice(r.startRow - 1, r.endRow);
  if (rows.length === 0) return "";
  rows[rows.length - 1] = rows[rows.length - 1]!.slice(0, r.endCol - 1);
  rows[0] = rows[0]!.slice(r.startCol - 1);
  return rows.join("\n");
}

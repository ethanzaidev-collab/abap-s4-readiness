import { all, direct, directs, E, first, fromMacro, is, rangeOfNode, rangeOfToken, S, upper, words, type ExpressionNode, type StatementNode } from "../abap/nodes.js";
import { resolve, shapeOf, type Procedure } from "../abap/scope.js";
import { fieldsOf, targetsOf } from "../abap/sql.js";
import type { Fix, RelatedLocation } from "../model.js";
import type { RawFinding, Rule } from "./rule.js";

type Use =
  | { kind: "binary"; key: string[] | undefined; st: StatementNode }
  | { kind: "duplicates"; key: string[] | "table key" | "all fields" | undefined; st: StatementNode }
  | { kind: "index"; st: StatementNode }
  | { kind: "group"; st: StatementNode };

interface Pending {
  select: StatementNode;
  uses: Use[];
}

const SAY: Record<Use["kind"], string> = {
  binary: "BINARY SEARCH needs the table sorted by its key",
  duplicates: "finds duplicates only where they are next to each other",
  index: "takes the row at a fixed position",
  group: "forms groups from neighbouring rows",
};

/** The plain name of a table operand: `LT_ITEM`, `ME->MT_ITEM`, or undefined for anything more complex. */
function tableName(node: ExpressionNode | undefined): string | undefined {
  if (node === undefined) return undefined;
  const inline = first(node, E.InlineData);
  const text = upper(inline === undefined ? node : (first(inline, E.TargetField) ?? inline)).replace(/\[\s*\]$/, "").replace(/^@/, "").trim();
  return /^(ME->)?[\w/%$]+$/.test(text) ? text.replace(/^ME->/, "") : undefined;
}

/** Column names behind WITH KEY, or undefined if one is not a plain name. */
function binaryKey(st: StatementNode): string[] | undefined {
  const compare = direct(st, E.ComponentCompareSimple);
  if (compare === undefined) return undefined;
  const names = directs(compare, E.ComponentChainSimple).map(upper);
  const operators = compare.getChildren().filter((c) => c.concatTokens() === "=").length;
  return names.length > 0 && names.length === operators && names.every((n) => /^[\w/]+$/.test(n)) ? names : undefined;
}

function duplicatesKey(st: StatementNode): Extract<Use, { kind: "duplicates" }>["key"] {
  const text = upper(st);
  if (/ USING KEY /.test(text)) return undefined;
  const at = text.indexOf(" COMPARING ");
  if (at < 0) return "table key";
  const names = text.slice(at + 11).replace(/\s*\.$/, "").split(/\s+/);
  if (names.join(" ") === "ALL FIELDS") return "all fields";
  return names.every((n) => /^[\w/]+$/.test(n)) ? names : undefined;
}

/**
 * Walks through a procedure from top to bottom and remembers which tables were
 * filled by a SELECT without ORDER BY. It follows the text and not the control
 * flow: a SORT in one branch counts for all of them. Tables that are filled in
 * one procedure and read in another are not followed.
 */
function analyse(p: Procedure): Pending[] {
  const open = new Map<string, Pending[]>();
  const done = new Set<Pending>();
  const loops: (string | undefined)[] = [];
  const drop = (name: string | undefined): void => {
    if (name !== undefined) open.delete(name);
  };
  const use = (name: string | undefined, u: Use): void => {
    for (const x of (name === undefined ? undefined : open.get(name)) ?? []) {
      x.uses.push(u);
      done.add(x);
    }
  };
  const header = (name: string): boolean => {
    const v = p.scope.variable(name);
    if (v === undefined) return false;
    const shape = resolve(v.shape, p.scope);
    return shape.kind === "table" && shape.headerLine;
  };

  for (const st of p.statements) {
    // lt_item[ 1 ] can stand in any statement.
    for (const chain of [...all(st, E.FieldChain), ...all(st, E.Target)]) {
      const expression = direct(chain, E.TableExpression);
      if (expression !== undefined && /^\[\s*\d+\s*\]$/.test(expression.concatTokens())) {
        use(/^(?:ME->)?([\w/]+)\[/.exec(upper(chain))?.[1], { kind: "index", st });
      }
    }

    if (is(st, S.Select)) {
      const select = first(st, E.Select);
      const target = select === undefined ? undefined : targetsOf(select).find((t) => t.kind === "table");
      if (select === undefined || target === undefined) continue;
      const name = target.name.replace(/^ME->/, "");
      const shape = shapeOf(name, p.scope);
      const fixedOrder = shape?.kind === "table" && (shape.category === "sorted" || shape.category === "hashed");
      const ordered = directs(select, E.SQLOrderBy).length > 0;
      if (fixedOrder) continue;
      if (!target.appending) drop(name);
      if (!ordered) open.set(name, [...(open.get(name) ?? []), { select: st, uses: [] }]);
    } else if (is(st, S.Sort)) {
      drop(tableName(direct(st, E.Target)));
    } else if (is(st, S.Clear, S.Refresh, S.Free)) {
      for (const t of directs(st, E.Target)) {
        const name = tableName(t);
        // CLEAR on a table with a header line clears the header line only.
        if (name !== undefined && !(is(st, S.Clear) && header(name) && !upper(t).includes("["))) drop(name);
      }
    } else if (is(st, S.Move)) {
      const from = tableName(direct(st, E.Source));
      const carried = from === undefined ? undefined : open.get(from);
      for (const t of directs(st, E.Target)) {
        const to = tableName(t);
        if (to === undefined || to === from || (header(to) && !upper(t).includes("["))) continue;
        if (carried === undefined) drop(to);
        else open.set(to, carried);
      }
    } else if (is(st, S.Append, S.InsertInternal) && / LINES OF /.test(upper(st))) {
      const from = tableName(first(st, E.SimpleSource4) ?? first(st, E.Source) ?? first(st, E.SimpleSource1));
      const to = tableName(direct(st, E.Target));
      if (to !== undefined) open.set(to, [...new Set([...(open.get(to) ?? []), ...((from === undefined ? undefined : open.get(from)) ?? [])])]);
    } else if (is(st, S.ReadTable)) {
      const name = tableName(direct(st, E.SimpleSource2) ?? direct(st, E.Source));
      if (/ BINARY SEARCH\b/.test(upper(st))) use(name, { kind: "binary", key: binaryKey(st), st });
      else if (/ INDEX \d+\b/.test(upper(st))) use(name, { kind: "index", st });
    } else if (is(st, S.DeleteInternal)) {
      if (upper(st).startsWith("DELETE ADJACENT DUPLICATES ")) use(tableName(direct(st, E.Target)), { kind: "duplicates", key: duplicatesKey(st), st });
    } else if (is(st, S.Loop)) {
      const source = first(st, E.LoopSource);
      loops.push(tableName(source));
    } else if (is(st, S.EndLoop)) {
      loops.pop();
    } else if (is(st, S.At)) {
      if (/^AT (NEW|END OF) /.test(upper(st))) use(loops.at(-1), { kind: "group", st });
    } else if (is(st, S.Perform, S.CallFunction)) {
      // The callee may sort what it can change.
      const w = words(st);
      const from = w.findIndex((x) => x === "TABLES" || x === "CHANGING");
      if (from >= 0) for (const x of w.slice(from + 1)) drop(x.replace(/\[\]|\.$/g, ""));
    }
  }
  return [...done];
}

type Order = { by: string[] } | { byTableKey: true } | { reason: string };

/**
 * One sort order that serves every use, or the reason why there is none.
 *
 * Sorting by the key alone is not enough. If two rows have the same key, it
 * would still be open which of them a search finds, or which one is left after
 * the duplicates are gone. So the other columns follow behind the key.
 */
function sortOrder(uses: Use[], columns: string[] | "one value" | undefined): Order {
  const keys: string[][] = [];
  let tableKey = false;
  for (const u of uses) {
    if (u.kind === "index") return { reason: "Which row is meant to be the first one is a decision for someone who knows the process." };
    if (u.kind === "group") return { reason: "The order has to fit the group and the total inside the loop. That needs a look at the loop." };
    if (u.key === undefined) return { reason: "The key is not made up of plain field names." };
    if (u.key === "all fields") return { reason: "COMPARING ALL FIELDS needs a sort by every field." };
    if (u.key === "table key") tableKey = true;
    else keys.push(u.key);
  }
  if (columns === "one value") return keys.length === 0 || keys.flat().every((k) => k === "TABLE_LINE") ? { byTableKey: true } : { reason: "The key does not fit the table." };
  if (tableKey) return { reason: "The duplicates are found by the table key, and that depends on the types of the fields. Name the fields to compare first." };
  const longest = keys.reduce((x, y) => (y.length > x.length ? y : x), []);
  if (!keys.every((k) => k.every((f, i) => longest[i] === f))) return { reason: "The table is used with different keys, and one sort order cannot serve all of them." };
  const key = longest.join(", ").toLowerCase();
  if (columns === undefined) {
    return { reason: `The columns of the table are not in the statement. SORT by ${key} is enough if that identifies a row. If not, decide which of several rows comes first.` };
  }
  if (!longest.every((f) => columns.includes(f))) return { reason: "The key does not fit the columns that are read." };
  return { by: [...longest, ...columns.filter((c) => !longest.includes(c))] };
}

/** The columns of the internal table that the SELECT fills, under their names in the table. */
function columnsOf(p: Procedure, select: ExpressionNode): string[] | "one value" | undefined {
  const target = targetsOf(select).find((t) => t.kind === "table")!;
  const fields = fieldsOf(select).map((f) => f.name);
  const table = shapeOf(target.name.replace(/^ME->/, ""), p.scope);
  if (table?.kind !== "table" || fields.length === 0 || fields.includes("*") || fields.includes("")) return undefined;
  const row = resolve(table.row, p.scope);
  if (row.kind === "struct") {
    if (row.includes.length > 0) return undefined;
    const names = [...row.fields.keys()];
    if (target.corresponding) return fields.filter((f) => names.includes(f));
    return names.length >= fields.length ? names.slice(0, fields.length) : undefined;
  }
  if (row.kind === "char" || (row.kind === "ref" && fields.length === 1 && !target.corresponding)) return "one value";
  return target.corresponding ? fields : undefined;
}

function plan(p: Procedure, x: Pending): { fix?: Fix; noFix?: string } {
  const select = first(x.select, E.Select)!;
  const target = targetsOf(select).find((t) => t.kind === "table")!;
  if (fromMacro(x.select)) return { noFix: "The statement comes from a macro. Change the macro." };
  if (target.appending) return { noFix: "The table is filled in several steps. It has to be sorted after the last one." };
  if (/ PACKAGE SIZE /.test(upper(x.select))) return { noFix: "The table is filled in packages." };
  const order = sortOrder(x.uses, columnsOf(p, select));
  if ("reason" in order) return { noFix: order.reason };

  const rows = p.file.getRawRows();
  const range = rangeOfNode(x.select);
  const lineAfter = rows[range.endRow - 1] ?? "";
  const next = p.statements[p.statements.indexOf(x.select) + 1];
  if (next !== undefined && rangeOfNode(next).startRow === range.endRow) return { noFix: "Another statement follows on the same line." };
  const indent = /^\s*/.exec(rows[range.startRow - 1] ?? "")![0];
  const upperCase = x.select.getFirstToken().getStr() === "SELECT";
  const say = (s: string): string => (upperCase ? s : s.toLowerCase());
  const name = target.name.toLowerCase();
  const by = "by" in order ? ` ${say("BY")} ${order.by.join(" ").toLowerCase()}` : "";
  const eol = lineAfter.endsWith("\r") ? "\r" : "";
  const end = { startRow: range.endRow, startCol: lineAfter.length + 1, endRow: range.endRow, endCol: lineAfter.length + 1 };
  return {
    fix: {
      title: "by" in order ? `Sort ${name} after the SELECT, by ${order.by.join(", ").toLowerCase()}` : `Sort ${name} after the SELECT`,
      edits: [{ file: p.file.getFilename(), ...end, text: `\n${indent}${say("SORT")} ${name}${by}.${eol}` }],
    },
  };
}

export const implicitOrder: Rule = {
  id: "implicit-order",
  title: "Code that counts on an order nobody asked for",
  about:
    "Without ORDER BY the order of a result is undefined. On other databases, and with pool and cluster tables above all, rows often arrived in the order of the key, and code came to rely on it. On SAP HANA they need not. A binary search then misses rows that are there, duplicates stay, and the first row is another one.",
  leavesAlone:
    "Results that are sorted afterwards, sorted and hashed tables, and loops that work in any order. A table that is filled in one method and searched in another is not followed.",
  patch:
    "Adds a SORT after the SELECT: by the search key, then by the other columns, so that it is also settled which of several rows with the same key comes first. Only if the statement names its columns and one order serves every use of the table.",
  sources: ["orderBy", "hanaChecks", "duplicates"],
  check: (ctx) => {
    const out: RawFinding[] = [];
    for (const p of ctx.model.procedures) {
      for (const x of analyse(p)) {
        const file = p.file.getFilename();
        const table = targetsOf(first(x.select, E.Select)!).find((t) => t.kind === "table")!.name.toLowerCase();
        const related: RelatedLocation[] = x.uses.map((u) => ({ file, ...rangeOfNode(u.st), message: `This statement ${u.kind === "binary" ? "searches with BINARY SEARCH" : SAY[u.kind]}.` }));
        const kinds = [...new Set(x.uses.map((u) => SAY[u.kind]))];
        const rows = [...new Set(related.map((r) => r.startRow))];
        const planned = plan(p, x);
        out.push({
          file,
          range: rangeOfToken(x.select.getFirstToken()),
          at: x.select,
          effect: "wrong-result",
          effort: planned.fix === undefined ? "medium" : "small",
          message: `No ORDER BY, but line ${rows.join(", ")} depends on the order of ${table}: ${kinds.join("; ")}.`,
          advice: "Sort the table after the SELECT, or add ORDER BY.",
          subjects: [],
          related,
          ...planned,
        });
      }
    }
    return out;
  },
};

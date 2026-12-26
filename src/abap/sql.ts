import { all, direct, E, hasKeyword, is, literal, own, S, upper, where } from "./nodes.js";
import type { ExpressionNode, StatementNode, Token } from "./nodes.js";
import type { Scope } from "./scope.js";
import { isInternalTable } from "./scope.js";

export type AccessMode = "read" | "lock" | "write";

export interface Access {
  table: string;
  mode: AccessMode;
  token: Token;
  /** The name comes from a literal or a constant in a dynamic clause. */
  dynamic: boolean;
  /** For reads, the SELECT it belongs to. */
  select?: ExpressionNode;
}

const READS = [S.Select, S.SelectLoop, S.OpenCursor, S.With, S.WithLoop];
const WRITES = [S.InsertDatabase, S.UpdateDatabase, S.ModifyDatabase, S.DeleteDatabase, S.MergeDatabase];
/** `MODIFY bsis.` can mean both. Only the declarations tell, and the parser goes by the form of the statement. */
const SHORT = [S.ModifyInternal, S.InsertInternal, S.DeleteInternal];

/** Every database table a statement touches, and how. */
export function accessesOf(st: StatementNode, scope: Scope): Access[] {
  if (is(st, ...SHORT)) return shortForm(st, scope);
  const reads = is(st, ...READS);
  if (!reads && !is(st, ...WRITES)) return [];
  const out: Access[] = [];
  if (!reads) {
    const target = direct(st, E.DatabaseTable);
    if (target !== undefined) {
      const ambiguous = canMeanInternalTable(st);
      for (const { name, token, dynamic } of namesIn(target, scope)) {
        if (dynamic || !ambiguous || !isInternalTable(name, scope)) out.push({ table: name, mode: "write", token, dynamic });
      }
    }
  }
  for (const select of selectsIn(st)) {
    const lock = /^SELECT SINGLE FOR UPDATE /.test(upper(select));
    for (const s of sourceNodes(select)) {
      const db = direct(s, E.DatabaseTable);
      if (db === undefined) continue; // FROM @itab, or a name defined with WITH
      for (const { name, token, dynamic } of namesIn(db, scope)) {
        out.push({ table: name, mode: lock ? "lock" : "read", token, dynamic, select });
      }
    }
  }
  return out;
}

/** UPDATE, INSERT ... FROM and DELETE FROM always mean the database. These two forms go to an internal table if there is one. */
function canMeanInternalTable(st: StatementNode): boolean {
  const text = upper(st);
  return (is(st, S.ModifyDatabase) && !text.includes(" FROM TABLE ")) || (is(st, S.DeleteDatabase) && !/^DELETE FROM | FROM TABLE /.test(text));
}

/**
 * `MODIFY bsis.` and `DELETE bsis FROM ls_bsis.` look the same for a database
 * table and an internal one. The first needs a TABLES statement to mean the
 * database. The second means it whenever there is no internal table of that name.
 */
function shortForm(st: StatementNode, scope: Scope): Access[] {
  const text = upper(st);
  const bare = /^(?:MODIFY|INSERT|DELETE) ([A-Z_/][\w/]*) ?\.$/.exec(text)?.[1];
  const from = /^DELETE ([A-Z_/][\w/]*) FROM [^ ]+ ?\.$/.exec(text)?.[1];
  const name = bare ?? from;
  if (name === undefined) return [];
  const variable = scope.variable(name);
  if (variable === undefined ? bare !== undefined : variable.origin !== "tables") return [];
  const token = st.getTokens().find((t) => t.getStr().toUpperCase() === name);
  return token === undefined ? [] : [{ table: name, mode: "write", token, dynamic: false }];
}

function namesIn(db: ExpressionNode, scope: Scope): { name: string; token: Token; dynamic: boolean }[] {
  const token = db.getFirstToken();
  const text = db.concatTokens().trim();
  if (!text.startsWith("(")) return [{ name: text.toUpperCase(), token, dynamic: false }];
  const inner = text.slice(1, -1).trim();
  const content = literal(inner) ?? constantValue(inner, scope);
  if (content === undefined) return [];
  // The clause may hold a whole join: 'vbak AS h INNER JOIN konv AS k ON ...'
  const names = content.toUpperCase().match(/(?:^\s*|\bJOIN\s+)\(*\s*[A-Z_/][\w/]*/g) ?? [];
  return names.map((n) => ({ name: n.replace(/^\s*JOIN\s+/, "").replace(/[(\s]/g, ""), token, dynamic: true }));
}

/** The value of a constant. A variable with a VALUE can change, so it does not count. */
export function constantValue(name: string, scope: Scope): string | undefined {
  const v = scope.variable(name.toUpperCase());
  return v?.origin === "constant" ? v.value : undefined;
}

/**
 * The parser has several nodes for a SELECT: one for the statement, others for
 * a subquery and for the second part of a UNION. All of them hold the keyword.
 */
const isQuery = (node: ExpressionNode): boolean => hasKeyword(node, "SELECT");

/** Every SELECT of a statement, outer ones first: subqueries, the parts of a WITH and of a UNION included. */
export const selectsIn = (st: StatementNode): ExpressionNode[] => where(st, isQuery);

/** Nodes that belong to this SELECT and not to one inside of it. */
export const ofQuery = (select: ExpressionNode, type: new () => object): ExpressionNode[] => own(select, type, isQuery);

/** The data sources of one SELECT, without those of its subqueries. */
export function sourceNodes(select: ExpressionNode): ExpressionNode[] {
  return ofQuery(select, E.SQLFromSource);
}

export interface SqlSource {
  table: string;
  /** The name fields are addressed with: the alias, or the table itself. */
  alias: string;
  hasAlias: boolean;
  token: Token;
}

export function sourcesOf(select: ExpressionNode): SqlSource[] {
  const out: SqlSource[] = [];
  for (const s of sourceNodes(select)) {
    const db = direct(s, E.DatabaseTable);
    if (db === undefined) continue;
    const table = db.concatTokens().trim().toUpperCase();
    const alias = direct(s, E.SQLAsName);
    out.push({ table, alias: alias === undefined ? table : upper(alias), hasAlias: alias !== undefined, token: db.getFirstToken() });
  }
  return out;
}

/**
 * The table a field name with a prefix belongs to. A subquery can use the
 * tables of the SELECT around it, and its own come first.
 */
export function sourceOf(st: StatementNode, select: ExpressionNode, alias: string): SqlSource | undefined {
  const around = selectsIn(st).filter((s) => s !== select && where(s, (n) => n === select).length > 0).reverse();
  return [select, ...around].flatMap(sourcesOf).find((s) => s.alias === alias);
}

export interface SqlField {
  /** The name in the result: the alias, or the field. `*` for all. */
  name: string;
  /** `VBAK-VBELN`, if it is a plain field of a known source. */
  ref: string | undefined;
}

export function fieldsOf(select: ExpressionNode): SqlField[] {
  const sources = sourcesOf(select);
  // Fields after GROUP BY and ORDER BY are different nodes; those of a subquery belong to its own SELECT.
  const fields = ofQuery(select, E.SQLField);
  if (fields.length === 0) return /\bSELECT (SINGLE |DISTINCT |FOR UPDATE )*\*/.exec(upper(select))?.index === firstSelect(select) ? [{ name: "*", ref: undefined }] : [];
  return fields.map((f) => {
    const alias = direct(f, E.SQLAsName);
    const plain = f.getChildren()[0];
    const text = plain?.get() instanceof E.SQLFieldName ? plain.concatTokens().toUpperCase() : undefined;
    if (text === "*" || upper(f) === "*") return { name: "*", ref: undefined };
    const [prefix, field] = text?.includes("~") === true ? text.split("~") : [undefined, text];
    const source = prefix === undefined ? (sources.length === 1 ? sources[0] : undefined) : sources.find((s) => s.alias === prefix);
    const ref = field !== undefined && source !== undefined ? `${source.table}-${field}` : undefined;
    return { name: alias === undefined ? (field ?? "") : upper(alias), ref };
  });
}

/** Where the SELECT begins in the text of its node, which may start with a bracket, UNION or EXISTS. */
const firstSelect = (select: ExpressionNode): number => upper(select).search(/\bSELECT\b/);

export interface SqlTarget {
  kind: "table" | "structure" | "field";
  name: string;
  inline: boolean;
  appending: boolean;
  corresponding: boolean;
  /** Position in INTO (a, b). */
  index?: number;
}

export function targetsOf(select: ExpressionNode): SqlTarget[] {
  const table = ofQuery(select, E.SQLIntoTable)[0];
  const structure = ofQuery(select, E.SQLIntoStructure)[0];
  const list = ofQuery(select, E.SQLIntoList)[0];
  const read = (node: ExpressionNode, kind: SqlTarget["kind"], holder: ExpressionNode, index?: number): SqlTarget => {
    const inline = all(node, E.InlineData)[0];
    const text = inline === undefined ? node : (all(inline, E.TargetField)[0] ?? inline);
    const base = {
      kind,
      name: upper(text).replace(/^@/, "").replace(/\[\s*\]$/, "").trim(),
      inline: inline !== undefined,
      appending: upper(holder).startsWith("APPENDING"),
      corresponding: upper(holder).includes("CORRESPONDING FIELDS"),
    };
    return index === undefined ? base : { ...base, index };
  };
  if (table !== undefined) return all(table, E.SQLTarget).slice(0, 1).map((t) => read(t, "table", table));
  if (structure !== undefined) return all(structure, E.SQLTarget).slice(0, 1).map((t) => read(t, "structure", structure));
  if (list !== undefined) return all(list, E.SQLTarget).map((t, i) => read(t, "field", list, i));
  return [];
}

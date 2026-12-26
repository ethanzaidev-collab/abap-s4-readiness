/**
 * What a variable looks like, as far as its declaration says.
 *
 * An export of custom code does not contain the SAP objects it refers to, so
 * `vbak-vbeln` cannot be resolved to a type and a length. For the rules the name
 * is what counts, and it is kept: a variable declared with `TYPE vbak-vbeln`
 * has the reference `VBAK-VBELN`, whether or not VBAK is known.
 */
export type TableCategory = "standard" | "sorted" | "hashed" | "unknown";

export type Shape =
  | { kind: "ref"; name: string }
  | { kind: "like"; chain: string }
  | { kind: "line-of"; of: Shape }
  | { kind: "char"; length: number }
  | { kind: "struct"; fields: Map<string, Shape>; includes: Shape[] }
  | { kind: "table"; row: Shape; category: TableCategory; key: TableKey; headerLine: boolean }
  | { kind: "object"; className: string }
  | { kind: "other" };

export type TableKey = "default" | "empty" | "unspecified" | string[];

const OTHER: Shape = { kind: "other" };
const NAME = /^[A-Z_/%$#&*][\w/%$#&*-]*$/;
/** Built-in types that are neither character fields nor references to anything. */
const BUILT_IN = new Set(["N", "D", "T", "I", "P", "X", "F", "B", "S", "STRING", "XSTRING", "INT8", "DECFLOAT", "DECFLOAT16", "DECFLOAT34", "ANY", "DATA", "SIMPLE", "CLIKE", "CSEQUENCE", "NUMERIC", "XSEQUENCE", "TABLE", "UTCLONG"]);

export interface Declared {
  name: string;
  shape: Shape;
  /** The literal behind VALUE, without quotes. */
  value: string | undefined;
}

/**
 * Reads `name(18) TYPE c LENGTH 18 VALUE 'X'` and its variants. The parser has
 * already accepted the statement, so this only has to tell known forms apart.
 */
export function readDeclaration(text: string): Declared | undefined {
  const m = /^(!?[^\s(]+)(?:\((\d+)\))?\s*(.*)$/su.exec(text.trim());
  if (m === null) return undefined;
  const name = (m[1] ?? "").replace(/^!/, "").toUpperCase();
  const rest = m[3] ?? "";
  const valueText = /\bVALUE\s+('(?:[^']|'')*'|`(?:[^`]|``)*`)/i.exec(rest)?.[1];
  const value = valueText === undefined ? undefined : valueText.slice(1, -1);
  const clause = rest.replace(/\bVALUE\b.*$/is, "").trim();
  return { name, shape: readType(clause, m[2] === undefined ? undefined : Number(m[2])), value };
}

export function readType(clause: string, lengthInName?: number): Shape {
  const w = clause.toUpperCase().split(/\s+/).filter((x) => x !== "");
  const headerLine = /\bWITH HEADER LINE\b/.test(w.join(" "));
  if (w.length === 0) return { kind: "char", length: lengthInName ?? 1 };

  const occurs = w.indexOf("OCCURS");
  if (occurs > 0) {
    const row = readType(clause.split(/\s+/).slice(0, occurs).join(" "));
    return { kind: "table", row, category: "standard", key: "default", headerLine };
  }

  const like = w[0] === "LIKE";
  if (w[0] !== "TYPE" && !like) return OTHER;
  const target = (name: string | undefined): Shape => {
    if (name === undefined || !(NAME.test(name) || name.startsWith("<"))) return OTHER;
    return like ? { kind: "like", chain: name } : BUILT_IN.has(name) ? OTHER : { kind: "ref", name };
  };

  if (w[1] === "LINE" && w[2] === "OF") return { kind: "line-of", of: target(w[3]) };
  if (w[1] === "REF" && w[2] === "TO") return { kind: "object", className: w[3] ?? "" };
  if (w[1] === "REF" || w[1] === "RANGE") return OTHER;

  const tableAt = w.indexOf("TABLE");
  if (tableAt === 1 || tableAt === 2) {
    if (w[tableAt + 1] !== "OF") return OTHER;
    const category: TableCategory =
      tableAt === 1 || w[1] === "STANDARD" ? "standard" : w[1] === "SORTED" ? "sorted" : w[1] === "HASHED" ? "hashed" : "unknown";
    const row = w[tableAt + 2] === "REF" ? OTHER : target(w[tableAt + 2]);
    return { kind: "table", row, category, key: readKey(w.slice(tableAt + 3)), headerLine };
  }

  const lengthAt = w.indexOf("LENGTH");
  const length = lengthAt > 0 ? Number(w[lengthAt + 1]) : lengthInName;
  if (!like && w[1] === "C") return { kind: "char", length: Number.isNaN(length) ? 0 : (length ?? 1) };
  const dictionaryChar = /^CHAR(\d+)$/.exec(w[1] ?? "");
  if (!like && dictionaryChar !== null) return { kind: "char", length: Number(dictionaryChar[1]) };
  return target(w[1]);
}

function readKey(w: string[]): TableKey {
  if (w.includes("EMPTY")) return "empty";
  if (w.includes("DEFAULT")) return "default";
  const at = w.indexOf("KEY");
  if (at < 0) return "unspecified";
  const fields: string[] = [];
  for (const x of w.slice(at + 1)) {
    if (["WITH", "INITIAL", "READ-ONLY", "COMPONENTS"].includes(x)) break;
    fields.push(x);
  }
  return fields;
}

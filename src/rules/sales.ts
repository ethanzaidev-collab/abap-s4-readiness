import { all, E, fromMacro, rangeOfToken, upper, type ExpressionNode, type StatementNode } from "../abap/nodes.js";
import { refOf, type Procedure } from "../abap/scope.js";
import { accessesOf, fieldsOf, ofQuery, selectsIn, sourceOf, sourcesOf, targetsOf, type Access } from "../abap/sql.js";
import { tableFact, VAKEY_FIELDS, VAKEY_TABLES } from "../catalog.js";
import type { Edit, Fix } from "../model.js";
import { at, eachStatement, inCaseOf, list, type RawFinding, type Rule } from "./rule.js";

const MACRO = "The statement comes from a macro. Change the macro.";

interface Plan {
  fix?: Fix;
  noFix?: string;
}

/** Replaces the table name, and the same name where it is used as a prefix. */
function renameSource(p: Procedure, st: StatementNode, from: string, to: string): Edit[] {
  const file = p.file.getFilename();
  const edits: Edit[] = [];
  for (const select of selectsIn(st)) {
    for (const s of sourcesOf(select)) {
      if (s.table === from) edits.push({ file, ...rangeOfToken(s.token), text: inCaseOf(s.token.getStr(), to) });
    }
  }
  const prefix = `${from}~`;
  for (const t of st.getTokens()) {
    if (!t.getStr().toUpperCase().startsWith(prefix)) continue;
    const start = rangeOfToken(t);
    edits.push({ file, ...start, endCol: start.startCol + from.length, text: inCaseOf(t.getStr().slice(0, from.length), to) });
  }
  return edits;
}

function planKonv(p: Procedure, st: StatementNode, hits: Access[]): Plan {
  if (fromMacro(st)) return { noFix: MACRO };
  if (hits.some((h) => h.mode === "lock")) return { noFix: "FOR UPDATE does not work on a view." };
  if (hits.some((h) => h.dynamic)) return { noFix: "The table name is in a literal. Check what else uses it." };
  for (const h of hits) {
    if (h.select === undefined) return { noFix: "The SELECT could not be taken apart." };
    const star = fieldsOf(h.select).some((f) => f.name === "*");
    const targets = targetsOf(h.select);
    const isSubquery = h.select !== selectsIn(st)[0];
    if (star && !isSubquery && !(targets.length > 0 && targets.every((t) => t.corresponding))) {
      return {
        noFix:
          "SELECT * fills the target by position. That V_KONV has the columns of KONV in the same order could not be checked in a public source. Name the fields, or use CORRESPONDING FIELDS OF, and the patch becomes possible.",
      };
    }
  }
  return { fix: { title: "Read V_KONV instead of KONV", edits: renameSource(p, st, "KONV", "V_KONV") } };
}

export const konvRead: Rule = {
  id: "konv-read",
  title: "Pricing conditions are no longer in KONV",
  about:
    "Conditions of a document are stored in PRCD_ELEMENTS. KONV is still in the ABAP Dictionary, because declarations use it, so a SELECT on it is not an obvious error. The conversion moves the old rows and leaves an empty table: the SELECT finds nothing, for old documents and for new ones.",
  leavesAlone: "Types and structures based on KONV, internal tables of that name, and the condition master (KONH, KONP).",
  patch:
    "Reads the compatibility view V_KONV, which shows the rows of PRCD_ELEMENTS in the format of KONV. PRCD_ELEMENTS itself is not a drop-in replacement: fields are longer, and amounts may have more decimal places. Only for a SELECT that names its fields.",
  sources: ["pricing", "salesLearning", "konvEmpty", "konvView"],
  check: (ctx) =>
    eachStatement(ctx, (st, p) => {
      const hits = accessesOf(st, p.scope).filter((a) => a.table === "KONV" && a.mode !== "write");
      if (hits.length === 0) return undefined;
      return {
        ...at(p, st, hits[0]!.token),
        effect: "wrong-result",
        effort: "small",
        message: "Reads KONV, which is empty. The conditions are in PRCD_ELEMENTS now.",
        advice: "Read the compatibility view V_KONV.",
        subjects: ["KONV"],
        ...planKonv(p, st, hits),
      };
    }),
};

export const konvWrite: Rule = {
  id: "konv-write",
  title: "Changes to KONV reach nobody",
  about:
    "The application reads and writes conditions in PRCD_ELEMENTS, through an access class. A row changed in KONV stays there and has no influence on any document.",
  leavesAlone: "Changes to internal tables, also if they are called KONV.",
  sources: ["pricing", "salesLearning"],
  check: (ctx) =>
    eachStatement(ctx, (st, p) => {
      const hit = accessesOf(st, p.scope).find((a) => a.table === "KONV" && a.mode === "write");
      if (hit === undefined) return undefined;
      return {
        ...at(p, st, hit.token),
        effect: "no-effect",
        effort: "large",
        message: "Changes KONV. The document keeps the conditions it has in PRCD_ELEMENTS.",
        advice: "Change the document through its interface, for example a BAPI for sales orders, and let pricing write the conditions.",
        subjects: ["KONV"],
        noFix: "What the change is meant to do to the document is not in the statement.",
      };
    }),
};

type DocumentKind = "sales document" | "delivery" | "billing document";

const HOME: Readonly<Record<string, Partial<Record<DocumentKind, string>>>> = {
  VBUK: { "sales document": "VBAK", delivery: "LIKP", "billing document": "VBRK" },
  VBUP: { "sales document": "VBAP", delivery: "LIPS" },
};

const KIND_OF_REF: Readonly<Record<string, DocumentKind>> = {
  VBELN_VA: "sales document",
  "VBAK-VBELN": "sales document",
  "VBAP-VBELN": "sales document",
  "VBEP-VBELN": "sales document",
  "VBKD-VBELN": "sales document",
  VBELN_VL: "delivery",
  "LIKP-VBELN": "delivery",
  "LIPS-VBELN": "delivery",
  VBELN_VF: "billing document",
  "VBRK-VBELN": "billing document",
  "VBRP-VBELN": "billing document",
};

/** Fields of VBUK and VBUP that are the key or a status. Others, such as VBTYP, are not part of what was moved. */
const STATUS_FIELDS: Readonly<Record<string, readonly string[]>> = {
  VBUK: ["VBELN", "GBSTK", "LFSTK", "LFGSK", "WBSTK", "FKSTK", "FKSAK", "BESTK", "ABSTK", "CMGST"],
  VBUP: ["VBELN", "POSNR", "GBSTA", "LFSTA", "LFGSA", "WBSTA", "FKSTA", "FKSAA", "BESTA", "ABSTA"],
};

/** Which kind of document the number in the WHERE condition belongs to, judged by how the variable is declared. */
function documentKind(select: ExpressionNode, p: Procedure): DocumentKind | undefined {
  for (const c of all(select, E.SQLCompare)) {
    const [left, operator, right] = c.getChildren();
    if (left === undefined || right === undefined || !["=", "EQ"].includes(operator?.concatTokens().toUpperCase() ?? "")) continue;
    if (left.concatTokens().toUpperCase().replace(/^.*~/, "") !== "VBELN") continue;
    const ref = refOf(right.concatTokens(), p.scope);
    return ref === undefined ? undefined : KIND_OF_REF[ref];
  }
  return undefined;
}

function planStatus(p: Procedure, st: StatementNode, hits: Access[]): Plan {
  const hit = hits[0]!;
  if (fromMacro(st)) return { noFix: MACRO };
  if (hits.length > 1 || hit.mode !== "read" || hit.dynamic || hit.select === undefined) return { noFix: "Needs a decision by a person." };
  const table = hit.table;
  if (sourcesOf(hit.select).length > 1) {
    return { noFix: "The status is read with a join. Take it from the document table that is already there and drop the join." };
  }
  if (selectsIn(st).length > 1) return { noFix: "The status is read in a subquery or in a part of a UNION. A condition on the document table can replace it." };
  const allowed = STATUS_FIELDS[table] ?? [];
  const named = [...all(hit.select, E.SQLFieldName), ...all(hit.select, E.SQLAliasField)].map((n) => upper(n).replace(/^.*~/, ""));
  if (fieldsOf(hit.select).some((f) => f.name === "*")) return { noFix: "SELECT * would fill a structure of another table. Name the status fields that are needed." };
  if (fieldsOf(hit.select).length === 0) return { noFix: "Which fields are read is only known at run time." };
  const other = named.find((n) => !allowed.includes(n));
  if (other !== undefined) return { noFix: `${other} is not one of the status fields that are known to have moved under the same name.` };
  const kind = documentKind(hit.select, p);
  const home = kind === undefined ? undefined : HOME[table]?.[kind];
  if (kind === undefined || home === undefined) {
    return { noFix: "The declaration of the document number does not say whether it is a sales document, a delivery or a billing document, and each has its own table." };
  }
  return { fix: { title: `Read the status from ${home}, because the number is that of a ${kind}`, edits: renameSource(p, st, table, home) } };
}

export const statusTables: Rule = {
  id: "status-tables",
  title: "Document status is no longer in VBUK and VBUP",
  about:
    "The status fields are now part of the document tables: VBAK and VBAP, LIKP and LIPS, VBRK. After a conversion the old rows can still be in VBUK and VBUP, and new documents get none. A SELECT on them therefore looks right in a first test with old documents.",
  leavesAlone: "Types based on VBUK and VBUP, and internal tables of that name.",
  patch:
    "Reads the document table instead, if the declaration of the document number shows which one it is (for example VBELN_VA or VBAK-VBELN) and only key and status fields are used.",
  sources: ["sdModels", "kbaStatusRows", "kbaStatusFields"],
  check: (ctx) =>
    eachStatement(ctx, (st, p) => {
      const hits = accessesOf(st, p.scope).filter((a) => a.table === "VBUK" || a.table === "VBUP");
      if (hits.length === 0) return undefined;
      const write = hits.find((h) => h.mode === "write");
      const hit = write ?? hits[0]!;
      const now = tableFact(hit.table)!.now;
      const finding: RawFinding = {
        ...at(p, st, hit.token),
        effect: write === undefined ? "wrong-result" : "no-effect",
        effort: write === undefined ? "small" : "large",
        message:
          write === undefined
            ? `Reads ${list(hits.map((h) => h.table))}, which gets no rows for new documents. The status is now in ${now}.`
            : `Changes ${hit.table}. The status that counts is in ${now}.`,
        advice: write === undefined ? "Read the status from the table of the document." : "Let the application set the status, through the interface of the document.",
        subjects: [...new Set(hits.map((h) => h.table))],
        ...(write === undefined ? planStatus(p, st, hits) : { noFix: "A status is the result of processing the document and cannot be written past it." }),
      };
      if (finding.fix === undefined && write === undefined) finding.effort = "medium";
      return finding;
    }),
};

const VAKEY_REF = new RegExp(`^(${VAKEY_TABLES.join("|")})-(${VAKEY_FIELDS.join("|")})$`);

function vakeyInSql(st: StatementNode): { ref: string; node: ExpressionNode } | undefined {
  for (const select of selectsIn(st)) {
    const sources = sourcesOf(select);
    const nodes = [...ofQuery(select, E.SQLFieldName), ...ofQuery(select, E.SQLAliasField)];
    for (const node of nodes) {
      const [a, b] = upper(node).split("~");
      const field = b ?? a ?? "";
      if (!VAKEY_FIELDS.includes(field)) continue;
      const source = b === undefined ? (sources.length === 1 ? sources[0] : undefined) : sourceOf(st, select, a ?? "");
      if (source !== undefined && VAKEY_TABLES.includes(source.table)) return { ref: `${source.table}-${field}`, node };
    }
  }
  return undefined;
}

function vakeyInCode(st: StatementNode, p: Procedure): { ref: string; node: ExpressionNode } | undefined {
  for (const node of [...all(st, E.TypeName), ...all(st, E.FieldChain), ...all(st, E.Target)]) {
    const text = upper(node).replace(/[+(].*$/, "");
    if (!/-(VAKEY|VADAT)$/.test(text)) continue;
    const root = text.split("-")[0]!;
    const ref = node.get() instanceof E.TypeName || p.scope.variable(root) === undefined ? text : refOf(text, p.scope);
    if (ref !== undefined && VAKEY_REF.test(ref)) return { ref, node };
  }
  return undefined;
}

export const conditionVakey: Rule = {
  id: "condition-vakey",
  title: "VAKEY and VADAT are gone from the condition headers",
  about:
    "The concatenated key VAKEY and the data part VADAT were removed from KONH, NACH, KOND3, KONDN, KONHM, J_3GPRLHD and WIND. A SELECT, a type or a field access that names them no longer passes the syntax check.",
  leavesAlone: "Fields called VAKEY in structures of one's own, and KONH without these fields.",
  sources: ["pricing"],
  check: (ctx) =>
    eachStatement(ctx, (st, p) => {
      const hit = vakeyInSql(st) ?? vakeyInCode(st, p);
      if (hit === undefined) return undefined;
      return {
        ...at(p, st, hit.node.getFirstToken()),
        effect: "fails",
        effort: "medium",
        message: `Uses ${hit.ref}, a field that no longer exists.`,
        advice: "Read the key fields from the condition table (A...), or let the service class CL_COND_VAKEY_SRV build the long key.",
        subjects: [hit.ref],
        noFix: "The condition table to read depends on the condition record.",
      };
    }),
};

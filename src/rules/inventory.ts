import { all, directs, E, is, S, upper } from "../abap/nodes.js";
import { accessesOf } from "../abap/sql.js";
import { CALCULATED_FIELDS, tableFact, type TableGroup } from "../catalog.js";
import { at, eachStatement, list, type Rule } from "./rule.js";

const groupOf = (table: string): TableGroup | undefined => tableFact(table)?.group;
const inventory = (table: string, ...groups: TableGroup[]): boolean => {
  const g = groupOf(table);
  return g !== undefined && groups.includes(g);
};

export const materialDocumentWrite: Rule = {
  id: "material-document-write",
  title: "Writes to material documents and stock are lost",
  about:
    "Material documents are stored in MATDOC, and stock is added up from it. INSERT, UPDATE, MODIFY and DELETE on MKPF, MSEG or a stock table still run, on the old table, without any effect on what the application reads. The same is true of quantity and value fields in tables that also hold master data, such as MARD-LABST or MBEW-SALK3.",
  leavesAlone:
    "Master data attributes in the same tables, for example the storage bin in MARD: they can still be written. A MODIFY or INSERT of whole rows of such a table is not reported, because the statement does not show which fields matter.",
  sources: ["inventoryWrites", "inventory", "valuation"],
  check: (ctx) =>
    eachStatement(ctx, (st, p) => {
      for (const a of accessesOf(st, p.scope)) {
        if (a.mode !== "write") continue;
        const fact = tableFact(a.table);
        if (fact === undefined) continue;
        const base = {
          ...at(p, st, a.token),
          effect: "no-effect" as const,
          effort: "large" as const,
          advice: "Post the movement with BAPI_GOODSMVT_CREATE, or cancel it with BAPI_GOODSMVT_CANCEL. For texts, look for a function of the application.",
          noFix: "Removing the statement would hide that the change it was written for no longer happens.",
        };
        if (fact.group === "document" || fact.group === "stock") {
          return { ...base, message: `Changes ${a.table}. The write is accepted and has no effect: the data is now in ${fact.now}.`, subjects: [a.table] };
        }
        const calculated = CALCULATED_FIELDS[a.table];
        if (calculated === undefined || !is(st, S.UpdateDatabase)) continue;
        const set = directs(st, E.SQLFieldAndValue).map((n) => upper(all(n, E.SQLFieldName)[0] ?? n));
        const hit = set.filter((f) => calculated.includes(f));
        if (hit.length > 0) {
          return {
            ...base,
            message: `Sets ${list(hit.map((f) => `${a.table}-${f}`))}, which is calculated when it is read. The write has no effect.`,
            subjects: hit.map((f) => `${a.table}-${f}`),
          };
        }
      }
      return undefined;
    }),
};

export const materialDocumentRead: Rule = {
  id: "material-document-read",
  title: "Reads of material documents and stock still work, at a price",
  about:
    "ABAP SQL redirects a SELECT on MKPF, MSEG or a stock table to a view that works out the old format from MATDOC. The result is the same as before and takes the database longer. SELECT SINGLE FOR UPDATE is not redirected and reads the old table.",
  leavesAlone: "MARC, which is mostly read for its master data, and MATDOC itself.",
  sources: ["inventory", "inventoryWrites", "replacement"],
  check: (ctx) =>
    eachStatement(ctx, (st, p) => {
      const hits = accessesOf(st, p.scope).filter((a) => a.mode !== "write" && inventory(a.table, "document", "stock", "hybrid"));
      if (hits.length === 0) return undefined;
      const names = list(hits.map((h) => h.table));
      const subjects = [...new Set(hits.map((h) => h.table))];
      if (hits.some((h) => h.mode === "lock")) {
        return {
          ...at(p, st, hits[0]!.token),
          effect: "wrong-result",
          effort: "medium",
          message: `Reads ${names} with FOR UPDATE. This access is not redirected and sees the old table only.`,
          advice: "Read without FOR UPDATE and lock the document with its lock object.",
          subjects,
          noFix: "Which lock the program needs is a decision.",
        };
      }
      return {
        ...at(p, st, hits[0]!.token),
        effect: "slower",
        effort: "medium",
        message: `Reads ${names}. This works: the database works out the old format from MATDOC.`,
        advice: "Leave it as it is, unless it is slow. For large volumes, read only the fields needed and measure.",
        subjects,
      };
    }),
};

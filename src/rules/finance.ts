import { accessesOf } from "../abap/sql.js";
import { tableFact } from "../catalog.js";
import { at, eachStatement, list, type Rule } from "./rule.js";

export const fiIndexWrite: Rule = {
  id: "fi-index-write",
  title: "FI and CO index and totals tables cannot be written",
  about:
    "BSID, BSIS, KNC1, GLT0 and their relatives are now views of the same name, and an ABAP SQL write needs a table or a simple dictionary view, so the statement is expected to fail the syntax check. COEP, ANEP, FAGLFLEXA and others are still tables: ABAP SQL redirects reads to a view, a write goes to the old table, with a syntax warning, and nobody reads it there.",
  leavesAlone: "Reads. They work as before in both cases.",
  sources: ["finance", "financeRedirect", "writeTarget", "replacement"],
  check: (ctx) =>
    eachStatement(ctx, (st, p) => {
      for (const a of accessesOf(st, p.scope)) {
        const group = tableFact(a.table)?.group;
        if (a.mode !== "write" || (group !== "fi-view" && group !== "fi-redirect")) continue;
        const view = group === "fi-view";
        return {
          ...at(p, st, a.token),
          effect: view ? "fails" : "no-effect",
          effort: "large",
          message: view
            ? `Writes to ${a.table}, which is a view now.`
            : `Writes to ${a.table}. Reads are redirected to ${tableFact(a.table)!.now}, so nobody sees the change.`,
          advice: "Change the accounting document through its interface. The index and totals follow from it.",
          subjects: [a.table],
          noFix: "Which posting or document change is meant is not in the statement.",
        };
      }
      return undefined;
    }),
};

export const materialLedgerTables: Rule = {
  id: "material-ledger-tables",
  title: "Former material ledger tables must not be used",
  about:
    "SAP says that these tables must no longer be accessed with SQL. For six of them, reads were redirected up to SAP S/4HANA 1809, and from 1909 on no access is allowed. The pages do not say what a leftover SELECT does. MLHD, MLIT, MLPP and MLCR are still filled for a few special processes, so on these it can look as if it worked.",
  leavesAlone: "The access functions that SAP names, such as CKMS_PERIOD_READ_WITH_ITAB.",
  sources: ["ledger", "ledgerObsolete"],
  check: (ctx) =>
    eachStatement(ctx, (st, p) => {
      const hits = accessesOf(st, p.scope).filter((a) => tableFact(a.table)?.group === "ledger");
      if (hits.length === 0) return undefined;
      const periodic = hits.some((h) => h.table === "CKMLPP" || h.table === "CKMLCR");
      const document = hits.some((h) => /^ML(HD|IT|PP|CR)/.test(h.table));
      return {
        ...at(p, st, hits[0]!.token),
        effect: "changed",
        severity: "error",
        effort: "large",
        message: `Uses ${list(hits.map((h) => h.table))}. ${hits.some((h) => tableFact(h.table)?.source === "ledgerObsolete") ? "From SAP S/4HANA 1909 on, no access is allowed any more." : "SAP says that it must no longer be accessed with SQL."}`,
        advice: periodic
          ? "Read quantities and values of a period with function module CKMS_PERIOD_READ_WITH_ITAB."
          : document
            ? "Read material ledger documents with CKML_F_DOCUMENT_READ_MLHD or CKML_F_DOCUMENT_READ_MLXX."
            : "SAP names no access function for this table. Check whether the program is still needed.",
        subjects: [...new Set(hits.map((h) => h.table))],
        noFix: "The access functions have another interface than a SELECT.",
      };
    }),
};

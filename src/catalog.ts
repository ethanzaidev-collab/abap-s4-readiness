import type { SourceId } from "./sources.js";

/**
 * What is known about SAP tables and transactions. Every name here appears in the
 * source given with it. A table that is not in a source is not in this file, even
 * if it is likely to be affected as well.
 */

export type TableGroup =
  | "pricing" // KONV: rows now live in PRCD_ELEMENTS
  | "status" // VBUK, VBUP: fields now live in the document tables
  | "document" // MKPF, MSEG: rows now live in MATDOC, reads are redirected
  | "stock" // nothing but stock: calculated from MATDOC, reads are redirected
  | "hybrid" // master data and stock in one table, reads are redirected
  | "valuation" // MBEW and relatives, reads are redirected
  | "fi-view" // now a view of the same name
  | "fi-redirect" // still a table, reads are redirected
  | "ledger" // former material ledger tables, not to be accessed any more
  | "container"; // table pools, table clusters and their repository tables

export interface TableFact {
  group: TableGroup;
  /** Where the data is now, in words that fit after "The data is now in". */
  now: string;
  source: SourceId;
}

const facts = new Map<string, TableFact>();
const add = (names: string, fact: TableFact): void => {
  for (const name of names.split(" ")) facts.set(name, fact);
};

add("KONV", { group: "pricing", now: "PRCD_ELEMENTS", source: "pricing" });
add("VBUK", { group: "status", now: "VBAK, LIKP and VBRK", source: "sdModels" });
add("VBUP", { group: "status", now: "VBAP and LIPS", source: "sdModels" });

add("MKPF MSEG", { group: "document", now: "MATDOC", source: "inventory" });
// The tables for which the Simplification List names no view with master data attributes: they hold nothing but stock.
add("MSSA MSSL MSSQ MSTB MSTE MSTQ", { group: "stock", now: "MATDOC, added up when read", source: "inventory" });
add("MARD MCHB MKOL MSLB MSKA MSPR MSKU", { group: "hybrid", now: "MATDOC for the quantities", source: "inventory" });
add("MBEW MBEWH EBEW EBEWH OBEW OBEWH QBEW QBEWH", {
  group: "valuation",
  now: "ACDOCA and the material ledger for quantity and value",
  source: "valuation",
});

add("BSAD BSAK BSAS BSID BSIK BSIS FAGLBSAS FAGLBSIS GLT0 KNC1 KNC3 LFC1 LFC3 COSP COSS FAGLFLEXT", {
  group: "fi-view",
  now: "a view of the same name",
  source: "finance",
});
add(
  "ANEA ANEK ANEP ANLC ANLP BSIM COEP FAGLFLEXA T012K T012T FMGLFLEXA FMGLFLEXT PSGLFLEXA PSGLFLEXT JVGLFLEXA JVGLFLEXT",
  { group: "fi-redirect", now: "ACDOCA or another new table", source: "financeRedirect" },
);
add("CKMLPP CKMLCR MLPPF MLCRF MLCRP MLMST MLKEPH MLPRKEKO MLPRKEPH", {
  group: "ledger",
  now: "ACDOCA and new ledger tables",
  source: "ledger",
});
add("CKMI1 MLCD MLCR MLHD MLIT MLPP", { group: "ledger", now: "ACDOCA and new ledger tables", source: "ledgerObsolete" });
add("ATAB CDCLS RFBLG DOKCLU", { group: "container", now: "the logical tables", source: "poolTables" });
add("DD06L DD06T DD16S DD06V DD06VV DD16V", { group: "container", now: "nowhere", source: "poolTables" });

export const tableFact = (name: string): TableFact | undefined => facts.get(name.toUpperCase());
export const tablesOf = (...groups: TableGroup[]): string[] =>
  [...facts].filter(([, f]) => groups.includes(f.group)).map(([name]) => name);

/** Groups whose rows are no longer in the table itself, so that anything below ABAP SQL reads the wrong place. */
export const MOVED: readonly TableGroup[] = ["pricing", "status", "document", "stock", "hybrid", "valuation", "fi-redirect"];

/** Quantity and value fields that are named in the sources as calculated. Writing them changes nothing any more. */
export const CALCULATED_FIELDS: Readonly<Record<string, readonly string[]>> = {
  MARD: ["LABST"],
  ...Object.fromEntries(tablesOf("valuation").map((t) => [t, ["LBKUM", "SALK3", "SALKV", "VKSAL"]])),
};

/** Condition header tables that lost VAKEY and VADAT. */
export const VAKEY_TABLES: readonly string[] = ["KONH", "NACH", "KOND3", "KONDN", "KONHM", "J_3GPRLHD", "WIND"];
export const VAKEY_FIELDS: readonly string[] = ["VAKEY", "VADAT"];

export interface TransactionFact {
  kind: "redirected" | "replaced" | "gone";
  advice: string;
  source: SourceId;
}

const transactions = new Map<string, TransactionFact>();
const addT = (names: string, fact: TransactionFact): void => {
  for (const name of names.split(" ")) transactions.set(name, fact);
};

addT(
  "FD01 FD02 FD03 FK01 FK02 FK03 MAP1 MAP2 MAP3 MK01 MK02 MK03 V-03 V-04 V-05 V-06 V-07 V-08 V-09 V-11 VAP1 VAP2 VAP3 VD01 VD02 VD03 XD01 XD02 XD03 XK01 XK06 XK07 XK02 XK03",
  { kind: "redirected", advice: "Customers and suppliers are maintained as business partners, in transaction BP.", source: "partner" },
);
addT("FD06 FK06 MK06 MK12 MK18 MK19 VD06 XD06 V+21 V+22 V+23", {
  kind: "gone",
  advice: "The transaction is obsolete. Customers and suppliers are maintained as business partners, in transaction BP.",
  source: "partner",
});
addT("MB01 MB04 MB05 MB0A MB11 MB1A MB1B MB1C MB31 MBNL MBRL MBSF MBSL MBSU", {
  kind: "replaced",
  advice: "Post with BAPI_GOODSMVT_CREATE. The old transactions still use the old lock concept, so postings in parallel can lead to wrong stock.",
  source: "goodsMovement",
});
addT("MB02 MB03", { kind: "replaced", advice: "Use function module MIGO_DIALOG.", source: "goodsMovement" });
addT("MBST", { kind: "replaced", advice: "Cancel with BAPI_GOODSMVT_CANCEL.", source: "goodsMovement" });
addT("F.28 F.31 F.32 F.33 F.34 FCV1 FCV2 FCV3 FD24 FD32 FDK43 S_ALR_87012215 S_ALR_87012218 VKM2 VKM3 VKM5", {
  kind: "gone",
  advice:
    "Credit management in FI-AR is not available. SAP Credit Management replaces it, for example UKM_BP for FD32.",
  source: "credit",
});
// The Simplification List has these two among the transactions that are not available. SAP's support articles describe them on S/4HANA.
addT("VKM1 VKM4", {
  kind: "replaced",
  advice:
    "Release blocked documents with UKM_MY_DCDS. The Simplification List calls VKM1 and VKM4 not available, while SAP support articles describe them on SAP S/4HANA: try them on your release.",
  source: "credit",
});

export const transactionFact = (code: string): TransactionFact | undefined => transactions.get(code.toUpperCase());
export const allTransactions = (): string[] => [...transactions.keys()];

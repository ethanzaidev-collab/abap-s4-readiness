/**
 * The public pages the rules rest on. Every one of them was opened on the date
 * given in `OPENED`. Page numbers belong to the PDF edition named in the title.
 */
export const OPENED = "2026-12-26";

export type SourceKind = "SAP documentation" | "SAP Knowledge Base Article" | "SAP Learning" | "SAP Community post";

export interface Source {
  title: string;
  url: string;
  kind: SourceKind;
}

const SIMPL = "https://help.sap.com/doc/c34b5ef72430484cb4d8895d5edd12af/2023/en-US/SIMPL_OP2023.pdf";
const KEYWORD = "https://help.sap.com/doc/abapdocu_758_index_htm/7.58/en-US";
const KBA = "https://userapps.support.sap.com/sap/support/knowledge/en";

const simplification = (item: string, page: number): Source => ({
  title: `Simplification List for SAP S/4HANA 2023, ${item}, p. ${page}`,
  url: `${SIMPL}#page=${page}`,
  kind: "SAP documentation",
});

const keyword = (title: string, page: string): Source => ({
  title: `ABAP Keyword Documentation 7.58, ${title}`,
  url: `${KEYWORD}/${page}.htm`,
  kind: "SAP documentation",
});

export const SOURCES = {
  pricing: simplification("39.10 Data Model Changes in SD Pricing", 998),
  sdModels: simplification("39.8 SD Simplified Data Models", 992),
  inventory: simplification("27.5 Data Model in Inventory Management", 636),
  inventoryViews: simplification("27.5 Data Model in Inventory Management, customer views", 643),
  inventoryWrites: simplification("27.5 Data Model in Inventory Management, code adjustments", 643),
  valuation: simplification("27.7 Material Ledger Obligatory for Material Valuation", 648),
  finance: simplification("8.2 Data Model Changes in FIN", 240),
  financeRedirect: simplification("8.2 Data Model Changes in FIN, redirected tables", 241),
  ledger: simplification("18.2 Technical Changes in Material Ledger", 443),
  ledgerObsolete: simplification("8.2 Data Model Changes in FIN, Material Ledger", 242),
  material: simplification("3.22 Material Number Field Length Extension", 164),
  materialSwitch: simplification("3.22 Material Number Field Length Extension, restrictions", 170),
  partner: simplification("3.19 Business Partner Approach", 155),
  goodsMovement: simplification("27.6 Availability of Transactions in MM-IM", 645),
  credit: simplification("18.1 Credit Management", 440),
  poolTables: simplification("2.17 End of Support for Pool Tables", 47),
  replacement: keyword("DDIC - Replacement Objects", "abenddic_replacement_objects"),
  writeTarget: keyword("INSERT, UPDATE, MODIFY, DELETE, target", "abapiumd_target"),
  orderBy: keyword("SELECT, ORDER BY", "abaporderby_clause"),
  duplicates: keyword("DELETE itab, duplicates", "abapdelete_duplicates"),
  hints: keyword("ABAP SQL - Database Hints", "abenabap_sql_db_hints"),
  nativeSql: keyword("Native SQL", "abennative_sql"),
  hanaChecks: {
    title: "ABAP Test Cockpit and Code Inspector in Context of HANA Migration, SAP Help Portal",
    url: "https://help.sap.com/docs/ABAP_PLATFORM_NEW/a24970c68fcf4770a64bf9a78e3719e2/2b99ce231e7e45e6a365608d63424336.html",
    kind: "SAP documentation",
  },
  salesLearning: {
    title: "Identifying Data Model Simplifications in SAP S/4HANA, SAP Learning",
    url: "https://learning.sap.com/courses/functions-innovations-in-sap-s-4hana-sales/identifying-data-model-simplifications-in-sap-s-4hana_fd1c3867-7016-40f1-9e98-3d44a5e81f25",
    kind: "SAP Learning",
  },
  kbaStatusRows: {
    title: "KBA 3563944, Entries in VBUK and VBUP still present after system conversion (preview)",
    url: `${KBA}/3563944`,
    kind: "SAP Knowledge Base Article",
  },
  kbaStatusFields: {
    title: "KBA 2901354, The goods movement status of sales order is not updated (preview)",
    url: `${KBA}/2901354`,
    kind: "SAP Knowledge Base Article",
  },
  kbaBlockedDocuments: {
    title: "KBA 3048220, Credit overview and Credit master sheet menu options grayed out (preview; describes VKM1 and VKM4 on SAP S/4HANA)",
    url: `${KBA}/3048220`,
    kind: "SAP Knowledge Base Article",
  },
  konvEmpty: {
    title: "RUN_RENAME_KONV_AVOID_CONVERS phase, SAP Support Content (log of a conversion: KONV renamed, empty table created)",
    url: "https://help.sap.com/docs/SUPPORT_CONTENT/sl/3362917286.html",
    kind: "SAP documentation",
  },
  konvView: {
    title: "CDS View V_KONV in SAP S/4HANA On-Premise, SAP S/4HANA Customer Care and RIG",
    url: "https://groups.community.sap.com/t5/enterprise-resource-planning-blogs-by-sap/cds-view-quot-v-konv-quot-in-sap-s-4hana-on-premise/bc-p/13444722",
    kind: "SAP Community post",
  },
} as const satisfies Record<string, Source>;

export type SourceId = keyof typeof SOURCES;

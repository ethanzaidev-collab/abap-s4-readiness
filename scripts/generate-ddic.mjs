// Writes the DDIC stubs under abap/ddic. They are cut down to the fields the
// sample uses, written from scratch, and stand in for the SAP objects of the
// same name. Lengths and keys that are not needed are not claimed to be right.
//
//   node scripts/generate-ddic.mjs           write the files
//   node scripts/generate-ddic.mjs --check   fail if they differ
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../abap/ddic/", import.meta.url));
const check = process.argv.includes("--check");

const client = ["MANDT", "key", "CLNT", 3];
const field = (name, type, length, decimals) => [name, "", type, length, decimals];
const key = (name, type, length) => [name, "key", type, length];
const matnr = ["MATNR", "", "MATNR"]; // by data element, so that its length follows the world

const vbak = [client, ["VBELN", "key", "VBELN_VA"], field("ERDAT", "DATS", 8), field("KUNNR", "CHAR", 10), field("WAERK", "CUKY", 5), field("KNUMV", "CHAR", 10)];
const vbap = [client, ["VBELN", "key", "VBELN_VA"], key("POSNR", "NUMC", 6), matnr, field("NETWR", "CURR", 15, 2)];
const konv = [client, key("KNUMV", "CHAR", 10), key("KPOSN", "NUMC", 6), key("STUNR", "NUMC", 3), key("ZAEHK", "NUMC", 2), field("KSCHL", "CHAR", 4), field("KWERT", "CURR", 13, 2)];
const vbuk = [client, key("VBELN", "CHAR", 10), field("GBSTK", "CHAR", 1), field("LFSTK", "CHAR", 1)];
const vbup = [client, key("VBELN", "CHAR", 10), key("POSNR", "NUMC", 6), field("GBSTA", "CHAR", 1), field("LFSTA", "CHAR", 1)];
const mkpf = [client, key("MBLNR", "CHAR", 10), key("MJAHR", "NUMC", 4), field("BUDAT", "DATS", 8)];
const mseg = [client, key("MBLNR", "CHAR", 10), key("MJAHR", "NUMC", 4), key("ZEILE", "NUMC", 4), field("BWART", "CHAR", 3), matnr, field("WERKS", "CHAR", 4), field("SHKZG", "CHAR", 1), field("MENGE", "QUAN", 13, 3), field("MEINS", "UNIT", 3), field("SGTXT", "CHAR", 50)];

const worlds = {
  common: {
    dtel: { VBELN_VA: ["CHAR", 10] },
    tabl: {},
  },
  ecc: {
    dtel: { MATNR: ["CHAR", 18] },
    tabl: { VBAK: vbak, VBAP: vbap, KONV: konv, VBUK: vbuk, VBUP: vbup, MKPF: mkpf, MSEG: mseg },
  },
  s4: {
    dtel: { MATNR: ["CHAR", 40] },
    tabl: {
      VBAK: [...vbak, field("GBSTK", "CHAR", 1), field("LFSTK", "CHAR", 1)],
      VBAP: [...vbap, field("GBSTA", "CHAR", 1), field("LFSTA", "CHAR", 1)],
      KONV: konv.map((f) => (f[0] === "ZAEHK" ? key("ZAEHK", "NUMC", 3) : f)),
      PRCD_ELEMENTS: [client, key("KNUMV", "CHAR", 10), key("KPOSN", "NUMC", 6), key("STUNR", "NUMC", 3), key("ZAEHK", "NUMC", 3), field("KSCHL", "CHAR", 4), field("KWERT", "CURR", 15, 2)],
      VBUK: vbuk,
      VBUP: vbup,
      MKPF: mkpf,
      MSEG: mseg,
      MATDOC: [...mseg.slice(0, 4), field("BUDAT", "DATS", 8), ...mseg.slice(4)],
    },
    view: { V_KONV: ["PRCD_ELEMENTS", ["KNUMV", "KPOSN", "STUNR", "ZAEHK", "KSCHL", "KWERT"], 4] },
  },
};

const pad = (n, width) => String(n).padStart(width, "0");
const wrap = (type, body) => `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_${type}" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
${body}
  </asx:values>
 </asx:abap>
</abapGit>
`;
const el = (indent, name, value) => (value === undefined || value === "" ? "" : `${" ".repeat(indent)}<${name}>${value}</${name}>\n`);

function dtel(name, [type, length]) {
  return wrap("DTEL", `   <DD04V>\n${el(4, "ROLLNAME", name)}${el(4, "DDLANGUAGE", "E")}${el(4, "DDTEXT", "Stub for the sample, not the SAP object")}${el(4, "DTELMASTER", "E")}${el(4, "DATATYPE", type)}${el(4, "LENG", pad(length, 6))}   </DD04V>`);
}

function tabl(name, fields) {
  const rows = fields.map(([f, isKey, type, length, decimals], i) => {
    const byElement = length === undefined;
    return `    <DD03P>\n${el(5, "TABNAME", name)}${el(5, "FIELDNAME", f)}${el(5, "DDLANGUAGE", "E")}${el(5, "POSITION", pad(i + 1, 4))}${el(5, "KEYFLAG", isKey ? "X" : "")}${el(5, "ROLLNAME", byElement ? type : "")}${el(5, "ADMINFIELD", "0")}${el(5, "NOTNULL", isKey ? "X" : "")}${byElement ? el(5, "COMPTYPE", "E") : el(5, "DATATYPE", type) + el(5, "LENG", pad(length, 6)) + el(5, "DECIMALS", decimals === undefined ? "" : pad(decimals, 6))}${type === "QUAN" ? el(5, "REFTABLE", name) + el(5, "REFFIELD", "MEINS") : ""}    </DD03P>`;
  });
  return wrap("TABL", `   <DD02V>\n${el(4, "TABNAME", name)}${el(4, "DDLANGUAGE", "E")}${el(4, "TABCLASS", "TRANSP")}${el(4, "CLIDEP", "X")}${el(4, "DDTEXT", "Stub for the sample, not the SAP object")}${el(4, "CONTFLAG", "A")}   </DD02V>\n   <DD09L>\n${el(4, "TABNAME", name)}${el(4, "AS4LOCAL", "A")}${el(4, "TABKAT", "0")}${el(4, "TABART", "APPL1")}${el(4, "BUFALLOW", "N")}   </DD09L>\n   <DD03P_TABLE>\n${rows.join("\n")}\n   </DD03P_TABLE>`);
}

function view(name, [table, fields, keys]) {
  const rows = ["MANDT", ...fields].map((f, i) => `    <DD27P>\n${el(5, "VIEWNAME", name)}${el(5, "OBJPOS", pad(i + 1, 4))}${el(5, "DDLANGUAGE", "E")}${el(5, "VIEWFIELD", f)}${el(5, "TABNAME", table)}${el(5, "FIELDNAME", f)}${el(5, "KEYFLAG", i <= keys ? "X" : "")}    </DD27P>`);
  return wrap("VIEW", `   <DD25V>\n${el(4, "VIEWNAME", name)}${el(4, "DDLANGUAGE", "E")}${el(4, "AGGTYPE", "V")}${el(4, "ROOTTAB", table)}${el(4, "DDTEXT", "Stub for the sample, not the SAP object")}${el(4, "VIEWCLASS", "D")}${el(4, "VIEWGRANT", "R")}   </DD25V>\n   <DD26V_TABLE>\n    <DD26V>\n${el(5, "VIEWNAME", name)}${el(5, "TABNAME", table)}${el(5, "TABPOS", "0001")}    </DD26V>\n   </DD26V_TABLE>\n   <DD27P_TABLE>\n${rows.join("\n")}\n   </DD27P_TABLE>`);
}

let differs = false;
for (const [world, spec] of Object.entries(worlds)) {
  const folder = join(root, world);
  const files = new Map();
  for (const [n, s] of Object.entries(spec.dtel ?? {})) files.set(`${n.toLowerCase()}.dtel.xml`, dtel(n, s));
  for (const [n, s] of Object.entries(spec.tabl ?? {})) files.set(`${n.toLowerCase()}.tabl.xml`, tabl(n, s));
  for (const [n, s] of Object.entries(spec.view ?? {})) files.set(`${n.toLowerCase()}.view.xml`, view(n, s));
  mkdirSync(folder, { recursive: true });
  for (const extra of readdirSync(folder).filter((f) => !files.has(f))) {
    console.error(`${world}/${extra} is not generated by this script`);
    differs = true;
  }
  for (const [name, text] of files) {
    const path = join(folder, name);
    if (!check) writeFileSync(path, text);
    else if (readFileSync(path, "utf8") !== text) {
      console.error(`${world}/${name} differs`);
      differs = true;
    }
  }
}
if (differs) process.exit(1);

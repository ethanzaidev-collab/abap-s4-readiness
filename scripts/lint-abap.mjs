// Static checks of the ABAP in this repository with the open-source abaplint.
// This is not an activation: no SAP system is involved, and what abaplint does
// not know about the RAP framework it does not report.
import * as abaplint from "@abaplint/core";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../abap/", import.meta.url));
const projects = {
  legacy: ["legacy", "ddic/common", "ddic/ecc", "fixture/ecc"],
  migrated: ["migrated", "ddic/common", "ddic/s4", "fixture/s4"],
  rap: ["rap"],
};
const rules = Object.fromEntries(
  [
    "parser_error", "check_syntax", "check_ddic", "unknown_types", "implement_methods", "method_implemented_twice", "superclass_final",
    "cds_parser_error", "cds_check_syntax", "bdef_parser_error", "bdef_check_syntax", "xml_consistency", "main_file_contents", "begin_end_names",
    "unreachable_code", "identical_conditions", "unused_methods",
  ].map((key) => [key, true]),
);

// A stand-in without content for the base class of behavior handlers. SAP's class is not in this repository.
const HANDLER = `CLASS cl_abap_behavior_handler DEFINITION PUBLIC ABSTRACT CREATE PUBLIC.
  PROTECTED SECTION.
    METHODS new_message_with_text
      IMPORTING severity TYPE any OPTIONAL text TYPE csequence OPTIONAL
      RETURNING VALUE(obj) TYPE REF TO object.
ENDCLASS.
CLASS cl_abap_behavior_handler IMPLEMENTATION.
  METHOD new_message_with_text.
  ENDMETHOD.
ENDCLASS.`;

let issues = 0;
// Handler methods of RAP are called by the framework, so unused_methods would report all of them.
for (const [name, folders] of Object.entries(projects)) {
  const config = new abaplint.Config(
    JSON.stringify({ global: { files: "/**/*.*" }, syntax: { version: name === "rap" ? "v758" : "v702", errorNamespace: "^(Z|Y|LCL_|LTCL_|LHC_)" }, rules: { ...rules, unused_methods: name !== "rap" } }),
  );
  const registry = new abaplint.Registry(config);
  let files = 0;
  for (const folder of folders) {
    for (const file of readdirSync(join(root, folder)).filter((f) => f !== "package.devc.xml")) {
      registry.addFile(new abaplint.MemoryFile(`${folder}/${file}`, readFileSync(join(root, folder, file), "utf8")));
      files += 1;
    }
  }
  if (name === "rap") registry.addDependency(new abaplint.MemoryFile("cl_abap_behavior_handler.clas.abap", HANDLER));
  await registry.parseAsync();
  const found = registry.findIssues();
  for (const i of found) console.log(`abap/${i.getFilename()}:${i.getStart().getRow()}: ${i.getMessage()} (${i.getKey()})`);
  console.log(`${name}: ${files} files, ${found.length} issues`);
  issues += found.length;
}
if (issues > 0) process.exit(1);

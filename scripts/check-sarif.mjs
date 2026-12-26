// Checks SARIF files against the schema of the standard. The schema is not in
// this repository: one fixed version is fetched from the repository of the
// OASIS committee into .cache and compared with its hash.
//
//   npm run check:sarif -- report.sarif
import Ajv from "ajv";
import draft4 from "ajv/lib/refs/json-schema-draft-04.json" with { type: "json" };
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const SOURCE = "https://raw.githubusercontent.com/oasis-tcs/sarif-spec/a560296ca8c921f3bdb8d4a8db57ab83dae968a7/sarif-2.1/schema/sarif-schema-2.1.0.json";
const SHA256 = "c3b4bb2d6093897483348925aaa73af03b3e3f4bd4ca38cef26dcb4212a2682e";
const file = fileURLToPath(new URL("../.cache/sarif-schema-2.1.0.json", import.meta.url));

const isRight = (text) => createHash("sha256").update(text).digest("hex") === SHA256;

async function schema() {
  if (existsSync(file) && isRight(readFileSync(file, "utf8"))) return JSON.parse(readFileSync(file, "utf8"));
  const response = await fetch(SOURCE);
  if (!response.ok) throw new Error(`The schema could not be fetched: ${response.status}`);
  const text = await response.text();
  if (!isRight(text)) throw new Error("The schema that was fetched is not the one that was asked for");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  return JSON.parse(text);
}

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error("Name at least one SARIF file");
  process.exit(2);
}
const ajv = new Ajv({ schemaId: "auto", meta: false, allErrors: true, unknownFormats: "ignore" });
ajv.addMetaSchema(draft4);
const validate = ajv.compile(await schema());
for (const name of files) {
  const log = JSON.parse(readFileSync(name, "utf8"));
  if (validate(log)) {
    console.log(`${name}: valid SARIF 2.1.0, ${log.runs.reduce((n, r) => n + r.results.length, 0)} results`);
  } else {
    process.exitCode = 1;
    for (const e of validate.errors.slice(0, 20)) console.error(`${name}${e.dataPath}: ${e.message}`);
  }
}

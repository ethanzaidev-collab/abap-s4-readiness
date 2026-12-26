import { readFileSync } from "node:fs";
import { InputError } from "./load.js";
import type { Finding } from "./model.js";

/** A baseline lists the findings that are known, so that a pipeline can stop on new ones only. */
export interface Baseline {
  version: 1;
  findings: { fingerprint: string; rule: string; object: string; file: string }[];
}

export function writeBaseline(findings: readonly Finding[]): string {
  const list = findings.map((f) => ({ fingerprint: f.fingerprint, rule: f.rule, object: `${f.objectType} ${f.objectName}`, file: f.file }));
  return `${JSON.stringify({ version: 1, findings: list } satisfies Baseline, null, 2)}\n`;
}

export function readBaseline(path: string): Set<string> {
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    throw new InputError(`The baseline ${path} cannot be read: ${(e as Error).message}`);
  }
  const { version, findings } = (data ?? {}) as Partial<Baseline>;
  if (version !== 1 || !Array.isArray(findings) || !findings.every((f) => typeof f.fingerprint === "string")) {
    throw new InputError(`${path} is not a baseline of this tool. Write a new one with --write-baseline.`);
  }
  return new Set(findings.map((f) => f.fingerprint));
}

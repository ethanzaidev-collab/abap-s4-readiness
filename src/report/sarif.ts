import type { Finding, Range } from "../model.js";
import { RULES } from "../rules/index.js";
import { SOURCES } from "../sources.js";
import { TOOL, type ReportInput } from "./common.js";

const LEVEL = { error: "error", warning: "warning", info: "note" } as const;

/** Names of namespaced objects contain #, which would start the fragment of a URI. */
const uri = (path: string): string => path.split("/").map(encodeURIComponent).join("/");

const region = (r: Range): object => ({ startLine: r.startRow, startColumn: r.startCol, endLine: r.endRow, endColumn: r.endCol });

/** SARIF 2.1.0, the format that GitHub code scanning and others read. */
export function sarif(input: ReportInput): string {
  const place = (file: string, r: Range): object => ({
    physicalLocation: { artifactLocation: { uri: uri(input.prefix + file), uriBaseId: "SRCROOT" }, region: region(r) },
  });
  const result = (f: Finding, reason?: string): object => ({
    ruleId: f.rule,
    ruleIndex: RULES.findIndex((r) => r.id === f.rule),
    level: LEVEL[f.severity],
    message: { text: `${f.message} ${f.advice}` },
    locations: [place(f.file, f.range)],
    ...(f.related.length === 0 ? {} : { relatedLocations: f.related.map((r, i) => ({ id: i + 1, message: { text: r.message }, ...place(r.file, r) })) }),
    partialFingerprints: { "s4rFinding/v1": f.fingerprint },
    baselineState: input.known.size === 0 ? undefined : input.known.has(f.fingerprint) ? "unchanged" : "new",
    ...(reason === undefined ? {} : { suppressions: [{ kind: "inSource", justification: reason }] }),
    properties: { effect: f.effect, effort: f.effort },
  });
  return `${JSON.stringify(
    {
      $schema: "https://json.schemastore.org/sarif-2.1.0.json",
      version: "2.1.0",
      runs: [
        {
          tool: {
            driver: {
              name: TOOL.name,
              semanticVersion: TOOL.version,
              informationUri: "https://github.com/ethanzaidev-collab/abap-s4-readiness",
              rules: RULES.map((r) => ({
                id: r.id,
                name: r.id.replace(/(^|-)(\w)/g, (_, __, c: string) => c.toUpperCase()),
                shortDescription: { text: r.title },
                fullDescription: { text: r.about },
                helpUri: SOURCES[r.sources[0]!].url,
                help: {
                  text: `${r.about}\n\nLeft alone: ${r.leavesAlone}\n\nSources:\n${r.sources.map((s) => `${SOURCES[s].title}: ${SOURCES[s].url}`).join("\n")}`,
                },
                properties: { tags: ["abap", "s4hana"] },
              })),
            },
          },
          originalUriBaseIds: { SRCROOT: { description: { text: "The root of the repository" } } },
          columnKind: "utf16CodeUnits",
          results: [...input.result.findings.map((f) => result(f)), ...input.result.suppressed.map((s) => result(s.finding, s.reason))],
          invocations: [
            {
              executionSuccessful: true,
              toolExecutionNotifications: input.result.unread.map((u) => ({
                level: "warning",
                message: { text: `Not checked, because it could not be read: ${u.text}` },
                locations: [place(u.file, { startRow: u.row, startCol: 1, endRow: u.row, endCol: 2 })],
              })),
            },
          ],
        },
      ],
    },
    null,
    2,
  )}\n`;
}

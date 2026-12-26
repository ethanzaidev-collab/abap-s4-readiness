import type { TestRun } from "../fix/harness.js";
import type { Finding } from "../model.js";
import { bandCounts, bandOf, TOOL, type ReportInput } from "./common.js";

const tests = (run: TestRun | undefined): object | undefined =>
  run === undefined ? undefined : { complete: run.complete, passed: run.passed, failed: run.failed, ...(run.problem === undefined ? {} : { problem: run.problem }) };

export function json(input: ReportInput): string {
  const show = (f: Finding): object => ({ ...f, file: input.prefix + f.file, band: bandOf(f.effect), known: input.known.has(f.fingerprint) });
  return `${JSON.stringify(
    {
      schema: 1,
      tool: TOOL,
      title: input.title,
      objects: input.result.objects,
      statements: input.result.statements,
      bands: bandCounts(input.result.findings),
      findings: input.result.findings.map(show),
      suppressed: input.result.suppressed.map((s) => ({ reason: s.reason, finding: show(s.finding) })),
      unread: input.result.unread,
      badSuppressions: input.result.badSuppressions,
      ...(input.patches === undefined
        ? {}
        : {
            world: input.world,
            note: input.note,
            testsBefore: tests(input.testsBefore),
            testsAfter: tests(input.testsAfter),
            patches: input.patches.map((p) => ({
              fingerprint: p.finding.fingerprint, rule: p.finding.rule, file: input.prefix + p.finding.file, line: p.finding.range.startRow,
              title: p.title, verdict: p.verdict, checks: p.checks, neededBy: p.neededBy, diff: p.diff,
            })),
          }),
    },
    null,
    2,
  )}\n`;
}

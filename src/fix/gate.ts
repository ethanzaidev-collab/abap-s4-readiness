import { availableParallelism } from "node:os";
import { analyse } from "../engine.js";
import { rangeOfNode, is, S } from "../abap/nodes.js";
import { buildModel } from "../abap/scope.js";
import { parse, type SourceFile } from "../load.js";
import type { AnalysisResult, Edit, Finding } from "../model.js";
import { diffFiles } from "./diff.js";
import { applyEdits, overlaps } from "./edits.js";
import { runUnitTests, type TestRun, type World } from "./harness.js";

/**
 * accepted  every check passed, and a unit test that is green runs the changed statement
 * unproven  nothing speaks against it, but no green test runs the statement, or there are no tests
 * rejected  a check failed
 */
export type Verdict = "accepted" | "unproven" | "rejected";

export interface Check {
  name: "parses" | "finding gone" | "nothing new" | "tests" | "executed";
  ok: boolean;
  detail: string;
}

export interface Patch {
  finding: Finding;
  title: string;
  edits: Edit[];
}

export interface PatchResult extends Patch {
  verdict: Verdict;
  checks: Check[];
  /** Tests that are red without this patch and green with it, all other accepted patches being in place. */
  neededBy: string[];
  diff: string;
}

export interface FixResult {
  patches: PatchResult[];
  files: SourceFile[];
  before: AnalysisResult;
  after: AnalysisResult;
  testsBefore?: TestRun;
  testsAfter?: TestRun;
  /** Why no patch could be proven, if that is so for all of them. */
  note?: string;
}

/** How tests are run. Replaced in tests of the gate itself. */
export type Runner = (files: readonly SourceFile[]) => Promise<TestRun>;

const inspect = async (files: readonly SourceFile[]): Promise<AnalysisResult> => analyse(await parse(files));

/** Findings per rule and file. The text of a statement may change with a patch, so findings are counted and not compared. */
function count(result: AnalysisResult): Map<string, number> {
  const out = new Map<string, number>();
  for (const f of [...result.findings, ...result.suppressed.map((s) => s.finding)]) {
    const key = `${f.rule} in ${f.file}`;
    out.set(key, (out.get(key) ?? 0) + 1);
  }
  return out;
}

const outcome = (run: TestRun): Map<string, string> => new Map([...run.passed.map((t) => [t, "ok"] as const), ...run.failed.map((f) => [f.test, f.message] as const)]);

/** The later one in the file comes first. Then positions in front of it stay valid. */
function lastFirst(a: Patch, b: Patch): number {
  const end = (p: Patch): Edit => p.edits.reduce((x, y) => (y.startRow - x.startRow || y.startCol - x.startCol) > 0 ? y : x);
  const [x, y] = [end(a), end(b)];
  return x.file < y.file ? -1 : x.file > y.file ? 1 : y.startRow - x.startRow || y.startCol - x.startCol;
}

export function patchesOf(result: AnalysisResult): Patch[] {
  return result.findings.flatMap((finding) => (finding.fix === undefined ? [] : [{ finding, title: finding.fix.title, edits: finding.fix.edits }]));
}

/** Tests the patches of the rules or, if given, only these. */
export async function fix(files: readonly SourceFile[], world: World | undefined, only?: readonly Patch[]): Promise<FixResult> {
  return gate(files, world === undefined ? undefined : (list) => runUnitTests(list, world), only);
}

export async function gate(files: readonly SourceFile[], runner: Runner | undefined, only?: readonly Patch[]): Promise<FixResult> {
  const before = await inspect(files);
  const patches = [...(only ?? patchesOf(before))].sort(lastFirst);
  const testsBefore = await runner?.(files);
  const usable = testsBefore?.complete === true && testsBefore.passed.length + testsBefore.failed.length > 0;
  const note =
    runner === undefined
      ? "No world was given, so no unit test was run."
      : testsBefore?.complete !== true
        ? `The unit tests of the original code could not be run. ${testsBefore?.problem ?? ""}`
        : usable
          ? undefined
          : "The package has no unit tests.";

  const results: PatchResult[] = [];
  let state = before;
  let tests = testsBefore;
  const kept = (): PatchResult[] => results.filter((r) => r.verdict === "accepted");
  const editsOf = (list: readonly Patch[]): Edit[] => list.flatMap((p) => p.edits);

  // First round, one patch after the other: does it do harm?
  for (const patch of patches) {
    const checks: Check[] = [];
    const finish = (verdict: Verdict): void => {
      results.push({ ...patch, verdict, checks, neededBy: [], diff: diffFor(files, patch) });
    };
    const accepted = editsOf(kept());
    if (accepted.some((a) => patch.edits.some((e) => overlaps(a, e)))) {
      checks.push({ name: "parses", ok: false, detail: "Changes the same place as a patch that was accepted before." });
      finish("rejected");
      continue;
    }
    const changed = applyEdits(files, [...accepted, ...patch.edits]);
    const now = await inspect(changed);
    checks.push(parses(state, now), gone(patch, state, now), nothingNew(state, now));
    if (checks.some((c) => !c.ok)) {
      finish("rejected");
      continue;
    }
    if (runner === undefined || !usable || tests === undefined) {
      finish("unproven");
      continue;
    }
    const run = await runner(changed);
    checks.push(noTestLost(tests, run));
    if (!checks.at(-1)!.ok) {
      finish("rejected");
      continue;
    }
    finish("accepted");
    state = now;
    tests = run;
  }

  // Second round, with all of them in place: is there a green test that runs the changed statement?
  // A test that is red with the patch as well proves nothing. It may be red because of the patch.
  while (runner !== undefined && tests !== undefined && kept().length > 0) {
    const all = kept();
    const text = applyEdits(files, editsOf(all));
    const final = tests;
    await inParallel(all, async (r) => {
      const check = wasExecuted(await probe(text, r, editsOf(all), runner), final);
      r.checks = [...r.checks.filter((c) => c.name !== "executed"), check];
    });
    const weak = all.filter((r) => !r.checks.at(-1)!.ok);
    if (weak.length === 0) break;
    for (const r of weak) r.verdict = "unproven";
    const rest = applyEdits(files, editsOf(kept()));
    [state, tests] = await Promise.all([inspect(rest), kept().length === 0 ? testsBefore! : runner(rest)]);
  }

  // Third round: what would be red without each of them?
  if (runner !== undefined && tests !== undefined) {
    const all = kept();
    const final = tests;
    await inParallel(all, async (r) => {
      const run = await runner(applyEdits(files, editsOf(all.filter((x) => x !== r))));
      const without = outcome(run);
      r.neededBy = run.complete ? final.passed.filter((t) => without.get(t) !== "ok") : [];
    });
  }

  return {
    patches: results.sort((a, b) => (a.finding.file < b.finding.file ? -1 : a.finding.file > b.finding.file ? 1 : a.finding.range.startRow - b.finding.range.startRow)),
    files: applyEdits(files, editsOf(kept())),
    before,
    after: state,
    ...(testsBefore === undefined ? {} : { testsBefore }),
    ...(tests === undefined ? {} : { testsAfter: tests }),
    ...(note === undefined ? {} : { note }),
  };
}

async function inParallel<T>(list: readonly T[], work: (item: T) => Promise<void>): Promise<void> {
  const queue = [...list];
  const worker = async (): Promise<void> => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
  };
  await Promise.all(Array.from({ length: Math.min(8, Math.max(1, availableParallelism() - 1)) }, worker));
}

const diffFor = (files: readonly SourceFile[], patch: Patch): string => diffFiles(files, applyEdits(files, patch.edits));

function parses(before: AnalysisResult, now: AnalysisResult): Check {
  const broken = now.unread.length - before.unread.length;
  return { name: "parses", ok: broken <= 0, detail: broken <= 0 ? "Every statement is still understood by the parser." : `${broken} statements can no longer be parsed: ${now.unread.at(-1)?.text ?? ""}` };
}

function gone(patch: Patch, before: AnalysisResult, now: AnalysisResult): Check {
  const key = `${patch.finding.rule} in ${patch.finding.file}`;
  const [old, left] = [count(before).get(key) ?? 0, count(now).get(key) ?? 0];
  return { name: "finding gone", ok: left < old, detail: left < old ? "The rule no longer reports the statement." : "The rule still reports the statement." };
}

function nothingNew(before: AnalysisResult, now: AnalysisResult): Check {
  const old = count(before);
  const added = [...count(now)].filter(([key, n]) => n > (old.get(key) ?? 0)).map(([key]) => key);
  const quieter = now.suppressed.length > before.suppressed.length;
  const ok = added.length === 0 && !quieter;
  return {
    name: "nothing new",
    ok,
    detail: ok ? "No rule reports anything new." : quieter ? "The patch suppresses a finding." : `New: ${added.join(", ")}`,
  };
}

function noTestLost(before: TestRun, now: TestRun): Check {
  if (!now.complete) return { name: "tests", ok: false, detail: now.problem ?? "The tests did not run to the end." };
  const all = outcome(now);
  const lost = before.passed.filter((t) => all.get(t) !== "ok");
  const gained = now.passed.length - before.passed.filter((t) => all.get(t) === "ok").length;
  return lost.length > 0
    ? { name: "tests", ok: false, detail: `Red now, green before: ${lost.join(", ")}` }
    : { name: "tests", ok: true, detail: `${now.passed.length} of ${all.size} green${gained > 0 ? `, ${gained} more than before` : ""}.` };
}

const DECLARATIONS = [S.Data, S.DataBegin, S.DataEnd, S.Type, S.TypeBegin, S.TypeEnd, S.Constant, S.ConstantBegin, S.ConstantEnd, S.Static, S.FieldSymbol, S.IncludeType];

/**
 * Puts a statement that always fails in front of the changed one. If no test
 * notices, no test runs it, and green tests say nothing about the patch.
 * Returns the run with that statement, or the reason why there is none.
 */
async function probe(files: readonly SourceFile[], patch: Patch, accepted: readonly Edit[], runner: Runner): Promise<TestRun | string> {
  const row = patch.finding.statement.startRow + shift(accepted, patch.finding.file, patch.finding.statement.startRow);
  const registry = await parse(files);
  for (const object of registry.getObjects()) {
    for (const p of buildModel(object).procedures) {
      if (p.file.getFilename() !== patch.finding.file || p.label === "") continue;
      const at = p.statements.findIndex((st) => rangeOfNode(st).startRow <= row && rangeOfNode(st).endRow >= row);
      if (at < 1) continue;
      const target = p.statements.slice(at).find((st) => !is(st, ...DECLARATIONS) && st.getColon() === undefined);
      if (target === undefined || is(target, S.EndMethod, S.EndForm, S.EndFunction)) return "The statement is a declaration, and nothing follows it.";
      const start = rangeOfNode(target);
      const edit: Edit = { file: patch.finding.file, startRow: start.startRow, startCol: start.startCol, endRow: start.startRow, endCol: start.startCol, text: "ASSERT 1 = 2. " };
      return runner(applyEdits(files, [edit]));
    }
  }
  return "The statement is outside of any method, form or function.";
}

function wasExecuted(probed: TestRun | string, final: TestRun): Check {
  const no = (detail: string): Check => ({ name: "executed", ok: false, detail });
  if (typeof probed === "string") return no(probed);
  if (!probed.complete) return no(`The probe could not be run. ${probed.problem ?? ""}`);
  const with_ = outcome(probed);
  const green = final.passed.filter((t) => with_.get(t) !== "ok").length;
  if (green > 0) return { name: "executed", ok: true, detail: `Run by ${green} green ${green === 1 ? "test" : "tests"}.` };
  const red = final.failed.filter((f) => with_.get(f.test) !== f.message).map((f) => f.test);
  return no(red.length > 0 ? `Only run by tests that are red with the patch as well: ${red.join(", ")}` : "No unit test runs the changed statement.");
}

/** By how many lines accepted patches moved a line. Patches are applied from the end, so this is only for those above it. */
function shift(accepted: readonly Edit[], file: string, row: number): number {
  return accepted
    .filter((e) => e.file === file && e.endRow < row)
    .reduce((n, e) => n + e.text.split("\n").length - 1 - (e.endRow - e.startRow), 0);
}

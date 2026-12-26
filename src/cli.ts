#!/usr/bin/env node
import { mkdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { explain } from "./ai/command.js";
import { readBaseline, writeBaseline } from "./baseline.js";
import { analyse } from "./engine.js";
import { diffFiles } from "./fix/diff.js";
import { applyEdits } from "./fix/edits.js";
import { fix } from "./fix/gate.js";
import { loadWorld } from "./fix/harness.js";
import { prefixOf, read, type Io } from "./input.js";
import { InputError, parse, type SourceFile } from "./load.js";
import { SEVERITIES, type AnalysisResult, type Severity } from "./model.js";
import { TOOL, type ReportInput } from "./report/common.js";
import { html } from "./report/html.js";
import { json } from "./report/json.js";
import { sarif } from "./report/sarif.js";
import { terminal } from "./report/terminal.js";
import { rulesMarkdown, rulesText } from "./report/rules.js";
import { RULE_BY_ID, RULES } from "./rules/index.js";

const HELP = `${TOOL.name} ${TOOL.version}: finds what breaks or changes in custom ABAP code on SAP S/4HANA

  s4r check <folder>    read an abapGit export and report
      --html <file>  --json <file>  --sarif <file>
      --baseline <file>        report only what is not in it
      --write-baseline <file>  accept everything found now
      --fail-on <level>        error (default), warning, info or never
      --rule <id>              only this rule; can be repeated
      --quiet                  only the summary

  s4r fix <folder>      make patches and test them
      --world <folder>         what the unit tests run against; without it, no patch is proven
      --patch <file>           write the accepted patches, for git apply
      --apply                  change the files, accepted patches only
      --unproven               include patches that no test could prove
      --html <file>  --json <file>

  s4r explain <folder> --finding <file>:<line>
                        ask a model about one finding; off without ANTHROPIC_API_KEY
      --show-prompt            print what would be sent, and send nothing
      --world <folder>         test the patch it proposes, if there is one
      --patch <file>           write that patch, if it was accepted

  s4r rules             list the rules; --markdown for the documentation

Exit code: 0 nothing to stop for, 1 findings at or above --fail-on, 2 wrong use or unreadable input
`;

export async function main(args: string[], io: Io): Promise<number> {
  const [command, ...rest] = args;
  try {
    switch (command) {
      case "check":
        return await check(rest, io);
      case "fix":
        return await fixCommand(rest, io);
      case "explain":
        return await explain(rest, io);
      case "rules": {
        const { values } = parseArgs({ args: rest, options: { markdown: { type: "boolean" } } });
        io.out(values.markdown === true ? rulesMarkdown() : rulesText());
        return 0;
      }
      case undefined:
      case "help":
      case "--help":
      case "-h":
        io.out(HELP);
        return command === undefined ? 2 : 0;
      case "--version":
        io.out(`${TOOL.version}\n`);
        return 0;
      default:
        throw new InputError(`There is no command "${command}". See s4r --help.`);
    }
  } catch (e) {
    if (e instanceof InputError || (e as { code?: string }).code?.startsWith("ERR_PARSE_ARGS") === true) {
      io.err(`${(e as Error).message}\n`);
      return 2;
    }
    throw e;
  }
}

function onlyFolder(positionals: string[]): string {
  if (positionals.length !== 1) throw new InputError("Give one folder, the one with the abapGit export.");
  return positionals[0]!;
}

function save(file: string | undefined, text: () => string, io: Io): void {
  if (file === undefined) return;
  mkdirSync(dirname(resolve(file)), { recursive: true });
  writeFileSync(file, text());
  io.err(`Wrote ${file}\n`);
}

async function check(args: string[], io: Io): Promise<number> {
  const { values: v, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      html: { type: "string" }, json: { type: "string" }, sarif: { type: "string" },
      baseline: { type: "string" }, "write-baseline": { type: "string" },
      "fail-on": { type: "string", default: "error" }, rule: { type: "string", multiple: true }, quiet: { type: "boolean" },
    },
  });
  const level = v["fail-on"];
  if (level !== "never" && !SEVERITIES.includes(level as Severity)) throw new InputError(`--fail-on takes error, warning, info or never, not "${level}".`);
  const unknown = (v.rule ?? []).filter((r) => !RULE_BY_ID.has(r));
  if (unknown.length > 0) throw new InputError(`There is no rule "${unknown[0]!}". See s4r rules.`);

  const folder = onlyFolder(positionals);
  const known = v.baseline === undefined ? new Set<string>() : readBaseline(v.baseline);
  const files = read(folder);
  const rules = v.rule === undefined ? RULES : RULES.filter((r) => v.rule!.includes(r.id));
  const result = analyse(await parse(files), { rules });
  const input: ReportInput = { title: basename(resolve(folder)), prefix: prefixOf(folder), files, result, known };

  io.out(terminal(input, io.color, v.quiet !== true));
  save(v.html, () => html(input), io);
  save(v.json, () => json(input), io);
  save(v.sarif, () => sarif(input), io);
  save(v["write-baseline"], () => writeBaseline(result.findings), io);
  return v["write-baseline"] !== undefined ? 0 : stopFor(result, known, level);
}

function stopFor(result: AnalysisResult, known: ReadonlySet<string>, level: string): number {
  if (level === "never") return 0;
  const limit = SEVERITIES.indexOf(level as Severity);
  return result.findings.some((f) => !known.has(f.fingerprint) && SEVERITIES.indexOf(f.severity) <= limit) ? 1 : 0;
}

async function fixCommand(args: string[], io: Io): Promise<number> {
  const { values: v, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      world: { type: "string" }, patch: { type: "string" }, apply: { type: "boolean" }, unproven: { type: "boolean" },
      html: { type: "string" }, json: { type: "string" },
    },
  });
  const folder = onlyFolder(positionals);
  const files = read(folder);
  const world = v.world === undefined ? undefined : loadWorld(v.world);
  const r = await fix(files, world);
  const input: ReportInput = {
    title: basename(resolve(folder)), prefix: prefixOf(folder), files, result: r.before, known: new Set(), patches: r.patches,
    ...(r.testsBefore === undefined ? {} : { testsBefore: r.testsBefore }),
    ...(r.testsAfter === undefined ? {} : { testsAfter: r.testsAfter }),
    ...(world === undefined ? {} : { world: world.name }),
    ...(r.note === undefined ? {} : { note: r.note }),
  };
  io.out(terminal(input, io.color));
  const n = (verdict: string): number => r.patches.filter((p) => p.verdict === verdict).length;
  io.out(`Patches: ${n("accepted")} accepted, ${n("unproven")} not proven, ${n("rejected")} rejected.${r.note === undefined ? "" : ` ${r.note}`}\n`);
  if (r.testsBefore?.complete === true && r.testsAfter?.complete === true) {
    const size = r.testsBefore.passed.length + r.testsBefore.failed.length;
    io.out(`Unit tests in the world "${world!.name}": ${r.testsBefore.passed.length} of ${size} green before, ${r.testsAfter.passed.length} of ${size} after.\n`);
  }

  const wanted = r.patches.filter((p) => p.verdict === "accepted" || (v.unproven === true && p.verdict === "unproven"));
  const patched = applyEdits(files, wanted.flatMap((p) => p.edits));
  const prefix = input.prefix;
  const named = (list: readonly SourceFile[]): SourceFile[] => list.map((f) => ({ ...f, name: prefix + f.name }));
  save(v.patch, () => diffFiles(named(files), named(patched)), io);
  save(v.html, () => html(input), io);
  save(v.json, () => json(input), io);
  if (v.apply === true) {
    const changed = patched.filter((f, i) => f.text !== files[i]!.text);
    for (const f of changed) writeFileSync(join(folder, f.name), f.text);
    io.out(`Changed ${changed.length} ${changed.length === 1 ? "file" : "files"}.\n`);
  }
  return 0;
}

const direct = process.argv[1] !== undefined && import.meta.filename === (await import("node:fs")).realpathSync(process.argv[1]);
if (direct) {
  process.exitCode = await main(process.argv.slice(2), {
    out: (t) => process.stdout.write(t),
    err: (t) => process.stderr.write(t),
    color: process.stdout.isTTY && process.env["NO_COLOR"] === undefined,
  });
}

import { existsSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { analyse } from "../engine.js";
import { diffFiles } from "../fix/diff.js";
import { applyEdits } from "../fix/edits.js";
import { fix } from "../fix/gate.js";
import { loadWorld } from "../fix/harness.js";
import { pick, prefixOf, read as readFiles, type Io } from "../input.js";
import { InputError, parse } from "../load.js";
import { plain } from "../report/common.js";
import { ask, DEFAULT_MODEL, requestBody, type AiSettings } from "./client.js";
import { question, read } from "./explain.js";

export async function explain(args: string[], io: Io, fetcher?: typeof fetch): Promise<number> {
  const { values: v, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { finding: { type: "string" }, world: { type: "string" }, patch: { type: "string" }, "show-prompt": { type: "boolean" } },
  });
  if (positionals.length !== 1 || v.finding === undefined) throw new InputError("Use: s4r explain <folder> --finding <file>:<line>, or the fingerprint from s4r check --json.");
  const folder = positionals[0]!;
  const files = readFiles(folder);
  const result = analyse(await parse(files));
  const finding = pick(result.findings, v.finding);
  const q = await question(files, finding);

  if (existsSync(".env")) process.loadEnvFile(".env");
  const model = process.env["S4R_MODEL"] ?? DEFAULT_MODEL;
  if (v["show-prompt"] === true) {
    io.out(`${JSON.stringify(requestBody(q.prompt, model), null, 2)}\n`);
    return 0;
  }
  const key = process.env["ANTHROPIC_API_KEY"];
  if (key === undefined || key === "") {
    throw new InputError("The AI part is off, because ANTHROPIC_API_KEY is not set. Nothing was sent. With --show-prompt you can see what would be.");
  }
  const settings: AiSettings = { key, model, ...(fetcher === undefined ? {} : { fetch: fetcher }) };
  const reply = read(await ask(q.prompt, settings), q, finding);

  io.out(`${plain(finding.message)}\n\n${plain(reply.explanation)}\n(Written by ${model}. Check it before you rely on it.)\n`);
  if (reply.refused !== undefined) io.out(`\nIt proposed a patch that was not tested. ${reply.refused}\n`);
  if (reply.patch === undefined) return 0;

  const tested = await fix(files, v.world === undefined ? undefined : loadWorld(v.world), [reply.patch]);
  const patch = tested.patches[0]!;
  io.out(`\nProposed patch: ${patch.verdict}. ${tested.note ?? ""}\n`);
  for (const c of patch.checks) io.out(`  ${c.ok ? "passed" : "failed"}  ${c.name}: ${plain(c.detail)}\n`);
  io.out(`\n${plain(patch.diff)}`);
  if (v.patch !== undefined && patch.verdict === "accepted") {
    const prefix = prefixOf(folder);
    const named = (list: typeof files): typeof files => list.map((f) => ({ ...f, name: prefix + f.name }));
    writeFileSync(v.patch, diffFiles(named(files), named(applyEdits(files, patch.edits))));
    io.err(`Wrote ${v.patch}\n`);
  }
  return 0;
}

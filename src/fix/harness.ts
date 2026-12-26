import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { InputError, readFolder, type SourceFile } from "../load.js";

/**
 * Runs the ABAP Unit tests of a package in Node, with the open-source abaplint
 * transpiler and a SQLite database. A "world" supplies what the package expects
 * from the system around it: DDIC objects, test data, and how the database behaves.
 */

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const OPEN_ABAP = join(ROOT, ".cache", "open-abap-core");
const RUNS = join(ROOT, ".cache", "runs");
const LIMIT_MS = 120_000;

export interface World {
  name: string;
  about: string;
  files: SourceFile[];
  setup: string;
}

export interface TestRun {
  /** False if the code could not be translated or the run ended early. Then there are no results to rely on. */
  complete: boolean;
  passed: string[];
  failed: { test: string; message: string }[];
  /** What went wrong, if the run is not complete. */
  problem?: string;
}

export function loadWorld(folder: string): World {
  const file = join(folder, "world.json");
  if (!existsSync(file)) throw new InputError(`${folder} has no world.json. See docs/s4-like-world.md.`);
  const spec = JSON.parse(readFileSync(file, "utf8")) as { name: string; about: string; folders: string[]; setup: string };
  return {
    name: spec.name,
    about: spec.about,
    files: spec.folders.flatMap((f) => readFolder(resolve(folder, f))),
    setup: readFileSync(join(folder, spec.setup), "utf8"),
  };
}

export interface Outcome {
  code: number | null;
  output: string;
  timedOut: boolean;
}

/** Without the environment of the caller, so that no key or token can be read by the code under test. */
function run(args: string[], cwd: string, limitMs = LIMIT_MS): Promise<Outcome> {
  return new Promise((done, reject) => {
    const child = spawn(process.execPath, args, { cwd, env: { PATH: process.env["PATH"] ?? "" }, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, limitMs);
    const take = (chunk: Buffer): void => {
      if (output.length < 5_000_000) output += chunk.toString("utf8");
    };
    child.stdout.on("data", take);
    child.stderr.on("data", take);
    child.on("error", reject);
    child.on("close", (code) => {
      clearTimeout(timer);
      done({ code, output, timedOut });
    });
  });
}

/** Names that open-abap-core uses. Only they may run JavaScript from ABAP. */
const LIBRARY = /^(CL|CX|IF|KERNEL)_/i;

/** ABAP can carry raw JavaScript for the transpiler (WRITE '@KERNEL ...'). Code that is checked here must not. */
function refuse(files: readonly SourceFile[]): string | undefined {
  for (const f of files) {
    const name = basename(f.name);
    if (LIBRARY.test(name)) return `${name} has the name of a standard object. Only custom objects are run.`;
    if (/@KERNEL/i.test(f.text)) return `${name} contains @KERNEL, which would run JavaScript. It is not executed.`;
  }
  return undefined;
}

export async function runUnitTests(files: readonly SourceFile[], world: World, limitMs = LIMIT_MS): Promise<TestRun> {
  const stop = (problem: string): TestRun => ({ complete: false, passed: [], failed: [], problem });
  const refused = refuse(files);
  if (refused !== undefined) return stop(refused);
  if (!existsSync(OPEN_ABAP)) throw new InputError("open-abap-core is missing. Run: npm run fetch:openabap");

  mkdirSync(RUNS, { recursive: true });
  const folder = mkdtempSync(join(RUNS, "run-"));
  try {
    const put = (sub: string, list: readonly SourceFile[]): void => {
      for (const f of list) {
        const path = join(folder, sub, f.name);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, f.text);
      }
    };
    put("src", files);
    put("world", world.files);
    writeFileSync(join(folder, "setup.mjs"), world.setup);
    writeFileSync(
      join(folder, "abap_transpile.json"),
      JSON.stringify({
        input_folder: ["src", "world"],
        output_folder: "output",
        libs: [{ folder: relative(folder, OPEN_ABAP), name: "open-abap-core" }],
        write_unit_tests: true,
        write_source_map: false,
        options: {
          ignoreSyntaxCheck: false,
          addCommonJS: true,
          kernel: { allow: [LIBRARY.source] },
          setup: { filename: "../setup.mjs", preFunction: "setup" },
        },
      }),
    );

    const cli = join(dirname(createRequire(import.meta.url).resolve("@abaplint/transpiler-cli/package.json")), "abap_transpile");
    const built = await run([cli], folder);
    if (built.code !== 0) return stop(`The code could not be translated: ${shorten(built.output)}`);

    const main = join(folder, "output", "index.mjs");
    const index = readFileSync(main, "utf8");
    const expected = expectedTests(index);
    const marker = randomUUID();
    writeFileSync(main, withMarker(index, marker));
    const reads = [join(ROOT, "node_modules"), folder].map((p) => `--allow-fs-read=${p}/`);
    const ran = await run(["--permission", ...reads, "--no-warnings", "output/index.mjs", "--keep-going"], folder, limitMs);
    if (ran.timedOut) return stop(`The tests did not end within ${limitMs / 1000} seconds.`);
    return readResults(ran, expected, marker);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

function shorten(output: string): string {
  const lines = output.split("\n").filter((l) => /error|expected|not found|unknown|parser|\.abap/i.test(l));
  return (lines.length > 0 ? lines : output.split("\n")).slice(0, 5).join(" ").replace(/\s+/g, " ").slice(0, 400);
}

/** The generated runner lists its tests. What it lists and does not report did not run. */
function expectedTests(index: string): string[] {
  const out: string[] = [];
  for (const m of index.matchAll(/objectName: "([^"]+)",\s*localClass: "([^"]+)",\s*methods: (\[.*?\]),\s*riskLevel/gs)) {
    for (const t of JSON.parse(m[3]!) as { name: string }[]) out.push(`${m[1]}: ${m[2]}->${t.name}`);
  }
  return out;
}

/**
 * The code under test may print whatever it likes, also without a line break.
 * So the runner reports on lines of its own that begin with a marker, which is
 * different in each run and which the code under test does not know.
 */
function withMarker(index: string, marker: string): string {
  const report = `const report = (x) => process.stdout.write("\\n${marker} " + (typeof x === "string" ? x : "ERROR " + String(x?.msg?.get?.() ?? x?.message ?? x).replace(/\\s+/g, " ").slice(0, 500)) + "\\n");\n`;
  return report + index.replaceAll("console.log(", "report(");
}

/** Exported for the tests only. */
export function readResults(ran: Outcome, expected: string[], marker: string): TestRun {
  const started = new Set<string>();
  const messages = new Map<string, string>();
  let current = "";
  for (const line of ran.output.split("\n")) {
    if (!line.startsWith(`${marker} `)) continue;
    const text = line.slice(marker.length + 1);
    const m = /^(\S+): running (\S+?)(, FAILED|, teardown, FAILED)?$/.exec(text);
    if (m !== null) {
      current = `${m[1]}: ${m[2]}`;
      if (m[3] === undefined) started.add(current);
      else messages.set(current, "");
    } else if (text.startsWith("ERROR ") && messages.get(current) === "") {
      messages.set(current, text.slice(6));
    }
  }
  const failed = [...messages].map(([test, message]) => ({ test, message }));
  const passed = expected.filter((t) => started.has(t) && !messages.has(t));
  const lost = expected.filter((t) => !started.has(t) && !messages.has(t));
  const agrees = ran.code === (failed.length > 0 ? 1 : 0);
  if (lost.length > 0 || !agrees) {
    const lines = ran.output.replaceAll(marker, "").trim().split("\n");
    const said = (lines.find((l) => /^\w*Error\b/.test(l)) ?? lines.slice(-3).join(" ")).slice(0, 300);
    // What passed before the end is not worth anything: the last one may have ended the program.
    return { complete: false, passed: [], failed, problem: `${lost.length} of ${expected.length} tests did not run: ${said}` };
  }
  return { complete: true, passed, failed };
}

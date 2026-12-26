import { createHash } from "node:crypto";
import { describe, expect, test } from "vitest";
import { analyse } from "../src/engine.js";
import { gate } from "../src/fix/gate.js";
import { parse, readFolder, type SourceFile } from "../src/load.js";
import { bandCounts, plain, type ReportInput } from "../src/report/common.js";
import { esc, html } from "../src/report/html.js";
import { json } from "../src/report/json.js";
import { sarif } from "../src/report/sarif.js";
import { terminal } from "../src/report/terminal.js";
import { RULES } from "../src/rules/index.js";

async function input(files: SourceFile[], more: Partial<ReportInput> = {}): Promise<ReportInput> {
  return { title: "sample", prefix: "src/", files, result: analyse(await parse(files)), known: new Set(), ...more };
}
const legacy = readFolder("abap/legacy");

/** Source code from outside that tries to get out of the report. */
const NASTY = `REPORT zx.
SELECT kposn FROM konv INTO TABLE lt WHERE knumv = '</pre><script>alert(1)</script>' "<img src=x onerror=alert(2)>
  AND kschl = '"><svg/onload=alert(3)>'.
SELECT FROM konv ,, <script>alert(4)</script> \u001b[2J\u202e.
DELETE FROM mseg. "s4r:ignore material-document-write <b>bold</b> reason & more
`;
const nasty: SourceFile[] = [{ name: "a'><script>alert(5)</script>/zx.prog.abap", text: NASTY }];

describe("HTML", () => {
  test("nothing from the source becomes part of the page", async () => {
    const i = await input(nasty);
    expect([i.result.findings.length, i.result.unread.length, i.result.suppressed.length]).toEqual([1, 1, 1]);
    const patches = (await gate(nasty, undefined)).patches;
    for (const page of [html(i), html({ ...i, title: "<script>alert(6)</script>", patches, note: "<i>note</i>", world: "<w>" })]) {
      expect(page.match(/<script/g)).toHaveLength(1); // its own
      expect(page).not.toMatch(/<(img|svg|b>bold|i>note|w>)/i);
      // eslint-disable-next-line no-control-regex
      expect(page).not.toMatch(/[\u001b\u202e]/);
      expect(page).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
      expect(page).toContain("&lt;U+202E&gt;");
    }
  });
  test("its policy allows its own style and script and nothing else", async () => {
    const page = html(await input(legacy));
    const policy = /Content-Security-Policy" content="([^"]+)"/.exec(page)![1]!;
    expect(policy).toContain("default-src 'none'");
    expect(policy).not.toContain("unsafe");
    for (const tag of ["style", "script"]) {
      const own = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(page)![1]!;
      expect(policy).toContain(`${tag}-src 'sha256-${createHash("sha256").update(own).digest("base64")}'`);
    }
    expect(page).not.toMatch(/ style="| on\w+="|<link|<img|src="http/);
  });
  test("says how many go wrong silently", async () => {
    const i = await input(legacy);
    const { silent } = bandCounts(i.result.findings);
    expect(html(i)).toContain(`${i.result.findings.length} findings. ${silent} of them go wrong without an error message.`);
    expect(html(await input([{ name: "z.prog.abap", text: "REPORT z. WRITE 'a'." }]))).toContain("Nothing found that one of the rules knows.");
    const known = new Set(i.result.findings.map((f) => f.fingerprint));
    expect(html({ ...i, known })).toContain("Nothing new since the baseline.");
  });
  test("escapes every character that matters", () => {
    expect(esc(`<>&"'`)).toBe("&lt;&gt;&amp;&quot;&#39;");
    expect(plain("a\u0000b\u009bc\u2066d\te\n")).toBe("a<U+0000>b<U+009B>c<U+2066>d\te\n");
  });
});

describe("terminal", () => {
  test("shows control characters by their number", async () => {
    const text = terminal(await input(nasty), false);
    // eslint-disable-next-line no-control-regex
    expect(text).not.toMatch(/[\u001b\u202e]/);
    expect(text).toContain("1 statement could not be read and was not checked");
    expect(text).toContain("1 finding suppressed in the source");
  });
  test("color only when asked for", async () => {
    const i = await input(legacy);
    // eslint-disable-next-line no-control-regex
    const strip = (s: string): string => s.replace(/\u001b\[\d+m/g, "");
    expect(terminal(i, true)).not.toBe(terminal(i, false));
    expect(strip(terminal(i, true))).toBe(terminal(i, false));
  });
});

describe("SARIF", () => {
  interface Sarif {
    version: string;
    runs: {
      tool: { driver: { rules: { id: string; helpUri: string }[] } };
      results: {
        ruleId: string; ruleIndex: number; level: string; message: { text: string }; baselineState?: string; suppressions?: { justification: string }[];
        partialFingerprints: Record<string, string>;
        locations: { physicalLocation: { artifactLocation: { uri: string }; region: { startLine: number; startColumn: number; endLine: number; endColumn: number } } }[];
      }[];
      invocations: { toolExecutionNotifications: unknown[] }[];
    }[];
  }
  const read = (i: ReportInput): Sarif => JSON.parse(sarif(i)) as Sarif;

  test("one result for each finding, with a place that is really there", async () => {
    const i = await input(legacy);
    const { version, runs } = read(i);
    expect([version, runs.length, runs[0]!.results.length]).toEqual(["2.1.0", 1, i.result.findings.length]);
    for (const [n, r] of runs[0]!.results.entries()) {
      const f = i.result.findings[n]!;
      expect(runs[0]!.tool.driver.rules[r.ruleIndex]!.id).toBe(r.ruleId);
      const { artifactLocation, region } = r.locations[0]!.physicalLocation;
      expect(artifactLocation.uri).toBe(`src/${f.file}`);
      const line = legacy.find((x) => x.name === f.file)!.text.split("\n")[region.startLine - 1]!;
      const word = line.slice(region.startColumn - 1, region.endLine === region.startLine ? region.endColumn - 1 : undefined);
      expect(word).toMatch(/^[\w%/']+$/);
      expect(r.partialFingerprints["s4rFinding/v1"]).toMatch(/^[0-9a-f]{16}$/);
      expect({ "wrong-result": "error", "no-effect": "error", fails: "error", changed: "warning", check: "warning", slower: "note", cleanup: "note" }[f.effect]).toBe(r.level);
    }
    expect(runs[0]!.tool.driver.rules).toHaveLength(RULES.length);
    expect(runs[0]!.tool.driver.rules.every((r) => URL.canParse(r.helpUri))).toBe(true);
  });
  test("namespaces do not cut the address short", async () => {
    const { runs } = read(await input([{ name: "#abc#cl_x.prog.abap", text: "REPORT x. DELETE FROM konv." }]));
    expect(runs[0]!.results[0]!.locations[0]!.physicalLocation.artifactLocation.uri).toBe("src/%23abc%23cl_x.prog.abap");
  });
  test("baseline, suppression and unread statements are carried over", async () => {
    const i = await input(nasty);
    const known = new Set(i.result.findings.map((f) => f.fingerprint));
    const { runs } = read({ ...i, known });
    expect(runs[0]!.results.map((r) => [r.baselineState, r.suppressions?.[0]?.justification])).toEqual([["unchanged", undefined], ["new", "<b>bold</b> reason & more"]]);
    expect(runs[0]!.invocations[0]!.toolExecutionNotifications).toHaveLength(1);
  });
});

test("JSON holds everything the other reports are made from", async () => {
  const i = await input(legacy);
  const data = JSON.parse(json(i)) as { findings: { file: string; band: string; known: boolean }[]; bands: Record<string, number> };
  expect(data.findings).toHaveLength(i.result.findings.length);
  expect(data.findings.every((f) => f.file.startsWith("src/") && !f.known)).toBe(true);
  expect(data.bands).toEqual(bandCounts(i.result.findings));
});

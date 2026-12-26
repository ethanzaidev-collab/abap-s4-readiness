import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { main } from "../src/cli.js";

let folder: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "s4r-cli-"));
});
afterEach(() => {
  rmSync(folder, { recursive: true });
});

const put = (name: string, text: string): void => {
  mkdirSync(join(folder, name, ".."), { recursive: true });
  writeFileSync(join(folder, name), text);
};
async function run(...args: string[]): Promise<{ code: number; out: string; err: string }> {
  let [out, err] = ["", ""];
  const code = await main(args, { out: (t) => (out += t), err: (t) => (err += t), color: false });
  return { code, out, err };
}
const KONV = "REPORT za.\nSELECT kposn FROM konv INTO TABLE lt.\n";
const HINT = "REPORT zb.\nSELECT a FROM zt INTO TABLE lt %_HINTS ORACLE 'X'.\n";

describe("s4r check", () => {
  test("the exit code follows --fail-on", async () => {
    put("src/zb.prog.abap", HINT);
    const code = async (...more: string[]): Promise<number> => (await run("check", join(folder, "src"), ...more)).code;
    expect(await code()).toBe(0); // info only
    expect(await code("--fail-on", "info")).toBe(1);
    put("src/za.prog.abap", KONV);
    expect(await code()).toBe(1);
    expect(await code("--fail-on", "never")).toBe(0);
    expect(await code("--rule", "database-hints")).toBe(0);
    expect(await code("--rule", "database-hints", "--rule", "konv-read")).toBe(1);
  });
  test("a baseline lets old findings pass and stops on new ones", async () => {
    put("src/za.prog.abap", KONV);
    const [src, base] = [join(folder, "src"), join(folder, "base.json")];
    expect((await run("check", src, "--write-baseline", base)).code).toBe(0);
    expect((await run("check", src, "--baseline", base)).code).toBe(0);
    put("src/za.prog.abap", KONV.replace("REPORT za.", "REPORT za.\n\nDATA lt TYPE TABLE OF konv.")); // moved, not new
    expect((await run("check", src, "--baseline", base)).code).toBe(0);
    put("src/zc.prog.abap", "REPORT zc.\nDELETE FROM konv.\n");
    const r = await run("check", src, "--baseline", base);
    expect([r.code, r.out.includes("1 finding that is not in the baseline"), r.out.includes("zc.prog.abap"), r.out.includes("za.prog.abap")]).toEqual([1, true, true, false]);
  });
  test("a file that is not a baseline is refused, instead of hiding or showing everything", async () => {
    put("src/za.prog.abap", "REPORT za.");
    for (const text of ["", "[]", "null", '{"version":2,"findings":[]}', '{"version":1}', '{"version":1,"findings":{}}', '{"version":1,"findings":[{}]}']) {
      put("base.json", text);
      const r = await run("check", join(folder, "src"), "--baseline", join(folder, "base.json"));
      expect([text, r.code, r.err.includes("base.json")]).toEqual([text, 2, true]);
    }
    put("base.json", '{"version":1,"findings":[]}');
    expect((await run("check", join(folder, "src"), "--baseline", join(folder, "base.json"))).code).toBe(0);
  });
  test("writes the reports it is asked for", async () => {
    put("src/za.prog.abap", KONV);
    const files = ["html", "json", "sarif"].map((x) => join(folder, "out", `r.${x}`));
    await run("check", join(folder, "src"), "--html", files[0]!, "--json", files[1]!, "--sarif", files[2]!);
    expect(files.map((f) => readFileSync(f, "utf8").slice(0, 9))).toEqual(["<!doctype", '{\n  "sche', '{\n  "$sch']);
  });
  test("does not follow links out of the folder", async () => {
    put("elsewhere/za.prog.abap", KONV);
    put("src/zb.prog.abap", "REPORT zb.\n");
    symlinkSync(join(folder, "elsewhere"), join(folder, "src", "link"));
    symlinkSync(join(folder, "elsewhere", "za.prog.abap"), join(folder, "src", "za.prog.abap"));
    expect((await run("check", join(folder, "src"))).out).toContain("1 object, 1 statement read. 0 findings.");
  });
});

describe("wrong use is explained, with exit code 2", () => {
  test.each([
    [["check"], "Give one folder"],
    [["check", "nowhere"], "nowhere does not exist"],
    [["check", "package.json"], "is not a folder"],
    [["check", "docs"], "No abapGit files"],
    [["check", "abap/legacy", "--fail-on", "all"], '--fail-on takes error, warning, info or never, not "all"'],
    [["check", "abap/legacy", "--rule", "x"], 'There is no rule "x"'],
    [["check", "abap/legacy", "--baseline", "package.json"], "is not a baseline"],
    [["check", "abap/legacy", "--baseline", "README"], "cannot be read"],
    [["check", "abap/legacy", "--nope"], "nope"],
    [["check", "abap"], "belong to the same object"],
    [["fix", "abap/legacy", "--world", "abap/legacy"], "has no world.json"],
    [["explain", "abap/legacy"], "--finding"],
    [["explain", "abap/legacy", "--finding", "zcl_od_price.clas.abap:1"], "There is no finding"],
    [["explain", "abap/legacy", "--finding", "zcl_od_price.clas.abap:55"], "There are 2 findings on this line"],
    [["what"], 'There is no command "what"'],
  ])("%j", async (args, message) => {
    const r = await run(...args);
    expect([r.code, r.out]).toEqual([2, ""]);
    expect(r.err).toContain(message);
  });
  test("help and rules", async () => {
    expect((await run("--help")).code).toBe(0);
    expect((await run()).code).toBe(2);
    expect((await run("rules")).out.trim().split("\n")).toHaveLength(15);
  });
});

describe("s4r fix", () => {
  test("changes files only with --apply, and only by accepted patches", async () => {
    put("src/za.prog.abap", KONV);
    const src = join(folder, "src");
    const r = await run("fix", src, "--apply", "--patch", join(folder, "p.patch"));
    expect(r.out).toContain("0 accepted, 1 not proven, 0 rejected. No world was given");
    expect(readFileSync(join(src, "za.prog.abap"), "utf8")).toBe(KONV);
    expect(readFileSync(join(folder, "p.patch"), "utf8")).toBe("");
    await run("fix", src, "--unproven");
    expect(readFileSync(join(src, "za.prog.abap"), "utf8")).toBe(KONV);
    await run("fix", src, "--apply", "--unproven");
    expect(readFileSync(join(src, "za.prog.abap"), "utf8")).toBe(KONV.replace("konv", "v_konv"));
  });
  test("applies what it has proven", async () => {
    cpSync("abap/legacy", join(folder, "src"), { recursive: true });
    for (const name of ["note", "receipt", "status", "price"]) for (const x of ["clas.abap", "clas.testclasses.abap", "clas.xml"]) rmSync(join(folder, "src", `zcl_od_${name}.${x}`));
    rmSync(join(folder, "src", "zod_cockpit.prog.abap"));
    rmSync(join(folder, "src", "zod_cockpit.prog.xml"));
    const r = await run("fix", join(folder, "src"), "--world", "abap/worlds/s4", "--apply");
    expect(r.out).toContain("0 of 2 green before, 2 of 2 after");
    expect(readFileSync(join(folder, "src", "zcl_od_label.clas.abap"), "utf8")).toBe(readFileSync("abap/migrated/zcl_od_label.clas.abap", "utf8"));
  });
});

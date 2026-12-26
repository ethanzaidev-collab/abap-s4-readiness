import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { rulesMarkdown } from "../src/report/rules.js";

test("docs/rules.md is what s4r rules --markdown prints", () => {
  expect(readFileSync("docs/rules.md", "utf8")).toBe(rulesMarkdown());
});

test("the DDIC stubs are what their script writes", () => {
  execFileSync(process.execPath, ["scripts/generate-ddic.mjs", "--check"], { stdio: "pipe" });
});

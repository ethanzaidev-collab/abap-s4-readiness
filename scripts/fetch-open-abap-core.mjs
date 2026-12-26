// Gets open-abap-core, the open-source replacement of the ABAP standard classes
// that the unit tests need (cl_abap_unit_assert and others). It is not on npm,
// so one fixed commit is fetched from its repository into .cache.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const URL_ = "https://github.com/open-abap/open-abap-core.git"; // MIT license
const COMMIT = "84cd297ed4403619e848e9b2552beed47215ae72"; // 24 December 2026
const folder = fileURLToPath(new URL("../.cache/open-abap-core", import.meta.url));

const git = (...args) => execFileSync("git", ["-C", folder, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

function present() {
  try {
    return existsSync(`${folder}/.git`) && git("rev-parse", "HEAD") === COMMIT && git("status", "--porcelain") === "";
  } catch {
    return false;
  }
}

if (present()) {
  console.log(`open-abap-core is there, at ${COMMIT.slice(0, 12)}`);
} else {
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  git("init", "--quiet");
  git("remote", "add", "origin", URL_);
  git("fetch", "--quiet", "--depth", "1", "origin", COMMIT);
  git("checkout", "--quiet", "--detach", COMMIT);
  if (!present()) throw new Error("The commit that was fetched is not the one that was asked for");
  console.log(`Fetched open-abap-core at ${COMMIT.slice(0, 12)}`);
}

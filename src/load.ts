import * as abaplint from "@abaplint/core";
import { lstatSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, relative, sep } from "node:path";

export interface SourceFile {
  /** Relative to the folder that was given, with forward slashes. */
  name: string;
  text: string;
}

/** File names abapGit writes: object name, object type, and more parts. */
const ABAPGIT = /^[^.]+\.[a-z0-9]{4}\.(?:.*\.)?(?:abap|xml|asddls|asbdef|asdcls|asddlxs|srvdsrv|json)$/i;
const MAX_FILE = 20 * 1024 * 1024;
const SKIP = new Set(["node_modules", ".git", "output"]);

export class InputError extends Error {}

/** Reads the files of an abapGit export. Links are not followed, so nothing outside the folder is read. */
export function readFolder(folder: string): SourceFile[] {
  let info;
  try {
    info = statSync(folder);
  } catch {
    throw new InputError(`${folder} does not exist`);
  }
  if (!info.isDirectory()) throw new InputError(`${folder} is not a folder. Give the folder of an abapGit export.`);
  const files: SourceFile[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir).sort()) {
      const path = join(dir, entry);
      const stat = lstatSync(path);
      if (stat.isDirectory()) {
        if (!SKIP.has(entry) && !entry.startsWith(".")) walk(path);
      } else if (stat.isFile() && ABAPGIT.test(entry)) {
        if (stat.size > MAX_FILE) throw new InputError(`${path} is larger than ${MAX_FILE / 1024 / 1024} MB`);
        files.push({ name: relative(folder, path).split(sep).join("/"), text: readFileSync(path, "utf8") });
      }
    }
  };
  walk(folder);
  if (files.length === 0) {
    throw new InputError(`No abapGit files in ${folder}. They have names such as zcl_order.clas.abap or zreport.prog.abap.`);
  }
  return files;
}

const CONFIG = JSON.stringify({
  global: { files: "/**/*.*", skipGeneratedGatewayClasses: false, skipGeneratedPersistentClasses: false, skipGeneratedFunctionGroups: false },
  syntax: { version: "v758", errorNamespace: "^(Z|Y)", globalConstants: [], globalMacros: [] },
  rules: {},
});

/**
 * abaplint finds the object by the file name alone, so two folders may hold an
 * object of the same name. The path is kept in front, as it does for its own files.
 */
export async function parse(files: readonly SourceFile[]): Promise<abaplint.IRegistry> {
  const registry = new abaplint.Registry(new abaplint.Config(CONFIG));
  for (const f of files) registry.addFile(new abaplint.MemoryFile(f.name, f.text));
  await registry.parseAsync();
  return registry;
}

/** Objects that occur twice would be merged into one by the parser, and one of them would go unchecked. */
export function duplicateFiles(files: readonly SourceFile[]): string[] {
  const seen = new Map<string, string>();
  const out: string[] = [];
  for (const f of files) {
    const key = basename(f.name).toLowerCase();
    if (key === "package.devc.xml") continue;
    const before = seen.get(key);
    if (before !== undefined) out.push(`${before} and ${f.name}`);
    else seen.set(key, f.name);
  }
  return out;
}

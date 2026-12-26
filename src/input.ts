import { isAbsolute, relative, resolve, sep } from "node:path";
import { duplicateFiles, InputError, readFolder, type SourceFile } from "./load.js";
import type { Finding } from "./model.js";

/** Where a command writes to, so that tests can listen. */
export interface Io {
  out: (text: string) => void;
  err: (text: string) => void;
  color: boolean;
}

export function read(folder: string): SourceFile[] {
  const files = readFolder(folder);
  const twice = duplicateFiles(files);
  if (twice.length > 0) throw new InputError(`These files belong to the same object. Check their folders one at a time: ${twice.slice(0, 3).join("; ")}`);
  return files;
}

/** How a file is called from the folder the command runs in, so that links and annotations find it. */
export function prefixOf(folder: string): string {
  const path = relative(process.cwd(), resolve(folder));
  return path === "" || path.startsWith("..") || isAbsolute(path) ? "" : `${path.split(sep).join("/")}/`;
}

/** `--finding` takes a fingerprint, or a place: `zcl_a.clas.abap:12`, with `:rule-id` behind it if two findings share the line. */
export function pick(findings: readonly Finding[], wanted: string): Finding {
  const [, file, line, rule] = /^(.+?):(\d+)(?::([\w-]+))?$/.exec(wanted) ?? [];
  const hits = findings.filter(
    (f) => f.fingerprint === wanted || ((f.file === file || f.file.endsWith(`/${file}`)) && f.range.startRow === Number(line) && (rule === undefined || f.rule === rule)),
  );
  if (hits.length === 1) return hits[0]!;
  throw new InputError(
    hits.length === 0
      ? `There is no finding ${wanted}. Give a fingerprint, or a file and line such as zcl_a.clas.abap:12.`
      : `There are ${hits.length} findings on this line. Add the rule: ${hits.map((f) => `${wanted}:${f.rule}`).join(" or ")}`,
  );
}

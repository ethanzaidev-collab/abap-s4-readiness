import type { SourceFile } from "../load.js";

/** Lines keep their line end, because the last line of a file may have none. */
type Op = { kind: " " | "-" | "+"; line: string };

/** Shortest edit script between two lists of lines (Myers). */
function script(a: string[], b: string[]): Op[] {
  const max = a.length + b.length;
  const trace: Map<number, number>[] = [];
  let v = new Map([[1, 0]]);
  search: for (let d = 0; d <= max; d++) {
    trace.push(new Map(v));
    const next = new Map(v);
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && (v.get(k - 1) ?? -1) < (v.get(k + 1) ?? -1)) ? (v.get(k + 1) ?? 0) : (v.get(k - 1) ?? 0) + 1;
      while (x < a.length && x - k < b.length && a[x] === b[x - k]) x++;
      next.set(k, x);
      v = next;
      if (x >= a.length && x - k >= b.length) break search;
    }
  }
  const out: Op[] = [];
  let x = a.length;
  let y = b.length;
  for (let d = trace.length - 1; d >= 0; d--) {
    const w = trace[d]!;
    const k = x - y;
    const down = k === -d || (k !== d && (w.get(k - 1) ?? -1) < (w.get(k + 1) ?? -1));
    const k0 = down ? k + 1 : k - 1;
    const x0 = d === 0 ? 0 : (w.get(k0) ?? 0);
    const y0 = d === 0 ? 0 : x0 - k0;
    while (x > x0 && y > y0) {
      out.push({ kind: " ", line: a[--x]! });
      y--;
    }
    if (d === 0) break;
    if (down) out.push({ kind: "+", line: b[--y]! });
    else out.push({ kind: "-", line: a[--x]! });
  }
  return out.reverse();
}

const CONTEXT = 3;

/** A patch that `git apply` accepts, or an empty string if nothing differs. */
export function unifiedDiff(name: string, before: string, after: string): string {
  if (before === after) return "";
  const lines = (s: string): string[] => s.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  const ops = script(lines(before), lines(after));
  const changed = ops.flatMap((o, i) => (o.kind === " " ? [] : [i]));
  const hunks: [number, number][] = [];
  for (const i of changed) {
    const last = hunks.at(-1);
    if (last !== undefined && i - last[1] <= 2 * CONTEXT) last[1] = i;
    else hunks.push([i, i]);
  }
  let out = `--- a/${name}\n+++ b/${name}\n`;
  for (const [from, to] of hunks) {
    const start = Math.max(0, from - CONTEXT);
    const part = ops.slice(start, to + CONTEXT + 1);
    const count = (list: Op[], skip: string): number => list.filter((o) => o.kind !== skip).length;
    const head = ops.slice(0, start);
    out += `@@ -${count(head, "+") + 1},${count(part, "+")} +${count(head, "-") + 1},${count(part, "-")} @@\n`;
    for (const o of part) out += o.kind + (o.line.endsWith("\n") ? o.line : `${o.line}\n\\ No newline at end of file\n`);
  }
  return out;
}

export function diffFiles(before: readonly SourceFile[], after: readonly SourceFile[]): string {
  const old = new Map(before.map((f) => [f.name, f.text]));
  return after.map((f) => unifiedDiff(f.name, old.get(f.name) ?? "", f.text)).join("");
}

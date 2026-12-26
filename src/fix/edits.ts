import type { Edit } from "../model.js";
import type { SourceFile } from "../load.js";

const after = (a: Edit, b: Edit): number => b.startRow - a.startRow || b.startCol - a.startCol;

export function overlaps(a: Edit, b: Edit): boolean {
  if (a.file !== b.file) return false;
  const [first, second] = after(a, b) > 0 ? [a, b] : [b, a];
  return first.endRow > second.startRow || (first.endRow === second.startRow && first.endCol > second.startCol);
}

/** Applies edits that are all given in positions of the original text. */
export function applyEdits(files: readonly SourceFile[], edits: readonly Edit[]): SourceFile[] {
  const byFile = Map.groupBy(edits, (e) => e.file);
  for (const name of byFile.keys()) {
    if (!files.some((f) => f.name === name)) throw new Error(`No file ${name}`);
  }
  return files.map((f) => {
    const mine = byFile.get(f.name);
    if (mine === undefined) return f;
    const starts = [0];
    for (let i = 0; i < f.text.length; i++) if (f.text[i] === "\n") starts.push(i + 1);
    const offset = (row: number, col: number): number => {
      const start = starts[row - 1];
      if (start === undefined) throw new Error(`${f.name} has no line ${row}`);
      return start + col - 1;
    };
    let text = f.text;
    for (const e of [...mine].sort(after)) {
      text = text.slice(0, offset(e.startRow, e.startCol)) + e.text + text.slice(offset(e.endRow, e.endCol));
    }
    return { name: f.name, text };
  });
}

import type { PatchResult } from "../fix/gate.js";
import type { TestRun } from "../fix/harness.js";
import type { SourceFile } from "../load.js";
import type { AnalysisResult, Effect, Finding } from "../model.js";

export const TOOL = { name: "s4r", version: "0.1.0" } as const;

export interface ReportInput {
  /** The name shown in headings: the folder, without the path to it. */
  title: string;
  /** Put in front of file names, so that they fit the repository. Empty or ending with a slash. */
  prefix: string;
  files: readonly SourceFile[];
  result: AnalysisResult;
  /** Fingerprints from a baseline. */
  known: ReadonlySet<string>;
  patches?: readonly PatchResult[];
  testsBefore?: TestRun;
  testsAfter?: TestRun;
  world?: string;
  note?: string;
}

/** The question behind the grouping: would anybody notice? */
export const BANDS = [
  { id: "silent", effects: ["wrong-result", "no-effect"], label: "silent", explain: "runs without an error and is wrong" },
  { id: "loud", effects: ["fails"], label: "fails", explain: "stops with an error, so somebody notices" },
  { id: "look", effects: ["changed", "check"], label: "needs a look", explain: "depends on more than the source" },
  { id: "works", effects: ["slower", "cleanup"], label: "works", explain: "can stay as it is" },
] as const satisfies readonly { id: string; effects: readonly Effect[]; label: string; explain: string }[];

export type BandId = (typeof BANDS)[number]["id"];

export const bandOf = (effect: Effect): BandId => BANDS.find((b) => (b.effects as readonly Effect[]).includes(effect))!.id;

export const bandCounts = (findings: readonly Finding[]): Record<BandId, number> => {
  const out: Record<BandId, number> = { silent: 0, loud: 0, look: 0, works: 0 };
  for (const f of findings) out[bandOf(f.effect)] += 1;
  return out;
};

export const plural = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/**
 * Source text and file names come from outside. Control characters could move
 * the cursor or hide text in a terminal, and bidirectional marks could turn a
 * line around, so they are shown by their number.
 */
export const plain = (s: string): string =>
  // eslint-disable-next-line no-control-regex
  s.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, (c) => `<U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}>`);

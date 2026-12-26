import type * as abaplint from "@abaplint/core";
import { rangeOfToken, type StatementNode, type Token } from "../abap/nodes.js";
import type { ObjectModel, Procedure } from "../abap/scope.js";
import type { Effect, Effort, Fix, Range, RelatedLocation, Severity } from "../model.js";
import type { SourceId } from "../sources.js";

export interface Context {
  model: ObjectModel;
  registry: abaplint.IRegistry;
}

export interface RawFinding {
  file: string;
  effect: Effect;
  /** If it is not the one that goes with the effect. */
  severity?: Severity;
  effort: Effort;
  range: Range;
  /** The statement the finding belongs to; without one, the range itself. */
  at?: StatementNode;
  message: string;
  advice: string;
  subjects: string[];
  related?: RelatedLocation[];
  fix?: Fix;
  noFix?: string;
}

export interface Rule {
  id: string;
  title: string;
  /** What happens and why, for the report and the documentation. */
  about: string;
  /** What looks alike and is left alone. */
  leavesAlone: string;
  /** What a patch does, if there is one. */
  patch?: string;
  sources: readonly SourceId[];
  check(ctx: Context): RawFinding[];
}

/** Calls back for every statement of an object, together with the procedure it stands in. */
export function eachStatement(ctx: Context, visit: (st: StatementNode, p: Procedure) => RawFinding | undefined): RawFinding[] {
  const out: RawFinding[] = [];
  for (const p of ctx.model.procedures) {
    for (const st of p.statements) {
      const found = visit(st, p);
      if (found !== undefined) out.push(found);
    }
  }
  return out;
}

export const at = (p: Procedure, st: StatementNode, token: Token): Pick<RawFinding, "file" | "range" | "at"> => ({
  file: p.file.getFilename(),
  range: rangeOfToken(token),
  at: st,
});

export const list = (names: Iterable<string>): string => {
  const unique = [...new Set(names)];
  return unique.length < 2 ? unique.join("") : `${unique.slice(0, -1).join(", ")} and ${unique.at(-1)!}`;
};

/** `konv` becomes `v_konv` and `KONV` becomes `V_KONV`. */
export const inCaseOf = (original: string, text: string): string =>
  original === original.toUpperCase() && original !== original.toLowerCase() ? text.toUpperCase() : text.toLowerCase();

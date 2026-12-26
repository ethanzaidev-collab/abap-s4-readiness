/** What happens to the code on SAP S/4HANA. The order is the order of the reports. */
export const EFFECTS = ["wrong-result", "no-effect", "fails", "changed", "check", "slower", "cleanup"] as const;
export type Effect = (typeof EFFECTS)[number];

export const SEVERITIES = ["error", "warning", "info"] as const;
export type Severity = (typeof SEVERITIES)[number];

/** Rough size of the change, for sorting a backlog. It is a judgement per rule and not a measurement. */
export const EFFORTS = ["small", "medium", "large"] as const;
export type Effort = (typeof EFFORTS)[number];

export const SEVERITY_OF_EFFECT: Readonly<Record<Effect, Severity>> = {
  "wrong-result": "error",
  "no-effect": "error",
  fails: "error",
  changed: "warning",
  check: "warning",
  slower: "info",
  cleanup: "info",
};

/** One line per effect, used by every report so that they say the same thing. */
export const EFFECT_TEXT: Readonly<Record<Effect, { label: string; explain: string }>> = {
  "wrong-result": { label: "Wrong result", explain: "Runs without an error and works with missing, stale or cut data." },
  "no-effect": { label: "Write is lost", explain: "The write runs without an error and nothing in the application sees it." },
  fails: { label: "Fails", explain: "Does not pass the syntax check, or ends in an error at run time." },
  changed: { label: "Replaced", explain: "SAP has replaced it or says not to use it any more. What happens is no longer the same." },
  check: { label: "Needs a look", explain: "Cannot be decided from the source." },
  slower: { label: "Works, slower", explain: "Same result, more work for the database." },
  cleanup: { label: "Clean up", explain: "No influence on the result." },
};

/** Rows and columns count from 1; the end is exclusive. */
export interface Range {
  startRow: number;
  startCol: number;
  endRow: number;
  endCol: number;
}

export interface Edit extends Range {
  file: string;
  text: string;
}

export interface Fix {
  title: string;
  edits: Edit[];
}

export interface RelatedLocation extends Range {
  file: string;
  message: string;
}

export interface Finding {
  rule: string;
  effect: Effect;
  severity: Severity;
  effort: Effort;
  objectType: string;
  objectName: string;
  file: string;
  /** The word the finding is about, for example the table name. */
  range: Range;
  /** The whole statement. */
  statement: Range;
  message: string;
  advice: string;
  /** Tables, fields or transactions the finding names, in upper case. */
  subjects: string[];
  related: RelatedLocation[];
  fix?: Fix;
  /** Why there is no mechanical fix, where a reader might expect one. */
  noFix?: string;
  /** Stays the same when code above the statement moves. */
  fingerprint: string;
}

export interface Suppressed {
  finding: Finding;
  reason: string;
}

/** Something the checker could not read. Silence about these would look like a clean result. */
export interface Unread {
  file: string;
  row: number;
  text: string;
}

export interface AnalysisResult {
  findings: Finding[];
  suppressed: Suppressed[];
  unread: Unread[];
  /** Comments that try to suppress something and do not follow the format. */
  badSuppressions: Unread[];
  objects: number;
  files: number;
  statements: number;
}

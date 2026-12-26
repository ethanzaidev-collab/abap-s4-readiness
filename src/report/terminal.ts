import { EFFECT_TEXT, type Finding } from "../model.js";
import { BANDS, bandCounts, bandOf, plain, plural, type ReportInput } from "./common.js";

const CODES = { bold: 1, dim: 2, red: 31, green: 32, yellow: 33 } as const;

export function terminal(input: ReportInput, color: boolean, all = true): string {
  const paint = (text: string, ...styles: (keyof typeof CODES)[]): string =>
    color ? `${styles.map((s) => `\u001b[${CODES[s]}m`).join("")}${text}\u001b[0m` : text;
  const out: string[] = [];
  const { result } = input;
  const fresh = result.findings.filter((f) => !input.known.has(f.fingerprint));
  const listed = all ? fresh : [];

  const byFile = Map.groupBy(listed, (f) => f.file);
  for (const [file, findings] of byFile) {
    out.push(paint(plain(input.prefix + file), "bold"));
    for (const f of findings) out.push(...finding(f, input, paint));
    out.push("");
  }

  const counts = bandCounts(fresh);
  const baseline = input.known.size > 0 ? ` that ${fresh.length === 1 ? "is" : "are"} not in the baseline` : "";
  out.push(`${plural(result.objects, "object")}, ${plural(result.statements, "statement")} read. ${paint(plural(fresh.length, "finding"), "bold")}${baseline}.`);
  if (fresh.length > 0) {
    const width = String(Math.max(...Object.values(counts))).length;
    for (const b of BANDS) {
      if (counts[b.id] === 0) continue;
      const line = `  ${String(counts[b.id]).padStart(width)} ${b.label.padEnd(13)} ${b.explain}`;
      out.push(b.id === "silent" ? paint(line, "red") : line);
    }
    const patches = fresh.filter((f) => f.fix !== undefined).length;
    if (patches > 0 && input.patches === undefined) out.push(`  A patch can be made for ${patches}. Try: s4r fix`);
  }
  if (input.known.size > 0) out.push(`${plural(result.findings.length - fresh.length, "known finding")} from the baseline not shown.`);
  if (result.suppressed.length > 0) out.push(`${plural(result.suppressed.length, "finding")} suppressed in the source, each with a reason.`);
  for (const b of result.badSuppressions) out.push(paint(`${plain(input.prefix + b.file)}:${b.row} s4r:ignore is not valid. ${b.text}`, "yellow"));
  if (result.unread.length > 0) {
    out.push(paint(`${plural(result.unread.length, "statement")} could not be read and ${result.unread.length === 1 ? "was" : "were"} not checked:`, "yellow"));
    for (const u of result.unread.slice(0, 10)) out.push(`  ${plain(input.prefix + u.file)}:${u.row} ${plain(u.text)}`);
    if (result.unread.length > 10) out.push(`  and ${result.unread.length - 10} more`);
  }
  return `${out.join("\n")}\n`;
}

type Paint = (text: string, ...styles: (keyof typeof CODES)[]) => string;

function finding(f: Finding, input: ReportInput, paint: Paint): string[] {
  const band = bandOf(f.effect);
  const label = EFFECT_TEXT[f.effect].label;
  const out = [
    `  ${String(f.range.startRow).padStart(4)}  ${band === "silent" ? paint(label, "red", "bold") : paint(label, "bold")}  ${plain(f.message)}  ${paint(f.rule, "dim")}`,
  ];
  const patch = input.patches?.find((p) => p.finding.fingerprint === f.fingerprint);
  if (patch !== undefined) {
    const failed = patch.checks.find((c) => !c.ok);
    const verdict = paint(patch.verdict, patch.verdict === "accepted" ? "green" : patch.verdict === "rejected" ? "red" : "yellow");
    out.push(`        Patch ${verdict}: ${plain(patch.title)}.${failed === undefined ? "" : ` ${plain(failed.detail)}`}`);
  } else {
    out.push(`        ${paint(plain(f.fix === undefined ? f.advice : `${f.advice} A patch can be made.`), "dim")}`);
  }
  return out;
}

import { createHash } from "node:crypto";
import type { PatchResult } from "../fix/gate.js";
import { EFFECT_TEXT, type Effect, type Finding, type Range } from "../model.js";
import { RULE_BY_ID } from "../rules/index.js";
import { OPENED, SOURCES } from "../sources.js";
import { BANDS, bandCounts, bandOf, plain, plural, TOOL, type BandId, type ReportInput } from "./common.js";

/** Everything that did not come from this file goes through here. */
export const esc = (s: string): string =>
  plain(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** What the person at the screen gets to see. For the silent ones that is the whole point. */
const SYSTEM_SAYS: Record<Effect, string> = {
  "wrong-result": "nothing",
  "no-effect": "nothing",
  fails: "a syntax or runtime error",
  changed: "perhaps something, perhaps not",
  check: "depends on the statement",
  slower: "nothing, and the result is right",
  cleanup: "nothing, and the result is right",
};

const EFFORT_TEXT = { small: "small, one place", medium: "medium, a change in the program", large: "large, a decision about the process" } as const;

const STYLE = `
:root{--paper:#fff;--wash:#eef1f4;--ink:#17212b;--soft:#51606e;--rule:#cfd6dc;--silent:#b0174b;--silent-wash:#fbeaf0;--loud:#17212b;--look:#74818d;--works:#b9c2ca;--add:#e2f3e6;--del:#fbe6e3;--ok:#1c6b3a;color-scheme:light}
@media (prefers-color-scheme:dark){:root{--paper:#121920;--wash:#1b242d;--ink:#e6ebef;--soft:#a3b0bb;--rule:#34414d;--silent:#ff7fa3;--silent-wash:#3a1b28;--loud:#e6ebef;--look:#8b99a5;--works:#4c5a66;--add:#16341f;--del:#40201d;--ok:#79c993;color-scheme:dark}}
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.5 "Avenir Next","Segoe UI","Adwaita Sans",Inter,"Helvetica Neue",Arial,sans-serif}
a{color:inherit;text-decoration-color:var(--soft);text-underline-offset:3px}a:hover{text-decoration-thickness:2px}
:focus-visible{outline:3px solid var(--silent);outline-offset:2px}
.page{max-width:1180px;margin:0 auto;padding:44px 28px 80px}
h1{font-size:17px;font-weight:600;margin:0 0 18px;color:var(--soft)}
.verdict{font-size:clamp(26px,3.6vw,40px);line-height:1.18;font-weight:600;letter-spacing:-.015em;margin:0 0 28px;max-width:21em;text-wrap:balance}
.bar{display:flex;gap:2px;height:20px;margin:0 0 14px}
.bar span{min-width:4px}
.silent-bg{background:var(--silent)}.loud-bg{background:var(--loud)}.look-bg{background:var(--look)}.works-bg{background:var(--works)}
.bands{display:grid;grid-template-columns:repeat(4,1fr);gap:20px;margin:0;padding:0;list-style:none}
.bands button{font:inherit;color:inherit;text-align:left;background:none;border:0;padding:0;cursor:pointer;width:100%}
.bands button:hover small{text-decoration:underline;text-underline-offset:3px}
.bands button[aria-pressed=false]{opacity:.6}.bands button[aria-pressed=false] i{background:none}
.bands b{font-size:22px;font-weight:600;font-variant-numeric:tabular-nums}.bands .silent b{color:var(--silent)}
.bands i{display:inline-block;width:13px;height:13px;margin-right:9px;border:2px solid}
.bands .silent i{border-color:var(--silent)}.bands .loud i{border-color:var(--loud)}.bands .look i{border-color:var(--look)}.bands .works i{border-color:var(--works)}
.bands small{display:block;font-size:14px;color:var(--soft)}
.bands .none{opacity:.55}
.gate{margin:36px 0 0;padding:18px 0 0;border-top:1px solid var(--rule);display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:12px 40px}
.gate p{margin:0;max-width:62ch}.gate .figures{font-size:19px;font-weight:600}
.tools{display:flex;flex-wrap:wrap;gap:12px 24px;align-items:center;margin:40px 0 0;padding:14px 0;border-block:1px solid var(--rule);position:sticky;top:0;background:var(--paper);z-index:1}
.tools input[type=search]{font:inherit;color:inherit;background:var(--paper);border:1px solid var(--look);padding:7px 10px;width:min(320px,100%)}
.tools label{display:flex;gap:8px;align-items:center}
.tools output{margin-left:auto;color:var(--soft)}
.object{margin:44px 0 0}
.object h2{font-size:22px;font-weight:600;margin:0;overflow-wrap:anywhere}
.object h2+p{margin:2px 0 14px;color:var(--soft);font-size:15px}
.finding{margin:0 0 22px;background:var(--wash)}
pre{margin:0;font:14px/1.6 ui-monospace,"SF Mono","Cascadia Mono","Adwaita Mono","DejaVu Sans Mono",Menlo,Consolas,monospace;overflow-x:auto;tab-size:2}
.code{padding:12px 0 10px}
.code div{white-space:pre;width:max-content;min-width:100%;padding-right:18px}
.code .n{display:inline-block;width:56px;padding-right:16px;text-align:right;color:var(--soft);user-select:none}
.code .hit{font-weight:700;text-decoration:underline 2px;text-underline-offset:4px}
.silent .hit{color:var(--silent)}
.note{padding:0 18px 14px 56px}
.note>p,.note h3{max-width:46em}
.note h3{font-size:17px;font-weight:600;margin:2px 0 6px}
.note p{margin:0 0 6px}
.says{color:var(--soft)}.silent .says{color:var(--silent)}
.silent .says b{font-weight:700}
.patch{margin:12px 0 0}
.patch summary,.why summary{cursor:pointer;font-weight:600}
.sides{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:8px 28px;align-items:start;margin:8px 0 0}
.patch pre{background:var(--paper);padding:10px 0}
.patch pre div{white-space:pre;width:max-content;min-width:100%;padding:0 14px}
.add{background:var(--add)}.del{background:var(--del)}
.accepted{color:var(--ok)}
.checks{margin:2px 0 0;padding:0;list-style:none;display:grid;grid-template-columns:max-content 1fr;gap:3px 14px;font-size:15px}
.checks li{display:contents}
.checks .bad{color:var(--silent);font-weight:600}
.why{margin:10px 0 0}
.why p{margin:8px 0;max-width:70ch}
.why ul{margin:6px 0 0;padding-left:20px}
.aside{margin:48px 0 0;padding-top:16px;border-top:1px solid var(--rule)}
.aside h2{font-size:19px;margin:0 0 8px}
.aside li{margin:4px 0;overflow-wrap:anywhere}
footer{margin:56px 0 0;color:var(--soft);font-size:15px;max-width:76ch}
.empty{padding:40px 0;font-size:19px}
[hidden]{display:none!important}
@media (max-width:760px){.page{padding:28px 18px 60px}.bands{grid-template-columns:1fr 1fr}.gate,.sides{grid-template-columns:1fr}.note{padding-left:18px}.code .n{width:44px;padding-right:12px}.tools{position:static}}
@media print{.tools{display:none}.finding{break-inside:avoid}}
`;

const SCRIPT = `
const all=[...document.querySelectorAll('.finding')],bands=[...document.querySelectorAll('.bands button')],q=document.querySelector('#q'),only=document.querySelector('#only'),out=document.querySelector('.tools output'),none=document.querySelector('#nothing');
function show(){const on=bands.filter(b=>b.getAttribute('aria-pressed')==='true').map(b=>b.dataset.band),text=q.value.trim().toLowerCase();let n=0;
for(const f of all){const ok=on.includes(f.dataset.band)&&(!only||!only.checked||f.dataset.patch==='1')&&(text===''||f.dataset.text.includes(text));f.hidden=!ok;if(ok)n++}
for(const o of document.querySelectorAll('.object'))o.hidden=!o.querySelector('.finding:not([hidden])');
out.textContent=n===all.length?n+' shown':n+' of '+all.length+' shown';none.hidden=n>0}
for(const b of bands)b.addEventListener('click',()=>{b.setAttribute('aria-pressed',String(b.getAttribute('aria-pressed')!=='true'));show()});
q.addEventListener('input',show);if(only)only.addEventListener('change',show);show();
`;

const hash = (text: string): string => `'sha256-${createHash("sha256").update(text).digest("base64")}'`;

export function html(input: ReportInput): string {
  const { result } = input;
  const fresh = result.findings.filter((f) => !input.known.has(f.fingerprint));
  const counts = bandCounts(fresh);
  const texts = new Map(input.files.map((f) => [f.name, f.text.split("\n")]));
  const byObject = Map.groupBy(fresh, (f) => `${f.objectType} ${f.objectName}`);
  const style = `${STYLE}${BANDS.map((b) => `.bar .${b.id}-bg{flex:${counts[b.id]}}`).join("\n")}\n`;
  const csp = `default-src 'none'; style-src ${hash(style)}; script-src ${hash(SCRIPT)}; base-uri 'none'; form-action 'none'`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>S/4HANA check of ${esc(input.title)}</title>
<style>${style}</style>
</head>
<body>
<main class="page">
<h1>S/4HANA check of ${esc(input.title)}: ${plural(result.objects, "object")}, ${plural(result.statements, "statement")}</h1>
<p class="verdict">${verdict(fresh.length, counts, input.known.size > 0)}</p>
${fresh.length === 0 ? "" : bar(counts, fresh.length)}
${gate(input)}
${fresh.length === 0 ? "" : tools(input)}
${[...byObject].map(([name, list]) => object(name, list, input, texts)).join("\n")}
<p class="empty" id="nothing" hidden>No finding fits. Turn a group on again, or clear the search.</p>
${asides(input)}
<footer>
<p>Made by ${TOOL.name} ${TOOL.version}, which reads source code and never connects to an SAP system. It does not replace the ABAP Test Cockpit with the SAP S/4HANA readiness checks, or the Custom Code Migration app. The pages the rules rest on were opened on ${OPENED}.</p>
</footer>
</main>
<script>${SCRIPT}</script>
</body>
</html>
`;
}

function verdict(total: number, c: Record<BandId, number>, baseline: boolean): string {
  if (total === 0) return baseline ? "Nothing new since the baseline." : "Nothing found that one of the rules knows.";
  const start = `${plural(total, baseline ? "new finding" : "finding")}.`;
  if (c.silent === 0) return `${start} None of them would go wrong without a message.`;
  return `${start} ${c.silent === total ? "All" : c.silent.toLocaleString("en-US")} of them ${c.silent === 1 ? "goes" : "go"} wrong without an error message.`;
}

function bar(c: Record<BandId, number>, total: number): string {
  const text = BANDS.filter((b) => c[b.id] > 0).map((b) => `${c[b.id]} ${b.label}`).join(", ");
  return `<div class="bar" role="img" aria-label="${esc(text)}">${BANDS.filter((b) => c[b.id] > 0)
    .map((b) => `<span class="${b.id}-bg" title="${c[b.id]} of ${total}: ${b.explain}"></span>`)
    .join("")}</div>
<ul class="bands">${BANDS.map(
    (b) => `<li><button type="button" class="${b.id}${c[b.id] === 0 ? " none" : ""}" data-band="${b.id}" aria-pressed="true" title="Show or hide these findings"><i class="${b.id}-bg"></i><b>${c[b.id]}</b> ${b.label}<small>${b.explain}</small></button></li>`,
  ).join("")}</ul>`;
}

function gate(input: ReportInput): string {
  if (input.patches === undefined) return "";
  const n = (v: PatchResult["verdict"]): number => input.patches!.filter((p) => p.verdict === v).length;
  const rest = [n("unproven") > 0 ? `${n("unproven")} not proven by a test` : "", n("rejected") > 0 ? `${n("rejected")} rejected` : ""].filter((x) => x !== "").join(", ");
  const before = input.testsBefore;
  const after = input.testsAfter;
  const size = (t: NonNullable<ReportInput["testsBefore"]>): number => t.passed.length + t.failed.length;
  const tests =
    before?.complete === true && after?.complete === true
      ? `<p><span class="figures">${before.passed.length} of ${size(before)} unit tests green before, ${after.passed.length} of ${size(after)} after the patches.</span><br>Run in Node, in the world "${esc(input.world ?? "")}", which models documented behaviour. No SAP system was involved.</p>`
      : `<p>${esc(input.note ?? "No unit test was run.")}</p>`;
  return `<section class="gate" aria-label="Patches"><p><span class="figures">${plural(n("accepted"), "patch", "patches")} accepted${rest === "" ? "" : `, ${rest}`}.</span><br>Accepted means: the code still parses, the finding is gone, nothing new is reported, no test turned red, and a green test runs the changed statement.</p>${tests}</section>`;
}

const tools = (input: ReportInput): string => `<div class="tools">
<label for="q">Search <input type="search" id="q" placeholder="table, object or rule"></label>
${input.result.findings.some((f) => f.fix !== undefined) ? `<label><input type="checkbox" id="only"> Only with a patch</label>` : ""}
<output aria-live="polite"></output></div>`;

function object(name: string, list: Finding[], input: ReportInput, texts: Map<string, string[]>): string {
  const files = [...new Set(list.map((f) => f.file))];
  return `<section class="object"><h2>${esc(name.replace(/^\S+ /, ""))}</h2><p>${esc(files.map((f) => input.prefix + f).join(", "))}</p>
${list.map((f) => finding(f, input, texts)).join("\n")}</section>`;
}

const TYPE_LIMIT = 14;

function finding(f: Finding, input: ReportInput, texts: Map<string, string[]>): string {
  const rule = RULE_BY_ID.get(f.rule)!;
  const band = bandOf(f.effect);
  const patch = input.patches?.find((p) => p.finding.fingerprint === f.fingerprint);
  const search = [f.rule, f.file, f.objectName, f.message, ...f.subjects].join(" ").toLowerCase();
  return `<article class="finding ${band}" data-band="${band}" data-patch="${f.fix === undefined ? 0 : 1}" data-text="${esc(search)}">
${code(texts.get(f.file) ?? [], f.statement, f.range)}
<div class="note"><h3>${esc(f.message)}</h3>
<p class="says">${EFFECT_TEXT[f.effect].label}. The system reports <b>${SYSTEM_SAYS[f.effect]}</b>.</p>
<p>${esc(f.advice)}</p>
${patchBlock(f, patch)}
<details class="why"><summary>Why, and where SAP says so</summary><p>${esc(rule.about)}</p><p>Size of the change: ${EFFORT_TEXT[f.effort]}. Rule <code>${f.rule}</code>.</p>
<ul>${rule.sources.map((s) => `<li><a href="${esc(SOURCES[s].url)}" rel="noreferrer">${esc(SOURCES[s].title)}</a></li>`).join("")}</ul></details>
</div></article>`;
}

function code(lines: string[], statement: Range, hit: Range): string {
  const from = statement.startRow;
  const to = Math.min(statement.endRow, from + TYPE_LIMIT - 1);
  const rows: string[] = [];
  for (let row = from; row <= to; row++) {
    const line = (lines[row - 1] ?? "").replace(/\r$/, "");
    const text =
      row === hit.startRow && hit.endRow === hit.startRow
        ? `${esc(line.slice(0, hit.startCol - 1))}<span class="hit">${esc(line.slice(hit.startCol - 1, hit.endCol - 1))}</span>${esc(line.slice(hit.endCol - 1))}`
        : esc(line);
    rows.push(`<div><span class="n">${row}</span>${text}</div>`);
  }
  if (to < statement.endRow) rows.push(`<div><span class="n"></span>${plural(statement.endRow - to, "more line")}</div>`);
  return `<pre class="code" tabindex="0" aria-label="Source, from line ${from}">${rows.join("")}</pre>`;
}

function patchBlock(f: Finding, patch: PatchResult | undefined): string {
  if (patch === undefined) {
    if (f.fix !== undefined) return `<p>A patch can be made: ${esc(f.fix.title)}. It has not been tested.</p>`;
    return f.noFix === undefined || bandOf(f.effect) === "works" ? "" : `<p>No automatic patch. ${esc(f.noFix)}</p>`;
  }
  const diff = excerpt(patch.diff)
    .map((l) => `<div${l.startsWith("+") ? ' class="add"' : l.startsWith("-") ? ' class="del"' : ""}>${esc(l)}</div>`)
    .join("");
  const needed = patch.neededBy.length === 0 ? "" : `<li><span>needed</span><span>Without it, ${plural(patch.neededBy.length, "test")} would be red: ${esc(patch.neededBy.map((t) => t.replace(/^.*->/, "")).join(", "))}.</span></li>`;
  const say = { accepted: "Patch accepted", unproven: "Patch not proven", rejected: "Patch rejected" }[patch.verdict];
  return `<details class="patch"${patch.verdict === "accepted" ? " open" : ""}><summary><span class="${patch.verdict}">${say}.</span> ${esc(patch.title)}.</summary><div class="sides"><pre tabindex="0" aria-label="Patch">${diff}</pre>
<ul class="checks">${patch.checks.map((c) => `<li><span${c.ok ? "" : ' class="bad"'}>${c.name}</span><span>${esc(c.detail)}</span></li>`).join("")}${needed}</ul></div></details>`;
}

/** The changed lines with one line around them. The file written with --patch has the usual three. */
function excerpt(diff: string): string[] {
  const lines = diff.split("\n").slice(2, -1).filter((l) => !l.startsWith("@@"));
  const changed = (i: number): boolean => /^[+-]/.test(lines[i] ?? " ");
  return lines.filter((l, i) => changed(i) || ((changed(i - 1) || changed(i + 1)) && l.trim() !== ""));
}

function asides(input: ReportInput): string {
  const { result } = input;
  const out: string[] = [];
  if (result.unread.length > 0) {
    out.push(`<section class="aside"><h2>${plural(result.unread.length, "statement")} not checked</h2><p>The parser did not understand them, so no rule has seen them.</p><ul>${result.unread
      .slice(0, 50)
      .map((u) => `<li>${esc(input.prefix + u.file)}, line ${u.row}: <code>${esc(u.text)}</code></li>`)
      .join("")}</ul></section>`);
  }
  if (result.suppressed.length > 0) {
    out.push(`<section class="aside"><h2>${plural(result.suppressed.length, "finding")} suppressed in the source</h2><ul>${result.suppressed
      .map((s) => `<li>${esc(input.prefix + s.finding.file)}, line ${s.finding.range.startRow}, ${s.finding.rule}: ${esc(s.reason)}</li>`)
      .join("")}</ul></section>`);
  }
  if (input.known.size > 0) {
    const known = result.findings.filter((f) => input.known.has(f.fingerprint)).length;
    out.push(`<section class="aside"><h2>${plural(known, "known finding")} left out</h2><p>They are in the baseline.</p></section>`);
  }
  return out.join("\n");
}

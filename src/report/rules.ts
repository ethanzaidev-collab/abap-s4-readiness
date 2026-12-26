import { EFFECT_TEXT } from "../model.js";
import { RULES } from "../rules/index.js";
import { OPENED, SOURCES } from "../sources.js";

export function rulesText(): string {
  const width = Math.max(...RULES.map((r) => r.id.length));
  return `${RULES.map((r) => `${r.id.padEnd(width)}  ${r.title}${r.patch === undefined ? "" : " [patch]"}`).join("\n")}\n`;
}

/** docs/rules.md. A test makes sure that the file and the code agree. */
export function rulesMarkdown(): string {
  const effects = Object.entries(EFFECT_TEXT).map(([id, t]) => `| \`${id}\` | ${t.label} | ${t.explain} |`);
  const rules = RULES.map(
    (r) => `## ${r.id}

**${r.title}.** ${r.about}

*Left alone:* ${r.leavesAlone}

${r.patch === undefined ? "*Patch:* none, a person has to decide." : `*Patch:* ${r.patch}`}

${r.sources.map((s) => `- ${SOURCES[s].kind}: [${SOURCES[s].title}](${SOURCES[s].url})`).join("\n")}
`,
  );
  return `# Rules

Made from the code with \`s4r rules --markdown\`. Every page under a rule was opened on ${OPENED}. SAP Notes are behind a login and were not read; where a source names a note, look it up there before you act on a finding.

| Effect | In reports | Meaning |
|---|---|---|
${effects.join("\n")}

${rules.join("\n")}`;
}

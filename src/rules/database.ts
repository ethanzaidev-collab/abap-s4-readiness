import * as abaplint from "@abaplint/core";
import { all, E, fromMacro, is, literal, rangeOfToken, S, textOf, upper, words, type StatementNode, type Token } from "../abap/nodes.js";
import { resolve } from "../abap/scope.js";
import { accessesOf } from "../abap/sql.js";
import { MOVED, tableFact } from "../catalog.js";
import type { Edit, Range } from "../model.js";
import { at, eachStatement, list, type Context, type RawFinding, type Rule } from "./rule.js";

const moved = (name: string): boolean => {
  const group = tableFact(name)?.group;
  return group !== undefined && MOVED.includes(group);
};

/** Names of moved tables in the text of a native statement. `:mseg` is a host variable and not a table. */
export function movedIn(sql: string): string[] {
  const names = sql.toUpperCase().match(/(?<![:\w])[A-Z][A-Z0-9_]*/g) ?? [];
  return [...new Set(names.filter(moved))];
}

const ADBC = /^CL_SQL_(STATEMENT|PREPARED_STATEMENT|CONNECTION)$/;

function adbcToken(st: StatementNode, className: (variable: string) => string | undefined): Token | undefined {
  const tokens = st.getTokens();
  const text = upper(st);
  for (const [i, t] of tokens.entries()) {
    if (!ADBC.test(t.getStr().toUpperCase())) continue;
    const before = tokens[i - 1]?.getStr().toUpperCase();
    const after = tokens[i + 1]?.getStr();
    if (before === "NEW" || after === "=>" || (before === "TYPE" && text.startsWith("CREATE OBJECT "))) return t;
  }
  const created = is(st, S.CreateObject) ? /^CREATE OBJECT (\w+)/.exec(text)?.[1] : undefined;
  return created !== undefined && ADBC.test(className(created) ?? "") ? tokens[2] : undefined;
}

export const nativeSql: Rule = {
  id: "native-sql",
  title: "Native SQL goes past everything ABAP SQL does for you",
  about:
    "Native SQL, whether between EXEC SQL and ENDEXEC or through the ADBC classes, was written for one database and has to be checked against SAP HANA. It also bypasses the redirection of moved tables: a native read of MSEG runs on the old table and finds nothing new.",
  leavesAlone: "ABAP SQL.",
  sources: ["hanaChecks", "nativeSql", "replacement"],
  check: (ctx) => {
    const out: RawFinding[] = [];
    for (const p of ctx.model.procedures) {
      for (const [i, st] of p.statements.entries()) {
        let token: Token | undefined;
        let sql = "";
        if (is(st, S.ExecSQL)) {
          token = st.getFirstToken();
          for (const next of p.statements.slice(i + 1)) {
            if (is(next, S.EndExec)) break;
            sql += ` ${next.concatTokens()}`;
          }
        } else {
          token = adbcToken(st, (v) => {
            const shape = p.scope.variable(v)?.shape;
            const known = shape === undefined ? undefined : resolve(shape, p.scope);
            return known?.kind === "object" ? known.className : undefined;
          });
          sql = st.getTokens().map((t) => literal(t.getStr()) ?? "").join(" ");
        }
        if (token === undefined) continue;
        const tables = movedIn(sql);
        out.push({
          ...at(p, st, token),
          effect: tables.length > 0 ? "wrong-result" : "check",
          effort: "medium",
          message:
            tables.length > 0
              ? `Native SQL on ${list(tables)}. It is not redirected and sees the old table only.`
              : "Native SQL. Whether it runs on SAP HANA and means the same there has to be checked.",
          advice: "Use ABAP SQL where it can express the statement. Otherwise test it on SAP HANA.",
          subjects: tables,
          noFix: "Native SQL is not parsed.",
        });
      }
    }
    return out;
  },
};

function wholeWord(text: string, word: string): Range | undefined {
  for (const [i, line] of text.split("\n").entries()) {
    const m = new RegExp(`(?<![\\w.])${word}(?!\\w)`, "i").exec(line.replace(/\/\/.*$|--.*$/, ""));
    if (m !== null) return { startRow: i + 1, startCol: m.index + 1, endRow: i + 1, endCol: m.index + 1 + word.length };
  }
  return undefined;
}

const START: Range = { startRow: 1, startCol: 1, endRow: 1, endCol: 1 };

function viewFinding(file: string, what: string, tables: string[], range: Range): RawFinding {
  return {
    file,
    range,
    effect: "wrong-result",
    effort: "medium",
    message: `${what} reads ${list(tables)} on the database, where nothing is redirected. Rows created on SAP S/4HANA are missing.`,
    advice: `Build the view on the table that holds the data now (${list(tables.map((t) => tableFact(t)!.now))}) or on a view SAP delivers for it.`,
    subjects: tables,
    noFix: "Field names and keys of the new source differ.",
  };
}

export const viewNotRedirected: Rule = {
  id: "view-not-redirected",
  title: "Own views and database procedures on moved tables",
  about:
    "The redirection to the new data works in ABAP SQL only. A CDS view, a DDIC database view or an AMDP method is executed by the database, reads the old table, and returns nothing for new documents. The syntax check does not object.",
  leavesAlone: "Projection and maintenance views, which are read through ABAP SQL, and associations that a view only offers.",
  sources: ["replacement", "inventoryViews"],
  check: (ctx: Context) => {
    const object = ctx.model.object;
    if (object instanceof abaplint.Objects.DataDefinition) {
      const file = object.findSourceFile();
      const sources = object.getParsedData()?.sources ?? [];
      const tables = [...new Set(sources.map((s) => s.name.toUpperCase()).filter(moved))];
      if (file === undefined || tables.length === 0) return [];
      return [viewFinding(file.getFilename(), "The CDS view", tables, wholeWord(file.getRaw(), tables[0]!) ?? START)];
    }
    if (object instanceof abaplint.Objects.View) {
      const file = object.getXMLFile();
      const raw = file?.getRaw() ?? "";
      if (file === undefined || !/<VIEWCLASS>D<\/VIEWCLASS>/.test(raw)) return [];
      const tables = [...new Set([...raw.matchAll(/<TABNAME>([^<]+)<\/TABNAME>/g)].map((m) => m[1]!.toUpperCase()).filter(moved))];
      return tables.length === 0 ? [] : [viewFinding(file.getFilename(), "The database view", tables, wholeWord(raw, tables[0]!) ?? START)];
    }
    return eachStatement(ctx, (st, p) => {
      if (!is(st, S.MethodImplementation)) return undefined;
      const text = words(st);
      const using = text.indexOf("USING");
      if (using < 0 || !upper(st).includes(" BY DATABASE ")) return undefined;
      const tables = text.slice(using + 1).map((w) => w.replace(/\.$/, "")).filter(moved);
      const token = st.getTokens().find((t) => t.getStr().toUpperCase() === tables[0]);
      if (token === undefined) return undefined;
      return { ...viewFinding(p.file.getFilename(), "The database procedure", tables, rangeOfToken(token)), at: st };
    });
  },
};

export const poolClusterContainer: Rule = {
  id: "pool-cluster-container",
  title: "Table pools and clusters no longer exist",
  about:
    "From SAP S/4HANA 1809 on there are no table pools and table clusters. Containers such as RFBLG, CDCLS or ATAB are gone, and so are the repository tables that describe them (DD06L and others). Code that names one gets a syntax error.",
  leavesAlone: "The logical tables, for example BSEG or CDPOS. They are transparent tables now and are read as before.",
  sources: ["poolTables"],
  check: (ctx) =>
    eachStatement(ctx, (st, p) => {
      const container = (name: string): boolean => tableFact(name)?.group === "container";
      const access = accessesOf(st, p.scope).find((a) => container(a.table));
      let token = access?.token;
      let name = access?.table;
      if (token === undefined) {
        for (const node of [...all(st, E.TypeName), ...(is(st, S.Tables) ? all(st, E.Field) : [])]) {
          const root = upper(node).split("-")[0] ?? "";
          if (!container(root)) continue;
          token = node.getFirstToken();
          name = root;
          break;
        }
      }
      if (token === undefined || name === undefined) return undefined;
      return {
        ...at(p, st, token),
        effect: "fails",
        effort: "medium",
        message: `Refers to ${name}, which no longer exists.`,
        advice: "Work with the logical table. For a type, use the fields of the logical table.",
        subjects: [name],
        noFix: "Which logical table is meant depends on the program.",
      };
    }),
};

export const databaseHints: Rule = {
  id: "database-hints",
  title: "Hints for another database do nothing",
  about: "A hint after %_HINTS is meant for the database named with it. On SAP HANA, hints for Oracle, DB2 and others are ignored.",
  leavesAlone: "Hints for HDB, that is SAP HANA.",
  patch: "Removes the hints for other databases and keeps those for HDB.",
  sources: ["hints", "hanaChecks"],
  check: (ctx) =>
    eachStatement(ctx, (st, p) => {
      const nodes = all(st, E.SQLHints);
      if (nodes.length === 0) return undefined;
      const tokens = st.getTokens();
      const file = p.file.getFilename();
      const names: string[] = [];
      const edits: Edit[] = [];
      let first: Token | undefined;
      for (const node of nodes) {
        const [head, ...rest] = node.getChildren();
        const pairs: { db: string; from: Token; to: Token }[] = [];
        for (let i = 0; i + 1 < rest.length; i += 2) {
          pairs.push({ db: rest[i]!.concatTokens().toUpperCase(), from: rest[i]!.getFirstToken(), to: rest[i + 1]!.getLastToken() });
        }
        const foreign = pairs.filter((x) => x.db !== "HDB");
        if (head === undefined || foreign.length === 0) continue;
        first ??= head.getFirstToken();
        names.push(...foreign.map((x) => x.db));
        const all = foreign.length === pairs.length;
        for (const x of all ? [{ from: head.getFirstToken(), to: pairs.at(-1)!.to }] : foreign) {
          const previous = tokens[tokens.indexOf(x.from) - 1];
          if (previous === undefined) continue;
          const start = rangeOfToken(x.from);
          const before = rangeOfToken(previous);
          const gap = { startRow: before.endRow, startCol: before.endCol, endRow: start.startRow, endCol: start.startCol };
          // The blanks in front go as well, but not a comment that stands there.
          const from = textOf(p.file, gap).trim() === "" ? gap : start;
          const { endRow, endCol } = rangeOfToken(x.to);
          edits.push({ file, startRow: from.startRow, startCol: from.startCol, endRow, endCol, text: "" });
        }
      }
      if (first === undefined) return undefined;
      return {
        ...at(p, st, first),
        effect: "cleanup",
        effort: "small",
        message: `Hint for ${list(names)}. SAP HANA ignores it.`,
        advice: "Remove it. Check whether the statement is still slow before adding anything for SAP HANA.",
        subjects: [...new Set(names)],
        ...(fromMacro(st) ? { noFix: "The statement comes from a macro. Change the macro." } : { fix: { title: `Remove the hint for ${list(names)}`, edits } }),
      };
    }),
};

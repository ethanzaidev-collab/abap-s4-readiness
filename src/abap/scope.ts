import * as abaplint from "@abaplint/core";
import { all, direct, directs, E, first, is, partText, S, upper, words } from "./nodes.js";
import type { AbapFile, ExpressionNode, StatementNode } from "./nodes.js";
import { readDeclaration, readType, type Shape } from "./shapes.js";
import { fieldsOf, sourcesOf, targetsOf } from "./sql.js";

export type Origin = "data" | "constant" | "parameter" | "tables" | "field-symbol" | "component" | "type" | "inline";

export interface Declaration {
  name: string;
  shape: Shape;
  value: string | undefined;
  origin: Origin;
  file: AbapFile;
  statement: StatementNode;
  /** The structure a component belongs to. */
  owner?: string;
  procedure: Procedure | undefined;
}

export class Scope {
  readonly variables = new Map<string, Declaration>();
  readonly types = new Map<string, Shape>();
  constructor(readonly parent?: Scope) {}

  variable(name: string): Declaration | undefined {
    return this.variables.get(name) ?? this.parent?.variable(name);
  }
  type(name: string): Shape | undefined {
    return this.types.get(name) ?? this.parent?.type(name);
  }
}

export interface Procedure {
  /** `METHOD price`, `FORM show`, or the part of a program outside of any of them. */
  label: string;
  file: AbapFile;
  scope: Scope;
  statements: StatementNode[];
}

export interface ObjectModel {
  object: abaplint.IObject;
  files: AbapFile[];
  procedures: Procedure[];
  declarations: Declaration[];
}

const KEYWORD = /^(CLASS-DATA|DATA|STATICS|TYPES|CONSTANTS|PARAMETERS?|FIELD-SYMBOLS)\s*:?\s+/i;
const OPEN = [S.DataBegin, S.TypeBegin, S.ConstantBegin, S.StaticBegin, S.ClassDataBegin];
const CLOSE = [S.DataEnd, S.TypeEnd, S.ConstantEnd, S.StaticEnd, S.ClassDataEnd];
const SINGLE = [S.Data, S.Type, S.Constant, S.Static, S.ClassData, S.Parameter, S.FieldSymbol];

export function buildModel(object: abaplint.IObject): ObjectModel {
  const files = object instanceof abaplint.ABAPObject ? [...object.getABAPFiles()] : [];
  const builder = new Builder(object);
  for (const file of files) builder.read(file);
  builder.readFunctionInterfaces();
  for (const p of builder.procedures) registerInline(p, builder.declarations);
  return { object, files, procedures: builder.procedures, declarations: builder.declarations };
}

class Builder {
  readonly procedures: Procedure[] = [];
  readonly declarations: Declaration[] = [];
  private readonly global = new Scope();
  private readonly classes = new Map<string, Scope>();
  private readonly parameters = new Map<string, Declaration[]>();
  private readonly functions = new Map<string, Scope>();

  constructor(private readonly object: abaplint.IObject) {}

  private classScope(name: string): Scope {
    let scope = this.classes.get(name);
    if (scope === undefined) {
      scope = new Scope(this.global);
      this.classes.set(name, scope);
    }
    return scope;
  }

  read(file: AbapFile): void {
    const outside: Procedure = { label: "", file, scope: this.global, statements: [] };
    this.procedures.push(outside);
    let current: Procedure = outside;
    let scope = this.global;
    let className = "";
    const open: { name: string; occurs: Shape | undefined; fields: Map<string, Shape>; includes: Shape[]; type: boolean }[] = [];

    const declare = (d: Omit<Declaration, "file" | "procedure">): void => {
      const declaration: Declaration = { ...d, file, procedure: current === outside ? undefined : current };
      this.declarations.push(declaration);
      if (d.origin === "type") scope.types.set(d.name, d.shape);
      else if (d.origin !== "component") scope.variables.set(d.name, declaration);
    };

    for (const st of file.getStatements()) {
      const type = st.get();
      if (type instanceof abaplint.Comment || type instanceof abaplint.Empty) continue;
      // METHOD, FORM and FUNCTION belong to the procedure they begin.
      if (!is(st, S.MethodImplementation, S.Form, S.FunctionModule)) current.statements.push(st);

      if (type instanceof S.ClassDefinition || type instanceof S.ClassImplementation) {
        className = upper(first(st, E.ClassName) ?? st);
        scope = this.classScope(className);
      } else if (type instanceof S.Interface) {
        className = "";
        scope = new Scope(this.global);
      } else if (type instanceof S.EndClass || type instanceof S.EndInterface) {
        scope = this.global;
      } else if (type instanceof S.MethodDef) {
        this.parameters.set(`${className}->${methodName(st)}`, methodParameters(st, file));
      } else if (type instanceof S.MethodImplementation) {
        const name = methodName(st);
        current = { label: `METHOD ${name.toLowerCase()}`, file, scope: new Scope(this.classScope(className)), statements: [st] };
        for (const p of this.parameters.get(`${className}->${name}`) ?? []) current.scope.variables.set(p.name, p);
        this.procedures.push(current);
        scope = current.scope;
      } else if (type instanceof S.Form) {
        const name = upper(first(st, E.FormName) ?? st);
        current = { label: `FORM ${name.toLowerCase()}`, file, scope: new Scope(this.global), statements: [st] };
        for (const p of formParameters(st, file)) current.scope.variables.set(p.name, p);
        this.procedures.push(current);
        scope = current.scope;
      } else if (type instanceof S.FunctionModule) {
        const name = upper(st).replace(/^FUNCTION\s+/, "").replace(/\s*\.$/, "");
        current = { label: `FUNCTION ${name.toLowerCase()}`, file, scope: new Scope(this.global), statements: [st] };
        this.functions.set(name, current.scope);
        this.procedures.push(current);
        scope = current.scope;
      } else if (type instanceof S.EndMethod) {
        current = outside;
        scope = this.classScope(className);
      } else if (type instanceof S.EndForm || type instanceof S.EndFunction) {
        current = outside;
        scope = this.global;
      } else if (is(st, ...OPEN)) {
        const body = partText(st).replace(/^.*?\bBEGIN\s+OF\s+/is, "");
        const [name = "", ...rest] = body.split(/\s+/);
        const occurs = rest[0]?.toUpperCase() === "OCCURS";
        open.push({
          name: name.toUpperCase(),
          occurs: occurs ? { kind: "other" } : undefined,
          fields: new Map(),
          includes: [],
          type: type instanceof S.TypeBegin,
        });
      } else if (is(st, ...CLOSE)) {
        const done = open.pop();
        if (done === undefined) continue;
        const struct: Shape = { kind: "struct", fields: done.fields, includes: done.includes };
        const shape: Shape =
          done.occurs === undefined ? struct : { kind: "table", row: struct, category: "standard", key: "default", headerLine: true };
        const outer = open.at(-1);
        if (outer !== undefined) outer.fields.set(done.name, shape);
        else declare({ name: done.name, shape, value: undefined, origin: done.type ? "type" : "data", statement: st });
      } else if (is(st, ...SINGLE)) {
        const d = readDeclaration(partText(st).replace(KEYWORD, ""));
        if (d === undefined) continue;
        const inside = open.at(-1);
        if (inside !== undefined) {
          inside.fields.set(d.name, d.shape);
          declare({ ...d, origin: "component", owner: open.map((o) => o.name).join("-"), statement: st });
          // A constant inside a structure is addressed as gc_tcode-change.
          if (d.value !== undefined) {
            const path = [...open.map((o) => o.name), d.name].join("-");
            declare({ name: path, shape: d.shape, value: d.value, origin: "constant", statement: st });
          }
        } else {
          const origin: Origin =
            type instanceof S.Type ? "type" : type instanceof S.Constant ? "constant" : type instanceof S.FieldSymbol ? "field-symbol" : "data";
          declare({ ...d, origin, statement: st });
        }
      } else if (type instanceof S.IncludeType) {
        const w = words(st);
        open.at(-1)?.includes.push({ kind: "ref", name: (w[2] ?? "").replace(/\.$/, "") });
      } else if (type instanceof S.Tables) {
        const name = (words(st)[1] ?? "").replace(/[.,]$/, "");
        declare({ name, shape: { kind: "ref", name }, value: undefined, origin: "tables", statement: st });
      }
    }
  }

  /** The parameters of a function module are in the XML of its group, not in the source. */
  readFunctionInterfaces(): void {
    if (!(this.object instanceof abaplint.Objects.FunctionGroup)) return;
    for (const m of this.object.getModules()) {
      const scope = this.functions.get(m.getName().toUpperCase());
      const procedure = this.procedures.find((p) => p.scope === scope);
      if (scope === undefined || procedure === undefined) continue;
      for (const p of m.getParameters()) {
        if (p.type === undefined || scope.variables.has(p.name.toUpperCase())) continue;
        const row: Shape = { kind: "ref", name: p.type.toUpperCase() };
        const direction: string = p.direction;
        const shape: Shape =
          direction === "tables" ? { kind: "table", row, category: "standard", key: "default", headerLine: true } : row;
        const name = p.name.toUpperCase();
        scope.variables.set(name, {
          name, shape, value: undefined, origin: "parameter", file: procedure.file, statement: procedure.statements[0]!, procedure,
        });
      }
    }
  }
}

function methodName(st: StatementNode): string {
  return upper(first(st, E.MethodName) ?? st);
}

function methodParameters(st: StatementNode, file: AbapFile): Declaration[] {
  const out: Declaration[] = [];
  const add = (holder: ExpressionNode): void => {
    const name = first(holder, E.MethodParamName);
    const type = first(holder, E.TypeParam);
    if (name === undefined || type === undefined) return;
    out.push(parameter(upper(name).replace(/^!/, ""), readType(type.concatTokens()), st, file));
  };
  for (const p of all(st, E.MethodParam)) add(p);
  for (const p of all(st, E.MethodDefReturning)) add(p);
  return out;
}

function formParameters(st: StatementNode, file: AbapFile): Declaration[] {
  const out: Declaration[] = [];
  for (const p of all(st, E.FormParam)) {
    const name = upper(first(p, E.FormParamName) ?? p);
    const structure = /\bSTRUCTURE\s+(\S+)/i.exec(p.concatTokens())?.[1];
    if (structure !== undefined) {
      const row: Shape = { kind: "ref", name: structure.toUpperCase() };
      out.push(parameter(name, { kind: "table", row, category: "standard", key: "default", headerLine: true }, st, file));
      continue;
    }
    const type = first(p, E.FormParamType);
    if (type !== undefined) out.push(parameter(name, readType(type.concatTokens()), st, file));
  }
  return out;
}

const parameter = (name: string, shape: Shape, statement: StatementNode, file: AbapFile): Declaration => ({
  name, shape, value: undefined, origin: "parameter", file, statement, procedure: undefined,
});

/** Variables declared where they are first used: DATA(x), FINAL(x) and FIELD-SYMBOL(<x>). */
function registerInline(p: Procedure, declarations: Declaration[]): void {
  const put = (name: string, shape: Shape, statement: StatementNode): void => {
    const d: Declaration = { name, shape, value: undefined, origin: "inline", file: p.file, statement, procedure: p };
    p.scope.variables.set(name, d);
    declarations.push(d);
  };
  for (const st of p.statements) {
    const inline = [...all(st, E.InlineData), ...all(st, E.InlineFS)];
    if (inline.length === 0) continue;
    const nameOf = (n: ExpressionNode): string => upper(first(n, E.TargetField) ?? first(n, E.TargetFieldSymbol) ?? n);

    if (is(st, S.Select, S.SelectLoop)) {
      const select = first(st, E.Select);
      if (select === undefined) continue;
      const fields = fieldsOf(select);
      const row: Shape = fields.length === 1 && fields[0]!.name === "*"
        ? { kind: "ref", name: sourcesOf(select)[0]?.table ?? "" }
        : { kind: "struct", fields: new Map(fields.map((f) => [f.name, f.ref === undefined ? { kind: "other" } : { kind: "ref", name: f.ref }])), includes: [] };
      for (const t of targetsOf(select)) {
        if (!t.inline) continue;
        const single = fields[t.index ?? 0];
        const elementary: Shape = single?.ref === undefined ? { kind: "other" } : { kind: "ref", name: single.ref };
        if (t.kind === "table") put(t.name, { kind: "table", row, category: "standard", key: "empty", headerLine: false }, st);
        else if (t.kind === "field" || (fields.length === 1 && single?.name !== "*")) put(t.name, elementary, st);
        else put(t.name, row, st);
      }
    } else if (is(st, S.Loop, S.ReadTable)) {
      const source = first(st, is(st, S.Loop) ? E.LoopSource : E.SimpleSource2);
      const row: Shape = source === undefined ? { kind: "other" } : { kind: "line-of", of: { kind: "like", chain: upper(source) } };
      for (const n of inline) put(nameOf(n), row, st);
    } else if (is(st, S.Move)) {
      const source = direct(st, E.Source);
      const chain = source === undefined ? undefined : directs(source, E.FieldChain)[0];
      const plain = source !== undefined && chain !== undefined && source.getChildren().length === 1;
      for (const n of inline) put(nameOf(n), plain ? { kind: "like", chain: upper(chain) } : { kind: "other" }, st);
    } else {
      for (const n of inline) put(nameOf(n), { kind: "other" }, st);
    }
  }
}

const MAX_DEPTH = 12;

/** Follows local types and LIKE. What is left as a reference is not declared in this object. */
export function resolve(shape: Shape, scope: Scope, depth = 0): Shape {
  if (depth > MAX_DEPTH) return { kind: "other" };
  switch (shape.kind) {
    case "ref": {
      const [root = "", ...path] = shape.name.split("-");
      const local = scope.type(shape.name) ?? (path.length > 0 ? scope.type(root) : undefined);
      if (local === undefined) return shape;
      return path.length === 0 || scope.type(shape.name) !== undefined
        ? resolve(local, scope, depth + 1)
        : follow(local, path, scope, depth + 1);
    }
    case "like":
      return shapeOf(shape.chain, scope, depth + 1) ?? { kind: "ref", name: shape.chain };
    case "line-of": {
      const table = resolve(shape.of, scope, depth + 1);
      return table.kind === "table" ? resolve(table.row, scope, depth + 1) : { kind: "other" };
    }
    default:
      return shape;
  }
}

function follow(shape: Shape, path: string[], scope: Scope, depth: number): Shape {
  let at = resolve(shape, scope, depth + 1);
  for (const [i, part] of path.entries()) {
    if (at.kind === "table") at = resolve(at.row, scope, depth + 1); // header line
    if (at.kind === "ref") return { kind: "ref", name: [at.name, ...path.slice(i)].join("-") };
    if (at.kind !== "struct") return { kind: "other" };
    const field = at.fields.get(part);
    if (field !== undefined) {
      at = resolve(field, scope, depth + 1);
      continue;
    }
    // An INCLUDE TYPE brings fields along that are not listed here.
    const include = at.includes.map((x) => resolve(x, scope, depth + 1)).find((x) => x.kind === "ref");
    return include?.kind === "ref" ? { kind: "ref", name: [include.name, ...path.slice(i)].join("-") } : { kind: "other" };
  }
  return at;
}

/** The shape behind `ls_vbak-vbeln`, `<row>-matnr`, `lt_item[ 1 ]-vbeln` or `me->mt_item`. */
export function shapeOf(chain: string, scope: Scope, depth = 0): Shape | undefined {
  if (depth > MAX_DEPTH) return undefined;
  let text = chain.toUpperCase().replace(/^@/, "").replace(/^ME->/, "").trim();
  const rows: string[] = [];
  text = text.replace(/\[[^[\]]*\]/g, (m) => {
    rows.push(m);
    return m.replace(/\s/g, "") === "[]" ? "" : "§";
  });
  if (/->|=>|[\s([]/.test(text)) return undefined;
  const constant = scope.variable(text);
  if (constant !== undefined && !text.includes("§")) return resolve(constant.shape, scope, depth + 1);
  const [head = "", ...path] = text.split("-");
  const variable = scope.variable(head.replace("§", ""));
  if (variable === undefined) return undefined;
  let shape = resolve(variable.shape, scope, depth + 1);
  if (head.includes("§") && shape.kind === "table") shape = resolve(shape.row, scope, depth + 1);
  return path.length === 0 ? shape : follow(shape, path.map((p) => p.replace("§", "")), scope, depth + 1);
}

/** The name behind a chain: `VBAK-VBELN` for a field of VBAK, `MATNR` for that data element. */
export function refOf(chain: string, scope: Scope): string | undefined {
  const shape = shapeOf(chain, scope);
  return shape?.kind === "ref" ? shape.name : undefined;
}

/** True if the name is an internal table here. In ABAP it then hides a database table of the same name. */
export function isInternalTable(name: string, scope: Scope): boolean {
  const v = scope.variable(name.toUpperCase());
  return v !== undefined && v.origin !== "tables" && resolve(v.shape, scope).kind === "table";
}

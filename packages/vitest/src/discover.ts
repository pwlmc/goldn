import { readdir, readFile } from "node:fs/promises";
import { join, posix, relative, sep } from "node:path";
import ts from "typescript";
import { TaskEither } from "ok-fp";
import { handleKey, titleOfClaims } from "@goldn/core";
import type { Declaration, Diagnostic, AdapterDiscovery } from "@goldn/core";
import type { Claim } from "@goldn/core";

type Handles = ReadonlyMap<string, Claim>;

export const FRAMEWORK = "vitest";
const TEST_FILE = /\.(test|spec)\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;
const IGNORED_DIRS: ReadonlySet<string> = new Set(["node_modules", "dist", ".git"]);
const MODIFIERS: ReadonlySet<string> = new Set(["only", "skip", "todo", "concurrent", "sequential", "fails", "shuffle", "runIf", "skipIf"]);
const SEP = " > ";
const WRAPPER_FORM = "satisfies() returns the test title and does not wrap a test function; write it(satisfies(claim), fn)";
const STRAY_SATISFIES =
  "satisfies() is only supported as the title of it(...) or test(...), also with .only, .skip and the other modifiers; it is not supported with .each, .for, describe or anywhere else";

/** A test call with a resolvable title, by source position; `declared` when it declares at least one claim. */
type Site = { readonly name: string; readonly pos: number; readonly at: string; readonly declared: boolean };
type Found = { readonly declarations: readonly Declaration[]; readonly diagnostics: readonly Diagnostic[]; readonly sites: readonly Site[] };
const empty: Found = { declarations: [], diagnostics: [], sites: [] };
const merge = (parts: readonly Found[]): Found => ({
  declarations: parts.flatMap((p) => p.declarations),
  diagnostics: parts.flatMap((p) => p.diagnostics),
  sites: parts.flatMap((p) => p.sites),
});

/** Root identifier of `a.b.c` when every property is a known modifier. */
const rootOf = (e: ts.Expression): string | undefined =>
  ts.isIdentifier(e)
    ? e.text
    : ts.isPropertyAccessExpression(e) && MODIFIERS.has(e.name.text)
      ? rootOf(e.expression)
      : undefined;

const literal = (e: ts.Expression | undefined): string | undefined =>
  e !== undefined && (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) ? e.text : undefined;

/** An import of `name` from `module`; `member` is a member of the exported object of claims that export holds. */
type NamedImport = { readonly module: string; readonly name: string; readonly member?: string };

/** Local name -> {module specifier, imported name} for value default and named imports from relative modules. */
const importedNames = (sf: ts.SourceFile): ReadonlyMap<string, NamedImport> =>
  new Map(
    sf.statements.filter(ts.isImportDeclaration).flatMap((d): readonly (readonly [string, NamedImport])[] => {
      const clause = d.importClause;
      const spec = d.moduleSpecifier;
      if (clause === undefined || clause.isTypeOnly || !ts.isStringLiteral(spec) || !/^\.\.?\//.test(spec.text)) return [];
      const entry = (local: string, name: string): readonly [string, NamedImport] => [local, { module: spec.text, name }];
      const b = clause.namedBindings;
      return [
        ...(clause.name === undefined ? [] : [entry(clause.name.text, "default")]),
        ...(b !== undefined && ts.isNamedImports(b)
          ? b.elements.filter((el) => !el.isTypeOnly).map((el) => entry(el.name.text, (el.propertyName ?? el.name).text))
          : []),
      ];
    }),
  );

/** Local name -> module specifier for value namespace imports (`import * as ns`) from relative modules. */
const namespaceImports = (sf: ts.SourceFile): ReadonlyMap<string, string> =>
  new Map(
    sf.statements.filter(ts.isImportDeclaration).flatMap((d): readonly (readonly [string, string])[] => {
      const clause = d.importClause;
      const b = clause?.namedBindings;
      return clause !== undefined &&
        !clause.isTypeOnly &&
        b !== undefined &&
        ts.isNamespaceImport(b) &&
        ts.isStringLiteral(d.moduleSpecifier) &&
        /^\.\.?\//.test(d.moduleSpecifier.text)
        ? [[b.name.text, d.moduleSpecifier.text]]
        : [];
    }),
  );

/** Candidate handle keys for an import, relative to the importing file's directory. */
const handleKeys = (file: string, imp: NamedImport): readonly string[] => {
  const resolved = posix.normalize(posix.join(posix.dirname(file), imp.module));
  const twin = resolved.endsWith(".mjs") ? resolved.slice(0, -4) + ".mts" : resolved.endsWith(".js") ? resolved.slice(0, -3) + ".ts" : undefined;
  return [resolved, ...(twin === undefined ? [] : [twin])].map((p) => handleKey(p, imp.name, imp.member));
};

const bindingNames = (n: ts.BindingName): readonly string[] =>
  ts.isIdentifier(n)
    ? [n.text]
    : n.elements.flatMap((el) => (ts.isOmittedExpression(el) ? [] : bindingNames(el.name)));

const declNames = (l: ts.VariableDeclarationList | undefined): readonly string[] =>
  l === undefined ? [] : l.declarations.flatMap((d) => bindingNames(d.name));

const stmtNames = (stmts: readonly ts.Statement[]): readonly string[] =>
  stmts.flatMap((s) =>
    ts.isVariableStatement(s)
      ? declNames(s.declarationList)
      : (ts.isFunctionDeclaration(s) || ts.isClassDeclaration(s) || ts.isEnumDeclaration(s)) && s.name !== undefined
        ? [s.name.text]
        : [],
  );

/** Names of any `var` declaration under n, not crossing function boundaries (hoisting). */
const hoistedVars = (n: ts.Node): readonly string[] =>
  ts.isFunctionLike(n)
    ? []
    : [
        ...(ts.isVariableDeclarationList(n) && !(n.flags & (ts.NodeFlags.Let | ts.NodeFlags.Const)) ? declNames(n) : []),
        ...n.getChildren().flatMap(hoistedVars),
      ];

/** Names declared directly by the scope that `n` introduces (conservative). */
const scopeNames = (n: ts.Node): readonly string[] => {
  if (ts.isFunctionLike(n)) {
    const body = (n as ts.FunctionLikeDeclaration).body;
    return [
      ...n.parameters.flatMap((p) => bindingNames(p.name)),
      ...((ts.isFunctionExpression(n) || ts.isFunctionDeclaration(n)) && n.name !== undefined ? [n.name.text] : []),
      ...(body === undefined ? [] : hoistedVars(body)),
      ...(body !== undefined && ts.isBlock(body) ? stmtNames(body.statements) : []),
    ];
  }
  if (ts.isBlock(n) || ts.isModuleBlock(n)) return stmtNames(n.statements);
  if (ts.isCaseBlock(n)) return n.clauses.flatMap((c) => stmtNames(c.statements));
  if (ts.isForStatement(n) || ts.isForInStatement(n) || ts.isForOfStatement(n)) {
    return n.initializer !== undefined && ts.isVariableDeclarationList(n.initializer) ? declNames(n.initializer) : [];
  }
  if (ts.isCatchClause(n)) return n.variableDeclaration === undefined ? [] : bindingNames(n.variableDeclaration.name);
  if (ts.isClassLike(n)) return n.name === undefined ? [] : [n.name.text];
  return [];
};

const isShadowed = (id: ts.Identifier): boolean => {
  const up = (n: ts.Node | undefined): boolean =>
    n === undefined || ts.isSourceFile(n) ? false : scopeNames(n).includes(id.text) || up(n.parent);
  return up(id.parent);
};

type Ref = { readonly claim: Claim } | { readonly error: string };

const lookup = (c: Ctx, imp: NamedImport, label: string): Ref => {
  const claim = handleKeys(c.file, imp).map((k) => c.handles.get(k)).find((v) => v !== undefined);
  return claim === undefined ? { error: `"${label}" imported from "${imp.module}" is not a known claim handle` } : { claim };
};

/**
 * `a.b.c`, `a["b"].c` as its root identifier and the members after it; undefined for anything else (calls,
 * computed keys, …). A bracket key must be a string literal, which is how a key that is not an identifier is written.
 */
const chainOf = (e: ts.Expression): { readonly root: ts.Identifier; readonly members: readonly string[] } | undefined => {
  if (ts.isIdentifier(e)) return { root: e, members: [] };
  if (!ts.isPropertyAccessExpression(e) && !ts.isElementAccessExpression(e)) return undefined;
  const member = ts.isPropertyAccessExpression(e) ? e.name.text : literal(e.argumentExpression);
  const inner = member === undefined ? undefined : chainOf(e.expression);
  return member === undefined || inner === undefined ? undefined : { root: inner.root, members: [...inner.members, member] };
};

const tooDeep = (label: string): Ref => ({
  error: `claim reference "${label}" is nested too deep; reference a claim, or one member of an object of claims`,
});

/**
 * Claim of an imported handle: a named or default import (`handle`), a member of a namespace import (`ns.handle`), or
 * a member of an imported object of claims (`claims.member`, `ns.claims.member`). The object is exported by name or as the default.
 */
const refOf = (e: ts.Expression, c: Ctx): Ref => {
  if (literal(e) !== undefined) return { error: "claim references must be imported claim handles, not string ids" };
  const chain = chainOf(e);
  if (chain === undefined) return { error: "claim reference must be an imported claim handle or an array of those" };
  const { root, members } = chain;
  const label = [root.text, ...members].join(".");
  if (isShadowed(root)) return { error: `claim handle "${root.text}" is shadowed by a local declaration` };
  const module = c.namespaces.get(root.text);
  if (module !== undefined) {
    if (members.length === 0) {
      return { error: `"${root.text}" is a namespace import, not a claim handle; reference one of its exports as ${root.text}.<name>` };
    }
    const [name, member] = members;
    return members.length > 2 || name === undefined
      ? tooDeep(label)
      : lookup(c, { module, name, ...(member === undefined ? {} : { member }) }, label);
  }
  const imp = c.imports.get(root.text);
  if (imp === undefined) {
    return { error: `claim handle "${root.text}" must be a named import, a default import or a member of a namespace import (\`ns.handle\`), or a member of an object of claims (\`claims.member\`), from a relative \`*.claim.ts\` module (local and package imports are not supported)` };
  }
  const [member] = members;
  return members.length > 1 ? tooDeep(label) : lookup(c, member === undefined ? imp : { ...imp, member }, label);
};

/** Claims of a reference or an array of references, or the first error. */
const claimsOf = (e: ts.Expression | undefined, c: Ctx): { readonly claims: readonly Claim[] } | { readonly error: string } => {
  if (e === undefined) return { error: "satisfies() needs a claim reference" };
  const items = (ts.isArrayLiteralExpression(e) ? e.elements : [e]).map((el) => refOf(el, c));
  const bad = items.find((i): i is { readonly error: string } => "error" in i);
  const claims = items.flatMap((i) => ("claim" in i ? [i.claim] : []));
  return bad ?? (claims.length === 0 ? { error: "satisfies() needs at least one claim reference" } : { claims });
};

type Title = { readonly title: string } | { readonly error: string };

/** A test or describe title: a string literal, or `<imported claim handle>.description` (the exact title the runner reports). */
const titleOf = (e: ts.Expression | undefined, c: Ctx): Title => {
  const text = literal(e);
  if (text !== undefined) return { title: text };
  if (e !== undefined && ts.isPropertyAccessExpression(e) && e.name.text === "description") {
    const ref = refOf(e.expression, c);
    return "claim" in ref ? { title: ref.claim.description } : ref;
  }
  return { error: "test or describe title must be a string literal or the `description` of an imported claim handle" };
};

type Satisfies = { readonly claims: readonly Claim[]; readonly title: string } | { readonly error: string };

/**
 * The claims and the test title of `satisfies(refs, title?)`. A given title is a string literal and is used as written.
 * A generated title is the one the runner reports only while no other claim has the same description: otherwise a test
 * that passes that other claim at run time would produce the same title and count as evidence for this one.
 */
const satisfiesOf = (call: ts.CallExpression, c: Ctx): Satisfies => {
  const refs = claimsOf(call.arguments[0], c);
  if ("error" in refs) return refs;
  const [, second] = call.arguments;
  if (call.arguments.length > 2) return { error: "satisfies() takes claim references and an optional title" };
  if (second === undefined) {
    const twin = refs.claims
      .flatMap((claim) => [...c.handles.values()].filter((h) => h.id !== claim.id && h.description === claim.description).map((other) => ({ claim, other })))
      .at(0);
    return twin === undefined
      ? { claims: refs.claims, title: titleOfClaims(refs.claims) }
      : { error: `claims "${twin.claim.id}" and "${twin.other.id}" have the same description, so a generated title cannot tell them apart; give satisfies() a title as its second argument` };
  }
  const title = literal(second);
  return title !== undefined && title.trim() !== ""
    ? { claims: refs.claims, title }
    : { error: ts.isArrowFunction(second) || ts.isFunctionExpression(second) ? WRAPPER_FORM : "satisfies() title must be a non-empty string literal" };
};

const isSatisfiesCall = (e: ts.Node): e is ts.CallExpression =>
  ts.isCallExpression(e) && ts.isIdentifier(e.expression) && e.expression.text === "satisfies";

type Ctx = {
  readonly file: string;
  readonly sf: ts.SourceFile;
  readonly describes: readonly Title[];
  readonly handles: Handles;
  readonly imports: ReadonlyMap<string, NamedImport>;
  readonly namespaces: ReadonlyMap<string, string>;
};

const unresolved = (c: Ctx, line: number, message: string): Diagnostic => ({
  severity: "error",
  code: "unresolvable-declaration",
  message: `${c.file}:${line}: ${message}`,
  file: c.file,
});

const visitTest = (call: ts.CallExpression, c: Ctx): Found => {
  const pos = call.getStart(c.sf);
  const where = c.sf.getLineAndCharacterOfPosition(pos);
  const line = where.line + 1;
  const first = call.arguments[0];
  const declared = first !== undefined && isSatisfiesCall(first) ? satisfiesOf(first, c) : undefined;
  const titles = [...c.describes, declared ?? titleOf(first, c)];
  const badTitle = titles.find((t): t is { readonly error: string } => "error" in t);
  const name = titles.flatMap((t) => ("title" in t ? [t.title] : [])).join(SEP);
  const site = (isDeclared: boolean): readonly Site[] =>
    badTitle === undefined ? [{ name, pos, at: `${line}:${where.character + 1}`, declared: isDeclared }] : [];
  const bad = (message: string): Found => ({ declarations: [], diagnostics: [unresolved(c, line, message)], sites: site(false) });
  if (call.arguments.slice(1).some(isSatisfiesCall)) return bad(WRAPPER_FORM);
  if (declared === undefined) return { ...empty, sites: site(false) };
  if (badTitle !== undefined) return bad(badTitle.error);
  const claims = "claims" in declared ? declared.claims : [];
  return claims.length === 0
    ? { ...empty, sites: site(false) }
    : {
        declarations: claims.map((claim) => ({ claimId: claim.id, testId: `${c.file}::${name}`, framework: FRAMEWORK, file: c.file, name, line })),
        diagnostics: [],
        sites: site(true),
      };
};

const visit = (node: ts.Node, c: Ctx): Found => {
  if (isSatisfiesCall(node)) {
    return { ...empty, diagnostics: [unresolved(c, c.sf.getLineAndCharacterOfPosition(node.getStart(c.sf)).line + 1, STRAY_SATISFIES)] };
  }
  if (ts.isCallExpression(node)) {
    const root = rootOf(node.expression);
    if (root === "test" || root === "it") return visitTest(node, c);
    if (root === "describe" || root === "suite") {
      const inner: Ctx = { ...c, describes: [...c.describes, titleOf(node.arguments[0], c)] };
      return merge(node.arguments.map((a) => visit(a, inner)));
    }
  }
  return merge(childrenOf(node, c));
};

const childrenOf = (node: ts.Node, c: Ctx): readonly Found[] =>
  node.getChildren(c.sf).map((n) => visit(n, c));

/**
 * Results are merged by test id, so tests of one file that share a full title cannot be told apart: a skipped twin
 * would lend its claim the other's pass. Every test call counts, with or without `satisfies`, and calls are told apart
 * by source position. When such a group declares a claim, its declarations are dropped and reported instead.
 */
const rejectSharedTitles = (file: string, found: Found): AdapterDiscovery => {
  const groups = [...new Set(found.sites.map((s) => s.name))]
    .map((name) => found.sites.filter((s) => s.name === name).toSorted((a, b) => a.pos - b.pos))
    .filter((g) => g.length > 1 && g.some((s) => s.declared));
  const names = new Set(groups.map((g) => g[0]?.name));
  const diagnostics = groups.map(
    (g): Diagnostic => ({
      severity: "error",
      code: "duplicate-test-title",
      message: `${file}: ${g.length} tests share the title "${g[0]?.name}" (at ${g.map((s) => s.at).join(", ")}); results are keyed by title, so none of them counts as evidence. Give each test a distinct title (pass a title to satisfies() as its second argument).`,
      file,
    }),
  );
  return {
    declarations: found.declarations.filter((d) => !names.has(d.name)),
    diagnostics: [...found.diagnostics, ...diagnostics],
  };
};

/** Pure: static discovery over one file's text. `file` is the posix relative path. */
export const discoverInSource = (file: string, text: string, handles: Handles): AdapterDiscovery => {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, /\.(tsx|jsx)$/.test(file) ? ts.ScriptKind.TSX : undefined);
  return rejectSharedTitles(file, visit(sf, { file, sf, describes: [], handles, imports: importedNames(sf), namespaces: namespaceImports(sf) }));
};

const walk = async (dir: string): Promise<readonly string[]> => {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (e) =>
      e.isDirectory()
        ? IGNORED_DIRS.has(e.name) ? [] : await walk(join(dir, e.name))
        : e.isFile() && TEST_FILE.test(e.name) ? [join(dir, e.name)] : [],
    ),
  );
  return nested.flat();
};

export const toPosix = (p: string): string => p.split(sep).join("/");

/** Test files under root, posix paths relative to root, sorted. */
export const findTestFiles = (root: string): TaskEither<string, readonly string[]> =>
  TaskEither.fromPromise<readonly string[], string>(
    async () => (await walk(root)).map((f) => toPosix(relative(root, f))).sort(),
    (e) => `failed to scan ${root}: ${String(e)}`,
  );

const combine = (parts: readonly AdapterDiscovery[]): AdapterDiscovery => ({
  declarations: parts.flatMap((p) => p.declarations),
  diagnostics: parts.flatMap((p) => p.diagnostics),
});

export const discover = (root: string, handles: Handles): TaskEither<string, AdapterDiscovery> =>
  findTestFiles(root).flatMap((files) =>
    TaskEither.fromPromise(
      async () => combine(await Promise.all(files.map(async (f) => discoverInSource(f, await readFile(join(root, f), "utf8"), handles)))),
      (e) => `failed to read test files: ${String(e)}`,
    ),
  );

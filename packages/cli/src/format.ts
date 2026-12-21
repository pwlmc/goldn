import type { ClaimReport, ClaimStatus, Diagnostic, Report } from "@goldn/core";

export type FormatOptions = {
  readonly color?: boolean;
  /** List every claim with its tests. By default only the claims that need attention are expanded. */
  readonly verbose?: boolean;
  /** Epoch milliseconds the run started at. With `durationMs`, adds the `Start at` and `Duration` lines. */
  readonly startedAt?: number;
  readonly durationMs?: number;
};

type Paint = (code: string, text: string) => string;

const painter = (color: boolean): Paint => (code, text) => (color ? `\u001b[${code}m${text}\u001b[0m` : text);

const DIM = "90";

type Tone = { readonly icon: string; readonly code: string };

/**
 * What differs between the two commands. A status is a plain string here: the evidence view uses the claim
 * statuses, the static coverage view only knows `covered` and `uncovered`.
 */
type View = {
  readonly title: string;
  /** Worst first: a claims file takes the first status any of its claims has, and counts are listed in this order. */
  readonly order: readonly string[];
  readonly tone: Readonly<Record<string, Tone>>;
  readonly statusOf: (r: ClaimReport) => string;
  /** The one status that needs no attention. */
  readonly ok: string;
  /** Lines under a claim's header. */
  readonly detail: (paint: Paint, r: ClaimReport) => readonly string[];
  /** Whether tests ran, so a claims file can show how long its tests took. */
  readonly timed: boolean;
};

const UNKNOWN_TONE: Tone = { icon: "?", code: "0" };

const toneOf = (view: View, status: string): Tone => view.tone[status] ?? UNKNOWN_TONE;

const STATUS_TONE: Readonly<Record<ClaimStatus, Tone>> = {
  passed: { icon: "✔", code: "32" },
  failed: { icon: "✘", code: "31;1" },
  inconclusive: { icon: "◌", code: "33" },
  declared: { icon: "◌", code: "33" },
  uncovered: { icon: "○", code: "31" },
};

const TEST_TONE: Readonly<Record<string, Tone>> = {
  passed: { icon: "✔", code: "32" },
  failed: { icon: "✘", code: "31" },
  inconclusive: { icon: "↓", code: "33" },
  "not run": { icon: "◌", code: "33" },
  "no evidence": { icon: "◌", code: "33" },
};

const testState = (r: ClaimReport, testId: string): string =>
  r.notRun.includes(testId)
    ? "not run"
    : (r.evidence.find((e) => e.testId === testId)?.status ?? "no evidence");

const branch = (i: number, count: number): string => (i === count - 1 ? "└─" : "├─");

// `· reason` lines, then the tests as a tree: `├─ (vitest) ✔ test name [state] file`.
const evidenceDetail = (paint: Paint, r: ClaimReport): readonly string[] => [
  ...r.reasons.map((reason) => `       ${paint(DIM, `· ${reason}`)}`),
  ...r.declarations.map((d, i) => {
    const state = testState(r, d.testId);
    const t = TEST_TONE[state] ?? UNKNOWN_TONE;
    return `     ${paint(DIM, branch(i, r.declarations.length))} ${paint(DIM, `(${d.framework})`)} ${paint(t.code, `${t.icon} ${d.name}`)} ${paint(DIM, `[${state}] ${d.file}`)}`;
  }),
];

// Nothing ran, so a test has no state and a claim has no reasons.
const coverageDetail = (paint: Paint, r: ClaimReport): readonly string[] =>
  r.declarations.map(
    (d, i) => `     ${paint(DIM, `${branch(i, r.declarations.length)} (${d.framework})`)} ${d.name} ${paint(DIM, d.file)}`,
  );

const EVIDENCE_VIEW: View = {
  title: "goldn evidence",
  order: ["failed", "uncovered", "inconclusive", "declared", "passed"],
  tone: STATUS_TONE,
  statusOf: (r) => r.status,
  ok: "passed",
  detail: evidenceDetail,
  timed: true,
};

const COVERAGE_VIEW: View = {
  title: "goldn coverage (static analysis: no tests were run)",
  order: ["uncovered", "covered"],
  tone: { covered: { icon: "✔", code: "32" }, uncovered: STATUS_TONE.uncovered },
  statusOf: (r) => (r.status === "uncovered" ? "uncovered" : "covered"),
  ok: "covered",
  detail: coverageDetail,
  timed: false,
};

type FileGroup = { readonly file: string; readonly claims: readonly ClaimReport[] };

const UNKNOWN_FILE = "(unknown file)";

// Files keep the order their first claim appears in, claims keep report order inside a file.
const groupByFile = (claims: readonly ClaimReport[]): readonly FileGroup[] =>
  claims.reduce<readonly FileGroup[]>((groups, r) => {
    const file = r.file ?? UNKNOWN_FILE;
    return groups.some((g) => g.file === file)
      ? groups.map((g) => (g.file === file ? { ...g, claims: [...g.claims, r] } : g))
      : [...groups, { file, claims: [r] }];
  }, []);

const worst = (view: View, statuses: readonly string[]): string =>
  view.order.find((s) => statuses.includes(s)) ?? view.ok;

const fileStatus = (view: View, g: FileGroup): string => worst(view, g.claims.map(view.statusOf));

/** Time the file's tests took: each test once, even when it backs several of the file's claims. */
const fileDurationMs = (g: FileGroup): number | undefined => {
  const byTest = new Map(g.claims.flatMap((r) => r.evidence).map((e) => [e.testId, e.durationMs] as const));
  return byTest.size === 0 ? undefined : [...byTest.values()].reduce((sum, ms) => sum + ms, 0);
};

const formatMs = (ms: number): string => (ms < 1000 ? `${Math.round(ms)}ms` : `${(ms / 1000).toFixed(2)}s`);

const two = (n: number): string => String(n).padStart(2, "0");

const clock = (epochMs: number): string => {
  const d = new Date(epochMs);
  return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
};

// `✔ src/checkout.claim.ts (3 claims) 4ms`
const fileLine = (view: View, paint: Paint, g: FileGroup): string => {
  const t = toneOf(view, fileStatus(view, g));
  const n = g.claims.length;
  const ms = view.timed ? fileDurationMs(g) : undefined;
  return `  ${paint(t.code, t.icon)} ${g.file} ${paint(DIM, `(${n} ${n === 1 ? "claim" : "claims"})`)}${ms === undefined ? "" : ` ${paint(DIM, formatMs(ms))}`}`;
};

const claimBlock = (view: View, paint: Paint, r: ClaimReport): readonly string[] => {
  const status = view.statusOf(r);
  const t = toneOf(view, status);
  return [`    ${paint(t.code, `${t.icon} ${status}`)} ${r.claim.description} ${paint(DIM, `(${r.claim.id})`)}`, ...view.detail(paint, r)];
};

// Default: a file line, plus the claims that need attention. Verbose: every claim.
const fileBlock = (view: View, paint: Paint, verbose: boolean) => (g: FileGroup): readonly string[] => [
  fileLine(view, paint, g),
  ...g.claims.filter((r) => verbose || view.statusOf(r) !== view.ok).flatMap((r) => claimBlock(view, paint, r)),
];

const diagnosticLine = (d: Diagnostic): string =>
  `  ${d.severity} ${d.code}: ${d.message}${d.claimId === undefined ? "" : ` [${d.claimId}]`}${d.file === undefined ? "" : ` (${d.file})`}`;

const diagnosticBlock = (paint: Paint, report: Report): readonly string[] =>
  report.diagnostics.length === 0
    ? []
    : ["", paint("1", `Diagnostics (${report.diagnostics.length})`), ...report.diagnostics.map((d) => paint(d.severity === "error" ? "31" : "33", diagnosticLine(d)))];

// `1 failed | 19 passed (20)`: only statuses that occur, worst first.
const counts = (view: View, paint: Paint, statuses: readonly string[]): string => {
  const parts = view.order.flatMap((s) => {
    const n = statuses.filter((x) => x === s).length;
    return n === 0 ? [] : [paint(toneOf(view, s).code, `${n} ${s}`)];
  });
  return `${(parts.length === 0 ? [`0 ${view.ok}`] : parts).join(paint(DIM, " | "))} ${paint(DIM, `(${statuses.length})`)}`;
};

const summaryLines = (view: View, paint: Paint, groups: readonly FileGroup[], options: FormatOptions): readonly string[] => {
  const row = (label: string, value: string): string => `${paint(DIM, ` ${label.padStart(11)}`)}  ${value}`;
  return [
    row("Claim Files", counts(view, paint, groups.map((g) => fileStatus(view, g)))),
    row("Claims", counts(view, paint, groups.flatMap((g) => g.claims.map(view.statusOf)))),
    ...(options.startedAt === undefined ? [] : [row("Start at", clock(options.startedAt))]),
    ...(options.durationMs === undefined ? [] : [row("Duration", formatMs(options.durationMs))]),
  ];
};

const render = (view: View, report: Report, options: FormatOptions): string => {
  const paint = painter(options.color ?? false);
  const groups = groupByFile(report.claims);
  return [
    paint("1", view.title),
    ...(groups.length === 0 ? [] : ["", ...groups.flatMap(fileBlock(view, paint, options.verbose ?? false))]),
    ...diagnosticBlock(paint, report),
    "",
    ...summaryLines(view, paint, groups, options),
  ].join("\n");
};

/** Claims by claims file, with each claim's evidence. */
export const formatHuman = (report: Report, options: FormatOptions = {}): string => render(EVIDENCE_VIEW, report, options);

/**
 * Static view: a claim is covered (some test declares it) or uncovered. Nothing ran, so tests carry no state and
 * the result statuses (passed, failed, inconclusive) do not exist here.
 */
export const formatCoverage = (report: Report, options: FormatOptions = {}): string => render(COVERAGE_VIEW, report, options);

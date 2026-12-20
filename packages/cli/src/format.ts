import type { ClaimReport, ClaimStatus, Diagnostic, Report } from "@goldn/core";

const ORDER: readonly ClaimStatus[] = [
  "passed",
  "failed",
  "inconclusive",
  "declared",
  "uncovered",
];

export type FormatOptions = { readonly color?: boolean; readonly title?: string };

type Paint = (code: string, text: string) => string;

const painter = (color: boolean): Paint => (code, text) => (color ? `\u001b[${code}m${text}\u001b[0m` : text);

const STATUS_STYLE: Readonly<Record<ClaimStatus, { readonly icon: string; readonly code: string }>> = {
  passed: { icon: "✔", code: "32" },
  failed: { icon: "✘", code: "31;1" },
  inconclusive: { icon: "◌", code: "33" },
  declared: { icon: "◌", code: "33" },
  uncovered: { icon: "○", code: "31" },
};

const testState = (r: ClaimReport, testId: string): string =>
  r.notRun.includes(testId)
    ? "not run"
    : (r.evidence.find((e) => e.testId === testId)?.status ?? "no evidence");

const TEST_STYLE: Readonly<Record<string, { readonly icon: string; readonly code: string }>> = {
  passed: { icon: "✔", code: "32" },
  failed: { icon: "✘", code: "31" },
  inconclusive: { icon: "↓", code: "33" },
  "not run": { icon: "◌", code: "33" },
  "no evidence": { icon: "◌", code: "33" },
};

// Claim header, reasons, then its tests as a tree: `├─ (vitest) ✔ test name [state] file`.
const claimLines = (paint: Paint) => (r: ClaimReport): readonly string[] => {
  const st = STATUS_STYLE[r.status];
  const tests = r.declarations.map((d, i) => {
    const state = testState(r, d.testId);
    const ts = TEST_STYLE[state] ?? { icon: "?", code: "0" };
    const branch = i === r.declarations.length - 1 ? "└─" : "├─";
    return `   ${paint("90", branch)} ${paint("90", `(${d.framework})`)} ${paint(ts.code, `${ts.icon} ${d.name}`)} ${paint("90", `[${state}] ${d.file}`)}`;
  });
  return [
    `  ${paint(st.code, `${st.icon} ${r.status}`)} ${r.claim.description} ${paint("90", `(${r.claim.id})`)}`,
    ...r.reasons.map((reason) => `     ${paint("90", `· ${reason}`)}`),
    ...tests,
  ];
};

const diagnosticLine = (d: Diagnostic): string =>
  `  ${d.severity} ${d.code}: ${d.message}${d.claimId === undefined ? "" : ` [${d.claimId}]`}${d.file === undefined ? "" : ` (${d.file})`}`;

export const formatHuman = (report: Report, options: FormatOptions = {}): string => {
  const paint = painter(options.color ?? false);
  const count = (st: ClaimStatus): string => paint(report.summary[st] > 0 ? STATUS_STYLE[st].code : "90", `${report.summary[st]} ${st}`);
  return [
    paint("1", options.title ?? "goldn evidence"),
    `${report.claims.length} claim(s)`,
    ...report.claims.flatMap((c) => ["", ...claimLines(paint)(c)]),
    ...(report.diagnostics.length === 0
      ? []
      : ["", paint("1", `Diagnostics (${report.diagnostics.length})`), ...report.diagnostics.map((d) => paint(d.severity === "error" ? "31" : "33", diagnosticLine(d)))]),
    "",
    `Summary: ${ORDER.map(count).join(", ")}`,
  ].join("\n");
};

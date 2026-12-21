// Claim-authoring API only. Keep this entry light: every `*.claim.ts` file imports it, so it
// must not pull in the CLI, the vitest adapter or the TypeScript compiler.
export * from "@goldn/core/spec";

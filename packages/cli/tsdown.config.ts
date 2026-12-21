import { defineConfig } from "tsdown";

// `claims-worker` is its own entry: the CLI runs it as a separate Node process.
export default defineConfig({
  entry: {
    index: "src/index.ts",
    api: "src/api.ts",
    bin: "src/bin.ts",
    "claims-worker": "src/claims-worker.ts",
  },
  platform: "node",
  fixedExtension: false,
  dts: true,
});

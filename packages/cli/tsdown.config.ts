import { defineConfig } from "tsdown";

export default defineConfig({
  entry: {
    api: "src/api.ts",
    bin: "src/bin.ts",
    "claims-worker": "src/claims-worker.ts",
  },
  platform: "node",
  fixedExtension: false,
  dts: true,
});

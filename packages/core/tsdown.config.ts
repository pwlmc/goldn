import { defineConfig } from "tsdown";

export default defineConfig({
  entry: { index: "src/index.ts", spec: "src/spec/index.ts" },
  platform: "node",
  fixedExtension: false,
  dts: true,
});

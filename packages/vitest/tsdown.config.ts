import { defineConfig } from "tsdown";

export default defineConfig({
  entry: { index: "src/index.ts", reporter: "src/reporter.ts" },
  platform: "node",
  fixedExtension: false,
  dts: true,
});

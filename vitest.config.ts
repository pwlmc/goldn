import { defineConfig } from "vitest/config";

const SOURCE_CONDITION = "goldn-source";

export default defineConfig({
  resolve: { conditions: [SOURCE_CONDITION] },
  ssr: { resolve: { conditions: [SOURCE_CONDITION] } },
  test: {
    include: ["packages/*/src/**/*.test.ts", "packages/*/test/**/*.test.ts"],
    env: { NODE_OPTIONS: `--conditions=${SOURCE_CONDITION}` },
  },
});

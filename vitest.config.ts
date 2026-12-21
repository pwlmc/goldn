import { defineConfig } from "vitest/config";

// Workspace packages publish compiled `dist/`; while developing, resolve them from source through
// the `goldn-source` export condition. `NODE_OPTIONS` carries it into child processes (claims worker, e2e).
const SOURCE_CONDITION = "goldn-source";

export default defineConfig({
  resolve: { conditions: [SOURCE_CONDITION] },
  ssr: { resolve: { conditions: [SOURCE_CONDITION] } },
  test: {
    include: ["packages/*/src/**/*.test.ts", "packages/*/test/**/*.test.ts"],
    env: { NODE_OPTIONS: `--conditions=${SOURCE_CONDITION}` },
  },
});

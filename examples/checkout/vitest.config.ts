import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    reporters: ["default", "@goldn/vitest/reporter"],
  },
});

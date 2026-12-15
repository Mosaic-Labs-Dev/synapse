import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Import workspace packages from their TypeScript source, not from dist/.
    conditions: ["development"],
  },
  test: {
    include: ["packages/*/test/**/*.test.ts"],
  },
});

import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // DOM suites opt in with `// @vitest-environment jsdom`
    environment: "node",
    include: ["__tests__/**/*.spec.{ts,tsx}"],
  },
});

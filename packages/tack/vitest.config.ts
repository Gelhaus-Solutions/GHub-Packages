import { defineConfig } from "vitest/config";

export default defineConfig({
  // `tsconfig.json` extends the react config, which sets `jsx: "preserve"` for
  // the checker. Vite reads it and cannot parse a `.tsx`, so the transform is
  // set to the runtime the build emits.
  oxc: { jsx: "automatic" },
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    // Markup suites render to strings and need no DOM. An interaction suite
    // declares `// @vitest-environment jsdom` on its first line.
    environment: "node",
  },
});

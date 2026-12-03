import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/e2e/**/*.e2e.ts"],
    globalSetup: ["tests/e2e/server.ts"],
    testTimeout: 60000,
    hookTimeout: 180000,
    fileParallelism: false,
  },
});

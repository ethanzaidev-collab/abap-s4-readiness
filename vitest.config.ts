import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    testTimeout: 180_000,
    hookTimeout: 180_000,
    // Several files translate and run ABAP. More at once only makes each of them slower.
    maxWorkers: 4,
  },
});

import { defineConfig } from "vitest/config";

/** Vitest configuration for Accounting Engine unit, integration, contract, and architecture tests. */
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    clearMocks: true,
    restoreMocks: true,
  },
});

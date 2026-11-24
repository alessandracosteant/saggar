import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    // Resolving a palette runs the tint and syntax optimizers (~10 s per variant/direction).
    testTimeout: 300_000,
  },
});

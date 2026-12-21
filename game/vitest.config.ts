import { defineConfig } from 'vitest/config';

// One test run for every package; tests sit in packages/*/test.
export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts'],
    environment: 'node',
    // Tests make worlds in any room; the game fetches a room's layout when it is played (sim loadRoom).
    setupFiles: ['./vitest.setup.ts'],
    // The long sim runs take ~2 s here and more than twice that on a CI runner.
    testTimeout: 30_000,
  },
});

import { defineConfig } from 'vitest/config';
import { ByTime } from './vitest.shards.ts';

// One test run for every package; tests sit in packages/*/test.
export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts'],
    environment: 'node',
    sequence: { sequencer: ByTime },
    // Tests make worlds in any room; the game fetches a room's layout when it is played (sim loadRoom).
    setupFiles: ['./vitest.setup.ts'],
    // The long sim runs take ~2 s here and more than twice that on a CI runner.
    testTimeout: 30_000,
  },
});

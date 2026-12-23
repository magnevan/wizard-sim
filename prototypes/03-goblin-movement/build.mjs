// Builds the trial: node prototypes/03-goblin-movement/build.mjs (writes dist/lab.js, dist/index.html).
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { copyFileSync } from 'node:fs';
const here = dirname(fileURLToPath(import.meta.url)), game = join(here, '../../game'), sim = join(game, 'packages/sim/src');
const { build } = await import(pathToFileURL(createRequire(join(game, 'package.json')).resolve('vite')).href);
await build({
  configFile: false, root: here, logLevel: 'warn',
  resolve: { alias: [{ find: /^@wizard-sim\/sim$/, replacement: join(sim, 'index.ts') }, { find: /^@wizard-sim\/sim\/(.*)$/, replacement: `${sim}/$1.ts` }, { find: /^\.\/loaders\.gen$/, replacement: join(here, 'no-rooms.ts') }] },
  build: { outDir: 'dist', emptyOutDir: true, minify: false, target: 'es2022', lib: { entry: join(here, 'lab.ts'), formats: ['es'], fileName: () => 'lab.js' } },
});
copyFileSync(join(here, 'index.html'), join(here, 'dist/index.html'));

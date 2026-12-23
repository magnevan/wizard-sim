// Builds the trial: node prototypes/03-goblin-movement/build.mjs (writes dist/lab.js, dist/index.html).
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const here = dirname(fileURLToPath(import.meta.url)), game = join(here, '../../game'), sim = join(game, 'packages/sim/src');
const { build } = await import(pathToFileURL(createRequire(join(game, 'package.json')).resolve('vite')).href);
const swap = (s, a, b) => { if (s.split(a).length !== 2) throw new Error(`enemies.ts or nav.ts has changed: "${a}" isn't there once`); return s.replace(a, () => b); };
const hook = {
  name: 'gait', enforce: 'pre',
  transform(code, id) {
    if (id.endsWith('sim/src/nav.ts')) return swap(code, 'function clearLine(', 'export function clearLine(');
    if (!id.endsWith('sim/src/enemies.ts')) return;
    let c = `import { gait, holding, struck } from ${JSON.stringify(join(here, 'gait.ts'))};\n${code}`;
    c = swap(c, "move(w, i, approachSpot(w, i, t, sx, sy), live ? t : -1, speed); // blind", "{ const [gx, gy, gv] = gait(w, i, t, ...approachSpot(w, i, t, sx, sy), speed, (f) => { b.face[i] = f; }); move(w, i, [gx, gy], live ? t : -1, gv); } // blind");
    c = swap(c, 'if (ready) {', 'if (ready && !holding(w, i)) {');
    return swap(c, 'if (b.aiT[i] >= T(a.windup)) attack(w, i, t);', 'if (b.aiT[i] >= T(a.windup)) { attack(w, i, t); struck(w, i); }');
  },
};
await build({
  configFile: false, root: here, logLevel: 'warn', plugins: [hook],
  resolve: { alias: [{ find: /^@wizard-sim\/sim$/, replacement: join(sim, 'index.ts') }, { find: /^@wizard-sim\/sim\/(.*)$/, replacement: `${sim}/$1.ts` }, { find: /^\.\/loaders\.gen$/, replacement: join(here, 'no-rooms.ts') }] },
  build: { outDir: 'dist', emptyOutDir: true, minify: false, target: 'es2022', lib: { entry: join(here, 'lab.ts'), formats: ['es'], fileName: () => 'lab.js' } },
});
try { writeFileSync(join(here, 'dist/index.html'), readFileSync(join(here, 'index.html'))); } catch { /* no page yet */ }

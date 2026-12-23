// node build.mjs [out folder] [the game folder]
// Makes the two files the pages load and git leaves out: three.min.js (three, from the game's packages) and today.js
// (the game's own water, for bench.html). Reads the game folder, writes only to the out folder.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

export async function build(out = here, game = join(here, '../../game')) {
  const { rolldown } = await import(pathToFileURL(createRequire(join(game, 'package.json')).resolve('rolldown')).href);
  const world = join(game, 'packages/client/src/world').replaceAll('\\', '/');
  const three = await rolldown({ input: join(game, 'node_modules/three/build/three.module.js') });
  await three.write({ file: join(out, 'three.min.js'), format: 'esm', minify: true });
  const today = await rolldown({
    input: 'entry', external: ['three'],
    plugins: [{
      name: 'raw',
      resolveId: (id, from) => (id === 'entry' ? id : id.endsWith('?raw') ? resolve(dirname(from), id) : null),
      load: (id) => (id === 'entry' ? `export { waterMesh, setWaterColours } from '${world}/kit-water.ts'; export { MOODS, MOOD_U } from '${world}/mood.ts';`
        : id.endsWith('?raw') ? 'export default ' + JSON.stringify(readFileSync(id.slice(0, -4), 'utf8')) : null),
      // vite's own import of picture lists: the water needs none of them
      renderChunk: (code) => (code.includes('import.meta.glob(') ? { code: code.replaceAll('import.meta.glob(', '((..._a) => ({}))(') } : null),
    }],
  });
  await today.write({ file: join(out, 'today.js'), format: 'esm', paths: { three: './three.min.js' } });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await build(process.argv[2] && resolve(process.argv[2]), process.argv[3] && resolve(process.argv[3]));

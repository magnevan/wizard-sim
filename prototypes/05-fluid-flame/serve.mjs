// node serve.mjs [port]: the page on a dev server (default 5205). `build` instead of a port writes dist/.
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), game = join(here, '../../game'), pk = join(game, 'packages');
const vite = await import(pathToFileURL(createRequire(join(game, 'package.json')).resolve('vite')).href);
const three = join(game, 'node_modules/three');
const config = {
  configFile: false, root: here, cacheDir: join(here, 'node_modules/.vite'), base: './', logLevel: 'warn',
  resolve: { alias: [
    { find: /^@wizard-sim\/(sim|rules|net)$/, replacement: `${pk}/$1/src/index.ts` }, { find: /^@wizard-sim\/(sim|rules|net)\/(.*)$/, replacement: `${pk}/$1/src/$2.ts` },
    { find: /^three\/addons\/(.*)$/, replacement: `${three}/examples/jsm/$1` }, { find: /^three$/, replacement: `${three}/build/three.module.js` },
  ] },
  build: { outDir: 'dist', emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 9000 },
};
// The published page may not load a .glb or fetch a blob: link, so its models travel as base64 text and their pictures as
// plain images; and of the game's art only what the page asks for goes along.
const SHIM = `<script>
window.createImageBitmap = undefined;   // (three.js then reads a model's pictures as plain images)
const plain = window.fetch;
window.fetch = async (what, how) => {
  const url = what.url ?? String(what);
  if (!url.endsWith('.glb')) return plain(what, how);
  const text = await (await plain(url + '.json')).json();
  return new Response(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)));
};
</script>
`;
if (process.argv[2] === 'build') {
  await vite.build(config);
  const dist = join(here, 'dist'), art = join(dist, 'assets');
  for (const f of readdirSync(art)) {
    if (!/^(index-.*\.js|(fire|glyph|rock|briar|earth|ice|cobble)-.*\.(png|jpg)|(wizard|raider|chieftain|hooker)-.*\.glb)$/.test(f)) { rmSync(join(art, f)); continue; }
    if (f.endsWith('.glb')) { writeFileSync(join(art, f + '.json'), JSON.stringify(readFileSync(join(art, f)).toString('base64'))); rmSync(join(art, f)); }
  }
  const page = join(dist, 'index.html');
  writeFileSync(page, readFileSync(page, 'utf8').replace('<script type="module"', SHIM + '<script type="module"'));
}
else {
  const s = await vite.createServer({ ...config, server: { port: Number(process.argv[2] ?? 5205), strictPort: true, hmr: false, fs: { allow: [join(here, '../..')] } } });
  await s.listen(); console.log('http://localhost:' + s.config.server.port);
}

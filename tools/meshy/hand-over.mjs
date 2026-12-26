// What to run and type on Meshy's agent page, made from what each picture shows. It refuses a building, before any credits.
//
//   node tools/meshy/hand-over.mjs <picture> "<what it shows>" [<picture> "<what it shows>" ...]
//
// The pictures are committed and pushed: the page fetches them from GitHub by the commit. For a sheet, name every thing on
// it: "a drum, a cart and a lamp". Use what it prints as it is: guard.mjs reads the "Shows:" in it where hooks run.
import { execFileSync } from 'node:child_process';
import { basename, dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOW, building } from './guard.mjs';

const args = process.argv.slice(2);
const stop = (why) => { console.error(why); process.exit(1); };
if (!args.length || args.length % 2) stop('usage: node tools/meshy/hand-over.mjs <picture> "<what it shows>" [...]');
const pairs = args.flatMap((a, i) => (i % 2 ? [] : [{ file: a, shows: args[i + 1].replace(/[.\s"`]+/g, ' ').trim() }]));

const found = building(pairs.flatMap((p) => [p.shows, basename(p.file)]));
if (found) stop(`"${found}" is a building. ${HOW}`);

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const commit = git('rev-parse', 'HEAD');
const files = pairs.map((p) => relative(root, resolve(p.file)).replaceAll('\\', '/'));
for (const f of files) try { git('cat-file', '-e', `${commit}:${f}`); } catch { stop(`${f} isn't in the last commit: commit and push it first`); }
if (git('status', '--porcelain', '--', ...files)) stop('a picture has changes that are not committed: the page would get the old one');
if (!git('branch', '-r', '--contains', commit)) stop('push the last commit first: the page fetches the pictures from GitHub');

const shows = `Shows: ${pairs.map((p) => p.shows).join('; ')}.`;
const many = pairs.length > 1;
console.log(`Run in the tab:

// ${shows}
const d = new DataTransfer();
for (const p of ${JSON.stringify(files)}) {
  const r = await fetch('https://raw.githubusercontent.com/magnevan/wizard-sim/${commit}/' + encodeURIComponent(p).replaceAll('%2F', '/'));
  if (!r.ok) throw new Error(p + ': ' + r.status);
  const b = await r.blob();
  d.items.add(new File([b], p.split('/').pop(), { type: /\\.(png|webp)$/.test(p) ? 'image/' + p.slice(-4).replace('.', '') : 'image/jpeg' }));
}
const i = document.querySelector('input[type=file]');
i.files = d.files; i.dispatchEvent(new Event('change', { bubbles: true }));

Then type:

Make ${many ? `${pairs.length} 3D models, one from each of these pictures. Use these pictures as they are` : 'a 3D model from this picture. Use this picture as it is'}: don't generate or edit any images. Use Meshy 7.5 with textures. ${many ? `Make ${pairs.length} models` : 'Make one model'}, then stop. ${shows}`);

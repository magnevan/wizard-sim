// usage: node scripts/fx-hills.mjs (npm run fx-hills --) <recipe|t> [<recipe|t> ...] [--set beams] [options]
// Do spells work on a hillside? Every spell given, drawn in the effects lab (cast3d.html, ?hill=) on level ground and on hills, one row a
// spell and one column a slope, in one labelled sheet. Whatever looks right in the first column and not in another is a bug.
//
//   a recipe:  fire,fire,fire/force|0.4   as in ?spells=: the runes, the cast, the moment (s after it goes off)
//   --set all               the spells of a set below (sprays, beams, arcs, missiles, novas, places, walls, self), or all of them
//   --hills up,down         which columns: level, up, down, north (rising away from the camera), south, crest, hollow
//   --view 13   --tile 400x270   --scene sparse   --name hills   --out shots/fx   --q "hit=1" (any other lab options)
//   --url http://localhost:5199   that dev server (default: the one `npm run fx-serve` keeps, which must be up)
//   --gpu                   draw on the graphics card (default: SwiftShader, as in the cloud)
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launchChrome } from './serve.mjs';
import { takeOpt } from './lab-page.mjs';

const HILLS = { level: '', up: '0.45,0', down: '-0.45,0', north: '0,-0.45', south: '0,0.45', crest: 'crest:1.5:8', hollow: 'crest:-1.5:8' };
const SETS = {
  sprays: 'fire,fire,fire/force|0.6 cold,cold,cold/force|0.6 water,water,water/force|0.6 water,fire,fire/force|0.6 life,life,water/force|0.6',
  beams: 'arcane,arcane,arcane/force|0.6 arcane,fire/force|0.6 arcane,cold/force|0.6 arcane,water/force|0.6 arcane,water,fire/force|0.6 lightning,arcane/force|0.3 life,life/force|0.6',
  arcs: 'lightning,lightning/force|0.15 lightning,fire/force|0.15 lightning,cold/force|0.15 lightning,life/force|0.15',
  missiles: 'earth,earth/force|0.15 earth,earth/force|0.35 earth,fire/force|0.15 earth,earth,cold/force|0.15 earth,water/force|0.15 earth,arcane/force|0.15 earth,water,fire/force|0.15 earth,life/force|0.15 ice,ice,ice/force|0.4',
  novas: 'fire,fire,fire/area|0.2 water,water,water/area|0.2 cold,cold,cold/area|0.2 water,fire,fire/area|0.2 earth,earth,earth/area|0.3 arcane,arcane,arcane/area|0.2 life,life,life/area|0.3 lightning,lightning/area|0.1 ice,ice/area|0.5 lightning,fire/area|0.15',
  places: 'fire,fire,fire/place|0.5 water,water,water/place|0.5 cold,cold,cold/place|0.8 ice,ice/place|0.8 water,fire,fire/place|0.8 earth,earth,earth/place|0.3 arcane,arcane/place|0.5 lightning,lightning/place|0.05 life,life/place|1 earth,fire/place|0.4 earth,water/place|0.4',
  walls: 'shield,earth/drag@1,-2.5|0.6 shield,ice/drag@1,-2.5|0.6 shield/drag@1,-2.5|0.6 shield,fire/drag@1,-2.5|0.6 shield,life/drag@1,-2.5|0.6 sigil,cold/drag@1,-1|1 shield/area|0.6 shield/force|0.2',
  self: 'sigil/self|0.5 sigil,fire/area|1 sigil,fire/force|1.2 sigil,fire,fire/place|1.5 sigil,lightning/place|1 shield,fire/self|0.6 life/self|0.4 fire,fire/weapon|0.15 fire,fire/hold|0.4 fire,fire/burstheld@1,0|-0.1 arcane/ringheld|-0.1 shield,earth/holddrag@1,-2.5|-0.1',
};
const args = process.argv.slice(2);
const gpu = args.includes('--gpu') && !!args.splice(args.indexOf('--gpu'), 1);
const set = takeOpt(args, 'set', ''), hills = takeOpt(args, 'hills', 'level,up,down,north,crest').split(','), view = takeOpt(args, 'view', '13'), tile = takeOpt(args, 'tile', '400x270');
const scene = takeOpt(args, 'scene', 'sparse'), name = takeOpt(args, 'name', set || 'hills'), out = resolve(takeOpt(args, 'out', 'shots/fx')), q = takeOpt(args, 'q', ''), url = takeOpt(args, 'url', 'http://localhost:5199');
const spells = [...args, ...(set === 'all' ? Object.values(SETS) : set.split(',').filter(Boolean).map((s) => SETS[s] ?? '')).flatMap((s) => s.split(' ')).filter(Boolean)];
const odd = [...args.filter((a) => a.startsWith('--')), ...hills.filter((h) => !(h in HILLS))];
if (!spells.length || odd.length) { console.error(`fx-hills: ${odd.length ? `don't know ${odd.join(' ')}` : 'no spells'} (see the file's head)`); process.exit(1); }

const [tw, th] = tile.split('x').map(Number), t0 = performance.now();
const browser = await launchChrome({ headless: true, protocolTimeout: 600000, args: ['--hide-scrollbars', ...(gpu ? ['--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])] });
const page = await browser.newPage();
await page.setViewport({ width: tw, height: th * spells.length });
page.on('pageerror', (e) => console.log('  page error:', e.message));
const cols = [];
for (const h of hills) {
  await page.goto(`${url}/cast3d.html?spells=${encodeURIComponent(spells.join(';'))}&cols=1&tile=${tile}&view=${view}&scene=${scene}${HILLS[h] ? `&hill=${HILLS[h]}` : ''}${q ? `&${q}` : ''}`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction('window.__ready === true', { timeout: 600000, polling: 100 });
  cols.push(await page.evaluate(() => document.querySelector('canvas').toDataURL('image/png')));
}
const sheet = await page.evaluate(async (cols, hills, spells, tw, th) => {
  const c = document.createElement('canvas'), g = c.getContext('2d'), head = 24;
  c.width = tw * cols.length; c.height = head + th * spells.length;
  g.fillStyle = '#101216'; g.fillRect(0, 0, c.width, c.height); g.font = '600 15px system-ui, sans-serif'; g.lineWidth = 3;
  for (let i = 0; i < cols.length; i++) {
    const im = new Image(); im.src = cols[i]; await im.decode(); g.drawImage(im, i * tw, head);
    g.fillStyle = '#e8eaf0'; g.fillText(hills[i], i * tw + 8, 17);
    for (let k = 0; k <= spells.length; k++) { g.fillStyle = '#000'; g.fillRect(i * tw, head + k * th - 1, tw, 2); }
    g.fillRect(i * tw - 1, head, 2, c.height);
  }
  spells.forEach((s, k) => { g.strokeStyle = '#000'; g.fillStyle = '#ffd860'; g.strokeText(s, 8, head + k * th + 20); g.fillText(s, 8, head + k * th + 20); });
  return c.toDataURL('image/png').split(',')[1];
}, cols, hills, spells, tw, th);
mkdirSync(out, { recursive: true });
writeFileSync(join(out, `${name}.png`), Buffer.from(sheet, 'base64'));
console.log(`fx-hills: ${join(out, `${name}.png`)} (${spells.length} spells on ${hills.length} slopes, ${((performance.now() - t0) / 1000).toFixed(0)} s)`);
await browser.close();

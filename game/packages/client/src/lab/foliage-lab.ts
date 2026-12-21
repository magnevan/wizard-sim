/**
 * The foliage lab (foliage.html): procedural plants (world/foliage.ts) on a small stage of the courtyard's stone, a
 * retaining wall with a parapet over paving, at the game's camera, with the wizard for scale. It exists to judge the
 * plants in a scene and against the concept (docs/reference/element-order/area-courtyard-start.jpg).
 * ?x=&z= target (m), ?view=26 (u of ground seen top to bottom), ?pitch=46, ?yaw=0, ?seed=1, ?wind=0 stills the wind,
 * ?sheet=1 shows the sprite sheet instead, ?bare=1 leaves the plants out.
 */
import * as THREE from 'three';
import { foliageStage } from './foliage-stage';
import { Foliage, FOLIAGE_DEBUG, FOLIAGE_TIME, foliageReady, bed, bush, cascade, cone, rng, spriteCanvas, tree, type Pal } from '../world/foliage';
const q = new URLSearchParams(location.search);
const num = (k: string, d: number) => Number(q.get(k) ?? d);
if (q.get('sheet') === '1') {
  const cv = spriteCanvas(); cv.style.cssText = 'background:#2a4a34;width:1024px;height:1024px;image-rendering:pixelated';
  document.body.appendChild(cv); (window as unknown as { __ready: boolean }).__ready = true;
  throw new Error('sheet only');
}

const { renderer, scene, world, lawn, trough, planter, WALL_Z, WALL_H, pending, cam } = await foliageStage();

// ---- the planting ----
FOLIAGE_DEBUG.value = num('debug', 0);
const seed = num('seed', 1);
let nth = 0;
/** One plant: its own seeded builder, placed at (x, y, z) m, turned yaw. */
function plant(x: number, y: number, z: number, grow: (F: Foliage) => void, yaw = 0): THREE.Group {
  const F = new Foliage(rng(seed * 1000 + ++nth)); grow(F);
  const g = F.build(); g.position.set(x, y, z); g.rotation.y = yaw; world.add(g); return g;
}
if (q.get('bare') !== '1') {
  const BZ = WALL_Z + 0.45;
  const t1 = trough(-11, -5.2), t2 = trough(-3.4, 3.4), t3 = trough(5.6, 11);
  plant(-8.1, t1, BZ, (F) => bed(F, { w: 5.6, d: 0.75, blooms: ['pink', 'white', 'lilac'] }));
  plant(0, t2, BZ, (F) => bed(F, { w: 6.6, d: 0.75, blooms: ['lilac', 'pink', 'yellow'], spikes: ['blue'] }));
  plant(8.3, t3, BZ, (F) => bed(F, { w: 5.2, d: 0.75, blooms: ['rose', 'white', 'pink'] }));
  for (const x of [-12, -4.3, 4.5, 12]) { const y = planter(x, WALL_Z + 0.5); plant(x, y, WALL_Z + 0.5, (F) => cone(F, { h: 1.5 + (Math.abs(x) > 6 ? 0.3 : 0) })); }
  // vines over the coping: frame x along the wall, +z out of its face
  const top = WALL_H + 0.15, face = WALL_Z + 0.12;
  plant(-8.2, top, face, (F) => cascade(F, { w: 3.0, drop: 2.2, pal: ['gold', 'green'], bloom: { pal: ['pink'], amount: 0.75 } }));
  plant(0.8, top, face, (F) => cascade(F, { w: 3.6, drop: 2.0, pal: ['green', 'gold'], bloom: { pal: ['lilac', 'pink'], amount: 0.7 } }));
  plant(8.6, top, face, (F) => cascade(F, { w: 1.8, drop: 1.3, pal: ['gold'], clumps: 1 }));
  plant(14.5, WALL_H + 1.07, WALL_Z - 0.1, (F) => cascade(F, { w: 2.6, drop: 2.6, pal: ['green'], bloom: { pal: ['white'], amount: 0.5 } }));
  // the garden corner: lawn, shrubs in bloom, a flowering tree
  const lw = new THREE.Mesh(new THREE.PlaneGeometry(9, 7), lawn); lw.rotation.x = -Math.PI / 2; lw.position.set(-14.5, 0.012, 7.5); lw.receiveShadow = true; world.add(lw);
  const shrubs: [number, number, number, Pal, Pal | null][] = [[-13.6, 5.4, 0.8, 'gold', null], [-11.9, 6.2, 0.6, 'green', 'pink'], [-12.9, 7.6, 0.95, 'gold', 'lilac'],
    [-10.9, 8.2, 0.7, 'gold', null], [-11.2, 5.0, 0.45, 'green', 'white'], [-14.6, 8.8, 0.75, 'green', 'pink'], [-10.4, 6.8, 0.4, 'gold', 'yellow']];
  for (const [x, z, r, pal, bl] of shrubs) plant(x, 0, z, (F) => bush(F, { r, pal: [pal, pal === 'gold' ? 'green' : 'gold'], bloom: bl ? { pal: bl, amount: 0.7 } : undefined }));
  plant(-15.3, 0, 6.4, (F) => tree(F, { h: 3.6, r: 1.4, pal: ['green', 'gold'], bloom: { pal: 'pink', amount: 0.9, size: 0.12 } }));
  // a pair in the open, and a pot
  plant(6.5, 0, 3.2, (F) => bush(F, { r: 0.7, pal: ['gold', 'green'] }));
  plant(8.4, 0, 3.6, (F) => bush(F, { r: 0.5, pal: ['green'], bloom: { pal: 'rose', amount: 0.8 } }));
  { const y = planter(11.2, 2.4, 0.9, 0.5); plant(11.2, y, 2.4, (F) => bed(F, { w: 0.8, d: 0.7, h: 0.5, back: 0, blooms: ['pink', 'white'], spikes: ['blue'] })); }
}

const wind = q.get('wind') !== '0';
if (q.has('t')) FOLIAGE_TIME.value = num('t', 0);   // ?wind=0&t=12.5 holds the wind at that second, for comparing stills
// (scripts/foliage-shot.mjs --frames steps the wind through this to film it)
(window as unknown as { __foliageTime: (t: number) => void }).__foliageTime = (t) => { FOLIAGE_TIME.value = t; renderer.render(scene, cam); };
const loop = () => { if (wind) FOLIAGE_TIME.value = performance.now() / 1000; renderer.render(scene, cam); requestAnimationFrame(loop); };
loop();
renderer.render(scene, cam);   // (compiles the plants' material, which starts the painted sheets loading)
Promise.all(pending).then(() => foliageReady()).then(() => { (window as unknown as { __ready: boolean }).__ready = true; });

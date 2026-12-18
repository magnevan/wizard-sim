import * as THREE from 'three';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import kit from '../../../../../tools/kit/kit.json';
import opening from './kit-opening.json';
import { grow, foliageReady, FOLIAGE_TIME, type Recipe } from './foliage';
import { foliageStage } from './foliage-stage';
import { M } from './kit-render';
import { WEATHER, CLOUD_TIME } from './weather';
import { applyMood, hazeAt, MOOD_U, sunAt } from './mood';
import { cloudify } from './kit-ground';
import { bakeContact, type Crown } from './lamp-bake';
import { modes, type PlantMode } from './plant-modes';
import { costOf, onInRun, RUNS, RUN_FRAMES, SKIP } from '../cost-measure';

const q = new URLSearchParams(location.search), cluster = q.get('cluster') ?? 'all', motion = q.get('motion');
const size = q.get('size') ?? '1920x1200', [w, h] = size.split('x').map(Number);
const stage = await foliageStage([w, h]);
const { renderer, scene, world, cam, target, sun, wizard, frame } = stage;
renderer.domElement.style.cssText = 'width:100vw;height:100vh;object-fit:contain';
const root = new THREE.Group(); world.add(root);
// ?light=game: the opening's light and shade on everything lit, as the game has it (a03 always; motion=night has its own).
const golden = (q.get('light') === 'game' || cluster === 'a03') && motion !== 'night';
const all = cluster === 'all';
const pieces = kit.pieces as unknown as Record<string, { grow: Recipe }>;
// Rebase kit-opening.json offsets from kit units to stage metres, keeping kit-render's seed.
function plantRow(into: THREE.Group, prefix: string, ids: number[], cx: number, cz: number, z = 0, row = 0) {
  for (const id of ids) {
    const it = opening.instances.find(i => i.src === prefix + id)!;
    const g = grow(pieces[it.p].grow, Math.round(it.x * 131 + it.y * 977 + it.h * 53) + row);
    g.position.set((it.x - cx) / M, 0, z + (it.y - cz) / M);
    g.rotation.y = it.rot ?? 0; into.add(g);
  }
}
/** Every grown plant in the opening's view at its walk point A-03 (frame-cost's walk), as it stands there. */
const A03 = { x: 268.36, y: 184.75, view: 30 };   // the view's middle and height (u)
function inView(into: THREE.Group) {
  for (const it of opening.instances) {
    const piece = pieces[it.p], dx = it.x - A03.x, dz = it.y - A03.y;
    if (!piece?.grow || Math.abs(dx) > 20 || dz < -17 || dz > 13) continue;
    const g = grow(piece.grow, Math.round(it.x * 131 + it.y * 977 + it.h * 53));
    g.position.set(dx / M, 0, dz / M); g.rotation.y = Math.atan2(Math.cos(it.rot ?? 0), Math.sin(it.rot ?? 0));   // (as kit-render.ts turns a set piece)
    g.userData.tree = it.p.startsWith('setpiece.tree-'); into.add(g);
  }
}
const CLUSTERS: Record<string, (g: THREE.Group) => void> = {
  // s-yard-10..20 and 47 form the double row along the road.
  bank: (g) => plantRow(g, 's-yard-', [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 47], 291.83, 192),
  // s-gate-east-0 cherry with bushes 3 and 4 at its foot.
  tree: (g) => plantRow(g, 's-gate-east-', [0, 3, 4], 425.2, 238.66),
  // s-yard-31,33,50..52 overlap at the thick end of the next bank.
  shrubs: (g) => plantRow(g, 's-yard-', [31, 33, 50, 51, 52], 259.68, 191),
  // Repeat the s-yard-11..14,47 section at its own row pitch to stress depth.
  deep: (g) => { for (let i = 0; i < 5; i++) plantRow(g, 's-yard-', [11, 12, 13, 14, 47], 293.58, 192, (i - 2) * 1.3, i); },
  a03: inView,
};
// 'all': two rows (the tall tree and deep bed at the back, so they don't hide the rest), each centred, a gap between
// clusters measured from their real extents so nothing overlaps whatever the recipes grow to.
const rows = all ? [['tree', 'shrubs', 'deep'], ['bank']] : [[cluster in CLUSTERS ? cluster : 'bank']];
const GAP = 0.8, box = new THREE.Box3(), placed: Record<string, THREE.Box3> = {};
const built = rows.map((row) => row.map((name) => { const g = new THREE.Group(); CLUSTERS[name](g); return { name, g, b: box.setFromObject(g).clone() }; }));
const depthOf = (row: typeof built[number]) => Math.max(...row.map(({ b }) => b.max.z - b.min.z));
// (the groups sit at the origin, unscaled, so their boxes are in metres). Rows start just in front of the stage's
// wall and each cluster stands at its row's front edge; the camera then centres on the whole layout.
let rowZ = stage.WALL_Z + 0.3;
const layoutZ = rowZ + (built.reduce((s, row) => s + depthOf(row), 0) + GAP * (built.length - 1)) / 2;
for (const row of built) {
  let x = -(row.reduce((s, { b }) => s + b.max.x - b.min.x, 0) + GAP * (row.length - 1)) / 2;
  for (const { name, g, b } of row) {
    g.position.set(x - b.min.x, 0, rowZ + depthOf(row) - b.max.z); x += b.max.x - b.min.x + GAP;
    root.add(g); placed[name] = b.clone().translate(g.position);
  }
  rowZ += depthOf(row) + GAP;
}
// The motions centre on the bank (or the one cluster shown).
const focus = placed.bank ?? Object.values(placed)[0], bankX = (focus.min.x + focus.max.x) / 2, bankZ = (focus.min.z + focus.max.z) / 2;
// ?focus=bank (or any cluster) centres the camera on that cluster, for close-ups.
const aim = placed[q.get('focus') ?? ''];
if (aim) { target.x = (aim.min.x + aim.max.x) / 2 * M; target.z = (aim.min.z + aim.max.z) / 2 * M; }
else if (cluster === 'a03') target.copy(built[0][0].g.position).multiplyScalar(M);   // (the group's origin is A-03)
else if (!q.has('z')) target.z = layoutZ * M;
const VIEW = cluster === 'a03' && !q.has('view') ? A03.view : undefined;
frame(VIEW);
const meshes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>[] = [];
root.traverse(o => { if (o instanceof THREE.Mesh && o.userData.foliage) { meshes.push(o); o.layers.enable(1); } });
const cards = meshes.reduce((s, o) => s + o.geometry.index!.count / 6, 0);
const shades = ['full', 'unlit', 'cutout', 'flat'];
let current = modes[0], active = '';
function select(m: PlantMode, s: string) {
  if (current !== m) { current.undo(root); m.apply(root, cam); current = m; }
  if (active === s) return;
  active = s;
  for (const mat of new Set(meshes.map(o => o.material))) {
    const count = s === 'layers';
    mat.defines = s === 'full' ? {} : { PLANT_SHADE: count ? 4 : shades.indexOf(s) };
    mat.depthTest = mat.depthWrite = !count;
    mat.blending = count ? THREE.AdditiveBlending : THREE.NormalBlending;
    mat.needsUpdate = true;
  }
}
const lookup = (name: string | null) => modes.find(m => m.name === name) ?? modes[0];
let mode = lookup(q.get('mode')), shade = q.get('shade') ?? 'full';
const modeB = lookup(q.get('modeB') ?? 'nearest'), split = q.get('split') === '1';
const hud = document.querySelector('#info')!, label = (m: PlantMode) => m.name + (m.stub ? ' (not built yet)' : '');
if (split) document.body.insertAdjacentHTML('beforeend', '<div style="position:absolute;left:50%;height:100%;border-left:1px solid white"></div>');
const reach = cam.position.distanceTo(target) * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
const pan = new THREE.Vector3(-cam.aspect, -1, 0).applyQuaternion(cam.quaternion);
const origin = target.clone(), fire = new THREE.PointLight(0xff6a20, 3.5, 6 * M); // fire-floor.ts at ignition (its 6 m reach in the scene's u)
if (motion === 'night') { applyMood('night', stage); scene.add(fire); }
const sunTo = golden ? goldenLight() : undefined;
/** The golden mood with its leaf, contact and cloud shade, baked as View3D.setMood does; returns the sun's place. */
function goldenLight(): () => void {
  const m = applyMood('golden', stage), size = 80 * M, boxAt: [number, number, number, number] = [-size / 2, -size / 2, size, size];
  const place = () => { sunAt(m, target, sun.position); sun.target.position.copy(target); hazeAt(scene, world, 0, sun.position, target, M); };
  place(); world.updateMatrixWorld(true);
  const trees: THREE.Object3D[] = []; root.traverse(o => { if (o.userData.tree) trees.push(o); });
  const crowns = trees.map((t): Crown => {
    const b = new THREE.Box3().setFromObject(t);
    return { x: (b.min.x + b.max.x) / 2, z: (b.min.z + b.max.z) / 2, r: Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2, top: b.max.y, foot: b.min.y, under: b.min.y + 0.4 * (b.max.y - b.min.y) };
  });
  MOOD_U.mdHeight.value = bakeContact(renderer, scene, world, boxAt, trees, crowns, sun.position.clone().sub(target).normalize(), [], [world]).texture;
  MOOD_U.mdHBox.value.set(boxAt[0], boxAt[1], 1 / size, 1 / size);
  cloudify(world);
  for (let i = 0; i < 8; i++) scene.add(new THREE.PointLight(0xffffff, 0));   // the spell effects' pool of lights, unlit
  return place;
}
if (motion === 'wind') WEATHER.wind.value = 4;
function pose(t: number) {
  FOLIAGE_TIME.value = CLOUD_TIME.value = t;
  const p = Math.min(t / 4, 1);
  target.copy(origin);
  if (motion === 'pan') target.addScaledVector(pan, reach * p);
  frame(motion === 'pull' ? 26 + 14 * p : VIEW); sunTo?.();
  if (motion === 'sun') sun.position.x += 60 * t / 6;
  fire.position.set((bankX + 10 * p - 5) * M, 1.2 * M, (bankZ + 0.6) * M);   // the scene's u, not the stage's metres
  if (q.get('walk') === '1') {
    stage.walk(t * 2.5);
    wizard.position.set(bankX, 0, bankZ + 3.2 * Math.cos(t * Math.PI / 2));
    wizard.rotation.y = p < 0.5 ? Math.PI : 0;
  }
}

// Match the game's world pass. OutputPass resolves the linear image for the lab canvas.
const msaa = 4, rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: msaa });
const output = new OutputPass(); output.renderToScreen = true;
renderer.info.autoReset = false;
function draw(compare = false) {
  renderer.info.reset();
  renderer.setRenderTarget(rt);
  if (compare) {
    rt.scissorTest = true;
    rt.scissor.set(0, 0, w >> 1, h); renderer.setRenderTarget(rt); renderer.render(scene, cam);
    select(modeB, shade);
    rt.scissor.set(w >> 1, 0, w - (w >> 1), h); renderer.setRenderTarget(rt); renderer.render(scene, cam);
    rt.scissorTest = false;
  } else renderer.render(scene, cam);
  output.render(renderer, rt, rt, 0, false);
}
function layers() {
  select(mode, 'layers');
  const bg = scene.background; scene.background = new THREE.Color(0);
  cam.layers.set(1); renderer.setRenderTarget(rt); renderer.render(scene, cam);
  const pixels = new Uint16Array(w * h * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, w, h, pixels);
  let sum = 0, covered = 0;
  for (let i = 0; i < pixels.length; i += 4) if (pixels[i]) { sum += THREE.DataUtils.fromHalfFloat(pixels[i]); covered++; }
  cam.layers.set(0); scene.background = bg;
  return sum / covered;
}
await Promise.all(stage.pending);
pose(0); draw(); await foliageReady();
const overdraw = layers();
const gl = renderer.getContext() as WebGL2RenderingContext, debug = gl.getExtension('WEBGL_debug_renderer_info');
const gpuName: string = gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
const ext = !/swiftshader/i.test(gpuName) && gl.getExtension('EXT_disjoint_timer_query_webgl2');
const tick = () => new Promise(requestAnimationFrame);
let measuring = false;
async function measure({ modes: names = [mode.name, modeB.name] } = {}) {
  if (measuring) throw Error('Measurement in progress');
  measuring = true;
  const results = [];
  const base = { m: lookup(names[0]), s: shade, visible: true };
  type State = typeof base;
  const name = (a: State) => a.visible ? a.m.name + '/' + a.s : 'off';
  async function pair(a: State, b: State) {
    const runs = [];
    for (let k = 0; k < RUNS; k++) {
      const on = onInRun(k), state = on ? a : b;
      select(state.m, state.s); root.visible = state.visible;
      const cpu: number[] = [], gpu: number[] = [], queries: WebGLQuery[] = [];
      for (let i = 0; i < RUN_FRAMES; i++) {
        await tick();
        const query = ext && i >= SKIP && gl.createQuery();
        if (query) gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
        const start = performance.now(); draw();
        if (i >= SKIP) cpu.push(performance.now() - start);
        if (query) { gl.endQuery(ext.TIME_ELAPSED_EXT); queries.push(query); }
      }
      if (ext && queries.length) {
        for (let i = 0; i < 60 && !gl.getQueryParameter(queries.at(-1)!, gl.QUERY_RESULT_AVAILABLE); i++) await tick();
        const valid = !gl.getParameter(ext.GPU_DISJOINT_EXT);
        for (const query of queries) {
          if (valid && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) gpu.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
          gl.deleteQuery(query);
        }
      }
      runs.push({ on, cpu, gpu, calls: renderer.info.render.calls, tris: renderer.info.render.triangles });
    }
    return { a: name(a), b: name(b), ...costOf(runs) };
  }
  try {
    pose(0); select(base.m, shade); draw();
    const { calls, triangles: tris } = renderer.info.render;
    results.push(await pair(base, { ...base, visible: false }));
    for (const n of names.slice(1)) results.push(await pair(base, { ...base, m: lookup(n) }));
    for (const s of shades.slice(1)) results.push(await pair({ ...base, s }, { ...base, s: 'full' }));
    return { cluster, mode: base.m.name, shade, size, msaa, gpuName, calls, tris, cards, overdraw, results };
  } finally { root.visible = true; measuring = false; show(0); }
}
let last = performance.now(), fps = 0;
function show(t: number) {
  pose(t);
  const count = q.get('overdraw') === '1';
  select(mode, count ? 'layers' : shade);
  const bg = scene.background, exposure = renderer.toneMappingExposure;
  if (count) { cam.layers.set(1); scene.background = null; renderer.toneMappingExposure = 0.035; }
  draw(split && !count);
  scene.background = bg; cam.layers.set(0); renderer.toneMappingExposure = exposure;
  const now = performance.now();
  fps = fps * 0.9 + 100 / Math.max(1, now - last); last = now;
  hud.textContent = `${cluster} · M ${label(mode)}${split ? ' | ' + label(modeB) : ''} · S ${shade} · ${fps.toFixed()} fps · ${cards} cards · ${overdraw.toFixed(1)} layers`;
}
addEventListener('keydown', e => {
  if (measuring) return;
  if (e.code === 'KeyM') mode = modes[(modes.indexOf(mode) + 1) % modes.length];
  if (e.code === 'KeyS') shade = shades[(shades.indexOf(shade) + 1) % shades.length];
});
const start = performance.now();
function loop() {
  if (!measuring) show(q.has('t') ? Number(q.get('t')) : ((performance.now() - start) / 1000) % (motion === 'sun' ? 6 : 4));
  requestAnimationFrame(loop);
}
show(Number(q.get('t')));
if (q.has('capture')) hud.remove(); else loop();
Object.assign(window, { plantBench: { measure, show, gpuName, overdraw }, __ready: true });

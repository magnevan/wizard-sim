/**
 * The page: the game's own wizard, goblins, camera, light and sim, with the flamethrower, the Fire nova and the Fire burst drawn as today or by the fluid
 * solver (fluid.ts), switched live. The spell itself is the sim's either way. README.md says how to run it.
 */
import * as THREE from 'three';
import { AIM_UNIT, ARCH, BTN, CELL, EL, KEYED_EL, KIND, MAX_SEATS, NO_INPUT, PHASE, QUEUE_MAX, SURF, ZONE, atan2Turns, createWorld, devRefillRunes, devSpawnEnemy, devStage, quantize, specOf, step, type World } from '@wizard-sim/sim';
import { setupStage } from '../../game/packages/client/src/world/kit-render';
import { Spells3D } from '../../game/packages/client/src/view3d/spells3d';
import { Bodies3D } from '../../game/packages/client/src/view3d/bodies';
import { setSceneOrigin } from '../../game/packages/client/src/view3d/scene-map';
import { FOV, PITCH } from '../../game/packages/client/src/view3d/camera3d';
import { liveModel, liveSlugs, setLiveClock } from '../../game/packages/client/src/art/model-pose';
import { fxTexReady } from '../../game/packages/client/src/view3d/fx/tex-ready';
import { isColdBurst, isColdNova, isFireBurst, isFireNova, isLifeNova, isSteamBurst, isSteamNova, isWaterBurst, isWaterNova, burstSpec, inFlight, sprays, type SprayIn } from '../../game/packages/client/src/view3d/fx/from-sim';
import { flames } from '../../game/packages/client/src/view3d/burning';
import { CampfireView } from '../../game/packages/client/src/view3d/campfire';
import { sprayDrop } from '../../game/packages/client/src/spray-drop';
import { FluidFlame, LOOK, type Body, type Emit, type Ground, type Kind } from './fluid';
import floorUrl from '../../game/content/generated/textures/cobble.png?url';

type Spell = 'spray' | 'nova' | 'burst' | 'patch' | 'ball' | 'camp';
const SPELLS: readonly Spell[] = ['spray', 'nova', 'burst', 'patch', 'ball', 'camp'];
const KINDS: readonly Kind[] = ['fire', 'frost', 'steam', 'water', 'life'];
/** What each element has on the page, and the runes it queues in turn. */
const HAS: Record<Kind, readonly Spell[]> = { fire: SPELLS, frost: ['spray', 'nova', 'burst', 'patch'], steam: ['spray', 'nova', 'burst', 'patch'], water: ['spray', 'nova', 'burst'], life: ['spray', 'nova'] };
const RUNES: Record<Kind, readonly number[]> = { fire: [EL.fire], frost: [EL.cold], steam: [EL.fire, EL.water], water: [EL.water], life: [EL.life, EL.water] };
const q = new URLSearchParams(location.search), FILM = q.has('film');
const $ = (id: string): HTMLElement => document.getElementById(id)!;
let fluid = q.get('look') !== 'today', runes = Number(q.get('runes') ?? 3), spell = (q.get('spell') ?? 'spray') as Spell, kind = (q.get('el') ?? 'fire') as Kind, firing = true, touched = false;
for (const [k, v] of q) if (k in LOOK) (LOOK as Record<string, number>)[k] = Number(v);

const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: FILM, powerPreference: 'high-performance' });
$('view').appendChild(renderer.domElement);
const scene = new THREE.Scene(), sun = setupStage(renderer, scene);
const floorMat = new THREE.MeshStandardMaterial({ roughness: 0.92 }), floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), floorMat);
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const cam = new THREE.PerspectiveCamera(FOV, 1, 0.5, 500), look = new THREE.Vector3(0, 0.8, 0);
let W = 1, H = 1;
function size(): void {
  W = $('view').clientWidth; H = $('view').clientHeight;
  renderer.setPixelRatio(FILM ? 1 : Math.min(devicePixelRatio, 1.5)); renderer.setSize(W, H);
  cam.aspect = W / H; cam.updateProjectionMatrix();
}
new ResizeObserver(size).observe($('view')); size();
function place(w: World): void {
  // the game's camera; a tall phone sees as much ground across as it can
  const view = FILM ? Number(q.get('view') ?? 16) : Math.min(30, Math.max(17, 17 / Math.max(0.55, W / H))), dist = (view * Math.sin(PITCH)) / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
  look.set(w.bodies.x[0] + (FILM ? 3.5 : 0), 0.8, w.bodies.y[0]);
  cam.position.set(look.x, look.y + Math.sin(PITCH) * dist, look.z + Math.cos(PITCH) * dist); cam.lookAt(look); cam.updateMatrixWorld();
  sun.position.copy(look).add(new THREE.Vector3(-30, 40, 22)); sun.target.position.copy(look);
}

const [tex] = await Promise.all([new THREE.TextureLoader().loadAsync(floorUrl), ...liveSlugs().filter((s) => /^(wizard|raider|brute|chieftain|hooker)/.test(s)).map((s) => liveModel(s).catch(() => null)), fxTexReady()]);
tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.repeat.set(20, 20);
floorMat.map = tex; floorMat.needsUpdate = true;
setSceneOrigin({ w: 0, h: 0 });
const spells = new Spells3D(scene, () => 0);
await spells.load();
const flame = new FluidFlame();
spells.stage.scene.add(flame.group);

// ---- the sim ---------------------------------------------------------------------------------------------------------
const GOBLINS: [number, number, number][] = [[5, -0.3, ARCH.swarmer], [3.6, 2.6, ARCH.swarmer], [4.6, -3.2, ARCH.swarmer], [-4.6, 1.2, ARCH.brute], [-3.6, -3, ARCH.swarmer], [0.4, 5, ARCH.swarmer], [0.8, -5.2, ARCH.swarmer]];
const w = createWorld(7, 1, { room: 'sanctum', dummies: false });
w.bodies.x[0] = 0; w.bodies.y[0] = 0; w.bodies.face[0] = 0;
if (q.get('foes') !== '0') for (const [x, y, arch] of GOBLINS) { const i = devSpawnEnemy(w, arch, x, y); if (i >= 0) w.bodies.face[i] = atan2Turns(-y, -x); }
w.mode = { ...w.mode, runeMax: (_w, _i, id) => (id > KEYED_EL ? 0 : QUEUE_MAX) };
devStage(w, { hold: true, puppet: -1, goal: null, aim: 0 });
const home = Array.from(w.bodies.x, (x, i) => [x, w.bodies.y[i]]);
const bodies = new Bodies3D(scene), aim = { x: 6, y: 0 }, keys = new Set<string>();
let castAt = 0, now = 0;   // the tick this cast's rune presses began; the tick now
const recast = (): void => { castAt = now; };

/** The i-th rune queued. A fireball is one Earth, then Fire; a healing nova is all Life. */
const rune = (i: number): number => (spell === 'ball' ? (i ? EL.fire : EL.earth) : kind === 'life' && spell === 'nova' ? EL.life : RUNES[kind][i % RUNES[kind].length]);
/** The fewest runes this spell takes. */
const least = (): number => (spell === 'ball' || kind === 'steam' || (kind === 'life' && spell === 'spray') ? 2 : 1);
function input(): ReturnType<typeof quantize> {
  const k = now - castAt, go = 14 + runes * 6, b = w.bodies;
  // until somebody aims, the flame sweeps by itself, with a pause at each end
  const a = Math.sin(now / 60 * 1.5) * 0.75 + Math.sin(now / 60 * 0.47) * 0.5;
  const near = spell === 'patch' ? 3.4 : 6, ax = touched ? aim.x - b.x[0] : Math.cos(a) * near, ay = touched ? aim.y - b.y[0] : Math.sin(a) * near;
  const press0 = firing && k >= 8 && k < 8 + runes * 6 && (k - 8) % 6 === 0 && spell !== 'camp' ? rune((k - 8) / 6) : 0;
  const mx = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0), my = (keys.has('s') ? 1 : 0) - (keys.has('w') ? 1 : 0);
  // a burst is the Weapon button let go; with the aim on yourself it is the nova; a patch is the Area button
  // a fireball charges while Force is held
  if (spell === 'ball') return quantize({ ...NO_INPUT, press0, buttons: firing && k >= go && k < go + 60 ? BTN.force : 0, moveX: mx * 127, moveY: my * 127, aimX: ax / AIM_UNIT, aimY: ay / AIM_UNIT });
  if (spell !== 'spray') return quantize({ ...NO_INPUT, press0, buttons: firing && k >= go && k < go + 6 ? (spell === 'patch' ? BTN.area : BTN.weapon) : 0, moveX: mx * 127, moveY: my * 127, aimX: spell === 'nova' ? 0 : ax / AIM_UNIT, aimY: spell === 'nova' ? 0 : ay / AIM_UNIT });
  return quantize({ ...NO_INPUT, press0, buttons: firing && k >= go ? BTN.force : 0, moveX: mx * 127, moveY: my * 127, aimX: ax / AIM_UNIT, aimY: ay / AIM_UNIT });
}
function tick(): void {
  bodies.beforeStep(w);
  if (spell !== 'spray' || w.seats.phase[0] === PHASE.channel) devRefillRunes(w, 0);
  const mine = input();
  step(w, Array.from({ length: MAX_SEATS }, (_, p) => (p ? NO_INPUT : mine)));
  now++;
  const b = w.bodies;
  // the goblins are there to be flowed round: they heal, and stay where they are
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) { b.hp[i] = b.maxHp[i]; b.x[i] = home[i][0]; b.y[i] = home[i][1]; b.kx[i] = b.ky[i] = 0; b.down[i] = 0; }
  bodies.afterStep(w); spells.afterStep(w); spells.watchFloor(w);
  if (fluid) for (const e of w.events) {
    if (e.who !== 0) continue;
    if (e.kind === 'burst' && { fire: isFireNova, frost: isColdNova, steam: isSteamNova, water: isWaterNova, life: isLifeNova }[kind](burstSpec(w, e, specOf(w, 0)))) flame.start(renderer, { x: e.x, z: e.y, r: e.amount ?? 4.2, face: 0, half: Math.PI, n: runes });
    if (e.kind === 'move' && { fire: isFireBurst, frost: isColdBurst, steam: isSteamBurst, water: isWaterBurst, life: () => false }[kind](e)) flame.start(renderer, { x: e.x, z: e.y, r: e.amount ?? 2.5, face: Math.atan2((e.y2 ?? e.y) - e.y, (e.x2 ?? e.x) - e.x), half: (e.half ?? 0.17) * Math.PI * 2, n: runes });
  }
  // the next nova or burst goes off once this one's smoke has thinned
  if (firing && spell !== 'spray' && now - castAt > (spell === 'patch' ? 420 : spell === 'ball' ? 210 + runes * 6 : 150 + runes * 12)) recast();
  // a cast that ended by itself starts again
  if (firing && spell === 'spray' && now - castAt > 90 && w.seats.phase[0] !== PHASE.channel) recast();
  if (fluid && FILM) flow(1 / 60);
}
const hand = new THREE.Vector3();
/** What seeps from the floor where: the sim's burning cells, or its frost fogs and steam clouds; null for nothing. */
// (from-sim.ts's sprays() leaves healing out)
function healing(): SprayIn | null {
  const s = w.seats, spec = specOf(w, 0);
  if (s.phase[0] !== PHASE.channel || spec.shape !== 'spray' || !spec.heal) return null;
  const x = w.bodies.x[0], z = w.bodies.y[0], n = Math.min(5, spec.sizeN || 1), d = sprayDrop(n, w, 0);
  return { seat: 0, kind: 'water', age: s.chanTicks[0] / 60, n: Math.min(5, spec.power), ...d, x, z, ang: Math.atan2(s.aimY[0], s.aimX[0]), reach: Math.hypot(s.chanEndX[0] - x, s.chanEndY[0] - z), hits: new Float32Array(0), heat: 0 };
}
/** The fireballs in the air, each drawn from where it was last time; one that has ended goes off as a small burst carried on its way. */
const balls = new Map<number, { x: number; z: number; r: number; way: number }>();
let ballWay = 0;
function fireballs(): Emit[] {
  const m = w.missiles, out: Emit[] = [];
  for (const [j, b] of balls) if (!inFlight(w, j)) { balls.delete(j); flame.start(renderer, { x: b.x - Math.cos(b.way) * 0.4, z: b.z - Math.sin(b.way) * 0.4, r: 1.6 + 0.4 * runes, face: b.way, half: 1.5, n: runes }); }
  for (let j = 0; j < m.alive.length; j++) {
    if (!inFlight(w, j) || m.owner[j] !== 0) continue;
    const x = m.x[j], z = m.y[j], was = balls.get(j), way = Math.atan2(m.vy[j], m.vx[j]), r = 0.42 + 0.05 * runes; ballWay = way;
    out.push({ a: [was?.x ?? x, 1.1, was?.z ?? z], b: [x, 1.1, z], r, hot: 1, v: [m.vx[j] * 0.35, 0.3, m.vy[j] * 0.35] });
    balls.set(j, { x, z, r, way });
  }
  return out;
}
/** A camp's fire, as campfire.ts lays it: three tongues over crossed logs. */
const CAMP = { x: 2.6, y: 0.6 };
const campFire = (): Emit[] => [[0, 0, 0.32, 1], [-0.42, 0.08, 0.2, 0.75], [0.4, -0.08, 0.22, 0.75]].map(([x, z, r, hot]) => ({ a: [CAMP.x + x, 0.25, CAMP.y + z], b: [CAMP.x + x, 0.4, CAMP.y + z], r, hot, v: [0, 3.5, 0] }));
function floorFire(): Ground['at'] {
  if (kind === 'water' || kind === 'life') return null;
  const d = w.dims, s = w.surf, z = w.zones;
  if (kind === 'fire') return s.kind.includes(SURF.fire) ? (x, y) => { const c = Math.floor((y + d.h / 2) / CELL) * d.gw + Math.floor((x + d.w / 2) / CELL); return s.kind[c] === SURF.fire ? Math.min(1, s.life[c] / 30) : 0; } : null;
  const on = Array.from(z.type, (t, i) => (t === (kind === 'frost' ? ZONE.frost : ZONE.steam) ? i : -1)).filter((i) => i >= 0);
  return on.length ? (x, y) => Math.max(...on.map((i) => Math.min(1, Math.max(0, z.r[i] - Math.hypot(x - z.x[i], y - z.y[i])) * 1.5) * Math.min(1, z.life[i] / 30))) : null;
}
function flow(dt: number): void {
  const s = kind === 'life' ? healing() : sprays(w).find((x) => x.seat === 0 && x.kind === { fire: 'fire', frost: 'cold', steam: 'scald', water: 'water' }[kind]) ?? null, b = w.bodies, p = bodies.castAt(0, hand);
  const near: Body[] = [];
  for (let i = MAX_SEATS; i < b.kind.length && near.length < 8; i++) if (b.kind[i]) near.push({ x: b.x[i], z: b.y[i], r: b.r[i] * 1.25, h: b.r[i] * 3.6, burn: flames(w, i) });
  // (a wizard who stands in the fire burns too; never while spraying, or they'd be in the way of their own flame)
  if (!s && flames(w, 0) && near.length < 8) near.push({ x: b.x[0], z: b.y[0], r: b.r[0] * 1.25, h: 1.9, burn: flames(w, 0) });
  flame.step(renderer, dt, s, p ? [p.x, p.y, p.z] : null, near, 0, kind, spell === 'camp' ? { at: null, x: CAMP.x, z: CAMP.y, emits: campFire(), cell: 0.1, life: 0.85 } : { at: floorFire(), x: b.x[0] + (spell === 'ball' ? Math.cos(ballWay) * 4 : 0), z: b.y[0] + (spell === 'ball' ? Math.sin(ballWay) * 4 : 0), emits: spell === 'ball' ? fireballs() : [], life: spell === 'ball' ? 0.45 : undefined });
}
const camp = new CampfireView(scene, spells.stage.scene), campWorld = { def: { markers: [{ kind: 'fire', id: 'fire', ...CAMP }] } } as unknown as World;
const HIDE = /^spray\.(smoke|glow|puffs|core|embers)$|^wave\.(gas|smoke|embers|sparks)$|^spray\.(cold|steam|water)\.(glow|puffs|core|wisps|gas|sheet|beads|splashFoam)$|^life\.(beam(\..*)?|ring)$|^water\.foam$|^missile\.fire|^floor\.(gas|smoke)$|^statuses\.burn$|^steam\.puffs$|^(fog|steamcloud)\.mist$/;
function draw(): void {
  place(w);
  const t = w.clock[0] / 60;
  setLiveClock(() => t);
  bodies.update(spells.statusView(w, t), 0, t * 1000, (x, y) => new THREE.Vector3(x, 0, y));
  spells.frame(w, t, { alpha: 0, localSeat: 0, cam, weaponAt: (i) => bodies.weaponAt(i), weaponBase: (i) => bodies.weaponBase(i), guardAt: (i) => bodies.guardAt(i), staffTip: (i) => bodies.staffTip(i), wardMesh: (i) => bodies.wardMesh(i), castAt: (i) => { const p = bodies.castAt(i); return p ? [p.x, p.y, p.z] : null; } });
  if (spell === 'camp') camp.sync(campWorld, t, (x, y) => new THREE.Vector3(x, 0, y)); else camp.hide();
  spells.stage.scene.traverse((o) => { if (HIDE.test(o.name)) o.layers.mask = fluid ? 0 : 1;   // (its layers, so the effects' own `visible` is left alone)
    // today's thin line racing ahead of a nova is a drawn circle beside the fluid's ragged front
    if (fluid && o.name === 'wave.ground') ((o as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.uShockA.value = 0;
  });
  // (the frost ring's parts have no names: its powder goes, its ice teeth stay)
  for (const s of (spells.cold as unknown as { slots: { all: Record<'mist' | 'blast' | 'puffs', { mesh: THREE.Object3D }>[] } }).slots.all) for (const k of ['mist', 'blast', 'puffs'] as const) s[k].mesh.layers.mask = fluid ? 0 : 1;
  if (!fluid) flame.group.visible = false;
  spells.render(renderer, scene, cam);
}

// ---- the controls ------------------------------------------------------------------------------------------------------
function show(): void {
  $('today').setAttribute('aria-pressed', String(!fluid)); $('fluid').setAttribute('aria-pressed', String(fluid));
  for (const k of SPELLS) $(k).setAttribute('aria-pressed', String(k === spell));
  $('cast').textContent = firing ? 'Let go' : 'Fire'; $('runes').textContent = `${runes} ${runes === 1 ? 'rune' : 'runes'}`;
  for (const k of KINDS) $(k).setAttribute('aria-pressed', String(k === kind));
  for (const k of SPELLS) $(k).hidden = !HAS[kind].includes(k);
  $('runes').hidden = spell === 'camp';
  $('tint').hidden = !fluid || runes < 4 || kind !== 'fire'; $('tint').textContent = `Hot fire: ${['gold', 'white', 'blue'][LOOK.tint]}`;
}
$('today').onclick = () => { fluid = false; show(); };
$('fluid').onclick = () => { if (!fluid) flame.clear(renderer); fluid = true; show(); };
for (const k of SPELLS) $(k).onclick = () => { if (k !== spell) change(() => { spell = k; }); };
$('cast').onclick = () => { firing = !firing; if (firing) recast(); show(); };
// a new spell or rune count: let go, then cast afresh
function change(what: () => void): void { what(); runes = Math.max(least(), runes); firing = false; show(); setTimeout(() => { firing = true; recast(); show(); }, 350); }
$('runes').onclick = () => change(() => { runes = (runes % 5) + 1; });
for (const k of KINDS) $(k).onclick = () => { if (k !== kind) change(() => { kind = k; if (!HAS[k].includes(spell)) spell = 'spray'; }); };
$('tint').onclick = () => { LOOK.tint = (LOOK.tint + 1) % 3; show(); };
const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.8), hit = new THREE.Vector3();
const point = (e: PointerEvent): void => {
  const r = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), cam);
  if (ray.ray.intersectPlane(ground, hit)) { aim.x = hit.x; aim.y = hit.z; touched = true; $('hint').hidden = true; }
};
renderer.domElement.addEventListener('pointerdown', point);
renderer.domElement.addEventListener('pointermove', point);
addEventListener('keydown', (e) => keys.add(e.key.toLowerCase())); addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
show();

if (FILM) {
  // for film.mjs: the clock stands still until asked
  Object.assign(window, { run: (n: number) => { for (let i = 0; i < n; i++) { tick(); if (i % 4 === 3) draw(); } draw(); }, setFire: (on: boolean) => { firing = on; if (on) recast(); }, setAim: (x: number, y: number) => { aim.x = x; aim.y = y; touched = true; }, LOOK, setFluid: (v: boolean) => { fluid = v; }, // milliseconds a frame, one tick each, waiting for the graphics card (a pixel read back) so that its work counts; [middle, slowest of 20]
    bench: (n: number) => { const gl = renderer.getContext(), px = new Uint8Array(4), ms: number[] = []; for (let i = 0; i < n; i++) { const t = performance.now(); tick(); draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push(performance.now() - t); } ms.sort((x, y) => x - y); return [ms[n >> 1], ms[Math.floor(n * 0.95)]]; },
    gpu: () => { const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; }, grab: () => renderer.domElement.toDataURL('image/jpeg', 0.92).split(',')[1], ready: true });
} else {
  // the average rate of each look while it sprays, over its last 10 seconds: one number to read, not one that jumps about.
  // A change (look, runes, letting go) is given three seconds to settle first, and a stall is not counted: it is a shader being made
  const rate = { Today: [] as number[], Fluid: [] as number[] };
  let last = performance.now(), acc = 0, was = '', settled = last, shown = last;
  const loop = (): void => {
    const t = performance.now(), took = t - last, name = fluid ? 'Fluid' : 'Today', state = `${name} ${runes}${spell}${kind} ${firing}`;
    acc = Math.min(acc + took / 1000, 3 / 60); last = t;
    let n = 0;
    while (acc >= 1 / 60) { acc -= 1 / 60; tick(); n++; }
    if (fluid && n) flow(n / 60);   // one step of air for a drawn frame, however many ticks it covers: a slow device isn't slowed further
    draw();
    if (state !== was) { if (was && was.split(' ')[1] !== runes + spell + kind) rate.Today = [], rate.Fluid = []; was = state; settled = t + 3000; }
    if (firing && t > settled && took < 250) {
      const all = rate[name]; all.push(took);
      while (all.reduce((a, b) => a + b, 0) > 10000) all.shift();
    }
    if (t - shown > 500) {
      shown = t;
      const say = (k: 'Today' | 'Fluid'): string => { const all = rate[k], ms = all.reduce((a, b) => a + b, 0); return `${k} ${ms < 1500 ? '…' : Math.round((all.length * 1000) / ms)}`; };
      $('fps').textContent = `${say('Today')}   ${say('Fluid')}   frames a second${fluid && flame.ms ? `, simulation ${flame.ms.toFixed(1)} ms` : ''}`;
    }
    requestAnimationFrame(loop);
  };
  $('wait').hidden = true;
  loop();
}

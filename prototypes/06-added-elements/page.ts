/**
 * The page: the game's own wizard, sim, light and effects, conjuring one weapon, held shield or glyph with a leading
 * element and up to three added ones, to turn, swing and block with. README.md says how to run it.
 */
import * as THREE from 'three';
import { rules, type Element } from '@wizard-sim/rules';
import { AIM_UNIT, BTN, EL, KEYED_EL, MAX_SEATS, NO_INPUT, QUEUE_MAX, concMax, createWorld, devRefillRunes, elementId, quantize, step, type World } from '@wizard-sim/sim';
import { setupStage } from '../../game/packages/client/src/world/kit-render';
import { Spells3D } from '../../game/packages/client/src/view3d/spells3d';
import { Bodies3D } from '../../game/packages/client/src/view3d/bodies';
import { setSceneOrigin } from '../../game/packages/client/src/view3d/scene-map';
import { FOV, PITCH } from '../../game/packages/client/src/view3d/camera3d';
import { liveModel, liveSlugs, setLiveClock } from '../../game/packages/client/src/art/model-pose';
import { fxTexReady } from '../../game/packages/client/src/view3d/fx/tex-ready';
import floorUrl from '../../game/content/generated/textures/cobble.png?url';

type Kind = 'weapon' | 'shield' | 'glyph';
const KINDS: readonly Kind[] = ['weapon', 'shield', 'glyph'];
/** Every element, in the order in which one leads the others. */
const ORDER = ['life', 'earth', 'ice', 'arcane', 'lightning', 'steam', 'water', 'fire', 'cold'] as const;
type El = (typeof ORDER)[number];
/** Pairs that cancel in the queue, or melt into a third element there. */
const CLASH = ['fire cold', 'water lightning', 'life arcane', 'earth lightning', 'ice fire', 'steam cold', 'steam ice', 'water cold', 'water fire', 'steam water', 'steam fire', 'steam lightning'].map((s) => s.split(' '));
const clash = (a: El, b: El): boolean => CLASH.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
const LEADS: readonly El[] = ['life', 'earth', 'ice', 'arcane', 'lightning'], ADDS: readonly El[] = ['earth', 'ice', 'arcane', 'lightning', 'steam', 'fire', 'water', 'cold'];
const runesOf = (e: El): number[] => rules.runesOf(e as Element).map((r) => elementId(r));
const q = new URLSearchParams(location.search), FILM = q.has('film');
const $ = (id: string): HTMLButtonElement => document.getElementById(id) as HTMLButtonElement;
let kind = (q.get('kind') ?? 'weapon') as Kind, lead = (q.get('lead') ?? 'earth') as El, added = (q.get('add') ?? 'fire,arcane').split(',').filter(Boolean) as El[], close = q.get('zoom') !== 'game', touched = false;

const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: FILM, powerPreference: 'high-performance' });
$('view').appendChild(renderer.domElement);
const scene = new THREE.Scene(), sun = setupStage(renderer, scene);
const floorMat = new THREE.MeshStandardMaterial({ roughness: 0.92 }), floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), floorMat);
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const cam = new THREE.PerspectiveCamera(FOV, 1, 0.5, 500), look = new THREE.Vector3();
let W = 1, H = 1;
function size(): void {
  W = $('view').clientWidth; H = $('view').clientHeight;
  renderer.setPixelRatio(FILM ? Number(q.get('px') ?? 1) : Math.min(devicePixelRatio, 1.5)); renderer.setSize(W, H);
  cam.aspect = W / H; cam.updateProjectionMatrix();
}
new ResizeObserver(size).observe($('view')); size();
function place(): void {
  const wide = W / H, glyph = kind === 'glyph', view = close ? Math.max(glyph ? 5.2 : 4.4, (glyph ? 4.6 : 4.8) / wide) : Math.min(30, Math.max(17, 17 / Math.max(0.55, wide)));
  const dist = (view * Math.sin(PITCH)) / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
  look.set(0, glyph ? 0.2 : 0.9, glyph ? 1.1 : 0.15);
  cam.position.set(look.x, look.y + Math.sin(PITCH) * dist, look.z + Math.cos(PITCH) * dist); cam.lookAt(look); cam.updateMatrixWorld();
  sun.position.copy(look).add(new THREE.Vector3(-30, 40, 22)); sun.target.position.copy(look);
}

const [tex] = await Promise.all([new THREE.TextureLoader().loadAsync(floorUrl), ...liveSlugs().filter((s) => s.startsWith('wizard')).map((s) => liveModel(s).catch(() => null)), fxTexReady()]);
tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.repeat.set(20, 20);
floorMat.map = tex; floorMat.needsUpdate = true;
setSceneOrigin({ w: 0, h: 0 });
const spells = new Spells3D(scene, () => 0);
await spells.load();
const bodies = new Bodies3D(scene), aim = { x: 0.6, y: 3 };

// ---- the sim ---------------------------------------------------------------------------------------------------------
let w: World, castAt = 0, now = 0, pressed = false, actAt = -1e9, wait = 0;
function fresh(): void {
  w = createWorld(7, 1, { room: 'sanctum', dummies: false });
  w.bodies.x[0] = 0; w.bodies.y[0] = 0; w.bodies.face[0] = 0.2;
  w.mode = { ...w.mode, runeMax: (_w, _i, id) => (id > KEYED_EL ? 0 : QUEUE_MAX) };
  spells.reset(); now = 0; castAt = 0; actAt = -1e9;
}
fresh();
const runes = (): number[] => [kind === 'shield' ? EL.shield : EL.sigil, ...[lead, ...added].flatMap(runesOf)];
function input(): ReturnType<typeof quantize> {
  const els = runes(), k = now - castAt, go = 14 + els.length * 6, press0 = k >= 8 && k < 8 + els.length * 6 && (k - 8) % 6 === 0 ? els[(k - 8) / 6] : 0;
  // until somebody drags, the wizard turns to and fro by itself, always about toward the camera, and swings or blocks now and then
  const turn = Math.PI / 2 + Math.sin(now / 60 * 0.8) * 0.85, ax = touched ? aim.x : Math.cos(turn) * 3, ay = touched ? aim.y : Math.sin(turn) * 3;
  let buttons = 0;
  if (kind === 'glyph') return quantize({ ...NO_INPUT, press0, buttons: k >= go && k < go + 24 ? BTN.area : 0, aimX: 0, aimY: 1.5 / AIM_UNIT });
  if (k >= go && k < go + 2) buttons = BTN.weapon;
  else if (k > go + 50) {
    const own = !touched && actAt < 0 && (k - go) % 300 > 200;
    if (kind === 'shield') buttons = pressed || own ? BTN.self : 0;
    else buttons = pressed || now - actAt < 2 || (!touched && actAt < 0 && (k - go) % 240 >= 200 && (k - go) % 240 < 202) ? BTN.force : 0;
  }
  return quantize({ ...NO_INPUT, press0, buttons, aimX: ax / AIM_UNIT, aimY: ay / AIM_UNIT });
}
function tick(): void {
  bodies.beforeStep(w);
  devRefillRunes(w, 0); w.seats.conc[0] = concMax(w, 0);   // (it is here to be looked at: nothing runs out)
  const mine = input(), was = w.bodies;
  step(w, Array.from({ length: MAX_SEATS }, (_, p) => (p ? NO_INPUT : mine)));
  now++; was.x[0] = was.y[0] = 0;
  bodies.afterStep(w); spells.afterStep(w); spells.watchFloor(w);
  // a weapon used up is conjured again
  const has = kind === 'weapon' ? w.seats.weapon[0] : kind === 'shield' ? w.seats.guard[0] : 1;
  wait = has || now - castAt < 120 ? 0 : wait + 1;
  if (wait > 20) { castAt = now; wait = 0; }
}
function draw(): void {
  place();
  const t = w.clock[0] / 60;
  setLiveClock(() => t);
  bodies.update(spells.statusView(w, t), 0, t * 1000, (x, y) => new THREE.Vector3(x, 0, y));
  spells.frame(w, t, { alpha: 0, localSeat: 0, cam, bearersOf: (i) => bodies.bearersOf(i), weaponAt: (i) => bodies.weaponAt(i), weaponBase: (i) => bodies.weaponBase(i), guardAt: (i) => bodies.guardAt(i), staffTip: (i) => bodies.staffTip(i), wardMesh: (i) => bodies.wardMesh(i), castAt: (i) => { const p = bodies.castAt(i); return p ? [p.x, p.y, p.z] : null; } });
  spells.render(renderer, scene, cam);
}

// ---- the controls ------------------------------------------------------------------------------------------------------
const cap = (s: string): string => s[0].toUpperCase() + s.slice(1);
/** Whether `e` can be added to what's there: it leads nothing here, cancels nothing, and five runes is the most. */
const fits = (e: El): boolean => ORDER.indexOf(e) > ORDER.indexOf(lead) && ![lead, ...added].some((o) => clash(e, o)) && added.length < 3 && [lead, ...added, e].flatMap(runesOf).length <= 5;
const buttons = (row: string, els: readonly El[], tap: (e: El) => void): Map<El, HTMLButtonElement> => new Map(els.map((e) => {
  const b = document.createElement('button'); b.textContent = cap(e); b.onclick = () => { tap(e); fresh(); show(); }; $(row).appendChild(b); return [e, b];
}));
const leads = buttons('leads', LEADS, (e) => { lead = e; const old = added; added = []; for (const a of old) if (fits(a)) added.push(a); });
const adds = buttons('adds', ADDS, (e) => { added = added.includes(e) ? added.filter((a) => a !== e) : [...added, e]; });
function show(): void {
  for (const k of KINDS) $(k).setAttribute('aria-pressed', String(k === kind));
  for (const [e, b] of leads) b.setAttribute('aria-pressed', String(e === lead));
  for (const [e, b] of adds) { const on = added.includes(e); b.setAttribute('aria-pressed', String(on)); b.disabled = !on && !fits(e); }
  $('act').hidden = kind === 'glyph'; $('act').textContent = kind === 'shield' ? 'Hold to block' : 'Swing';
  $('zoom').textContent = close ? 'Zoom out' : 'Zoom in';
  $('hint').hidden = touched || kind === 'glyph';
}
for (const k of KINDS) $(k).onclick = () => { kind = k; fresh(); show(); };
$('zoom').onclick = () => { close = !close; show(); };
$('act').onpointerdown = () => { pressed = true; actAt = now; };
for (const e of ['pointerup', 'pointercancel', 'pointerleave'] as const) $('act').addEventListener(e, () => { pressed = false; });
$('act').onclick = (e) => { if (!e.detail) actAt = now; };   // (the keyboard)
$('act').oncontextmenu = (e) => e.preventDefault();
const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.8), hit = new THREE.Vector3();
const point = (e: PointerEvent): void => {
  if (kind === 'glyph' || (e.type === 'pointermove' && !e.buttons && e.pointerType !== 'mouse')) return;
  const r = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), cam);
  if (!ray.ray.intersectPlane(ground, hit)) return;
  const far = Math.hypot(hit.x, hit.z) || 1; aim.x = (hit.x / far) * 3; aim.y = (hit.z / far) * 3; touched = true; $('hint').hidden = true;
};
renderer.domElement.addEventListener('pointerdown', point);
renderer.domElement.addEventListener('pointermove', point);
show();

if (FILM) {
  // for film.mjs: the clock stands still until asked
  Object.assign(window, {
    run: (n: number) => { for (let i = 0; i < n; i++) { tick(); if (i % 8 === 7) draw(); } draw(); },
    set: (k: Kind, l: El, a: El[], near = true) => { kind = k; lead = l; added = a; close = near; fresh(); show(); },
    aimAt: (x: number, y: number) => { aim.x = x; aim.y = y; touched = true; }, act: () => { actAt = now; }, hold: (on: boolean) => { pressed = on; },
    grab: () => renderer.domElement.toDataURL('image/jpeg', 0.92).split(',')[1], ready: true });
} else {
  let last = performance.now(), acc = 0, frames = 0, since = last;
  const loop = (): void => {
    const t = performance.now(); acc = Math.min(acc + (t - last) / 1000, 3 / 60); last = t;
    while (acc >= 1 / 60) { acc -= 1 / 60; tick(); }
    draw(); frames++;
    if (t - since > 2000) { $('fps').textContent = `${Math.round((frames * 1000) / (t - since))} frames a second`; frames = 0; since = t; }
    requestAnimationFrame(loop);
  };
  $('wait').hidden = true;
  loop();
}
$('wait').hidden = true;

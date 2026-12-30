/**
 * What lies on the ground and flies through the air in the last fight of "The supper bell" (sim bell-troll.ts, bell-cook.ts, bell-lids.ts): stew on its way
 * and where it lands, the smell of it on somebody, dust where the troll's fists come down, snow shaken off a ringing link, the trodden line a rush will
 * take, the lids and pots. The marks are shades of the ground itself, faint, since the bodies tell most of it. Nothing here gives light.
 */
import * as THREE from 'three';
import { BELL, BELL_LINK, BELL_PHASE, COOK, MAX_SEATS, RUSHES, TROLL, archesNow, bellSite, burnsNow, cookNow, markerOf, rushNow, sitSwat, smellOf, splashesNow, trollNow, type World } from '@wizard-sim/sim';
import dishUrl from '../../../../content/assets/bell/dish.glb?url';
import lidUrl from '../../../../content/assets/bell/lid.glb?url';
import { modelLoader } from '../world/gltf';
import { moodLit } from '../world/mood';
import { clearOf } from '../world/relief-map';
import { cookAsks, holdsLid } from './bell-people';
import { hash } from './fx/math';
import { simX, simY } from './scene-map';

type Ground = (x: number, y: number) => THREE.Vector3;
const TAU = Math.PI * 2, clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x));
const PUFFS = 110, DROPS = 60, CLODS = 48, FLYING = 12, SPLATS = 8, STAYS = 7;
const UP = new THREE.Vector3(0, 1, 0);

/** A lumpy round shade with no hard edge. `ragged`: a splash of stew, with arms. */
function blot(ragged: number, seed: number): THREE.DataTexture {
  const w = 96, px = new Uint8Array(w * w * 4);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    const u = ((x + 0.5) / w) * 2 - 1, v = ((y + 0.5) / w) * 2 - 1, a = Math.atan2(v, u), edge = 0.74 + ragged * (0.13 * Math.sin(a * 5 + seed) + 0.1 * Math.sin(a * 11 + seed * 2)) + 0.05 * Math.sin(a * 3 + seed), r = Math.hypot(u, v), o = (y * w + x) * 4, n = hash(Math.floor(u * 11) * 3.1 + Math.floor(v * 11) * 7.7 + seed);
    const l = ragged ? 0.78 + 0.3 * n : 1;
    px[o] = px[o + 1] = px[o + 2] = Math.min(255, 235 * l); px[o + 3] = Math.round(255 * clamp((edge - r) / (ragged ? 0.12 : 0.5)));
  }
  const t = new THREE.DataTexture(px, w, w, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
/** Scuffed snow along u, faded at the sides and both ends. */
function track(): THREE.DataTexture {
  const w = 128, h = 48, px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / (w - 1), v = Math.abs((y / (h - 1)) * 2 - 1), foot = hash(Math.floor(x / 5) * 3.3 + Math.floor(y / 4) * 9.1), o = (y * w + x) * 4;
    px[o] = px[o + 1] = px[o + 2] = 255; px[o + 3] = Math.round(255 * clamp((1 - v) / 0.35) * clamp(u / 0.08) * clamp((1 - u) / 0.3) * (foot > 0.5 ? 1 : 0.35));
  }
  const t = new THREE.DataTexture(px, w, h, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
interface Fly { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; size: number; spin: number }

export class BellMarks {
  /** What is lit with the place, and what is drawn over it. */
  readonly solid = new THREE.Group(); private readonly over = new THREE.Group();
  private readonly shades: THREE.Mesh[] = []; private readonly splats: { m: THREE.Mesh; at: number }[] = []; private readonly lane: THREE.Mesh;
  private readonly puffs: THREE.Sprite[] = []; private readonly drops: THREE.InstancedMesh; private readonly clods: THREE.InstancedMesh; private lids: THREE.InstancedMesh | null = null; private readonly dish = new THREE.Group();
  private readonly shards: THREE.Group[] = [];
  private readonly flying: Fly[] = []; private had = new Map<number, number>(); private smelt = new Float64Array(MAX_SEATS); private readonly washed = new Float64Array(MAX_SEATS).fill(-9); private inAir: { x: number; y: number }[] = []; private t = -1; private readonly o = new THREE.Object3D();

  constructor() {
    const soft = blot(0, 1), flat = (map: THREE.Texture, color: string): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ map, color, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const plane = (): THREE.BufferGeometry => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    for (let k = 0; k < 8; k++) this.shades.push(new THREE.Mesh(plane(), flat(soft, '#2b2233')));
    for (let k = 0; k < SPLATS; k++) this.splats.push({ m: new THREE.Mesh(plane(), flat(blot(1, k * 2.7), k % 2 ? '#a8602a' : '#b46c30')), at: -99 });
    this.lane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0), flat(track(), '#3a3550'));
    const puff = blot(0, 4);
    for (let k = 0; k < PUFFS; k++) this.puffs.push(new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, transparent: true, depthWrite: false, rotation: hash(k * 4.7) * TAU })));
    const stew = new THREE.MeshStandardMaterial({ color: '#d9822f', roughness: 0.35, emissive: '#5a2408', emissiveIntensity: 0.35 }); moodLit(stew);
    this.drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), stew, DROPS); this.drops.frustumCulled = false; this.drops.castShadow = true; this.drops.count = 0;
    const earth = new THREE.MeshStandardMaterial({ roughness: 1 }); moodLit(earth);
    this.clods = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), earth, CLODS); this.clods.castShadow = true; this.clods.count = 0;
    for (let k = 0; k < CLODS; k++) this.clods.setColorAt(k, new THREE.Color(k % 3 ? (k % 2 ? '#4c3b2e' : '#64503e') : '#e6ecfb'));
    for (const m of [...this.shades, ...this.splats.map((s) => s.m), this.lane, ...this.puffs, this.drops, this.clods]) { m.raycast = () => {}; m.frustumCulled = false; }
    for (const m of [...this.shades, ...this.splats.map((s) => s.m), this.lane]) m.renderOrder = 1;
    this.over.add(...this.shades, ...this.splats.map((s) => s.m), this.lane, ...this.puffs); this.solid.add(this.drops, this.clods, this.dish, this.over);
    const load = (url: string, use: (s: THREE.Group) => void): void => { void modelLoader().loadAsync(url).then(({ scene }) => { scene.traverse((o) => { const m = o as THREE.Mesh; o.raycast = () => {}; if (m.isMesh) { m.castShadow = m.receiveShadow = true; moodLit(m.material as THREE.Material); } }); use(scene); }).catch((e) => console.warn(`no ${url} to draw`, e)); };
    load(lidUrl, (s) => { s.updateMatrixWorld(true); let src: THREE.Mesh | null = null; s.traverse((o) => { if (!src && (o as THREE.Mesh).isMesh) src = o as THREE.Mesh; }); if (!src) return; const m: THREE.Mesh = src; this.lids = new THREE.InstancedMesh(m.geometry.clone().applyMatrix4(m.matrixWorld), m.material, 24); this.lids.castShadow = this.lids.receiveShadow = true; this.lids.frustumCulled = false; this.lids.raycast = () => {}; this.lids.count = 0; this.solid.add(this.lids); });
    load(dishUrl, (s) => this.dish.add(s));
  }
  /** The pots of fire they drop are the Cook's, small. */
  pots(s: THREE.Group): void { for (let k = 0; k < 10; k++) { const p = s.clone(); p.scale.setScalar(0.42); p.visible = false; this.shards.push(p as THREE.Group); this.solid.add(p); } }

  sync(w: World, alpha: number, drawnAt: (i: number) => readonly [number, number], ground: Ground, headAt: (i: number) => THREE.Vector3 | null, high: number): void {
    const t = (w.clock[0] + alpha) / 60, dt = this.t < 0 || t < this.t ? 0 : Math.min(0.1, t - this.t), site = bellSite(w), cook = cookNow(w), troll = trollNow(w), rush = rushNow(w), o = this.o;
    if (t < this.t || dt === 0 && this.t < 0) { this.flying.length = 0; this.had.clear(); this.inAir = []; for (const s of this.splats) s.at = -99; this.smelt.fill(0); this.washed.fill(-9); }
    this.t = t;
    let np = 0, nd = 0, ns = 0, nc = 0;
    const clod = (x: number, y: number, z: number, s: number, turn: number): void => { if (nc >= CLODS) return; o.position.set(x, y, z); o.rotation.set(turn, turn * 1.7, turn * 0.6); o.scale.set(s, s * 0.7, s * 0.85); o.updateMatrix(); this.clods.setMatrixAt(nc++, o.matrix); };
    const puff = (x: number, y: number, z: number, size: number, opacity: number, color: string): void => { const p = this.puffs[np]; if (!p || opacity < 0.01) return; np++; p.visible = true; p.position.set(x, y, z); p.scale.setScalar(size); p.material.opacity = opacity; p.material.color.set(color); };
    const drop = (x: number, y: number, z: number, s: number): void => { if (nd >= DROPS) return; o.position.set(x, y, z); o.rotation.set(x * 3, y * 2, z); o.scale.set(s, s * 0.85, s); o.updateMatrix(); this.drops.setMatrixAt(nd++, o.matrix); };
    const shade = (x: number, y: number, r: number, opacity: number): void => { const m = this.shades[ns]; if (!m) return; ns++; const g = ground(x, y); m.visible = true; m.position.set(g.x, g.y + clearOf(g.x, g.z) + 0.04, g.z); m.scale.setScalar(r); (m.material as THREE.MeshBasicMaterial).opacity = opacity; };

    // stew on its way: a shade under it that comes together, the lump, and what it leaves
    const air = splashesNow(w);
    for (const q of this.inAir) if (!air.some((a) => a.x === q.x && a.y === q.y)) { const s = this.splats.reduce((a, b) => (b.at < a.at ? b : a)); s.at = t; const g = ground(q.x, q.y); s.m.position.set(g.x, g.y + clearOf(g.x, g.z) + 0.05, g.z); s.m.rotation.y = q.x * 7; }
    this.inAir = air.map(({ x, y }) => ({ x, y }));
    for (const a of air) {
      const to = ground(a.x, a.y).clone(), from = ground(a.fx, a.fy).clone(), y0 = from.y + (cook?.up ? high : 0) + 2.4;
      shade(a.x, a.y, BELL.cook.stew.r * (1.35 - 0.3 * a.k), 0.1 + 0.24 * a.k);
      for (let k = 0; k < 9; k++) { const u = a.k - k * 0.022 - 0.012 * hash(k * 3); if (u < 0) continue; const arc = 4 * 2.6 * u * (1 - u), side = (hash(k * 5.1) - 0.5) * (0.25 + 0.5 * u); drop(from.x + (to.x - from.x) * u + side, y0 + (to.y - y0) * u * u + arc * (1 - 0.3 * u) + (hash(k * 2.3) - 0.5) * 0.3, from.z + (to.z - from.z) * u + (hash(k * 7.9) - 0.5) * 0.4, (k ? 0.11 : 0.34) + 0.12 * hash(k * 1.7)); }
    }
    for (const s of this.splats) {
      const age = t - s.at, on = age < STAYS; s.m.visible = on; if (!on) continue;
      s.m.scale.setScalar(BELL.cook.stew.r * (0.6 + 0.5 * clamp(age * 9))); (s.m.material as THREE.MeshBasicMaterial).opacity = 0.85 * clamp((STAYS - age) / 3);
      const p = s.m.position;
      if (age < 0.45) for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU + s.at, v = 1.6 + 1.6 * hash(k * 3.7); drop(p.x + Math.cos(a) * v * age, p.y + 0.1 + (3.4 + hash(k)) * age - 9 * age * age, p.z + Math.sin(a) * v * age, 0.13 * (1 - age)); }
      for (let k = 0; k < 2; k++) { const u = (t * 0.5 + k * 0.5 + hash(s.at)) % 1; puff(p.x + (k - 0.5) * 0.9, p.y + 0.3 + u * 1.3, p.z, 0.5 + 0.6 * u, 0.22 * Math.sin(u * Math.PI) * clamp((STAYS - age) / 3), '#fff1dc'); }
    }
    // the smell of supper, over whoever has it on them
    for (let s = 0; s < MAX_SEATS; s++) {
      const k = smellOf(w, s), had = this.smelt[s]; this.smelt[s] = k;
      if (!w.seats.active[s]) continue;
      if (had > 0.02 && !k && w.bodies.wet[s] > 0) this.washed[s] = t;
      const [x, y] = drawnAt(s), g = ground(x, y).clone(), gone = (t - this.washed[s]) / 0.9;
      // washed off: it goes up in one puff
      if (gone >= 0 && gone < 1) for (let n = 0; n < 12; n++) { const a = (n / 12) * TAU, far = 0.3 + 1.1 * (1 - (1 - gone) ** 2); puff(g.x + Math.cos(a) * far, g.y + 1.2 + 0.6 * hash(n * 3) + 1.2 * gone, g.z + Math.sin(a) * far * 0.7, 1 + 1.3 * gone, 0.95 * (1 - gone), n % 3 ? '#f4f0ea' : '#e2b273'); }
      if (k <= 0) continue;
      for (let n = 0; n < 7; n++) { const u = (t * 0.5 + n / 7) % 1; puff(g.x + 0.34 * Math.sin(u * 6 + n * 2.1), g.y + 1.5 + u * 2.9, g.z - 0.1, 0.7 + 0.9 * u, 0.7 * Math.sin(u * Math.PI) * (0.35 + 0.65 * k), n % 2 ? '#e0a45c' : '#f6dcae'); }
      for (let n = 0; n < 3; n++) drop(g.x + 0.34 * Math.cos(n * 2.3), g.y + 1.05 + 0.35 * n, g.z + 0.38, 0.09);
    }
    // the troll's fists: earth and snow thrown up out of a dark hollow, and the dust of it
    const lands = (x: number, y: number, age: number, r: number): void => {
      if (age < 0 || age > 1.3) return;
      const g = ground(x, y).clone(), u = Math.min(1, age / 0.9);
      shade(x, y, r * 0.62, 0.55 * clamp((1.3 - age) / 0.6)); shade(x, y, r * 0.3, 0.5 * clamp((1.3 - age) / 0.6));
      for (let k = 0; k < 24; k++) { const a = (k / 24) * TAU + hash(k * 3.1), v = r * (0.7 + 1.1 * hash(k * 5.3)), h = Math.max(0.05, 0.2 + (4 + 5 * hash(k * 2.9)) * age - 11 * age * age); clod(g.x + Math.cos(a) * (0.15 + 1.3 * hash(k * 9.7) + v * Math.min(age, 0.75)), g.y + h, g.z + Math.sin(a) * (0.15 + 1.3 * hash(k * 9.7) + v * Math.min(age, 0.75)) * 0.8, (0.13 + 0.17 * hash(k * 7.7)) * clamp((1.3 - age) * 4), Math.min(age, 0.8) * (4 + 6 * hash(k)) + k); }
      if (u < 1) for (let k = 0; k < 18; k++) { const a = (k / 18) * TAU + hash(k) * 0.4, far = r * (0.25 + 0.85 * (1 - (1 - u) ** 2.5)) * (0.75 + 0.4 * hash(k * 3)); puff(g.x + Math.cos(a) * far, g.y + 0.3 + 1.1 * u * hash(k * 5), g.z + Math.sin(a) * far * 0.8, 1.3 + 1.9 * u, 0.85 * (1 - u) ** 1.2, k % 3 === 0 ? '#5d4f45' : k % 3 === 1 ? '#8b8390' : '#cfd4e6'); }
    };
    if (troll) {
      const [x, y] = drawnAt(troll.i), f = w.bodies.face[troll.i] * TAU;
      if (troll.does === TROLL.batters) { const c = BELL.troll.batter, a = site.arches[troll.arch], n = (troll.t + alpha / 60) % c.s; lands(a.x + BELL_LINK.x, a.y + 1.2, n - c.lands, c.r); if (n > 0.3 && n < c.lands) shade(a.x + BELL_LINK.x, a.y + 1.2, c.r, 0.2 * ((n - 0.3) / (c.lands - 0.3))); }
      if (troll.does === TROLL.store) { const c = BELL.troll.batter, m = markerOf(w.def, 'village-store-wall'); if (m) lands(m.x, m.y + 0.6, ((troll.t + alpha / 60) % c.s) - c.lands, c.r); }
      if (troll.does === TROLL.swats) { const c = BELL.troll.swat, n = troll.t + alpha / 60, ax = x + Math.cos(f) * c.ahead, ay = y + Math.sin(f) * c.ahead; lands(ax, ay, n - c.lands, c.r); if (n > 0.2 && n < c.lands) shade(ax, ay, c.r, 0.2 * ((n - 0.2) / (c.lands - 0.2))); }
      const sit = sitSwat(w); if (sit >= BELL.troll.sit[0]) lands(x, y, sit - BELL.troll.sit[0], 3);
    } else if (w.bell!.state[0] === BELL_PHASE.yard) for (let k = 0; k < 5; k++) { const u = (t * 0.7 + k * 0.2) % 1, g = ground(site.door.x, site.door.y - 1.4); puff(g.x + (hash(k * 3 + Math.floor(t * 0.7 + k * 0.2)) - 0.5) * 2.4, g.y + 0.4 + u, g.z + u * 1.4, 0.6 + 0.9 * u, 0.5 * (1 - u) * (Math.sin(t * 3.1) > -0.2 ? 1 : 0.2), '#f4ead2'); }   // (it eats, and flour comes out at the door)
    // snow off an arch that rings
    archesNow(w, site).forEach((a, k) => { const busy = k === 3 && (cook?.does === COOK.hammers || cook?.does === COOK.pleads), since = busy ? (t * 2.5) % 1 : a.struck >= 0 ? (a.struck + alpha) / 60 : 9; if (since > 0.8) return; const g = ground(a.x, a.y).clone(), u = since / 0.8; for (let n = 0; n < 6; n++) puff(g.x + BELL_LINK.x + (n - 2.5) * 0.75, g.y + 5.6 - 4.6 * u * u - 0.5 * hash(n), g.z + 0.5, 0.35 + 0.4 * u, 0.7 * (1 - u), a.wrapped ? '#e9cf9a' : '#f2f5ff'); });
    // where a rush will go
    this.lane.visible = !!rush && (rush.does === RUSHES.shake || rush.does === RUSHES.run);
    if (rush && this.lane.visible) {
      const run = rush.does === RUSHES.run, m = this.lane, a = ground(rush.x, rush.y).clone(), b = ground(rush.tx, rush.ty).clone(), l = a.distanceTo(b);
      if (l > 1.5) { m.position.set(a.x, a.y + clearOf(a.x, a.z) + 0.05, a.z); m.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x); m.scale.set(run ? l : l * (0.35 + 0.65 * rush.k), 1, 5); (m.material as THREE.MeshBasicMaterial).opacity = 0.34 * (run ? 1 : rush.k); } else m.visible = false;
      if (run) for (const q of [...rush.who.map((r) => r.i), cook!.i]) for (let k = 0; k < 3; k++) { const [x, y] = drawnAt(q), g = ground(x, y), u = (t * 3 + k / 3 + hash(q)) % 1; puff(g.x - Math.cos(rush.face * TAU) * (0.4 + u * 1.5) + (hash(q + k) - 0.5) * 0.7, g.y + 0.15 + u * 0.4, g.z - Math.sin(rush.face * TAU) * (0.4 + u * 1.5), 0.4 + 0.6 * u, 0.6 * (1 - u), '#eef2ff'); }
    }
    this.covers(w, cook, rush, headAt, drawnAt, ground, dt);
    const burns = burnsNow(w); this.shards.forEach((p, k) => { const b = burns[k]; p.visible = !!b; if (!b) return; p.position.copy(ground(b.x, b.y)); p.position.y += 0.22; p.rotation.set(1.2 + hash(b.x) * 0.5, b.y * 3, 0.3); });
    // what it knocked out of his hands
    this.dish.visible = troll?.does === TROLL.laps; if (troll && this.dish.visible) { const f = w.bodies.face[troll.i] * TAU, [x, y] = drawnAt(troll.i), g = ground(x + Math.cos(f) * 2.3, y + Math.sin(f) * 2.3); this.dish.position.copy(g); this.dish.scale.setScalar(1.3); for (let k = 0; k < 5; k++) drop(g.x + 0.45 * Math.cos(k * 1.3), g.y + 0.32, g.z + 0.45 * Math.sin(k * 1.3), 0.24); }
    for (let k = np; k < PUFFS; k++) this.puffs[k].visible = false; for (let k = ns; k < this.shades.length; k++) this.shades[k].visible = false;
    this.clods.count = nc; this.clods.instanceMatrix.needsUpdate = true; this.drops.count = nd; this.drops.instanceMatrix.needsUpdate = true;
  }
  /** The lids: on their heads, or knocked off and on their way. */
  private covers(w: World, cook: ReturnType<typeof cookNow>, rush: ReturnType<typeof rushNow>, headAt: (i: number) => THREE.Vector3 | null, drawnAt: (i: number) => readonly [number, number], ground: Ground, dt: number): void {
    const o = this.o, own = holdsLid(w), on = new Map<number, number>(); let n = 0;
    if (cook?.lid && !cook.up) on.set(cook.i, 1.45);
    for (const r of rush?.who ?? []) if (r.lid) on.set(r.i, 1);
    for (const [i, size] of this.had) if (!on.has(i) && w.bodies.kind[i]) { const [x, y] = drawnAt(i), g = ground(x, y), a = (0.55 + 0.4 * hash(i * 3.7 + w.clock[0])) * TAU; // (as he gives up it lies beside him: everything stops there, and it would hang in the air)
      const last = i === cook?.i && cook.does === COOK.beaten; this.flying.push(last ? { x: g.x - 2.1, y: g.y + 0.09, z: g.z + 0.9, vx: 0, vy: 0, vz: 0, t: 0, size, spin: 0 } : { x: g.x, y: g.y + 2, z: g.z, vx: Math.cos(a) * 5, vy: 8 + 2 * hash(i), vz: Math.sin(a) * 5, t: 0, size, spin: 6 + 5 * hash(i * 2) }); }
    this.had = on;
    while (this.flying.length > FLYING) this.flying.shift();
    if (!this.lids) return;
    for (const [i, size] of on) {
      if (own && i === cook?.i) continue;
      const h = headAt(i), yaw = -w.bodies.face[i] * TAU, runs = rush?.does === RUSHES.run, asks = i === cook?.i && cookAsks(w); if (!h) continue;
      // (pushed back on his head while he pleads: his face and his hands do the asking)
      o.position.set(h.x - (asks ? Math.cos(yaw) * 0.4 : 0), h.y + (asks ? -0.1 : 0.05), h.z + (asks ? Math.sin(yaw) * 0.4 : 0)); o.quaternion.setFromAxisAngle(UP, yaw).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), runs ? -0.4 : asks ? 0.75 : -0.12)); o.scale.setScalar(size * 1.05); o.updateMatrix(); this.lids.setMatrixAt(n++, o.matrix);
    }
    for (let k = this.flying.length - 1; k >= 0; k--) {
      const f = this.flying[k]; f.t += dt; if (f.t > 6) { this.flying.splice(k, 1); continue; }
      const floor = ground(simX(f.x), simY(f.z)).y;
      if (f.y > floor + 0.1 || f.vy > 0) { f.vy -= 18 * dt; f.x += f.vx * dt; f.y = Math.max(floor + 0.08, f.y + f.vy * dt); f.z += f.vz * dt; if (f.y <= floor + 0.09 && f.vy < -4) { f.vy *= -0.3; f.vx *= 0.5; f.vz *= 0.5; } }
      const lies = f.y <= floor + 0.12; o.position.set(f.x, f.y, f.z); o.rotation.set(lies ? 0.1 : f.t * f.spin, f.t * (lies ? 0 : 3), lies ? 0.08 : f.t * f.spin * 0.6); o.scale.setScalar(f.size * clamp((6 - f.t) * 2)); o.updateMatrix(); this.lids.setMatrixAt(n++, o.matrix);
    }
    this.lids.count = n; this.lids.instanceMatrix.needsUpdate = true;
  }
}

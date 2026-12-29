/**
 * The fight for the yoke, drawn (sim furrow-yard.ts): the yoke on the ox's neck and its two halves on the ground, the roots that hold
 * him, the ferns that creep after his legs, and Turid at her barn. Read from the world each frame; only splinters and the ends of a cut
 * root run on the view's clock.
 *
 * What can be struck is told by shape first and colour second. A slack root lies on the ground in bends, thin, dark and half in the
 * earth. A taut one is a hawser: dead straight, lifted off the ground, thick, trembling, its bark burst open over pale wood and its
 * splinters on end, while the earth jumps where it is fast. The yoke shut is wound round with dark roots; open, they hang loose, it stands
 * off his neck and its stones shine. why: design/2026-12-29-the-fight-for-the-yoke, code/2026-12-29-a-root-is-a-rope
 */
import * as THREE from 'three';
import { ARCH, MAX_ROOTS, ROOT_IS, T, YOKE, YOKE_GIFT, YOKE_PHASE, YOKE_TALK, bellTaken, moment, oxNow, rootFrom, rootSide, rootsCut, yokeNow, yokeOn, yokeSite, workAdd, type OxNow, type World, type YokeNow, type YokeSite } from '@wizard-sim/sim';
import brokenUrl from '../../../../content/assets/furrow/yoke-broken.glb?url';
import { instance, litLook, model, pose, type Inst } from '../art/model-pose';
import { tag } from '../census';
import { modelLoader } from '../world/gltf';
import { kitModel } from '../world/kit-render';
import { moodLit } from '../world/mood';
import { BODY_SCALE } from './bodies';
import type { Glow } from './fx/lights';
import { GIVES } from './villagers';
import { hash } from './fx/math';
import { YOKE_AT, type OxModel } from './ox-model';
import { simX, simY } from './scene-map';

type Ground = (x: number, y: number) => THREE.Vector3;
/** The yoke's halves as they fall: u before his chest's middle and over the ground, and their size. */
const NECK = { fore: 1.7, up: 3.6, size: 1.15 } as const;
/** The halves on the ground: u west and south of there, u apart more than they were, u up to the middle of the wood, and how far askew of one another (radians). */
const LIES = { west: 6.8, south: 2.4, apart: 0.3, up: 1.05, askew: 0.14 } as const;
/** Where the roots leave the yoke: the ends of its beam, in its own units (aside, up). */
const ENDS = [1.95, 0.75] as const;
/** A root's rings and the points round each; u thick slack and taut, at its foot; u over the ground that a taut one runs where it is clear of him; u a slack one takes to hang down to the ground. */
const RINGS = 48, ROUND = 7, SLACK = 0.25, TAUT = 0.46, LIFTED = 1.5, HANGS = 2.6;
/** How quickly a root's way round him follows him (1/s). */
const FOLLOWS = 9;
/** s for a root to tighten or go slack in the picture, and for the ends of a cut one to fly back. */
const TIGHTENS = 0.14, FLIES = 0.7;
/** Between two rounds: how many roots tear out of the ground, at least; u from him that those come which nobody cut; u they stand; s from one to the next, s until one stands, and s from when they let go of the ground until the yoke has them. */
const TORN = { least: 6, near: 7.5, tall: 5.2, after: 0.07, stands: 0.55, lets: 1.05, home: 0.7 } as const;
/** Splinters on end on each root, bits in the air at once, and fern leaves over all. */
const SPLINTERS = 14, BITS = 160, LEAVES = 96;
const BARK = new THREE.Color('#2b1b12'), PALE = new THREE.Color('#f0cf8a'), SOIL = new THREE.Color('#4a301e'), HIT = new THREE.Color('#ffffff'), SHINE = new THREE.Color('#7dff8a'), SPARK = new THREE.Color(0.12, 1.7, 0.3);
/** A fern on its way, paler than those of his furrow, and one that has got hold of a leg. */
const CREEPS = new THREE.Color(5, 3.4, 0.7), GRIPS = new THREE.Color(11, 6.2, 0.6);
const TAU = Math.PI * 2;
const clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x));
const smooth = (x: number): number => { const c = clamp(x); return c * c * (3 - 2 * c); };

/** The yoke, a root that can be cut and a fern: bodies to the sim, drawn here. */
export const isYokePart = (arch: number): boolean => arch === ARCH.yoke || arch === ARCH.yokeRoot || arch === ARCH.fern;

/** One root as a bent tube, its points written anew each frame. */
class Rope {
  readonly mesh: THREE.Mesh;
  private readonly pos = new Float32Array((RINGS + 1) * (ROUND + 1) * 3);
  private readonly col = new Float32Array((RINGS + 1) * (ROUND + 1) * 3);
  /** How taut it is drawn, 0 to 1; its health as last seen, and s since it was hit. */
  taut = 0; hp = 1; hit = 9;
  /** The last look at it, for the ends that fly back once it is cut. */
  was: { from: THREE.Vector3; to: THREE.Vector3 } | null = null;
  gone = 9;
  /** Which end of the beam it hangs from, and where it is clear of him, from his chest: both ease over. */
  side = 0; round: THREE.Vector3 | null = null;

  constructor(mat: THREE.Material) {
    const g = new THREE.BufferGeometry(), index: number[] = [];
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    for (let q = 0; q < RINGS; q++) for (let e = 0; e < ROUND; e++) { const a = q * (ROUND + 1) + e, b = a + ROUND + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
    g.setIndex(index);
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.raycast = () => {};
  }

  /** A point of it as it was last laid, `u` along (0 to 1): nearly its middle line. */
  at(u: number): THREE.Vector3 { const v = Math.round(u * RINGS) * (ROUND + 1) * 3; return new THREE.Vector3(this.pos[v], this.pos[v + 1], this.pos[v + 2]); }

  /** Lays it along `at(u)`, `thick(u)` u thick, `pale(u)` of the way from bark to bare wood; `lit(u)`: how much its cracks shine green. */
  lay(at: (u: number, out: THREE.Vector3) => THREE.Vector3, thick: (u: number) => number, pale: (u: number) => number, seed: number, flash: number, lit?: (u: number) => number): void {
    const p = new THREE.Vector3(), n = new THREE.Vector3(), way = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), c = new THREE.Color();
    at(0, p);
    for (let q = 0; q <= RINGS; q++) {
      const u = q / RINGS;
      at(Math.min(1, u + 1 / RINGS), n); way.copy(n).sub(p);
      if (q === RINGS) { at(1, p); at(1 - 1 / RINGS, n); way.copy(p).sub(n); }
      if (way.lengthSq() < 1e-9) way.set(1, 0, 0);
      side.set(-way.z, 0, way.x); if (side.lengthSq() < 1e-9) side.set(1, 0, 0); side.normalize(); up.crossVectors(way.normalize(), side).normalize(); if (up.y < 0) up.negate();
      const r = thick(u), k = pale(u);
      for (let e = 0; e <= ROUND; e++) {
        const a = (e / ROUND) * TAU + u * 5, knot = 1 + 0.2 * Math.sin((e % ROUND) * 2.3 + seed) + 0.13 * Math.sin(q * 1.9 + seed * 3 + (e % ROUND)), v = (q * (ROUND + 1) + e) * 3, ca = Math.cos(a) * r * knot, sa = Math.sin(a) * r * knot;
        this.pos[v] = p.x + side.x * ca + up.x * sa; this.pos[v + 1] = p.y + side.y * ca + up.y * sa; this.pos[v + 2] = p.z + side.z * ca + up.z * sa;
        // (its bark is left in strips along it)
        const strip = (e % ROUND) % 3 === 0 && k > 0 ? 0.25 : 1;
        c.copy(BARK).lerp(PALE, k * strip).multiplyScalar(0.85 + 0.3 * hash(q * 7.1 + (e % ROUND) + seed)).lerp(HIT, flash); if (lit && (e % ROUND) % 3 === 1) c.lerp(SPARK, lit(u)); c.toArray(this.col, v);
      }
      at(Math.min(1, u + 1 / RINGS), p);
    }
    const g = this.mesh.geometry; g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; g.computeVertexNormals();
    this.mesh.visible = true;
  }
}

interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; size: number; colour: THREE.Color }

export class FurrowYardView {
  private readonly group = tag(new THREE.Group(), 'props');
  private readonly folk = tag(new THREE.Group(), 'bodies');
  private readonly ropes: Rope[];
  private readonly neck = new THREE.Group();
  /** The roots wound round the yoke while it is shut, crossing one another. */
  private readonly coils = new THREE.Group();
  private readonly halves = new THREE.Group();
  private readonly shine: THREE.Sprite;
  private readonly over = new THREE.Vector3();
  private readonly splinters: THREE.InstancedMesh;
  private readonly mounds: THREE.InstancedMesh;
  private readonly bits: THREE.InstancedMesh;
  private ferns: THREE.InstancedMesh | null = null;
  private inst: Inst | null = null;
  private face = 0;
  private air: Bit[] = [];
  private owed = 0;
  private open = 0; private hp = 1; private hit = 9; private last = -1;
  private readonly o = new THREE.Object3D();
  /** Scratch for one root at a time. */
  private readonly p1 = new THREE.Vector3(); private readonly p2 = new THREE.Vector3(); private readonly p3 = new THREE.Vector3(); private readonly p4 = new THREE.Vector3();

  constructor(private readonly parent: THREE.Object3D, private readonly ox: OxModel, private readonly glow: Glow) {
    this.group.name = 'furrow-yard';
    const wood = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), plain = (color: THREE.ColorRepresentation): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial({ color, roughness: 0.95 }); moodLit(m); return m; };
    moodLit(wood);
    this.ropes = Array.from({ length: MAX_ROOTS }, () => new Rope(wood));
    const many = (g: THREE.BufferGeometry, m: THREE.Material, n: number): THREE.InstancedMesh => { const i = new THREE.InstancedMesh(g, m, n); i.castShadow = i.receiveShadow = true; i.frustumCulled = false; i.raycast = () => {}; i.count = 0; return i; };
    this.splinters = many(new THREE.ConeGeometry(0.13, 1.35, 4).translate(0, 0.67, 0), plain(PALE), MAX_ROOTS * SPLINTERS);
    this.mounds = many(new THREE.DodecahedronGeometry(0.5, 0), plain(SOIL), MAX_ROOTS * 8);
    this.bits = many(new THREE.TetrahedronGeometry(0.2, 0), plain('#ffffff'), BITS);
    this.bits.setColorAt(0, PALE);
    const dark = plain(BARK);
    for (let k = 0; k < 5; k++) {
      const c = new THREE.Mesh(new THREE.TorusGeometry(0.78 + 0.08 * (k % 2), 0.2 - 0.035 * (k % 3), 6, 16).rotateY(Math.PI / 2 + (k % 2 ? 0.62 : -0.55) + (hash(k) - 0.5) * 0.3), dark);
      c.position.set((k - 2) * 0.72, 1.42, 0); c.castShadow = true; c.raycast = () => {}; this.coils.add(c);
    }
    const dot = document.createElement('canvas'); dot.width = dot.height = 64;
    const g = dot.getContext('2d')!, fade = g.createRadialGradient(32, 32, 0, 32, 32, 32); for (let q = 0; q <= 12; q++) fade.addColorStop(q / 12, `rgba(255,255,255,${((1 - (q / 12) ** 2) ** 4).toFixed(4)})`); /* (it dies away so slowly that no rim shows against the dark of the barn) */ g.fillStyle = fade; g.fillRect(0, 0, 64, 64);
    this.shine = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(dot), color: SHINE, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
    this.shine.position.y = 1.6; this.shine.raycast = () => {};
    this.neck.add(this.coils, this.shine); tag(this.neck, 'props');
    this.folk.scale.setScalar(BODY_SCALE);
    this.halves.visible = false;
    this.group.add(...this.ropes.map((r) => r.mesh), this.halves, this.splinters, this.mounds, this.bits);
    this.ox.yokeAt.add(this.neck);
    void modelLoader().loadAsync(brokenUrl).then(({ scene }) => {
        scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          m.castShadow = m.receiveShadow = true; m.raycast = () => {};
          moodLit(m.material as THREE.Material);
        });
        const parts = ['yoke-broken-left', 'yoke-broken-right'].flatMap((n) => scene.getObjectByName(n) ?? []);
        this.halves.add(...parts);
      }).catch((e) => console.warn('no broken yoke to draw', e));
  }

  hide(): void { this.group.removeFromParent(); this.folk.removeFromParent(); }

  sync(w: World, alpha: number, dt: number, drawnAt: (i: number) => readonly [number, number], ground: Ground): void {
    const y = yokeNow(w), ox = oxNow(w), site = yokeSite(w);
    if (!y || !ox || !site) { this.ox.wear(false); this.hide(); return; }
    if (!this.group.parent) this.parent.add(this.group, this.folk);
    const t = (w.clock[0] + alpha) / 60;
    dt = clamp(dt, 0, 0.1);
    this.turid(w, y, site, t, drawnAt, ground);
    // (the roots end on his neck: none before he is there, but the yoke is sent for at once)
    this.group.visible = this.ox.drawn;
    if (!this.ox.drawn) { this.ox.wear(y.phase < YOKE_PHASE.home); return; }
    // (another fight, or the same one from its start)
    if (t < this.last || t > this.last + 2) { this.air = []; for (const r of this.ropes) { r.gone = 9; r.was = null; r.hp = 1; } }
    this.last = t;
    const chest = ox.bodies[0] >= 0 ? drawnAt(ox.bodies[0]) : ox.chest;
    const m = moment(w), acts = m && (m.name === 'stirs' || m.name === 'uproots') ? m.t : -1;
    if (acts >= 0) this.tear(rootsCut(w), chest, acts, dt, ground); else this.roots(y, ox, chest, t, dt, ground);
    this.yoke(y, ox, chest, site, alpha, t, dt, ground, acts);
    this.fern(y, t, ground);
    this.fly(dt);
  }

  /** A point of the yoke, in its own units, where it is drawn now. */
  private onYoke(aside: number, up: number): THREE.Vector3 { return this.ox.yokeAt.localToWorld(new THREE.Vector3(aside, up, 0)); }

  private throwBit(p: THREE.Vector3, up: number, out: number, colour: THREE.Color, size = 1): void {
    if (this.air.length >= BITS) return;
    const s = this.air.length * 3.7 + p.x * 9.1 + this.last * 60, a = hash(s) * TAU, v = out * (0.4 + 0.6 * hash(s + 1));
    this.air.push({ x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: up * (0.6 + 0.6 * hash(s + 2)), t: 0, size: size * (0.6 + 0.8 * hash(s + 3)), colour });
  }

  private roots(y: YokeNow, ox: OxNow, chest: readonly [number, number], t: number, dt: number, ground: Ground): void {
    this.ox.yokeAt.updateWorldMatrix(true, false);
    const o = this.o, ends = [this.onYoke(-ENDS[0], ENDS[1]), this.onYoke(ENDS[0], ENDS[1])], mid = this.onYoke(0, ENDS[1]), c0 = ground(chest[0], chest[1]).clone();
    let spl = 0, mou = 0;
    this.owed = Math.min(1, this.owed + dt * 22);
    const spray = this.owed >= 1; if (spray) this.owed = 0;
    this.ropes.forEach((rope, k) => {
      const r = y.roots.find((q) => q.k === k), seed = k * 11.3;
      rope.hit += dt;
      if (!r) { this.cutEnds(rope, dt, seed); return; }
      if (r.hp < rope.hp - 1e-3) { rope.hit = 0; const mid = ground((chest[0] + r.x) / 2, (chest[1] + r.y) / 2).clone(); mid.y += LIFTED; for (let q = 0; q < 6; q++) this.throwBit(mid, 6, 5, PALE); }
      rope.hp = r.hp; rope.gone = 0;
      const to = ground(r.x, r.y).clone(), [fx, fy] = rootFrom(ox, k, r.x, r.y), clear = ground(fx, fy).clone().sub(c0), side0 = -rootSide(ox, k, r.x, r.y), ease = 1 - Math.exp(-dt * FOLLOWS);
      const bars = r.is === ROOT_IS.bars, grown = r.is === ROOT_IS.grows ? smooth(r.t / T(YOKE.grows)) : 1;
      if (!rope.round) { rope.round = clear.clone(); rope.side = side0; } else { rope.round.lerp(clear, ease); rope.side += (side0 - rope.side) * ease; }
      rope.taut += clamp((r.taut ? 1 : 0) - rope.taut, -dt / (TIGHTENS * 3), dt / TIGHTENS);
      const k1 = smooth(rope.taut), spare = Math.max(0, r.long - Math.hypot(r.x - chest[0], r.y - chest[1])), bend = bars ? 0.35 : Math.min(2.6, 0.5 + Math.sqrt(spare)) * (1 - k1);
      // from the beam's end past his flank (a bend there only when it goes back along him), then to where it is fast
      const from = rope.side < 0 ? mid.clone().lerp(ends[0], -rope.side) : mid.clone().lerp(ends[1], rope.side), foot = rope.round.clone().add(c0), run = to.clone().sub(foot), long1 = Math.max(0.1, Math.hypot(foot.x - from.x, foot.z - from.z)), long2 = Math.max(0.1, Math.hypot(run.x, run.z)), long = long1 + long2;
      const side = this.p4.set(-run.z, 0, run.x).normalize(), tremble = k1 * 0.07, hangs = Math.min(0.5, HANGS / long);
      // (slack it goes round him; taut it is one straight line from the beam's end)
      const p1 = this.p1, p2 = this.p2;
      const along = (c: number, out: THREE.Vector3): THREE.Vector3 => { const d = clamp(c) * long; if (d < long1) out.lerpVectors(from, foot, d / long1); else out.lerpVectors(foot, to, (d - long1) / long2); return k1 > 0 ? out.lerp(p2.lerpVectors(from, to, clamp(c)), k1) : out; };
      const at = (u0: number, out: THREE.Vector3): THREE.Vector3 => {
        const c = u0 * grown, soft = Math.min(0.05, c, 1 - c);
        along(c - soft, out); along(c + soft, p1); out.lerp(p1, 0.5);
        const wave = Math.sin(clamp((c - hangs) / (1 - hangs)) * Math.PI * 3 + seed) * bend * Math.sin(clamp((c - hangs) / (1 - hangs)) * Math.PI);
        out.addScaledVector(side, wave + Math.sin(t * 71 + c * 9 + seed) * tremble * Math.min(1, c * 6));
        const lies = ground(simX(out.x), simY(out.z)).y, down = smooth((c - 0.9) / 0.1), drops = smooth(c / hangs);
        // (a slack one hangs down to the ground and follows it; a taut one runs straight from the beam to where it is fast)
        const slack = from.y + (lies + (bars ? 0.3 : 0.14) - from.y) * drops, tight = from.y + (to.y + 0.35 - from.y) * c;
        out.y = slack + (tight - slack) * k1 - 0.3 * down + Math.sin(t * 83 + c * 13) * tremble * Math.min(1, c * 6);
        return out;
      };
      const climb = long1 / long;
      const thick = (u: number): number => ((SLACK + (TAUT - SLACK) * k1) * (bars ? 1.1 : 1)) * (0.8 + 0.5 * u);
      rope.lay(at, thick, () => k1, seed, rope.hit < 0.12 ? 0.8 : 0);
      rope.was = { from: foot.clone().setY(foot.y + (k1 > 0.3 ? LIFTED : 0.2)), to: to.clone().setY(to.y + 0.1) };
      at(0.4, rope.was.from);
      if (k1 > 0.05) for (let q = 0; q < SPLINTERS; q++) {
        const u = climb + (1 - climb) * (0.02 + 0.88 * ((q + hash(seed + q)) / SPLINTERS)), a = (hash(seed + q * 3.1) - 0.5) * 2.6;
        at(u, o.position); o.rotation.set(0, Math.atan2(-run.z, run.x), 0, 'YXZ'); o.rotateX(a); o.rotateZ((hash(q + seed) - 0.5) * 1.3); o.scale.setScalar(k1 * (0.7 + 0.7 * hash(seed + q * 5.3)));
        o.updateMatrix(); this.splinters.setMatrixAt(spl++, o.matrix);
      }
      if (grown > 0.9) for (let q = 0; q < 8; q++) {
        const a = (q / 6) * TAU + seed, d = q > 5 ? 0.15 : 0.55 + 0.35 * hash(seed + q) + 0.25 * k1, jump = k1 * 0.12 * Math.abs(Math.sin(t * 34 + q * 2.1));
        o.position.set(to.x + Math.cos(a) * d, to.y + 0.05 + jump, to.z + Math.sin(a) * d); o.rotation.set(q, a, seed); o.scale.setScalar((0.6 + 0.5 * hash(q + seed)) * (1 + 0.35 * k1)); o.updateMatrix(); this.mounds.setMatrixAt(mou++, o.matrix);
      }
      if (spray && k1 > 0.5) { this.throwBit(to, 6, 2.5, SOIL, 1.3); at(climb + (1 - climb) * hash(t * 7 + k) * 0.9, this.p3); this.throwBit(this.p3, 3, 2, PALE); }
    });
    this.splinters.count = spl; this.mounds.count = mou; this.splinters.instanceMatrix.needsUpdate = this.mounds.instanceMatrix.needsUpdate = true;
  }

  /** The world stands still, and the yoke calls in what was cut from it: each root tears out of the ground, stands up in a burst of earth and green sparks, and lets go to fly into the yoke. `t`: s into the moment. */
  private tear(cut: readonly { x: number; y: number }[], chest: readonly [number, number], t: number, dt: number, ground: Ground): void {
    this.ox.yokeAt.updateWorldMatrix(true, false);
    this.splinters.count = this.mounds.count = 0;
    this.owed += dt * 30;
    const spray = this.owed >= 1; if (spray) this.owed = 0;
    const home = this.onYoke(0, 1.2);
    this.ropes.forEach((rope, k) => {
      rope.round = null; rope.was = null; rope.taut = 0; rope.gone = 9; rope.hp = 1;
      const own = cut[k], a = (k / TORN.least) * TAU + 0.5, seed = k * 11.3, x = own ? own.x : chest[0] + Math.cos(a) * TORN.near * (1 + 0.25 * hash(seed)), y = own ? own.y : chest[1] + Math.sin(a) * TORN.near * (1 + 0.25 * hash(seed + 1));
      const s = t - k * TORN.after, up = smooth(s / TORN.stands), flies = clamp((s - TORN.lets) / TORN.home), lead = smooth(flies * 1.5), trail = flies ** 3;
      if (s <= 0 || flies >= 1) { rope.mesh.visible = false; return; }
      const foot = ground(x, y).clone(), tip = this.p1.copy(home).sub(foot).setY(0).normalize().multiplyScalar(1.6 * up).add(foot);
      tip.y += TORN.tall * up; tip.lerp(home, lead);
      const from = this.p2.copy(foot).setY(foot.y - 0.3).lerp(home, trail), bow = this.p3.copy(foot).lerp(tip, 0.35); bow.y = Math.max(foot.y, tip.y) + 1.5 * lead * (1 - trail);
      rope.lay((u, out) => {
        out.copy(from).multiplyScalar((1 - u) ** 2).addScaledVector(bow, 2 * u * (1 - u)).addScaledVector(tip, u * u);
        const sway = 0.45 * up * u * (1 - lead) * Math.sin(t * 13 + u * 5 + seed); out.x += sway; out.z += sway * 0.6;
        return out;
      }, (u) => TAUT * (1.15 - 0.85 * u) * (1 - 0.5 * trail), () => 0.12, seed, 0, (u) => clamp(0.35 + u + 0.25 * Math.sin(t * 16 - u * 9)) * up);
      if (!spray) return;
      if (up < 1) for (let q = 0; q < 3; q++) this.throwBit(foot, 9, 4, SOIL, 1.6);
      this.throwBit(rope.at(hash(t * 9 + k)), 4, 1.5, SPARK, 0.6);
    });
    this.splinters.instanceMatrix.needsUpdate = this.mounds.instanceMatrix.needsUpdate = true;
  }

  /** A cut root's far end whips back into the ground. */
  private cutEnds(rope: Rope, dt: number, seed: number): void {
    const was = rope.was;
    rope.round = null;
    if (!was || rope.taut < 0.3 && rope.gone === 0) { rope.mesh.visible = false; rope.was = null; rope.taut = 0; rope.hp = 1; return; }
    if (rope.gone === 0) for (let q = 0; q < 26; q++) this.throwBit(was.from.clone().lerp(was.to, 0.25 + 0.5 * hash(q + seed)), 8, 6, PALE, 1.4);
    rope.gone += dt; rope.hp = 1;
    const k = rope.gone / FLIES;
    if (k >= 1) { rope.mesh.visible = false; rope.was = null; rope.taut = 0; return; }
    const end = was.to.clone().lerp(was.from, 0.5 * (1 - k)), long = end.distanceTo(was.to);
    rope.lay((u, out) => { out.lerpVectors(end, was.to, u); out.y += Math.sin((1 - u) * Math.PI * 0.8) * long * 0.7 * Math.sin(k * Math.PI) + (1 - u) * long * k * 0.5; out.x += Math.sin(u * 7 + k * 12) * 0.5 * (1 - u); return out; }, (u) => TAUT * (0.4 + 0.8 * u) * (1 - k * 0.6), (u) => 1 - u * 0.5, seed, 0);
  }

  private yoke(y: YokeNow, ox: OxNow, chest: readonly [number, number], site: YokeSite, alpha: number, t: number, dt: number, ground: Ground, acts: number): void {
    const broke = y.phase >= YOKE_PHASE.home, hangs = this.ox.yokeAt;
    this.ox.wear(!broke); this.neck.visible = !broke; this.halves.visible = broke;
    this.hit += dt;
    if (y.hp < this.hp - 1e-4) { this.hit = 0; const p = this.onYoke(0, 1.6); for (let q = 0; q < 3; q++) this.throwBit(p, 5, 5, PALE); }
    this.hp = y.hp;
    this.open += clamp((y.open ? 1 : 0) - this.open, -dt * 5, dt * 4);
    const k = smooth(this.open), beat = 0.5 + 0.5 * Math.sin(t * 5);
    // (its beam lies across his neck, and stands off it and cants when it is open)
    hangs.position.set(YOKE_AT[0], YOKE_AT[1] + k * (0.55 + 0.12 * Math.sin(t * 9)), YOKE_AT[2]);
    hangs.scale.set(1 + 0.16 * k, 1, 1); hangs.rotation.z = k * 0.1 * Math.sin(t * 6) + (this.hit < 0.25 ? Math.sin(this.hit * 50) * 0.14 : 0);
    if (!broke) {
      this.coils.children.forEach((c, q) => { c.scale.setScalar(1.1 + 0.12 * hash(q + 7) + k * 0.3); c.position.y = 1.3 - k * 0.6; c.rotation.set(k * (hash(q + 3) - 0.5) * 1.6, 0, 0); c.visible = k < 0.85; });
      const flash = this.hit < 0.1 ? 1.2 : 0;
      for (const m of this.ox.yokeMats) { m.color.setScalar(0.42 + 0.68 * k); m.emissive.set(flash ? '#ffffff' : '#3fae4a'); m.emissiveIntensity = flash || k * (0.07 + 0.08 * beat); }
      this.shine.material.opacity = k * (0.26 + 0.14 * beat); this.shine.scale.setScalar(6 + beat * 0.8);
      // (it glows as it calls its roots in, the most as they reach it)
      const calls = acts < 0 ? 0 : smooth(acts / 0.4) * (0.6 + 0.4 * smooth((acts - TORN.lets) / TORN.home));
      if (calls > 0) { this.shine.material.opacity = 0.75 * calls; this.shine.scale.setScalar(7 + 2.5 * calls + 0.4 * Math.sin(acts * 23)); }
      this.glow(this.neck.localToWorld(this.over.set(0, 3, 0)), SHINE, Math.max(k * 7, calls * 14), 8.5 + 4 * calls, 1.6);
      return;
    }
    // the two halves slide off his neck to the west and lie flat, broken end to broken end, so that both are one yoke still
    const s = y.phase === YOKE_PHASE.home ? (y.t + alpha) / 60 : 9, fall = Math.min(1, s / 0.7) ** 2;
    this.halves.position.set(0, 0, 0);
    this.halves.children.forEach((h, q) => {
      const side = q ? 1 : -1, g = ground(site.held.x + side * (1.2 + LIES.apart * fall) - LIES.west * fall, site.held.y - NECK.fore + (LIES.south + side * 0.15) * fall);
      h.position.copy(g); h.position.y += (1 - fall) * NECK.up + LIES.up * fall; h.rotation.set(-1.45 * fall, side * LIES.askew * fall, 0, 'YXZ'); h.scale.setScalar(NECK.size);
    });
  }

  /** Each fern creeps as a row of leaves from where it came up to where it has got to, tallest at its head; at his leg it winds up it. */
  private fern(y: YokeNow, t: number, ground: Ground): void {
    if (!this.ferns) {
      let own: THREE.Mesh | null = null;
      kitModel('fern')?.traverse((o) => { if (!own && (o as THREE.Mesh).isMesh) own = o as THREE.Mesh; });
      if (!own) return;   // (asked again next frame)
      const { geometry, material } = own as THREE.Mesh;
      this.ferns = new THREE.InstancedMesh(geometry, material, LEAVES); this.ferns.castShadow = this.ferns.receiveShadow = true; this.ferns.frustumCulled = false; this.ferns.raycast = () => {};
      for (let q = 0; q < LEAVES; q++) this.ferns.setColorAt(q, CREEPS);
      this.group.add(this.ferns);
    }
    const o = this.o;
    let n = 0;
    const put = (x: number, z: number, up: number, wide: number, tall: number, turn: number, lean: number, colour = CREEPS): void => {
      if (n >= LEAVES) return;
      o.position.copy(ground(x, z)); o.position.y += up; o.rotation.set(lean, turn, 0, 'YXZ'); o.scale.set(wide, tall, wide); o.updateMatrix(); this.ferns!.setColorAt(n, colour); this.ferns!.setMatrixAt(n++, o.matrix);
    };
    for (const f of y.ferns) {
      const dx = f.x - f.fromX, dy = f.y - f.fromY, d = Math.hypot(dx, dy) || 1, stir = Math.sin(t * 7 + f.k * 2) * 0.12, tip = f.on ? GRIPS : CREEPS;
      for (let u = 0, q = 0; u < d; u += 1.15, q++) { const k = clamp((d - u) / 7), s = (hash(f.k * 5.1 + q) - 0.5) * 0.7; put(f.fromX + (dx * u) / d - (dy / d) * s, f.fromY + (dy * u) / d + (dx / d) * s, 0, 0.75 - 0.25 * k, 0.95 - 0.35 * k, q * 2.1, 0); }
      for (let q = 0; q < 5; q++) { const a = (q / 5) * TAU + f.k; put(f.x + Math.cos(a) * 0.35, f.y + Math.sin(a) * 0.35, 0, 0.95, 1.5 + 0.35 * Math.sin(t * 9 + q), a, stir, tip); }
      if (f.on) for (let q = 0; q < 3; q++) put(f.x, f.y, 0.9 + q * 0.75, 0.8, 0.85, q * 2.2, stir, tip);
    }
    workAdd('yoke ferns', n);
    this.ferns.count = n; this.ferns.instanceMatrix.needsUpdate = this.ferns.instanceColor!.needsUpdate = true;
  }

  private fly(dt: number): void {
    const o = this.o;
    this.air = this.air.filter((b) => (b.t += dt) < 0.9);
    this.air.forEach((b, n) => {
      b.vy -= 20 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      o.position.set(b.x, b.y, b.z); o.rotation.set(b.t * 9 + n, b.t * 7, 0); o.scale.set(b.size, b.size * (b.colour === PALE ? 2.4 : 1), b.size * (b.colour === PALE ? 0.5 : 1)).multiplyScalar(1 - smooth((b.t - 0.6) / 0.3)); o.updateMatrix();
      this.bits.setMatrixAt(n, o.matrix); this.bits.setColorAt(n, b.colour);
    });
    this.bits.count = this.air.length; this.bits.instanceMatrix.needsUpdate = true; if (this.bits.instanceColor) this.bits.instanceColor.needsUpdate = true;
  }

  private turid(w: World, y: YokeNow, site: YokeSite, t: number, drawnAt: (i: number) => readonly [number, number], ground: Ground): void {
    const m = model('farmwife');
    // (on her land she is still by the road, asking after him, till somebody has his bell)
    this.folk.visible = !w.furrow || bellTaken(w);
    if (!m || !this.folk.visible) return;
    if (!this.inst) {
      this.inst = instance('farmwife', m, litLook);
      this.inst.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true; });
      this.folk.add(this.inst.root);
    }
    // she watches the ox, and whoever has come near her
    let to: readonly [number, number] = oxNow(w)!.chest, d = 9;
    for (let s = 0; s < w.seats.active.length; s++) if (w.seats.active[s]) { const p = drawnAt(s), e = Math.hypot(p[0] - site.turid.x, p[1] - site.turid.y); if (e < d) { d = e; to = p; } }
    const face = Math.atan2(to[1] - site.turid.y, to[0] - site.turid.x);
    this.face += Math.atan2(Math.sin(face - this.face), Math.cos(face - this.face)) * 0.12;
    const says = y.line > 0 && y.lineT < T(YOKE_TALK.stands) && yokeOn(w), move = says && m.clips.has('point') ? 'point' : 'idle';
    this.folk.position.copy(ground(site.turid.x, site.turid.y)); this.folk.updateMatrixWorld(true);
    const clip = m.meta.clips[move].duration, s = y.lineT / 60, k = y.line === YOKE_GIFT ? Math.max(0, Math.min(1, s / GIVES.s, (YOKE_TALK.hands + GIVES.s - s) / GIVES.s)) : 0; // (holding the stone out)
    pose(this.inst, m, { move, t: says ? Math.min(clip - 1e-3, y.lineT / 60) : t % clip, face: this.face, ...(k && { reach: [k, k, GIVES.high, GIVES.apart] as const, stoop: 0.12 * k }), flash: false, hl: 0.07, now: t }, 'furrow turid');
  }
}

/** The view while the yoke is fought: pulled out so the whole yard is in it, and leant to between its middle and the ox. */
export class YardLook {
  private k = 0;
  /** How far he draws it off the yard's middle, eased. */
  private readonly ox = { x: 0, y: 0 };
  frame(w: World, cx: number, cy: number, dt: number): { x: number; y: number; pull: number } {
    const q = yokeNow(w), on = !!q && q.phase !== YOKE_PHASE.waits && (q.phase !== YOKE_PHASE.sleeps || q.t < T(STAYS)), mid = q ? yokeSite(w)!.mid : null, near = on && mid && Math.hypot(cx - mid.x, cy - mid.y) < 30 ? 1 : 0;
    this.k += (near - this.k) * (1 - Math.exp(-clamp(dt, 0, 0.1) * 1.4));
    if (!mid || this.k < 1e-3) { if (!mid) this.k = 0; return { x: 0, y: 0, pull: 1 }; }
    const ox = oxNow(w), e = 1 - Math.exp(-clamp(dt, 0, 0.1) * 1.4), tx = ox ? (clamp(ox.chest[0], mid.x - 20, mid.x + 20) - mid.x) * HIS : 0, ty = ox ? (clamp(ox.chest[1], mid.y - 20, mid.y + 20) - mid.y) * HIS : 0;
    this.ox.x += (tx - this.ox.x) * e; this.ox.y += (ty - this.ox.y) * e;
    return { x: (mid.x + this.ox.x - cx) * LEANS * this.k, y: (mid.y + this.ox.y - cy) * LEANS * this.k, pull: 1 + (PULLS - 1) * this.k };
  }
}
/** s that the view stays out once he sleeps. */
const STAYS = 8;
/** The share of the way there that the view leans, how far out it pulls, and how much of the ox's way from the yard's middle it goes with him. */
const LEANS = 0.6, PULLS = 1.36, HIS = 0.5;

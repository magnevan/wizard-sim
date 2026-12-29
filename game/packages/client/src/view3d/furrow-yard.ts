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
import { ARCH, MAX_ROOTS, ROOT_IS, T, YOKE, YOKE_PHASE, YOKE_TALK, oxNow, rootFrom, yokeNow, yokeOn, yokeSite, type OxNow, type World, type YokeNow, type YokeSite } from '@wizard-sim/sim';
import brokenUrl from '../../../../content/assets/furrow/yoke-broken.glb?url';
import yokeUrl from '../../../../content/assets/furrow/yoke.glb?url';
import { instance, litLook, model, pose, type Inst } from '../art/model-pose';
import { tag } from '../census';
import { modelLoader } from '../world/gltf';
import { kitModel } from '../world/kit-render';
import { moodLit } from '../world/mood';
import { BODY_SCALE } from './bodies';
import { hash } from './fx/math';
import { simX, simY } from './scene-map';

type Ground = (x: number, y: number) => THREE.Vector3;
/** Where the yoke sits on him: u before his chest's middle and over the ground, and its size. */
const NECK = { fore: 1.7, up: 4.55, size: 1.1 } as const;
/** A root's rings and the points round each; u thick slack and taut, at its foot; u over the ground that a taut one runs; u it climbs his shoulder in. */
const RINGS = 40, ROUND = 7, SLACK = 0.33, TAUT = 0.46, LIFTED = 1.05, CLIMBS = 2.4;
/** s for a root to tighten or go slack in the picture, and for the ends of a cut one to fly back. */
const TIGHTENS = 0.14, FLIES = 0.7;
/** Splinters on end on each root, bits in the air at once, and fern leaves over all. */
const SPLINTERS = 14, BITS = 160, LEAVES = 96;
/** u the ox sinks as he lies down, and s it takes. */
const LIES = { sinks: 2.3, takes: 2.2 } as const;
const BARK = new THREE.Color('#2b1b12'), PALE = new THREE.Color('#f6dfa6'), SOIL = new THREE.Color('#4a301e'), HIT = new THREE.Color('#ffffff'), SHINE = new THREE.Color('#7dff8a');
const TAU = Math.PI * 2;
const clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x));
const smooth = (x: number): number => { const c = clamp(x); return c * c * (3 - 2 * c); };

/** How far the ox has gone down on his side, 0 to 1: the ox's own view lowers him by it. */
export function oxLies(w: World, alpha: number): number {
  const y = yokeNow(w);
  return y?.phase === YOKE_PHASE.sleeps ? smooth((y.t + alpha) / 60 / LIES.takes) : 0;
}
/** The yoke, a root that can be cut and a fern: bodies to the sim, drawn here. */
export const isYokePart = (arch: number): boolean => arch === ARCH.yoke || arch === ARCH.yokeRoot || arch === ARCH.fern;
export const OX_SINKS = LIES.sinks;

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

  constructor(mat: THREE.Material) {
    const g = new THREE.BufferGeometry(), index: number[] = [];
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    for (let q = 0; q < RINGS; q++) for (let e = 0; e < ROUND; e++) { const a = q * (ROUND + 1) + e, b = a + ROUND + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
    g.setIndex(index);
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.raycast = () => {};
  }

  /** Lays it along `at(u)`, `thick(u)` u thick, `pale(u)` of the way from bark to bare wood. */
  lay(at: (u: number, out: THREE.Vector3) => THREE.Vector3, thick: (u: number) => number, pale: (u: number) => number, seed: number, flash: number): void {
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
        const strip = (e % ROUND) % 3 === 0 && k > 0 ? 0.55 : 1;
        c.copy(BARK).lerp(PALE, k * strip).multiplyScalar(0.85 + 0.3 * hash(q * 7.1 + (e % ROUND) + seed)).lerp(HIT, flash); c.toArray(this.col, v);
      }
      at(Math.min(1, u + 1 / RINGS), p);
    }
    const g = this.mesh.geometry; g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; g.computeVertexNormals();
    this.mesh.visible = true;
  }
}

interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; size: number; pale: boolean }

export class FurrowYardView {
  private readonly group = tag(new THREE.Group(), 'props');
  private readonly folk = tag(new THREE.Group(), 'bodies');
  private readonly ropes: Rope[];
  private readonly neck = new THREE.Group();
  /** The roots wound round the yoke while it is shut. */
  private readonly coils = new THREE.Group();
  private readonly halves = new THREE.Group();
  private readonly shine: THREE.Sprite;
  private readonly light = new THREE.PointLight(0x7dff8a, 0, 14, 1.6);
  private readonly stones: THREE.MeshStandardMaterial[] = [];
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

  constructor(private readonly parent: THREE.Object3D) {
    this.group.name = 'furrow-yard';
    const wood = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), plain = (color: THREE.ColorRepresentation): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial({ color, roughness: 0.95 }); moodLit(m); return m; };
    moodLit(wood);
    this.ropes = Array.from({ length: MAX_ROOTS }, () => new Rope(wood));
    const many = (g: THREE.BufferGeometry, m: THREE.Material, n: number): THREE.InstancedMesh => { const i = new THREE.InstancedMesh(g, m, n); i.castShadow = i.receiveShadow = true; i.frustumCulled = false; i.raycast = () => {}; i.count = 0; return i; };
    this.splinters = many(new THREE.ConeGeometry(0.11, 0.85, 4).translate(0, 0.42, 0), plain(PALE), MAX_ROOTS * SPLINTERS);
    this.mounds = many(new THREE.DodecahedronGeometry(0.5, 0), plain(SOIL), MAX_ROOTS * 8);
    this.bits = many(new THREE.TetrahedronGeometry(0.2, 0), plain('#ffffff'), BITS);
    this.bits.setColorAt(0, PALE);
    const dark = plain(BARK);
    for (let k = 0; k < 5; k++) {
      const c = new THREE.Mesh(new THREE.TorusGeometry(0.78 + 0.08 * (k % 2), 0.17, 6, 16).rotateY(Math.PI / 2 + (hash(k) - 0.5) * 0.9), dark);
      c.position.set((k - 2) * 0.72, 1.42, 0); c.castShadow = true; c.raycast = () => {}; this.coils.add(c);
    }
    const dot = document.createElement('canvas'); dot.width = dot.height = 64;
    const g = dot.getContext('2d')!, fade = g.createRadialGradient(32, 32, 0, 32, 32, 32); fade.addColorStop(0, '#ffffff'); fade.addColorStop(0.4, '#ffffff55'); fade.addColorStop(1, '#ffffff00'); g.fillStyle = fade; g.fillRect(0, 0, 64, 64);
    this.shine = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(dot), color: SHINE, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
    this.shine.position.y = 1.6; this.shine.raycast = () => {}; this.light.position.y = 3;
    this.neck.add(this.coils, this.shine, this.light); this.neck.scale.setScalar(NECK.size); this.neck.rotation.order = 'YXZ';
    this.folk.scale.setScalar(BODY_SCALE);
    this.halves.visible = false;
    this.group.add(...this.ropes.map((r) => r.mesh), this.neck, this.halves, this.splinters, this.mounds, this.bits);
    const load = (url: string, to: THREE.Group, own: boolean): void => {
      void modelLoader().loadAsync(url).then(({ scene }) => {
        scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          m.castShadow = m.receiveShadow = true; m.raycast = () => {};
          const mat = m.material as THREE.MeshStandardMaterial; moodLit(mat); if (own) this.stones.push(mat);
        });
        const parts = ['yoke-broken-left', 'yoke-broken-right'].flatMap((n) => scene.getObjectByName(n) ?? []);
        to.add(...(parts.length ? parts : scene.children));
      }).catch((e) => console.warn('no yoke to draw', e));
    };
    load(yokeUrl, this.neck, true); load(brokenUrl, this.halves, false);
  }

  hide(): void { this.group.removeFromParent(); this.folk.removeFromParent(); }

  sync(w: World, alpha: number, dt: number, drawnAt: (i: number) => readonly [number, number], ground: Ground): void {
    const y = yokeNow(w), ox = oxNow(w), site = yokeSite(w);
    if (!y || !ox || !site) { this.hide(); return; }
    if (!this.group.parent) this.parent.add(this.group, this.folk);
    const t = (w.clock[0] + alpha) / 60;
    dt = clamp(dt, 0, 0.1);
    // (another fight, or the same one from its start)
    if (t < this.last || t > this.last + 2) { this.air = []; for (const r of this.ropes) { r.gone = 9; r.was = null; r.hp = 1; } }
    this.last = t;
    const chest = ox.bodies[0] >= 0 ? drawnAt(ox.bodies[0]) : ox.chest;
    this.roots(y, ox, chest, t, dt, ground);
    this.yoke(y, ox, chest, site, alpha, t, dt, ground);
    this.fern(y, t, ground);
    this.fly(dt);
    this.turid(w, y, site, t, drawnAt, ground);
  }

  private yokeAt(ox: OxNow, chest: readonly [number, number], ground: Ground): THREE.Vector3 {
    const a = ox.face * TAU, p = ground(chest[0], chest[1]).clone();
    p.x += Math.cos(a) * NECK.fore; p.z += Math.sin(a) * NECK.fore; p.y += NECK.up;
    return p;
  }

  private throwBit(p: THREE.Vector3, up: number, out: number, pale: boolean, size = 1): void {
    if (this.air.length >= BITS) return;
    const s = this.air.length * 3.7 + p.x * 9.1 + this.last * 60, a = hash(s) * TAU, v = out * (0.4 + 0.6 * hash(s + 1));
    this.air.push({ x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: up * (0.6 + 0.6 * hash(s + 2)), t: 0, size: size * (0.6 + 0.8 * hash(s + 3)), pale });
  }

  private roots(y: YokeNow, ox: OxNow, chest: readonly [number, number], t: number, dt: number, ground: Ground): void {
    const a = ox.face * TAU, from = ground(chest[0], chest[1]).clone(), o = this.o;
    from.x += Math.cos(a) * 0.9; from.z += Math.sin(a) * 0.9; from.y += 2.3;
    let spl = 0, mou = 0;
    this.owed = Math.min(1, this.owed + dt * 22);
    const spray = this.owed >= 1; if (spray) this.owed = 0;
    this.ropes.forEach((rope, k) => {
      const r = y.roots.find((q) => q.k === k), seed = k * 11.3;
      rope.hit += dt;
      if (!r) { this.cutEnds(rope, dt, seed); return; }
      if (r.hp < rope.hp - 1e-3) { rope.hit = 0; const mid = ground((chest[0] + r.x) / 2, (chest[1] + r.y) / 2).clone(); mid.y += LIFTED; for (let q = 0; q < 6; q++) this.throwBit(mid, 6, 5, true); }
      rope.hp = r.hp; rope.gone = 0;
      const to = ground(r.x, r.y).clone(), [fx, fy] = rootFrom(ox, r.x, r.y), foot = ground(fx, fy).clone();
      const bars = r.is === ROOT_IS.bars, grown = r.is === ROOT_IS.grows ? smooth(r.t / T(YOKE.grows)) : 1;
      rope.taut += clamp((r.taut ? 1 : 0) - rope.taut, -dt / (TIGHTENS * 3), dt / TIGHTENS);
      const k1 = smooth(rope.taut), spare = Math.max(0, r.long - Math.hypot(r.x - chest[0], r.y - chest[1])), bend = bars ? 0.35 : Math.min(3.2, 0.5 + Math.sqrt(spare) * 1.15) * (1 - k1);
      const run = to.clone().sub(foot), long = Math.max(0.1, run.length()), side = new THREE.Vector3(-run.z, 0, run.x).normalize(), climb = clamp(CLIMBS / (long + CLIMBS), 0.1, 0.45);
      const lifted = bars ? 0.45 : 0.16 + (LIFTED - 0.16) * k1, tremble = k1 * 0.07;
      // from the yoke's bow under his chest, out between his legs, then over the ground to where it is fast
      const at = (u0: number, out: THREE.Vector3): THREE.Vector3 => {
        const u = u0 * grown;
        if (u < climb) { const c = u / climb, e = smooth(c); out.lerpVectors(from, foot, c); out.y = from.y + (foot.y + lifted - from.y) * e; return out; }
        const c = (u - climb) / (1 - climb), wave = Math.sin(c * Math.PI * 3 + seed) * bend * Math.sin(Math.min(1, c * 1.15) * Math.PI);
        out.lerpVectors(foot, to, c).addScaledVector(side, wave + Math.sin(t * 71 + c * 9 + seed) * tremble);
        const down = smooth((c - 0.86) / 0.14);
        // (a slack one follows the ground, a taut one stands clear of it)
        if (k1 < 1) out.y += (ground(simX(out.x), simY(out.z)).y - out.y) * (1 - k1);
        out.y += lifted * (1 - down) - 0.25 * down + Math.sin(t * 83 + c * 13) * tremble;
        return out;
      };
      const thick = (u: number): number => ((SLACK + (TAUT - SLACK) * k1) * (bars ? 1.1 : 1)) * (0.8 + 0.5 * u);
      rope.lay(at, thick, () => k1, seed, rope.hit < 0.12 ? 0.8 : 0);
      rope.was = { from: foot.clone().setY(foot.y + lifted), to: to.clone().setY(to.y + 0.1) };
      if (k1 > 0.05) for (let q = 0; q < SPLINTERS; q++) {
        const u = climb + (1 - climb) * (0.06 + 0.84 * ((q + hash(seed + q)) / SPLINTERS)), a = (hash(seed + q * 3.1) - 0.5) * 2.6;
        at(u, o.position); o.rotation.set(0, Math.atan2(-run.z, run.x), 0, 'YXZ'); o.rotateX(a); o.rotateZ((hash(q + seed) - 0.5) * 1.3); o.scale.setScalar(k1 * (0.7 + 0.7 * hash(seed + q * 5.3)));
        o.updateMatrix(); this.splinters.setMatrixAt(spl++, o.matrix);
      }
      if (grown > 0.9) for (let q = 0; q < 8; q++) {
        const a = (q / 6) * TAU + seed, d = q > 5 ? 0.15 : 0.55 + 0.35 * hash(seed + q) + 0.25 * k1, jump = k1 * 0.12 * Math.abs(Math.sin(t * 34 + q * 2.1));
        o.position.set(to.x + Math.cos(a) * d, to.y + 0.05 + jump, to.z + Math.sin(a) * d); o.rotation.set(q, a, seed); o.scale.setScalar((0.6 + 0.5 * hash(q + seed)) * (1 + 0.35 * k1)); o.updateMatrix(); this.mounds.setMatrixAt(mou++, o.matrix);
      }
      if (spray && k1 > 0.5) { this.throwBit(to, 6, 2.5, false, 1.3); const p = new THREE.Vector3(); at(climb + (1 - climb) * hash(t * 7 + k) * 0.9, p); this.throwBit(p, 3, 2, true); }
    });
    this.splinters.count = spl; this.mounds.count = mou; this.splinters.instanceMatrix.needsUpdate = this.mounds.instanceMatrix.needsUpdate = true;
  }

  /** A cut root's far end whips back into the ground. */
  private cutEnds(rope: Rope, dt: number, seed: number): void {
    const was = rope.was;
    if (!was || rope.taut < 0.3 && rope.gone === 0) { rope.mesh.visible = false; rope.was = null; rope.taut = 0; rope.hp = 1; return; }
    if (rope.gone === 0) for (let q = 0; q < 26; q++) this.throwBit(was.from.clone().lerp(was.to, 0.25 + 0.5 * hash(q + seed)), 8, 6, true, 1.4);
    rope.gone += dt; rope.hp = 1;
    const k = rope.gone / FLIES;
    if (k >= 1) { rope.mesh.visible = false; rope.was = null; rope.taut = 0; return; }
    const end = was.to.clone().lerp(was.from, 0.5 * (1 - k)), long = end.distanceTo(was.to);
    rope.lay((u, out) => { out.lerpVectors(end, was.to, u); out.y += Math.sin((1 - u) * Math.PI * 0.8) * long * 0.7 * Math.sin(k * Math.PI) + (1 - u) * long * k * 0.5; out.x += Math.sin(u * 7 + k * 12) * 0.5 * (1 - u); return out; }, (u) => TAUT * (0.4 + 0.8 * u) * (1 - k * 0.6), (u) => 1 - u * 0.5, seed, 0);
  }

  private yoke(y: YokeNow, ox: OxNow, chest: readonly [number, number], site: YokeSite, alpha: number, t: number, dt: number, ground: Ground): void {
    const broke = y.phase >= YOKE_PHASE.home;
    this.neck.visible = !broke; this.halves.visible = broke;
    this.hit += dt;
    if (y.hp < this.hp - 1e-4) { this.hit = 0; const p = this.yokeAt(ox, chest, ground); p.y += 1.4; for (let q = 0; q < 3; q++) this.throwBit(p, 5, 5, true); }
    this.hp = y.hp;
    this.open += clamp((y.open ? 1 : 0) - this.open, -dt * 5, dt * 4);
    const k = smooth(this.open), beat = 0.5 + 0.5 * Math.sin(t * 5);
    if (!broke) {
      const p = this.yokeAt(ox, chest, ground);
      this.neck.position.copy(p); this.neck.position.y += k * (0.5 + 0.12 * Math.sin(t * 9));
      this.neck.scale.set(NECK.size * (1 + 0.16 * k), NECK.size, NECK.size);
      // (its beam lies across his neck, and cants when it is open)
      this.neck.rotation.set(0, -ox.face * TAU + Math.PI / 2, k * 0.1 * Math.sin(t * 6) + (this.hit < 0.25 ? Math.sin(this.hit * 50) * 0.14 : 0));
      this.coils.children.forEach((c, q) => { c.scale.setScalar(1 + k * 0.5); c.position.y = 1.42 - k * 0.5; c.rotation.x = k * (hash(q + 3) - 0.5) * 1.6; c.visible = k < 0.85; });
      const flash = this.hit < 0.1 ? 1.2 : 0;
      for (const m of this.stones) { m.color.setScalar(0.42 + 0.68 * k); m.emissive.set(flash ? '#ffffff' : '#3fae4a'); m.emissiveIntensity = flash || k * (0.07 + 0.08 * beat); }
      this.shine.material.opacity = k * (0.26 + 0.14 * beat); this.shine.scale.setScalar(6.5 + beat * 0.8);
      this.light.intensity = k * 7;
      return;
    }
    // the two halves fall to either side of where he stood, and he walks out from between them
    const s = y.phase === YOKE_PHASE.home ? (y.t + alpha) / 60 : 9, fall = Math.min(1, s / 0.55) ** 2;
    this.halves.position.set(0, 0, 0);
    this.halves.children.forEach((h, q) => {
      const side = q ? 1 : -1, g = ground(site.held.x + side * (1.2 + 3.1 * fall), site.held.y - NECK.fore);
      h.position.copy(g); h.position.y += (1 - fall) * NECK.up + 0.1 * fall; h.rotation.set(0.12 * fall, side * 0.5 * fall, -side * 0.35 * fall); h.scale.setScalar(NECK.size);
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
      // (paler than those of his furrow: these are the yoke's)
      for (let q = 0; q < LEAVES; q++) this.ferns.setColorAt(q, new THREE.Color(2.3, 1.9, 0.75));
      this.group.add(this.ferns);
    }
    const o = this.o;
    let n = 0;
    const put = (x: number, z: number, up: number, wide: number, tall: number, turn: number, lean: number): void => {
      if (n >= LEAVES) return;
      o.position.copy(ground(x, z)); o.position.y += up; o.rotation.set(lean, turn, 0, 'YXZ'); o.scale.set(wide, tall, wide); o.updateMatrix(); this.ferns!.setMatrixAt(n++, o.matrix);
    };
    for (const f of y.ferns) {
      const dx = f.x - f.fromX, dy = f.y - f.fromY, d = Math.hypot(dx, dy) || 1, stir = Math.sin(t * 7 + f.k * 2) * 0.12;
      for (let u = 0, q = 0; u < d; u += 1.15, q++) { const k = clamp((d - u) / 7), s = (hash(f.k * 5.1 + q) - 0.5) * 0.7; put(f.fromX + (dx * u) / d - (dy / d) * s, f.fromY + (dy * u) / d + (dx / d) * s, 0, 0.75 - 0.25 * k, 0.95 - 0.35 * k, q * 2.1, 0); }
      for (let q = 0; q < 5; q++) { const a = (q / 5) * TAU + f.k; put(f.x + Math.cos(a) * 0.35, f.y + Math.sin(a) * 0.35, 0, 0.95, 1.5 + 0.35 * Math.sin(t * 9 + q), a, stir); }
      if (f.on) for (let q = 0; q < 3; q++) put(f.x, f.y, 0.9 + q * 0.75, 0.8, 0.85, q * 2.2, stir);
    }
    this.ferns.count = n; this.ferns.instanceMatrix.needsUpdate = true;
  }

  private fly(dt: number): void {
    const o = this.o;
    this.air = this.air.filter((b) => (b.t += dt) < 0.9);
    this.air.forEach((b, n) => {
      b.vy -= 20 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      o.position.set(b.x, b.y, b.z); o.rotation.set(b.t * 9 + n, b.t * 7, 0); o.scale.set(b.size, b.size * (b.pale ? 2.4 : 1), b.size * (b.pale ? 0.5 : 1)).multiplyScalar(1 - smooth((b.t - 0.6) / 0.3)); o.updateMatrix();
      this.bits.setMatrixAt(n, o.matrix); this.bits.setColorAt(n, b.pale ? PALE : SOIL);
    });
    this.bits.count = this.air.length; this.bits.instanceMatrix.needsUpdate = true; if (this.bits.instanceColor) this.bits.instanceColor.needsUpdate = true;
  }

  private turid(w: World, y: YokeNow, site: YokeSite, t: number, drawnAt: (i: number) => readonly [number, number], ground: Ground): void {
    const m = model('farmwife');
    if (!m) return;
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
    const clip = m.meta.clips[move].duration;
    pose(this.inst, m, { move, t: says ? Math.min(clip - 1e-3, y.lineT / 60) : t % clip, face: this.face, flash: false, hl: 0.07, now: t }, 'furrow turid');
  }
}

/** The view while the yoke is fought: pulled out so the whole yard is in it, and leant to its middle. */
export class YardLook {
  private k = 0;
  frame(w: World, cx: number, cy: number, dt: number): { x: number; y: number; pull: number } {
    const on = !!w.yoke && yokeNow(w)!.phase !== YOKE_PHASE.waits, mid = on ? yokeSite(w)!.mid : null, near = mid && Math.hypot(cx - mid.x, cy - mid.y) < 30 ? 1 : 0;
    this.k += (near - this.k) * (1 - Math.exp(-clamp(dt, 0, 0.1) * 1.4));
    if (!mid || this.k < 1e-3) { if (!mid) this.k = 0; return { x: 0, y: 0, pull: 1 }; }
    return { x: (mid.x - cx) * LEANS * this.k, y: (mid.y - cy) * LEANS * this.k, pull: 1 + (PULLS - 1) * this.k };
  }
}
/** The share of the way to the yard's middle that the view leans, and how far out it pulls. */
const LEANS = 0.55, PULLS = 1.36;

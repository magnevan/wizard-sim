/**
 * The harbor's second trouble, drawn (sim lighthouse.ts): the lighthouse on its rock throwing lightning, its crystal wild,
 * going off, dark and mended, and the ice over the haul road's foot (sim harbor.ts), which steams under Fire, drips once the
 * store is calm, and at the end cracks, comes apart and slides into the sea, slab by slab. When a bolt falls, where, and on whom is the sim's to say; only its shape is made
 * up here, from the bolt's number, so every screen shows the same one and a rollback needs nothing undone. Nothing is in the
 * scene while nobody is near. why: design/2026-12-23-the-lighthouse-rock, design/2026-12-23-wet-it-throws-you
 */
import * as THREE from 'three';
import { BAY, ICE_PHASE, IS, LAMP, LAMP_PHASE, LS, MAX_SEATS, T, cellAt, floorAt, harborPhase, lampPhase, lampWild, markerOf, roadBreaks, roadIced, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { kitModel, yOf, type Inst, type KitData } from '../world/kit-render';
import { BoltBatch, channel, fadeOf, segsFor, strikeStrands } from './fx/lightning';
import { hash, type V3 } from './fx/math';
import { simX, simY } from './scene-map';

/** u from the lighthouse to the nearest wizard within which it is drawn: from the quay's far end its bolts still come into view. */
const NEAR = 150;
/** Its lantern's height over its foot, u, and how far out from its middle a bolt leaves it. */
const LANTERN = 21.5, RIM = 3.1;
/** s a bolt is seen. */
const FADE = 0.85;
/** The bolts of the great flash, as Water reaches the crystal: how many go out, how far, u, and s from the first to the last. Over the sea and the wet rock only: the dry rise is where none ever falls, and their glow turns to flat blue bands against its snow. */
const ALL = 11, OUT = [15, 30] as const, SPREAD = 0.55;
/** Puffs of steam at once over the ice, and drops that fall from it. */
const PUFFS = 14, DROPS = 26;
/** Slabs the ice over the road breaks into; u from its middle west to the sea's edge; and drops thrown up where they go in. */
const SLABS = 16, TO_SEA = 5.6, SPLASH = 160;
/** The crystal's glass and its glow, far bluer than they are to look: the golden light warms both to violet. */
const GLASS = new THREE.Color(0x4a3cff), VIOLET = new THREE.Color(0x3d1cff), DEAD = new THREE.Color(0x15121f);

const ease = (k: number): number => { const e = Math.max(0, Math.min(1, k)); return e * e * (3 - 2 * e); };

/** Camera-facing puffs or drops over a box, each on its own beat: a quad an instance, moved in the shader; `r`, the way each one's length points on the screen, is up unless the vertex says; `uTint` is there for a fragment that asks. */
export function motes(n: number, size: readonly [number, number, number], vertex: string, fragment: string): { mesh: THREE.Mesh; u: { uTime: THREE.IUniform<number>; uK: THREE.IUniform<number>; uTint: THREE.IUniform<THREE.Color> } } {
  const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1), u = { uTime: { value: 0 }, uK: { value: 0 }, uSize: { value: new THREE.Vector3(...size) }, uTint: { value: new THREE.Color(1, 1, 1) } };
  g.index = quad.index; g.setAttribute('position', quad.getAttribute('position')); g.setAttribute('uv', quad.getAttribute('uv'));
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: n * 3 }, (_, i) => hash(i * 2.3 + 1))), 3));
  g.instanceCount = n;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 aSeed; uniform float uTime, uK; uniform vec3 uSize; varying vec2 vUv; varying float vA; void main() { vUv = uv; vec3 p; vec2 s, r = vec2(0., 1.); ${vertex} vec4 v = viewMatrix * (modelMatrix * vec4(p, 1.)); v.xy += position.x * s.x * vec2(r.y, -r.x) + position.y * s.y * r; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform vec3 uTint; varying vec2 vUv; varying float vA; void main() { float d = length(vUv - .5) * 2.; ${fragment} }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.visible = false;
  return { mesh, u };
}

/**
 * A heap of ice that breaks up: `o`'s triangles by the slab each belongs to, turned and scaled into the scene (its place taken
 * off), so that the shader can move every slab by itself. uGo: s since it began to break, under 0: whole. First they all shake
 * and gaps open between them, then those nearest the sea slide off west, over the edge and under, and the rest after them.
 */
function breaking(o: THREE.Object3D, uGo: THREE.IUniform<number>): THREE.Group {
  const out = new THREE.Group(), at = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld), v = new THREE.Vector3(), whole = new THREE.Box3();
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry, index = g.index, n = index ? index.count : g.attributes.position.count, to = new THREE.BufferGeometry(), turn = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
    for (const name of ['position', 'normal', 'uv']) {
      const a = g.attributes[name] as THREE.BufferAttribute | undefined;
      if (!a) continue;
      const f = new Float32Array(n * a.itemSize);
      for (let k = 0; k < n; k++) {
        const j = index ? index.getX(k) : k;
        if (name === 'uv') { f[k * 2] = a.getX(j); f[k * 2 + 1] = a.getY(j); continue; }
        v.fromBufferAttribute(a, j);
        if (name === 'position') { v.applyMatrix4(m.matrixWorld).sub(at); whole.expandByPoint(v); } else v.applyMatrix3(turn).normalize();
        v.toArray(f, k * 3);
      }
      to.setAttribute(name, new THREE.Float32BufferAttribute(f, a.itemSize));
    }
    out.add(new THREE.Mesh(to, m.material));
  });
  const { min, max } = whole, mids = Array.from({ length: SLABS }, (_, k) => new THREE.Vector3(min.x + (max.x - min.x) * hash(k * 3.1 + 1), min.y + (max.y - min.y) * 0.7 * hash(k * 5.7 + 2), min.z + (max.z - min.z) * hash(k * 7.3 + 3)));
  for (const m of out.children as THREE.Mesh[]) {
    const p = m.geometry.attributes.position, mid = new Float32Array(p.count * 3), rnd = new Float32Array(p.count);
    for (let k = 0; k < p.count; k += 3) {
      v.set(0, 0, 0); for (let j = 0; j < 3; j++) { v.x += p.getX(k + j) / 3; v.y += p.getY(k + j) / 3; v.z += p.getZ(k + j) / 3; }
      let s = 0; mids.forEach((c, n) => { if (c.distanceToSquared(v) < mids[s].distanceToSquared(v)) s = n; });
      for (let j = 0; j < 3; j++) { mids[s].toArray(mid, (k + j) * 3); rnd[k + j] = hash(s * 9.1 + 4); }
    }
    m.geometry.setAttribute('aMid', new THREE.Float32BufferAttribute(mid, 3)); m.geometry.setAttribute('aRnd', new THREE.Float32BufferAttribute(rnd, 1));
    const own = (m.material as THREE.MeshStandardMaterial).clone();
    own.side = THREE.DoubleSide;   // (a slab is open where it broke off)
    own.onBeforeCompile = (s) => {
      s.uniforms.uGo = uGo;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMid; attribute float aRnd; uniform float uGo;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (uGo > 0.) {
          float goes = .3 + .05 * (aMid.x + ${TO_SEA.toFixed(1)}) + .35 * aRnd, t = max(0., uGo - goes), out_ = aMid.x + ${TO_SEA.toFixed(1)} - 3.4 * t * t, over = max(0., -out_);
          vec3 q = (transformed - aMid) * (1. - .07 * smoothstep(0., .25, uGo));
          float a = -min(1.5, .22 * t + .35 * over) * (.7 + .6 * aRnd), c = cos(a), s = sin(a); q = vec3(c * q.x + s * q.y, c * q.y - s * q.x, q.z);
          transformed = aMid + q + vec3(-3.4 * t * t / (1. + .12 * over), -.9 * over * over - .25 * t, (aRnd - .5) * 1.6 * t) + .06 * (1. - step(.001, t)) * vec3(sin(uGo * 71. + aRnd * 40.), abs(sin(uGo * 53. + aRnd * 17.)), 0.);
        }`);
    };
    own.customProgramCacheKey = () => 'road ice breaking';
    m.material = own;
    m.geometry.computeBoundingSphere(); m.geometry.boundingSphere!.radius += 12;
  }
  return out;
}

export class HarborRockView {
  private group = tag(new THREE.Group(), 'ground');
  private bolts = new BoltBatch();
  private crystal: THREE.Object3D | null = null;
  private glass: THREE.MeshStandardMaterial[] = [];
  private ice: THREE.Object3D | null = null;
  private steam = motes(PUFFS, [9, 5, 8], 'float t = fract(uTime * (.35 + .2 * aSeed.y) + aSeed.x); p = vec3((aSeed.y - .5) * uSize.x, aSeed.z * 1.2 + t * uSize.y, (.25 + .5 * aSeed.z) * uSize.z); s = vec2(2.2 + 3.6 * t); vA = uK * (1. - t) * min(1., t * 6.);',
    'gl_FragColor = vec4(.93, .96, 1., .85 * vA * smoothstep(1., .1, d));');
  private drops = motes(DROPS, [8.4, 3, 7], 'float t = fract(uTime * (.8 + .5 * aSeed.y) + aSeed.x); p = vec3((aSeed.y - .5) * uSize.x, max(.1, (.35 + .65 * aSeed.x) * uSize.y * (1. - t * t)), (.5 - .35 * aSeed.z * aSeed.z) * uSize.z); s = vec2(.16, .2 + .6 * t); vA = uK * min(1., t * 5.);',
    'gl_FragColor = vec4(.7, .88, 1., .85 * vA * smoothstep(1., .3, d));');
  /** The spray of a wave from the rock's west side, over the crystal: a throw of drops that land on it, uTime 0 to 1 through it. */
  private spray = motes(60, [12, 4.2, 3], 'float t = clamp(uTime * 1.5 - .5 * aSeed.x, 0., 1.); p = vec3(-uSize.x * (1. - t) + (aSeed.y - .5) * 2.6, uSize.y * 4. * t * (1. - t) * (.5 + .5 * aSeed.z) + (1. - t) * -2. + .3, (aSeed.z - .5) * uSize.z * (1.6 - t)); s = vec2(.16 + .3 * aSeed.z * aSeed.z); vA = uK * step(.001, t) * step(t, .999);',
    'gl_FragColor = vec4(.8, .92, 1., .8 * vA * smoothstep(1., .3, d));');
  /** The sea thrown up where the road's ice goes in: uTime is s since it began to break. */
  private splash = motes(SPLASH, [1.6, 3.4, 9], 'float t = (uTime - .75 - 2. * aSeed.x) / (.55 + .35 * aSeed.y); p = vec3(-uSize.x * (.4 + 2. * aSeed.z * t), uSize.y * 4. * t * (1. - t) * (.4 + .6 * aSeed.y) - 1.4, (fract(aSeed.z * 7.3) - .5) * uSize.z); s = vec2(.14 + .3 * aSeed.y); vA = step(0., t) * step(t, 1.);',
    'gl_FragColor = vec4(.8, .92, 1.05, .9 * vA * smoothstep(1., .3, d));');
  private uGo = { value: -1 };
  /** The map it was placed on, and where its lantern and its crystal are there: the effects' scene counts in sim u, so these do. */
  private placed: KitData | null = null;
  private lamp: V3 = [0, 0, 0]; private well: V3 = [0, 0, 0];

  /** `sky`: the effects' scene, which the bolts are drawn in. */
  constructor(private parent: THREE.Object3D, private sky: THREE.Object3D) {
    this.bolts.mesh.name = 'lighthouse.bolts';   // ?fxoff= (view3d/fx-off.ts)
    (this.bolts.mesh.material as THREE.ShaderMaterial).uniforms.uGlow.value.multiplyScalar(0.55);   // (a spell's glow is for sand; on snow it saturates)
    this.group.add(this.steam.mesh, this.drops.mesh, this.spray.mesh, this.splash.mesh);
  }

  /** The two pieces the map leaves to it, once their models are there. */
  private place(data: KitData): void {
    const by = (src: string): Inst | undefined => data.instances.find((i) => i.src === src), foot = by('rock-lighthouse');
    const put = (it: Inst | undefined): THREE.Object3D | null => {
      const o = it && kitModel(it.p.slice(it.p.indexOf('.') + 1));
      if (!it || !o) return null;
      const g = new THREE.Group();
      g.add(o); g.position.set(it.x, yOf(it.h), it.y); g.rotation.y = Math.atan2(Math.cos(it.rot), Math.sin(it.rot)); g.scale.setScalar(it.scale ?? 1);
      o.traverse((c) => { c.castShadow = c.receiveShadow = true; });
      this.group.add(g);
      return g;
    };
    if (foot) this.lamp = [simX(foot.x), yOf(foot.h) + LANTERN, simY(foot.y)];
    this.crystal ??= put(by('rock-crystal')); this.ice ??= this.heap(put(by('rock-road-ice')));
    if (!this.crystal || !this.ice) return;   // (asked again next frame)
    this.crystal.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const own = (m.material as THREE.MeshStandardMaterial).clone();
      own.color.copy(GLASS); own.emissive.copy(VIOLET); m.material = own; this.glass.push(own);
    });
    const c = this.crystal.position, i = this.ice.position;
    this.well = [simX(c.x), c.y + 1.4, simY(c.z)];
    this.steam.mesh.position.copy(i); this.splash.mesh.position.copy(i); this.splash.mesh.position.x -= TO_SEA; this.drops.mesh.position.copy(i); this.spray.mesh.position.copy(c);
    this.placed = data;
  }

  /** The road's ice as slabs in one piece, in place of the model. */
  private heap(o: THREE.Object3D | null): THREE.Object3D | null {
    if (!o) return null;
    o.updateMatrixWorld(true);
    const g = breaking(o, this.uGo);
    g.position.copy(o.position); g.traverse((c) => { c.castShadow = c.receiveShadow = true; });
    o.removeFromParent(); this.group.add(g);
    return g;
  }

  sync(w: World, alpha: number, data: KitData | undefined): void {
    const b = w.bodies, tower = markerOf(w.def, 'lighthouse');
    let near = false;
    if (tower) for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && Math.hypot(b.x[s] - tower.x, b.y[s] - tower.y) < NEAR) near = true;
    if (!near || !data) { this.hide(); return; }
    if (this.placed !== data) this.place(data);
    if (!this.group.parent) { this.parent.add(this.group); this.sky.add(this.bolts.mesh); }
    const t = (w.clock[0] + alpha) / 60, p = harborPhase(w), flash = this.strike(w, t, alpha);
    if (this.crystal) {
      const st = w.lamp!.state, phase = p === ICE_PHASE.still ? LAMP_PHASE.mended : lampPhase(w), at = (st[LS.t] + alpha) / 60;
      // how alive it is, 0 (dark) to 1, and how restless
      const falter = st[LS.falter] ? 1 - st[LS.falter] / T(LAMP.falters) : 0, dip = falter > 0.55 ? 1 - ease((falter - 0.55) / 0.12) * (1 - ease((falter - 0.8) / 0.2)) : 1;
      const live = phase === LAMP_PHASE.dark ? 0 : phase === LAMP_PHASE.flash ? 1 - ease((at / LAMP.flash - 0.45) / 0.45) : phase === LAMP_PHASE.mended ? 1 : dip;
      // dark, it catches under hands: by fits at first, then for good
      const hands = phase === LAMP_PHASE.dark ? Math.min(1, st[LS.hands] / T(LAMP.hands)) : 0, catches = hands ? hands * (0.45 + 0.55 * Math.max(hands, hash(Math.floor(t * 14)))) + 0.12 : 0;
      const wild = phase === LAMP_PHASE.wild ? 1 : 0, flare = st[LS.flare] ? Math.sin((Math.PI * (st[LS.flare] - alpha)) / T(LAMP.flares)) : 0;
      this.crystal.rotation.y = wild ? t * 0.5 : phase === LAMP_PHASE.mended ? t * 0.12 : 1.6 * hands * hands;
      this.crystal.scale.setScalar(0.72 * (0.94 + 0.06 * live + 0.05 * wild * Math.sin(t * 9) + 0.16 * flash + 0.3 * flare));
      for (const m of this.glass) {
        m.color.copy(DEAD).lerp(GLASS, Math.max(live, 0.8 * catches));
        m.emissiveIntensity = live * (wild ? 0.7 + 0.25 * Math.sin(t * 13) : 0.95 + 0.08 * Math.sin(t * 1.6)) + 1.6 * flash + 1.8 * flare + 0.9 * catches + (phase === LAMP_PHASE.mended && p !== ICE_PHASE.still ? 1.8 * Math.max(0, 1 - at / 0.7) ** 2 : 0);
      }
      this.spray.mesh.visible = falter > 0 && falter < 0.8; this.spray.u.uK.value = 1; this.spray.u.uTime.value = falter / 0.8;
    }
    if (!this.ice) return;
    const st = w.ice!.state, go = roadBreaks(w, alpha), calm = p >= ICE_PHASE.store;
    this.ice.visible = roadIced(w);
    this.uGo.value = go;
    for (const m of this.ice.children) m.castShadow = go <= 0;   // (the shadow doesn't come apart)
    const puff = Math.max(this.ice.visible ? Math.min(1, ((st[IS.steam] - alpha) / T(BAY.steams)) * 1.6) : 0, go > 0 ? Math.min(1, go * 3) * (1 - ease((go - BAY.melts + 0.4) / 2)) : 0);
    this.steam.mesh.visible = puff > 0.01; this.steam.u.uK.value = puff; this.steam.u.uTime.value = t;
    this.drops.mesh.visible = this.ice.visible && calm; this.drops.u.uK.value = go > 0 ? 0 : 1; this.drops.u.uTime.value = t;
    this.splash.mesh.visible = go > 0 && go < BAY.melts + 1; this.splash.u.uTime.value = go;
  }

  /** One bolt from the lantern to `foot`, `k` of its brightness left; `n` gives it its shape, `big` its size. */
  private bolt(foot: V3, k: number, n: number, big: number): void {
    const B = this.bolts, [lx, ly, lz] = this.lamp, d = Math.hypot(foot[0] - lx, foot[2] - lz) || 1, top: V3 = [lx + ((foot[0] - lx) / d) * RIM, ly, lz + ((foot[2] - lz) / d) * RIM];
    for (const s of strikeStrands(top, foot, 2, n * 1.37)) if (s.kind !== 'fork' || hash(n + s.half) > 0.3) B.line(s.pts, s.half * 1.25 * big, s.i * k);
    // where it comes down it runs out over the water, or over the wet stone
    for (let j = 0; j < 7; j++) {
      const a = (j + hash(n * 2.9 + j)) * 0.9, r = (1.6 + 2.6 * hash(n * 4.1 + j)) * big, end: V3 = [foot[0] + Math.cos(a) * r, foot[1] + 0.08, foot[2] + Math.sin(a) * r];
      B.line(channel([foot[0], foot[1] + 0.1, foot[2]], end, n + j * 3.3, segsFor(r, 4, 8), 0.2), 0.05, 0.9 * k);
    }
    B.dot([foot[0], foot[1] + 0.4, foot[2]], -4.2 * big, 1.5 * k);
    B.dot(top, -3.4, 1.4 * k);
  }

  /** The bolts in the air now; how bright the newest is, 0..1. */
  private strike(w: World, t: number, alpha: number): number {
    const B = this.bolts, [lx, ly, lz] = this.lamp, st = w.lamp!.state, b = w.bodies, phase = lampPhase(w), still = harborPhase(w) === ICE_PHASE.still;
    let newest = 0;
    B.begin();
    if (this.placed) {
      const [x, y] = w.lamp!.at, age = (st[LS.age] - 1 + alpha) / 60, n = st[LS.bolts];
      if (st[LS.age] && age < FADE) {
        newest = fadeOf(age, FADE);
        // on somebody dry it is a thin one
        if (newest > 0) this.bolt([x, this.floor(w, x, y), y], newest, n, !st[LS.struck] || st[LS.threw] ? 1 : 0.6);
      }
      if (lampWild(w)) {
        // whom the next one is for: sparks run over the ground to their feet, and the lantern draws breath
        const i = st[LS.aim] - 1, near = i >= 0 && st[LS.next] <= T(LAMP.picks) ? 1 - (st[LS.next] - alpha) / T(LAMP.picks) : 0;
        if (near > 0) {
          const gx = b.x[i], gz = b.y[i], gy = this.floor(w, gx, gz), beat = Math.floor(t * 18);
          for (let j = 0; j < 6; j++) {
            const a = j * 1.047 + hash(beat + j * 1.3), r = 1.9 - 1.1 * near + 0.5 * hash(beat * 1.7 + j);
            B.line(channel([gx + Math.cos(a) * r, gy + 0.06, gz + Math.sin(a) * r], [gx + Math.cos(a + 0.5) * 0.3, gy + 0.15 + 0.9 * near * hash(beat + j), gz + Math.sin(a + 0.5) * 0.3], beat + j * 4.7, 6, 0.22), 0.045, 0.5 + 0.8 * near);
          }
          B.dot([lx, ly, lz], -4.2, 1.1 * near);
        }
        // what is loose in the lantern and in the arch between two bolts
        const flare = st[LS.flare] ? 1 : 0, calm = st[LS.falter] && st[LS.falter] < 0.45 * T(LAMP.falters) && st[LS.falter] > 0.2 * T(LAMP.falters) ? 0 : 1;
        B.dot([lx, ly, lz], -4.4, 0.5 + 0.12 * Math.sin(t * 11) + 0.7 * newest);
        B.dot(this.well, -3.6, calm * (0.55 + 0.1 * Math.sin(t * 9 + 1) + 0.6 * newest + 1.1 * flare));
        this.loose(t, calm * (3 + 11 * flare), 1 + 1.5 * flare);
      } else if (phase === LAMP_PHASE.flash) {
        // everything in it at once
        const at = (st[LS.t] + alpha) / 60;
        for (let j = 0; j < ALL; j++) {
          const k = fadeOf(at - (SPREAD * j) / ALL, FADE);
          if (k <= 0) continue;
          newest = Math.max(newest, k);
          const a = Math.PI - 0.1 + ((j * 4) % ALL) * ((Math.PI + 0.45) / (ALL - 1)), r = OUT[0] + (OUT[1] - OUT[0]) * hash(j * 3.7), fx = lx + Math.cos(a) * r, fz = lz + Math.sin(a) * r;
          this.bolt([fx, this.floor(w, fx, fz), fz], k, 900 + j, 1.15);
        }
        const k = 1 - ease(at / LAMP.flash);
        B.dot([lx, ly, lz], -7, 1.8 * k); B.dot(this.well, -6, 1.8 * k);
        this.loose(t, 10 * k, 2.1);
      } else if (phase === LAMP_PHASE.dark && st[LS.hands]) {
        const k = Math.min(1, st[LS.hands] / T(LAMP.hands));
        B.dot(this.well, -2.6 - 1.2 * k, 0.25 + 0.5 * k);
        this.loose(t, 2 + 5 * k, 0.8 + 0.5 * k);
      } else if (phase === LAMP_PHASE.mended || still) {
        const k = still ? 1 : 1 + 1.2 * Math.max(0, 1 - (st[LS.t] + alpha) / T(0.7)) ** 2;
        B.dot([lx, ly, lz], -4.8, (0.8 + 0.03 * Math.sin(t * 1.6)) * k); B.dot(this.well, -3.4, 0.5 * k);
      }
    }
    B.end();
    return newest;
  }
  /** Short arcs that leap off the crystal, `n` at once, `far` times their usual reach. */
  private loose(t: number, n: number, far: number): void {
    const beat = Math.floor(t * 5), c = this.well, k = 1 - (t * 5 - beat);
    for (let j = 0; j < n; j++) {
      if (hash(beat * 1.9 + j) < 0.35) continue;
      const a = hash(beat + j * 7.7) * 6.28;
      this.bolts.line(channel(c, [c[0] + Math.cos(a) * 1.7 * far, c[1] - 0.9 + 1.8 * hash(beat + j) * far, c[2] + Math.sin(a) * 1.3 * far], beat + j * 5.1, 6, 0.16), 0.035 * far, 0.9 * k);
    }
  }
  /** The height a bolt comes down at: the floor's, or the sea's. (Steps count as the wet rock they rise from.) */
  private floor(w: World, x: number, y: number): number { const c = cellAt(w, x, y), h = c < 0 ? -13 : floorAt(w, c); return yOf(h === -Infinity ? -12 : Math.max(h, -13)) + 0.06; }

  hide(): void { this.group.removeFromParent(); this.bolts.mesh.removeFromParent(); }
}

/**
 * What comes off a conjured weapon or guard that carries added elements: flames licking off its edges (Fire), mist
 * sinking from it (Cold, Ice), water streaming off its underside (Water), steam rising (Steam), violet light burning
 * round it (Arcane) and bolts jumping over it (Lightning). What the elements make of the surface itself is art/inlay.ts,
 * and each keeps to the same share of the prop here as there. why: design/2026-12-26-added-elements-glow-from-inside
 *
 * One box per element per part (instanced: one draw for all), ray-marched like a burning body (body-burn.ts): the gas
 * clings to the part's own shape (a small distance field of it) and is carried up or down from it, and the march stops at the scene's depth, so the
 * prop hides what is behind it. A pure function of where the part is drawn and the clock.
 */
import * as THREE from 'three';
import { EL, MAX_SEATS } from '@wizard-sim/sim';
import { inlayEls, type InlaySpec } from '../../art/inlay';
import { sceneX, sceneZ } from '../scene-map';
import { DEPTH, HASH, MARCH, NOISE_TEX } from './glsl';
import { BoltBatch, channel } from './lightning';
import { hash, type V3 } from './math';
import { NOISE_U } from './noise-tex';
import { premulMaterial } from './particles';
import { FX_U } from './stage';

/** One part that bears elements, as drawn this frame (Bodies3D.bearersOf). */
export interface Bearer { mesh: THREE.Mesh; spec: InlaySpec; code: number }

/** A stretch of something with no solid part (the whip's lash, a healing hand) that an element burns along: from a to b (u, effects' space), r thick. */
export interface Strand { el: number; a: V3; b: V3; r: number; seed: number }

const STEPS = 30;
/** The shortest step through the gas (u); past it the march strides by how far off the part is. */
const STEP = 0.035;
/** Boxes drawn at once: a bow's two limbs with two elements each, and a guard, for every seat. */
const MAX = MAX_SEATS * 16;
/** How far (u) each element's gas is carried off the part, and which way (up is over 0). */
const DRIFT: Readonly<Record<number, number>> = { [EL.fire]: 0.6, [EL.steam]: 0.5, [EL.arcane]: 0.26, [EL.cold]: -0.34, [EL.ice]: -0.2, [EL.water]: -0.4 };
/** How far (u) the gas stands off the part at most. */
const CLING = 0.13;

/** A part's distance field: cells a side, parts held, the furthest distance kept (model units), and the surface points it is made from. */
const CELLS = 18, SHAPES = 24, FAR = 0.5, POINTS = 420;

/** A solid part hides the gas behind it; glass (Prism) doesn't, so it says itself where it is; a strand is a plain capsule. */
const KIND = { solid: 0, glass: 1, strand: 2 } as const;

const VERT = /* glsl */ `
in vec4 aMid, aAxisX, aAxisY, aHalf, aShare, aKind;   // middle + seed; axes (their w: its field's slot, its KIND); half sizes + scale; share = dot(p, xyz) + w; element, first, last share, drift
out vec3 vWorld; flat out vec4 vMid, vHalf, vShare, vKind; flat out vec3 vX, vY, vC, vH; flat out vec2 vSlot;
void main() {
  vMid = aMid; vHalf = aHalf; vShare = aShare; vKind = aKind; vX = aAxisX.xyz; vY = aAxisY.xyz; vSlot = vec2(aAxisX.w, aAxisY.w);
  vec3 z = cross(vX, vY), h = abs(vX) * aHalf.x + abs(vY) * aHalf.y + abs(z) * aHalf.z + ${CLING.toFixed(2)};
  float up = max(aKind.w, 0.0), down = max(-aKind.w, 0.0);
  vC = aMid.xyz + vec3(0.0, 0.5 * (up - down), 0.0); vH = h + vec3(0.05, 0.5 * (up + down), 0.05);
  vWorld = vC + position * vH;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`;

const FRAG = /* glsl */ `
#include <packing>
${HASH}
${NOISE_TEX}
${DEPTH}
${MARCH}
uniform float uClock; uniform highp sampler3D uShapes;
in vec3 vWorld; flat in vec4 vMid, vHalf, vShare, vKind; flat in vec3 vX, vY, vC, vH; flat in vec2 vSlot;
out vec4 fxColor;
// how far p is from the part's surface (u)
float body(vec3 p) {
  p -= vMid.xyz;
  if (vSlot.y == ${KIND.strand}.0) { float l = dot(p, vX); return length(p - vX * clamp(l, -vHalf.x, vHalf.x)) - vHalf.y; }
  vec3 q = vec3(dot(p, vX), dot(p, vY), dot(p, cross(vX, vY))), h = vHalf.xyz + ${CLING.toFixed(2)}, g = clamp(q, -h, h);
  vec3 c = (g / h * 0.5 + 0.5) * ${CELLS - 1}.0 + 0.5;
  return texture(uShapes, vec3(c.xy, c.z + vSlot.x * ${CELLS}.0) / vec3(${CELLS}.0, ${CELLS}.0, ${CELLS * SHAPES}.0)).r * ${FAR.toFixed(1)} * vHalf.w + distance(q, g);
}
// how thick the gas is at p (0..1 before the noise), how far it has been carried off the part (0..1), and how far the nearest is
vec3 off(vec3 p) {
  vec3 best = vec3(0.0, 0.0, 9.0);
  // tongues: some places throw it far, others hardly
  float reach = 0.35 + 1.1 * vnoise3(vec3(p.x * 3.4, uClock * 1.6 + vMid.w, p.z * 3.4 + p.x));
  for (int k = 0; k < 4; k++) {
    float l = float(k) / 3.0; vec3 o = p - vec3(0.0, vKind.w * l, 0.0);
    float d = body(o), s = dot(o, vShare.xyz) + vShare.w;
    float mine = smoothstep(vKind.y - 0.12, vKind.y + 0.12, s + step(vKind.y, 0.0)) * smoothstep(vKind.z + 0.12, vKind.z - 0.12, s);
    best.z = min(best.z, d);
    float v = max(0.0, 1.0 - d / (${CLING.toFixed(2)} * (1.0 - 0.35 * l))) * max(0.0, 1.0 - 0.8 * l / reach) * mine;
    if (v > best.x) best.xy = vec2(v, l);
  }
  return best;
}
vec3 ramp(vec3 a, vec3 b, vec3 c, float h) { return h < 0.5 ? mix(a, b, h * 2.0) : mix(b, c, h * 2.0 - 1.0); }
void main() {
  int el = int(vKind.x + 0.5);
  vec3 ro = cameraPosition, rd = normalize(vWorld - ro);
  float tIn = boxEntry(ro, rd, vC - vH, vC + vH), tEnd = sceneDist(rd), tOut = min(length(vWorld - ro), tEnd);
  if (tOut <= tIn) discard;
  float jit = marchJitter(), t = tIn + jit * ${STEP}, dt = ${STEP}, acc = 0.0;
  // each element's own grain: how fine, how drawn out along its way, how fast it goes, how thick, how hard its edge
  float fine = 5.5, drawn = 0.36, speed = 2.6, thick = 30.0, edge = 0.2, fill = -0.34;
  if (el == ${EL.cold} || el == ${EL.ice}) { fine = 4.5; drawn = 0.7; speed = -0.55; thick = 9.0; edge = 0.5; fill = -0.42; }
  else if (el == ${EL.steam}) { fine = 4.0; drawn = 0.8; speed = 0.95; thick = 9.0; edge = 0.55; fill = -0.4; }
  else if (el == ${EL.water}) { fine = 9.0; drawn = 0.2; speed = -3.2; thick = 60.0; edge = 0.12; fill = -0.62; }
  else if (el == ${EL.arcane}) { fine = 5.0; drawn = 0.6; speed = 0.9; thick = 16.0; edge = 0.45; fill = -0.48; }
  // before the part itself it is thin, so the part keeps showing: it burns off the edges and out behind
  bool face = vSlot.y != ${KIND.strand}.0 && body(ro + rd * tEnd) < 0.07;
  if (vSlot.y == ${KIND.glass}.0) for (float s = tIn, k = 0.0; k < 10.0 && s < tOut && !face; k++) { float d = body(ro + rd * s); face = d < 0.03; s += max(d, 0.03); }
  if (face) { fill -= 0.5; thick *= 0.4; }
  vec3 col = vec3(0.0);
  for (int k = 0; k < ${STEPS}; k++) {
    if (t > tOut) break;
    vec3 p = ro + rd * t, g = off(p);
    dt = max(${STEP}, g.z - ${CLING.toFixed(2)}); t += dt;
    if (g.x <= 0.02) continue;
    vec3 q = (p - vMid.xyz) * vec3(fine, fine * drawn, fine); q.y -= uClock * speed; q += vMid.w * vec3(1.7, 2.3, 0.9);
    q.xz += (vec2(vnoise3(q * 0.5 + 3.1), vnoise3(q * 0.5 + 7.7)) - 0.5) * (el == ${EL.water} ? 0.4 : 1.3);
    float base = g.x * 1.15 + fill, n = fbm3Over(q, 0.5 - base / 2.0), d = base + (n - 0.5) * 2.0;
    if (d <= 0.0) continue;
    float a = (1.0 - exp(-d * thick * dt)) * smoothstep(0.0, edge, d);
    vec3 c;
    if (el == ${EL.fire}) {
      float cool = clamp(1.05 - d * 0.95 + 0.35 * g.y, 0.0, 1.0);
      c = ramp(vec3(3.2, 1.7, 0.12), vec3(2.0, 0.42, 0.015), vec3(0.65, 0.05, 0.005), cool);
    } else if (el == ${EL.water}) {
      c = mix(vec3(0.02, 0.22, 0.6), vec3(0.85, 1.1, 1.25), smoothstep(0.25, 0.6, d)); 
    } else if (el == ${EL.arcane}) {
      float vein = smoothstep(0.1, 0.0, abs(vnoise3(q * 1.6 + 11.0) - 0.5));
      c = mix(vec3(0.2, 0.0, 0.5), vec3(0.75, 0.02, 0.85), smoothstep(0.1, 0.7, d)) + vein * vec3(1.6, 0.4, 1.7);
    } else if (el == ${EL.steam}) {
      c = mix(vec3(0.62, 0.64, 0.68), vec3(1.0, 0.99, 0.97), smoothstep(0.0, 0.5, d)); a *= 0.8;
    } else {
      c = mix(vec3(0.38, 0.62, 0.86), vec3(0.95, 1.03, 1.1), smoothstep(0.0, 0.45, d)); a *= 0.8;
    }
    col += (1.0 - acc) * a * c; acc += (1.0 - acc) * a;
    if (acc > 0.97) break;
  }
  if (acc < 0.004) discard;
  fxColor = vec4(col, acc);
}`;

const ATTRS = ['aMid', 'aAxisX', 'aAxisY', 'aHalf', 'aShare', 'aKind'] as const;
const m = new THREE.Matrix4(), inv = new THREE.Matrix4(), at = new THREE.Vector3(), size = new THREE.Vector3(), quat = new THREE.Quaternion(), scale = new THREE.Vector3(), way = new THREE.Vector3(), mid = new THREE.Vector3(), half = new THREE.Vector3();
const X = new THREE.Vector3(), Y = new THREE.Vector3(), out = new THREE.Vector3();

/** The bolts jumping over a part: how many at once, new ones a second each, how far (u) they stand off it, and their half width (u). */
const BOLTS = { lanes: 5, rate: 5.5, off: 0.05, half: 0.017 };

export class AddedFx {
  readonly group = new THREE.Group();
  private readonly geo = new THREE.InstancedBufferGeometry();
  private readonly data = Object.fromEntries(ATTRS.map((k) => [k, new THREE.InstancedBufferAttribute(new Float32Array(4 * MAX), 4).setUsage(THREE.DynamicDrawUsage)])) as Record<(typeof ATTRS)[number], THREE.InstancedBufferAttribute>;
  private readonly gas: THREE.Mesh;
  private readonly bolts = new BoltBatch();
  private readonly clock = { value: 0 };
  private readonly shapes = new THREE.Data3DTexture(new Uint8Array(CELLS ** 3 * SHAPES), CELLS, CELLS, CELLS * SHAPES);
  private readonly slots = new Map<THREE.BufferGeometry, number>();
  private n = 0;

  constructor() {
    Object.assign(this.shapes, { format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1, needsUpdate: true });
    const box = new THREE.BoxGeometry(2, 2, 2);
    this.geo.setIndex(box.index); this.geo.setAttribute('position', box.getAttribute('position'));
    for (const k of ATTRS) this.geo.setAttribute(k, this.data[k]);
    this.geo.instanceCount = 0;
    const mat = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...FX_U, ...NOISE_U, uClock: this.clock, uShapes: { value: this.shapes } }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide }));
    mat.depthTest = false;   // the march stops at the world's depth itself
    this.gas = new THREE.Mesh(this.geo, mat);
    this.gas.frustumCulled = false; this.gas.renderOrder = 3; this.gas.name = 'added.gas';   // ?fxoff= (view3d/fx-off.ts)
    this.bolts.mesh.name = 'added.bolts';
    this.group.add(this.gas, this.bolts.mesh);
  }

  /** The frame's parts; false when nobody carries any (the group can leave the scene). */
  update(t: number, parts: (seat: number) => Iterable<Bearer>, strands: readonly Strand[] = []): boolean {
    this.n = 0; this.clock.value = t; this.bolts.begin();
    let any = false;
    for (let i = 0; i < MAX_SEATS; i++) for (const b of parts(i)) { any = true; this.part(b, i, t); }
    for (const s of strands) { any = true; this.strand(s, t); }
    this.geo.instanceCount = this.n; this.gas.visible = this.n > 0;
    if (this.n) for (const k of ATTRS) { const a = this.data[k]; a.clearUpdateRanges(); a.addUpdateRange(0, 4 * this.n); a.needsUpdate = true; }
    this.bolts.end();
    return any;
  }

  private strand({ el, a, b, r, seed }: Strand, t: number): void {
    X.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = X.length() || 1e-3, drift = DRIFT[el]; X.divideScalar(len);
    if (el === EL.lightning) {
      for (let lane = 0; lane < 3; lane++) {
        const beat = t * BOLTS.rate + lane * 0.37 + seed, n = Math.floor(beat), h = n * 3.17 + lane * 11.3 + seed, k = 1 - 0.8 * (beat - n);
        const end = (q: number, s: number): V3 => { const w = 6.28 * hash(h + q), v = 2 * hash(h + q + 3) - 1, f = Math.sqrt(1 - v * v) * r * 2; return [s * b[0] + (1 - s) * a[0] + f * Math.cos(w), s * b[1] + (1 - s) * a[1] + v * r * 2, s * b[2] + (1 - s) * a[2] + f * Math.sin(w)]; };
        this.bolts.line(channel(end(1, 0), end(2, 1), h, 6, 0.3), BOLTS.half * 0.8, k);
      }
      return;
    }
    if (drift === undefined || this.n >= MAX) return;
    Y.set(-X.z, 0, X.x); if (Y.lengthSq() < 1e-4) Y.set(0, 0, 1); Y.normalize();
    const q = this.n++, d = this.data;
    d.aMid.setXYZW(q, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, seed * 3.7);
    d.aAxisX.setXYZW(q, X.x, X.y, X.z, 0); d.aAxisY.setXYZW(q, Y.x, Y.y, Y.z, KIND.strand); d.aHalf.setXYZW(q, len / 2, r, r, 1);
    d.aShare.setXYZW(q, 0, 0, 0, 0); d.aKind.setXYZW(q, el, -99, 99, drift * 0.75);
  }

  private part({ mesh, spec, code }: Bearer, seat: number, t: number): void {
    const els = inlayEls(code), g = mesh.geometry;
    mesh.updateWorldMatrix(true, false);
    m.copy(mesh.matrixWorld); m.elements[12] -= sceneX(0); m.elements[14] -= sceneZ(0);
    inv.copy(m).invert(); m.decompose(at, quat, scale);
    if (!g.boundingBox) g.computeBoundingBox();
    const box = g.boundingBox!; box.getCenter(mid); box.getSize(half).multiplyScalar(0.5);
    // only the end that bears them (its direction is one of the part's own axes)
    if (spec.end) for (let a = 0; a < 3; a++) {
      const d = spec.end.dir[a]; if (!d) continue;
      const far = mid.getComponent(a) * d + half.getComponent(a), h = (far - spec.end.from) / 2;
      mid.setComponent(a, (far - h) * d); half.setComponent(a, h);
    }
    at.copy(mid).applyMatrix4(m); size.copy(half).multiplyScalar(scale.x);
    X.set(1, 0, 0).applyQuaternion(quat); Y.set(0, 1, 0).applyQuaternion(quat);
    // the share along the part (inlay.ts), as a plane in the effects' space
    way.set(...spec.along).normalize();
    const n = els.length, e = inv.elements, k = n / spec.span, w = way.x, u = way.y, v = way.z, o = spec.mid ?? [0, 0, 0];
    const sx = (e[0] * w + e[1] * u + e[2] * v) * k, sy = (e[4] * w + e[5] * u + e[6] * v) * k, sz = (e[8] * w + e[9] * u + e[10] * v) * k;
    const s0 = ((e[12] - o[0]) * w + (e[13] - o[1]) * u + (e[14] - o[2]) * v) * k + n / 2;
    const seed = 3.7 * seat + (spec.guard ? 1.3 : 0);
    const slot = this.shapeOf(g, spec, scale.x);
    els.forEach((el, j) => {
      const lo = j ? j : -99, hi = j < n - 1 ? j + 1 : 99;
      if (el === EL.lightning) { this.jump(g, seed, t, (x, y, z) => { const s = x * sx + y * sy + z * sz + s0; return s >= lo && s < hi; }, spec); return; }
      const drift = DRIFT[el];
      if (drift === undefined || this.n >= MAX) return;
      const q = this.n++, d = this.data;
      d.aMid.setXYZW(q, at.x, at.y, at.z, seed); d.aAxisX.setXYZW(q, X.x, X.y, X.z, slot); d.aAxisY.setXYZW(q, Y.x, Y.y, Y.z, (mesh.material as THREE.Material).userData?.guardGlass ? KIND.glass : KIND.solid);
      d.aHalf.setXYZW(q, size.x, size.y, size.z, scale.x);
      d.aShare.setXYZW(q, sx, sy, sz, s0); d.aKind.setXYZW(q, el, lo, hi, drift);
    });
  }

  /** The part's distance field (its slot in the texture), made the first time it is seen, of points strewn evenly over its surface. */
  private shapeOf(g: THREE.BufferGeometry, spec: InlaySpec, k: number): number {
    const had = this.slots.get(g);
    if (had !== undefined) return had;
    const slot = this.slots.size % SHAPES, pos = g.getAttribute('position'), idx = g.index, n = (idx ? idx.count : pos.count) / 3, end = spec.end;
    const tri = (j: number) => [0, 1, 2].map((c) => new THREE.Vector3().fromBufferAttribute(pos, idx ? idx.getX(3 * j + c) : 3 * j + c));
    const upTo: number[] = [], pts: THREE.Vector3[] = [];
    let area = 0;
    for (let j = 0; j < n; j++) { const [a, b, c] = tri(j); area += b.sub(a).cross(c.sub(a)).length() / 2; upTo.push(area); }
    for (let j = 0, r = 0; pts.length < POINTS && j < POINTS * 4; j++) {
      const want = ((j * 0.61803399) % 1) * area, u = hash(j + 0.5), v = hash(j + 91.7), f = Math.sqrt(u);
      let lo = 0, hi = n - 1;
      while (lo < hi) { r = (lo + hi) >> 1; if (upTo[r] < want) lo = r + 1; else hi = r; }
      const [a, b, c] = tri(lo), p = a.multiplyScalar(1 - f).addScaledVector(b, f * (1 - v)).addScaledVector(c, f * v);
      if (!end || p.x * end.dir[0] + p.y * end.dir[1] + p.z * end.dir[2] > end.from) pts.push(p);
    }
    // (half the gap between two points comes off, so the field is whole)
    const data = this.shapes.image.data as Uint8Array, gap = 0.5 * Math.sqrt(area / Math.max(1, pts.length)), pad = CLING / k, last = CELLS - 1;
    for (let z = 0, o = slot * CELLS ** 3; z < CELLS; z++) for (let y = 0; y < CELLS; y++) for (let x = 0; x < CELLS; x++, o++) {
      const X0 = mid.x + (2 * x / last - 1) * (half.x + pad), Y0 = mid.y + (2 * y / last - 1) * (half.y + pad), Z0 = mid.z + (2 * z / last - 1) * (half.z + pad);
      let near = 1e9;
      for (const p of pts) { const d = (p.x - X0) ** 2 + (p.y - Y0) ** 2 + (p.z - Z0) ** 2; if (d < near) near = d; }
      data[o] = 255 * Math.min(1, Math.max(0, Math.sqrt(near) - gap) / FAR);
    }
    this.shapes.needsUpdate = true;
    this.slots.set(g, slot);
    return slot;
  }

  /** Lightning's bolts from one place on the part to another, over what lies between. */
  private jump(g: THREE.BufferGeometry, seed: number, t: number, mine: (x: number, y: number, z: number) => boolean, spec: InlaySpec): void {
    const pos = g.getAttribute('position'), nor = g.getAttribute('normal');
    const spot = (h: number): V3 | null => {
      for (let a = 0; a < 6; a++) {
        const i = Math.floor(hash(h + a * 7.13) * pos.count) % pos.count;
        way.fromBufferAttribute(pos, i);
        if (spec.end && way.x * spec.end.dir[0] + way.y * spec.end.dir[1] + way.z * spec.end.dir[2] < spec.end.from) continue;
        way.applyMatrix4(m);
        if (!mine(way.x, way.y, way.z)) continue;
        if (nor) way.addScaledVector(out.fromBufferAttribute(nor, i).applyQuaternion(quat), BOLTS.off);
        return [way.x, way.y, way.z];
      }
      return null;
    };
    for (let lane = 0; lane < BOLTS.lanes; lane++) {
      const beat = t * BOLTS.rate + lane * 0.37 + seed, n = Math.floor(beat), age = beat - n, h = n * 3.17 + lane * 11.3 + seed;
      const a = spot(h), b = spot(h + 51.7);
      if (!a || !b) continue;
      const k = (age < 0.25 ? 1 : 1 - (age - 0.25) / 0.75) * (0.65 + 0.6 * hash(h + 2.2)), pts = channel(a, b, h, 7, 0.22);
      // bowed out from the part's middle, so it leaps rather than cuts through
      for (let j = 1; j < pts.length - 1; j++) {
        const f = 0.09 * Math.sin((Math.PI * j) / (pts.length - 1)), p = pts[j], d = Math.hypot(p[0] - at.x, p[1] - at.y, p[2] - at.z) || 1;
        pts[j] = [p[0] + ((p[0] - at.x) / d) * f, p[1] + ((p[1] - at.y) / d) * f, p[2] + ((p[2] - at.z) / d) * f];
      }
      this.bolts.line(pts, BOLTS.half, k); this.bolts.dot(b, BOLTS.half * 2.2, k);
    }
  }

  dispose(): void { this.geo.dispose(); (this.gas.material as THREE.Material).dispose(); this.bolts.dispose(); this.shapes.dispose(); }
}

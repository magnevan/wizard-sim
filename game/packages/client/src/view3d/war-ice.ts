/**
 * The ice of the warlord's wagon and the ice he wears (sim sledge.ts): panes whose height, edge and cracks say how much is left of them.
 * Thick ice stands high and clear with a sharp edge. Thinning, a pane sinks, its edge runs ragged and cracks spread over it; brittle, it goes
 * white. A side that is open lies there as a low stump, among splinters if it broke and in a puddle if it melted, and grows back from that.
 */
import * as THREE from 'three';
import type { IceNow } from '@wizard-sim/sim';
import { hash } from './fx/math';

/** u: how high a pane stands at its thickest and as it is about to go, and how deep; the stump of an open one. */
const PANE = { high: 2.35, low: 1.05, deep: 0.5, thin: 0.12, stump: 0.12, grows: 1.0 };
const VERT_HEAD = 'attribute vec3 aAt;\nuniform float uHigh; uniform float uDeep; uniform float uRag; uniform float uSeed;\nvarying vec3 vAt;\nfloat rag(float x) { return 0.5 + 0.28 * sin(x * 2.3 + uSeed) + 0.22 * sin(x * 5.9 + uSeed * 2.1) ; }\nvoid main() {';
const FRAG_HEAD = /* glsl */ `
uniform float uThin; uniform float uBrittle; uniform float uSeed; uniform float uHit;
varying vec3 vAt;
vec2 cell(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
/** How far from the nearest edge between two pieces: a net of cracks. */
float crack(vec2 p) {
  vec2 n = floor(p), f = fract(p), mr = vec2(0.0); float d = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)), r = g + cell(n + g) - f; float q = dot(r, r); if (q < d) { d = q; mr = r; } }
  float e = 8.0;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { vec2 g = vec2(float(i), float(j)), r = g + cell(n + g) - f; if (dot(mr - r, mr - r) > 0.0001) e = min(e, dot(0.5 * (mr + r), normalize(r - mr))); }
  return e;
}
void main() {`;

interface Glass { mat: THREE.MeshStandardMaterial; u: Record<'uHigh' | 'uDeep' | 'uRag' | 'uThin' | 'uBrittle' | 'uSeed' | 'uHit', { value: number }> }
/** Clear ice, lit by the scene. `pane`: its corners are moved by the vertex shader (aAt: along, 0 to 1 up, -1 to 1 through). */
function glass(seed: number, pane: boolean): Glass {
  const u = { uHigh: { value: 1 }, uDeep: { value: 1 }, uRag: { value: 0 }, uThin: { value: 0 }, uBrittle: { value: 0 }, uSeed: { value: seed }, uHit: { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({ color: '#8fd0ee', roughness: 0.16, metalness: 0, flatShading: true, transparent: true });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = pane
      ? sh.vertexShader.replace('void main() {', VERT_HEAD).replace('#include <begin_vertex>', 'vAt = aAt;\n  float h = uHigh * (1.0 - uRag * aAt.y * rag(aAt.x));\n  vec3 transformed = vec3(aAt.x, aAt.y * h, aAt.z * uDeep * 0.5 * (1.0 - 0.25 * aAt.y) + 0.05 * sin(aAt.x * 3.1 + uSeed + aAt.y * 2.0));')
      : sh.vertexShader.replace('void main() {', 'varying vec3 vAt;\nvoid main() {').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vAt = position * 1.4;');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', FRAG_HEAD).replace('#include <opaque_fragment>', /* glsl */ `
  float facing = abs(dot(normalize(normal), normalize(vViewPosition))), rim = pow(1.0 - facing, 2.0);
  vec2 at = vec2(vAt.x + vAt.z * 0.3, vAt.y * ${pane ? '2.2' : '1.0'}) * 1.25 + uSeed;
  float wear = smoothstep(0.08, 0.85, uThin), e = crack(at), fine = crack(at * 2.3 + 7.0);
  float line = (1.0 - smoothstep(0.012, 0.03 + 0.05 * wear, e)) * wear + (1.0 - smoothstep(0.01, 0.045, fine)) * max(smoothstep(0.5, 0.95, uThin), uBrittle * 0.8);
  float shade = min(1.0, dot(outgoingLight, vec3(0.3333)) * 0.55);
  float top = ${pane ? 'smoothstep(0.86, 1.0, vAt.y)' : '0.0'};
  // deep blue where it is thick, pale where the light gets through
  vec3 col = mix(vec3(0.05, 0.3, 0.55), vec3(0.16, 0.5, 0.72), uThin) * (0.45 + 0.9 * shade);
  col += vec3(0.5, 0.8, 1.0) * (rim * 0.28 + top * 0.5);
  // (planes inside it that catch the sun)
  float plane = abs(fract(vAt.x * 0.55 + vAt.y * 1.1 + uSeed) - 0.5); col += vec3(0.7, 0.9, 1.0) * (1.0 - smoothstep(0.0, 0.16, plane)) * 0.16;
  float frost = uBrittle * (0.55 + 0.35 * crack(at * 0.8 + 3.0));
  col = mix(col, vec3(0.86, 0.94, 1.0) * (0.6 + 0.5 * shade), clamp(frost, 0.0, 0.9));
  col = mix(col, vec3(0.93, 0.98, 1.0), clamp(line, 0.0, 1.0) * 0.85);
  col += vec3(1.0) * (pow(clamp(shade - 0.65, 0.0, 1.0), 2.0) + uHit * 0.35);
  diffuseColor.a = clamp(mix(0.66, 0.42, uThin) + rim * 0.25 + top * 0.3 + line * 0.4 + frost * 0.35, 0.0, 0.96);
  outgoingLight = col;
  #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => (pane ? 'war-pane-1' : 'war-chunk-1');
  return { mat, u };
}

function paneGeometry(long: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(long, 1, 2, Math.round(long * 5), 5, 1); g.translate(0, 0.5, 0);
  g.setAttribute('aAt', g.attributes.position.clone());
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), long);
  return g;
}
/** A rough splinter or lump of ice. */
export function lump(seed: number, sharp = 0.45): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position as THREE.BufferAttribute;
  for (let k = 0; k < p.count; k++) { const key = Math.round(p.getX(k) * 9) * 31 + Math.round(p.getY(k) * 9) * 57 + Math.round(p.getZ(k) * 9) * 101, s = 1 - sharp + 2 * sharp * hash(key * 0.37 + seed); p.setXYZ(k, p.getX(k) * s, p.getY(k) * s, p.getZ(k) * s); }
  g.computeVertexNormals();
  return g;
}

/** One side of the wagon: its pane, and what lies there when it has gone. */
export class IcePane {
  readonly group = new THREE.Group();
  private readonly glass: Glass; private readonly bits = new THREE.Group(); private readonly pool: THREE.Mesh;
  private high = -1; private last = 1; private hit = 0;
  constructor(long: number, seed: number, private readonly most = 1) {
    this.glass = glass(seed * 3.7, true);
    const pane = new THREE.Mesh(paneGeometry(long), this.glass.mat); pane.castShadow = true; pane.raycast = () => {}; pane.renderOrder = 2;
    const chunk = glass(seed, false); chunk.u.uThin.value = 0.4;
    for (let k = 0; k < Math.round(long * 2.4); k++) {
      const m = new THREE.Mesh(lump(seed * 13 + k), chunk.mat), s = 0.1 + 0.2 * hash(seed + k * 1.3);
      m.position.set((hash(seed + k * 2.1) - 0.5) * long, s * 0.5, (hash(seed + k * 3.3) - 0.35) * 1.1); m.scale.set(s, s * 0.8, s * 1.3); m.rotation.set(k, k * 2.1, k * 0.7); m.castShadow = true; m.raycast = () => {}; this.bits.add(m);
    }
    this.pool = new THREE.Mesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#3f6f8c', roughness: 0.06, transparent: true, opacity: 0.55, depthWrite: false }));
    this.pool.scale.set(long * 0.42, 1, 0.42); this.pool.position.y = 0.02; this.pool.raycast = () => {};
    this.group.add(pane, this.bits, this.pool);
  }
  sync(now: IceNow, dt: number): void {
    const t = now.thick, want = this.most * (now.open ? PANE.stump + PANE.grows * t : PANE.low + (PANE.high - PANE.low) * t), u = this.glass.u;
    if (this.high < 0) u.uBrittle.value = now.brittle ? 1 : 0;
    this.high = this.high < 0 ? want : this.high + (want - this.high) * (1 - Math.exp(-dt * 9));
    if (t < this.last - 0.02) this.hit = 1;
    this.last = t; this.hit = Math.max(0, this.hit - dt * 4);
    u.uHigh.value = this.high; u.uDeep.value = PANE.thin + (PANE.deep - PANE.thin) * t; u.uThin.value = now.open ? 0.9 : 1 - t; u.uRag.value = now.open ? 0.7 : 0.04 + 0.5 * (1 - t); u.uHit.value = this.hit;
    u.uBrittle.value += ((now.brittle ? 1 : 0) - u.uBrittle.value) * (1 - Math.exp(-dt * 7));
    this.bits.visible = now.open && now.broken; this.pool.visible = now.open && !now.broken;
  }
}

/** Where the ice sits on him: the bone, u right, up and ahead of it, and how big it is. */
const WORN = [['LeftArm', 0.12, 0.3, 0, 0.5], ['RightArm', -0.12, 0.3, 0, 0.5], ['Spine02', 0, 0.15, 0.95, 0.62], ['Spine02', 0, 0.3, -0.75, 0.66], ['Spine01', 0.6, -0.25, 0.75, 0.48], ['Spine01', -0.6, -0.25, 0.75, 0.48], ['LeftForeArm', 0.1, 0.05, 0.1, 0.34], ['RightForeArm', -0.1, 0.05, 0.1, 0.34], ['LeftLeg', 0.05, 0, 0.22, 0.32], ['RightLeg', -0.05, 0, 0.22, 0.32]] as const;
/** The last of the wagon's ice, frozen onto him: plates that shrink and fall away. */
export class IceCoat {
  readonly group = new THREE.Group();
  private readonly glass = glass(5.2, false);
  private readonly plates: THREE.Mesh[];
  private k = -1; private last = 1; private hit = 0;
  constructor() {
    this.plates = WORN.map((_, n) => { const m = new THREE.Mesh(lump(n * 7 + 3, 0.3), this.glass.mat); m.castShadow = true; m.raycast = () => {}; m.renderOrder = 2; this.group.add(m); return m; });
  }
  /** The next one seen is another fight's. */
  forget(): void { this.k = -1; this.group.visible = false; }
  /** `bone`: where one of his bones is; `yaw`: the way he faces (three's, about y). */
  sync(now: IceNow, bone: (name: string) => THREE.Vector3 | null, yaw: number, dt: number): void {
    const want = now.open ? 0 : 0.35 + 0.65 * now.thick, u = this.glass.u, c = Math.cos(yaw), s = Math.sin(yaw);
    this.k = this.k < 0 ? want : this.k + (want - this.k) * (1 - Math.exp(-dt * 12));
    if (now.thick < this.last - 0.02) this.hit = 1;
    this.last = now.thick; this.hit = Math.max(0, this.hit - dt * 4);
    u.uThin.value = 1 - now.thick; u.uHit.value = this.hit; u.uBrittle.value += ((now.brittle ? 1 : 0) - u.uBrittle.value) * (1 - Math.exp(-dt * 7));
    this.group.visible = this.k > 0.03;
    WORN.forEach(([name, x, y, z, r], n) => {
      const at = bone(name), m = this.plates[n];
      m.visible = !!at;
      if (!at) return;
      m.position.set(at.x + x * c + z * s, at.y + y, at.z - x * s + z * c); m.rotation.set(0.3 * Math.sin(n * 2.2), yaw + n * 0.6, 0.3 * Math.cos(n * 1.7));
      m.scale.set(r * this.k, r * 0.85 * this.k, r * 0.62 * this.k);
    });
  }
}

/**
 * What a living hedge is drawn with: one growing mesh of limbs in painted bark, thorns, and cards of painted bramble leaves.
 * Its own shader lights it (warm sun, cool shade) and burns it: wood chars and glows in its grooves, leaves scorch.
 */
import * as THREE from 'three';
import type { V3 } from './math';
import { fxTexLoad } from './tex-ready';

const urls = import.meta.glob<string>('../../../../../content/generated/fx/briar-{bark,sprigs}.png', { eager: true, query: '?url', import: 'default' });
const tex: Record<string, THREE.Texture> = {};
if (typeof document !== 'undefined')
  for (const [path, url] of Object.entries(urls)) {
    const name = path.includes('bark') ? 'bark' : 'sprigs';
    fxTexLoad(new THREE.TextureLoader().loadAsync(url).then((t) => {
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      if (name === 'bark') t.wrapS = t.wrapT = THREE.RepeatWrapping;
      tex[name] = t;
    }, () => {}));
  }

/** What a vertex belongs to. */
export const BARK = 0, LEAF = 1, HORN = 2;

const vertexShader = /* glsl */ `
attribute vec3 tint;
attribute vec3 state; // what it is (and a tenth of its height over the ground), how burnt, how it glows
uniform float time;
varying vec3 vTint, vState, vNormal2, vPos;
varying vec2 vUv2;
void main() {
  vTint = tint; vState = state; vNormal2 = normal; vUv2 = uv;
  // a breeze: more the higher it is, and the leaves on their own
  float kind = floor(state.x + 0.5), h = (state.x - kind) * 10.0, a = 1.1 * position.x + 0.7 * position.z;
  vec3 p = position;
  p.xz += 0.014 * h * vec2(sin(1.3 * time + a), cos(1.1 * time + a));
  if (kind == ${LEAF}.0) p += 0.014 * sin(2.3 * time + 5.0 * position.x + 6.0 * position.z + vec3(0.0, 2.0, 4.0));
  vPos = p;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const fragmentShader = /* glsl */ `
uniform sampler2D bark, sprigs;
uniform float time, painted;
varying vec3 vTint, vState, vNormal2, vPos;
varying vec2 vUv2;
void main() {
  int kind = int(vState.x + 0.5);
  float burn = clamp(vState.y, 0.0, 1.0), groove = 0.0;
  vec3 base = vec3(1.0), n = normalize(vNormal2);
  if (kind == ${BARK} && painted > 0.5) {
    base = texture2D(bark, vUv2).rgb;
    groove = 1.0 - smoothstep(0.012, 0.05, dot(base, vec3(0.3, 0.6, 0.1)));
    base = mix(vec3(dot(base, vec3(0.3, 0.6, 0.1))), base, 0.72) * vec3(1.95, 1.9, 1.75);
  } else if (kind == ${LEAF}) {
    vec4 s = painted > 0.5 ? texture2D(sprigs, vUv2) : vec4(0.05, 0.25, 0.04, 1.0);
    if (s.a < 0.5) discard;
    base = s.rgb / max(s.a, 0.01);
    // the painted light rims tamed, or a mass of small leaves turns to speckle at game distance
    float l = dot(base, vec3(0.3, 0.6, 0.1));
    base = mix(base, l * vec3(0.5, 1.3, 0.32), 0.45) * 1.35 / (1.0 + 5.0 * l);
  }
  vec3 c = base * vTint;
  float grey = dot(c, vec3(0.3, 0.6, 0.1));
  c = kind == ${LEAF} ? mix(c, vec3(0.55, 0.2, 0.05) * (0.15 + 1.6 * grey), burn) : mix(c, vec3(0.022, 0.018, 0.02) + 0.22 * grey, burn);
  float sun = dot(n, normalize(vec3(-0.45, 0.75, 0.42)));
  float lit = kind == ${LEAF} ? smoothstep(-0.7, 0.9, sun) : smoothstep(-0.35, 0.85, sun);
  c *= mix(vec3(0.40, 0.36, 0.56), vec3(1.34, 1.2, 1.0), lit);
  float rim = pow(1.0 - abs(dot(n, normalize(cameraPosition - vPos))), 3.0);
  if (kind != ${LEAF}) c += rim * lit * vec3(0.16, 0.11, 0.06) * (1.0 - burn) * min(1.0, 8.0 * grey);   // (dark earth and dark wood take less of it)
  c += vState.z * vec3(2.2, 0.42, 0.03) * (0.02 + groove * groove) * (0.7 + 0.3 * sin(time * 6.0 + vPos.x * 5.0 + vPos.y * 7.0));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const shadowFragment = /* glsl */ `
#include <packing>
uniform sampler2D sprigs;
uniform float painted;
varying vec3 vState;
varying vec2 vUv2;
void main() {
  if (int(vState.x + 0.5) == ${LEAF} && painted > 0.5 && texture2D(sprigs, vUv2).a < 0.5) discard;
  gl_FragColor = packDepthToRGBA(gl_FragCoord.z);
}`;

/** A piece of the mesh, kept to be put back another frame. */
export interface Chunk { pos: Float32Array; nor: Float32Array; uv: Float32Array; tint: Float32Array; state: Float32Array; index: Uint32Array }

/** Vertices, triangles; grows when a crowd of hedges needs more. */
export class ThicketMesh {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Vertices in it this frame. */
  verts = 0;
  private tris = 0;
  private pos!: Float32Array; private nor!: Float32Array; private uv!: Float32Array; private tint!: Float32Array; private state!: Float32Array; private index!: Uint32Array;
  constructor() {
    const uniforms = { time: { value: 0 }, painted: { value: 0 }, bark: { value: null as THREE.Texture | null }, sprigs: { value: null as THREE.Texture | null } };
    const mat = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    this.mesh.customDepthMaterial = new THREE.ShaderMaterial({ vertexShader, fragmentShader: shadowFragment, uniforms, side: THREE.DoubleSide });
    this.mesh.frustumCulled = false; this.mesh.castShadow = true;
    this.room(4096, 12288);
  }
  private room(v: number, t: number): void {
    const grow = (old: Float32Array | undefined, n: number) => { const a = new Float32Array(n); if (old) a.set(old); return a; };
    this.pos = grow(this.pos, v * 3); this.nor = grow(this.nor, v * 3); this.uv = grow(this.uv, v * 2); this.tint = grow(this.tint, v * 3); this.state = grow(this.state, v * 3);
    const ix = new Uint32Array(t); if (this.index) ix.set(this.index); this.index = ix;
    const g = new THREE.BufferGeometry();
    for (const [name, a, n] of [['position', this.pos, 3], ['normal', this.nor, 3], ['uv', this.uv, 2], ['tint', this.tint, 3], ['state', this.state, 3]] as const) g.setAttribute(name, new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(this.index, 1).setUsage(THREE.DynamicDrawUsage));
    this.mesh.geometry.dispose(); this.mesh.geometry = g;
  }
  begin(t: number): void {
    const u = this.mesh.material.uniforms;
    u.time.value = t; u.bark.value = tex.bark ?? null; u.sprigs.value = tex.sprigs ?? null; u.painted.value = tex.bark && tex.sprigs ? 1 : 0;
    this.verts = this.tris = 0;
  }
  vert(p: V3, n: V3, u: number, v: number, tint: V3, kind: number, burn: number, glow: number): number {
    if ((this.verts + 1) * 3 > this.pos.length) this.room(this.verts * 2, this.index.length * 2);
    const k = this.verts++;
    this.pos.set(p, k * 3); this.nor.set(n, k * 3); this.tint.set(tint, k * 3);
    this.uv[k * 2] = u; this.uv[k * 2 + 1] = v;
    this.state[k * 3] = kind; this.state[k * 3 + 1] = burn; this.state[k * 3 + 2] = glow;
    return k;
  }
  /** How many corners of triangles are in it. */
  get corners(): number { return this.tris; }
  /** A copy of what was added since `v` vertices and `c` corners. */
  cut(v: number, c: number): Chunk {
    const of = (a: Float32Array, n: number) => a.slice(v * n, this.verts * n);
    return { pos: of(this.pos, 3), nor: of(this.nor, 3), uv: of(this.uv, 2), tint: of(this.tint, 3), state: of(this.state, 3), index: this.index.slice(c, this.tris).map((i) => i - v) };
  }
  /** Puts a kept piece back. */
  paste(k: Chunk): void {
    const n = k.pos.length / 3, v = this.verts;
    while (v + n > this.pos.length / 3 || this.tris + k.index.length > this.index.length) this.room(this.pos.length / 3 * 2, this.index.length * 2);
    this.pos.set(k.pos, v * 3); this.nor.set(k.nor, v * 3); this.uv.set(k.uv, v * 2); this.tint.set(k.tint, v * 3); this.state.set(k.state, v * 3);
    for (let i = 0; i < k.index.length; i++) this.index[this.tris + i] = k.index[i] + v;
    this.verts += n; this.tris += k.index.length;
  }
  /** Runs `f` over the vertices from `v` on, with where each one's position and state start: it may change both. */
  each(v: number, f: (pos: Float32Array, state: Float32Array, i: number) => void): void { for (let i = v; i < this.verts; i++) f(this.pos, this.state, i * 3); }
  tri(a: number, b: number, c: number): void {
    if (this.tris + 3 > this.index.length) this.room(this.pos.length / 3, this.index.length * 2);
    this.index[this.tris++] = a; this.index[this.tris++] = b; this.index[this.tris++] = c;
  }
  finish(): void {
    const g = this.mesh.geometry;
    this.mesh.visible = this.tris > 0;
    g.setDrawRange(0, this.tris);
    if (!this.tris) return;
    for (const name of ['position', 'normal', 'uv', 'tint', 'state']) { const a = g.getAttribute(name) as THREE.BufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(0, this.verts * a.itemSize); a.needsUpdate = true; }
    g.index!.clearUpdateRanges(); g.index!.addUpdateRange(0, this.tris); g.index!.needsUpdate = true;
  }
  dispose(): void { this.mesh.geometry.dispose(); this.mesh.material.dispose(); (this.mesh.customDepthMaterial as THREE.Material).dispose(); }
}

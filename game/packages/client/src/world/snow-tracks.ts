/**
 * The tracks feet leave in the mountain pass's snow. The snow itself is only a picture on the ground (land-look.ts snowOn), so
 * a track is shade and light laid over it: a thin layer, drawn only on the squares somebody has walked, that darkens the snow
 * where it is pressed and brightens the rim it pushes up. How it is pressed is kept in a picture round the camera.
 * Only drawing: nothing in the sim knows of it. why: code/2026-12-29-thick-snow
 */
import * as THREE from 'three';
import { GROUND_GLSL, GROUND_U, GROUND_VER } from './kit-ground';
import { LAND_U } from './land-look';
import { workAdd } from '@wizard-sim/sim';

/** The picture: texels to a u, u across; and how many squares, a u each, that is. */
const TK = 12, SIDE = 64, TN = TK * SIDE;
/** How far (u) the layer is held off the ground's true height: the drawn floor misses that by up to 0.18 (relief-map.ts). Each point shows the track that the camera sees behind it. */
const LIFT = 0.2, SEEN = LIFT * 0.95;
/** A square whose corners differ by this much (u) lies over a step, and isn't drawn: it would hang there as a ramp. */
const STEEP = 1;
/** Quads along a square's side, and its points. */
const Q = 2, V = (Q + 1) * (Q + 1);

const wrap = (n: number, m: number): number => ((n % m) + m) % m;

const material = (tex: THREE.Texture): THREE.ShaderMaterial => {
  const m = new THREE.ShaderMaterial({
    uniforms: { ...GROUND_U, stTex: { value: tex } } as Record<string, THREE.IUniform>,
    // (what lies under it times twice this: the snow keeps its own light and shadow, and can come out brighter)
    transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `varying vec2 vAt; void main() { vAt = position.xz - vec2(0.0, ${SEEN.toFixed(3)}); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
#include <common>
varying vec2 vAt; uniform sampler2D stTex;
${GROUND_GLSL}
vec2 pressed(vec2 p) { return textureLod(stTex, p * ${(1 / SIDE).toFixed(6)}, 0.0).rg; }
float dip(vec2 p) { vec2 t = pressed(p); return 0.15 * t.y * (1.0 - t.x) - 0.34 * t.x; }
void main() {
  vec2 t = pressed(vAt);
  if (max(t.x, t.y) < 0.01) discard;
  // (is it snow that the camera sees here? asked where its look meets the snow's middling height)
  float o = 0.06, on = smoothstep(0.02, 0.14, snowF(vAt + vec2(0.0, 0.3)).x) * smoothstep(2.7, 3.1, snowRoad(vAt));   // (a road's grit lies over the snow)
  vec3 n = normalize(vec3((dip(vAt - vec2(o, 0.0)) - dip(vAt + vec2(o, 0.0))) / (2.0 * o), 1.0, (dip(vAt - vec2(0.0, o)) - dip(vAt + vec2(0.0, o))) / (2.0 * o)));
  float lit = clamp(dot(n, snToSun) / snToSun.y, 0.0, 1.35);
  vec3 c = mix(vec3(1.0), vec3(0.66, 0.76, 0.93), t.x) * mix(vec3(0.40, 0.55, 0.84), vec3(1.0), min(lit, 1.0)) * (1.0 + 0.5 * max(lit - 1.0, 0.0));
  gl_FragColor = vec4(mix(vec3(1.0), c, on) * 0.5, 1.0);
}`,
  });
  m.customProgramCacheKey = () => `snow-tracks${GROUND_VER}`;
  return m;
};

/** Whether the land being drawn has snow that takes tracks. */
export const takesTracks = (): boolean => LAND_U.grLand.value === 2;

/** `up`: in the air, over the snow. */
export interface Walker { id: number; x: number; z: number; r: number; up?: boolean }

export class SnowTracks {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Pressed down, and pushed up, 0 to 255 a texel; the picture wraps round, so a square walked 64 u on takes over the texels of the one it hides behind. */
  private readonly px = new Uint8Array(TN * TN * 2);
  private readonly tex = new THREE.DataTexture(this.px, TN, TN, THREE.RGFormat);
  /** Which square of the land each square of the picture holds, x and z; NaN: none yet. */
  private readonly holds = new Float64Array(SIDE * SIDE * 2).fill(NaN);
  private readonly pos = new THREE.BufferAttribute(new Float32Array(SIDE * SIDE * V * 3), 3);
  private readonly idx = new THREE.BufferAttribute(new Uint16Array(SIDE * SIDE * Q * Q * 6), 1);
  private readonly last = new Map<number, { x: number; z: number; run: number; foot: number }>();
  private count = 0;
  /** Squares of the picture changed since the graphics card last got them. */
  private readonly changed = new Set<number>();
  private readonly from = new THREE.DataTexture(this.px, TN, TN, THREE.RGFormat);
  private readonly box = new THREE.Box2();
  private readonly at0 = new THREE.Vector2();
  private frame = 0;

  /** `height`: the drawn ground's height at a scene point. */
  constructor(private readonly height: (x: number, z: number) => number) {
    Object.assign(this.tex, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 2, needsUpdate: true });
    this.from.unpackAlignment = 2;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', this.pos); g.setIndex(this.idx); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, material(this.tex));
    Object.assign(this.mesh, { frustumCulled: false, name: 'snow-tracks', raycast: () => undefined });
  }

  /** Forget every track (another land). */
  clear(): void { this.px.fill(0); this.holds.fill(NaN); this.last.clear(); this.count = 0; this.mesh.geometry.setDrawRange(0, 0); this.changed.clear(); this.tex.needsUpdate = true; }

  /** How deep the snow is pressed at a scene point, 0 to 1. */
  at(x: number, z: number): number {
    const s = (wrap(Math.floor(z), SIDE) * SIDE + wrap(Math.floor(x), SIDE)) * 2;
    if (this.holds[s] !== Math.floor(x) || this.holds[s + 1] !== Math.floor(z)) return 0;
    return this.px[(wrap(Math.floor(z * TK), TN) * TN + wrap(Math.floor(x * TK), TN)) * 2] / 255;
  }
  /** Whether the layer covers the ground at a scene point. */
  covers(x: number, z: number): boolean { const s = (wrap(Math.floor(z), SIDE) * SIDE + wrap(Math.floor(x), SIDE)) * 2; return this.holds[s] === Math.floor(x) && this.holds[s + 1] === Math.floor(z); }
  /** Squares drawn. */
  get squares(): number { return this.count; }

  /** Have the picture hold the land's square (cx, cz), blank if it held another. */
  private take(cx: number, cz: number): void {
    const n = wrap(cz, SIDE) * SIDE + wrap(cx, SIDE), was = this.holds[n * 2];
    this.changed.add(n);
    if (was === cx && this.holds[n * 2 + 1] === cz) return;
    const X = wrap(cx, SIDE) * TK, Z = wrap(cz, SIDE) * TK;
    if (was === was) for (let j = 0; j < TK; j++) this.px.fill(0, ((Z + j) * TN + X) * 2, ((Z + j) * TN + X + TK) * 2);
    this.holds[n * 2] = cx; this.holds[n * 2 + 1] = cz;
    const h: number[] = [];
    for (let j = 0; j <= Q; j++) for (let i = 0; i <= Q; i++) h.push(this.height(cx + i / Q, cz + j / Q));
    const flat = Math.max(...h) - Math.min(...h) < STEEP;   // (false with a NaN in it: off the ground)
    for (let k = 0; k < V; k++) this.pos.setXYZ(n * V + k, cx + (k % (Q + 1)) / Q, flat ? h[k] + LIFT : -1000, cz + Math.floor(k / (Q + 1)) / Q);
    this.pos.addUpdateRange(n * V * 3, V * 3); this.pos.needsUpdate = true;
    if (was === was) return;
    // (points are 16 bits, so the squares past 7281 would need more: there are 4096)
    let k = this.count * Q * Q * 6;
    this.idx.addUpdateRange(k, Q * Q * 6); this.idx.needsUpdate = true;
    for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) {
      const a = n * V + j * (Q + 1) + i, b = a + Q + 1;
      for (const v of [a, b, a + 1, a + 1, b, b + 1]) this.idx.setX(k++, v);
    }
    this.count++; this.mesh.geometry.setDrawRange(0, k);
  }

  /** Press the snow at (x, z), r u to each side, `deep` 0 to 1, its wall `soft` u wide; what is pressed out stands up round it, `rim` 0 to 1. A foot's print is `long` times as long along (ux, uz) as it is wide. */
  press(x: number, z: number, r: number, deep: number, soft = 0.34, rim = 0.5, long = 1, ux = 1, uz = 0): void {
    const n = Math.ceil((r * long + 0.4) * TK), cx = Math.round(x * TK), cz = Math.round(z * TK);
    for (let j = Math.floor((cz - n) / TK); j <= Math.floor((cz + n) / TK + SEEN); j++) for (let i = Math.floor((cx - n) / TK); i <= Math.floor((cx + n) / TK); i++) this.take(i, j);
    const at = r + soft / 2, out = r + 0.4, lie = r * (long - 1), low = r - soft / 2;   // (no hypot here: in a crowd this runs for tens of thousands of texels a frame)
    workAdd('snow pressed', (2 * n + 1) ** 2);
    for (let b = -n; b <= n; b++) {
      const dz = (cz + b) / TK - z, row = wrap(cz + b, TN) * TN;
      for (let a = -n; a <= n; a++) {
        const dx = (cx + a) / TK - x, l = Math.max(0, Math.abs(dx * ux + dz * uz) - lie), c = dx * uz - dz * ux, d = Math.sqrt(l * l + c * c);
        if (d >= out) continue;
        const q = (row + wrap(cx + a, TN)) * 2, t = d <= low ? 1 : d >= at ? 0 : (at - d) / soft, down = t * t * (3 - 2 * t) * deep * 255, up = (1 - Math.abs(d - r - 0.2) / 0.2) * rim * 255;
        if (down > this.px[q]) this.px[q] = down;
        if (up > this.px[q + 1]) this.px[q + 1] = up;
      }
    }
  }

  /** Who stands where on the ground now, and where the camera looks (scene u). Who is far off leaves none: the picture is 64 u wide, and theirs would take the place of tracks in view. */
  sync(bodies: readonly Walker[], cx: number, cz: number): void {
    for (const b of bodies) {
      if (b.up || Math.abs(b.x - cx) > SIDE / 2 - 2 || Math.abs(b.z - cz) > SIDE / 2 - 2) { this.last.delete(b.id); continue; }
      let l = this.last.get(b.id);
      const far = l ? Math.hypot(b.x - l.x, b.z - l.z) : 9;
      if (!l || far > 4) { this.last.set(b.id, l = { x: b.x, z: b.z, run: 0, foot: 1 }); this.press(b.x, b.z, b.r * 0.8, 0.45); continue; }   // (new here, or blinked)
      if (far < 0.18) continue;
      // a shallow furrow the robe drags, and deep prints in it, left and right
      const ux = (b.x - l.x) / far, uz = (b.z - l.z) / far, n = Math.ceil(far / 0.16), step = far / n;
      for (let s = 1; s <= n; s++) {
        const x = l.x + ux * s * step, z = l.z + uz * s * step;
        this.press(x, z, b.r * 0.85 + 0.05 * Math.sin(x * 1.7 + z * 1.1), 0.5); l.run += step;
        if (l.run > 0.8) { l.run = 0; l.foot = -l.foot; this.press(x - uz * 0.2 * l.foot, z + ux * 0.2 * l.foot, 0.15, 1, 0.17, 0.25, 1.8, ux, uz); }
      }
      l.x = b.x; l.z = b.z;
    }
  }

  /** Hand the graphics card what has changed: a third of the frames will do, since the newest bit of a track is still under whoever makes it. Only the squares changed, till they are so many that the whole picture (1.2 MB) is the shorter way. */
  upload(renderer: THREE.WebGLRenderer): void {
    if (!this.changed.size || ++this.frame % 3) return;
    if (this.changed.size > 96) this.tex.needsUpdate = true;
    else for (const n of this.changed) {
      this.at0.set((n % SIDE) * TK, Math.floor(n / SIDE) * TK); this.box.min.copy(this.at0); this.box.max.copy(this.at0).addScalar(TK);
      renderer.copyTextureToTexture(this.from, this.tex, this.box, this.at0);
    }
    this.changed.clear();
  }
}

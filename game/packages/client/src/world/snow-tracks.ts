/**
 * The tracks feet leave in the mountain pass's snow. The snow itself is only a picture on the ground (land-look.ts snowOn), so
 * a track is shade and light laid over it: a thin layer, drawn only on the squares somebody has walked, that darkens the snow
 * where it is pressed and brightens the rim it pushes up. How it is pressed is kept in a picture round the camera.
 * Only drawing: nothing in the sim knows of it. why: code/2026-12-29-thick-snow
 */
import * as THREE from 'three';
import { GROUND_U, groundGlsl, groundKey } from './kit-ground';
import { GroundPicture, wrap } from './ground-picture';
import { LAND_U } from './land-look';
import { workAdd } from '@wizard-sim/sim';

/** The picture: texels to a u, u across; and how many squares, a u each, that is. */
const TK = 12, SIDE = 64, TN = TK * SIDE;
/** How far (u) the layer is held off the ground's true height: the drawn floor misses that by up to 0.18 (relief-map.ts). Each point shows the track that the camera sees behind it. */
const LIFT = 0.2, SEEN = LIFT * 0.95;
const material = (tex: THREE.Texture): THREE.ShaderMaterial => {
  const m = new THREE.ShaderMaterial({
    uniforms: { ...GROUND_U, stTex: { value: tex } } as Record<string, THREE.IUniform>,
    // (what lies under it times twice this: the snow keeps its own light and shadow, and can come out brighter)
    transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `varying vec2 vAt; void main() { vAt = position.xz - vec2(0.0, ${SEEN.toFixed(3)}); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
#include <common>
varying vec2 vAt; uniform sampler2D stTex;
//ground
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
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('//ground', groundGlsl()); };
  m.customProgramCacheKey = () => `snow-tracks${groundKey()}`;
  return m;
};

/** Whether the land being drawn has snow that takes tracks. */
export const takesTracks = (): boolean => LAND_U.grLand.value === 2;

/** `up`: in the air, over the snow. */
export interface Walker { id: number; x: number; z: number; r: number; up?: boolean }

/** In the picture: how far the snow is pressed down, and pushed up. */
export class SnowTracks extends GroundPicture {
  private readonly last = new Map<number, { x: number; z: number; run: number; foot: number }>();

  /** `height`: the drawn ground's height at a scene point. */
  constructor(height: (x: number, z: number) => number) { super('snow-tracks', TK, SIDE, 2, LIFT, height, material); }

  override clear(): void { super.clear(); this.last.clear(); }

  /** How deep the snow is pressed at a scene point, 0 to 1. */
  at(x: number, z: number): number { return this.read(x, z, 0); }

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
}

/**
 * Fireflies over the grass of a green land from dusk till before sunrise: small warm lights that wander, glow and go out by turns. A spell
 * near them puts them out for a moment. One draw call. They come out of the place and the clock alone. why: design/2027-01-02-wild-animals-you-cannot-hurt
 */
import * as THREE from 'three';
import { HOUR } from '@wizard-sim/sim';
import { dice } from './wildlife-rules';

/** At most so many at once; u between the spots that can have one, the share that do, u round the picture's middle they are made for, and where they fade (each is out before it is left away). */
const MANY = 180, APART = 3.6, SHARE = 0.34, NEAR = 36, FADES = [27, 32] as const;
const { smoothstep } = THREE.MathUtils;
/** How many of them glow at an hour, 0 to 1. */
export const glowAt = (hour: number): number => (hour < HOUR.gold ? 1 - smoothstep(hour, HOUR.dark + 0.3, HOUR.sunrise - 0.1) : smoothstep(hour, HOUR.sunset + 0.4, HOUR.dusk));

export class Fireflies {
  private readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private spots: { x: number; y: number; h: number; n: number }[] = [];
  private at = [NaN, NaN];
  private looked = -99;
  private dim = new Map<string, number>();

  constructor(parent: THREE.Object3D) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MANY * 3), 3)); g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(MANY), 1));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float glow; varying float vG; void main() { vG = glow; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = projectionMatrix[1][1] * 260.0 / -mv.z * (0.7 + 0.3 * glow); }',
      fragmentShader: 'varying float vG; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(0.26, 0.10, d) + 0.35 * pow(max(0.0, 1.0 - d), 2.5); gl_FragColor = vec4(vec3(1.0, 0.72, 0.20) * a * vG * 1.5, 1.0); }',
    }));
    this.points.frustumCulled = false; this.points.raycast = () => {}; this.points.visible = false; parent.add(this.points);
  }

  sync(ex: number, ey: number, t: number, hour: number, here: boolean, scares: readonly { x: number; y: number; r: number }[], free: (x: number, y: number) => boolean, ground: (x: number, y: number) => THREE.Vector3): void {
    const glow = here ? glowAt(hour) : 0; this.points.visible = glow > 0.01;
    if (!this.points.visible) { this.at = [NaN, NaN]; return; }
    // (looked over again every 2 s: just after the party was moved, the ground there isn't known yet)
    if (!(Math.hypot(this.at[0] - ex, this.at[1] - ey) < 3 && Math.abs(t - this.looked) < 2)) {
      this.at = [ex, ey]; this.looked = t; this.spots = [];
      const r = Math.ceil(NEAR / APART), ci = Math.round(ex / APART), cj = Math.round(ey / APART);
      for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
        // (they keep together: a patch has many, and the next none)
        if (dice(i, j, 3) > SHARE * 2 * dice(Math.floor(i / 4), Math.floor(j / 4), 9) || this.spots.length >= MANY) continue;
        const x = (i + dice(i, j, 1) - 0.5) * APART, y = (j + dice(i, j, 2) - 0.5) * APART; if (Math.hypot(x - ex, y - ey) < NEAR && free(x, y)) this.spots.push({ x, y, h: ground(x, y).y, n: dice(i, j, 4) * 100 });
      }
    }
    const p = this.points.geometry.getAttribute('position') as THREE.BufferAttribute, a = this.points.geometry.getAttribute('glow') as THREE.BufferAttribute;
    this.spots.forEach((s, k) => {
      const key = `${s.x},${s.y}`, hushed = scares.some((c) => Math.hypot(c.x - s.x, c.y - s.y) < c.r); if (hushed) this.dim.set(key, t);
      const q = s.n, x = s.x + 1.1 * Math.sin(t * 0.31 + q) + 0.4 * Math.sin(t * 0.83 + q * 2.1), y = s.y + 1.1 * Math.cos(t * 0.27 + q * 1.7) + 0.4 * Math.sin(t * 0.71 + q * 3.3), g = ground(s.x, s.y);
      p.setXYZ(k, g.x + x - s.x, s.h + 1.1 + 0.5 * Math.sin(t * 0.47 + q * 1.3), g.z + y - s.y);
      a.setX(k, glow * (1 - smoothstep(Math.hypot(s.x - ex, s.y - ey), FADES[0], FADES[1])) * smoothstep(Math.sin(t * (0.9 + 0.5 * dice(q, 1)) + q * 5), -0.35, 0.6) * Math.min(1, Math.max(0, (t - (this.dim.get(key) ?? -99) - 2) / 2)));
    });
    for (const [key, at] of this.dim) if (t - at > 5 || t < at) this.dim.delete(key);
    p.needsUpdate = a.needsUpdate = true; this.points.geometry.setDrawRange(0, this.spots.length);
  }
}

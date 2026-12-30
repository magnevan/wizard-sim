/**
 * The shadows people throw in a lamp's light, away from its foot, in the lamps' story (sim lamps.ts): who has one is what the story is about,
 * and the moon's shadow doesn't show where a lamp burns. One dark sheet per lamp, wider than its pool of light (town-lamps.ts), since what a lamp lights goes on past that.
 * why: design/2026-12-29-the-lamps
 */
import * as THREE from 'three';
import { groundSheet, layOver } from './ground-sheet';
import { KIND, MAX_BODIES, inLamps, longShadow, shadowless, type World } from '@wizard-sim/sim';

/** Somebody who throws one: scene u, and × as long as others'. */
export interface Cast { x: number; z: number; long: number }
/** Most in one lamp's light; half a body's width and its height (u); how dark, how much of that is left at the far end, how long one gets at the most (u), and × the pool that people have one in. */
const SHADE = { most: 8, half: 0.36, tall: 1.75, dark: 0.9, end: 0.75, longest: 6, wider: 1.7 };

/** Everybody on their feet who has a shadow now. None outside the story. */
export function castsNow(w: World, drawnAt: (i: number) => readonly [number, number], ground: (x: number, y: number) => THREE.Vector3): Cast[] {
  const all: Cast[] = [], b = w.bodies;
  if (inLamps(w)) for (let i = 0; i < MAX_BODIES; i++) {
    if ((b.kind[i] !== KIND.wizard || !w.seats.active[i]) && b.kind[i] !== KIND.ally || b.downed[i] || b.down[i] || shadowless(w, i)) continue;
    const p = ground(...drawnAt(i)); all.push({ x: p.x, z: p.z, long: longShadow(w, i) ? 1.9 : 1 });
  }
  return all;
}

export class LampShade {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly at = Array.from({ length: SHADE.most }, () => new THREE.Vector4());
  private readonly far: number;
  /** `light`: u from the lamp's foot that its pool ends. */
  constructor(light: number) {
    const far = this.far = light * SHADE.wider;
    this.mesh = new THREE.Mesh(groundSheet(far * 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uAt: { value: this.at }, uN: { value: 0 }, uFar: { value: far }, uDark: { value: 0 }, uFlame: { value: new THREE.Vector2() } },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      // (uAt: from the flame's foot, how far its own shadow reaches past it, and how far off it stands)
      fragmentShader: `
        varying vec2 vP; uniform vec4 uAt[${SHADE.most}]; uniform float uN, uFar, uDark; uniform vec2 uFlame;
        void main() {
          vec2 q = vP - uFlame; float a = 0.0;
          for (int i = 0; i < ${SHADE.most}; i++) {
            if (float(i) >= uN) break;
            vec2 way = uAt[i].xy / uAt[i].w; float s = dot(q, way) - uAt[i].w, u = s / uAt[i].z, side = abs(way.x * q.y - way.y * q.x);
            // (skirts, round shoulders, and a head that is narrower)
            float trunk = sqrt(1.0 - pow(clamp((u - 0.5) / 0.24, 0.0, 1.0), 2.0)), head = 0.62 * sqrt(max(0.0, 1.0 - pow((u - 0.84) / 0.16, 2.0)));
            float half_ = ${SHADE.half} * (1.0 + 0.35 * u) * max(trunk, head), soft = 0.05 + 0.14 * max(0.0, u);
            a = max(a, (1.0 - smoothstep(half_ - soft, half_ + soft, side)) * smoothstep(-0.3, 0.0, s) * (1.0 - smoothstep(0.97, 1.02, u)) * mix(1.0, ${SHADE.end}, clamp(u, 0.0, 1.0)));
          }
          gl_FragColor = vec4(0.012, 0.014, 0.035, a * uDark * (1.0 - smoothstep(0.75 * uFar, uFar, length(vP))));
        }`,
    }));
    this.mesh.position.y = 0.03; this.mesh.renderOrder = 1; this.mesh.raycast = () => {};
  }
  /** `lamp`: its foot (scene u), `flame` from there, `k` how much it burns. */
  sync(lamp: THREE.Vector3, flame: THREE.Vector3, k: number, casts: readonly Cast[]): void {
    let n = 0;
    if (k > 0) for (const c of casts) {
      const x = c.x - lamp.x - flame.x, z = c.z - lamp.z - flame.z, d = Math.hypot(x, z);
      if (n < SHADE.most && d < this.far && d > 0.3) this.at[n++].set(x, z, Math.min(SHADE.longest, Math.max(0.6, d) * SHADE.tall / Math.max(0.5, flame.y - SHADE.tall)) * c.long, d);
    }
    this.mesh.visible = n > 0; if (n) layOver(this.mesh.geometry, lamp);
    const u = this.mesh.material.uniforms; u.uN.value = n; u.uDark.value = SHADE.dark * k; u.uFlame.value.set(flame.x, flame.z);
  }
}

/**
 * The ground burnt by the fire round the Water well (sim basin.ts): black earth with burnt straw on it, out past the flames
 * and in front of the keeper's stone, where the fire has been and you can step on. It stays, a little paler, once the fire is out.
 */
import * as THREE from 'three';
import { BASIN, OLD_STONE } from '@wizard-sim/sim';
import { GroundDecal, type HeightAt } from './fx/decal';

/** u round the well the ground is burnt, and round the front of the stone: its middle from the well, and how far each way. */
const ROUND = 6.5, FRONT = [5.2, 6.1, 4.4, 3] as const;
const f = (x: number): string => x.toFixed(3);

const SCORCH = /* glsl */ `
uniform vec4 uAt; uniform float uK;
vec4 decal(vec3 wp) {
  vec2 p = wp.xz - uAt.xy, s = abs(p - vec2(${f(BASIN.stone[0])}, ${f(BASIN.stone[1])}));
  float r = length(p);
  if (r < uAt.z || (s.x < ${f(OLD_STONE.w / 2 - 0.2)} && s.y < ${f(OLD_STONE.d / 2 - 0.2)})) return vec4(0.0);
  float n = fbm3(vec3(p * 1.1, 5.0)) - 0.5, fine = fbm3(vec3(p * 5.0, 9.0)) - 0.5;
  float near = max(1.0 - r / ${f(ROUND)}, 1.0 - length((p - vec2(${f(FRONT[0])}, ${f(FRONT[1])})) / vec2(${f(FRONT[2])}, ${f(FRONT[3])})));
  float m = smoothstep(0.0, 0.2, near + n * 0.42 + fine * 0.2) * uK;
  if (m <= 0.0) return vec4(0.0);
  vec3 c = mix(vec3(0.022, 0.014, 0.009), vec3(0.085, 0.052, 0.03), smoothstep(-0.25, 0.3, fine + n * 0.6));
  float a = m * (0.95 + 0.2 * fine);
  // burnt straw, lying all ways: at most one stalk to a cell in each of four layers
  for (int i = 0; i < 4; i++) {
    float t = float(i) * 0.8 + 0.3;
    vec2 g = mat2(cos(t), sin(t), -sin(t), cos(t)) * p * (1.7 + 0.25 * float(i)) + float(i) * 7.3, cell = floor(g), q = fract(g) - 0.5;
    float id = cell.x * 157.0 + cell.y * 311.0 + float(i) * 53.0, way = (rnd(id, 1.0) - 0.5) * 1.4;
    if (rnd(id, 2.0) > 0.5) continue;
    q = mat2(cos(way), sin(way), -sin(way), cos(way)) * q;
    float stalk = smoothstep(0.035, 0.012, abs(q.y + 0.05 * q.x * q.x)) * smoothstep(0.42, 0.36, abs(q.x)) * m;
    c = mix(c, mix(vec3(0.05, 0.03, 0.015), vec3(0.36, 0.21, 0.07), rnd(id, 3.0) * rnd(id, 3.0)), stalk);
    a = max(a, stalk * 0.95);
  }
  a = clamp(a, 0.0, 1.0);
  return vec4(c * a, a);
}`;

export class Scorch {
  private bed: GroundDecal;
  constructor(at: readonly [number, number], clean: number, height: HeightAt) {
    this.bed = new GroundDecal({ look: SCORCH, uniforms: { uAt: { value: new THREE.Vector4(at[0], at[1], clean, 0) }, uK: { value: 1 } }, step: 0.25, order: -2 }, height);
    this.bed.cover({ x0: at[0] - 8, z0: at[1] - 8, x1: at[0] + 10.5, z1: at[1] + 10 });
  }
  get mesh(): THREE.Mesh { return this.bed.mesh; }
  /** `k`: how black it is, 0 to 1. */
  sync(k: number): void { this.bed.mesh.visible = k > 0; this.bed.u.uK.value = k; }
}

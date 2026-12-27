import * as THREE from 'three';
import { MAX_SEATS } from '@wizard-sim/sim';
import { FLOOR_GAS_RAMP, NOISE_TEX } from './glsl';
import { hash } from './math';
import { NOISE_U } from './noise-tex';
import { premulMaterial } from './particles';
import type { Batch } from './standins-batch';

// A bed of coals following the ground, with banks of flame rising from it.
// The outer bank marks the exact reach. The inner one stays at the wizard's feet.
const sides = 80, floorRows = 8;
const banks = ['rim', 'innerRim', 'hem'] as const;
const rows = floorRows + 2 * banks.length;
const vertexShader = /* glsl */ `
in vec4 aLocal; // offset from wearer, height on flame (-1 on floor), reach
in vec2 aHeat;  // strength, beat
out vec4 vLocal;
out vec2 vHeat;
void main() {
  vLocal = aLocal;
  vHeat = aHeat;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;

const fragmentShader = /* glsl */ `
${NOISE_TEX}
${FLOOR_GAS_RAMP}
uniform float uTime;
in vec4 vLocal;
in vec2 vHeat;
out vec4 fxColor;
void main() {
  vec2 p = vLocal.xy;
  float h = vLocal.z, reach = vLocal.w, r = length(p);
  float angle = atan(p.y, p.x);
  // Three hot currents wind out from the hem and lift the flames as they pass.
  float wave = 0.5 + 0.5 * cos(3.0 * angle + 4.5 * r - 4.0 * uTime);
  float beat = vHeat.y;
  float a, heat;
  if (h < 0.0) {
    float n = fbm3(vec3(p * 3.5, uTime * 1.8));
    float d = min(abs(r - 0.85), abs(r - reach + 0.12));
    float coal = 1.0 - smoothstep(0.0, 0.48, d);
    float eddy = smoothstep(0.85, 1.45, wave + n * 0.7);
    float fire = coal * (0.4 + n) + eddy * 0.65;
    a = (0.16 + 0.9 * fire) * smoothstep(0.25, 0.8, r) * smoothstep(0.0, 0.12, reach - r);
    heat = 1.16 - fire * 0.62 - beat * 0.09;
  } else {
    // Sample the same rising, stretched gas as Fire's patch, swept around the wearer.
    vec2 tangent = vec2(-p.y, p.x) / r;
    vec3 q = vec3((p - tangent * h * 0.65) * 3.7, h * 2.1 - uTime * 4.3);
    q.xy += (vnoise3(q * 0.55) - 0.5) * 1.6;
    float n = fbm3(q);
    float fuel = n + 0.21 * wave + 0.07 * beat - 0.37 - h * 0.58;
    a = smoothstep(0.0, 0.16, fuel) * (1.0 - smoothstep(0.75, 1.0, h));
    heat = 0.8 - 1.6 * fuel + 0.22 * h;
  }
  a = clamp(a * vHeat.x, 0.0, 1.0);
  fxColor = vec4(gasRamp(heat) * a, a);
}`;

const attribute = (size: number) => new THREE.BufferAttribute(new Float32Array(MAX_SEATS * sides * rows * size), size).setUsage(THREE.DynamicDrawUsage);

export class FireAura {
  private readonly geo = new THREE.BufferGeometry();
  private readonly pos = attribute(3);
  private readonly local = attribute(4);
  private readonly heat = attribute(2);
  private readonly time = { value: 0 };
  private readonly mat = premulMaterial(new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader, fragmentShader, side: THREE.DoubleSide,
    uniforms: { ...NOISE_U, uTime: this.time },
  }));
  readonly mesh = new THREE.Mesh(this.geo, this.mat);
  private count = 0;

  constructor() {
    this.mesh.name = 'aura.fire';
    this.mesh.frustumCulled = false;
    this.mat.forceSinglePass = true;
    this.geo.setAttribute('position', this.pos);
    this.geo.setAttribute('aLocal', this.local);
    this.geo.setAttribute('aHeat', this.heat);
    const indices = [];
    for (let i = 0; i < MAX_SEATS; i++) {
      for (let row = 0; row < rows - 1; row++) {
        // Leave a gap between the ground and each separate flame sheet.
        if (row >= floorRows - 1 && (row - floorRows + 1) % 2 === 0) continue;
        for (let j = 0; j < sides; j++) {
          const base = (i * rows + row) * sides, a = base + j, b = base + (j + 1) % sides;
          indices.push(a, b, a + sides, b, b + sides, a + sides);
        }
      }
    }
    this.geo.setIndex(indices);
  }

  begin(t: number) {
    this.time.value = t;
    this.count = 0;
    this.mesh.visible = false;
  }

  add(B: Batch, x: number, z: number, reach: number, power: number, cycle: number) {
    const t = this.time.value, beat = 0.5 + 0.5 * Math.cos(2 * Math.PI * cycle);
    const base = this.count++ * rows * sides;
    for (let j = 0; j < sides; j++) {
      const angle = 2 * Math.PI * j / sides, dx = Math.cos(angle), dz = Math.sin(angle);
      const put = (row: number, r: number, h: number, y: number) => {
        const i = base + row * sides + j;
        this.pos.setXYZ(i, x + dx * r, y, z + dz * r);
        this.local.setXYZW(i, dx * r, dz * r, h, reach);
        this.heat.setXY(i, power, beat);
      };
      for (let row = 0; row < floorRows; row++) {
        const r = 0.25 + (reach - 0.25) * row / (floorRows - 1);
        put(row, r, -1, B.ground(x + dx * r, z + dz * r) + 0.04);
      }
      // Crossing the two skins at the rim keeps the fire thick even viewed edge-on.
      const bankAt = (bank: typeof banks[number], r: number, lean: number, height: number) => {
        const row = floorRows + 2 * banks.indexOf(bank);
        const g = B.ground(x + dx * r, z + dz * r);
        put(row, r, 0, g + 0.02);
        put(row + 1, r + lean, 1, g + height);
      };
      bankAt('rim', reach - 0.1, -0.46, 1.45);
      bankAt('innerRim', reach - 0.42, 0.36, 0.84);
      bankAt('hem', 0.85, 0.45, 2.1 - 1.3 * Math.max(0, dz));
    }
    // Flecks peel off both banks and drift with the swirl.
    for (let j = 0; j < 10 * reach; j++) {
      const f = (t * (0.8 + hash(j) * 0.6) + hash(j + 43)) % 1;
      const a = j * 2.4 + f * 0.7, r = j % 3 ? reach - 0.12 - f * 0.5 : 0.85 + f * 0.55;
      const px = x + r * Math.cos(a), pz = z + r * Math.sin(a);
      const y = B.ground(px, pz) + 0.18 + f * (0.8 + hash(j + 33) * 1.45);
      const light = power * Math.sin(Math.PI * f);
      B.blob(B.glowBuf, px, y, pz, 0.13, [1.6, 0.3, 0.012], light * 0.6);
      B.blob(B.glowBuf, px, y, pz, 0.04, [3.2, 1.6, 0.08], light, 0.6);
    }
    this.pos.needsUpdate = this.local.needsUpdate = this.heat.needsUpdate = true;
    this.geo.setDrawRange(0, this.geo.index!.count * this.count / MAX_SEATS);
    this.mesh.visible = true;
  }

  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

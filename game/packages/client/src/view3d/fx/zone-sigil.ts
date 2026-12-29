/**
 * The Arcane blast's fuse (Arcane, Place: the sim's ZONE.blast, SHAPES.delayedBlast): low violet stones come up out of
 * the floor round the edge of the blast one after another, each lighting the rune cut in its top, so the ring closing is
 * the countdown. The floor inside stays clear, so whoever stands there stays easy to see. A thin line under the stones
 * shows the whole edge from the first moment. As it goes off the stones are thrown outward and are gone
 * (arcane-nova.ts draws the blast itself). An Arcane geyser has the same ring round Earth's bulge.
 * why: design/2026-12-29-placed-arcane-rune-stones
 *
 * Its inputs are the sim's zones (the fuse's ticks left) and the blasts that went off, so frozen frames and rewinds
 * draw the same.
 */
import * as THREE from 'three';
import { EL, MAX_ZONES, SHAPES, T, ZONE, type World } from '@wizard-sim/sim';
import { GroundDecal, type HeightAt } from './decal';
import type { SpellLights } from './lights';
import { isArcaneBlast } from './from-sim';
import { GeyserWatch } from './geyser';
import { prng } from './rock-mesh';
import { TickList } from './tick-list';

const MAX = 8;
/** The stones: u between them round the rim, how few and how many, their height and half-width (u), and how many shapes. */
const STONE = { gap: 1, least: 6, most: 20, h: 0.17, w: 0.25, shapes: 3 };
/** How far outside the edge (u) a geyser's stones stand: on it, its rising paving buries them. */
const CLEAR = 0.2;
/** The fuse's shares: the last stone starts up at `last`, each takes `rise`; from `ready` on all brighten. */
const FUSE = { last: 0.68, rise: 0.16, ready: 0.8 };
/** Thrown off by the blast: for how long (s), how far out and up (u). */
const THROW = { s: 0.32, out: 1.1, up: 0.55 };
const CAP = MAX * STONE.most;

/**
 * The line under the stones (0..1) at offset d from the middle: radius R, share of the fuse gone k (0..1). Faint all
 * round from the start, stronger where the stones have come up. Also drawn on an Arcane geyser's bulging paving
 * (earth-ground.ts), which hides the floor under it.
 */
export const SIGIL_GLSL = /* glsl */ `
float sigilCover(vec2 d, float R, float k) {
  float r = length(d), e = r - R;
  if (e > 0.3 || e < -0.8) return 0.0;
  // how far round from the top of the screen, the way the stones come up
  float turn = fract(atan(d.x, -d.y) / 6.2831853), up = smoothstep(0.0, 0.05, k / ${(FUSE.last + FUSE.rise * 0.5).toFixed(3)} - turn);
  float line = 1.0 - smoothstep(0.018, 0.05, abs(e + 0.02));
  float ready = smoothstep(${FUSE.ready.toFixed(2)}, 1.0, k);
  float g = e / (e < 0.0 ? 0.34 : 0.12), glow = exp(-g * g);
  return min(0.8, line * (0.3 + 0.35 * up) + glow * (0.1 * up + 0.2 * ready)) * smoothstep(0.0, 0.08, k);
}`;

const SIGIL = /* glsl */ `
uniform vec4 uB[${MAX}];   // x, z (sim y), radius, share of the fuse gone 0..1
uniform float uN;
${SIGIL_GLSL}
vec4 decal(vec3 wp) {
  vec4 o = vec4(0.0);
  for (int i = 0; i < ${MAX}; i++) {
    if (float(i) >= uN) break;
    vec4 B = uB[i];
    float cov = sigilCover(wp.xz - B.xy, B.z, B.w);
    // covering magenta, as the shockwave's circle (arcane-nova.ts): light added over the pale stone washed to pink
    o.rgb += vec3(0.62, 0.07, 0.68) * cov;
    o.a += cov;
  }
  return vec4(o.rgb, min(o.a, 0.9));
}`;

/** A low block with six uneven sides, narrower at the top, 1 u high and about 1 u in half-width, a paler top. */
function stoneGeometry(seed: number): THREE.BufferGeometry {
  const rnd = prng(seed), N = 6, pos: number[] = [], col: number[] = [];
  const top = new THREE.Color(0x8c4f9e), side = new THREE.Color(0x522a63), v = new THREE.Color();
  const ring = Array.from({ length: N }, (_, i) => { const a = ((i + (rnd() - 0.5) * 0.5) / N) * Math.PI * 2, r = 0.9 + rnd() * 0.2; return [Math.cos(a) * r, Math.sin(a) * r]; });
  const tri = (c: THREE.Color, ...p: number[][]): void => { for (const q of p) { pos.push(...q); col.push(c.r, c.g, c.b); } };
  for (let i = 0; i < N; i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % N], k = 0.76;
    const a0 = [ax, -0.4, az], b0 = [bx, -0.4, bz], a1 = [ax * k, 1, az * k], b1 = [bx * k, 1, bz * k];
    v.copy(side).multiplyScalar(0.85 + rnd() * 0.3);
    tri(v, a0, a1, b0); tri(v, b0, a1, b1);
    tri(top, [0, 1, 0], b1, a1);
    tri(v, [0, -0.4, 0], a0, b0);   // seen as it tumbles
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** The runes cut in the tops: a stave and its branches, as flat strokes lying just over the stone (arcane-nova.ts's). */
const RUNES: [number, number, number, number][][] = [
  [[0, -0.5, 0, 0.5], [0, -0.1, 0.32, -0.42], [0, -0.1, -0.32, -0.42]],
  [[0, -0.5, 0, 0.5], [0, -0.35, 0.3, -0.1], [0.3, -0.1, 0, 0.15]],
  [[0, -0.5, 0, 0.5], [0, -0.45, 0.32, -0.2], [0, 0.45, -0.32, 0.2]],
];
function runeGeometry(strokes: [number, number, number, number][]): THREE.BufferGeometry {
  const pos: number[] = [], w = 0.075;
  for (const [x1, z1, x2, z2] of strokes) {
    const l = Math.hypot(x2 - x1, z2 - z1), ux = (x2 - x1) / l * w, uz = (z2 - z1) / l * w, nx = -uz, nz = ux;
    const a = [x1 - ux + nx, 1.03, z1 - uz + nz], b = [x1 - ux - nx, 1.03, z1 - uz - nz], c = [x2 + ux + nx, 1.03, z2 + uz + nz], d = [x2 + ux - nx, 1.03, z2 + uz - nz];
    pos.push(...a, ...c, ...b, ...b, ...c, ...d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

/** A blast that went off, whose stones are being thrown. */
interface Gone { tick: number; x: number; y: number; r: number; clear: number }

export class ZoneSigils {
  readonly group = new THREE.Group();
  /** The stones and their runes, lit by the scene. */
  readonly meshes = new THREE.Group();
  private readonly stones: THREE.InstancedMesh[] = [];
  private readonly runes: THREE.InstancedMesh[] = [];
  private readonly B = Array.from({ length: MAX }, () => new THREE.Vector4());
  private readonly U = { uB: { value: this.B }, uN: { value: 0 } };
  private readonly decal: GroundDecal;
  private readonly watch = new GeyserWatch();
  private readonly gone = new TickList<Gone>((g) => g, () => THROW.s + 0.1);
  private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly q2 = new THREE.Quaternion();
  private readonly p = new THREE.Vector3(); private readonly s = new THREE.Vector3(); private readonly ax = new THREE.Vector3(); private readonly c = new THREE.Color();

  constructor(heightAt: HeightAt) {
    this.decal = new GroundDecal({ look: SIGIL, uniforms: this.U, order: -1, step: 0.25 }, heightAt);
    this.decal.mesh.name = 'sigil.blast';   // ?fxoff= (view3d/fx-off.ts)
    this.group.add(this.decal.mesh);
    this.group.name = 'sigil';
    const rock = new THREE.MeshLambertMaterial({ vertexColors: true }), light = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (let v = 0; v < STONE.shapes; v++) {
      const st = new THREE.InstancedMesh(stoneGeometry(311 + v * 97), rock, CAP), ru = new THREE.InstancedMesh(runeGeometry(RUNES[v]), light, CAP);
      ru.setColorAt(0, this.c.set(0xffffff));   // the colours' buffer is there from the start: the material compiles once with it
      st.castShadow = true; st.receiveShadow = true;
      for (const im of [st, ru]) { im.frustumCulled = false; im.count = 0; this.meshes.add(im); }
      this.stones.push(st); this.runes.push(ru);
    }
  }

  /** After each sim step, shown or replayed: the blasts that went off on it. */
  afterStep(w: World): void {
    const tick = w.clock[0];
    for (const g of this.watch.afterStep(w)) {
      if ((g.blast || g.extra === EL.arcane) && !this.gone.some((o) => o.tick === tick && o.x === g.x && o.y === g.y)) this.gone.push({ tick, x: g.x, y: g.y, r: g.r, clear: g.blast ? 0 : CLEAR });
    }
    this.gone.prune(tick);
  }

  /** Whether any stone is drawn now. */
  get stonesUp(): boolean { return this.stones.some((m) => m.count > 0); }

  rewind(tick: number): void { this.gone.rewind(tick); }
  reset(): void { this.watch.reset(); this.gone.reset(); }

  /** Lay the stones of one ring: `k` the share of the fuse gone, or, once it went off, `a` s ago, thrown. */
  private lay(x: number, y: number, R: number, clear: number, k: number, a: number, heightAt: HeightAt): void {
    const N = Math.max(STONE.least, Math.min(STONE.most, Math.round((Math.PI * 2 * R) / STONE.gap)));
    const ready = Math.min(1, Math.max(0, (k - FUSE.ready) / (1 - FUSE.ready))), fly = Math.min(1, a / THROW.s), out = 1 - (1 - fly) ** 2;
    for (let i = 0; i < N; i++) {
      const v = i % STONE.shapes, set = this.stones[v], runes = this.runes[v], n = set.count;
      if (n >= CAP) return;
      const u = Math.min(1, Math.max(0, (k - (i / N) * FUSE.last) / FUSE.rise));
      if (u <= 0) continue;
      // up a little past its height, then settling
      const up = 1 - (1 - u) ** 3 + 0.35 * Math.sin(u * Math.PI) * u, turn = (i / N) * Math.PI * 2, size = (0.78 + 0.4 * ((i * 7) % 5) / 4) * (1 - fly * fly);
      const dx = Math.sin(turn), dz = -Math.cos(turn), d = R + clear - 0.04 + out * THROW.out, px = x + dx * d, pz = y + dz * d;
      this.p.set(px, heightAt(px, pz) - STONE.h * (1 - up) + Math.sin(fly * Math.PI) * THROW.up * (0.6 + 0.1 * ((i * 3) % 5)), pz);
      // its top tipping outward as the blast is about to go; kicked out from below when thrown, so it rolls back as it flies
      this.q.setFromAxisAngle(this.ax.set(0, 1, 0), (((i * 13) % 7) - 3) * 0.09);
      this.q2.setFromAxisAngle(this.ax.set(dz, 0, -dx), 0.16 * ready * (fly > 0 ? 0 : 1) - fly * (2 + (i % 3)));
      this.m.compose(this.p, this.q.premultiply(this.q2), this.s.set(STONE.w * size, STONE.h * size, STONE.w * size));
      set.setMatrixAt(n, this.m);
      // (no rune until the stone is well up: it lay on the bare floor)
      runes.setMatrixAt(n, u < 0.4 ? this.m.scale(this.s.setScalar(0)) : this.m);
      // the rune: kindles as the stone settles, brighter at the last moment
      const lit = u * u, hot = Math.max(ready, fly > 0 ? 1 : 0);
      runes.setColorAt(n, this.c.setRGB(0.2 + 0.62 * lit + 0.18 * hot, 0.1 + 0.2 * lit + 0.45 * hot, 0.36 + 0.5 * lit + 0.14 * hot));
      set.count = runes.count = n + 1;
    }
  }

  update(w: World, t: number, heightAt: HeightAt, lights: SpellLights | null): void {
    const z = w.zones, fuse = Math.max(1, T(SHAPES.delayedBlast));
    let n = 0, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const m of this.stones) m.count = 0;
    for (const m of this.runes) m.count = 0;
    for (let k = 0; k < MAX_ZONES && n < MAX; k++) {
      if (!isArcaneBlast(w, k)) continue;
      const x = z.x[k], y = z.y[k], r = z.r[k], charge = 1 - z.timer[k] / fuse;
      this.B[n].set(x, y, r, charge);
      x0 = Math.min(x0, x - r - 0.5); x1 = Math.max(x1, x + r + 0.5); z0 = Math.min(z0, y - r - 0.5); z1 = Math.max(z1, y + r + 0.5);
      this.lay(x, y, r, z.type[k] === ZONE.geyser ? CLEAR : 0, charge, 0, heightAt);
      if (lights) lights.add(x, heightAt(x, y) + 0.5, y, 0xe070ff, 0.5 * charge, r + 1);
      n++;
    }
    for (const g of this.gone.items) { const a = t - g.tick / 60; if (a >= 0 && a < THROW.s) this.lay(g.x, g.y, g.r, g.clear, 1, Math.max(1e-3, a), heightAt); }
    for (const m of [...this.stones, ...this.runes]) if (m.count) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    this.U.uN.value = n;
    this.group.visible = n > 0;
    if (n) { this.decal.heightAt = heightAt; this.decal.cover({ x0, z0, x1, z1 }); }
  }

  dispose(): void {
    this.decal.dispose();
    for (const m of [...this.stones, ...this.runes]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); }
  }
}

import { HasteEchoes } from './haste-echo';
import { BODY, DT, STRUCT, EL, MAX_SEATS, OPENING, auraHolder, auraReach, auraRunes, aurasOn, hasted, isHaste, type World } from '@wizard-sim/sim';
import { bodySigilKnobs as K } from './knobs3d';
import { BUFF_MUTE, onOption, optNum } from '../../dev-options';
import { hash, type V3 } from './math';
import type { Family } from './standins-notes';
import type { Pal, StandinFrame } from './standins';
import type { Batch, RGB } from './standins-batch';

const tau = Math.PI * 2,
  violet: RGB = [0.51, 0.31, 0.75],
  lilac: RGB = [1.45, 1.15, 1.9];
const polar = (x: number, h: number, z: number, r: number, a: number): V3 => [x + r * Math.cos(a), h, z + r * Math.sin(a)];

const walk = BODY.walkSpeed * STRUCT.hasteMult;
const tail = 36, smooth = 6, capacity = 180 + tail + smooth;

// Replay overwrites each predicted tick, including ticks without Haste.
// A path only reads back from the current clock, so future slots are inert.
export class HasteTrail {
  private readonly samples = new Float32Array(capacity * 2);
  private readonly positions = new Float32Array(capacity * 2).fill(NaN);

  // Use distance actually covered, including stops against walls.
  step(tick: number, x: number, z: number, active: boolean) {
    const j = (tick % capacity) * 2, prev = ((tick + capacity - 1) % capacity) * 2;
    const dx = x - this.positions[prev], dz = z - this.positions[prev + 1];
    this.positions[j] = active ? x : NaN;
    this.positions[j + 1] = active ? z : NaN;
    // Ignore discontinuities such as a blink or the first sample of a cast.
    const moving = active && Math.hypot(dx, dz) < 2 * walk * DT;
    this.record(tick, moving ? dx / DT : 0, moving ? dz / DT : 0);
  }

  motion(tick: number) {
    const j = (tick % capacity) * 2;
    return Math.max(0, Math.min(1, (Math.hypot(this.samples[j], this.samples[j + 1]) - 0.05) * 2));
  }

  record(tick: number, vx: number, vz: number) {
    const j = (tick % capacity) * 2;
    const scale = 1 / Math.max(walk, Math.hypot(vx, vz));
    this.samples[j] = vx * scale;
    this.samples[j + 1] = vz * scale;
  }

  path(tick: number) {
    let x = 0, z = 0;
    return Array.from({ length: tail + 1 }, (_, age) => {
      // Average vectors without renormalising. Opposing steps cancel
      // through a reversal, drawing the two sides in before they part.
      let dx = 0, dz = 0;
      for (let k = 0; k < smooth && age + k <= tick; k++) {
        const j = ((tick - age - k) % capacity) * 2;
        dx += this.samples[j] / smooth;
        dz += this.samples[j + 1] / smooth;
      }
      const point = { x, z, dx, dz };
      x -= dx * walk * DT;
      z -= dz * walk * DT;
      return point;
    });
  }
}

export class BodySigils {
  readonly echoes = new HasteEchoes();
  private readonly trails: HasteTrail[] = [];

  reset() { this.trails.length = 0; }

  afterStep(w: World) {
    const b = w.bodies;
    for (let i = 0; i < MAX_SEATS; i++) {
      const active = !!(w.seats.active[i] && b.kind[i] && hasted(w, i));
      if (active || this.trails[i]) {
        (this.trails[i] ??= new HasteTrail()).step(w.clock[0], b.x[i], b.y[i], active);
      }
    }
  }

  draw(
    w: World,
    B: Batch,
    t: number,
    at: (i: number) => [number, number],
    flags: Record<Family, boolean>,
    pal: (id: number) => Pal,
    wardMesh: StandinFrame['wardMesh'],
  ): void {
    this.echoes.begin();
    const s = w.seats,
      b = w.bodies;
    for (let i = 0; i < MAX_SEATS; i++) {
      if (!s.active[i] || !b.kind[i] || flags.aura || !s.aura[i]) continue;
      const [x, z] = at(i), power = auraStrength(w, i), all = aurasOn(w, i);
      if (all.some((k) => isHaste(w, k))) this.haste(w, B, i, x, z, t, power, wardMesh);
      // Every aura's elements together, each drawn once and beating with the first aura that has it.
      // Fire and Water that made Steam in one cast are the Steam veil's cloud (zone-fog.ts); only what is left over burns or soaks.
      const elements = new Map<number, number>();
      const mixed = new Map<number, number>(); // how many elements an aura draws: one cast's share its strength
      let open = 0;
      for (const k of all) {
        const runes = (e: number): number => auraRunes(w, k, e), steam = Math.min(runes(EL.fire), runes(EL.water));
        for (const e of DRAWN) if (!elements.has(e) && runes(e) > (e === EL.fire || e === EL.water ? steam : 0)) { elements.set(e, k); mixed.set(k, (mixed.get(k) ?? 0) + 1); }
        if (!runes(EL.arcane)) continue;
        // It builds over its first moments and thins out over its last.
        const left = s.aura[k] * DT, on = Math.min(1, Math.max(0, STRUCT.auraTime - left) / OPEN_IN) ** 2 * Math.min(1, left * 2), by = auraHolder(w, k);
        open = Math.max(open, on);
        if (by !== i && s.active[by]) link(B, at(by), [x, z], t, K.uKAura.v * on, linkStrain(w, by, i), pal(EL.arcane));
      }
      if (open) opening(B, x, z, t, power * open, pal(EL.arcane));
      const beat = (e: number): number => (s.aura[elements.get(e)!] % 30) / 30, far = (e: number): number => auraReach(w, elements.get(e)!);
      const reach = [...elements.keys()].filter((e) => REACHES.includes(e)).sort((a, c) => far(c) - far(a))[0];
      if (reach) {
        const r = far(reach), color = pal(reach).mid;
        const alpha = K.uKAura.v * (0.27 + 0.09 * Math.cos(tau * beat(reach)));
        B.ring(B.tintBuf, x, z, r - 0.25, r, color, 0, color, alpha * 0.55);
        B.circle(B.tintBuf, x, z, r, 0.042, color, alpha);
      }
      for (const [e, k] of elements) aura(B, x, z, t, (e === EL.life ? Math.max(power, LIFE_LEAST * K.uKAura.v) : power) / Math.sqrt(mixed.get(k) ?? 1), pal(e), e, beat(e), b.vx[i], b.vy[i], far(e) / STRUCT.auraRadius);
    }
  }

  private haste(w: World, B: Batch, i: number, x: number, z: number, t: number, power: number, wardMesh: StandinFrame['wardMesh']): void {
    const tick = w.clock[0], trail = this.trails[i];
    const motion = trail?.motion(tick) ?? 0;
    const path = motion ? trail.path(tick) : undefined;
    haste(B, x, z, path, t, power, motion);
    const source = path && wardMesh?.(i);
    if (!path || !source) return;
    // Leave a silhouette every ten ticks. Its age advances until it dissolves.
    for (let age = tick % 10; age < tail; age += 10) {
      const p = path[age], distance = Math.hypot(p.x, p.z);
      const strength = motion * power * Math.min(1, distance / 0.82) * (1 - age / tail) ** 1.4;
      this.echoes.draw(source, p.x, B.ground(x + p.x, z + p.z) - B.ground(x, z), p.z, strength);
    }
  }
}

/** The elements an aura draws round the body, in the order they lie; Arcane is the Opening's own look. */
const DRAWN: readonly number[] = [EL.fire, EL.life, EL.cold, EL.ice, EL.water, EL.earth, EL.lightning];
/** What tells one buff from another; Haste has none of them. */
const KINDS: readonly number[] = [...DRAWN, EL.arcane], STEAM = (1 << EL.fire) | (1 << EL.water);
/** Regeneration is drawn quietly even alone, so among others it fades no further than this. */
const LIFE_LEAST = 0.8;
/** Those that work on whoever is near, so their reach is drawn. */
const REACHES: readonly number[] = [EL.fire, EL.cold, EL.ice, EL.water, EL.lightning];

let mute = 0;
const readMute = (): void => { mute = optNum('buffmute', BUFF_MUTE); };
readMute(); onOption('buffmute', readMute);

/**
 * How strongly each buff on seat i is drawn: whole on its own, and fainter the more kinds are on together, so they all still show
 * without burying the wizard. A kind is one cast's elements, so a mix is one and the same buff twice is one. One about to end lets
 * the others back up as it goes. Plain Steam is no kind: its cloud (zone-fog.ts) hides you, and stays as thick.
 * why: design/2026-12-23-several-buffs-each-fainter
 */
export function auraStrength(w: World, i: number): number {
  const kinds = new Map<number, number>();
  for (const k of aurasOn(w, i)) {
    let kind = 0;
    for (const e of KINDS) if (auraRunes(w, k, e)) kind |= 1 << e;
    if (kind === STEAM && auraRunes(w, k, EL.fire) === auraRunes(w, k, EL.water)) continue;
    kinds.set(kind, Math.max(kinds.get(kind) ?? 0, Math.min(1, w.seats.aura[k] * DT * 2)));
  }
  let n = 0;
  for (const on of kinds.values()) n += on;
  return K.uKAura.v / Math.max(1, n) ** mute;
}

/** How strained an Opening's link is, 0 to 1: slack while the two are near, taut and trembling over the last part of OPENING.range, where it snaps. */
function linkStrain(w: World, by: number, on: number): number {
  const d = Math.hypot(w.bodies.x[by] - w.bodies.x[on], w.bodies.y[by] - w.bodies.y[on]) / OPENING.range;
  return Math.min(1, Math.max(0, (d - 0.7) / 0.25));
}

/**
 * The link from whoever opened a friend to them: one faint violet thread between their chests, hanging a little, with a few
 * motes drifting along it toward the friend. Strained, it pulls straight, trembles and brightens before it snaps. Quiet on purpose: it says whose risk it is without covering the fight.
 */
function link(B: Batch, from: [number, number], to: [number, number], t: number, k: number, strain: number, pal: Pal): void {
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
  if (len < 1.2) return;
  const g0 = B.ground(...from) + CORE_H, g1 = B.ground(...to) + CORE_H, sag = Math.min(0.5, 0.05 * len) * (1 - strain);
  const nx = -(to[1] - from[1]) / len, nz = (to[0] - from[0]) / len, n = Math.max(10, Math.ceil(len * 2));
  const at = (u: number): V3 => {
    const sway = Math.sin(Math.PI * u) * (0.09 * (1 - strain) * Math.sin(1.7 * t + 0.9 * u * len) + 0.11 * strain * Math.sin(38 * t) * Math.sin(3 * Math.PI * u));
    return [from[0] + (to[0] - from[0]) * u + nx * sway, g0 + (g1 - g0) * u - sag * 4 * u * (1 - u), from[1] + (to[1] - from[1]) * u + nz * sway];
  };
  const u0 = 0.4 / len, line = Array.from({ length: n + 1 }, (_, j) => at(u0 + (1 - 2 * u0) * j / n));
  B.ribbon(B.veilBuf, line, 0.2 + 0.08 * strain, DEEP, (0.5 + 0.25 * strain) * k);
  B.ribbon(B.veilBuf, line, 0.06 + 0.04 * strain, violet, (0.85 + 0.15 * strain) * k);
  const motes = Math.max(2, Math.round(len / 3));
  for (let i = 0; i < motes; i++) {
    const f = (t * 1.6 / len + (i + 0.4 * hash(i + 3)) / motes) % 1;
    B.blob(B.glowBuf, ...at(f), 0.09, pal.light, 0.75 * k * Math.min(1, f * 6, (1 - f) * 6));
  }
}

/** One element of an aura round the body. `wide`: how many times the one-rune reach it goes; what reaches further is drawn further out, and thicker. */
function aura(B: Batch, x: number, z: number, t: number, power: number, pal: Pal, id: number, cycle: number, vx: number, vz: number, wide: number) {
  const g = B.ground(x, z);
  const k = power * (0.94 + 0.06 * Math.cos(tau * cycle));
  if (id === EL.life) return regeneration(B, x, g, z, t, k, pal);
  B.ring(B.tintBuf, x, z, 0, 1.48, pal.deep, 0.78 * k, pal.mid, 0);
  B.blob(B.glowBuf, x, g + 0.4, z, 1.38, pal.mid, 0.42 * k);
  if (wide > 1 && REACHES.includes(id)) B.ring(B.tintBuf, x, z, 0.9, 2.3 * wide, pal.mid, 0.3 * k, pal.mid, 0.05 * k);

  if (id === EL.earth) return tremor(B, x, z, t, k, pal, vx, vz);
  if (id === EL.lightning) return; // Lightning draws the body arcs with the enemy bolts.
  if (id === EL.cold || id === EL.ice || id === EL.water) return vapour(B, x, g, z, t, k, pal, id !== EL.water, wide);

  if (id === EL.fire) { flames(B, x, g, z, t, k); licks(B, x, z, t, k, wide); }
}

/**
 * Regeneration (Sigil + Life on a wizard) stays on for a long time, so it is quiet: a faint green on the floor, a few
 * soft wisps off the hem, and small pluses rising slowly beside the body, a few in sight at any moment.
 * why: design/2026-12-23-quiet-regeneration-aura
 */
function regeneration(B: Batch, x: number, g: number, z: number, t: number, k: number, pal: Pal) {
  B.ring(B.tintBuf, x, z, 0, 1.25, pal.deep, 0.5 * k, pal.mid, 0);
  B.blob(B.glowBuf, x, g + 0.3, z, 1.05, pal.mid, 0.13 * k);
  for (let i = 0; i < 5; i++) {
    const phase = t * (0.3 + 0.14 * hash(i + 19)) + hash(i + 71);
    const f = phase % 1, seed = i + 97 * Math.floor(phase);
    const a = tau * (i + 0.6 * hash(seed)) / 5;
    // Thin at both ends, so a wisp never shows a cut.
    const wisp = Array.from({ length: 13 }, (_, j) => polar(x, g + 0.08 + 0.9 * f + 0.075 * j, z, 0.76 + 0.1 * Math.sin(0.3 * j + seed), a + 0.05 * j));
    const strength = 0.55 * k * Math.sin(Math.PI * f);
    B.ribbon(B.veilBuf, wisp.slice(0, 7), 0.05, pal.mid, 0, pal.mid, strength, 0.42);
    B.ribbon(B.veilBuf, wisp.slice(6), 0.42, pal.mid, strength, pal.mid, 0, 0.05);
  }
  const R = B.right, U = B.up;
  for (let i = 0; i < 4; i++) {
    const phase = 0.36 * t + i / 4, f = phase % 1, turn = Math.floor(phase);
    // Alternate sides of the body as the camera sees it, where the robe can't cover them.
    const side = (i % 2 ? 1 : -1) * (0.78 + 0.2 * hash(i + 31 * turn)), h = 0.35 + 1.75 * f;
    const p: V3 = [x + R.x * side, g + h, z + R.z * side + 0.25];
    const strength = k * Math.min(1, f * 5, (1 - f) * 4), arm = 0.15;
    B.blob(B.glowBuf, ...p, 0.2, pal.mid, 0.4 * strength);
    for (const D of [R, U]) {
      const end = (n: number): V3 => [p[0] + n * arm * D.x, p[1] + n * arm * D.y, p[2] + n * arm * D.z];
      B.ribbon(B.veilBuf, [end(-1), end(1)], 0.1, pal.light, 0.9 * strength);
    }
  }
}

/** The Opening's own dark violet, behind its bright strands so they read on pale stone; and where its core sits: this far up the body (u), and this far toward the camera so the robe never hides it. */
const DEEP: RGB = [0.17, 0.012, 0.36], CORE_H = 1.0, CORE_OUT = 0.95, MID = 9, OPEN_IN = 0.7;
/**
 * Opening (Sigil + Arcane on a wizard): the deep field pours in. Violet streamers wind inward from the floor and the air
 * round the wizard to a bright core at the chest, held open by curved petals: more magic, and nothing guarding it.
 */
function opening(B: Batch, x: number, z: number, t: number, k: number, pal: Pal) {
  const g = B.ground(x, z), breath = 0.5 + 0.5 * Math.sin(3.1 * t);
  B.ring(B.tintBuf, x, z, 0, 1.55, pal.deep, 0.72 * k, pal.mid, 0);
  const eye = B.eye, dx = eye.x - x, dy = eye.y - g - CORE_H, dz = eye.z - z, d = Math.hypot(dx, dy, dz) || 1;
  const core: V3 = [x + CORE_OUT * dx / d, g + CORE_H + CORE_OUT * dy / d, z + CORE_OUT * dz / d];
  for (let i = 0; i < 16; i++) {
    // Each streamer is drawn in along its spiral: the tip runs ahead, then the foot follows it into the core.
    const phase = t * (0.62 + 0.3 * hash(i + 5)) + hash(i + 41), f = phase % 1, seed = i + 89 * Math.floor(phase);
    const a = tau * (i + 0.7 * hash(seed)) / 16, far = 1.6 + 0.6 * hash(seed + 3), rise = 0.08 + 2.1 * hash(seed + 7) ** 1.6;
    const path = (u: number): V3 => {
      const r = far * (1 - u) ** 0.85, turn = a + 2.5 * u * u + 0.4 * u;
      return [
        x + (core[0] - x) * u + r * Math.cos(turn),
        g + rise + (core[1] - g - rise) * u ** 1.5 + 0.1 * Math.sin(9 * u + seed) * (1 - u),
        z + (core[2] - z) * u + r * Math.sin(turn),
      ];
    };
    const foot = f ** 2.4, tip = 1 - (1 - f) ** 2.2;
    const line = Array.from({ length: 16 }, (_, j) => path(foot + (tip - foot) * j / 15));
    const strength = k * Math.min(1, f * 5, (1 - f) * 5);
    // Two lengths, meeting at MID: the outer end fades up from nothing, the inner one narrows into the core.
    const tail = line.slice(0, MID + 1), nose = line.slice(MID);
    // The bright vein only wakes near the core, so nothing outside reads as a drawn line.
    const wide = 0.65 + 0.7 * hash(seed + 11);
    for (const [w, c, a, wake] of [[0.85, DEEP, 0.95, 1], [0.42, pal.mid, 0.9, 1], [0.24, pal.light, 0.95, 0.12]] as const) {
      B.ribbon(B.veilBuf, tail, w * wide * 0.3, c, 0, c, a * strength * wake, w * wide);
      B.ribbon(B.veilBuf, nose, w * wide, c, a * strength * wake, c, a * strength, w * 0.3);
    }
    B.blob(B.glowBuf, ...path(tip), 0.07, pal.light, strength);
  }
  // The core and its petals lie in the screen's plane, so they read from the game camera.
  const R = B.right, U = B.up;
  const on = (r: number, a: number): V3 => [
    core[0] + r * (R.x * Math.cos(a) + U.x * Math.sin(a)),
    core[1] + r * (R.y * Math.cos(a) + U.y * Math.sin(a)),
    core[2] + r * (R.z * Math.cos(a) + U.z * Math.sin(a)),
  ];
  B.blob(B.glowBuf, ...core, 0.68 + 0.06 * breath, DEEP, k);
  for (let i = 0; i < 5; i++) {
    const a = tau * i / 5 + 0.35 * t, open = 0.44 + 0.08 * breath;
    const petal = Array.from({ length: 9 }, (_, j) => on(0.13 + open * Math.sin(Math.PI * j / 16), a + 1.15 * j / 8));
    B.ribbon(B.veilBuf, petal, 0.3, pal.mid, k, pal.mid, 0.2 * k, 0.04);
    B.ribbon(B.veilBuf, petal, 0.09, pal.light, k, pal.mid, 0, 0.02);
  }
  B.blob(B.glowBuf, ...core, 0.46 + 0.05 * breath, pal.mid, k);
  B.blob(B.glowBuf, ...core, 0.3 + 0.05 * breath, [1.9, 1.05, 2.7], k);
  B.blob(B.glowBuf, ...core, 0.14 + 0.02 * breath, [3, 2.6, 3.2], k);
}

/** A Fire aura's reach past the body, from two runes: small tongues that leap from the floor all through it, and embers off them. */
function licks(B: Batch, x: number, z: number, t: number, k: number, wide: number) {
  const red: RGB = [0.94, 0.032, 0.002], orange: RGB = [1.5, 0.24, 0.005], gold: RGB = [3, 1.36, 0.09];
  for (let i = 0; i < Math.round(9 * (wide * wide - 1)); i++) {
    const phase = t * (0.55 + 0.45 * hash(i + 211)) + hash(i + 223), f = phase % 1, seed = i * 3 + 61 * Math.floor(phase);
    const a = tau * hash(seed + 5), r = 1.25 + (STRUCT.auraRadius * wide - 1.5) * Math.sqrt(hash(seed + 9)), cx = x + r * Math.cos(a), cz = z + r * Math.sin(a);
    const up = Math.sin(Math.PI * f) ** 0.6, tall = 0.6 + 0.7 * hash(seed + 13), g = B.ground(cx, cz) + 0.03;
    // three tongues off one spot, the middle one tallest
    for (let q = -1; q <= 1; q++) {
      const px = cx + 0.08 * q, pz = cz + 0.03 * q * q, h = up * tall * (q ? 0.6 : 1), sway = 9 * t + seed + q;
      const path = Array.from({ length: 8 }, (_, j): V3 => { const u = j / 7; return [px + 0.13 * q * Math.sin(2.4 * u) + 0.1 * u * Math.sin(3.5 * u - sway), g + h * u, pz]; });
      B.ribbon(B.tintBuf, path, 0.36, red, 0.9 * k * up, red, 0.6 * k * up, 0);
      B.ribbon(B.glowBuf, path, 0.24, orange, k * up, orange, 0.5 * k * up, 0);
      B.ribbon(B.glowBuf, path.slice(0, 5), 0.13, gold, k * up, orange, 0.8 * k * up, 0);
    }
    B.blob(B.glowBuf, cx, g + 0.15, cz, 0.75, orange, 0.28 * k * up);
    B.blob(B.glowBuf, cx + 0.3 * Math.sin(seed + 3 * f), g + 0.5 + 1.4 * f, cz, 0.05, gold, k * up, 0.6);
  }
}

function flames(B: Batch, x: number, g: number, z: number, t: number, k: number) {
  const red: RGB = [0.94, 0.032, 0.002], orange: RGB = [1.5, 0.24, 0.005], gold: RGB = [3, 1.36, 0.09];
  for (let i = 0; i < 17; i++) {
    const a = tau * i / 17, phase = t * (0.74 + hash(i) * 0.51) + hash(i + 19);
    const f = phase % 1, seed = i + 73 * Math.floor(phase);
    // The base stays lit. The tongue pinches back into it before the next rise.
    const envelope = Math.min(1, f * 5, (1 - f) * 3);
    const height = (0.42 + envelope * (0.79 + hash(seed) * 1.22)) *
      (1 - 0.65 * Math.max(0, Math.sin(a))) * (1 + 0.12 * Math.sin(15 * t + i));
    const width = 0.25 + 0.29 * envelope;
    const path = Array.from({ length: 13 }, (_, j) => {
      const u = j / 12;
      const curl = Math.sin(8 * u - 11 * t + i) + 0.37 * Math.sin(14 * u - 18 * t + i);
      return polar(x, g + 0.06 + height * u, z, 0.67 + 0.24 * Math.sin(Math.PI * u) + 0.1 * u * curl,
        a + u * (0.23 * curl + 0.17));
    });
    B.ribbon(B.tintBuf, path, width, red, k, red, 0.83 * k, 0);
    B.ribbon(B.glowBuf, path, width * 1.75, orange, 0.25 * k, red, 0, 0);
    B.ribbon(B.glowBuf, path.slice(0, 11), width * 0.75, orange, k, orange, k * 0.62, 0);
    B.ribbon(B.glowBuf, path.slice(0, 7), width * 0.41, gold, k, orange, k, 0);
    const ember = polar(x, g + 0.48 + f * (1.6 + hash(seed + 4)), z, 0.83 + 0.41 * f, a + 0.23 * Math.sin(i + f * 5));
    const light = k * Math.sin(Math.PI * f);
    B.blob(B.glowBuf, ...ember, 0.16, orange, light);
    B.blob(B.glowBuf, ...ember, 0.043, gold, light, 0.6);
  }
}

function tremor(B: Batch, x: number, z: number, t: number, k: number, pal: Pal, vx: number, vz: number) {
  const speed = Math.hypot(vx, vz), motion = Math.min(1, speed / BODY.walkSpeed);
  const dx = speed ? vx / speed : 0, dz = speed ? vz / speed : 0;
  // One jittered point per world cell. Only height and exposure depend on the wearer.
  const cell = 0.4;
  for (let u = Math.floor((x - 1.5) / cell); u <= Math.floor((x + 1.5) / cell); u++) {
    for (let v = Math.floor((z - 1.5) / cell); v <= Math.floor((z + 1.5) / cell); v++) {
      const i = u * 997 + v * 131;
      const px = cell * (u + 0.15 + 0.7 * hash(i)), pz = cell * (v + 0.15 + 0.7 * hash(i + 1));
      const r = Math.hypot(px - x, pz - z);
      const forward = (px - x) * dx + (pz - z) * dz;
      const side = Math.abs((pz - z) * dx - (px - x) * dz);
      // Bias the loose stones along two sloping shoulders, fading back to a circle at rest.
      const ridge = Math.max(0, 1 - Math.abs(forward + side * 0.78 - 1.2) / 0.55);
      const exposure = Math.min(1, (1.5 - r) * 3, (r - 0.4) * 4) * (1 + motion * (ridge - 0.53));
      if (exposure <= 0) continue;
      const a = tau * hash(i + 2), floor = B.ground(px, pz);
      const phase = 3.8 * t - r * 0.79 + 0.14 * Math.sin(11 * t + i);
      const f = phase - Math.floor(phase);
      const lift = exposure * 4 * f * (1 - f) * (0.09 + 0.29 * hash(i + 37));
      const size = exposure * (0.06 + 0.12 * hash(i + 81));
      B.ring(B.tintBuf, px, pz, 0, size * 1.8, pal.deep, 0.85 * k, pal.deep, 0);
      B.ball(px, floor + size * 0.65 + lift, pz, size * k, i % 3 ? pal.mid : pal.deep, true,
        [Math.cos(a), Math.sin(a)], 1.38, i + lift * 2);
      const dust = (t * 1.92 + hash(i + 52)) % 1;
      B.blob(B.tintBuf, px, floor + 0.08 + 0.34 * dust, pz, 0.23 + 0.39 * dust,
        [0.85, 0.56, 0.27], exposure * k * 0.57 * Math.sin(Math.PI * dust));
    }
  }
  for (let i = 0; i < 28; i++) {
    const a = i * 2.4;
    const wave = (t * 3.8) % 1;
    B.ring(B.tintBuf, x, z, 0.49 + wave, 0.62 + wave, pal.deep, 0, pal.deep,
      k * Math.sin(Math.PI * wave) * 0.66, a, a + 0.16);
  }
}

function vapour(B: Batch, x: number, g: number, z: number, t: number, k: number, pal: Pal, frost: boolean, wide: number) {
  const fog: RGB = frost ? [0.72, 0.92, 1] : [0.37, 0.82, 0.97];
  const spread = 1 + 0.2 * (wide - 1);
  // Low banks of vapour spill out from the robe. Mist curls higher at the back.
  for (let i = 0; i < Math.round((frost ? 18 : 36) * wide ** 1.5); i++) {
    const phase = t * (0.36 + 0.32 * hash(i)) + hash(i + 80);
    const f = phase % 1, seed = i + Math.floor(phase) * 53;
    const a = i * 2.4 + hash(seed) + f * (frost ? 0.35 : 1.5);
    const lift = (0.42 + hash(seed + 37)) * (1 - 0.7 * Math.max(0, Math.sin(a)));
    const h = frost ? 0.18 : 0.14 + lift * Math.sin(f * Math.PI);
    const p = polar(x, g + h, z, 0.46 + 1.43 * f * wide * spread, a);
    const alpha = k * Math.sin(Math.PI * f);
    const size = 0.38 + 0.5 * f * wide;
    B.blob(B.tintBuf, ...p, size, frost ? fog : pal.mid, 0.39 * alpha);
    B.blob(B.tintBuf, p[0], p[1] + 0.17, p[2], size * 0.92, fog, 0.46 * alpha);
    B.blob(B.glowBuf, ...p, size, fog, alpha * 0.13);
  }
  if (!frost) return waves(B, x, g, z, t, k, pal, wide);

  // Diamond dust floats above the banks. Each flash has a short, sharp peak.
  for (let i = 0; i < Math.round(45 * wide); i++) {
    const phase = t * (0.66 + hash(i) * 0.65) + hash(i + 4);
    const f = phase % 1, seed = i + Math.floor(phase) * 71;
    const a = tau * hash(seed) + f * 0.31;
    const p = polar(x, g + 0.28 + hash(seed + 71) * 1.48 + 0.42 * f, z, 0.67 + hash(seed + 83) * 1.2 * wide * spread, a);
    const flash = Math.sin(Math.PI * f) ** 6;
    const light = k * (0.3 * Math.sin(Math.PI * f) + flash);
    B.blob(B.glowBuf, ...p, 0.085 + 0.17 * flash, pal.mid, light);
    B.blob(B.glowBuf, ...p, 0.055, [2, 3, 4], light, 0.4);
    if (flash < 0.04) continue;
    const r = flash * (0.12 + 0.16 * hash(seed + 7));
    for (const sign of [-1, 1]) {
      for (const [dx, dy] of [[r * 0.72, 0], [0, r]]) {
        B.ribbon(B.glowBuf, [p, [p[0] + dx * sign, p[1] + dy * sign, p[2] - dy * sign]],
          0.061, [2, 3, 4], light, fog, light * 0.3, 0);
      }
    }
  }
}

function waves(B: Batch, x: number, g: number, z: number, t: number, k: number, pal: Pal, wide: number) {
  const spread = 1 + 0.2 * (wide - 1);
  // A raised lip rolls out through the vapour, breaking into foam along the crest.
  for (let i = 0; i < 3; i++) {
    const f = (t * 0.51 + i / 3) % 1;
    const alpha = k * Math.sin(Math.PI * f);
    const crest = (j: number): V3 => {
      const a = tau * j / 72;
      const swell = Math.sin(4 * a + 3 * t + i) + 0.45 * Math.sin(9 * a - 5 * t);
      return polar(x, g + 0.08 + (0.22 + 0.13 * swell) * alpha, z, 0.46 + 1.94 * f * wide * spread + 0.067 * swell, a);
    };
    const line = Array.from({ length: 73 }, (_, j) => crest(j));
    for (let j = 0; j < 72; j++) {
      const foot = (n: number) => polar(x, g + 0.035, z, 0.22 + 1.94 * f * wide * spread, tau * n / 72);
      B.quad(B.tintBuf, foot(j), foot(j + 1), line[j + 1], line[j], pal.deep, 0, pal.mid, alpha * 0.84);
      if (line[j][1] > g + 0.31) B.blob(B.glowBuf, ...line[j], 0.04 + 0.085 * hash(j), pal.light, alpha);
    }
    B.ribbon(B.tintBuf, line, 0.105, pal.deep, alpha * 0.65);
    B.ribbon(B.glowBuf, line, 0.045, [0.61, 1, 1], alpha);
  }
}

function haste(B: Batch, x: number, z: number, path: ReturnType<HasteTrail['path']> | undefined, t: number, k: number, motion: number) {
  const g = B.ground(x, z);
  const pulse = 0.85 + 0.15 * Math.sin(t * 13);
  B.blob(B.glowBuf, x, g + 0.28, z, 0.78, violet, 0.46 * pulse * k);
  if (!path) return;
  k *= motion;

  // Smear the hem, shoulders and brim at different lengths.
  for (let i = 0; i < 6; i++) {
    const band = i % 3;
    const side = i % 2 ? -1 : 1;
    const h = [0.23, 1.07, 1.91][band] + 0.4 * (hash(i + 8) - 0.5);
    const out = side * (0.23 + 0.32 * hash(i + 72));
    const length = (33 - band * 6) * (0.78 + 0.22 * hash(i + 13) + 0.06 * Math.sin(t * 9 + i));
    const p = (u: number): V3 => {
      const age = Math.min(tail - 1, 1 + length * u), j = Math.floor(age), f = age - j;
      const a = path[j], b = path[j + 1];
      const r = out * (1 + 0.18 * u);
      return [
        x + (a.x - r * a.dz) * (1 - f) + (b.x - r * b.dz) * f,
        g + h + u * (0.09 * Math.sin(9 * t + i - 5 * u) - 0.1 * band),
        z + (a.z + r * a.dx) * (1 - f) + (b.z + r * b.dx) * f,
      ];
    };
    const line = Array.from({ length: 13 }, (_, j) => p(j / 12));
    B.ribbon(B.tintBuf, line, 0.24, violet, 0.07 * k, violet, 0, 0.01);
    B.ribbon(B.veilBuf, line, 0.54, violet, 0.18 * k * pulse, violet, 0, 0.03);
    const f = (t * 2.55 + hash(i + 31)) % 1;
    const glint = 0.67 * k * Math.sin(f * Math.PI);
    B.blob(B.glowBuf, ...p(f), 0.047, lilac, glint);
    B.ribbon(B.glowBuf, [p(f), p(Math.min(1, f + 0.29))], 0.061, lilac, glint, violet, 0, 0.006);
  }
}

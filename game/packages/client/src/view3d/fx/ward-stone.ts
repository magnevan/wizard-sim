/** Orbiting stone tablets track incoming blows and share the sim's slab count. */
import { AI, ARCHETYPES, ATTACK, EL, EV, KIND, PF, PHASE, SHAPES, sprayShape, MAX_SEATS, N_EL, STRUCT, WARD, landsOn, specOf, wardsOn, wearersAbout, windupOf, type SpellSpec, type World, inSeat } from '@wizard-sim/sim';
import { glassCoats } from './force-field';
import type { Batch, RGB } from './standins-batch';
import { hash, type V3 } from './math';

const tau = 2 * Math.PI;
const sat = (x: number) => Math.min(1, Math.max(0, x));
const mul = (c: RGB, f: number): RGB => [c[0] * f, c[1] * f, c[2] * f];
const mix = (a: RGB, b: RGB, f: number): V3 => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
const slate: RGB = [0.21, 0.135, 0.095], cleft: RGB = [0.018, 0.009, 0.014], spark: RGB = [3, 1.65, 0.52];
// The face spans a chord. The wider inside corners set the minimum angular gap.
const halfDepth = 0.144;
const faceRadius = Math.sqrt(STRUCT.slabRing ** 2 - 0.53 ** 2);
const gap = 1.36;
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const positive = (a: number) => ((a % tau) + tau) % tau;
/** Is this cast the armour, and not a glass ward beside it? */
const isArmour = (spec: SpellSpec): boolean => spec.shape === 'ward' && spec.counts[EL.earth - 1] > 0;
interface Threat { angle: number; ticks: number; attacker?: number }
interface Plate { angle: number; hit: number; impact: number; bite?: boolean }
interface Impact extends Plate { x: number; z: number; broken: boolean }
interface State {
  tick: number; born: number; hp: number; unit: number; lead: number; wear: number;
  coat: number[]; plates: Plate[]; debris: Impact[]; incoming: Threat[]; busy: number;
  /** The seat holding this armour (-1: none stands). */
  by: number;
  ended: boolean; x: number; z: number; face: number;
}

function threats(w: World, i: number): Threat[] {
  const { bodies: b, seats: s, missiles: m } = w, x = b.x[i], z = b.y[i];
  const list: Threat[] = [];
  for (let j = MAX_SEATS; j < b.kind.length; j++) {
    if (b.kind[j] !== KIND.enemy || b.hp[j] <= 0 || b.ai[j] !== AI.windup || b.target[j] !== i) continue;
    const arch = ARCHETYPES[b.arch[j]];
    if (arch.attack === ATTACK.melee || arch.attack === ATTACK.slam || arch.attack === ATTACK.grab) list.push({
      attacker: j, angle: Math.atan2(b.y[j] - z, b.x[j] - x), ticks: Math.max(0, Math.round(60 * windupOf(w, j)) - b.aiT[j]),
    });
  }
  for (let j = 0; j < m.alive.length; j++) {
    if (!m.alive[j] || m.wait[j] || m.owner[j] === i || m.lastHit[j] === i ||
        m.type[j] === 3 || (m.flags[j] & PF.heal) || m.els[j * N_EL + EL.arcane - 1]) continue;
    const dx = x - m.x[j], dz = z - m.y[j], vx = m.vx[j], vz = m.vy[j];
    const speed = Math.hypot(vx, vz);
    if (!speed) continue;
    const along = (dx * vx + dz * vz) / speed, across = (dx * vz - dz * vx) / speed;
    const chord = (b.r[i] + m.r[j]) ** 2 - across ** 2;
    if (along <= 0 || chord < 0) continue;
    const ticks = Math.max(0, along - Math.sqrt(chord)) * 60 / speed;
    // Aim at the ring crossing, even after the missile has entered the ring.
    const entry = Math.sqrt(Math.max(0, STRUCT.slabRing ** 2 - across ** 2));
    const travel = (along - entry) / speed;
    if (ticks <= Math.min(60, m.life[j])) list.push({ angle: Math.atan2(vz * travel - dz, vx * travel - dx), ticks });
  }
  for (let j = 0; j < MAX_SEATS; j++) {
    if (j === i || !inSeat(w, j) || s.phase[j] !== PHASE.channel) continue;
    const spec = specOf(w, j);
    if (spec.heal || spec.counts[EL.arcane - 1] || (spec.shape !== 'beam' && spec.shape !== 'spray')) continue;
    const dx = x - b.x[j], dz = z - b.y[j], vx = s.chanEndX[j] - b.x[j], vz = s.chanEndY[j] - b.y[j];
    const len = Math.hypot(vx, vz);
    if (!len) continue;
    const along = (dx * vx + dz * vz) / len, across = Math.abs(dx * vz - dz * vx) / len;
    const spray = spec.shape === 'spray' ? sprayShape(spec.sizeN) : null;
    const width = spray ? Math.min(spray.rb, along * spray.tanHalf) : SHAPES.beamWidth / 2;
    if (along >= 0 && along <= len + b.r[i] && across <= width + b.r[i]) {
      list.push({ angle: Math.atan2(-dz, -dx), ticks: 0 });
    }
  }
  return list.sort((a, b) => a.ticks - b.ticks);
}

// Earliest arrival anchors a group. Average unit vectors across the angle seam.
function targets(threats: Threat[], count: number): number[] {
  const groups: { angle: number; x: number; z: number }[] = [];
  for (const { angle } of threats) {
    let g = groups.find(v => Math.abs(turn(angle - v.angle)) < tau * 50 / 360);
    if (!g) {
      if (groups.length === count) continue;
      g = { angle, x: 0, z: 0 };
      groups.push(g);
    }
    g.x += Math.cos(angle); g.z += Math.sin(angle);
    g.angle = Math.atan2(g.z, g.x);
  }
  if (!groups.length) return [];
  const first = groups[0].angle;
  const goals = groups.map(g => positive(g.angle - first)).sort((a, b) => a - b);
  // Leave the urgent bearing fixed and fit its neighbours on either side.
  for (let k = 1; k < goals.length; k++) {
    goals[k] = Math.min(tau - (goals.length - k) * gap, Math.max(goals[k], goals[k - 1] + gap));
  }
  return goals.map(a => a + first);
}

// Only the plates a blow is heading for move to meet it, each at its own pace; the rest stay where they are and are
// only nudged aside when one comes too close. Idle plates wait out `IDLE_WAIT` after the last blow or engaged foe
// before they spread and drift again. why: code/2026-12-21-slab-spacing
const IDLE_WAIT = 150;
function steer(plates: Plate[], goals: number[], lead: number, calm: boolean): void {
  const n = plates.length;
  if (!n) return;
  if (goals.length) {
    const free = plates.map((_, k) => k), pick: number[] = [];
    for (const g of goals) {
      let best = -1, d = Infinity;
      for (const k of free) { const v = Math.abs(turn(g - plates[k].angle)) + (k === lead ? -0.3 : 0); if (v < d) { d = v; best = k; } }
      if (best < 0) break;
      free.splice(free.indexOf(best), 1); pick.push(best);
      const p = plates[best], move = turn(g - p.angle);
      p.angle += move * Math.min(0.36, 0.21 / (Math.abs(move) || 1));
    }
    spread(plates, new Set(pick));
  } else if (calm) {
    const phase = Math.atan2(plates.reduce((sum, p, k) => sum + Math.sin(p.angle - k * tau / n), 0), plates.reduce((sum, p, k) => sum + Math.cos(p.angle - k * tau / n), 0)) + 0.05;
    plates.forEach((p, k) => { const move = turn(phase + k * tau / n - p.angle); p.angle += move * Math.min(0.13, 0.055 / (Math.abs(move) || 1)); });
  }
  // else: foes are close, so the ring holds still
}

// Keep neighbours at least `gap` apart, moving the plates that were not sent anywhere first.
function spread(plates: Plate[], fixed: Set<number>): void {
  const n = plates.length;
  if (n < 2) return;
  for (let pass = 0; pass < 4; pass++) {
    const order = plates.map((_, k) => k).sort((a, b) => positive(plates[a].angle) - positive(plates[b].angle));
    for (let m = 0; m < n; m++) {
      const a = order[m], b = order[(m + 1) % n], d = positive(plates[b].angle - plates[a].angle);
      if (d >= gap) continue;
      const push = gap - d, fa = fixed.has(a), fb = fixed.has(b);
      const wa = fa === fb ? 0.5 : fa ? 0 : 1;
      plates[a].angle -= push * wa; plates[b].angle += push * (1 - wa);
    }
  }
}

/** A foe aimed at body `i` and close enough to strike the ring. */
function engaged(w: World, i: number): boolean {
  const b = w.bodies;
  for (let j = MAX_SEATS; j < b.kind.length; j++) {
    if (b.kind[j] !== KIND.enemy || b.hp[j] <= 0 || b.target[j] !== i) continue;
    if (Math.hypot(b.x[j] - b.x[i], b.y[j] - b.y[i]) < STRUCT.slabRing + b.r[j] + 1.2) return true;
  }
  return false;
}

function impacts(w: World, i: number, prev: State, incoming: Threat[]): number[] {
  const b = w.bodies;
  // A blocked missile or melee windup disappears on contact. Channels can
  // spend HP without an event on the ticks between their periodic fizzles.
  const due = prev.incoming.filter(v => v.ticks > 0 && v.ticks <= 2);
  const angles: number[] = [];
  for (const e of w.events) {
    if (e.who !== i || !((e.kind === 'hit' && !e.dot && (e.amount ?? 0) > 0 && e.look !== EL.arcane) ||
        (e.kind === 'fizzle' && e.ev === EV.blocked))) continue;
    const src = e.src ?? -1;
    if (src >= 0 && src !== i) angles.push(Math.atan2(b.y[src] - b.y[i], b.x[src] - b.x[i]));
    else {
      const threat = due.shift() ?? incoming.find(v => v.ticks === 0);
      if (threat) angles.push(threat.angle);
    }
  }
  if (angles.length) return angles;
  const contact = due[0] ?? incoming.find(v => v.ticks === 0);
  if (contact) return [contact.angle];
  let nearest = Infinity, angle = prev.face;
  for (let j = MAX_SEATS; j < b.kind.length; j++) if (b.kind[j] === KIND.enemy) {
    const dx = b.x[j] - b.x[i], dz = b.y[j] - b.y[i], d = Math.hypot(dx, dz);
    if (d < nearest) { nearest = d; angle = Math.atan2(dz, dx); }
  }
  return [angle];
}

export class StoneArmour {
  // Movement advances once per simulation tick. Drawing never changes a pose.
  private history = new Map<number, State[]>();

  rewind(tick: number): void {
    for (const log of this.history.values()) while (log.length && log[log.length - 1].tick > tick) log.pop();
  }

  afterStep(w: World): void {
    const tick = w.clock[0], s = w.seats, b = w.bodies;
    this.rewind(tick - 1);
    for (const i of new Set([...this.history.keys(), ...wearersAbout(w)])) {
      let log = this.history.get(i);
      if (!log) this.history.set(i, log = []);
      while (log.length > 1 && log[1].tick < tick - 1800) log.shift();
      const prev = log[log.length - 1];
      const own = wardsOn(w, i, WARD.stone)[0] ?? -1, ended = own < 0 || (i < MAX_SEATS && !inSeat(w, i)) || !b.kind[i]; // the armour being worn down
      if (ended && (!prev || prev.ended)) continue;
      const x = b.x[i], z = b.y[i], face = b.face[i] * tau, hp = ended ? 0 : s.wardHp[own];
      const cast = !prev || prev.ended || hp > prev.hp || (!ended && s.wardBy[own] !== prev.by) || (!ended && w.events.some(e =>
        e.kind === 'cast' && e.who === s.wardBy[own] && e.look === EL.shield && landsOn(w, e.who, specOf(w, e.who)) === i && isArmour(specOf(w, e.who))));
      const unit = cast ? (s.wardMax[own] || hp || STRUCT.armourHp) / STRUCT.slabs : prev.unit;
      const count = Math.ceil(hp / unit - 1e-9), wear = sat(count - hp / unit);
      const coat = cast ? glassCoats(s.wardEls, own * N_EL) : prev.coat;
      const incoming = ended ? [] : threats(w, i);
      const plates: Plate[] = cast ? Array.from({ length: count }, (_, k) =>
        ({ angle: k * tau / count, hit: -Infinity, impact: 0 })) : prev.plates.map(p => ({ ...p }));
      // A sparse snapshot may skip idle ticks. Integrate them before resolving contact.
      if (!cast) for (let k = prev.tick + 1; k < tick; k++) steer(plates, [], prev.lead, k - prev.busy > IDLE_WAIT);
      const debris = cast ? [] : prev.debris.filter(d => tick - d.hit < (d.broken ? 29 : 17));
      let lead = cast ? 0 : prev.lead;
      if (!cast && hp < prev.hp) {
        const angles = impacts(w, i, prev, incoming);
        const breaks = plates.length - count;
        for (let k = 0; k < Math.max(breaks, angles.length) && plates.length; k++) {
          const angle = angles[k] ?? angles[0];
          lead = plates.reduce((best, p, k) => Math.cos(angle - p.angle) > Math.cos(angle - plates[best].angle) ? k : best, 0);
          plates[lead].hit = tick;
          plates[lead].impact = angle;
          // A blocked strike has no source id. Match its windup and release,
          // including coats that apply status without dealing damage.
          plates[lead].bite = !!coat[0] && prev.incoming.some(({ attacker, angle: from }) =>
            attacker !== undefined && b.ai[attacker] === AI.cooldown && !b.aiT[attacker] &&
            Math.abs(turn(from - angle)) < 0.35);
          const broken = plates.length > count;
          debris.push({ ...plates[lead], x, z, broken });
          if (broken) {
            plates.splice(lead, 1);
            lead = 0;
          }
        }
      }
      const recent = plates.filter(p => tick - p.hit < 6).sort((a, b) => b.hit - a.hit)
        .map(p => ({ angle: p.impact, ticks: 0 }));
      const goals = targets([...recent, ...incoming], count);
      // engaged: a blow is coming or landed, or a foe is at the slabs
      let busy = cast ? tick : prev.busy;
      if (goals.length || (!ended && engaged(w, i))) busy = tick;
      steer(plates, goals, lead, tick - busy > IDLE_WAIT);
      log.push({ tick, x, z, face, ended, by: ended ? -1 : s.wardBy[own], hp, unit, born: cast ? tick : prev.born, coat, plates, debris, lead, wear, incoming, busy });
    }
  }

  draw(B: Batch, w: World, t: number, at: (i: number) => [number, number]): void {
    for (const [i, log] of this.history) {
      const state = log[log.length - 1];
      if (!state) continue;
      for (const hit of state.debris) scatter(B, hit, t - hit.hit / 60, state.coat);
      if (state.ended || !wardsOn(w, i, WARD.stone).length) continue;
      const [x, z] = at(i), ground = B.ground(x, z), face = w.bodies.face[i] * tau;
      const down = w.bodies.down[i] || w.bodies.downed[i];
      const age = t - state.born / 60;
      for (let j = 0; j < state.plates.length; j++) {
        const plate = state.plates[j], a = plate.angle;
        const dt = t - plate.hit / 60;
        const u = sat(age / 0.26);
        if (!u) continue;
        const rise = 1 - (1 - u) ** 3;
        const strike = dt >= 0 ? sat((0.26 - dt) / 0.16) : 0;
        const flash = strike * sat((0.2 - dt) / 0.14);
        if (flash && Math.abs(turn(plate.impact - a)) > 0.46) {
          B.blob(B.glowBuf, x + STRUCT.slabRing * Math.cos(plate.impact), ground + 1.12,
            z + STRUCT.slabRing * Math.sin(plate.impact), 0.88, spark, flash);
        }
        const tilt = (0.07 + 0.03 * Math.sin(age * 2 + a)) * (1 - strike);
        const recoil = 0.04 * strike * Math.sin(Math.PI * sat(dt / 0.14));
        const r = faceRadius - rise * (halfDepth + 0.64 * Math.sin(tilt)) - recoil;
        const h = (1.12 + 0.09 * Math.sin(age * 3 + a * 2) + flash * 0.07) * rise;
        const p: V3 = [x + r * Math.cos(a), ground + h, z + r * Math.sin(a)];
        if (down) {
          p[0] -= h * 0.37 * Math.cos(face);
          p[2] -= h * 0.37 * Math.sin(face);
          p[1] = ground + 0.44 + h * 0.21;
        }
        slab(B, p, a, rise, tilt, j === state.lead ? state.wear : 0, flash, state.coat, t + j * 0.37);
      }
    }
  }
}

const outline = [
  [-0.42, 0.62], [-0.15, 0.62], [0.04, 0.62], [0.14, 0.62], [0.29, 0.62], [0.39, 0.62],
  [0.51, 0.51], [0.5, 0.31], [0.49, 0.18], [0.47, -0.26], [0.47, -0.48], [0.32, -0.62],
  [0.09, -0.62], [-0.1, -0.62], [-0.2, -0.62], [-0.36, -0.62], [-0.48, -0.52],
  [-0.49, -0.37], [-0.49, -0.23], [-0.51, 0.2], [-0.52, 0.5],
];
const peaks = [[-0.36, -0.16], [-0.2, 0.1], [-0.04, -0.16], [0.04, -0.16],
  [0.2, 0.1], [0.36, -0.16], [-0.36, -0.16], [-0.28, -0.16], [0, 0.27], [0.28, -0.16]];
// The bevel, face and coat share these missing corners. Only the outer band
// recedes, leaving the central engraving intact even at the last point of HP.
function chipped(u: number, v: number, wear: number): number {
  const notch = (x: number, y: number, width: number, threshold: number) =>
    sat(1 - Math.hypot(u - x, v - y) / width) * sat((wear - threshold) * 5);
  return 1 - Math.max(
    0.39 * notch(-0.43, 0.55, 0.34, 0),
    0.32 * notch(0.34, -0.55, 0.38, 0.19),
    0.24 * notch(0.48, 0.31, 0.19, 0.36),
    0.26 * notch(-0.1, -0.6, 0.17, 0.54),
    0.32 * notch(0.14, 0.61, 0.17, 0.66),
    0.23 * notch(-0.47, -0.37, 0.21, 0.78));
}

function pits(B: Batch, point: Point, wear: number, side: number): void {
  // A dark upper lip and a sunlit lower facet give each divot depth.
  for (let j = 0; j < 24; j++) {
    const strength = sat((wear - j / 25) * 6);
    if (!strength) break;
    const x = (hash(4 * j) - 0.5) * 0.74, y = (hash(4 * j + 1) - 0.5) * 0.89;
    const r = (0.018 + hash(4 * j + 2) * 0.049) * strength;
    const at = (u: number, v: number) => point(x + u * r, y + v * r, side * (halfDepth + 0.001));
    const left = at(-1, 0.18), right = at(0.83, -0.12);
    B.tri(B.glowBuf, left, at(0.22, 0.88), right, cleft, 0.82);
    B.tri(B.glowBuf, left, right, at(-0.3, -0.7), mul(slate, 2.5), 0.69);
  }
}

// Same ids and strengths as glassCoats. Surface marks sit under the engraving.
const FIRE = 1, COLD = 2, WATER = 3, LIGHTNING = 4, LIFE = 5, ARCANE = 6, STEAM = 7;
const dyes: RGB[] = [spark, [3, 0.12, 0.005], [0.42, 1.1, 1.8], [0.02, 0.4, 1.6],
  [0.46, 0.2, 2], [0.26, 0.84, 0.03], [1.15, 0.04, 2.6], [1, 0.91, 0.82]];
type Point = (u: number, v: number, d: number) => V3;

function surface(B: Batch, point: Point, scale: number, side: number, id: number, k: number, t: number): void {
  const buf = B.glowBuf, ink = dyes[id];
  const at = (u: number, v: number) => point(u, v, side * (halfDepth + 0.002));
  if (id === FIRE || id === STEAM) {
    // A single crest shared by the two faces.
    if (side < 0) return;
    for (let j = 0; j < 7; j++) {
      const u = (j - 3) * 0.123, seed = hash(j);
      const f = (t * (id === FIRE ? 2.2 : 0.95) + seed) % 1;
      const sway = 0.08 * Math.sin(t * 6 + j * 2);
      if (id === STEAM) {
        B.blob(buf, ...point(u + sway + f * 0.12, 0.52 + 0.69 * f, 0), scale * (0.21 + f * 0.36),
          ink, k * (1 - f) * 0.88);
      } else {
        const h = k * (0.49 + 0.23 * Math.sin(t * 11 + j * 4));
        const base = point(u, 0.56, 0), mid = point(u + sway, 0.6 + h * 0.48, 0);
        const tip = point(u + sway * 0.6, 0.61 + h, 0);
        B.ribbon(buf, [base, mid, tip], 0.19 * scale, [3, 0.25, 0.001], k * 1.3, ink, 0.22, 0.005);
        B.blob(buf, ...base, 0.23 * scale, ink, k * 0.83);
        B.blob(buf, ...point(u + sway, 0.65 + f * 0.56, 0), 0.054 * scale, spark, k * (1 - f));
      }
    }
  } else if (id === COLD || id === LIFE) {
    const frost = id === COLD;
    // Irregular patches on the lip and shoulders, tapering into bare stone.
    for (let j = 0; j < 13; j++) {
      const u = (j - 6) * 0.063, v = 0.55 - Math.abs(u) * 0.08;
      const h = (0.12 + 0.26 * hash(j + 11)) * (0.7 + Math.abs(u));
      B.tri(buf, at(u - 0.065, v), at(u + 0.065, v), at(u + 0.035, v - h),
        frost ? [1.1, 1.6, 2] : [0.1, 0.36, 0.015], k, ink, k, frost ? ink : [0.02, 0.12, 0.01], k * 0.48);
      if (frost) {
        const foot = -0.53 + hash(j) * 0.07;
        B.tri(buf, at(u - 0.05, foot), at(u + 0.05, foot), at(u - 0.03, foot + h * 0.7), ink, k * 0.82);
        B.blob(buf, ...at(u, 0.48 - h), scale * 0.05, [2, 3, 4], k * (0.7 + 0.3 * Math.sin(t * 4 + j)));
      } else if (j % 2 === 0) {
        const sign = j % 4 ? 1 : -1, y = j % 4 ? v - h * 0.6 : v;
        const tip = at(u + sign * 0.13, y + 0.16 + 0.03 * Math.sin(t * 3 + j));
        const stem = at(u, y - 0.06);
        B.tri(buf, stem, at(u + sign * 0.15, y + 0.025), tip, [0.04, 0.25, 0.01], k);
        B.tri(buf, stem, at(u - sign * 0.012, y + 0.09), tip, ink, k);
      }
    }
  } else if (id === WATER) {
    for (let j = 0; j < 5; j++) {
      const f = (t * 0.79 + hash(j + 9)) % 1, y = 0.49 - f;
      const x = (j - 2) * 0.17, w = 0.035 + hash(j) * 0.047;
      const top = Math.min(0.5, y + 0.37);
      B.quad(buf, at(x - w, top), at(x + w, top), at(x + w, y), at(x - w, y), ink, 0.03, ink, k * 1.16);
      B.ribbon(buf, [at(x - w, y), at(x, y - 0.03), at(x + w, y + 0.02)], 0.048 * scale, [0.46, 1.7, 2], k * 1.25);
    }
  } else if (id === LIGHTNING) {
    for (const sign of [-1, 1]) {
      const path: V3[] = [];
      for (let j = 0; j <= 10; j++) {
        const f = j / 10 + t * 0.74;
        const x = 0.42 + 0.14 * (hash(Math.floor(t * 14) + j * 17 + sign) - 0.5) + 0.04 * Math.sin(f * tau);
        path.push(at(sign * x, j * 0.1 - 0.5 + 0.035 * Math.sin(f * tau)));
      }
      B.ribbon(buf, path, 0.115 * scale, ink, k * 0.86);
      B.ribbon(buf, path, 0.038 * scale, [1.25, 1.16, 3], k * 1.3);
    }
  } else if (id === ARCANE) {
    B.blob(buf, ...at(0, 0), 0.63 * scale, ink, k * (0.54 + 0.18 * Math.sin(t * 5)));
  }
}

function biteFlare(B: Batch, p: V3, a: number, age: number, coat: number[]): void {
  const f = sat(age / 0.26), dx = Math.cos(a), dz = Math.sin(a);
  for (let j = 0; j < 9; j++) {
    const u = (hash(j) - 0.5) * 0.86, v = hash(j + 17) - 0.35;
    const ray = (r: number): V3 => [p[0] + dx * r - dz * u * r, p[1] + v * r, p[2] + dz * r + dx * u * r];
    const tip = ray(0.32 + f * (0.52 + hash(j + 6) * 0.58));
    const colour = dyes[coat[2] && j % 3 === 0 ? coat[2] : coat[0]];
    B.ribbon(B.glowBuf, [ray(0.19 + f * 0.42), tip], 0.14 * (1 - f), colour, 1 - f, colour, 0.1, 0.016);
    B.blob(B.glowBuf, ...tip, 0.14 * (1 - f), colour, 1 - f);
  }
}

function slab(B: Batch, p: V3, a: number, scale: number, tilt: number, wear: number, flash: number, coat: number[], t: number): void {
  const dx = Math.cos(a), dz = Math.sin(a), buf = B.stoneBuf;
  buf.anchor = [p[0], p[1], p[2], a]; // the grain rides the slab (standins-batch.ts)
  const c = Math.cos(tilt), s = Math.sin(tilt);
  const point = (u: number, v: number, d: number): V3 => {
    u *= 1.18; v *= 1.18;
    const r = d * c - v * s;
    return [p[0] + scale * (dx * r - dz * u), p[1] + scale * (v * c + d * s), p[2] + scale * (dz * r + dx * u)];
  };
  let stone = slate, core = spark, rim: RGB = [3, 0.38, 0.01];
  for (let i = 2; i >= 0; i -= 2) {
    const id = coat[i];
    if (!id) continue;
    const k = coat[i + 1];
    stone = mix(stone, dyes[id], k * (id === FIRE || id === ARCANE ? 0.045 : 0.12));
    if (id === ARCANE || id === FIRE) {
      rim = mix(rim, id === FIRE ? [3, 0.042, 0] : [0.66, 0.01, 2], sat(k * 1.55));
      core = mix(core, id === FIRE ? [4, 0.62, 0.018] : [1.9, 0.55, 3], sat(k * 1.55));
    }
  }
  const rock = mix(mul(stone, 1.1 - 0.28 * dx + 0.14 * dz), spark, flash * 0.4);
  const shape = wear ? outline.map(([u, v]) => {
    const f = chipped(u, v, wear);
    return [u * f, v * f];
  }) : outline;
  const coatPoint: Point = wear ? (u, v, d) => {
    const f = chipped(u, Math.max(-0.62, Math.min(0.62, v)), wear);
    return point(u * f, v * f, d);
  } : point;
  const ring = (d: number, f: number) => shape.map(([u, v]) => point(u * f, v * f, d));
  const edgeDepth = halfDepth * 0.7;
  const front = ring(edgeDepth, 1), back = ring(-edgeDepth, 1);
  for (const side of [1, -1]) {
    const edge = side > 0 ? front : back, face = ring(side * halfDepth, 0.9);
    const centre = point(0, 0, side * halfDepth);
    const weather = wear * (side > 0 ? 1 : 0.65);
    const faceColour = mul(rock, 1 - 0.35 * weather);
    for (let i = 0; i < edge.length; i++) {
      const n = (i + 1) % edge.length;
      const sun = 1.65 + outline[i][1] * 1.6 - outline[i][0] * 0.6;
      if (side > 0) B.quad(buf, front[i], front[n], back[n], back[i], mul(rock, sun * 0.66), 1);
      B.quad(buf, edge[i], edge[n], face[n], face[i], mul(rock, sun), 1, mul(rock, sun * 1.32), 1);
      const facet = mul(faceColour, sun * (0.58 + weather * (hash(i) - 0.5) * 0.46));
      B.tri(buf, centre, face[i], face[n], faceColour, 1, facet, 1, facet, 1);
    }
    // Stroke in the tablet plane so the engraving foreshortens with the face.
    function stroke(path: number[][], width: number, depth: number, colour: RGB, alpha: number) {
      for (let i = 1; i < path.length; i++) {
        const [x, y] = path[i - 1], [u, v] = path[i];
        const k = width / Math.hypot(u - x, v - y);
        const h = (v - y) * k, w = (x - u) * k, d = (halfDepth + depth) * side;
        B.quad(B.glowBuf, point(x + h, y + w, d), point(x - h, y - w, d), point(u - h, v - w, d), point(u + h, v + w, d), colour, alpha);
      }
    }
    if (wear) pits(B, point, weather, side);
    for (let i = 2; i >= 0; i -= 2) if (coat[i]) {
      surface(B, coatPoint, scale, side, coat[i], coat[i + 1], t);
    }
    stroke(peaks, 0.049, 0.003, cleft, 1);
    stroke(peaks, 0.034 + flash * 0.022, 0.006, rim, 1);
    stroke(peaks, 0.019 + flash * 0.019, 0.009, mix(core, [5, 4, 2], flash), 1);
    if (coat[0] === FIRE || coat[2] === FIRE) {
      const heat = coat[0] === FIRE ? coat[1] : coat[3];
      for (const [u, v] of peaks.slice(0, 6)) {
        B.blob(B.glowBuf, ...point(u, v, side * (halfDepth + 0.016)), scale * 0.12,
          [4, 0.27, 0.001], heat * (0.55 + 0.4 * Math.sin(t * 9 + u * 22)));
      }
    }
    if (flash) B.blob(B.glowBuf, ...point(0, 0, side * (halfDepth + 0.04)), 0.74 * scale, spark, flash * 0.7);
  }
  buf.anchor = [0, 0, 0, 0];
}

// Debris stays at the contact in world space, independent of the next guard.
function scatter(B: Batch, hit: Impact, age: number, coat: number[]): void {
  const { angle, broken } = hit, life = broken ? 0.47 : 0.27;
  if (age < 0 || age >= life) return;
  const dx = Math.cos(angle), dz = Math.sin(angle), ground = B.ground(hit.x, hit.z);
  const origin: V3 = [hit.x + faceRadius * dx, ground + 1.12, hit.z + faceRadius * dz];
  const offset = (u: number, y: number, r: number): V3 =>
    [origin[0] - dz * u + dx * r, origin[1] + y, origin[2] + dx * u + dz * r];
  if (hit.bite && age < 0.26) biteFlare(B, origin, hit.impact, age, coat);
  if (broken) {
    B.blob(B.glowBuf, ...origin, 0.82, spark, sat(1 - age * 10));
    for (let j = 0; j < 6; j++) {
      const a = j * 2.4, r = 0.19 + age * 1.6;
      const p = offset(Math.sin(a) * r, Math.cos(a) * r + age, age * 1.9);
      B.blob(B.glowBuf, ...p, 0.38 + age * 1.25, [0.63, 0.45, 0.29], 0.56 * sat(1 - age / 0.36));
    }
  }
  for (let j = 0; j < (broken ? 10 : 4); j++) {
    const seed = hit.hit * 13 + j * 7, a = j * 2.4 + hash(seed);
    const spread = (broken ? 0.37 : 0.11) + age * (1.4 + 2.5 * hash(seed + 1));
    const y = Math.sin(a) * spread + age * (2.45 - 12 * age);
    if (y < -1.12) continue;
    const p = offset(Math.cos(a) * spread, y, age * (2 + 4 * hash(seed + 2)));
    const size = (broken ? 0.14 + 0.19 * hash(seed + 3) : 0.055 + 0.055 * hash(seed + 3)) * sat((life - age) * 11);
    const spin = a + age * (8 + hash(seed + 4) * 12);
    const corner = (u: number, v: number, d: number): V3 => {
      const h = (u * Math.cos(spin) - v * Math.sin(spin)) * size;
      return [p[0] - dz * h + dx * d * size, p[1] + (u * Math.sin(spin) + v * Math.cos(spin)) * size,
        p[2] + dx * h + dz * d * size];
    };
    const rim = [corner(-1, 0.5, 0), corner(0.38, 1, -0.2), corner(1, -0.42, 0), corner(-0.52, -1, 0.12)];
    const front = corner(-0.15, 0.1, 0.65), back = corner(0.1, -0.18, -0.66);
    for (let k = 0; k < rim.length; k++) {
      const l = rim[k], r = rim[(k + 1) % rim.length];
      const shade = 1.18 + (l[1] + r[1] - 2 * p[1]) * 0.56 / (size || 1);
      B.tri(B.stoneBuf, l, r, front, mul(slate, shade), 1);
      B.tri(B.stoneBuf, l, r, back, mul(slate, shade * 0.68), 1);
    }
  }
}

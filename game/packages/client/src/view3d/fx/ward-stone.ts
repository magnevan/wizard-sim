/** Orbiting stone tablets track incoming blows and share the sim's slab count. */
import { AI, ARCHETYPES, ATTACK, EL, EV, KIND, PF, PHASE, SHAPES, sprayShape, MAX_SEATS, N_EL, STRUCT, WARD, selfTarget, specOf, type World } from '@wizard-sim/sim';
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
interface Threat { angle: number; ticks: number }
interface Plate { angle: number; hit: number; impact: number }
interface Drop extends Plate { x: number; z: number }
interface State {
  tick: number; born: number; hp: number; unit: number; lead: number; wear: number;
  plates: Plate[]; drops: Drop[]; incoming: Threat[];
  ended: boolean; x: number; z: number; face: number;
}

function threats(w: World, i: number): Threat[] {
  const { bodies: b, seats: s, missiles: m } = w, x = b.x[i], z = b.y[i];
  const list: Threat[] = [];
  for (let j = MAX_SEATS; j < b.kind.length; j++) {
    if (b.kind[j] !== KIND.enemy || b.hp[j] <= 0 || b.ai[j] !== AI.windup || b.target[j] !== i) continue;
    const arch = ARCHETYPES[b.arch[j]];
    if (arch.attack === ATTACK.melee || arch.attack === ATTACK.slam || arch.attack === ATTACK.grab) list.push({
      angle: Math.atan2(b.y[j] - z, b.x[j] - x), ticks: Math.max(0, Math.round(60 * arch.windup) - b.aiT[j]),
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
    if (j === i || !s.active[j] || s.phase[j] !== PHASE.channel) continue;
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
function targets(threats: Threat[], count: number, tick: number): number[] {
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
  if (goals.length === 1) {
    for (let k = 1; k < count; k++) goals.push(k * tau / count + 0.16 * Math.sin(tick / 60));
  } else if (goals.length < count) {
    const other = goals[1];
    goals.splice(other > Math.PI ? 1 : 2, 0, (other + (other > Math.PI ? 0 : tau)) / 2 + 0.14 * Math.sin(tick / 60));
  }
  return goals.map(a => a + first);
}

function steer(plates: Plate[], goals: number[], lead: number, worn: boolean): void {
  const n = plates.length;
  if (!n) return;
  const idle = !goals.length;
  if (idle) {
    const phase = plates.reduce((sum, p, k) => sum + p.angle - k * tau / n, 0) / n + 0.05;
    goals = plates.map((_, k) => phase + k * tau / n);
  }
  // Exactly the cyclic permutations preserve order. Unwrap each as a unit so
  // a shared interpolation fraction preserves every gap, including the seam.
  let best = Infinity, moves: number[] = [];
  for (let start = 0; start < (idle ? 1 : n); start++) {
    const offset = plates[start].angle + turn(goals[0] - plates[start].angle) - goals[0];
    const delta = plates.map((p, k) => goals[(k - start + n) % n] + offset - (k < start ? tau : 0) - p.angle);
    // Give the earliest intercept priority over travel by idle neighbours.
    const cost = delta.reduce((sum, d) => sum + Math.abs(d), 0) + Math.abs(delta[start]) +
      (worn && start !== lead ? 1.2 : 0);
    if (cost < best) { best = cost; moves = delta; }
  }
  const far = Math.max(...moves.map(Math.abs));
  const ease = Math.min(idle ? 0.13 : 0.36, (idle ? 0.055 : 0.21) / (far || 1));
  plates.forEach((p, k) => { p.angle += moves[k] * ease; });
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
  private history: State[][] = Array.from({ length: MAX_SEATS }, () => []);

  rewind(tick: number): void {
    for (const log of this.history) while (log.length && log[log.length - 1].tick > tick) log.pop();
  }

  afterStep(w: World): void {
    const tick = w.clock[0], s = w.seats, b = w.bodies;
    this.rewind(tick - 1);
    for (let i = 0; i < MAX_SEATS; i++) {
      const log = this.history[i];
      while (log.length > 1 && log[1].tick < tick - 1800) log.shift();
      const prev = log[log.length - 1];
      const ended = s.ward[i] !== WARD.stone || !s.active[i] || !b.kind[i];
      if (ended && (!prev || prev.ended)) continue;
      const x = b.x[i], z = b.y[i], face = b.face[i] * tau, hp = ended ? 0 : s.wardHp[i];
      const cast = !prev || prev.ended || hp > prev.hp || (!ended && w.events.some(e =>
        e.kind === 'cast' && e.who === s.wardBy[i] && e.look === EL.shield && selfTarget(w, e.who) === i && specOf(w, e.who).shape === 'ward'));
      const unit = cast ? (s.wardMax[i] || hp || STRUCT.wardHp) / STRUCT.slabs : prev.unit;
      const count = Math.ceil(hp / unit - 1e-9), wear = sat(count - hp / unit);
      const incoming = ended ? [] : threats(w, i);
      const plates: Plate[] = cast ? Array.from({ length: count }, (_, k) =>
        ({ angle: k * tau / count, hit: -Infinity, impact: 0 })) : prev.plates.map(p => ({ ...p }));
      // A sparse snapshot may skip idle ticks. Integrate them before resolving contact.
      if (!cast) for (let k = prev.tick + 1; k < tick; k++) steer(plates, [], prev.lead, false);
      const drops = cast ? [] : prev.drops.filter(d => tick - d.hit < 26);
      let lead = cast ? 0 : prev.lead;
      if (!cast && hp < prev.hp) {
        const angles = impacts(w, i, prev, incoming);
        const breaks = plates.length - count;
        for (let k = 0; k < Math.max(breaks, angles.length) && plates.length; k++) {
          const angle = angles[k] ?? angles[0];
          lead = plates.reduce((best, p, k) => Math.cos(angle - p.angle) > Math.cos(angle - plates[best].angle) ? k : best, 0);
          plates[lead].hit = tick;
          plates[lead].impact = angle;
          if (plates.length > count) {
            drops.push({ ...plates.splice(lead, 1)[0], x, z });
            lead = 0;
          }
        }
      }
      const recent = plates.filter(p => tick - p.hit < 6).sort((a, b) => b.hit - a.hit)
        .map(p => ({ angle: p.impact, ticks: 0 }));
      steer(plates, targets([...recent, ...incoming], count, tick), lead, wear > 0.001);
      log.push({ tick, x, z, face, ended, hp, unit, born: cast ? tick : prev.born, plates, drops, lead, wear, incoming });
    }
  }

  draw(B: Batch, w: World, t: number, at: (i: number) => [number, number]): void {
    for (let i = 0; i < MAX_SEATS; i++) {
      const log = this.history[i], state = log[log.length - 1];
      if (!state) continue;
      if (state.ended) {
        const age = t - state.tick / 60;
        if (age < 0 || age >= 0.58) continue;
        burst(B, state, age);
      } else if (w.seats.ward[i] !== WARD.stone) continue;
      const [x, z] = at(i), ground = B.ground(x, z), face = w.bodies.face[i] * tau;
      const down = w.bodies.down[i] || w.bodies.downed[i];
      const age = t - state.born / 60;
      for (let j = 0; j < state.plates.length + state.drops.length; j++) {
        const drop = j >= state.plates.length ? state.drops[j - state.plates.length] : undefined;
        const plate = drop ?? state.plates[j], a = plate.angle;
        const dt = t - plate.hit / 60;
        const fall = drop ? Math.max(0, dt - 0.055) : 0;
        if (fall >= 0.37) continue;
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
        if (drop) {
          const radius = r + fall * (2.1 + hash(drop.hit));
          p[0] = drop.x + radius * Math.cos(a);
          p[2] = drop.z + radius * Math.sin(a);
          p[1] = B.ground(drop.x, drop.z) + h + fall * (0.65 - 12 * fall);
        } else if (down) {
          p[0] -= h * 0.37 * Math.cos(face);
          p[2] -= h * 0.37 * Math.sin(face);
          p[1] = ground + 0.44 + h * 0.21;
        }
        const scale = rise * sat((0.37 - fall) * 8);
        slab(B, p, a, scale, tilt + fall * 8, drop ? 1 : j === state.lead ? state.wear : 0, flash, sat(1 - fall * 6));
      }
    }
  }
}

const outline = [[-0.42, 0.62], [0.39, 0.62], [0.51, 0.51], [0.47, -0.48],
  [0.32, -0.62], [-0.36, -0.62], [-0.48, -0.52], [-0.52, 0.5]];
const peaks = [[-0.36, -0.16], [-0.2, 0.1], [-0.04, -0.16], [0.04, -0.16],
  [0.2, 0.1], [0.36, -0.16], [-0.36, -0.16], [-0.28, -0.16], [0, 0.27], [0.28, -0.16]];
const fracture = [[0.19, 0.55], [0.05, 0.32], [0.16, 0.23], [-0.18, -0.12], [-0.09, -0.25], [-0.31, -0.54]];

function slab(B: Batch, p: V3, a: number, scale: number, tilt: number, wear: number, flash: number, light: number): void {
  const dx = Math.cos(a), dz = Math.sin(a), buf = B.stoneBuf;
  const c = Math.cos(tilt), s = Math.sin(tilt);
  const point = (u: number, v: number, d: number): V3 => {
    u *= 1.18; v *= 1.18;
    const r = d * c - v * s;
    return [p[0] + scale * (dx * r - dz * u), p[1] + scale * (v * c + d * s), p[2] + scale * (dz * r + dx * u)];
  };
  const rock = mix(mul(slate, 1.1 - 0.28 * dx + 0.14 * dz), spark, flash * 0.4);
  const ring = (d: number, f: number) => outline.map(([u, v]) => point(u * f, v * f, d));
  const edgeDepth = halfDepth * 0.7;
  const front = ring(edgeDepth, 1), back = ring(-edgeDepth, 1);
  for (const side of [1, -1]) {
    const edge = side > 0 ? front : back, face = ring(side * halfDepth, 0.9);
    const centre = point(0, 0, side * halfDepth);
    for (let i = 0; i < edge.length; i++) {
      const n = (i + 1) % edge.length;
      const sun = 1.65 + outline[i][1] * 1.6 - outline[i][0] * 0.6;
      if (side > 0) B.quad(buf, front[i], front[n], back[n], back[i], mul(rock, sun * 0.66), 1);
      B.quad(buf, edge[i], edge[n], face[n], face[i], mul(rock, sun), 1, mul(rock, sun * 1.32), 1);
      B.tri(buf, centre, face[i], face[n], rock, 1, mul(rock, sun * 0.58), 1, mul(rock, sun * 0.58), 1);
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
    if (light) {
      stroke(peaks, 0.049, 0.003, cleft, 1);
      stroke(peaks, 0.034 + flash * 0.022, 0.006, [3, 0.38, 0.01], light);
      stroke(peaks, 0.019 + flash * 0.019, 0.009, mix(spark, [5, 4, 2], flash), light);
    }
    if (wear) stroke(fracture, 0.041 * Math.sqrt(wear), 0.012, cleft, 1);
    if (flash) B.blob(B.glowBuf, ...point(0, 0, side * (halfDepth + 0.04)), 0.74 * scale, spark, flash * 0.7);
  }
}

function burst(B: Batch, s: State, age: number): void {
  const ground = B.ground(s.x, s.z);
  for (let j = 0; j < 26; j++) {
    const seed = s.tick + j * 17;
    const a = s.face + j * 2.4 + hash(seed) * 0.72, v = hash(seed + 1);
    const r = 0.56 + age * (1.6 + hash(seed + 2) * 5.3);
    const x = s.x + r * Math.cos(a), z = s.z + r * Math.sin(a);
    const h = 0.65 + hash(seed + 3) * 0.92 + age * (0.5 + 3.7 * v - 11 * age);
    const f = sat((0.55 - age) * 5) * sat(h * 2);
    if (f <= 0) continue;
    if (j < 9) slab(B, [x, ground + h, z], a + age * (8 + v * 9), f * 0.46, j + age * 7, 1, 0, 0);
    else B.ball(x, ground + h, z, (0.06 + v * 0.12) * f, mul(slate, 0.6 + v), true, [Math.cos(a), Math.sin(a)], 1.32, age * 14 + j);
    B.blob(B.glowBuf, x, ground + h, z, 0.38 * f, spark, sat(1 - age * 3));
  }
}

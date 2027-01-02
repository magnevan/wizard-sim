/**
 * The shades, in the modes that have them so (Mode.shades): three who each take away something of running.
 *
 *   SHADE       comes as low smoke, faster than you run, and a spell finds little of it there. Beside you, or where you are running to, it
 *               stands up and strikes, and is solid until it sinks again: that is when to hurt it. Change direction as it rises, or ward and burst.
 *               In lamplight (Mode.lamplit) it can't be smoke: it walks in on its feet, solid, slower than you.
 *   FOLLOWER    walks in your footsteps, a little faster than you do, one behind the other: run a circle and you run into them. It walks into what you left
 *               there, too. Where you blinked it sinks, and comes up where you landed.
 *   TALL SHADE  lays an arm over the ground and sweeps it round, from the side you are running to. Close to it, or behind a wall, it goes by.
 *
 * Any of them, hurt badly enough, comes apart once: as smoke it slips away from you and is gone, and a little later it stands on another side of you, no better
 * off than it was. A blow that ends it, ice or a stun, and lamplight, are what stop it. why: design/2027-01-02-hurt-shades-slip-away
 *
 * Whether a shade is smoke follows from what it is doing, so nothing keeps it; the footsteps, who walks in them, and who has slipped away, are `w.shades`.
 * why: design/2027-01-02-shades-turn-running-against-you
 */
import { ARCH, ARCHETYPES } from './archetypes';
import { T } from './config';
import { keepOut } from './body-ticks';
import { clearLine } from './effects';
import { angleDiff, len } from './geom';
import { clearWay } from './nav';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { walkOf } from './walls';
import { AI, EV, KIND, MAX_BODIES, MAX_SEATS, type World } from './world';

export const SHADE = {
  /**
   * Smoke: u/s; the share of a spell or blow that finds it; how near it comes before it rises, and how far off the others wait, u; how many stand up at one wizard at a time; s after it sank
   * before it rises again; turns it keeps from the next one round you, and a second that it drifts round while it waits.
   */
  smoke: { pace: 7.6, share: 0.3, rises: 4.6, ring: 4, up: 2, rests: 1.3, apart: 0.16, drifts: 0.05 },
  /** Rising: s of it (the archetype's wind-up) in which it still slides to where you will be, at so many u/s, and how near you it comes up; u from its middle that it strikes; s it stays solid after the blow, and u/s it walks at meanwhile. */
  rise: { aims: 0.35, slides: 12, beside: 1, reaches: 1.6, stays: 1.6, walks: 1.2 },
  /** In lamplight, on its feet: u/s, and how near it comes before it strikes, u. */
  lit: { pace: 4.2, strikes: 2.4 },
  /** Followers: u/s; u between two footsteps; u they keep from the next one ahead; u from you at which one goes for you; s under the ground at a blink; s you have stood before they come straight. */
  steps: { pace: 6.8, every: 0.5, apart: 3, near: 2.2, under: 1, stood: 0.5, straight: 9 },
  /** The arm: how far it reaches, and how near it can't, u; turns it goes round, s it takes; u from it at which the tall one begins; half its thickness, u. */
  arm: { long: 9, inner: 2.4, turns: 0.4, secs: 0.9, from: 8, rests: 0.5, half: 0.35 },
  /** Hurt: the share of its health at which it slips away; u/s and s of its flight; s it is gone; u from you that it comes back. */
  slips: { at: 0.45, pace: 8.5, secs: 1, gone: 3, back: 7.5 },
};
/** Whether it has slipped away (Shades.slip): not yet, on its way, gone, back for good. */
const SLIP = { not: 0, goes: 1, gone: 2, back: 3 } as const;

/** Footsteps kept of each wizard. */
export const STEPS = 128;
/**
 * Per seat: how many footsteps so far, ticks they have stood, where they were a tick ago. Per footstep, in a ring: where, and whether they blinked there. Per body: the footstep a follower makes for, plus one (0: it has
 * yet to find them; below 0: something stands between it and that one), and whose; ticks it is still under the ground (or, hurt, on its way off); whether it has slipped away (SLIP); the way a tall one's arm points as its sweep begins (turns), and which way it goes round.
 * `spared`: until which tick no arm strikes this body again, so that one sweep strikes it once.
 */
export interface Shades {
  n: Int32Array; stood: Int32Array; px: Float64Array; py: Float64Array;
  x: Float64Array; y: Float64Array; jump: Uint8Array;
  at: Int32Array; of: Int8Array; under: Int32Array; slip: Uint8Array;
  from: Float64Array; way: Int8Array; spared: Int32Array;
}
export const newShades = (): Shades => ({
  n: new Int32Array(MAX_SEATS), stood: new Int32Array(MAX_SEATS), px: new Float64Array(MAX_SEATS), py: new Float64Array(MAX_SEATS),
  x: new Float64Array(MAX_SEATS * STEPS), y: new Float64Array(MAX_SEATS * STEPS), jump: new Uint8Array(MAX_SEATS * STEPS),
  at: new Int32Array(MAX_BODIES), of: new Int8Array(MAX_BODIES), under: new Int32Array(MAX_BODIES), slip: new Uint8Array(MAX_BODIES),
  from: new Float64Array(MAX_BODIES), way: new Int8Array(MAX_BODIES), spared: new Int32Array(MAX_BODIES),
});

const is = (w: World, i: number, arch: number): boolean => !!w.shades && w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === arch && !(arch === ARCH.shade && w.mode.staysOut?.(w, i));

/** Is this kind one of them: smoke and eyes, and no body left behind? */
export const isShade = (arch: number): boolean => arch === ARCH.shade || arch === ARCH.follower || arch === ARCH.tallShade;
const one = (w: World, i: number): boolean => is(w, i, ARCH.shade) || is(w, i, ARCH.follower) || is(w, i, ARCH.tallShade);
/** Is body i on its way off, hurt? */
const slips = (w: World, i: number): boolean => w.shades !== null && w.shades.slip[i] === SLIP.goes && one(w, i) && w.bodies.hp[i] > 0;
/** Is body i a shade that goes as smoke now? */
export const smoky = (w: World, i: number): boolean => { const b = w.bodies; return slips(w, i) || (is(w, i, ARCH.shade) && b.hp[i] > 0 && b.ai[i] === AI.approach && !b.stun[i] && !b.frozen[i] && !b.down[i] && !w.mode.lamplit?.(w, b.x[i], b.y[i])); };
/** Is body i gone: a follower under the ground, or any of them who slipped away and isn't back? */
export const sunk = (w: World, i: number): boolean => one(w, i) && w.shades!.under[i] > 0 && w.shades!.slip[i] !== SLIP.goes;
/** Does body i go through others, and they through it? */
export const unbodied = (w: World, i: number): boolean => smoky(w, i) || sunk(w, i);
/** The share of a spell or a blow that finds body i. */
export const solidShare = (w: World, i: number): number => (!w.shades ? 1 : sunk(w, i) ? 0 : smoky(w, i) ? SHADE.smoke.share : 1);
/** The way the arm of tall one i points now (turns) and how much of its sweep is done, or null: none lies there. Before the sweep `u` is below 0, up to it. */
export function armOf(w: World, i: number): { at: number; to: number; u: number } | null {
  const b = w.bodies;
  if (!is(w, i, ARCH.tallShade) || b.hp[i] <= 0 || (b.ai[i] !== AI.windup && b.ai[i] !== AI.dash)) return null;
  const q = w.shades!, a = SHADE.arm, to = q.from[i] + q.way[i] * a.turns, u = b.ai[i] === AI.windup ? b.aiT[i] / T(ARCHETYPES[ARCH.tallShade].windup) - 1 : Math.min(1, b.aiT[i] / T(a.secs));
  return { at: q.from[i] + q.way[i] * a.turns * Math.max(0, u), to, u };
}
/** Where wizard s has walked lately, newest first, for who draws it: null where they blinked. */
export function footsteps(w: World, s: number, most = STEPS - 1): ([number, number] | null)[] {
  const q = w.shades, out: ([number, number] | null)[] = [];
  if (q) for (let k = q.n[s] - 1; k >= Math.max(0, q.n[s] - most); k--) { const c = s * STEPS + (k % STEPS); out.push([q.x[c], q.y[c]]); if (q.jump[c]) out.push(null); }
  return out;
}

/** Slot i is somebody else's now. */
export function forgetShade(w: World, i: number): void { const q = w.shades!; q.at[i] = q.under[i] = q.spared[i] = q.slip[i] = 0; }

/** Once a tick, before the enemies: the wizards' footsteps, who is hurt slips away, and who is gone comes up again, whether or not they see anybody. */
export function tickShades(w: World): void {
  const q = w.shades!, b = w.bodies;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (b.kind[s] !== KIND.wizard) { q.n[s] = 0; continue; }
    const x = b.x[s], y = b.y[s], moved = len(x - q.px[s], y - q.py[s]), jumped = q.n[s] > 0 && moved > 1;
    q.stood[s] = moved < 0.02 ? q.stood[s] + 1 : 0;
    q.px[s] = x; q.py[s] = y;
    const last = s * STEPS + ((q.n[s] + STEPS - 1) % STEPS);
    if (q.n[s] && !jumped && len(x - q.x[last], y - q.y[last]) < SHADE.steps.every) continue;
    const c = s * STEPS + (q.n[s] % STEPS);
    q.x[c] = x; q.y[c] = y; q.jump[c] = jumped ? 1 : 0; q.n[s]++;
  }
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!q.slip[i] && one(w, i) && !q.under[i] && b.hp[i] > 0 && b.hp[i] <= b.maxHp[i] * SHADE.slips.at && !held(w, i)) {
      q.slip[i] = SLIP.goes; q.under[i] = T(SHADE.slips.secs); b.ai[i] = AI.approach; b.aiT[i] = 0;
      w.events.push({ tick: w.clock[0], kind: 'note', who: i, x: b.x[i], y: b.y[i], ev: EV.shadeSinks });
      continue;
    }
    // (caught on its way, by ice or by a lamp, it has to stand and fight)
    if (q.slip[i] === SLIP.goes && held(w, i)) { q.slip[i] = SLIP.back; q.under[i] = 0; continue; }
    if (!q.under[i] || --q.under[i]) continue;
    if (q.slip[i] === SLIP.goes) { q.slip[i] = SLIP.gone; q.under[i] = T(SHADE.slips.gone); q.at[i] = 0; b.burn[i] = 0; continue; }
    if (q.slip[i] === SLIP.gone) { q.slip[i] = SLIP.back; comeBack(w, i); } else {
      const c = q.of[i] * STEPS + ((q.at[i] - 1) % STEPS);
      b.x[i] = q.x[c]; b.y[i] = q.y[c];
    }
    w.events.push({ tick: w.clock[0], kind: 'note', who: i, x: b.x[i], y: b.y[i], ev: EV.shadeRises });
  }
}

/** Something keeps i from coming apart. */
const held = (w: World, i: number): boolean => { const b = w.bodies; return !!b.stun[i] || !!b.frozen[i] || !!b.down[i] || !!w.mode.lamplit?.(w, b.x[i], b.y[i]); };
/** i stands again near the nearest wizard: where they walk to, or on the other side of them from where it went, or as near to that way as there is room. */
function comeBack(w: World, i: number): void {
  const b = w.bodies, far = SHADE.slips.back;
  let t = -1, d = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && b.kind[s] === KIND.wizard && b.hp[s] > 0) { const e = len(b.x[s] - b.x[i], b.y[s] - b.y[i]); if (e < d) { d = e; t = s; } }
  if (t < 0) return;
  const walks = len(b.vx[t], b.vy[t]) > 1, to = walks ? atan2Turns(b.vy[t], b.vx[t]) : atan2Turns(b.y[t] - b.y[i], b.x[t] - b.x[i]);
  for (let k = 0; k < 12; k++) {
    const a = to + (k % 2 ? 1 : -1) * Math.ceil(k / 2) / 12, x = b.x[t] + cosTurns(a) * far, y = b.y[t] + sinTurns(a) * far;
    if (w.mode.lamplit?.(w, x, y) || !clearWay(w, b.x[t], b.y[t], x, y)) continue;
    b.x[i] = x; b.y[i] = y; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0;
    return;
  }
}

/** What enemies.ts lends: walk to a spot at a pace (`seat`: round what is in the way, to that wizard), turn, take up a state, strike, and whether one can be fought. */
export interface ShadeHands {
  go(i: number, x: number, y: number, pace: number, seat: number): void;
  turn(i: number, face: number): void;
  state(i: number, ai: number): void;
  strike(i: number, t: number, damage: number, knock: number, dx: number, dy: number): void;
  prey(i: number, t: number): boolean;
}

/** Shade, follower or tall one i is after body t, in sight of it or not. False: it does as any enemy would. `slow`: what chill and the like leave of its pace. */
export function shadeWork(w: World, i: number, t: number, live: boolean, slow: number, h: ShadeHands): boolean {
  if (sunk(w, i)) return true;
  if (slips(w, i)) {
    const b = w.bodies, dx = b.x[i] - b.x[t], dy = b.y[i] - b.y[t], d = len(dx, dy) || 1;
    h.turn(i, atan2Turns(dy, dx)); h.go(i, b.x[i] + (dx / d) * 3, b.y[i] + (dy / d) * 3, SHADE.slips.pace * slow, -1);
    return true;
  }
  if (is(w, i, ARCH.shade)) return smokeWork(w, i, t, live, slow, h);
  if (is(w, i, ARCH.follower)) return stepWork(w, i, t, slow, h);
  return is(w, i, ARCH.tallShade) && armWork(w, i, t, live, slow, h);
}

// ---- the shade -----------------------------------------------------------------------------------------------------------

function smokeWork(w: World, i: number, t: number, live: boolean, slow: number, h: ShadeHands): boolean {
  const b = w.bodies, a = ARCHETYPES[b.arch[i]], m = SHADE.smoke, r = SHADE.rise, dx = b.x[t] - b.x[i], dy = b.y[t] - b.y[i], d = len(dx, dy);
  if (b.ai[i] === AI.windup) {
    const left = a.windup - b.aiT[i] / T(1);
    if (b.aiT[i] < T(r.aims)) { // (to this side of where they will be as it strikes)
      const [ax, ay] = live ? walkOf(w, t, left) : [0, 0], ex = dx + ax, ey = dy + ay, e = len(ex, ey), k = e > 1e-6 ? Math.max(0, e - r.beside) / e : 0;
      b.lockX[i] = b.x[i] + ex * k; b.lockY[i] = b.y[i] + ey * k;
    }
    h.turn(i, atan2Turns(dy, dx));
    const to = len(b.lockX[i] - b.x[i], b.lockY[i] - b.y[i]);
    if (to > 0.3) h.go(i, b.lockX[i], b.lockY[i], Math.min(r.slides, to * 60) * slow, -1);
    if (b.aiT[i] < T(a.windup)) return true;
    for (let s = 0; s < b.kind.length; s++) {
      const ex = b.x[s] - b.x[i], ey = b.y[s] - b.y[i], e = len(ex, ey);
      if (e <= r.reaches + keepOut(w, s) - b.r[s] && h.prey(i, s) && clearLine(w, b.x[i], b.y[i], b.x[s], b.y[s], b.team[i])) h.strike(i, s, a.damage * b.dmgMult[i], a.knockback, ex / (e || 1), ey / (e || 1));
    }
    h.state(i, AI.cooldown);
    return true;
  }
  h.turn(i, atan2Turns(dy, dx));
  if (b.ai[i] === AI.cooldown) {
    if (d > r.reaches + keepOut(w, t) - b.r[t]) h.go(i, b.x[t], b.y[t], r.walks * slow, t);
    if (b.aiT[i] >= T(r.stays)) h.state(i, AI.approach);
    return true;
  }
  // smoke: in from its own side, and round you until there is room for it to stand up
  const own = d > 1e-6 ? atan2Turns(-dy, -dx) : i * 0.618034;
  let up = 0, off = 0;
  for (let j = MAX_SEATS; j < b.kind.length; j++) {
    if (j === i || !is(w, j, ARCH.shade) || b.hp[j] <= 0 || b.target[j] !== t) continue;
    if (b.ai[j] !== AI.approach) up++;
    const by = angleDiff(own, atan2Turns(b.y[j] - b.y[t], b.x[j] - b.x[t])), near = m.apart - Math.abs(by);
    if (near > 0) off += (by || (i < j ? -1e-6 : 1e-6)) < 0 ? -near : near;
  }
  const sees = live && clearWay(w, b.x[i], b.y[i], b.x[t], b.y[t]), lit = !!w.mode.lamplit?.(w, b.x[i], b.y[i]);
  if (sees && d <= (lit ? SHADE.lit.strikes : m.rises) && up < m.up && b.aiT[i] > T(m.rests)) {
    h.state(i, AI.windup); b.lockX[i] = b.x[i]; b.lockY[i] = b.y[i];
    w.events.push({ tick: w.clock[0], kind: 'note', who: i, x: b.x[i], y: b.y[i], ev: EV.shadeRises });
    return true;
  }
  if (lit) { h.go(i, b.x[t], b.y[t], SHADE.lit.pace * slow, live ? t : -1); return true; }
  if (!sees) { h.go(i, b.x[t], b.y[t], m.pace * slow, live ? t : -1); return true; }
  const far = Math.max(m.ring, d - 2), at = own + Math.max(-0.12, Math.min(0.12, off)) * Math.min(1, m.ring / d + 0.2) + (i % 2 ? 1 : -1) * m.drifts;
  h.go(i, b.x[t] + cosTurns(at) * far, b.y[t] + sinTurns(at) * far, m.pace * slow, -1);
  return true;
}

// ---- the follower --------------------------------------------------------------------------------------------------------

function stepWork(w: World, i: number, t: number, slow: number, h: ShadeHands): boolean {
  const q = w.shades!, b = w.bodies, o = SHADE.steps;
  if (b.ai[i] !== AI.approach || t >= MAX_SEATS) return false;
  const n = q.n[t], d = len(b.x[t] - b.x[i], b.y[t] - b.y[i]), first = Math.max(0, n - STEPS + 1);
  if (d < o.near || (q.stood[t] > T(o.stood) && d < o.straight)) { q.at[i] = 0; return false; }
  const spot = (k: number): number => t * STEPS + (k % STEPS);
  if (q.of[i] !== t || Math.abs(q.at[i]) - 1 < first) q.at[i] = 0;
  q.of[i] = t;
  const round = (): boolean => { h.turn(i, atan2Turns(b.y[t] - b.y[i], b.x[t] - b.x[i])); h.go(i, b.x[t], b.y[t], o.pace * slow, t); return true; };
  if (q.at[i] < 0) { // (round what stands there, toward the wizard, until that footstep can be walked to)
    const c = spot(-q.at[i] - 1);
    if (!clearWay(w, b.x[i], b.y[i], q.x[c], q.y[c])) return round();
    q.at[i] = -q.at[i];
  }
  if (!q.at[i]) { // to the nearest of their footsteps
    let best = -1, bd = Infinity;
    for (let k = first; k < n; k++) { const c = spot(k), e = len(q.x[c] - b.x[i], q.y[c] - b.y[i]); if (e <= bd) { bd = e; best = k; } }
    if (best < 0) return false;
    if (bd > o.every + 0.3) { const c = spot(best), clear = clearWay(w, b.x[i], b.y[i], q.x[c], q.y[c]), [x, y] = clear ? [q.x[c], q.y[c]] : [b.x[t], b.y[t]]; h.turn(i, atan2Turns(y - b.y[i], x - b.x[i])); h.go(i, x, y, o.pace * slow, clear ? -1 : t); return true; }
    q.at[i] = best + 1;
  }
  while (q.at[i] < n && len(q.x[spot(q.at[i] - 1)] - b.x[i], q.y[spot(q.at[i] - 1)] - b.y[i]) < o.every) {
    q.at[i]++;
    if (!q.jump[spot(q.at[i] - 1)]) continue;
    q.under[i] = T(o.under); b.burn[i] = 0;
    w.events.push({ tick: w.clock[0], kind: 'note', who: i, x: b.x[i], y: b.y[i], ev: EV.shadeSinks });
    return true;
  }
  let gap = Infinity;
  for (let j = MAX_SEATS; j < b.kind.length; j++) if (j !== i && is(w, j, ARCH.follower) && b.hp[j] > 0 && q.of[j] === t && q.at[j] > 0 && (q.at[j] > q.at[i] || (q.at[j] === q.at[i] && j < i))) gap = Math.min(gap, (q.at[j] - q.at[i]) * o.every);
  const c = spot(q.at[i] - 1);
  if (!clearWay(w, b.x[i], b.y[i], q.x[c], q.y[c])) { q.at[i] = -q.at[i]; return round(); }
  h.turn(i, atan2Turns(q.y[c] - b.y[i], q.x[c] - b.x[i]));
  h.go(i, q.x[c], q.y[c], o.pace * slow * Math.max(0.25, Math.min(1, gap / o.apart)), -1);
  return true;
}

// ---- the tall one --------------------------------------------------------------------------------------------------------

function armWork(w: World, i: number, t: number, live: boolean, slow: number, h: ShadeHands): boolean {
  const q = w.shades!, b = w.bodies, a = ARCHETYPES[b.arch[i]], o = SHADE.arm, dx = b.x[t] - b.x[i], dy = b.y[t] - b.y[i], d = len(dx, dy);
  if (b.ai[i] === AI.windup) { if (b.aiT[i] >= T(a.windup)) { h.state(i, AI.dash); w.events.push({ tick: w.clock[0], kind: 'note', who: i, x: b.x[i], y: b.y[i], ev: EV.shadeSweeps }); } return true; }
  h.turn(i, atan2Turns(dy, dx));
  if (b.ai[i] === AI.cooldown) { if (b.aiT[i] >= T(a.cooldown)) h.state(i, AI.approach); return true; }
  if (live && d <= o.from && b.aiT[i] > T(o.rests) && clearLine(w, b.x[i], b.y[i], b.x[t], b.y[t], b.team[i])) {
    // (over the middle of where they will be half-way through, and from the side they make for)
    const [ax, ay] = walkOf(w, t, a.windup), round = dx * b.vy[t] - dy * b.vx[t], way = round > 0.5 ? -1 : round < -0.5 ? 1 : i % 2 ? 1 : -1;
    h.state(i, AI.windup); q.way[i] = way; q.from[i] = atan2Turns(dy + ay, dx + ax) - way * (o.turns / 2);
    return true;
  }
  if (d > o.inner) h.go(i, b.x[t], b.y[t], a.speed * slow, live ? t : -1);
  return true;
}
/** The arm of tall one i goes round: whoever it passes over this tick is struck, and whoever walked into it. */
export function sweepArm(w: World, i: number, h: ShadeHands): void {
  const q = w.shades!, b = w.bodies, a = ARCHETYPES[b.arch[i]], o = SHADE.arm, now = (o.turns * b.aiT[i]) / T(o.secs), was = (o.turns * (b.aiT[i] - 1)) / T(o.secs);
  for (let s = 0; s < b.kind.length; s++) {
    if (w.clock[0] < q.spared[s] || !h.prey(i, s)) continue;
    const dx = b.x[s] - b.x[i], dy = b.y[s] - b.y[i], d = len(dx, dy);
    if (d < o.inner || d > o.long + b.r[s]) continue;
    const at = angleDiff(atan2Turns(dy, dx), q.from[i]) * q.way[i];
    if (at < was - o.half / (2 * Math.PI * d) || at >= now || !clearLine(w, b.x[i], b.y[i], b.x[s], b.y[s], b.team[i])) continue;
    q.spared[s] = w.clock[0] + T(o.secs);
    h.strike(i, s, a.damage * b.dmgMult[i], a.knockback, (-dy / d) * q.way[i], (dx / d) * q.way[i]);
  }
  if (b.aiT[i] >= T(o.secs)) h.state(i, AI.cooldown);
}

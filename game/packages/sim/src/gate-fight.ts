/**
 * The fight at the main gate (docs/campaign/canon.md): the first real goblin you see, and who the sergeant is. You come
 * through the gate behind the young guard, and a goblin stands over a guard it has knocked down and beats at him.
 *
 *   WAIT   it goes on for as long as nobody is near enough to see all of it.
 *   COME   somebody is: the sergeant runs up the yard's steps, from out of everybody's picture.
 *   SWING  her maul goes all the way round, once, and flings the goblin off him. It doesn't get up.
 *   LOOK   she looks at you. The guard gets up and goes to sit on his barrel; the young guard may say who she is (guide.ts).
 *   HOME   she walks back to her place, by the way you are going. Her lesson waits for her (sergeantAway).
 *   OVER   he sits there. A start past the yard, or a drill that is over already, begins here.
 *
 * It plays on to its end wherever you go. The goblin and the guard are ally bodies of archetype `actor`, which is `apart`:
 * nothing hurts, moves, heals or marks them, no enemy looks for them, and the goblin never turns on a wizard. They are laid
 * when a wizard comes near and gone when all have left. The sergeant is her own body from the yard (bout.ts).
 * why: code/2026-12-22-gate-fight
 */
import { ARCH } from './archetypes';
import { stride } from './battery-guard';
import { BS } from './bout';
import { BODY, T } from './config';
import { DRUM_PHASE, DS, drumAt } from './drum';
import { EL } from './elements';
import { len } from './geom';
import type { Checkpoint, Mode } from './mode';
import type { RoomDef } from './room';
import { spawnAlly } from './spawn';
import { framed } from './talk';
import { atan2Turns } from './trig';
import { EV, KIND, MAX_SEATS, type GateFight, type World } from './world';
import { YARD_LESSON, lessonAwaits } from './yard-lesson';

export const GATE_FIGHT = {
  /** The marker the places are measured from: the main gate's, on the road. */
  marker: 'court--gate-battery',
  /** Where the goblin beats at him and he sits on the ground (u from the marker), and which way each faces (turns; 0.25 is down the screen). */
  goblin: { x: 4.2, y: -1.7, face: 0.49 },
  guard: { x: 2.75, y: -1.65, face: 0 },
  /** His barrel, and which way he sits on it. */
  barrel: { x: 2.1, y: -3.4, face: 0.27 },
  /** u from the goblin's place that she stands to swing, on the yard's side. */
  from: { x: 1.75, y: -0.75 },
  /** u from the goblin a wizard is as it starts, if they have all of it in the picture. */
  near: 11.5,
  /** Points on her way up from the yard that she may start from (u from the marker), nearest first: the first that nobody sees, else her place. */
  steps: [[6.5, -9], [8, -12], [11, -15], [14, -18]] as readonly (readonly [number, number])[],
  /** u/s she runs in, and walks back. */
  run: 8, walk: 4.6,
  /** s: her swing is drawn back, reaches the goblin, and is over; then she stands and looks at you. */
  hit: 0.51, swing: 1.8, look: 0.9,
  /** s between the goblin's blows, and into each that it lands (both as the clips move: client view3d/gate-fight.ts); u from him that a wizard hears them. */
  beat: 1.25, lands: 0.54, heard: 26,
  /** Which way the goblin flies, how fast at first (u/s), and for how long (s); s it lies there before it is gone from the world. */
  fling: { x: 0.6, y: 0.8, speed: 13, for: 0.55 }, dead: 2.6,
  /** s after her blow that the guard starts to get up, stands, and has limped to his barrel. */
  up: 1.1, stood: 2.5, sat: 4.3,
  /** s she has to reach the goblin, and her place, before she is put there: once nobody can see it, and whoever sees it. */
  come: 4, late: 8, latest: 14,
  /** u: laid with a wizard this near, gone with none within `leave`. */
  lay: 45, leave: 55,
} as const;

export const GATE_PHASE = { wait: 0, come: 1, swing: 2, look: 3, home: 4, over: 5 } as const;
/** w.gate.state: each one's body slot + 1, the phase, the ticks in it, the clock of the goblin's blows, and the ticks since hers landed (0: not yet). */
const GF = { goblin: 0, guard: 1, phase: 2, t: 3, beat: 4, since: 5 } as const;
const WHO = ['goblin', 'guard'] as const;
export type GateWho = (typeof WHO)[number];

export const newGateFight = (): GateFight => ({ state: new Int32Array(6) });
export const hasGateFight = (def: RoomDef): boolean => def.markers.some((m) => m.id === GATE_FIGHT.marker);
export const gatePhase = (w: World): number => (w.gate ? w.gate.state[GF.phase] : GATE_PHASE.over);
/** Ticks into this part of it. */
export const gateTicks = (w: World): number => w.gate!.state[GF.t];
/** Ticks into the goblin's blow. */
export const gateBeat = (w: World): number => w.gate!.state[GF.beat];
/** Ticks since the sergeant's blow landed, or -1; long since, once it is over. */
export const gateSince = (w: World): number => (gatePhase(w) === GATE_PHASE.over ? Infinity : w.gate!.state[GF.since] - 1);

/** A point of it, in the world. */
function spot(def: RoomDef, at: { readonly x: number; readonly y: number }): [number, number] {
  const m = def.markers.find((o) => o.id === GATE_FIGHT.marker)!;
  return [m.x + at.x, m.y + at.y];
}
export const barrelSpot = (def: RoomDef): [number, number] => spot(def, GATE_FIGHT.barrel);
export const gateSpot = (def: RoomDef, who: GateWho): [number, number] => spot(def, GATE_FIGHT[who]);

/** One of the two's body, or -1 while they aren't there. */
export function gateBody(w: World, who: GateWho): number {
  const i = w.gate ? w.gate.state[GF[who]] - 1 : -1;
  return i >= 0 && w.bodies.kind[i] === KIND.ally && w.bodies.arch[i] === ARCH.actor ? i : -1;
}
/** Which of them body i is. */
export const gateWho = (w: World, i: number): GateWho | undefined =>
  (w.bodies.kind[i] === KIND.ally && w.bodies.arch[i] === ARCH.actor ? WHO.find((who) => gateBody(w, who) === i) : undefined);
/** The sergeant's body, or -1: not laid yet, or gone to the battery. */
const sergeantIn = (w: World): number => (w.bout ? w.bout.state[BS.her] : -1);

/** Is the sergeant busy at the gate, or still on her way back to her place? Then nobody is taught. */
export const sergeantAway = (w: World): boolean => { const p = gatePhase(w); return p >= GATE_PHASE.come && p < GATE_PHASE.over; };
/** Is it still to be seen: is the goblin on him, or has she only just reached it? The young guard keeps clear and says nothing of her. */
export const gateFightOn = (w: World): boolean => !!w.gate && gatePhase(w) <= GATE_PHASE.swing;

const seated = (w: World, s: number): boolean => w.seats.active[s] !== 0 && w.bodies.kind[s] === KIND.wizard;
/** The nearest wizard to (x, y), and how far. */
function nearest(w: World, x: number, y: number): [number, number] {
  let d = Infinity, who = -1;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!seated(w, s)) continue;
    const l = len(w.bodies.x[s] - x, w.bodies.y[s] - y);
    if (l < d) { d = l; who = s; }
  }
  return [d, who];
}
/** Has any wizard this point in the picture? */
function seen(w: World, at: readonly [number, number]): boolean {
  for (let s = 0; s < MAX_SEATS; s++) if (seated(w, s) && framed(w, s, at)) return true;
  return false;
}
/** Has somebody come near enough, with the whole of it in the picture? */
function watched(w: World): boolean {
  const at = gateSpot(w.def, 'goblin'), b = w.bodies;
  for (let s = 0; s < MAX_SEATS; s++) if (seated(w, s) && len(b.x[s] - at[0], b.y[s] - at[1]) < GATE_FIGHT.near && framed(w, s, at) && framed(w, s, gateSpot(w.def, 'guard'))) return true;
  return false;
}

function go(w: World, phase: number): void { w.gate!.state[GF.phase] = phase; w.gate!.state[GF.t] = 0; }
const place = (w: World, i: number, x: number, y: number): void => { w.bodies.x[i] = x; w.bodies.y[i] = y; };
/** The sergeant's place in the yard. */
const herPlace = (w: World): [number, number] => { const [x, y] = drumAt(w); return [x + YARD_LESSON.herX, y + YARD_LESSON.herY]; };

/** Over from here on: whatever was left of it is done. */
function finish(w: World): void {
  const her = sergeantIn(w), g = gateBody(w, 'goblin'), h = gateBody(w, 'guard');
  if (sergeantAway(w) && her >= 0) place(w, her, ...herPlace(w));
  if (g >= 0) w.bodies.kind[g] = KIND.none;
  w.gate!.state[GF.goblin] = 0;
  if (h >= 0) { place(w, h, ...barrelSpot(w.def)); w.bodies.face[h] = GATE_FIGHT.barrel.face; }
  go(w, GATE_PHASE.over);
}

/** Their bodies: there while a wizard is near. */
function lay(w: World, d: number): void {
  const st = w.gate!.state, over = st[GF.phase] === GATE_PHASE.over;
  // a slot that is no longer theirs is let go of before anybody new is laid, or one could take the other's
  for (const who of WHO) if (gateBody(w, who) < 0) st[GF[who]] = 0;
  for (const who of WHO) {
    const i = gateBody(w, who);
    if (i >= 0 && d > GATE_FIGHT.leave) { w.bodies.kind[i] = KIND.none; st[GF[who]] = 0; continue; }
    if (i >= 0 || d >= GATE_FIGHT.lay || (who === 'goblin' && (over || st[GF.since]))) continue;
    const at = over ? GATE_FIGHT.barrel : GATE_FIGHT[who];
    st[GF[who]] = spawnAlly(w, ARCH.actor, ...spot(w.def, at), { face: at.face }) + 1;
  }
}

/** The goblin beats at him, again and again. */
function beat(w: World): void {
  const st = w.gate!.state, [x, y] = gateSpot(w.def, 'guard'), i = gateBody(w, 'guard');
  st[GF.beat] = (st[GF.beat] + 1) % T(GATE_FIGHT.beat);
  if (i >= 0 && st[GF.beat] === T(GATE_FIGHT.lands) && nearest(w, x, y)[0] < GATE_FIGHT.heard) {
    w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.knock, who: i, src: gateBody(w, 'goblin'), x: w.bodies.x[i], y: w.bodies.y[i] });
  }
}

/** Her maul reaches the goblin. */
function strike(w: World): void {
  const b = w.bodies, i = gateBody(w, 'goblin'), { x, y, speed } = GATE_FIGHT.fling;
  w.gate!.state[GF.since] = 1;
  if (i < 0) return;
  b.down[i] = T(60);   // it stays down till it is gone
  b.kx[i] = x * speed; b.ky[i] = y * speed;   // the view throws it on its back along this
  // a thud and a puff at its feet, and no number: nobody has asked you to count yet
  w.events.push({ tick: w.clock[0], kind: 'burst', who: sergeantIn(w), x: b.x[i], y: b.y[i], amount: 0.7, look: EL.earth });
  w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.knock, who: i, src: sergeantIn(w), x: b.x[i], y: b.y[i] });
}

/** After her blow: the goblin flies, lies there and dies, and the guard gets up and goes to sit down. */
function after(w: World): void {
  const st = w.gate!.state, b = w.bodies, t = st[GF.since] - 1, f = GATE_FIGHT.fling, g = gateBody(w, 'goblin'), h = gateBody(w, 'guard');
  st[GF.since]++;
  if (g >= 0) {
    const u = t / T(f.for), v = u < 1 ? (f.speed * (1 - u)) / 60 : 0;
    b.x[g] += f.x * v; b.y[g] += f.y * v;
    b.kx[g] = b.ky[g] = 0;
    if (t === T(GATE_FIGHT.dead)) w.events.push({ tick: w.clock[0], kind: 'fizzle', who: g, x: b.x[g], y: b.y[g], ev: EV.death, text: 'dies', look: ARCH.swarmer });
    if (t > T(GATE_FIGHT.dead)) { b.kind[g] = KIND.none; st[GF.goblin] = 0; }
  }
  if (h >= 0) {
    const [x0, y0] = gateSpot(w.def, 'guard'), [x1, y1] = barrelSpot(w.def), u = Math.min(1, Math.max(0, (t - T(GATE_FIGHT.stood)) / T(GATE_FIGHT.sat - GATE_FIGHT.stood)));
    place(w, h, x0 + (x1 - x0) * u, y0 + (y1 - y0) * u);
    if (u > 0) b.face[h] = u < 1 ? atan2Turns(y1 - y0, x1 - x0) : GATE_FIGHT.barrel.face;
  }
}

export function tickGateFight(w: World): void {
  const st = w.gate!.state, b = w.bodies, at = gateSpot(w.def, 'goblin'), d = nearest(w, ...at)[0], her = sergeantIn(w);
  if (d > GATE_FIGHT.leave && sergeantAway(w)) finish(w);
  // a yard that is past waiting for anybody has no fight before it
  if (st[GF.phase] === GATE_PHASE.wait && w.drum && (w.drum.state[DS.phase] !== DRUM_PHASE.calm || (her >= 0 && !lessonAwaits(w)))) finish(w);
  lay(w, d);
  if (st[GF.phase] === GATE_PHASE.over || d > GATE_FIGHT.leave) return;
  st[GF.t]++;
  if (!st[GF.since]) beat(w); else after(w);
  const swingAt: [number, number] = [at[0] + GATE_FIGHT.from.x, at[1] + GATE_FIGHT.from.y];
  switch (st[GF.phase]) {
    case GATE_PHASE.wait: {
      if (her < 0 || !watched(w)) return;
      const hers: [number, number] = [b.x[her], b.y[her]];
      const start = GATE_FIGHT.steps.map(([x, y]) => spot(w.def, { x, y })).find((p) => !seen(w, p));
      if (start && !seen(w, hers)) place(w, her, ...start);
      go(w, GATE_PHASE.come);
      return;
    }
    case GATE_PHASE.come:
      if (stride(w, her, ...swingAt, 0, GATE_FIGHT.run) || st[GF.t] > T(GATE_FIGHT.come / BODY.pace)) {
        place(w, her, ...swingAt);
        b.face[her] = atan2Turns(at[1] - swingAt[1], at[0] - swingAt[0]);
        go(w, GATE_PHASE.swing);
      }
      return;
    case GATE_PHASE.swing:
      if (st[GF.t] === T(GATE_FIGHT.hit)) strike(w);
      if (st[GF.t] >= T(GATE_FIGHT.swing)) go(w, GATE_PHASE.look);
      return;
    case GATE_PHASE.look: {
      const who = nearest(w, b.x[her], b.y[her])[1];
      if (who >= 0) b.face[her] = atan2Turns(b.y[who] - b.y[her], b.x[who] - b.x[her]);
      if (st[GF.t] >= T(GATE_FIGHT.look)) go(w, GATE_PHASE.home);
      return;
    }
    case GATE_PHASE.home: {
      const home = herPlace(w), t = st[GF.t];
      const put = t > T(GATE_FIGHT.latest) || (t > T(GATE_FIGHT.late) && !seen(w, home) && !seen(w, [b.x[her], b.y[her]]));
      if (put) place(w, her, ...home);
      if (put || stride(w, her, ...home, 0, GATE_FIGHT.walk)) go(w, GATE_PHASE.over);
      return;
    }
  }
}

/** Is her maul going round at the gate: ticks into it, or -1? */
export const gateSwing = (w: World): number => (gatePhase(w) === GATE_PHASE.swing ? gateTicks(w) : -1);

/** The starts it is still ahead of. */
const before = (c: Checkpoint): boolean => c.id === 'start' || c.id === 'courtyard';

/** A world with the fight at its main gate. */
export function withGateFight(m: Mode): Mode {
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (hasGateFight(w.def)) w.gate = newGateFight(); },
    director: (w) => { m.director(w); if (w.gate) tickGateFight(w); },
    struck: (w, src, t, o) => (gateWho(w, t) ? 'skip' : m.struck?.(w, src, t, o)),
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.gate ? [w.gate] : [])],
    checkpoints: (m.checkpoints ?? []).map((c): Checkpoint => (before(c) ? c : { ...c, apply: (w) => { c.apply(w); if (w.gate) finish(w); } })),
  };
}

/**
 * The opening's last trouble: one of the great armillary's rings hangs off its track in the court, and Arcane is learned by
 * putting it back.
 *
 *   WHOLE   until the party has Earth, and for good once it has Arcane: the court as you walked through it that morning.
 *   HANGS   the ring hangs from a bent bracket with its low end grinding in the paving. As the first wizard comes on to the
 *           round steps everybody near sees it once (RS.look; client view3d/ring-look.ts): the sergeant puts her shoulder to
 *           it, it gives a hand's breadth and slips back, and up the plaza a shaman hauls a portal open. Nothing attacks
 *           meanwhile. She keeps at it for as long as it hangs, and so do the goblins (court-fight.ts). Only Earth moves the ring (Archetype.onlyEarth), in any form: a step a blow, three steps, with a swing
 *           between them in which a blow does nothing. Whatever else meets it glances off.
 *   RISES   the third step: it goes up on to its track.
 *   HUSH    it locks in, and a wave from under it bowls the goblins over (runWave): a breath with no sound and no sparks (courtHush).
 *   MENDED  Arcane is everybody's, wherever they are, and the downed get up with it. The last fight comes after it:
 *           court-fight.ts. One Arcane hit shuts a portal (enemy-magic.ts).
 *
 * Every place is counted from the armillary's middle. why: design/2026-12-24-the-ring-off-its-track
 */
import { ARCH } from './archetypes';
import { T } from './config';
import { EL, KEYED_EL } from './elements';
import { RIFT, holdRift, holderSpot, layRift, openRift, riftHeldBy } from './enemy-magic';
import { bendDone } from './bend';
import { beforeFreePlay } from './flame';
import { LOOKS, hitSoon } from './gap';
import { len } from './geom';
import { addKnock } from './hit';
import type { Mode } from './mode';
import { getUp } from './rally';
import { markerOf, type RoomDef } from './room';
import { ROUTE, grantRoute } from './route';
import { allDown, forgetFalls, tickSink } from './sink';
import { spawnAlly, spawnEnemy } from './spawn';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { segDist } from './walls';
import { EV, KIND, MAX_BODIES, MAX_SEATS, alive, type CourtRing, type World } from './world';

type At = readonly [number, number];

export const LOOSE = {
  /** Which way from the armillary's middle the ring leans out (turns), and u from there to its foot. */
  way: 35 / 360, foot: 13.1,
  /** What of it spells and blows meet: bodies in a row along its low end, how far out, how far apart and how wide each is, u. */
  row: { n: 4, out: 12.9, gap: 1.7, r: 0.9 },
  /** Blows of Earth to put it back; s of swing after one before the next counts; s the last takes to its track, and s of silence there. */
  steps: 3, swing: 0.9, rises: 1.5, hush: 1.3,
  /**
   * As it locks in, a wave runs out over the paving from under it: how fast and how far, u, and how hard it throws whatever of the
   * goblins' it meets. They lie there until `lies` s after Arcane has come, and nobody comes through a portal for `calm` s.
   */
  wave: { speed: 26, far: 44, throws: 9 }, lies: 4.4, calm: 5.6,
  /** u from the middle to where the round steps begin; how near somebody comes for all of it to be set out, and to be at it still; and within which a wizard's view goes out for the first sight. */
  round: 33, lays: 70, near: 75, sees: 45,
  /** s the first sight lasts; in it, s to the sergeant's shove and how long that takes, and to when the shaman takes hold of the rip: goblins come only once it is over. */
  look: 6.3, shove: 1.8, shoves: 2.05, haul: 3.5,
  /** What counts as Earth at its low end without meeting it: how near to it stone comes up or a blast of it lands, u. */
  hears: 4,
  /** From the first sight on she sets her shoulder to it again and again: s from one time to the next, and in one to where it gives, where she has it as far as it goes, where it slips back, and to its end. */
  works: { every: 6, bites: 0.8, holds: 1.5, slips: 2.7, ends: 3.4 },
  /** Where she stands at the ring, whenever no goblin is at her: u along it from its foot and out from the middle; where she goes once it rises, and how fast. */
  her: [4.5, 14.3] as At, aside: [16, 17] as At, walks: 3.5,
  /** With something in her place she works from beside it, up to so far off, u. */
  beside: 1.6,
  /** The portal up the plaza and the wide one behind the machine, which nobody comes through before the last fight (court-fight.ts): where, which way it opens (turns), half its width, and the most goblins out of it at once for one wizard. */
  first: { at: [24.5, -5] as At, face: 0.35, half: 1.6, cap: 3 },
  wide: { at: [17, -20] as At, face: 0.3, half: 2.3 },
  /** Where the party starts for a look at all this, and where it gets up again after a fall: on the way in from the west. */
  start: [-41, 4] as At, back: [-30, 5] as At,
  /** s everybody lies there before they are up again. */
  retry: 2.5,
} as const;

export const RING_PHASE = { whole: 0, hangs: 1, rises: 2, hush: 3, mended: 4 } as const;
/** w.ring.state slots. */
export const RS = {
  phase: 0, t: 1,
  /** Blows it has taken, and ticks since the last. */
  steps: 2, since: 3,
  /** Ticks into the first sight (0: still to come). */
  look: 4,
  /** 1 once it is all set out; the sergeant's body + 1. */
  laid: 5, her: 6,
  /** Ticks since something else glanced off it, and the element + 1. */
  glance: 7, by: 8,
  /** Ticks everybody has lain. 1 once somebody has cast Arcane since it came. 1 once both portals are shut and nobody is left. */
  down: 9, cast: 10, over: 11,
  /** Ticks the first sight has waited for a gap: all of LOOKS.waits, and it goes by without the view. */
  waits: 12,
} as const;
/** Long enough ago not to be seen any more. */
const LONG = 1e6;

export const newCourtRing = (): CourtRing => { const state = new Int32Array(13); state[RS.since] = state[RS.glance] = LONG; return { state, at: new Float64Array(2) }; };

const MIDDLE = 'court--armillary';
export const hasCourtRing = (def: RoomDef): boolean => !!markerOf(def, MIDDLE);
/** A place counted from the armillary's middle. */
export function byRing(w: World, [x, y]: At): [number, number] { const m = markerOf(w.def, MIDDLE)!; return [m.x + x, m.y + y]; }
/** A place `along` the ring's low end from its foot (towards the first portal) and `out` from the middle. */
export function onRing(w: World, along: number, out: number): [number, number] {
  const c = cosTurns(LOOSE.way), s = sinTurns(LOOSE.way);
  return byRing(w, [c * out + s * along, s * out - c * along]);
}
export const ringPhase = (w: World): number => w.ring?.state[RS.phase] ?? RING_PHASE.whole;
/** Is the ring off its track, or on its way back up to it? */
export const ringLoose = (w: World): boolean => { const p = ringPhase(w); return p === RING_PHASE.hangs || p === RING_PHASE.rises; };
/** The breath of silence as it is home: no sound, no sparks. */
export const courtHush = (w: World): boolean => ringPhase(w) === RING_PHASE.hush;
/** How far the wave has run from the middle, u: from when the ring locks in until it has died away, else undefined. */
export function ringWave(w: World, alpha = 0): number | undefined {
  const p = ringPhase(w);
  if (p !== RING_PHASE.hush && p !== RING_PHASE.mended) return undefined;
  const r = ((p === RING_PHASE.mended ? T(LOOSE.hush) : 0) + w.ring!.state[RS.t] + alpha) / 60 * LOOSE.wave.speed;
  return r <= LOOSE.wave.far ? r : undefined;
}
/** From the third blow until Arcane has landed and its keys have been read: nobody comes through a portal. */
export const courtCalm = (w: World): boolean => { const p = ringPhase(w); return p === RING_PHASE.rises || p === RING_PHASE.hush || (p === RING_PHASE.mended && w.ring!.state[RS.t] < T(LOOSE.calm)); };
/** How far through the first sight they are, 0..1; undefined with none under way, or none that the view goes out for. */
export const ringLook = (w: World): number | undefined => { const t = w.ring?.state[RS.look] ?? 0; return t > 0 && t < T(LOOSE.look) && w.ring!.state[RS.waits] < T(LOOKS.waits) ? t / T(LOOSE.look) : undefined; };
/** Her body in the court, or -1. */
export function ringSergeant(w: World): number {
  const i = (w.ring?.state[RS.her] ?? 0) - 1;
  return i >= 0 && w.bodies.kind[i] === KIND.ally && w.bodies.arch[i] === ARCH.sergeant ? i : -1;
}

const isWizard = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard;
/** u from the middle to the nearest wizard. */
export function byCourt(w: World): number {
  const [x, y] = byRing(w, [0, 0]);
  let d = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) if (isWizard(w, s)) d = Math.min(d, len(w.bodies.x[s] - x, w.bodies.y[s] - y));
  return d;
}

/** Is the fight in the court on: seen, not yet won, and somebody at it? Who goes down there gets up by this fight's rules. */
export const courtFought = (w: World): boolean => ringPhase(w) !== RING_PHASE.whole && w.ring!.state[RS.look] >= T(LOOSE.look) && !w.ring!.state[RS.over] && byCourt(w) <= LOOSE.near;

/** Something of a wizard's side has met the ring: `earth` moves it a step, anything else glances off. */
export function meetRing(w: World, i: number, earth: boolean, el: number): void {
  const st = w.ring?.state, b = w.bodies;
  if (!st || st[RS.phase] !== RING_PHASE.hangs) return;
  if (!earth) {
    if (st[RS.glance] < T(0.2)) return;
    st[RS.glance] = 0; st[RS.by] = el; w.ring!.at[0] = b.x[i]; w.ring!.at[1] = b.y[i];
    return;
  }
  if (st[RS.since] < T(LOOSE.swing)) return;
  st[RS.since] = 0;
  if (++st[RS.steps] < LOOSE.steps) return;
  st[RS.phase] = RING_PHASE.rises; st[RS.t] = 0;
  clearRow(w);
}

const inRow = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.ring;
function clearRow(w: World): void { for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (inRow(w, i)) w.bodies.kind[i] = KIND.none; }
/** The low end's bodies, all of them there: none laid yet, or taken away by a cheat (F3), they are laid afresh. */
function layRow(w: World): void {
  const { n, out, gap, r } = LOOSE.row;
  let there = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (inRow(w, i)) there++;
  if (there === n) return;
  clearRow(w);
  for (let k = 0; k < n; k++) spawnEnemy(w, ARCH.ring, ...onRing(w, (k - (n - 1) / 2) * gap, out), { r });
}

/** A wall of `earth` (or of anything else, `el`) has come up from (x1, y1) to (x2, y2): under the ring's low end it is a blow on it like any other. */
export function raiseAtRing(w: World, x1: number, y1: number, x2: number, y2: number, earth: boolean, el: number): void {
  if (ringPhase(w) !== RING_PHASE.hangs) return;
  const b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (inRow(w, i) && segDist(b.x[i], b.y[i], x1, y1, x2, y2)[0] <= (earth ? LOOSE.hears : b.r[i] + 0.4)) { meetRing(w, i, earth, el); return; }
}

/** Earth of a wizard's that burst or came down near the low end this tick is a blow on it as well: nobody has to aim to the hand's breadth. Not a wall of it that crumbles, breaks or is let go (those bursts say why: `ev`): it was a blow as it came up. */
function hearEarth(w: World): void {
  if (ringPhase(w) !== RING_PHASE.hangs) return;
  const side = (LOOSE.row.n - 1) / 2 * LOOSE.row.gap, [x1, y1] = onRing(w, -side, LOOSE.row.out), [x2, y2] = onRing(w, side, LOOSE.row.out);
  for (const e of w.events) {
    if ((e.kind !== 'burst' && e.kind !== 'fizzle') || e.look !== EL.earth || e.ev !== undefined || e.who < 0 || e.who >= MAX_SEATS || e.x === undefined || e.y === undefined) continue;
    if (segDist(e.x, e.y, x1, y1, x2, y2)[0] > LOOSE.hears) continue;
    const i = [...w.bodies.kind.keys()].find((k) => k >= MAX_SEATS && inRow(w, k));
    if (i !== undefined) meetRing(w, i, true, 0);
    return;
  }
}

/** The ring's low end, the sergeant at it, a rip with a shaman beside it, and the wide portal held by two. */
function lay(w: World): void {
  const st = w.ring!.state;
  st[RS.laid] = 1;
  const [hx, hy] = onRing(w, ...LOOSE.her), [fx, fy] = onRing(w, 1.4, LOOSE.foot - 0.6);
  st[RS.her] = spawnAlly(w, ARCH.sergeant, hx, hy, { face: atan2Turns(fy - hy, fx - hx) }) + 1;
  [LOOSE.first, LOOSE.wide].forEach((p, k) => {
    layRift(w, k, ...byRing(w, p.at), p.face, p.half, k ? 0 : LOOSE.first.cap);
    for (const side of k ? [0, 1] as const : [1] as const) {
      const i = spawnEnemy(w, ARCH.shaman, ...holderSpot(w, k, side), { face: p.face });
      if (i >= 0 && k) holdRift(w, k, side, i);
    }
  });
  openRift(w, 1);
}

/** The shaman by the first rip takes hold of it. */
function haul(w: World): void {
  const [x, y] = holderSpot(w, 0, 1), b = w.bodies;
  let best = -1, bd = 4;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (b.kind[i] !== KIND.enemy || b.arch[i] !== ARCH.shaman || b.hp[i] <= 0) continue;
    const d = len(b.x[i] - x, b.y[i] - y);
    if (d < bd) { bd = d; best = i; }
  }
  if (best >= 0) holdRift(w, 0, 1, best);
}

/** Body i came out of one of the court's portals, or is a shaman of theirs: the ones the fight is over without. */
export const courtFoe = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0 && (w.bodies.arch[i] === ARCH.shaman || w.magic!.from[i] > 0);

function raise(w: World): void {
  for (let s = 0; s < MAX_SEATS; s++) if (isWizard(w, s) && w.bodies.downed[s]) getUp(w, s, 0.5);
  forgetFalls(w);
}

/** The party side by side at `at`, on their feet and well. */
function putParty(w: World, at: At): void {
  const b = w.bodies, [x, y] = byRing(w, at);
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!isWizard(w, s)) continue;
    b.x[s] = x - (s >> 1) * 1.6; b.y[s] = y - 0.8 + (s & 1) * 1.6; b.vx[s] = b.vy[s] = b.kx[s] = b.ky[s] = 0; b.face[s] = 0;
    getUp(w, s, 1);
    b.wet[s] = b.soak[s] = b.chill[s] = b.frozen[s] = 0;
  }
  forgetFalls(w);
}

/** Is portal k no more trouble: shut by Arcane, or a rip that nobody is left to haul open? */
export function riftDone(w: World, k: number): boolean {
  const m = w.magic!;
  return m.st[k] === RIFT.shut || (m.st[k] === RIFT.rip && m.by[k * 2] < 0 && m.by[k * 2 + 1] < 0);
}

/** Everybody was down: again from the steps, with what came through gone. The ring, the portals and whoever holds them stay as they are. */
function again(w: World): void {
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] === KIND.enemy && w.magic!.from[i]) w.bodies.kind[i] = KIND.none;
  putParty(w, LOOSE.back);
}

/** Arcane is everybody's. */
function takeArcane(w: World): void {
  const [x, y] = byRing(w, [0, 0]);
  raise(w);
  grantRoute(w, EL.arcane, ROUTE.arcane);
  w.events.push({ tick: w.clock[0], kind: 'burst', who: -1, x, y, amount: 1, look: EL.arcane, ev: EV.infuse, text: 'arcane' });
}

/** The wave off the ring's landing bowls over every goblin it reaches, but for one who has hold of a portal: his glass takes it. */
function runWave(w: World): void {
  const r = ringWave(w), b = w.bodies, st = w.ring!.state;
  if (r === undefined) return;
  const [x, y] = byRing(w, [0, 0]), up = T(LOOSE.lies) + (st[RS.phase] === RING_PHASE.hush ? T(LOOSE.hush) : 0) - st[RS.t];
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!courtFoe(w, i) || b.down[i] >= up - 2 || riftHeldBy(w, i) >= 0) continue;
    const d = len(b.x[i] - x, b.y[i] - y) || 1;
    if (d > r) continue;
    b.down[i] = up;
    addKnock(w, i, (b.x[i] - x) / d, (b.y[i] - y) / d, LOOSE.wave.throws);
  }
}

function tickRing(w: World): void {
  const st = w.ring!.state, pools = w.party!.pools;
  if (st[RS.phase] === RING_PHASE.whole) {
    if (pools[EL.earth - 1] > 0 && !(pools[EL.arcane - 1] > 0)) st[RS.phase] = RING_PHASE.hangs;
    return;
  }
  if (st[RS.since] < LONG) st[RS.since]++;
  if (st[RS.glance] < LONG) st[RS.glance]++;
  if (st[RS.t] < T(60)) st[RS.t]++;
  // (from the third blow on it goes its way, wherever they are)
  if (st[RS.phase] === RING_PHASE.rises && st[RS.t] >= T(LOOSE.rises)) { st[RS.phase] = RING_PHASE.hush; st[RS.t] = 0; }
  else if (st[RS.phase] === RING_PHASE.hush && st[RS.t] >= T(LOOSE.hush)) { st[RS.phase] = RING_PHASE.mended; st[RS.t] = 0; takeArcane(w); }
  if (courtCalm(w)) {
    runWave(w);
    for (let k = 0; k < 2; k++) w.magic!.next[k] = Math.max(w.magic!.next[k], 2);
  }
  if (st[RS.over]) return;
  const d = byCourt(w);
  if (!st[RS.laid]) { if (d > LOOSE.lays) return; lay(w); }
  if (st[RS.phase] === RING_PHASE.hangs) layRow(w);
  if (!st[RS.look] && d > LOOSE.round) return;
  // (what there is to see waits for a gap as well: gap.ts)
  const waits = !st[RS.look] && st[RS.phase] === RING_PHASE.hangs && st[RS.waits] < T(LOOKS.waits) && hitSoon(w, ...byRing(w, [0, 0]), LOOSE.sees) && ++st[RS.waits] < T(LOOKS.waits);
  if (!waits && st[RS.look] < T(LOOSE.look)) { if (++st[RS.look] === T(LOOSE.haul)) haul(w); }
  if (!courtFought(w)) return;
  tickSink(w);
  st[RS.down] = allDown(w) ? st[RS.down] + 1 : 0;
  if (st[RS.down] >= T(LOOSE.retry)) { st[RS.down] = 0; again(w); return; }
  if (st[RS.phase] !== RING_PHASE.mended || ![0, 1].every((k) => riftDone(w, k))) return;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (courtFoe(w, i)) return;
  st[RS.over] = 1;
  raise(w);
}

/** Whom one of theirs goes for: the nearest wizard on their feet, not her. */
function prey(w: World, i: number): number | undefined {
  if (!w.ring || ringPhase(w) === RING_PHASE.whole || !courtFoe(w, i)) return undefined;
  const b = w.bodies;
  let best = -1, bd = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!isWizard(w, s) || !alive(w, s) || b.downed[s]) continue;
    const d = len(b.x[s] - b.x[i], b.y[s] - b.y[i]);
    if (d < bd) { bd = d; best = s; }
  }
  return best < 0 ? undefined : best;
}

/** A world with the armillary's court, over that world's own rules; it has to hold enemies' magic already (withEnemyMagic). */
export function withCourtRing(m: Mode): Mode {
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (w.magic && w.party && hasCourtRing(w.def)) w.ring = newCourtRing(); },
    director: (w) => { m.director(w); if (w.ring) tickRing(w); },
    late: (w) => {
      m.late?.(w);
      const st = w.ring?.state;
      if (st) hearEarth(w);
      if (st && st[RS.phase] === RING_PHASE.mended && !st[RS.cast] && w.events.some((e) => e.kind === 'cast' && e.look === EL.arcane && e.who >= 0 && e.who < MAX_SEATS)) st[RS.cast] = 1;
    },
    // (a shaman waits by his rip until it is time)
    enemies: { ...m.enemies, restAt: (w, i) => m.enemies?.restAt?.(w, i) ?? (w.ring && !w.ring.state[RS.over] && ringPhase(w) === RING_PHASE.hangs && w.ring.state[RS.look] < T(LOOSE.haul) && w.bodies.arch[i] === ARCH.shaman ? holderSpot(w, 0, 1) : undefined), target: (w, i) => prey(w, i) ?? m.enemies?.target?.(w, i) as number },
    spares: (w, i) => (!!w.ring && ringSergeant(w) === i) || (m.spares?.(w, i) ?? false),
    // a blow with nothing in the blade rings off it (one with an element meets it in hit.ts)
    struck: (w, src, i, o) => {
      if (w.bodies.kind[i] !== KIND.enemy || w.bodies.arch[i] !== ARCH.ring || o.p) return m.struck?.(w, src, i, o);
      if (w.bodies.team[src] !== w.bodies.team[i]) meetRing(w, i, false, 0);
      return 'took';
    },
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.ring ? [w.ring] : [])],
    onSpawn: (w, i) => { m.onSpawn?.(w, i); if (w.ring && w.ring.state[RS.her] === i + 1) w.ring.state[RS.her] = 0; },
    checkpoints: beforeFreePlay(m.checkpoints ?? [], { id: 'court', name: 'The court: a ring off its track', apply: (w) => {
      m.checkpoints?.find((c) => c.id === 'bend')?.apply(w);
      bendDone(w);
      if (!w.ring) return;
      for (let id = 1; id <= KEYED_EL; id++) if (id !== EL.arcane && id !== EL.sigil && !w.party!.pools[id - 1]) grantRoute(w, id, id === EL.shield ? ROUTE.shield : 1);
      w.ring.state[RS.phase] = RING_PHASE.hangs; w.ring.state[RS.t] = T(60); // (as if they had been a while with Earth)
      putParty(w, LOOSE.start);
    } }),
  };
}

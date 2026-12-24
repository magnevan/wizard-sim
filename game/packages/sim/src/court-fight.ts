/**
 * The opening's last fight: from the moment Arcane has landed in everybody until both of the court's portals are shut.
 *
 *   NEAR    the portal up the plaza, one shaman behind his glass: where the first Arcane goes.
 *   WIDENS  once that one is no more trouble (or somebody comes up to the other), the two shamans behind the machine haul
 *           theirs to its full width (client view3d/fight-look.ts leans the view there once).
 *   POURS   goblins come out of it, a rush of them first, and as long as it is held and there is room for more.
 *
 * Whoever has just stepped out of a portal as it shuts is left standing on our side, looking at where it was. The sergeant
 * and Bram hold the edges: she shoves whatever comes near on to its back, he fights; neither touches a
 * portal, and once both are shut he goes after the stragglers. The fight is won by court-ring.ts (RS.over); here is what
 * keeps anybody from waiting for a goblin that can't get to them.
 *
 * Every place is counted from the armillary's middle, as in court-ring.ts. why: design/2026-12-24-the-last-fight
 */
import { ARCH } from './archetypes';
import { stride } from './battery-guard';
import { T } from './config';
import { LOOSE, RING_PHASE, RS, byRing, courtCalm, courtFoe, courtFought, riftDone, ringPhase, ringSergeant } from './court-ring';
import { RIFT, riftHeld, riftHeldBy, riftRoom, sendThrough, widenRift } from './enemy-magic';
import { angleDiff, len } from './geom';
import { addKnock } from './hit';
import type { Mode } from './mode';
import { spawnAlly } from './spawn';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { breakGlass, paneOf } from './walls';
import { AI, EV, KIND, MAX_BODIES, MAX_SEATS, alive, type CourtFight, type World } from './world';

type At = readonly [number, number];

export const LAST = {
  /** s after the near portal is shut before the wide one is hauled open; how near to it somebody may come before that sets them off, u; and the longest they wait, s after the calm. */
  after: 0.5, upon: 13, anyway: 25,
  /** s the hauling takes, in which so much magic pours out of it that Arcane can't shut it yet, s into it that the first come out, and half its width when they are done, u (LOOSE.wide.half before). */
  hauls: 1.7, bursts: 0.5, half: 3.6,
  /** The first `rush` come `quick` s apart, for one wizard, and `more` for each friend; the rest `every` s, with at most `cap` out at once (more for friends: enemy-magic.ts riftRoom). */
  rush: 7, more: 4, quick: 0.2, every: 1.3, cap: 6,
  /** After so many (and a third as many again for each friend) the camp behind it runs thin: one every `slow` s, no more shamans, and one at a time out of the near one. */
  thin: 18, slow: 4,
  /** Every so many of them is a shaman with no portal to hold, the `first` time after so many; and how many of those at once for one or two wizards, and for more. */
  shaman: { every: 9, first: 5, most: [1, 2] },
  /** u from a shutting portal within which whoever came out of it stands and stares, and for how long, s. With nobody that near, one is left halfway through. */
  stares: 5, halfway: 2.2, stare: 1.7, apart: 0.9,
  /** Every so many goblins goes for whoever holds an edge, if that is within `drawn` u. */
  drawn: 17, share: 4,
  /** Both shut, and for so many s nobody of theirs has been within `by` u of anybody, hurt or been hurt: they give up. And the longest anybody has to look for the last of them, s. */
  lost: 4, by: 6, longest: 15,
  /** With the last portal the raw magic they stood in is gone: whoever is left is thrown on their back for so many s, and any hit finishes them. */
  reels: 1.4, hpLeft: 1,
  /** Where Bram comes from as the ring goes home, and holds; how much faster than a soldier he runs in; u from there he goes for them; and s after the last portal is shut that he goes after whoever is left. */
  bram: { from: [-3, -43] as At, at: [3.5, -20] as At, haste: 1.9, keep: 6, after: 3 },
  /** Where she holds once the near portal is shut, and how fast she goes there. */
  her: { at: [29, -13] as At, runs: 5 },
  /** Her shove: how near one comes, u; s from its start to the push and to its end; how far it reaches and throws, and s they lie. */
  shove: { near: 1.7, push: 0.45, ends: 1.1, reach: 2.4, throws: 9, lies: 1.6, rests: 1.2, hurts: 12 },
  /** How hard the last portal, as it snaps shut, throws whoever had hold of it, which is the end of him. */
  flung: 9,
  /** s Bram kneels when he is out of health, and the share of it he gets up with. */
  out: 4, upHp: 0.5,
} as const;

export const FIGHT = { near: 0, widens: 1, pours: 2 } as const;
/** w.court.state slots. */
export const CF = {
  phase: 0, t: 1,
  /** How many have come out of the wide one since it was hauled open, and ticks to the next. */
  out: 2, next: 3,
  /** Which of the two are held, or were when they shut (bits). */
  held: 4,
  /** Ticks since both have been shut, and since anybody of theirs was near anybody or hurt. */
  shut: 5, quiet: 6,
  /** Bram's body + 1. */
  bram: 7,
  /** Ticks into her shove + 1 (0: none), and till she may again. */
  shove: 8, rests: 9,
  /** Ticks a portal has stood open with its casters dead. */
  waits: 10,
} as const;

export const newCourtFight = (): CourtFight => ({ state: new Int32Array(11), stares: new Int32Array(MAX_BODIES) });

/** Bram's body in the court, or -1. */
export function courtBram(w: World): number {
  const i = (w.court?.state[CF.bram] ?? 0) - 1;
  return i >= 0 && w.bodies.kind[i] === KIND.ally ? i : -1;
}
/** s into the sergeant's shove at a goblin, or undefined. */
export const fightShove = (w: World, alpha = 0): number | undefined => { const t = w.court?.state[CF.shove] ?? 0; return t ? (t - 1 + alpha) / 60 : undefined; };
/** Does goblin i stand and stare at where its portal was? */
export const stares = (w: World, i: number): boolean => !!w.court && w.court.stares[i] > 0 && w.bodies.kind[i] === KIND.enemy;
/** s since the wide portal began to be hauled open for good, or undefined: not yet, or it is long ago. */
export function wideOpens(w: World, alpha = 0): number | undefined {
  const st = w.court?.state;
  if (!st || st[CF.phase] === FIGHT.near) return undefined;
  return (st[CF.t] + alpha) / 60 + (st[CF.phase] === FIGHT.pours ? LAST.hauls : 0);
}
/** The portal the party is to see to next: the near one, then the wide one; -1 with neither left, or before Arcane has come. */
export function nextRift(w: World): number {
  if (!w.court || !courtFought(w) || ringPhase(w) !== RING_PHASE.mended) return -1;
  if (w.court.state[CF.phase] === FIGHT.near && w.magic!.st[0] === RIFT.open) return 0;
  return [1, 0].find((k) => w.magic!.st[k] === RIFT.open) ?? -1;
}
/** s a portal has stood open with its casters dead: it waits for Arcane. */
export const riftWaits = (w: World): number => (w.court?.state[CF.waits] ?? 0) / 60;

/** Does body i hold one of the portals? Those are the wizards' to deal with. */
const holds = (w: World, i: number): boolean => riftHeldBy(w, i) >= 0;
/** Does portal k stand open with its casters dead? */
const unheld = (w: World, k: number): boolean => w.magic!.st[k] === RIFT.open && w.magic!.by[k * 2] < 0 && w.magic!.by[k * 2 + 1] < 0;
const party = (w: World): number => { let n = 0; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) n++; return Math.max(1, n); };

/** u from (x, y) to the nearest wizard on their feet. */
function toWizard(w: World, x: number, y: number): number {
  let d = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && alive(w, s) && !w.bodies.downed[s]) d = Math.min(d, len(w.bodies.x[s] - x, w.bodies.y[s] - y));
  return d;
}

const bothShut = (w: World): boolean => riftDone(w, 0) && riftDone(w, 1);
/** With both shut, and once the wizards have had their go at the rest, Bram goes after whoever is nearest to him: their body, or -1. */
function straggler(w: World): number {
  if (!w.court || w.court.state[CF.shut] < T(LAST.bram.after)) return -1;
  const i = courtBram(w), b = w.bodies;
  let best = -1, bd = Infinity;
  for (let k = MAX_SEATS; k < MAX_BODIES; k++) {
    if (!courtFoe(w, k)) continue;
    const d = len(b.x[k] - b.x[i], b.y[k] - b.y[i]);
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}

/** Bram runs in as the ring goes home. */
function bringBram(w: World): void {
  const [x, y] = byRing(w, LAST.bram.from);
  w.court!.state[CF.bram] = spawnAlly(w, ARCH.soldier, x, y, { face: 0.25, speed: LAST.bram.haste }) + 1;
}

function tickBram(w: World): void {
  const i = courtBram(w), b = w.bodies;
  if (i < 0) return;
  if (b.hp[i] <= 1) { b.hp[i] = b.maxHp[i] * LAST.upHp; b.down[i] = T(LAST.out); b.burn[i] = 0; }
  const [x, y] = byRing(w, LAST.bram.at);
  if (len(b.x[i] - x, b.y[i] - y) > 0.5) return;
  b.speedMult[i] = 1;
  if (b.ai[i] === AI.approach && b.target[i] < 0) { const m = w.magic!; b.face[i] = atan2Turns(m.y[1] - y, m.x[1] - x); }
}

/** She holds her edge, and shoves on to their backs whoever comes up to her. */
function tickHer(w: World): void {
  const i = ringSergeant(w), st = w.court!.state, b = w.bodies, s = LAST.shove;
  if (i < 0) return;
  if (st[CF.rests] > 0) st[CF.rests]--;
  if (b.frozen[i] || b.stun[i] || b.down[i]) { st[CF.shove] = 0; return; }
  if (st[CF.shove]) {
    if (st[CF.shove] === T(s.push)) {
      for (let k = MAX_SEATS; k < MAX_BODIES; k++) {
        if (!courtFoe(w, k) || holds(w, k)) continue;
        const dx = b.x[k] - b.x[i], dy = b.y[k] - b.y[i], d = len(dx, dy) || 1;
        if (d - b.r[k] > s.reach || Math.abs(angleDiff(atan2Turns(dy, dx), b.face[i])) > 0.2) continue;
        b.down[k] = Math.max(b.down[k], T(s.lies));
        b.hp[k] = Math.max(0, b.hp[k] - s.hurts);
        addKnock(w, k, dx / d, dy / d, s.throws);
      }
    }
    if (++st[CF.shove] > T(s.ends)) { st[CF.shove] = 0; st[CF.rests] = T(s.rests); }
    return;
  }
  let near = -1, nd: number = s.near;
  if (!st[CF.rests]) for (let k = MAX_SEATS; k < MAX_BODIES; k++) {
    if (!courtFoe(w, k) || b.down[k] > 0 || holds(w, k)) continue;
    const d = len(b.x[k] - b.x[i], b.y[k] - b.y[i]) - b.r[k] - b.r[i];
    if (d < nd) { nd = d; near = k; }
  }
  if (near >= 0) { b.face[i] = atan2Turns(b.y[near] - b.y[i], b.x[near] - b.x[i]); st[CF.shove] = 1; return; }
  const m = w.magic!, k = st[CF.phase] === FIGHT.near ? 0 : 1, [x, y] = byRing(w, k ? LAST.her.at : LOOSE.aside);
  if (stride(w, i, x, y, 0.1, k ? LAST.her.runs : LOOSE.walks)) b.face[i] = atan2Turns(m.y[k] - y, m.x[k] - x);
}

/** The wide portal: hauled to its full width, then the goblins out of it. */
function tickWide(w: World): void {
  const st = w.court!.state, m = w.magic!;
  st[CF.t]++;
  if (m.st[1] !== RIFT.open) return;
  if (st[CF.phase] === FIGHT.near) {
    const first = riftDone(w, 0);
    // (Arcane at it, in the calm too, sets them off as well)
    const bitten = m.bit[1] >= 0;
    if (!first && !bitten && toWizard(w, m.x[1], m.y[1]) > LAST.upon && st[CF.t] < T(LAST.anyway)) { st[CF.next] = 0; return; }
    if (first && !bitten && ++st[CF.next] < T(LAST.after)) return;
    st[CF.phase] = FIGHT.widens; st[CF.t] = 0;
    m.firm[1] = T(LAST.hauls);
  }
  const u = st[CF.phase] === FIGHT.pours ? 1 : Math.min(1, st[CF.t] / T(LAST.hauls)), k = u * u * (3 - 2 * u), all = LAST.half - LOOSE.wide.half;
  // (with nobody to haul it stays as it is, and goes on from there when they are back at it)
  if (riftHeld(w, 1)) widenRift(w, 1, Math.min(LOOSE.wide.half + all * k, m.half[1] + (2 * all) / T(LAST.hauls)));
  if (st[CF.phase] === FIGHT.widens) {
    if (u >= 1) { st[CF.phase] = FIGHT.pours; st[CF.t] = 0; }
    else if (st[CF.t] <= T(LAST.bursts)) { st[CF.next] = 0; return; }
  }
  if (!riftHeld(w, 1) || --st[CF.next] > 0) return;
  const n = st[CF.out], rush = LAST.rush + LAST.more * (party(w) - 1), s = LAST.shaman;
  if (!riftRoom(w, 1, LAST.cap)) return;
  let loose = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (m.from[i] === 2 && w.bodies.arch[i] === ARCH.shaman && w.bodies.kind[i] === KIND.enemy) loose++;
  const thin = n >= LAST.thin * (0.7 + 0.3 * party(w));
  if (thin) m.cap[0] = Math.min(m.cap[0], 1);
  const magic = !thin && n % s.every === s.first && loose < s.most[party(w) > 2 ? 1 : 0];
  if (!sendThrough(w, 1, magic ? ARCH.shaman : ARCH.swarmer)) return;
  st[CF.out]++; st[CF.next] = T(n + 1 < rush ? LAST.quick : thin ? LAST.slow : LAST.every);
}

/** Portal k has just shut: the last of them takes whoever had hold of it with it, and whoever came out of it and is near looks round for the way home. `held`: somebody was halfway through. */
function leaveStanding(w: World, k: number, held: boolean): void {
  const m = w.magic!, b = w.bodies, c = w.court!;
  const last = bothShut(w);
  let by = false;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!courtFoe(w, i)) continue;
    const d = len(b.x[i] - m.x[k], b.y[i] - m.y[k]);
    if (last && b.arch[i] === ARCH.shaman && !m.from[i] && d < m.half[k] + 2) { addKnock(w, i, (b.x[i] - m.x[k]) / (d || 1), (b.y[i] - m.y[k]) / (d || 1), LAST.flung); b.hp[i] = 0; continue; }
    if (m.from[i] !== k + 1) continue;
    if (d > LAST.stares) continue;
    if (d < LAST.halfway) by = true;
    if (b.arch[i] !== ARCH.shaman) c.stares[i] = T(LAST.stare);
  }
  if (!held) return;
  // shut before the whole rush was out of it: the rest of them were on their way through, and are left here in rows
  const rush = k && c.state[CF.phase] !== FIGHT.near ? LAST.rush + LAST.more * (party(w) - 1) - c.state[CF.out] : 0;
  const n = Math.max(rush, by ? 0 : 1), fx = cosTurns(m.face[k]), fy = sinTurns(m.face[k]), row = Math.max(1, Math.floor(m.half[k] * 2 / LAST.apart));
  for (let j = 0; j < n; j++) {
    const i = sendThrough(w, k, ARCH.swarmer), out = 0.4 + Math.floor(j / row) * LAST.apart, s = ((j % row) - (Math.min(row, n) - 1) / 2) * LAST.apart;
    if (!i) return;
    b.x[i] = m.x[k] + fx * out - fy * s; b.y[i] = m.y[k] + fy * out + fx * s;
    c.stares[i] = T(LAST.stare);
  }
}

/** With the last portal the rest of their magic goes: every pane bursts for good, and whoever is left is bowled over. */
function unglaze(w: World): void {
  const b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!courtFoe(w, i)) continue;
    b.hp[i] = Math.min(b.hp[i], LAST.hpLeft);
    b.down[i] = Math.max(b.down[i], T(LAST.reels));
    if (b.arch[i] !== ARCH.shaman) continue;
    const pane = paneOf(w, i);
    if (pane >= 0) breakGlass(w, pane);
    w.magic!.glassT[i] = T(3600);
  }
}

/** Nobody waits for one that can't get to them: after a while with none of theirs near anybody, or hurt, or hurting, the last give up. */
function tickLast(w: World): void {
  const st = w.court!.state, b = w.bodies, now = w.clock[0];
  if (!bothShut(w)) { st[CF.shut] = st[CF.quiet] = 0; st[CF.waits] = [0, 1].some((k) => unheld(w, k)) ? st[CF.waits] + 1 : 0; return; }
  if (!st[CF.shut]) unglaze(w);
  st[CF.shut]++; st[CF.quiet]++; st[CF.waits] = 0;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && b.lastHit[s] > 0 && now - b.lastHit[s] < 2) st[CF.quiet] = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (courtFoe(w, i) && ((b.lastHit[i] > 0 && now - b.lastHit[i] < 2) || toWizard(w, b.x[i], b.y[i]) < LAST.by)) st[CF.quiet] = 0;
  if (st[CF.quiet] < T(LAST.lost) && st[CF.shut] < T(LAST.longest)) return;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (courtFoe(w, i)) b.hp[i] = 0;
}

function tickFight(w: World): void {
  const c = w.court!, st = c.state, p = ringPhase(w);
  if (w.ring!.state[RS.over]) { const i = courtBram(w); if (i >= 0) w.bodies.hp[i] = w.bodies.maxHp[i]; st[CF.shove] = 0; return; }   // (from here on the two of them walk home: homecoming.ts)
  if (p === RING_PHASE.whole || p === RING_PHASE.hangs || w.ring!.state[RS.look] < T(LOOSE.look)) return;
  if (!st[CF.bram]) bringBram(w);
  tickBram(w);
  tickHer(w);
  // Arcane only bites at the wide one until it has been hauled open
  if (st[CF.phase] === FIGHT.near) w.magic!.firm[1] = 2;
  if (!courtFought(w) || courtCalm(w)) return;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (c.stares[i] > 0) { c.stares[i]--; const k = w.magic!.from[i] - 1; if (k >= 0) w.bodies.face[i] = atan2Turns(w.magic!.y[k] - w.bodies.y[i], w.magic!.x[k] - w.bodies.x[i]); }
  tickWide(w);
  // (a blow that shuts one lands before this does, so a shut one keeps what it was)
  for (const k of [0, 1]) if (w.magic!.st[k] === RIFT.open) st[CF.held] = (st[CF.held] & ~(1 << k)) | (riftHeld(w, k) ? 1 << k : 0);
  tickLast(w);
}

/** Whom one that came through goes for ahead of a wizard: every so many, whoever holds the edge it is near. */
function edgePrey(w: World, i: number): number | undefined {
  if (!w.court || !w.magic!.from[i] || i % LAST.share || bothShut(w)) return undefined;
  const b = w.bodies;
  let best: number | undefined, bd: number = LAST.drawn;
  for (const f of [ringSergeant(w), courtBram(w)]) {
    if (f < 0 || b.down[f]) continue;
    const d = len(b.x[f] - b.x[i], b.y[f] - b.y[i]);
    if (d < bd) { bd = d; best = f; }
  }
  return best;
}

/** The last fight, over a world that has the armillary's court (withCourtRing). */
export function withCourtFight(m: Mode): Mode {
  const isBram = (w: World, i: number): boolean => i >= MAX_SEATS && courtBram(w) === i;
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (w.ring) w.court = newCourtFight(); },
    director: (w) => {
      const was = w.ring?.state[RS.down] ?? 0;
      m.director(w);
      if (!w.court) return;
      // everybody was down, and they start again from the steps: another rush, once they are on their way
      if (was === T(LOOSE.retry) - 1 && !w.ring!.state[RS.down]) { const st = w.court.state; if (st[CF.phase] === FIGHT.pours) { st[CF.out] = 0; st[CF.next] = T(2.5); } }
      tickFight(w);
    },
    late: (w) => {
      m.late?.(w);
      if (w.court) for (const e of w.events) if (e.ev === EV.riftShut) leaveStanding(w, e.who, (w.court.state[CF.held] & (1 << e.who)) !== 0);
    },
    enemies: {
      ...m.enemies,
      restAt: (w, i) => (stares(w, i) ? [w.bodies.x[i], w.bodies.y[i]] : m.enemies?.restAt?.(w, i)),
      target: (w, i) => edgePrey(w, i) ?? m.enemies?.target?.(w, i) as number,
      allyPost: (w, i) => {
        if (!isBram(w, i)) return m.enemies?.allyPost?.(w, i);
        const k = straggler(w);
        return k >= 0 ? [w.bodies.x[k], w.bodies.y[k]] : byRing(w, LAST.bram.at);
      },
      allyMinds: (w, i, t) => {
        if (!isBram(w, i)) return m.enemies?.allyMinds?.(w, i, t) ?? true;
        const [x, y] = byRing(w, LAST.bram.at);
        return courtFoe(w, t) && !holds(w, t) && (straggler(w) >= 0 || len(w.bodies.x[t] - x, w.bodies.y[t] - y) < LAST.bram.keep);
      },
    },
    spares: (w, i) => isBram(w, i) || (m.spares?.(w, i) ?? false),
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.court ? [w.court] : [])],
    onSpawn: (w, i) => { m.onSpawn?.(w, i); if (!w.court) return; w.court.stares[i] = 0; if (w.court.state[CF.bram] === i + 1) w.court.state[CF.bram] = -1; },
  };
}

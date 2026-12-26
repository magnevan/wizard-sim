/**
 * The battery's fight, as a lesson (docs/campaign/01-opening, beats 4 and 5). No wave
 * announcements or timers: you come over to a faltering defence and help shore it up, and it's a tutorial:
 * each of the first encounters teaches one of the defence's casts, with its controls on screen (the client's
 * battery-text.ts). Driving a defence is risk free: nothing at the wall can hurt you.
 *
 * One lane per defence. An enemy goes for its own defence's wall (the muzzle, where a driver's body stands); when
 * nobody drives that one but somebody drives another, it walks along to the nearest driven one; with nobody at any
 * defence, it stays and batters its own wall.
 *
 *   ARRIVE  two goblins already battering the wall in front of each defence, as you come up (three at a lotus's shield,
 *           which gives way when you take one). Everything later walks out of the treeline gaps, north.
 *   RING    once a defence is taken: clear them (they come along the wall to you). Teaches the ring.
 *   SPRAY   goblins across the field down each driven lane. Teaches the flamethrower.
 *   PLACE   archers that stand off past the flamethrower. Teaches Place.
 *   BRUTE   one heavy one at the wall. Keep the flame on it.
 *   FREE    three mixed groups, one after another. Each one beaten takes a step off the crystal's flow, so the defences'
 *           pools refill slower, and the crystal, the lotuses and their lines show it (crystalState).
 *   BREATH  the field is clear. The defences shut (WELL.shut), whoever is in one is put down by the crystal, and it strains
 *           where everybody sees it (straining).
 *   HANDS   the crystal bursts: whoever is down gets up, and its Fire flies to each wizard. Nothing hurts anybody till the last has landed (landing). The goblins leave the trees at the
 *           burst, at a run, and reach you soon after: your own fire now.
 *   AFTER   the last of them is down, and the crystal waits for Fire: any one touch of it, once the sergeant has begun to
 *           ask (askLight). No Use button.
 *   REPAIR  it is lit again: wellT[2] counts its ticks (its light runs out along the lines to the defences). WELL.relit
 *           after the touch the flow is full again and the defences can be possessed. Then the glass comes back
 *           (battery-glass.ts).
 *
 * Downed on foot, you sink below zero until healed back up (sink.ts), or the step is won (half health). With everyone
 * down, BWAVES.restartAfter later the party is up again, healed and refilled where it fell, and the step starts over
 * (restart). From the last blow until the glass comes back nobody stays down (atRest). why: design/2026-12-22-healed-back-from-below-zero
 *
 * The step and its timer live in the encounter's state (enc.state: [0] on, [1] step, [2] ticks to the next group,
 * [3] which group of FREE or HANDS); the lanes' portal slots are the encounter's, one per defence (MAX_PORTALS is 4).
 */
import { courtFought } from './court-ring';
import { ARCH, ARCHETYPES } from './archetypes';
import { T, WELL } from './config';
import { EL, KEYED_EL, N_EL } from './elements';
import { len } from './geom';
import { BATTERY, clearHands, siteOf, stepAway } from './battery';
import { glassBack, glassEndAt, sendRaiders, tickGlass, tickRaiders } from './battery-glass';
import { guardAgain, guardThere, tickGuard } from './battery-guard';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { EV, KIND, MAX_PORTALS, MAX_SEATS, TERRAIN, alive, concMax, infused, runeMax, unlock, wellDry, type World } from './world';
import { spawnEnemy } from './spawn';
import { snuffFloor } from './surfaces';
import { inFight, remaining, runScript, type Script } from './encounter';
import { flameFought } from './flame';
import { yardFought } from './yard-fire';
import { nearEnough } from './body-ticks';
import { getUp } from './rally';
import { harborFought } from './harbor';
import { quarryFought } from './quarry';
import { allDown, forgetFalls, tickSink } from './sink';
import type { Checkpoint } from './mode';
import { WALL } from './compile';

export const BSTEP = { arrive: 0, ring: 1, spray: 2, place: 3, brute: 4, free: 5, breath: 6, hands: 7, after: 8, repair: 9 } as const;

/** Each step's group, per driven lane, as [archetype, count]. */
const GROUPS: Record<number, readonly (readonly [number, number])[]> = {
  [BSTEP.spray]: [[ARCH.swarmer, 5]],
  [BSTEP.place]: [[ARCH.caster, 2]],
  [BSTEP.brute]: [[ARCH.brute, 1]],
};
/** After the lesson: these in turn, and then the crystal gives out. */
const FREE: readonly (readonly (readonly [number, number])[])[] = [
  [[ARCH.swarmer, 4], [ARCH.caster, 1]],
  [[ARCH.brute, 1], [ARCH.swarmer, 3]],
  [[ARCH.caster, 2], [ARCH.swarmer, 3]],
];
/** On foot, each lane in this order; how many: handsShare. The sergeant comes with the second (battery-guard.ts). */
const HANDS: readonly (readonly (readonly [number, number])[])[] = [
  [[ARCH.swarmer, 2], [ARCH.caster, 1], [ARCH.swarmer, 5]],
  [[ARCH.swarmer, 5]],
];

export const BWAVES = {
  /** Goblins battering each defence's wall as you arrive. */
  arrivals: 2,
  /** The same in front of each lotus: the whole front rank, waiting at the shield, so none has to appear when it breaks. */
  lotusArrivals: 3,
  /** s of quiet before each group comes out of the trees. */
  pause: 0.7,
  /**
   * At the defences: the pace (u/s) every enemy comes out of the trees at, whatever its own, till it is within `comeTo` (u)
   * of a wizard, about the top of the screen. The stretch before that nobody sees, and at their own pace it was most of the wait between two groups. why: design/2026-12-23-battery-breaks-shorter
   */
  come: 8, comeTo: 20,
  /** After the lesson the next group comes once this many of the last are left standing, after `freePause`: no lulls. */
  overlap: 1, freePause: 0.5,
  spawnEvery: 0.5,
  /**
   * On foot, with one rune: the enemies one wizard faces first, how many
   * more each friend brings, and the fewest that come out of the trees for each wizard, and one more, however many are about. As many
   * come once more, when `last` of the first are left.
   */
  hands: 7, friend: 5, fresh: 2,
  last: 2,
  /** u from the well the archers keep to on foot, so that the last of them can't back away across the whole map. */
  footStand: 15,
  /** How many times their own pace the enemies on foot come at, till they are this near a wizard (u). */
  rush: 1.5, rushTo: 15,
  /** u round the crystal at which it puts down whoever was at a defence, the turns between two of them, and the turns the two sides keep from due north, where the crystal's frame would hide them. */
  arc: 5.5, arcGap: 0.06, arcOff: 0.09,
  /** Archers here keep this far off their defence's muzzle: past the flamethrower, inside Place's 18. */
  archerStandoff: 13,
  /** How far out from the wall's line enemies stand to batter it, and north of the stakes they hack at. */
  wallStand: 4, stakeStand: 0.9,
  /** How far apart a group comes out of its gap, across it. */
  spread: 2.4,
  /** s everyone lies downed before this part of the fight starts over; the health a downed wizard has when a step is won. */
  restartAfter: 2.5, wonHp: 0.5,
  /** s a wizard lies downed once the glass is back: there is no step left to win or start over, so they get up by themselves. */
  restUp: 20,
} as const;

const towersOf = (w: World) => siteOf(w.def).towers;
/** The casting origin at the centre of a lotus or in front of a wall mount. */
export const muzzleOf = (w: World, k: number): [number, number] => {
  const site = siteOf(w.def), [x, y] = site.towers[k];
  return [x, site.lotus ? y : site.wallY - BATTERY.muzzleGap];
};

/** The stake nearest defence k's tower across the field, or undefined in a battery with none. */
function stakeOf(w: World, k: number): readonly [number, number] | undefined {
  const tx = towersOf(w)[k][0], stakes = siteOf(w.def).stakes;
  let s = stakes[0];
  for (const p of stakes) if (Math.abs(p[0] - tx) < Math.abs(s[0] - tx)) s = p;
  return s;
}

export const driverOf = (w: World, k: number): number => (w.battery ? w.battery.drive.indexOf(k) : -1);

/**
 * Where a lane enemy stands to batter something, spread out by its slot. With a driver to go for (`t`), the wall in
 * front of that driver's defence, `wallStand` out from it (not hugging it). With nobody driving: as you
 * arrive, the line of stakes nearest its own defence, on the far side; after that, its own defence's wall.
 */
export function holdSpot(w: World, i: number, t: number): [number, number] {
  const d = w.battery!, k = t >= 0 ? d.drive[t] : d.lane[i], across = ((i % 5) - 2) * 0.8;
  if (siteOf(w.def).lotus) {
    const [x, y] = towersOf(w)[k];
    if (w.enc.state[1] === BSTEP.arrive) return [x + across, siteOf(w.def).wallY - 1.2];
    const dx = w.bodies.x[i] - x, dy = w.bodies.y[i] - y, r = len(dx, dy) || 1;
    return nearEnough(w, i, 1.3, x + 3.8 * dx / r, y + 3.8 * dy / r);
  }
  if (t < 0 && w.enc.state[1] === BSTEP.arrive) {
    const s = stakeOf(w, k);
    if (s) return [s[0] + across * 1.2, s[1] - BWAVES.stakeStand];
  }
  return nearEnough(w, i, 1.3, towersOf(w)[k][0] + across, siteOf(w.def).wallY - BWAVES.wallStand);
}

/**
 * Who a lane enemy goes for: its own defence's driver, else the nearest driver, else nobody (-1: it batters its own
 * wall, enemies.ts holdWall).
 */
export function laneTarget(w: World, i: number): number {
  const d = w.battery, k = d ? d.lane[i] : -1;
  if (k < 0) return -1;
  const own = driverOf(w, k);
  if (own >= 0) return own;
  const b = w.bodies;
  let best = -1, bd = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (d!.drive[s] < 0) continue;
    const dd = len(b.x[s] - b.x[i], b.y[s] - b.y[i]);
    if (dd < bd) { bd = dd; best = s; }
  }
  return best;
}

/** An enemy out of the trees, sent at defence `k`'s lane (-1: none, it hunts wizards as anywhere else). */
function spawnAt(w: World, k: number, arch: number, x: number, y: number, loop: number, speed = 1): void {
  // The opening has no campaign health bonus. Keep the final attackers within reach of hand casts.
  const hpMult = siteOf(w.def).lotus ? (arch === ARCH.brute ? 0.36 : arch === ARCH.caster ? 0.52 : 0.65) : 1 + 0.3 * loop;
  const i = spawnEnemy(w, arch, x, y, { hpMult, face: 0.25, speed });
  if (i >= 0) w.battery!.lane[i] = k;
}

/** The j-th of slot k's group, out of its gap in a loose knot; once the well is dry they come for the wizards, not a lane. */
function spawnFromGap(w: World, k: number, arch: number, j: number, lap: number): void {
  const e = w.enc, foot = e.state[1] === BSTEP.hands;
  spawnAt(w, foot ? -1 : k, arch, e.px[k] + ((j % 3) - 1) * BWAVES.spread, e.py[k] - (j % 2) * 0.8, lap, foot ? BWAVES.rush : BWAVES.come / ARCHETYPES[arch].speed);
}

/** What wizard k's lane sends on foot (of at most `most`): its share of what the enemies already about leave to come. */
function handsShare(w: World, k: number, most: number): number {
  const seats = [...w.seats.active], n = seats.filter(Boolean).length, before = seats.slice(0, k).filter(Boolean).length;
  const come = Math.max(1 + n * BWAVES.fresh, w.enc.state[3] > 0 ? 0 : BWAVES.hands + BWAVES.friend * (n - 1) - aboutNow(w));
  return Math.min(most, Math.floor(come / n) + (before < come % n ? 1 : 0));
}
/** The fight's enemies standing. */
function aboutNow(w: World): number {
  let n = 0;
  for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (inFight(w, i)) n++;
  return n;
}

/**
 * Open a group from the treeline gap nearest each defence that has someone: down every driven lane, or, once the well
 * is dry, a share for each wizard (from the gap nearest the defence of the same number).
 */
function openGroup(w: World, groups: readonly (readonly [number, number])[]): void {
  const e = w.enc, d = w.battery!, towers = towersOf(w), gaps = siteOf(w.def).gaps, dry = w.enc.state[1] >= BSTEP.hands;
  const n = groups.reduce((s, [, c]) => s + c, 0);
  for (let k = 0; k < MAX_PORTALS; k++) {
    e.left[k] = e.total[k] = 0;
    if (k >= towers.length || !gaps.length || !(dry ? k < MAX_SEATS && w.seats.active[k] : d.drive.includes(k))) continue;
    let best = 0;
    for (let g = 1; g < gaps.length; g++) if (Math.abs(gaps[g][0] - towers[k][0]) < Math.abs(gaps[best][0] - towers[k][0])) best = g;
    e.px[k] = gaps[best][0]; e.py[k] = gaps[best][1];
    e.left[k] = e.total[k] = dry ? handsShare(w, k, n) : n; e.next[k] = k * 6;
  }
}


/** What is left of the flow by now: a step less for each group of FREE beaten. */
function drain(w: World): void {
  const f = w.battery!.flow, beaten = w.enc.state[1] === BSTEP.breath ? FREE.length : Math.max(0, w.enc.state[3]);
  f[0] = Math.max(Math.min(f[0], 1 - WELL.step * beaten), f[0] - WELL.step / T(WELL.ease));
}

/** Ticks after the burst at which its Fire has landed on the last wizard. */
const landing = (w: World): number => T(WELL.surge) + T(WELL.land) + T(WELL.stagger) * (w.seats.active.reduce((n, a) => n + (a ? 1 : 0), 0) - 1);
/** From the burst till its Fire has landed on the last wizard nothing hurts anybody (Mode.unhurt). */
export const crystalHolds = (w: World, i: number): boolean => i < MAX_SEATS && wellDry(w) && !infused(w);

/** How much of what the crystal gives has gone by now, 0 to 1 at the last group of FREE. */
export const drained = (w: World): number => (w.battery ? Math.min(1, (1 - w.battery.flow[0]) / (WELL.step * FREE.length)) : 0);

/** What the battery's crystal is doing, for the picture: `k` runs 0 to 1 through a state, and is 0 where nothing runs. */
export interface CrystalState { is: 'healthy' | 'failing' | 'burst' | 'dead' | 'relit'; k: number; /** While it fails its last: how far it is through straining, 0 to 1 at the burst. */ strain?: number }
/** The last group of FREE is out, and until the defences shut: each of them falters with what reaches it from the crystal. */
export const faltering = (w: World): boolean => !!w.battery && !wellDry(w) && w.enc.state[0] !== 0 && w.enc.state[1] === BSTEP.free && w.enc.state[3] === FREE.length - 1;
/** The defences are shut, or shutting, before the burst. */
export const shutDown = (w: World): boolean => !!w.battery && !wellDry(w) && w.enc.state[1] === BSTEP.breath;
/** How far the crystal is through its last straining, 0 to 1 at the burst. */
export function straining(w: World): number {
  const left = w.enc.state[2], all = T(WELL.breath - WELL.shut);
  return shutDown(w) && left > 0 ? Math.max(0, 1 - left / all) : 0;
}
/** The crystal has the stage: from the last goblin's fall until the burst has played. Nothing on the screen may cover it. */
export const crystalGivesOut = (w: World): boolean => shutDown(w) || (!!w.battery && w.battery.wellT[1] > 0 && w.battery.wellT[1] <= T(WELL.burst) && !w.battery.wellT[2]);

/** How badly it is failing as you arrive, before it has given up anything: the lotuses already stutter with it. */
const FAILING_FROM = 0.33;
/** The crystal's state, from the world's state alone. A well with no battery in play is healthy. */
export function crystalState(w: World): CrystalState {
  const d = w.battery;
  if (!d || !siteOf(w.def).well) return { is: 'healthy', k: 0 };
  if (d.wellT[2] > 0) return { is: 'relit', k: Math.min(1, d.wellT[2] / T(WELL.relit)) };
  if (d.wellT[1] > 0) return d.wellT[1] <= T(WELL.burst) ? { is: 'burst', k: d.wellT[1] / T(WELL.burst) } : { is: 'dead', k: 0 };
  const strain = straining(w), k = FAILING_FROM + (1 - FAILING_FROM) * drained(w);
  return strain ? { is: 'failing', k, strain } : { is: 'failing', k };
}

/** The defences let go: whoever was at one is put down in an arc north of the crystal, from west to east as they stood, facing it. */
function letOut(w: World): void {
  const d = w.battery!, b = w.bodies, { well, towers } = siteOf(w.def), at: number[] = [];
  for (let i = 0; i < MAX_SEATS; i++) if (d.drive[i] >= 0) at.push(i);
  at.sort((p, q) => towers[d.drive[p]][0] - towers[d.drive[q]][0]);
  at.forEach((i, k) => {
    if (well) {
      const o = k - (at.length - 1) / 2, a = 0.75 + o * BWAVES.arcGap + (o < 0 ? -1 : 1) * BWAVES.arcOff;
      d.homeX[i] = well[0] + cosTurns(a) * BWAVES.arc; d.homeY[i] = well[1] + sinTurns(a) * BWAVES.arc;
    }
    stepAway(w, i);
    if (well) b.face[i] = atan2Turns(well[1] - b.y[i], well[0] - b.x[i]);
  });
}

/** The field is clear: the defences shut on whatever was being cast, and then let go. */
function tickBreath(w: World): void {
  drain(w);
  const left = w.enc.state[2];
  if (left === 0) for (let i = 0; i < MAX_SEATS; i++) if (w.battery!.drive[i] >= 0) clearHands(w, i);
  if (left > 0 && left <= T(WELL.breath - WELL.shut)) letOut(w);
}

/** The crystal gives out. */
function burst(w: World): void {
  const d = w.battery!, tick = w.clock[0], { well } = siteOf(w.def);
  d.wellT[1] = 1; d.flow[0] = 0; d.lane.fill(-1);
  letOut(w);
  raiseDowned(w);
  if (well) w.events.push({ tick, kind: 'burst', who: -1, x: well[0], y: well[1], amount: 1, look: EL.fire, ev: EV.wellDry, text: 'dry' });
  sendRaiders(w);
}

/** WELL.gutter after the well runs dry, the gate's fire is out (the view lowers it till then: view-structures.ts curtain). */
function gutterGate(w: World): void {
  const wl = w.walls;
  for (let k = 0; k < wl.type.length; k++) {
    if (wl.type[k] !== WALL.curtain || wl.owner[k] !== TERRAIN) continue;
    w.events.push({ tick: w.clock[0], kind: 'burst', who: -1, x: (wl.x1[k] + wl.x2[k]) / 2, y: (wl.y1[k] + wl.y2[k]) / 2, amount: 0.6, look: EL.fire, ev: EV.gutter, text: 'gutter' });
    wl.type[k] = WALL.none;
  }
}

/** The crystal's Fire sets out for every wizard (the picture: client view3d/fx/infusion.ts). */
function surge(w: World): void {
  const well = siteOf(w.def).well;
  if (well) w.events.push({ tick: w.clock[0], kind: 'burst', who: -1, x: well[0], y: well[1], amount: 1, look: EL.fire, ev: EV.infuse, text: 'infuse' });
}

/** And has landed on the last of them: a Fire pool of your own, full. */
function infuse(w: World): void {
  w.battery!.wellT[0] = 1;
  unlock(w, EL.fire, WELL.own); // the party keeps it: Fire is yours from here on, in every area after this one
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) w.seats.runes[i * N_EL + EL.fire - 1] = WELL.own;
}

/** How far (u) seat i stands from the crystal's middle while it waits for Fire (the seat up); else Infinity. */
export function wellAway(w: World, i: number): number {
  if (!w.battery?.mend[1] || w.enc.state[1] !== BSTEP.after || !alive(w, i)) return Infinity;
  const well = siteOf(w.def).well;
  return well ? len(well[0] - w.bodies.x[i], well[1] - w.bodies.y[i]) : Infinity;
}

/** From here on the dead crystal takes Fire. */
export function askLight(w: World): void { if (w.battery && w.enc.state[1] === BSTEP.after) w.battery.mend[1] = 1; }

/** The dead crystal: a body only Fire reaches stands in it while it waits, and the first touch, anybody's, lights it for all. */
function tickMend(w: World): void {
  const d = w.battery!, m = d.mend, b = w.bodies, well = siteOf(w.def).well;
  if (!well) return;
  // (nobody to ask for it in a room where nobody speaks)
  if (++m[0] >= T(WELL.wait) || !w.talk) askLight(w);
  if (!m[1]) return;
  const i = m[2] - 1;
  // (none yet, or no room for it, or something else took it away)
  if (i < 0 || b.kind[i] !== KIND.enemy || b.arch[i] !== ARCH.crystal) {
    snuffFloor(w, well[0], well[1], ARCHETYPES[ARCH.crystal].radius); // what the fight left burning there is nobody's answer
    m[2] = spawnEnemy(w, ARCH.crystal, well[0], well[1]) + 1;
    return;
  }
  if (b.burn[i] <= 0 && b.hp[i] >= b.maxHp[i]) return;
  b.kind[i] = KIND.none; m[2] = 0; m[1] = 0;
  w.enc.state[1] = BSTEP.repair; d.wellT[2] = 1;
  w.events.push({ tick: w.clock[0], kind: 'note', who: -1, x: well[0], y: well[1], ev: EV.wellLit });
}

/** Is anyone at a defence? */
const driven = (w: World): boolean => w.battery!.drive.some((k) => k >= 0);
/** Before the well is dry nothing comes while nobody is at a defence. */
const nobodyAtADefence = (w: World): boolean => !driven(w);
/** With the last group beaten the crystal gives out whoever is where. */
const restOfFree = (w: World): boolean => !driven(w) && !(w.enc.state[3] >= FREE.length - 1 && remaining(w) === 0);

/** As you arrive: goblins hacking at the stakes out in front of every defence (they take their spots: holdSpot). */
function arrivals(w: World): void {
  const towers = towersOf(w);
  for (let k = 0; k < towers.length; k++) {
    const s = stakeOf(w, k);
    const site = siteOf(w.def);
    const [x, y] = site.lotus ? [towers[k][0], site.wallY - 4] : s ? [s[0], s[1] - 2] : muzzleOf(w, k);
    const count = site.lotus ? BWAVES.lotusArrivals : BWAVES.arrivals;
    for (let j = 0; j < count; j++) spawnAt(w, k, ARCH.swarmer, x + (j - (count - 1) / 2) * 1.4, y - (j % 2) * 0.5, 0);
  }
}

/** The shield gives way as the first wizard takes a defence: the goblins battering it come through (the opening's lotuses). */
function breach(w: World): void {
  if (!siteOf(w.def).lotus) return;
  const wl = w.walls;
  if (wl.type[0] !== WALL.barrier || wl.owner[0] !== TERRAIN) return;
  wl.type[0] = WALL.none;
  w.events.push({ tick: w.clock[0], kind: 'burst', who: TERRAIN, x: (wl.x1[0] + wl.x2[0]) / 2,
    y: wl.y1[0], amount: 1, look: EL.shield, ev: EV.wallBreak });
}

/** The crystal's clockwork, ahead of the runner each tick: its light coming back, the gate guttering, its Fire setting out and landing. */
function wellClock(w: World): boolean {
  const d = w.battery!, st = w.enc.state;
  if (d.wellT[2] > 0) { if (++d.wellT[2] === T(WELL.relit)) { d.flow[0] = 1; d.spent.fill(0); } tickGlass(w); return true; }
  if (d.wellT[1] > 0) {
    d.wellT[1]++;
    if (d.wellT[1] === T(WELL.gutter)) gutterGate(w);
    if (!infused(w)) {
      w.bodies.burn.fill(0, 0, MAX_SEATS); // (what they were already burning with, too)
      if (d.wellT[1] === T(WELL.surge)) surge(w);
      if (d.wellT[1] >= landing(w)) infuse(w);
    }
  }
  if (st[1] === BSTEP.after) tickMend(w);
  return false;
}

/** The enemies come at a run, and slow to their own pace as they reach a wizard, or are hit. */
function tickRush(w: World): void {
  const b = w.bodies, to = w.enc.state[1] === BSTEP.hands ? BWAVES.rushTo : BWAVES.comeTo;
  for (let i = MAX_SEATS; i < b.kind.length; i++) {
    if (b.speedMult[i] <= 1 || !inFight(w, i)) continue;
    let near = b.hp[i] < b.maxHp[i];
    for (let s = 0; s < MAX_SEATS && !near; s++) near = !!w.seats.active[s] && alive(w, s) && len(b.x[s] - b.x[i], b.y[s] - b.y[i]) < to;
    if (near) b.speedMult[i] = 1;
  }
}

/** A step is won: whoever is still down gets up, as when a Survive wave is cleared. */
function raiseDowned(w: World): void {
  for (let i = 0; i < MAX_SEATS; i++) if (w.bodies.downed[i]) getUp(w, i, BWAVES.wonHp);
  forgetFalls(w);
}

/**
 * The quiet after the fight, until the glass comes back: nobody stays down, whatever hurts them. From then on the map
 * is dangerous again, and a downed wizard gets up by this fight's rules (tickDowned).
 */
export const atRest = (w: World): boolean => !!w.battery && w.enc.state[1] >= BSTEP.after && !glassBack(w);

/**
 * Everyone is down: the step's enemies go, the party gets up where it fell with full health and pools, and the step
 * starts over. The defences' steps send their groups down the driven lanes only, and nobody is driving now, so they
 * go back to just before their group: it comes once someone takes a defence again. The crystal keeps what it has lost.
 */
function restart(w: World): void {
  w.battery!.spent.fill(0); // the defences' pools are full again, like the party's
  const b = w.bodies, s = w.seats, st = w.enc.state, fought = remaining(w) > 0;
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (inFight(w, i)) b.kind[i] = KIND.none;
  w.enc.left.fill(0);
  forgetFalls(w);
  for (let i = 0; i < MAX_SEATS; i++) {
    if (b.kind[i] !== KIND.wizard) continue;
    getUp(w, i, 1);
    for (let id = 1; id <= KEYED_EL; id++) s.runes[i * N_EL + id - 1] = runeMax(w, i, id);
    s.conc[i] = concMax(w, i);
    w.events.push({ tick: w.clock[0], kind: 'burst', who: i, x: b.x[i], y: b.y[i], amount: 1.2, look: EL.life });
  }
  w.events.push({ tick: w.clock[0], kind: 'cast', who: -1, x: 0, y: 0, ev: EV.wiped, text: 'Again' });
  if (!fought) return; // between groups already: what's next comes as it would have
  if (st[1] <= BSTEP.ring) arrivals(w);
  else if (st[1] <= BSTEP.brute) { st[1]--; st[2] = 1; } // (no pause: the group comes as the defence is taken)
  else if (st[1] === BSTEP.free) { st[3] = Math.max(-1, st[3] - 1); st[2] = 1; }
  else if (st[1] === BSTEP.hands) { st[2] = T(WELL.through); st[3] = -1; guardAgain(w); } // the whole fight anew, after a beat
}

/** The downed sink or are healed up (sink.ts), and the step starts over once nobody has been left standing for BWAVES.restartAfter. */
function tickDowned(w: World): void {
  if (flameFought(w) || yardFought(w) || harborFought(w) || quarryFought(w) || courtFought(w)) { w.battery!.outT[0] = 0; return; } // the shield fight's rules, the burning yard's, the harbor's, the quarry's or the court's, while they last
  const d = w.battery!, out = d.outT;
  tickSink(w);
  if (w.enc.state[1] >= BSTEP.after) {
    for (let i = 0; i < MAX_SEATS; i++) if (d.lain[i] >= T(BWAVES.restUp)) getUp(w, i, BWAVES.wonHp);
    if (!w.bodies.downed.some((x) => x)) forgetFalls(w);
  }
  out[0] = allDown(w) && w.enc.state[1] !== BSTEP.breath ? out[0] + 1 : 0;   // (the burst gets them up)
  if (out[0] < T(BWAVES.restartAfter)) return;
  out[0] = 0;
  restart(w);
}

/**
 * The lesson as a script (encounter.ts), its steps in BSTEP's order (the client's battery-text.ts shows each step's
 * prompt by number). A step won gets the downed up (raiseDowned). AFTER waits for Fire at
 * the crystal (tickMend).
 */
export const LESSON: Script = {
  every: BWAVES.spawnEvery,
  pause: BWAVES.pause,
  start: arrivals,
  before: wellClock,
  open: openGroup,
  spawn: spawnFromGap,
  steps: [
    { id: 'arrive', until: driven },
    { id: 'ring', enter: breach, hold: nobodyAtADefence },
    { id: 'spray', enter: raiseDowned, groups: [GROUPS[BSTEP.spray]], hold: nobodyAtADefence },
    { id: 'place', enter: raiseDowned, groups: [GROUPS[BSTEP.place]], hold: nobodyAtADefence },
    { id: 'brute', enter: raiseDowned, groups: [GROUPS[BSTEP.brute]], hold: nobodyAtADefence },
    { id: 'free', enter: raiseDowned, tick: drain, groups: FREE, cycle: 'list', hold: restOfFree, overlap: BWAVES.overlap, pause: BWAVES.freePause },
    { id: 'breath', wait: () => WELL.breath, tick: tickBreath },
    { id: 'hands', enter: burst, groups: HANDS, cycle: 'list', overlap: BWAVES.last, pause: BWAVES.freePause },
    { id: 'after', enter: raiseDowned, end: true },
    { id: 'repair', end: true },
  ],
};

/**
 * Where the battery can be started from (the chapter jump, saves). The crystal failing: past the lesson, its last group
 * next. The crystal bursting: that group beaten, nobody at a defence. The repair: the fight on foot over, with a Fire
 * rune of your own, and the crystal waiting for it.
 */
export const BATTERY_CHECKPOINTS: readonly Checkpoint[] = [
  { id: 'start', name: 'Arriving at the wall', apply: () => {} },
  {
    id: 'well-failing', name: 'The crystal failing',
    apply: (w) => { const st = w.enc.state; st[0] = 1; st[1] = BSTEP.free; st[2] = 0; st[3] = FREE.length - 2; w.battery!.flow[0] = 1 - WELL.step * st[3]; },
  },
  {
    id: 'burst', name: 'The crystal bursting',
    apply: (w) => { const st = w.enc.state; st[0] = 1; st[1] = BSTEP.breath; st[2] = 0; st[3] = 0; w.battery!.flow[0] = 1 - WELL.step * (FREE.length - 1); },
  },
  {
    id: 'repair', name: 'The repair',
    apply: (w) => {
      const st = w.enc.state, d = w.battery!; st[0] = 1; st[1] = BSTEP.after; st[2] = 0; st[3] = 0;
      d.flow[0] = 0; d.wellT[0] = 1; d.wellT[1] = T(WELL.gutter) - 1; // the gate's fire goes out on the next tick
      for (let i = 0; i < MAX_SEATS; i++) w.seats.runes[i * N_EL + EL.fire - 1] = WELL.own;
      unlock(w, EL.fire, WELL.own); // past the infusion
      sendRaiders(w, true); guardThere(w);
    },
  },
];

/** The battery as it is once its crystal is lit and the glass has run all the way: for a start further on. */
export function glassAtEnd(w: World): void {
  const d = w.battery!;
  w.enc.state[1] = BSTEP.repair; d.flow[0] = 1; d.mend.fill(0);
  for (let i = MAX_SEATS; i < d.raid.length; i++) if (d.raid[i]) { w.bodies.kind[i] = KIND.none; d.raid[i] = 0; }
  for (d.wellT[2] = 1; d.wellT[2] < glassEndAt(w.def); d.wellT[2]++) tickGlass(w);
  w.events.length = 0;
}

/** The last checkpoint the battery has passed. */
export function batteryReached(w: World): string {
  const s = w.enc.state[1];
  return s >= BSTEP.after ? 'repair' : s >= BSTEP.hands ? 'burst' : s >= BSTEP.free ? 'well-failing' : 'start';
}

export function tickBatteryWaves(w: World): void {
  tickDowned(w);
  if (w.enc.state[1] >= BSTEP.hands) tickRaiders(w);
  tickRush(w);
  runScript(w, LESSON);
  tickGuard(w, w.enc.state[1] === BSTEP.hands, w.enc.state[1] > BSTEP.hands, w.enc.state[3] > 0);
}

/** On foot an archer keeps its distance as anywhere, but stays round the well; undefined while that needs no help. */
export function footStandoff(w: World, i: number, t: number): [number, number] | undefined {
  const well = siteOf(w.def).well, b = w.bodies;
  if (!well || w.enc.state[1] !== BSTEP.hands || !inFight(w, i)) return undefined;
  const ax = b.x[i] - b.x[t], ay = b.y[i] - b.y[t], al = len(ax, ay) || 1, a = ARCHETYPES[b.arch[i]], off = a.bolt?.keepAway ?? a.keeps!;
  const x = b.x[t] + (ax / al) * off - well[0], y = b.y[t] + (ay / al) * off - well[1], d = len(x, y);
  return d > BWAVES.footStand ? [well[0] + (x / d) * BWAVES.footStand, well[1] + (y / d) * BWAVES.footStand] : undefined;
}

/** Where a battery archer stands: off its target, on the line it came in on, past the flamethrower's reach. */
export function batteryStandoff(w: World, i: number, t: number): [number, number] {
  const b = w.bodies, ax = b.x[i] - b.x[t], ay = b.y[i] - b.y[t], al = len(ax, ay) || 1;
  return [b.x[t] + (ax / al) * BWAVES.archerStandoff, b.y[t] + (ay / al) * BWAVES.archerStandoff];
}

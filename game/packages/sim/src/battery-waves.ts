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
 *   BREATH  the field stays empty for a while: the lotuses gutter and the well coughs (cough). It is about to fail.
 *   FREE    mixed groups, quietly, one after another, while the well fails (beat 5): its flow falls to nothing over
 *           WELL.fail, and the defences' pools refill slower and slower.
 *   DRY     the well has run dry (beat 6): everyone is stepped off their defence, the defences and the gate's fire go
 *           out, and WELL.surge later the infusion gives every wizard a Fire pool of its own (world.ts infused).
 *   HANDS   the enemies left come through the gate for you, and as many more as make it a fight (beat 7): your own fire now.
 *   AFTER   the last of them is down. X at the well mends it (repairPress).
 *   REPAIR  the repair under way and done: wellT[2] counts its ticks (the well rising and
 *           lighting again, the defences with it: art/power-down.ts). WELL.relit after the press the flow is
 *           full again and the defences can be possessed again. Then the glass comes back (battery-glass.ts).
 *
 * Downed on foot, you sink below zero until healed back up (sink.ts), or the step is won (half health). With everyone
 * down, BWAVES.restartAfter later the party is up again, healed and refilled where it fell, and the step starts over
 * (restart). From the last blow until the glass comes back nobody stays down (atRest). why: design/2026-12-22-healed-back-from-below-zero
 *
 * The step and its timer live in the encounter's state (enc.state: [0] on, [1] step, [2] ticks to the next group,
 * [3] which group of FREE or HANDS); the lanes' portal slots are the encounter's, one per defence (MAX_PORTALS is 4).
 */
import { ARCH, ARCHETYPES } from './archetypes';
import { T, WELL } from './config';
import { EL, KEYED_EL, N_EL } from './elements';
import { len } from './geom';
import { BATTERY, siteOf, stepAway } from './battery';
import { glassBack, sendRaiders, tickGlass, tickRaiders } from './battery-glass';
import { guardAgain, guardThere, tickGuard } from './battery-guard';
import { BTN, type PlayerInput } from './input';
import { EV, KIND, MAX_PORTALS, MAX_SEATS, TERRAIN, alive, concMax, runeMax, unlock, type World } from './world';
import { spawnEnemy } from './spawn';
import { goStep, inFight, remaining, runScript, type Script } from './encounter';
import { getUp } from './rally';
import { allDown, forgetFalls, tickSink } from './sink';
import type { Checkpoint } from './mode';
import { WALL } from './compile';

export const BSTEP = { arrive: 0, ring: 1, spray: 2, place: 3, brute: 4, breath: 5, free: 6, dry: 7, hands: 8, after: 9, repair: 10 } as const;

/** Each step's group, per driven lane, as [archetype, count]. */
const GROUPS: Record<number, readonly (readonly [number, number])[]> = {
  [BSTEP.spray]: [[ARCH.swarmer, 5]],
  [BSTEP.place]: [[ARCH.caster, 2]],
  [BSTEP.brute]: [[ARCH.brute, 1]],
};
/** After the lesson: these in turn. */
const FREE: readonly (readonly (readonly [number, number])[])[] = [
  [[ARCH.swarmer, 4], [ARCH.caster, 1]],
  [[ARCH.brute, 1], [ARCH.swarmer, 3]],
  [[ARCH.caster, 2], [ARCH.swarmer, 3]],
];
/** Through the gate once the well is dry, each lane in this order (beat 7); how many: handsShare. */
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
  pause: 1.5,
  /** After the lesson the next group comes once this many of the last are left standing, after `freePause`: no lulls. */
  overlap: 1, freePause: 0.5,
  spawnEvery: 0.5,
  /**
   * On foot, with one rune: the enemies one wizard faces first, those still about as the well ran dry included, how many
   * more each friend brings, and the fewest that come out of the trees for each wizard, and one more, however many are about. As many
   * come once more, when `last` of the first are left.
   */
  hands: 7, friend: 5, fresh: 2,
  last: 2,
  /** u from the well the archers keep to on foot, so that the last of them can't back away across the whole map. */
  footStand: 15,
  /** s of empty field after the brute's own pause; the well's coughs in it, each [at s, for s, how far its flow drops]. */
  breath: 8.5, coughs: [[1.2, 0.8, 0.55], [4, 1, 0.75], [6.8, 1.5, 0.95]],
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
    return [x + 3.8 * dx / r, y + 3.8 * dy / r];
  }
  if (t < 0 && w.enc.state[1] === BSTEP.arrive) {
    const s = stakeOf(w, k);
    if (s) return [s[0] + across * 1.2, s[1] - BWAVES.stakeStand];
  }
  return [towersOf(w)[k][0] + across, siteOf(w.def).wallY - BWAVES.wallStand];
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
function spawnAt(w: World, k: number, arch: number, x: number, y: number, loop: number): void {
  // The opening has no campaign health bonus. Keep the final attackers within reach of hand casts.
  const hpMult = siteOf(w.def).lotus ? (arch === ARCH.brute ? 0.36 : arch === ARCH.caster ? 0.52 : 0.65) : 1 + 0.3 * loop;
  const i = spawnEnemy(w, arch, x, y, { hpMult, face: 0.25 });
  if (i >= 0) w.battery!.lane[i] = k;
}

/** The j-th of slot k's group, out of its gap in a loose knot; once the well is dry they come for the wizards, not a lane. */
function spawnFromGap(w: World, k: number, arch: number, j: number, lap: number): void {
  const e = w.enc;
  spawnAt(w, w.enc.state[1] === BSTEP.hands ? -1 : k, arch, e.px[k] + ((j % 3) - 1) * BWAVES.spread, e.py[k] - (j % 2) * 0.8, lap);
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
  const e = w.enc, d = w.battery!, towers = towersOf(w), gaps = siteOf(w.def).gaps, dry = w.enc.state[1] >= BSTEP.dry;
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


/**
 * Beat 5: the well's flow falls, and once it's out the well runs dry when no defence has a whole rune left (or after
 * WELL.grace, so holding a rune back doesn't stall it).
 */
function failWell(w: World): void {
  const d = w.battery!, s = w.seats;
  d.flow[0] = Math.max(0, d.flow[0] - 1 / T(WELL.fail));
  if (d.flow[0] > 0) return;
  d.wellT[0]++;
  let held = false;
  for (let i = 0; i < MAX_SEATS; i++) if (d.drive[i] >= 0 && s.runes[i * N_EL + EL.fire - 1] >= 1) held = true;
  if (held && d.wellT[0] < T(WELL.grace)) return;
  runDry(w);
}

/** The breath's tick (`left` ticks of it to go): the well's flow drops out for a moment and comes back, three times, worse each time. */
function cough(w: World): void {
  const d = w.battery!, t = T(BWAVES.breath) - w.enc.state[2], well = siteOf(w.def).well;
  d.flow[0] = 1;
  if (w.enc.state[2] <= 0) return; // the first tick: its timer isn't set yet
  for (const [at, long, deep] of BWAVES.coughs) {
    const k = (t - T(at)) / T(long);
    if (k < 0 || k >= 1) continue;
    d.flow[0] = 1 - deep * (k < 0.15 ? k / 0.15 : (1 - k) / 0.85);
    if (t === T(at) && well) w.events.push({ tick: w.clock[0], kind: 'note', who: -1, x: well[0], y: well[1], amount: deep, ev: EV.wellCough });
  }
}

/** Beat 6: everyone at a defence is put back where they stepped up, and the well goes dark (the gate's fire gutters: below). */
function runDry(w: World): void {
  const d = w.battery!, tick = w.clock[0];
  goStep(w, LESSON, BSTEP.dry); d.wellT[1] = 1;
  w.enc.left.fill(0); // what was still to come out of the trees stays there
  for (let i = 0; i < MAX_SEATS; i++) if (d.drive[i] >= 0) stepAway(w, i);
  const well = siteOf(w.def).well;
  if (well) w.events.push({ tick, kind: 'burst', who: -1, x: well[0], y: well[1], amount: 1, look: EL.fire, ev: EV.wellDry, text: 'dry' });
  if (well && siteOf(w.def).lotus) w.events.push({ tick, kind: 'note', who: -1, x: well[0], y: well[1], amount: 2, ev: EV.horn });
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

/** The infusion: a Fire pool of your own lights, full (world.ts infused), and the enemies left stop battering walls and come for you. */
function infuse(w: World): void {
  const d = w.battery!, s = w.seats, b = w.bodies;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!s.active[i]) continue;
    s.runes[i * N_EL + EL.fire - 1] = WELL.own;
    w.events.push({ tick: w.clock[0], kind: 'burst', who: i, x: b.x[i], y: b.y[i], amount: 1, look: EL.fire, ev: EV.infuse, text: 'infuse' });
  }
  d.lane.fill(-1);
  unlock(w, EL.fire, WELL.own); // the party keeps it: Fire is yours from here on, in every area after this one
  goStep(w, LESSON, BSTEP.hands); // its group sets out as the ones already about turn on you
}

/** How far (u) seat i stands from the well's middle while it waits to be mended (the fight over, the seat up); else Infinity. */
export function wellAway(w: World, i: number): number {
  if (!w.battery || w.enc.state[1] !== BSTEP.after || !alive(w, i)) return Infinity;
  const well = siteOf(w.def).well;
  return well ? len(well[0] - w.bodies.x[i], well[1] - w.bodies.y[i]) : Infinity;
}

/** What the well's crystal shows, for the view: `k` runs 0..1 through a state, and is 0 where nothing runs. */
export interface CrystalState { is: 'healthy' | 'failing' | 'burst' | 'dead' | 'relit'; k: number }
/** How badly the crystal is failing before anyone takes a defence: the lotuses already stutter with it. */
const FAILING_FROM = 0.33;
/**
 * The crystal's state, from the world's state alone. It is failing from the start, worse as the flow falls; the burst runs
 * for WELL.burst from the tick it runs dry; relit runs for WELL.relit from the mending, then stays at 1. A well with no
 * battery in play is healthy.
 */
export function crystalState(w: World): CrystalState {
  const d = w.battery;
  if (!d || !siteOf(w.def).well) return { is: 'healthy', k: 0 };
  if (d.wellT[2] > 0) return { is: 'relit', k: Math.min(1, d.wellT[2] / T(WELL.relit)) };
  if (d.wellT[1] > T(WELL.burst)) return { is: 'dead', k: 0 };
  if (d.wellT[1] > 0) return { is: 'burst', k: d.wellT[1] / T(WELL.burst) };
  return { is: 'failing', k: FAILING_FROM + (1 - FAILING_FROM) * (1 - d.flow[0]) };
}

/** Can seat i mend the well now: standing within WELL.repairReach of it? */
export const wellNear = (w: World, i: number): boolean => wellAway(w, i) < WELL.repairReach;

/** The Use button, on the press edge, at the well once the fight is over: the repair begins (any one wizard's press does it for all). */
export function repairPress(w: World, inputs: readonly PlayerInput[]): void {
  const s = w.seats;
  for (let i = 0; i < MAX_SEATS; i++) {
    const inp = inputs[i];
    if (!inp || !s.active[i] || !(inp.buttons & ~s.prevButtons[i] & BTN.use)) continue;
    const away = wellAway(w, i), well = siteOf(w.def).well;
    if (away < WELL.repairReach) { w.enc.state[1] = BSTEP.repair; w.battery!.wellT[2] = 1; return; }
    if (away < WELL.repairSee) w.events.push({ tick: w.clock[0], kind: 'note', who: i, x: well![0], y: well![1], ev: EV.wellCall });
  }
}

/** Is anyone at a defence? */
const driven = (w: World): boolean => w.battery!.drive.some((k) => k >= 0);
/** Before the well is dry nothing comes while nobody is at a defence. */
const nobodyAtADefence = (w: World): boolean => !driven(w);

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

/** The well's clockwork, ahead of the runner each tick: the repair's fade, the gate guttering, the well failing, the infusion. */
function wellClock(w: World): boolean {
  const d = w.battery!, st = w.enc.state;
  if (d.wellT[2] > 0) { if (++d.wellT[2] === T(WELL.relit)) { d.flow[0] = 1; d.spent.fill(0); } tickGlass(w); return true; }
  if (d.wellT[1] > 0) { d.wellT[1]++; if (d.wellT[1] === T(WELL.gutter)) gutterGate(w); }
  if (st[1] === BSTEP.free) failWell(w);
  if (st[1] === BSTEP.dry) { if (d.wellT[1] > T(WELL.surge)) infuse(w); return true; }
  return false;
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
 * go back to just before their group: it comes once someone takes a defence again. The well keeps failing meanwhile.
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
  const d = w.battery!, out = d.outT;
  tickSink(w);
  if (w.enc.state[1] >= BSTEP.after) {
    for (let i = 0; i < MAX_SEATS; i++) if (d.lain[i] >= T(BWAVES.restUp)) getUp(w, i, BWAVES.wonHp);
    if (!w.bodies.downed.some((x) => x)) forgetFalls(w);
  }
  out[0] = allDown(w) ? out[0] + 1 : 0;
  if (out[0] < T(BWAVES.restartAfter)) return;
  out[0] = 0;
  restart(w);
}

/**
 * The lesson as a script (encounter.ts), its steps in BSTEP's order (the client's battery-text.ts shows each step's
 * prompt by number). A step won gets the downed up (raiseDowned). FREE leaves through the well failing (failWell), DRY through the infusion (infuse); AFTER waits
 * for the press at the well (repairPress).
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
    { id: 'breath', enter: raiseDowned, wait: () => BWAVES.breath, tick: cough },
    { id: 'free', enter: (w) => { raiseDowned(w); w.battery!.flow[0] = 1; }, groups: FREE, cycle: 'loop', hold: nobodyAtADefence, overlap: BWAVES.overlap, pause: BWAVES.freePause },
    { id: 'dry', end: true },
    { id: 'hands', enter: (w) => { raiseDowned(w); sendRaiders(w); }, groups: HANDS, cycle: 'list', overlap: BWAVES.last, pause: BWAVES.freePause },
    { id: 'after', enter: raiseDowned, end: true },
    { id: 'repair', end: true },
  ],
};

/**
 * Where the battery can be started from (the chapter jump, saves). The well failing: past the lesson, into the free
 * fights with the well nearly out, so beats 5 to 7 come in about 11 s. The repair: the well just dry and the fight
 * over, with a Fire rune of your own; Use at the well is next.
 */
export const BATTERY_CHECKPOINTS: readonly Checkpoint[] = [
  { id: 'start', name: 'Arriving at the wall', apply: () => {} },
  {
    id: 'well-failing', name: 'The well failing',
    apply: (w) => { const st = w.enc.state; st[0] = 1; st[1] = BSTEP.free; st[2] = 0; st[3] = 0; w.battery!.flow[0] = 0.15; },
  },
  {
    id: 'repair', name: 'The repair',
    apply: (w) => {
      const st = w.enc.state; st[0] = 1; st[1] = BSTEP.after; st[2] = 0; st[3] = 0;
      w.battery!.flow[0] = 0; w.battery!.wellT[1] = T(WELL.gutter) - 1; // the gate's fire goes out on the next tick
      for (let i = 0; i < MAX_SEATS; i++) w.seats.runes[i * N_EL + EL.fire - 1] = WELL.own;
      unlock(w, EL.fire, WELL.own); // past the infusion
      sendRaiders(w, true); guardThere(w);
    },
  },
];

/** The last checkpoint the battery has passed. */
export function batteryReached(w: World): string {
  const s = w.enc.state[1];
  return s >= BSTEP.after ? 'repair' : s >= BSTEP.breath ? 'well-failing' : 'start';
}

export function tickBatteryWaves(w: World): void {
  tickDowned(w);
  if (w.enc.state[1] >= BSTEP.hands) tickRaiders(w);
  runScript(w, LESSON);
  tickGuard(w, w.enc.state[1] === BSTEP.hands, w.enc.state[1] > BSTEP.hands);
}

/** On foot an archer keeps its distance as anywhere, but stays round the well; undefined while that needs no help. */
export function footStandoff(w: World, i: number, t: number): [number, number] | undefined {
  const well = siteOf(w.def).well, b = w.bodies;
  if (!well || w.enc.state[1] !== BSTEP.hands || !inFight(w, i)) return undefined;
  const ax = b.x[i] - b.x[t], ay = b.y[i] - b.y[t], al = len(ax, ay) || 1, off = ARCHETYPES[b.arch[i]].bolt!.keepAway;
  const x = b.x[t] + (ax / al) * off - well[0], y = b.y[t] + (ay / al) * off - well[1], d = len(x, y);
  return d > BWAVES.footStand ? [well[0] + (x / d) * BWAVES.footStand, well[1] + (y / d) * BWAVES.footStand] : undefined;
}

/** Where a battery archer stands: off its target, on the line it came in on, past the flamethrower's reach. */
export function batteryStandoff(w: World, i: number, t: number): [number, number] {
  const b = w.bodies, ax = b.x[i] - b.x[t], ay = b.y[i] - b.y[t], al = len(ax, ay) || 1;
  return [b.x[t] + (ax / al) * BWAVES.archerStandoff, b.y[t] + (ay / al) * BWAVES.archerStandoff];
}

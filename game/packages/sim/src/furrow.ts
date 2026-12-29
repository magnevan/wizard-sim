/**
 * The test room for the ox who follows a bell (ox.ts; ?room=furrow): a farm road of about 120 m with two bends, a place as wide as a
 * gate, a log fence with a gap only a wizard fits through, and a yard with a barn, where the yoke is fought (furrow-yard.ts) and a
 * hook waits for the bell. Goblins stand along the road until somebody comes near. Once the ox sleeps at his door the room is over,
 * and a moment later it starts afresh.
 *
 * enc.state: [0] 1 while the yoke is fought: whoever falls then stays down (sink.ts); on the road they get straight up, without the
 * bell. [1] the phase, [2] ticks in it, [3] a bit for each group of goblins that has woken. why: design/2026-12-29-lead-the-ox-by-his-bell
 */
import { ARCH } from './archetypes';
import { THING, layThing, moveThing, thingOf, withCarry } from './carry';
import { canAct } from './cast';
import { T } from './config';
import { elementName } from './elements';
import { withEnemyMagic } from './enemy-magic';
import { byYokeHook, hangBell, resetYoke, startYoke, withYoke, yokeNow, yokeOn, YOKE_PHASE, type YokeSite } from './furrow-yard';
import { len } from './geom';
import { BTN, type PlayerInput } from './input';
import type { Mode } from './mode';
import { newMoment } from './moment';
import { breakLogs, layOx, oxNow, withOx } from './ox';
import { getUp } from './rally';
import { markerOf } from './room';
import { ROUTE } from './route';
import { tickSink } from './sink';
import { spawnEnemy } from './spawn';
import { atan2Turns } from './trig';
import { KIND, MAX_SEATS, alive, fullRunes, newSinks, type World } from './world';

export const FURROW = {
  /** s that he sleeps until the room starts over. */
  over: 12,
  /** R while the yoke is fought: runes per second, as on the road and in the barrow (BARROW.regen). */
  regen: 0.5,
  /** u at which a group of goblins notices a wizard or the ox. */
  wakes: 15,
} as const;
export const FURROW_PHASE = { start: 0, leads: 1, home: 2 } as const;
/** Who waits at the markers `wait-<group>-<n>`. */
const GROUPS: readonly (readonly number[])[] = [
  [ARCH.swarmer, ARCH.swarmer, ARCH.swarmer, ARCH.swarmer],
  [ARCH.swarmer, ARCH.swarmer, ARCH.caster, ARCH.swarmer, ARCH.shieldbearer],
  [ARCH.swarmer, ARCH.caster, ARCH.swarmer, ARCH.caster, ARCH.brute],
];
const E = { phase: 1, t: 2, woke: 3 } as const;

export const furrowPhase = (w: World): number => w.enc.state[E.phase];
/** Ticks since that phase began. */
export const furrowT = (w: World): number => w.enc.state[E.t];
/** The hook by the barn door. */
export const hookAt = (w: World): { x: number; y: number } => markerOf(w.def, 'hook-0')!;
/** The yard, where the yoke is fought: the scene's own markers. */
let site: { readonly def: unknown; readonly at: YokeSite } | null = null;
export function furrowSite(w: World): YokeSite {
  if (site?.def !== w.def) {
    const m = (id: string): { x: number; y: number } => markerOf(w.def, id)!, hook = m('hook-0'), door = m('door-0');
    site = { def: w.def, at: { mid: m('yard-0'), r: 20, hook, door, held: { x: door.x, y: door.y + 11 }, ways: [0, 1].map((k) => ({ from: m(`from-${k}`), to: m(`to-${k}`) })), turid: m('turid-0') } };
  }
  return site.at;
}
/** Could seat i hang up the bell from where they stand? */
export const byHook = (w: World, i: number): boolean => byYokeHook(w, furrowSite(w), i);

/** Everything as it stands with the party at marker `at`, the ox `behind` them along the road. */
function start(w: World, at?: { x: number; y: number }, ox?: { x: number; y: number }): void {
  const b = w.bodies, e = w.enc.state;
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) b.kind[i] = KIND.none;
  e[E.phase] = FURROW_PHASE.start; e[E.t] = 0; e[E.woke] = 0;
  const from = ox ?? markerOf(w.def, 'ox-0')!, bell = at ?? markerOf(w.def, 'bell-0')!;
  if (w.yoke) resetYoke(w);
  layOx(w, from.x, from.y, atan2Turns(bell.y - from.y, bell.x - from.x));
  const lies = thingOf(w, THING.bell);
  if (lies) moveThing(w, lies.k, bell.x, bell.y); else layThing(w, THING.bell, bell.x, bell.y);
  GROUPS.forEach((who, g) => who.forEach((arch, n) => { const m = markerOf(w.def, `wait-${g}-${n}`)!; spawnEnemy(w, arch, m.x, m.y, { face: 0.5 }); }));
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) {
    b.x[i] = at ? at.x - 1.5 : w.starts[i][0]; b.y[i] = at ? at.y + (i - 1.5) * 1.2 : w.starts[i][1];
  }
}

/** The group body i waits with and its place there, or undefined. (It is known by where it stands: nobody asleep has moved.) */
function waitsAt(w: World, i: number): [number, number, number, number] | undefined {
  const b = w.bodies;
  for (let g = 0; g < GROUPS.length; g++) {
    if (w.enc.state[E.woke] & (1 << g)) continue;
    for (let n = 0; n < GROUPS[g].length; n++) { const m = markerOf(w.def, `wait-${g}-${n}`)!; if (b.arch[i] === GROUPS[g][n] && len(b.x[i] - m.x, b.y[i] - m.y) < 1) return [m.x, m.y, 1, 0.5]; }
  }
  return undefined;
}

function tickFurrow(w: World): void {
  const e = w.enc.state, b = w.bodies;
  e[E.t]++;
  const phase = yokeNow(w)?.phase ?? YOKE_PHASE.waits;
  e[0] = yokeOn(w) ? 1 : 0;
  if (e[0]) tickSink(w); else if (phase >= YOKE_PHASE.home) for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i] && b.downed[i]) getUp(w, i, 1);
  if (phase === YOKE_PHASE.sleeps && e[E.phase] !== FURROW_PHASE.home) { e[E.phase] = FURROW_PHASE.home; e[E.t] = 0; }
  if (e[E.phase] === FURROW_PHASE.home) { if (e[E.t] > T(FURROW.over)) start(w); return; }
  const bell = thingOf(w, THING.bell);
  if (e[E.phase] === FURROW_PHASE.start && bell && bell.by >= 0) { e[E.phase] = FURROW_PHASE.leads; e[E.t] = 0; }
  GROUPS.forEach((who, g) => {
    if (e[E.woke] & (1 << g)) return;
    const m = markerOf(w.def, `wait-${g}-0`)!, ox = oxNow(w);
    let near = !!ox && len(ox.chest[0] - m.x, ox.chest[1] - m.y) < FURROW.wakes;
    for (let s = 0; s < MAX_SEATS; s++) near ||= !!w.seats.active[s] && len(b.x[s] - m.x, b.y[s] - m.y) < FURROW.wakes;
    // (or hurt from afar)
    for (let i = MAX_SEATS; i < b.kind.length && !near; i++) near = b.kind[i] === KIND.enemy && b.hp[i] < b.maxHp[i] && who.includes(b.arch[i]) && len(b.x[i] - m.x, b.y[i] - m.y) < 10;
    if (near) e[E.woke] |= 1 << g;
  });
}

/** The use key by the hook, with the bell in hand. */
function hang(w: World, inputs: readonly PlayerInput[]): number {
  let used = 0;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!inputs[i] || !w.seats.active[i] || !(inputs[i].buttons & ~w.seats.prevButtons[i] & BTN.use) || !canAct(w, i) || !byHook(w, i)) continue;
    hangBell(w, furrowSite(w), i);
    used |= 1 << i;
  }
  return used;
}

/** Is nobody left of the goblins who waited in the yard? */
function yardClear(w: World): boolean {
  const b = w.bodies, s = furrowSite(w);
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && alive(w, i) && len(b.x[i] - s.mid.x, b.y[i] - s.mid.y) < s.r + 4) return false;
  return true;
}
/** The yoke's round `round`, with the ox and the party in the yard and nobody else about. */
function startRound(w: World, round: number): void {
  const s = furrowSite(w), b = w.bodies;
  start(w, { x: s.mid.x - 9, y: s.mid.y + 2 }, s.mid);
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) b.kind[i] = KIND.none;
  w.enc.state[E.phase] = FURROW_PHASE.leads; w.enc.state[E.woke] = (1 << GROUPS.length) - 1;
  breakLogs(w);
  startYoke(w, s, round);
}

const near = (w: World, id: string, dx = 0): { x: number; y: number } => { const m = markerOf(w.def, id)!; return { x: m.x + dx, y: m.y }; };
export const FURROW_MODE: Mode = withEnemyMagic(withCarry(withOx(withYoke({
  id: 'furrow',
  shaping: true,
  hunts: true,
  state: (w) => { w.wilds = newSinks(); w.moment = newMoment(MAX_SEATS); },
  setup: (w) => start(w),
  director: tickFurrow,
  // (the road's runes and their pace while the yoke is fought, whole ones on the way there)
  runeMax: (w, _i, id) => (w.yoke && yokeOn(w) ? ROUTE[elementName(id) as keyof typeof ROUTE] : fullRunes(id)),
  regen: (w) => (w.yoke && yokeOn(w) ? FURROW.regen : undefined),
  pools: (w) => [w.wilds!, w.moment!],
  enemies: { restAt: waitsAt },
  checkpoints: [
    { id: 'start', name: 'The road', apply: () => {} },
    { id: 'gate', name: 'The narrow place', apply: (w) => start(w, near(w, 'way-2'), near(w, 'way-2', -9)) },
    { id: 'yard', name: 'The log fence and the yard', apply: (w) => start(w, near(w, 'way-3', 3), near(w, 'way-3', -5)) },
    { id: 'yoke', name: 'The yoke: pull him loose', apply: (w) => startRound(w, 0) },
    { id: 'yoke-2', name: 'The yoke: keep him walking', apply: (w) => startRound(w, 1) },
    { id: 'yoke-3', name: 'The yoke: hang up the bell', apply: (w) => startRound(w, 2) },
  ],
}, furrowSite, yardClear)), hang));

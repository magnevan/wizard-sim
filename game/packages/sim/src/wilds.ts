/**
 * A goblin camp from a generated land (tools/wilds/camp-scene.mjs, ?room=wilds), a trial. Everybody is busy with something
 * until they notice you: four cut wood by the road with an archer on watch, two walk the palisade, the rest sit by the fire.
 * A group notices together, when a wizard comes near one of them or one is hurt; the guards' shout wakes the camp a little
 * later, so beating them fast keeps it quiet. The fallen stay down until a friend heals them (sink.ts). With everybody down the
 * party gets up a way back, and the goblins still alive go back to what they were doing.
 */
import { ARCH } from './archetypes';
import { T } from './config';
import { withEnemyMagic } from './enemy-magic';
import type { Mode, Post } from './mode';
import { markerOf } from './room';
import { getUp } from './rally';
import { allDown, forgetFalls, tickSink } from './sink';
import { spawnEnemy } from './spawn';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { alive, concMax, KIND, MAX_SEATS, newSinks, runeMax, type World } from './world';
import { N_EL } from './elements';

export const WILDS = {
  /** u at which each group notices a wizard: hands busy cutting, eyes on the way, eyes on the fire. */
  sees: [8, 11, 8],
  /** s from the guards noticing to the whole camp up. */
  shout: 3,
  /** s with everybody down before they get up a way back. */
  again: 2.5,
  /** Share of their own pace the guards walk their round at, how far round the fence it goes (turns, either way), and s for the whole round. */
  round: { pace: 0.4, turns: 0.09, secs: 24 },
} as const;
/** The groups, as bits in enc.state[1] once they are up. enc.state[2] counts the shout, enc.state[3] how long everybody has been down. */
export const CREW = { cutters: 0, guards: 1, camp: 2 } as const;
type Crew = (typeof CREW)[keyof typeof CREW];

/** Who is here, in the order they are spawned: their marker, what they are, and their group. */
const ROSTER: readonly (readonly [at: string, arch: number, crew: Crew])[] = [
  ['cut-0', ARCH.swarmer, CREW.cutters], ['cut-1', ARCH.swarmer, CREW.cutters], ['cut-2', ARCH.swarmer, CREW.cutters], ['cut-3', ARCH.swarmer, CREW.cutters], ['watch', ARCH.caster, CREW.cutters],
  ['guard-0', ARCH.swarmer, CREW.guards], ['guard-1', ARCH.shieldbearer, CREW.guards],
  ['camp-0', ARCH.swarmer, CREW.camp], ['camp-1', ARCH.swarmer, CREW.camp], ['camp-2', ARCH.caster, CREW.camp], ['camp-3', ARCH.swarmer, CREW.camp], ['camp-4', ARCH.swarmer, CREW.camp], ['chief', ARCH.brute, CREW.camp], ['shaman', ARCH.shaman, CREW.camp],
];
/** For each friend beyond the first wizard, beside the marker. */
const MORE: typeof ROSTER = [['cut-1', ARCH.swarmer, CREW.cutters], ['camp-5', ARCH.swarmer, CREW.camp], ['camp-3', ARCH.shieldbearer, CREW.camp]];
const who = (i: number): (typeof ROSTER)[number] | undefined => { const n = i - MAX_SEATS; return n < ROSTER.length ? ROSTER[n] : MORE[(n - ROSTER.length) % MORE.length]; };
const up = (w: World, c: Crew): boolean => (w.enc.state[1] & (1 << c)) !== 0;

function spot(w: World, i: number): [number, number] {
  const n = i - MAX_SEATS, m = markerOf(w.def, who(i)![0])!, extra = n < ROSTER.length ? 0 : 1.5 * (1 + Math.floor((n - ROSTER.length) / MORE.length));
  return [m.x + extra, m.y];
}

function setup(w: World): void {
  w.wilds = newSinks();
  w.enc.state[0] = 1; // a fight is on: the downed stay down (sink.ts)
  let friends = -1;
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) friends++;
  const fire = markerOf(w.def, 'fire')!, all = ROSTER.length + Math.max(0, friends) * MORE.length;
  for (let n = 0; n < all; n++) {
    const i = MAX_SEATS + n, [x, y] = spot(w, i), [, arch, crew] = who(i)!;
    // cutters face their logs, guards look out, the rest look at the fire
    spawnEnemy(w, arch, x, y, { face: crew === CREW.cutters ? 0.25 : atan2Turns(fire.y - y, fire.x - x) + (crew === CREW.guards ? 0.5 : 0) });
  }
}

/** How many of a group are left. */
const left = (w: World, c: Crew): number => { let n = 0; for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy && alive(w, i) && who(i)?.[2] === c) n++; return n; };

/** Is body i one of the first lot, still at its place's work? */
const busy = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && i < MAX_SEATS + ROSTER.length + (MAX_SEATS - 1) * MORE.length && w.bodies.arch[i] === who(i)?.[1] && !up(w, who(i)![2]);

/** Everybody is down: the party gets up whole, on the road until the woodcutters are beaten and at the track's head after, and the goblins calm down. */
function again(w: World): void {
  const b = w.bodies, s = w.seats, cutters = left(w, CREW.cutters);
  w.enc.state[1] = w.enc.state[2] = w.enc.state[3] = 0;
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) { b.hp[i] = b.maxHp[i]; b.burn[i] = 0; }
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!s.active[i] || b.kind[i] !== KIND.wizard) continue;
    getUp(w, i, 1);
    [b.x[i], b.y[i]] = w.starts[i]; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0;
    for (let e = 1; e <= N_EL; e++) s.runes[i * N_EL + e - 1] = runeMax(w, i, e);
    s.conc[i] = concMax(w, i);
  }
  if (!cutters) toCamp(w);
  forgetFalls(w);
}

/** Has body i of the camp not noticed anybody yet? (No arrow at the screen's edge gives it away.) */
export const atWork = (w: World, i: number): boolean => w.mode.id === 'wilds' && busy(w, i);

function director(w: World): void {
  const st = w.enc.state, b = w.bodies;
  tickSink(w);
  if (allDown(w)) { if (++st[3] >= T(WILDS.again)) again(w); return; }
  st[3] = 0;
  // whoever was up is beaten: the fallen get up, and the next fall is a first one again
  if (st[1] && !([0, 1, 2] as const).some((c) => up(w, c) && left(w, c))) { for (let i = 0; i < MAX_SEATS; i++) if (b.downed[i]) getUp(w, i, 0.5); if (!st[2] || up(w, CREW.camp)) forgetFalls(w); }
  if (up(w, CREW.guards) && !up(w, CREW.camp) && ++st[2] >= T(WILDS.shout)) {
    // the shout only carries if one of them is still there to give it
    for (const i of [5, 6]) if (alive(w, MAX_SEATS + i)) st[1] |= 1 << CREW.camp;
  }
  for (let i = MAX_SEATS; i < b.kind.length; i++) {
    if (!busy(w, i)) continue;
    const crew = who(i)![2], sees = WILDS.sees[crew];
    let notice = b.hp[i] < b.maxHp[i];
    for (let s = 0; s < MAX_SEATS && !notice; s++) {
      if (!w.seats.active[s] || !alive(w, s)) continue;
      const dx = b.x[s] - b.x[i], dy = b.y[s] - b.y[i];
      notice = dx * dx + dy * dy < sees * sees;
    }
    if (notice) st[1] |= 1 << crew;
  }
}

/** Where a goblin that hasn't noticed anybody stands: at the fire, on watch, or somewhere on its round. */
function post(w: World, i: number): Post | undefined {
  if (!busy(w, i)) return undefined;
  const [at, , crew] = who(i)!, [x, y] = spot(w, i);
  if (crew === CREW.cutters && at !== 'watch') return undefined; // at its log (log)
  if (crew !== CREW.guards) return [x, y];
  // out along the fence and back, the two of them opposite ways
  const f = markerOf(w.def, 'fire')!, half = T(WILDS.round.secs / 2), t = (w.clock[0] % (2 * half)) / half, u = t < 1 ? t : 2 - t, a = (at === 'guard-0' ? -1 : 1) * u * WILDS.round.turns;
  const c = cosTurns(a), s = sinTurns(a), dx = x - f.x, dy = y - f.y;
  return [f.x + dx * c - dy * s, f.y + dx * s + dy * c];
}
/** Where a woodcutter keeps hitting its log. */
const log = (w: World, i: number): [number, number] | undefined => (busy(w, i) && who(i)![2] === CREW.cutters && who(i)![0] !== 'watch' ? spot(w, i) : undefined);

/** The party at the top of the goblins' own track down to the camp. */
function toCamp(w: World): void {
  const m = markerOf(w.def, 'camp-way');
  for (let i = 0; m && i < MAX_SEATS; i++) if (w.seats.active[i]) { w.bodies.x[i] = m.x - 6 - (i >> 1) * 1.6; w.bodies.y[i] = m.y + (i & 1 ? 0.9 : -0.9); }
}

export const WILDS_MODE: Mode = withEnemyMagic({
  id: 'wilds',
  shaping: true,
  navRoom: true,
  setup,
  director,
  pools: (w) => [w.wilds!],
  enemies: { holdAt: log, restAt: post },
  checkpoints: [{ id: 'start', name: 'The road past the woodcutters', apply: () => {} }, { id: 'camp', name: 'The track down to the camp', apply: toCamp }],
});

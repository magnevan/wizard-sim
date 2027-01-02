/**
 * The test room for "The oath" (?room=oath): a bridge that the levy hold with a row of doors, and beyond it King Sverre's hollow,
 * where he is fought in three rounds (oath-king.ts).
 *
 * enc.state[0] is always 1: whoever falls stays down (sink.ts). why: design/2026-12-29-doors-the-dead-carry
 */
import { ARCH } from './archetypes';
import { BODY, T } from './config';
import { FORM, clearForm, doorsLeft, doorsPush, doorsUp, dragged, dropForm, formNow, layForm, moveForm, tickDoors, withDoors } from './doors';
import { elementName } from './elements';
import { len } from './geom';
import type { Mode } from './mode';
import { newMoment } from './moment';
import { drumWaits, marches } from './oath-march';
import { OATH, OATH_PHASE, isKing, kingBlocks, kingShut, kingTakes, newOath, oathForgets, oathNow, oathOn, setOath, tickOath, type OathSite } from './oath-king';
import { getUp } from './rally';
import { markerOf } from './room';
import { ROUTE } from './route';
import { allDown, forgetFalls, tickSink } from './sink';
import { spawnEnemy } from './spawn';
import { atan2Turns } from './trig';
import { KIND, MAX_SEATS, newSinks, type World } from './world';

export const OATH_ROOM = {
  /** The row on the bridge: how many doors, u/s, and u from it that it sets out for whoever comes. */
  row: 5, pace: 1.3, sees: 26,
  /** s with somebody at its back until it breaks up and they fight with what they have. */
  breaks: 1.2,
  /** More levy from behind: s after the row has set out, s between two lots, how many lots, and how many for one wizard (one more for each other). */
  behind: { first: 4, every: 12, lots: 2, one: 3 },
  /** The share of their health that the fallen get up with after the row, as in the barrow (BARROW.risen). */
  risen: 0.5,
  /** R: runes per second, as on the road and in the barrow (BARROW.regen). */
  regen: 0.5,
} as const;
export const ROW_PHASE = { waits: 0, walks: 1, over: 2 } as const;
/** w.oath.row slots. */
const R = { phase: 0, t: 1, back: 2, lots: 3, down: 4 } as const;
export const rowPhase = (w: World): number => w.oath!.row[R.phase];

/** The hollow: the scene's own markers, its floor's edge as wide as the scene's circle. */
let site: { readonly def: unknown; readonly at: OathSite } | null = null;
export function oathSite(w: World): OathSite {
  if (site?.def !== w.def) {
    const m = (id: string): { x: number; y: number } => markerOf(w.def, id)!, mid = m('hollow-0'), rim = m('rim-0');
    site = { def: w.def, at: { mid, r: len(rim.x - mid.x, rim.y - mid.y), barrow: m('barrow-0'), out: m('out-0'), graves: m('graves-0') } };
  }
  return site.at;
}

const up = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard && !w.bodies.downed[s];
/** The room as it stands with the party before the bridge, or at `at` with the bridge behind them. */
function start(w: World, knights = 2, at?: { x: number; y: number }, round = 1): void {
  const b = w.bodies, row = w.oath!.row;
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) b.kind[i] = KIND.none;
  row.fill(0); w.enc.state[0] = 1; forgetFalls(w);
  clearForm(w, FORM.row);
  setOath(w, oathSite(w), knights, true, round);
  if (at) row[R.phase] = ROW_PHASE.over; else layRow(w);
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) {
    if (b.downed[s]) getUp(w, s, 1);
    b.x[s] = at ? at.x + (s - 1.5) * 1.6 : w.starts[s][0]; b.y[s] = at ? at.y : w.starts[s][1]; b.face[s] = 0.75;
  }
}
/** A fight is over: whoever fell in it is on their feet. */
function riseAll(w: World): void { for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && w.bodies.downed[s]) getUp(w, s, OATH_ROOM.risen); forgetFalls(w); }
function layRow(w: World): void {
  const from = markerOf(w.def, 'row-0')!, end = markerOf(w.def, 'row-1')!;
  layForm(w, FORM.row, OATH_ROOM.row, from.x, from.y, atan2Turns(end.y - from.y, end.x - from.x));
}

/** Is a wizard at the row's back? */
function atBack(w: World): boolean {
  const f = formNow(w, FORM.row), b = w.bodies;
  if (!f) return false;
  for (let s = 0; s < MAX_SEATS; s++) if (up(w, s) && b.y[s] < f.y - 0.2 && len(b.x[s] - f.x, b.y[s] - f.y) < 12) return true;
  return false;
}
function tickRow(w: World): void {
  const row = w.oath!.row, b = w.bodies, f = formNow(w, FORM.row), end = markerOf(w.def, 'row-1')!;
  if (row[R.phase] === ROW_PHASE.over || !f) return;
  row[R.t]++;
  if (row[R.phase] === ROW_PHASE.waits) {
    for (let s = 0; s < MAX_SEATS; s++) if (up(w, s) && len(b.x[s] - f.x, b.y[s] - f.y) < OATH_ROOM.sees) { row[R.phase] = ROW_PHASE.walks; row[R.t] = 0; }
    return;
  }
  const o = OATH_ROOM.behind, from = markerOf(w.def, 'behind-0')!;
  if (row[R.lots] < o.lots && row[R.t] >= T(o.first + row[R.lots] * o.every)) {
    row[R.lots]++;
    let n = o.one - 1;
    for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) n++;
    for (let k = 0; k < n; k++) spawnEnemy(w, ARCH.skeleton, from.x + (k - (n - 1) / 2) * 1.4, from.y + (k % 2), { face: 0.75 });
  }
  if (doorsUp(w, FORM.row)) {
    const d = end.y - f.y, u = Math.min(Math.abs(d), ((OATH_ROOM.pace * BODY.pace) / 60) * dragged(w, FORM.row));
    if (u > 1e-6) moveForm(w, FORM.row, f.x, f.y + (d > 0 ? u : -u), f.a);
    row[R.back] = atBack(w) ? row[R.back] + 1 : 0;
    if (row[R.back] > T(OATH_ROOM.breaks)) dropForm(w, FORM.row, OATH_ROOM.row);
  } else if (!doorsLeft(w, FORM.row)) { row[R.phase] = ROW_PHASE.over; row[R.t] = 0; riseAll(w); }
}

function tickRoom(w: World): void {
  tickSink(w);
  const now = oathNow(w)!, row = w.oath!.row, knights = now.allies.length - 1;
  if (now.phase === OATH_PHASE.waits) {
    tickRow(w);
    // (everybody down at the bridge: from the start again)
    row[R.down] = allDown(w) ? row[R.down] + 1 : 0;
    if (row[R.down] > T(OATH.down)) start(w, knights);
  }
  if (tickOath(w, oathSite(w))) { start(w, knights); return; }
  const { phase, dazed, shoves } = oathNow(w)!;
  if (phase !== OATH_PHASE.waits && rowPhase(w) !== ROW_PHASE.over) { clearForm(w, FORM.row, true); row[R.phase] = ROW_PHASE.over; }
  tickDoors(w, (f) => (f === FORM.ring ? (phase !== OATH_PHASE.walks && phase !== OATH_PHASE.through) || dazed || shoves > 0 : rowPhase(w) !== ROW_PHASE.walks));
}

const near = (w: World, dy: number): { x: number; y: number } => { const { mid } = oathSite(w); return { x: mid.x, y: mid.y + dy }; };
export const OATH_MODE: Mode = withDoors({
  id: 'oath',
  shaping: true,
  hunts: true,
  wades: true,
  state: (w) => { w.wilds = newSinks(); w.moment = newMoment(MAX_SEATS); w.oath = newOath(); },
  setup: (w) => start(w),
  director: tickRoom,
  late: doorsPush,
  runeMax: (_w, _i, id) => ROUTE[elementName(id) as keyof typeof ROUTE],
  regen: () => OATH_ROOM.regen,
  pools: (w) => [w.wilds!, w.moment!, w.oath!],
  unhurt: (w, i) => i >= MAX_SEATS && (kingShut(w, i) || drumWaits(w, i)),
  share: kingTakes,
  blocks: kingBlocks,
  planted: (w, i) => marches(w, i) && !(w.bodies.kx[i] || w.bodies.ky[i]),
  enemies: { restAt: (w, i) => (marches(w, i) ? [w.bodies.x[i], w.bodies.y[i]] : undefined) },
  passes: (w, i) => i < MAX_SEATS && w.bodies.downed[i] > 0 && oathOn(w), // (he steps over whoever lies there, and doesn't push them along before him)
  spares: (w, i) => isKing(w, i),
  onSpawn: oathForgets,
  checkpoints: [
    { id: 'start', name: 'The row on the bridge', apply: () => {} },
    { id: 'king', name: 'The king, two knights', apply: (w) => start(w, 2, near(w, 4)) },
    { id: 'king-5', name: 'The king, all five knights', apply: (w) => start(w, 5, near(w, 4)) },
    { id: 'king-2', name: 'His army marches', apply: (w) => start(w, 2, near(w, 4), 2) },
    { id: 'king-3', name: 'He tears off his door', apply: (w) => start(w, 2, near(w, 4), 3) },
  ],
}, (w, _i, k) => k < OATH_ROOM.row && atBack(w));

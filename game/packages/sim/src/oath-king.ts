/**
 * The last fight of "The oath", its first round: King Sverre walks for the way out of his hollow inside a ring of doors (doors.ts).
 *
 * - The ring walks straight for the way out and turns slowly as it goes, so that the gaps between its doors come round. It never leaves
 *   the hollow's floor, which is what keeps it off the rock. He goes about in it and fights from there (oath-sword.ts).
 * - What a wizard casts from outside hurts him a little if it finds a gap, more from inside the ring, and wholly once it is broken.
 * - At the way out Yrsa and the knights the party has won shove it back, and it walks again. Each shove costs one of them their breath,
 *   Yrsa last: they kneel for a while, or until the ring is broken. A ward on her takes a shove for them, out of its caster's
 *   Concentration, and Haste has her up again before he is back; he digs in against either, so that it can't go on for ever. With nobody left to shove it he walks out, and the round starts over.
 * - With half its doors gone it breaks: he comes for the wizards himself, until new doors have come running out of the barrow.
 * - The round ends with a third of his health gone, and he can lose no more in it. Walked away from, or with everybody down, it
 *   starts over with new doors, and his wounds stay.
 *
 * Rounds 2 and 3 aren't built. The place is an OathSite, so the fight stands wherever a story puts a hollow with one way out.
 * why: design/2026-12-29-doors-the-dead-carry
 */
import { ARCH, ARCHETYPES } from './archetypes';
import { aurasOn, isHaste } from './auras';
import { T } from './config';
import { DOOR_IS, FORM, carriesDoor, clearForm, doorsLeft, doorsNow, doorsUp, dropForm, formNow, layForm, insideRing, moveForm, dragged, ringR, ringEdge } from './doors';
import { EL } from './elements';
import type { FolkLine } from './folk';
import { len } from './geom';
import { MOMENTS, moment, momentNow } from './moment';
import { SWORD, kingDone, kingFights, kingShifts, kingStops, kingWaits, newSword, type Sword } from './oath-sword';
import { getUp } from './rally';
import { allDown, forgetFalls, here } from './sink';
import { spawnAlly, spawnEnemy } from './spawn';
import { atan2Turns } from './trig';
import { canPay, payWards, wardsOn } from './wards';
import { EV, KIND, MAX_SEATS, TERRAIN, WARD, type World } from './world';

export const OATH = {
  /** Doors by how many wizards there are. */
  doors: [6, 7, 8, 9] as readonly number[],
  /** × his health (ARCHETYPES) for one to four wizards. */
  party: [1, 1.6, 1.95, 2.3] as readonly number[],
  /** How many of the levy fight on without their doors each time it falls open, by wizards: those whose doors burnt are among them. */
  loose: [1, 2, 2, 3] as readonly number[],
  /** u/s the ring walks, and s it takes to turn once round. */
  walks: 1.6, round: 26,
  /** The share of a spell that he takes in his ring: cast from inside it, and from outside through a gap. */
  takes: { inside: 0.65, gap: 0.15 },
  /** u it keeps from the hollow's wall. */
  clear: 2.2,
  /** u further out from the barrow's stones that it forms up, so that nobody is shut in between. */
  steps: 2,
  /** s it lies broken: as long as new doors take from the barrow; s of them that he reels before he comes; u from its middle that he keeps while it is held or goes out for good, so that his sword is clear of the doors; u from the hollow's wall that he comes meanwhile, and s before they close that he is back. */
  open: 8.2, reels: 1.4, packed: 0.3, home: { rim: 2, early: 0.5 },
  /** At the way out: s they brace, s they shove, u they shove it (and more for each knight beside Yrsa), and s it stands dazed. */
  shove: { winds: 1, takes: 1.6, far: 7, each: 1.6, daze: 0.8 },
  /** s that a shove leaves one of them on one knee, unless the ring is broken first; and s he walks, × faster, once nobody holds him, before the round starts over, the first `parts` s of which they get out of his way. */
  kneels: 75,
  /** Points of a blow that a shove is to the wards on Yrsa; and with Haste on her, s after she has knelt that she goes on to her last s of kneeling. */
  warded: 50, hasted: { after: 1.2, last: 2.4 },
  /** He digs in for each shove that a ward or Haste has won, until the ring opens or the round starts over: it throws him `each` u less far (`least` at the least), and is `dearer` points more to the wards. */
  digs: { each: 1, least: 1, dearer: 10 },
  through: { takes: 5, faster: 1.5, parts: 1.6 },
  /** s until he is out of the barrow with his doors round him, u/s that Yrsa and the knights run, and the most of them. */
  forms: 3, runs: 7, knights: 5,
  /** The share of his health a round takes. */
  share: 1 / 3,
  /** u outside the hollow and s that nobody is in it, and s that everybody is down, for the round to start over; s after it is won until the room does. */
  leaves: 6, away: 6, down: 2.5, won: 9,
} as const;
export const OATH_PHASE = { waits: 0, forms: 1, walks: 2, open: 3, won: 4, through: 5 } as const;
export interface OathSite { readonly mid: { x: number; y: number }; /** u from there to the wall. */ readonly r: number; readonly barrow: { x: number; y: number }; readonly out: { x: number; y: number } }

const S = { phase: 0, t: 1, wind: 5, shove: 6, daze: 7, king: 8, knights: 9, line: 10, lineAt: 11, party: 12, away: 13, down: 14, opened: 15, shoves: 16, fellMask: 17, fellN: 18, fellAt: 19, allies: 20, said: 26, kneel: 36, spoke: 42, helped: 43, size: 44 } as const;
const A = { hp: 0, max: 1, fellX: 2, fellY: 3, fellA: 4, size: 5 } as const;
/** `state` and `at`: the slots above. `row`: the test room's own, for its bridge (oath.ts). */
export interface Oath extends Sword { state: Int32Array; at: Float64Array; row: Int32Array }
export const newOath = (): Oath => ({ state: new Int32Array(S.size), at: new Float64Array(A.size), row: new Int32Array(5), ...newSword() });

export const OATH_SAYS = [
  '', "Don't go in. He's coming out.", 'His doors are wood. Burn them, or knock them flat!', 'Now! There he is!', 'Back, my king. Back inside.', 'Three hundred years. You took your time.',
  "We can't hold him!", 'You swore to me first.', 'We did. Then we got to know you.', 'Not in there with him! Get out!',
] as const;
const SAYS = { out: 1, wood: 2, open: 3, back: 4, end: 5, through: 6, he: 7, she: 8, inside: 9 } as const;
/** The horn: s into it that she answers him, if everything stands still for it; and if nothing does, s for each of the two lines. */
const HORN = { at: 3, spoken: 3 } as const;
const STANDS = 4;

const by = (list: readonly number[], w: World): number => list[Math.max(0, Math.min(3, w.oath!.state[S.party] - 1))];
const stands = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard && !w.bodies.downed[s];
function say(w: World, line: number, again = false): void { const st = w.oath!.state; if (st[S.said + line] && !again) return; st[S.said + line] = 1; st[S.line] = line; st[S.lineAt] = w.clock[0]; }

export interface OathNow {
  phase: number; t: number; king: number; yrsa: number; allies: readonly number[]; hp: number; doors: number;
  /** They brace, or shove: 0 to 1, 0 when they don't. */ winds: number; shoves: number; dazed: boolean; opened: number; shoved: number;
  /** Which of `allies` are out of breath, and s that each has been down on one knee for it (-1: on their feet, or on the way back). */ kneels: readonly boolean[]; knelt: readonly number[];
}
export function oathNow(w: World): OathNow | null {
  const q = w.oath;
  if (!q) return null;
  const st = q.state, at6 = Array.from({ length: 6 }, (_, k) => k).filter((k) => st[S.allies + k]), allies = at6.map((k) => st[S.allies + k] - 1);
  return { phase: st[S.phase], t: st[S.t], king: st[S.king] - 1, yrsa: st[S.allies] - 1, allies, hp: q.at[A.max] ? q.at[A.hp] / q.at[A.max] : 1, doors: doorsUp(w, FORM.ring), winds: st[S.wind] / T(OATH.shove.winds), shoves: st[S.shove] / T(OATH.shove.takes), dazed: st[S.daze] > 0, opened: st[S.opened], shoved: st[S.shoves], kneels: at6.map((k) => st[S.kneel + k] > 0), knelt: at6.map((k) => (st[S.kneel + k] && st[S.kneel + k] <= T(OATH.kneels) && !(st[S.phase] === OATH_PHASE.through && st[S.t] < T(OATH.through.parts)) ? T(OATH.kneels) - st[S.kneel + k] : -60) / 60) };
}
/** The doors that came down as the ring last broke: its pose then, how many it had, which of them were wood still (as bits), and ticks since. */
export function fellNow(w: World): { x: number; y: number; a: number; n: number; mask: number; t: number } | null {
  const q = w.oath;
  if (!q?.state[S.fellN]) return null;
  return { x: q.at[A.fellX], y: q.at[A.fellY], a: q.at[A.fellA], n: q.state[S.fellN], mask: q.state[S.fellMask], t: w.clock[0] - q.state[S.fellAt] };
}
/** s since he raised his horn, or -1: while everything stands still for it, or in the midst of play where it can't (momentNow). */
export function hornNow(w: World): number {
  const st = w.oath?.state, on = moment(w);
  if (!st) return -1;
  return on?.name === 'horn' ? on.t : st[S.spoke] && st[S.t] < T(MOMENTS.horn.s) ? st[S.t] / 60 : -1;
}
/** What one of them says now. */
export function oathLine(w: World): FolkLine | undefined {
  const st = w.oath?.state;
  if (!st) return undefined;
  const on = moment(w);
  if (on?.name === 'horn') {
    const he = on.t < HORN.at, i = he ? st[S.king] - 1 : st[S.allies] - 1;
    return { key: he ? 'oath-horn' : 'oath-answer', who: he ? 'King Sverre' : 'Yrsa', text: OATH_SAYS[he ? SAYS.he : SAYS.she], body: i, at: [w.bodies.x[i], w.bodies.y[i]] };
  }
  if (!st[S.line] || w.clock[0] - st[S.lineAt] >= T(STANDS) || !st[S.allies]) return undefined;
  const he = st[S.line] === SAYS.he, i = (he ? st[S.king] : st[S.allies]) - 1;
  if (i < 0) return undefined;
  return { key: `oath-${st[S.line]}-${st[S.lineAt]}`, who: he ? 'King Sverre' : 'Yrsa', text: OATH_SAYS[st[S.line]], body: i, at: [w.bodies.x[i], w.bodies.y[i]] };
}
export const oathOn = (w: World): boolean => !!w.oath && w.oath.state[S.phase] !== OATH_PHASE.waits && w.oath.state[S.phase] !== OATH_PHASE.won;
const kingOpen = (w: World): boolean => w.oath!.state[S.phase] === OATH_PHASE.open;
/** Nothing hurts the king on his way out of the barrow, or once the round is won. */
export const kingShut = (w: World, i: number): boolean => { const p = w.oath?.state[S.phase]; return isKing(w, i) && p !== OATH_PHASE.open && p !== OATH_PHASE.walks && p !== OATH_PHASE.through; };
/** The share of what `src` does to him that body i takes, if it is the king in his ring. */
export const kingTakes = (w: World, i: number, src: number): number => (!isKing(w, i) || kingOpen(w) ? 1 : src >= 0 && src < MAX_SEATS && insideRing(w, src) ? OATH.takes.inside : OATH.takes.gap);
export const isKing = (w: World, i: number): boolean => !!w.oath && i >= MAX_SEATS && w.oath.state[S.king] === i + 1;
/** Body i's slot has somebody new in it. */
export function oathForgets(w: World, i: number): void { const st = w.oath?.state; if (!st) return; if (st[S.king] === i + 1) st[S.king] = 0; for (let k = 0; k < 6; k++) if (st[S.allies + k] === i + 1) st[S.allies + k] = 0; }

const ringN = (w: World): number => formNow(w, FORM.ring)?.n ?? by(OATH.doors, w);
/** u from the hollow's middle that the ring's own middle may be. */
const roams = (w: World, site: OathSite): number => site.r - ringEdge(ringN(w)) - OATH.clear;
const wayOut = (site: OathSite): readonly [number, number] => { const dx = site.out.x - site.mid.x, dy = site.out.y - site.mid.y, l = len(dx, dy); return [dx / l, dy / l]; };

// ---- the round ----

function to(w: World, phase: number): void { w.oath!.state[S.phase] = phase; w.oath!.state[S.t] = 0; }
/** Nothing has begun: Yrsa at his door, `knights` of them at the way out. `fresh`: his wounds are healed too. */
export function setOath(w: World, site: OathSite, knights: number, fresh: boolean): void {
  const { state: st, at } = w.oath!, b = w.bodies, [dx, dy] = wayOut(site);
  for (const i of [st[S.king] - 1, ...Array.from({ length: 6 }, (_, k) => st[S.allies + k] - 1)]) if (i >= MAX_SEATS) b.kind[i] = KIND.none;
  const share = !fresh && at[A.max] ? at[A.hp] / at[A.max] : 1;
  st.fill(0); clearForm(w, FORM.ring);
  kingDone(w);
  let party = 0, seats = 0;
  for (let s = 0; s < MAX_SEATS; s++) { if (here(w, s)) party++; if (w.seats.active[s]) seats++; }
  st[S.party] = Math.max(1, party || seats); st[S.knights] = Math.min(OATH.knights, knights);
  at.fill(0); at[A.max] = ARCHETYPES[ARCH.king].hp * by(OATH.party, w); at[A.hp] = at[A.max] * share;
  for (let k = 0; k <= st[S.knights]; k++) {
    const [x, y] = k ? post(w, site, k) : [site.barrow.x, site.barrow.y + 2.6], i = spawnAlly(w, k ? ARCH.oathKnight : ARCH.yrsa, x, y, { face: k ? atan2Turns(-dy, -dx) : 0.75 });
    st[S.allies + k] = i + 1;
  }
}
/** Where ally k (0: Yrsa) stands at the way out: she in the middle, the others to either side by turns, across the way. */
function post(w: World, site: OathSite, k: number): readonly [number, number] {
  const [dx, dy] = wayOut(site), off = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 1.9, u = roams(w, site) + ringEdge(ringN(w)) + 1;
  return [site.mid.x + dx * u - dy * off, site.mid.y + dy * u + dx * off];
}

function begins(w: World, site: OathSite): void {
  const { state: st } = w.oath!, n = by(OATH.doors, w), [dx, dy] = wayOut(site), u = site.r - ringEdge(n) - OATH.clear - OATH.steps;
  raise(w, 1); forgetFalls(w); // (nobody comes to him still lying on the bridge)
  to(w, OATH_PHASE.forms);
  layForm(w, FORM.ring, n, site.mid.x - dx * u, site.mid.y - dy * u, atan2Turns(dy, dx), site.barrow, T(OATH.forms));
  st[S.king] = spawnEnemy(w, ARCH.king, site.barrow.x, site.barrow.y, { hp: w.oath!.at[A.max], face: atan2Turns(dy, dx) }) + 1;
  kingWaits(w, atan2Turns(dy, dx));
  say(w, SAYS.out);
}

/** Half its doors are gone. */
const broken = (w: World): boolean => { const { n } = formNow(w, FORM.ring)!; return doorsLeft(w, FORM.ring) <= n - Math.ceil(n / 2); };
function fallsOpen(w: World, site: OathSite): void {
  const { state: st, at } = w.oath!, f = formNow(w, FORM.ring)!;
  let mask = 0;
  doorsNow(w).filter((d) => d.form === FORM.ring).forEach((d) => { if (d.is !== DOOR_IS.ash) mask |= 1 << (d.k - 5); });
  st[S.fellMask] = mask; st[S.fellN] = f.n; st[S.fellAt] = w.clock[0]; at[A.fellX] = f.x; at[A.fellY] = f.y; at[A.fellA] = f.a;
  let loose = 0; // (those whose doors burnt)
  for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.skeleton && carriesDoor(w, i) < 0) loose++;
  dropForm(w, FORM.ring, Math.max(0, by(OATH.loose, w) - loose));
  layForm(w, FORM.ring, f.n, f.x, f.y, f.a, site.barrow, T(OATH.open));
  kingStops(w, st[S.king] - 1, 0.5);
  st[S.wind] = st[S.shove] = st[S.daze] = 0; st[S.helped] = 0; st[S.opened]++; st.fill(0, S.kneel, S.kneel + 6);
  to(w, OATH_PHASE.open); say(w, SAYS.open);
  w.events.push({ tick: w.clock[0], kind: 'note', who: -1, x: f.x, y: f.y, ev: EV.ringOpens });
  w.events.push({ tick: w.clock[0], kind: 'burst', who: TERRAIN, x: f.x, y: f.y, amount: 2.6, look: EL.earth });
}

/** Knights who can shove, beside Yrsa. */
function stand(w: World): number { const st = w.oath!.state; let n = 0; for (let k = 1; k <= st[S.knights]; k++) if (!st[S.kneel + k]) n++; return n; }
/** Who of them kneels next: the outermost knight, and Yrsa last; -1 if nobody stands. */
function tires(w: World): number { const st = w.oath!.state; for (let k = st[S.knights]; k >= 0; k--) if (!st[S.kneel + k]) return k; return -1; }
/** The wards on Yrsa take a shove, so that nobody loses their breath for it: their casters pay between them. False with none on her, or if they can't pay it whole. */
function wardTakes(w: World): boolean {
  const i = w.oath!.state[S.allies] - 1, by = i < 0 ? [] : wardsOn(w, i, WARD.ward).map((k) => w.seats.wardBy[k]);
  const bill = { on: i, a: { points: 0, by }, held: OATH.warded + OATH.digs.dearer * w.oath!.state[S.helped], got: 0 };
  if (!by.length || !canPay(w, bill)) return false;
  payWards(w, [bill]); w.oath!.state[S.helped]++;
  w.bodies.lastHit[i] = w.clock[0]; // (it flashes, as at a blow)
  return true;
}
/** Haste on Yrsa cuts her kneeling short. */
function hastens(w: World): void {
  const st = w.oath!.state, i = st[S.allies] - 1, { after, last } = OATH.hasted;
  if (i >= 0 && st[S.kneel] > T(last) && st[S.kneel] <= T(OATH.kneels - after) && aurasOn(w, i).some((k) => isHaste(w, k))) { st[S.kneel] = T(last); st[S.helped]++; }
}
function walks(w: World, site: OathSite): void {
  const { state: st } = w.oath!, f = formNow(w, FORM.ring)!, [dx, dy] = wayOut(site), far = roams(w, site), o = OATH.shove;
  if (st[S.shove]) {
    // thrown back, slower towards the end; never into the rock
    const all = T(o.takes), left = all - st[S.shove] + 1, throws = Math.max(OATH.digs.least, o.far + o.each * stand(w) - OATH.digs.each * st[S.helped]), u = (throws * 2 * left) / (all * (all + 1));
    moveForm(w, FORM.ring, ...within(site, far, f.x - dx * u, f.y - dy * u), f.a, true);
    if (++st[S.shove] > all) { st[S.shove] = 0; st[S.daze] = T(o.daze); const k = wardTakes(w) ? -1 : tires(w); if (k >= 0) st[S.kneel + k] = T(OATH.kneels) + 1; } // (+ 1: until they are back in their place)
    return;
  }
  if (st[S.daze]) { st[S.daze]--; return; }
  if (st[S.wind]) {
    if (++st[S.wind] > T(o.winds)) { st[S.wind] = 0; st[S.shove] = 1; st[S.shoves]++; say(w, SAYS.back); w.events.push({ tick: w.clock[0], kind: 'note', who: -1, x: f.x + dx * ringEdge(f.n), y: f.y + dy * ringEdge(f.n), ev: EV.shoved }); }
    return;
  }
  const gx = site.mid.x + dx * far - f.x, gy = site.mid.y + dy * far - f.y, d = len(gx, gy), drag = dragged(w, FORM.ring);
  if (d < 0.1) { if (tires(w) >= 0) st[S.wind] = 1; else { to(w, OATH_PHASE.through); say(w, SAYS.through); } return; }
  const u = Math.min(d, (OATH.walks / 60) * drag), a = f.a + drag / T(OATH.round);
  moveForm(w, FORM.ring, f.x + (gx / d) * u, f.y + (gy / d) * u, a - Math.floor(a));
}
function within(site: OathSite, far: number, x: number, y: number): readonly [number, number] {
  const dx = x - site.mid.x, dy = y - site.mid.y, d = len(dx, dy);
  return d <= far ? [x, y] : [site.mid.x + (dx / d) * far, site.mid.y + (dy / d) * far];
}

/** Nobody holds him: out he walks, straight. True once he has got away. */
function walksOut(w: World, site: OathSite): boolean {
  const f = formNow(w, FORM.ring)!, [dx, dy] = wayOut(site), u = (OATH.walks / 60) * OATH.through.faster * dragged(w, FORM.ring);
  moveForm(w, FORM.ring, f.x + dx * u, f.y + dy * u, f.a);
  return w.oath!.state[S.t] > T(OATH.through.takes);
}

/** Yrsa and the knights go where they are wanted. */
function tickAllies(w: World, site: OathSite): void {
  const st = w.oath!.state, b = w.bodies, [dx, dy] = wayOut(site), f = formNow(w, FORM.ring), phase = st[S.phase];
  for (let k = 0; k <= st[S.knights]; k++) {
    const i = st[S.allies + k] - 1;
    if (i < 0) continue;
    b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0; b.burn[i] = b.frozen[i] = b.stun[i] = b.down[i] = 0;
    if (!k && phase === OATH_PHASE.waits) continue;
    let [x, y] = post(w, site, k), pace: number = OATH.runs;
    const down = st[S.kneel + k] > 0 && st[S.kneel + k] <= T(OATH.kneels);
    if (down && !st[S.wind] && !st[S.shove]) st[S.kneel + k]--; // (nobody gets up in the midst of a shove)
    if (down && phase !== OATH_PHASE.through) { b.face[i] = atan2Turns(-dy, -dx); continue; }
    if (f && phase === OATH_PHASE.through) {
      // they give way to either side of it
      const side = k % 2 ? 1 : -1, off = -(b.x[i] - f.x) * dy + (b.y[i] - f.y) * dx, room = ringEdge(f.n) + 0.6;
      if (Math.abs(off) >= room) continue;
      x = b.x[i] - dy * side * (room - off * side); y = b.y[i] + dx * side * (room - off * side); pace = 3.5;
    } else if (f && phase === OATH_PHASE.walks && !st[S.kneel + k]) {
      // as it comes up to them they set themselves against it, and in the shove they go with it
      const u = (x - f.x) * dx + (y - f.y) * dy - ringEdge(f.n) - b.r[i];
      if (st[S.wind] || st[S.shove]) { x -= dx * u; y -= dy * u; pace = st[S.shove] ? 60 : 3; } else pace = 3.5;
    }
    const ex = x - b.x[i], ey = y - b.y[i], d = len(ex, ey), u = Math.min(d, pace / 60), runs = d > 2.5 && !st[S.shove];
    if (d > 1e-6) { b.x[i] += (ex / d) * u; b.y[i] += (ey / d) * u; }
    if (st[S.kneel + k] > T(OATH.kneels) && d < 0.3) st[S.kneel + k]--;
    b.face[i] = runs ? atan2Turns(ey, ex) : atan2Turns(-dy, -dx);
  }
}

/** Once a tick. `knights`: how many come if it starts over. True on the tick the room should begin again. */
export function tickOath(w: World, site: OathSite): boolean {
  const { state: st, at } = w.oath!, b = w.bodies;
  st[S.t]++;
  hastens(w); tickAllies(w, site);
  let inside = false, up = false, played = false;
  for (let s = 0; s < MAX_SEATS; s++) played ||= here(w, s);
  // (whoever has left doesn't count, unless nobody is at the keys at all)
  for (let s = 0; s < MAX_SEATS; s++) if (stands(w, s) && (!played || here(w, s))) { up = true; if (len(b.x[s] - site.mid.x, b.y[s] - site.mid.y) < site.r + (st[S.phase] === OATH_PHASE.waits ? -1 : OATH.leaves)) inside = true; }
  if (st[S.phase] === OATH_PHASE.waits) { if (inside) begins(w, site); return false; }
  if (st[S.phase] === OATH_PHASE.won) {
    if (st[S.spoke] && st[S.t] === T(HORN.spoken)) say(w, SAYS.she);
    if (st[S.spoke] && st[S.t] === T(HORN.spoken * 2)) say(w, SAYS.end, true);
    return st[S.t] > T(OATH.won + (st[S.spoke] ? 2 * HORN.spoken : 0));
  }
  st[S.away] = inside || !up ? 0 : st[S.away] + 1; st[S.down] = allDown(w) || !up ? st[S.down] + 1 : 0;
  if (st[S.down] > T(OATH.down) || st[S.away] > T(OATH.away)) {
    if (st[S.away]) fetch(w);
    raise(w, 1); forgetFalls(w);
    setOath(w, site, st[S.knights], false);
    return false;
  }
  let king = st[S.king] - 1;
  if (king < 0) { king = spawnEnemy(w, ARCH.king, site.barrow.x, site.barrow.y, { hp: at[A.max] }); st[S.king] = king + 1; if (king < 0) return false; }
  const floor = at[A.max] * (1 - OATH.share);
  if (!kingShut(w, king)) at[A.hp] = Math.max(floor, Math.min(at[A.hp], b.hp[king]));
  if (st[S.phase] !== OATH_PHASE.forms && at[A.hp] <= floor + 1e-6) { won(w, king); return false; }
  if (st[S.phase] === OATH_PHASE.forms) { if (st[S.t] > T(OATH.forms)) { to(w, OATH_PHASE.walks); say(w, SAYS.wood); } }
  else if (st[S.phase] === OATH_PHASE.open) {
    if (st[S.t] > T(OATH.open)) to(w, OATH_PHASE.walks);
  } else if (st[S.phase] === OATH_PHASE.through) {
    if (broken(w)) fallsOpen(w, site);
    else if (walksOut(w, site)) { raise(w, 1); forgetFalls(w); setOath(w, site, st[S.knights], false); return false; }
  } else {
    if (broken(w)) fallsOpen(w, site); else walks(w, site);
  }
  b.vx[king] = b.vy[king] = b.kx[king] = b.ky[king] = 0; b.maxHp[king] = at[A.max]; b.hp[king] = at[A.hp];
  if (!kingOpen(w)) b.burn[king] = b.frozen[king] = b.stun[king] = b.down[king] = 0;
  const f = formNow(w, FORM.ring)!, phase = st[S.phase];
  if (phase === OATH_PHASE.forms) {
    // out of the barrow with his doors, into the middle of them
    const k = Math.min(1, st[S.t] / T(OATH.forms)), [dx, dy] = wayOut(site);
    b.x[king] = site.barrow.x + (f.x - site.barrow.x) * k; b.y[king] = site.barrow.y + (f.y - site.barrow.y) * k; b.face[king] = atan2Turns(dy, dx);
    return false;
  }
  // (out of his ring he goes to the hollow's very rim, and is back in good time for the new doors to close round him)
  const loose = phase === OATH_PHASE.open, far = roams(w, site), home = far + ringR(f.n) - SWORD.clear, back = (T(OATH.open) - st[S.t]) / 60 - OATH.home.early;
  kingFights(w, king, { loose, rests: st[S.shove] > 0 || st[S.daze] > 0 || (loose && st[S.t] < T(OATH.reels)), near: phase === OATH_PHASE.through || st[S.wind] > 0 ? OATH.packed : Infinity, calls: phase === OATH_PHASE.walks, mx: site.mid.x, my: site.mid.y, far: Math.max(home, Math.min(site.r - OATH.home.rim, home + SWORD.comes * back)) });
  if (loose) {
    // (the new doors make for wherever he has got to)
    const [x, y] = within(site, far, b.x[king], b.y[king]);
    moveForm(w, FORM.ring, x, y, f.a, true); kingShifts(w, x - f.x, y - f.y);
  } else for (let s = 0; s < MAX_SEATS; s++) if (insideRing(w, s)) say(w, SAYS.inside);
  return false;
}
/** Everybody up has walked off: whoever they left lying in the hollow gets up beside one of them, not alone with him. */
function fetch(w: World): void {
  const b = w.bodies;
  let to = -1;
  for (let s = 0; s < MAX_SEATS; s++) if (to < 0 && stands(w, s) && here(w, s)) to = s;
  for (let s = 0; s < MAX_SEATS; s++) if (to >= 0 && w.seats.active[s] && b.downed[s]) { b.x[s] = b.x[to] + (s - to) * 0.9; b.y[s] = b.y[to]; }
}
function raise(w: World, share: number): void { for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && w.bodies.downed[s]) getUp(w, s, share); }
/** A third of him gone: the round is won, and he blows his horn, with everything standing still for it if it can. */
function won(w: World, king: number): void {
  const st = w.oath!.state, b = w.bodies;
  b.hp[king] = w.oath!.at[A.hp];
  clearForm(w, FORM.ring); kingDone(w);
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.skeleton) b.hp[i] = 0;
  raise(w, 1); forgetFalls(w);
  to(w, OATH_PHASE.won);
  w.events.push({ tick: w.clock[0], kind: 'note', who: -1, x: b.x[king], y: b.y[king], ev: EV.kingHorn });
  if (momentNow(w, 'horn', st[S.allies] - 1, king)) { say(w, SAYS.end, true); st[S.lineAt] += T(1); }
  else { st[S.spoke] = 1; say(w, SAYS.he); } // (somebody is far off, or this match has seen it: he says it all the same)
}

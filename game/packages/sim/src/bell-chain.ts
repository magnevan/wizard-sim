/**
 * The old chain's links on their arches ("The supper bell", bell.ts), and the log hammers the goblins have hung beside them.
 *
 * Whoever stands beside a hammer for two seconds gives three slow knocks; goblins hammer fast. Stepping off, a shove, or anything that stops them ends it.
 * Spells never ring a link, but any of them strips one that is wrapped up: knocked on through its wrapping, it only thuds. A troll that hasn't
 * eaten comes to any knock, one that has only to the slow one (bell-troll.ts).
 */
import { ARCH } from './archetypes';
import { ARCHES, BELL, BELL_PHASE, GATE_ARCH, KNOCKERS, LINK, S, SAYS, SPOT, by, note, say, stands, type BellSite } from './bell';
import { trollHears } from './bell-troll';
import { canAct } from './cast';
import { T } from './config';
import { len } from './geom';
import { spawnEnemy } from './spawn';
import { EV, KIND, MAX_SEATS, type World } from './world';

export interface ArchNow { readonly x: number; readonly y: number; readonly wrapped: boolean; /** Of the knocking, 0 to 1. */ readonly knocks: number; /** Who knocks (-1: nobody); a goblin does it fast. */ readonly by: number; /** s from knock to knock of theirs, and that all of them take. */ readonly beat: number; readonly whole: number; /** Ticks since a knock last landed, and since it rang out; -1: not yet. */ readonly struck: number; /** It swings, until the troll has got there. */ readonly calls: boolean }
/** u south of an arch that somebody stands with a hand on its hammer. */
const AT_LOG = 1.35;
/** The watchmen's own knock: ticks for one, and how many. */
const SWORD = { slow: 30, knocks: 4 } as const;
const beat = (seat: boolean, four?: boolean): number => (seat ? BELL.knock.slow : four ? SWORD.slow : BELL.knock.fast), whole = (seat: boolean, four?: boolean): number => (seat ? BELL.knock.slow * BELL.knock.knocks : four ? SWORD.slow * SWORD.knocks : BELL.knock.goblin);
export function archesNow(w: World, site: BellSite): ArchNow[] {
  const st = w.bell!.state;
  return site.arches.map((a, k) => { const who = st[S.by + k]; return { x: a.x, y: a.y, wrapped: !!st[S.wrapped + k], by: who, knocks: who >= 0 ? st[S.prog + k] / whole(who < MAX_SEATS, site.four) : 0, beat: beat(who >= 0 && who < MAX_SEATS, site.four) / 60, whole: whole(who >= 0 && who < MAX_SEATS, site.four) / 60, struck: st[S.rung + k] ? w.clock[0] - st[S.rung + k] : -1, calls: !!st[S.calls + k] }; });
}
/** Can body i go on knocking: on its feet, at the spot, and not being shoved? */
function knocks(w: World, a: { x: number; y: number }, i: number): boolean {
  const b = w.bodies;
  return canAct(w, i) && b.heldBy[i] < 0 && b.hp[i] > 0 && len(b.kx[i], b.ky[i]) < BELL.knock.shoved && len(b.x[i] - a.x - SPOT.x, b.y[i] - a.y - SPOT.y) < BELL.knock.near;
}
/** `heard`: somebody who isn't of the party has knocked at arch k. True: that was for others than the troll. */
export function tickArches(w: World, site: BellSite, heard?: (k: number, i: number) => boolean): void {
  const st = w.bell!.state, gate = st[S.phase] === BELL_PHASE.gate;
  if (gate) knockers(w, site);
  for (let k = 0; k < site.arches.length; k++) {
    const a = site.arches[k];
    let who = -1;
    for (let s = 0; s < MAX_SEATS && who < 0; s++) if (stands(w, s) && knocks(w, a, s)) who = s;
    // (whoever began goes on, and a goblin at his hammer is pushed off it by nobody but a shove)
    const was = st[S.by + k];
    if (was >= 0 && was < MAX_SEATS && stands(w, was) && knocks(w, a, was)) who = was;
    if (k < KNOCKERS && st[S.knocker + k] && st[S.kDoes + k] === 1) { const g = st[S.knocker + k] - 1; if (knocks(w, a, g)) who = g; else if (st[S.prog + k]) { st[S.kDoes + k] = 0; st[S.kT + k] = T(1.6); } }
    if (who !== was) { st[S.by + k] = who; st[S.prog + k] = 0; }
    if (who < 0) { st[S.done + k] = 0; continue; }
    if (st[S.done + k]) continue;
    const seat = who < MAX_SEATS;
    // (up to the log, for whoever stands still beside it: a hand reaches it then)
    if (seat && len(w.bodies.vx[who], w.bodies.vy[who]) < 0.2) {
      const b = w.bodies, dx = Math.max(a.x + 0.5, Math.min(a.x + 1.9, b.x[who])) - b.x[who], dy = a.y + AT_LOG - b.y[who], d = len(dx, dy), u = Math.min(d, 1.6 / 60);
      if (d > 0.02) { b.x[who] += (dx / d) * u; b.y[who] += (dy / d) * u; }
    }
    if (++st[S.prog + k] % beat(seat, site.four) === 0) { st[S.rung + k] = w.clock[0]; note(w, st[S.wrapped + k] ? EV.bellThud : EV.bellKnock, a.x + LINK.x, a.y + LINK.y, k, who); }
    if (st[S.prog + k] < whole(seat, site.four)) continue;
    st[S.prog + k] = 0; st[S.done + k] = 1; st[S.by + k] = -1;
    if (!seat && heard?.(k, who)) continue;
    if (!seat) { st[S.kDoes + k] = 2; st[S.kT + k] = T(BELL.knocker.every); if (st[S.fed]) say(w, SAYS.why); }
    if (st[S.wrapped + k]) continue;
    if (trollHears(w, k, seat)) { st.fill(0, S.calls, S.calls + ARCHES); st[S.calls + k] = 1; }
    if (k === GATE_ARCH && gate) say(w, SAYS.not);
  }
}
/** The goblins at the hammers: he goes there, knocks, gets clear and waits; another comes for one who fell. */
function knockers(w: World, site: BellSite): void {
  const st = w.bell!.state, b = w.bodies;
  for (let k = 0; k < by(BELL.knocker.many, w); k++) {
    const i = st[S.knocker + k] - 1, a = site.arches[k];
    if (i < 0 || b.kind[i] !== KIND.enemy || b.hp[i] <= 0) {
      if (i >= 0) { st[S.knocker + k] = 0; st[S.kT + k] = T(BELL.knocker.after); }
      if (st[S.t] > 1 && --st[S.kT + k] > 0) continue;
      const first = st[S.t] <= T(4), at = first ? { x: a.x + 2, y: a.y + 3.4 } : site.ways[k];
      st[S.knocker + k] = spawnEnemy(w, ARCH.swarmer, at.x, at.y, { face: 0.75 }) + 1; st[S.kDoes + k] = 0; st[S.kT + k] = first ? T(BELL.knocker.first + k * 5) : 0;
      continue;
    }
    knockerNext(w, a, k, i);
  }
}
/** The one at hammer k, body i: he waits until it is time again, goes there, and begins from `reach` u of its spot. */
export function knockerNext(w: World, a: { x: number; y: number }, k: number, i: number, reach = 0.8): void {
  const st = w.bell!.state, b = w.bodies;
  if (st[S.kT + k] > 0) st[S.kT + k]--;
  if (st[S.kDoes + k] === 2 && !st[S.kT + k]) st[S.kDoes + k] = 0;
  if (st[S.kDoes + k] === 0 && !st[S.kT + k] && len(b.x[i] - a.x - SPOT.x, b.y[i] - a.y - SPOT.y) < reach) { st[S.kDoes + k] = 1; b.face[i] = 0.62; }
}
/** The wrapped link is something to hit. */
export function wraps(w: World, site: BellSite): void {
  const st = w.bell!.state, k = site.wraps ?? GATE_ARCH, a = site.arches[k], i = st[S.link] - 1;
  if (!a) return;
  if (st[S.wrapped + k] && i < 0) st[S.link] = spawnEnemy(w, ARCH.bellLink, a.x + LINK.x, a.y + LINK.y + 0.5) + 1;
  if (!st[S.wrapped + k] && i >= 0) { w.bodies.kind[i] = KIND.none; st[S.link] = 0; }
}
/** A spell or a blow has reached the wrapping. */
export function strips(w: World, i: number): void {
  const st = w.bell!.state;
  if (st[S.link] !== i + 1) return;
  for (let k = 0; k < ARCHES; k++) if (st[S.wrapped + k]) { st[S.wrapped + k] = 0; note(w, EV.bellStrip, w.bodies.x[i], w.bodies.y[i], k); }
}

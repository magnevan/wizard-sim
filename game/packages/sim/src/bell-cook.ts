/**
 * The Cook of "The supper bell" (bell.ts), and his tower.
 *
 * He throws stew: it scalds, and whoever it lands on smells of supper for a while. Water washes it off. On the tower nothing reaches him. Its legs have a
 * shaman's glass round them, which goes with him, and which Arcane bursts for a while. With two legs broken the tower comes down a storey and he lies open; then he climbs
 * back up on what is left. From the wreck of it he fights on foot. In round 3 he has a lid over him, which only the troll knocks off in one blow.
 */
import { ARCH } from './archetypes';
import { BELL, BELL_PHASE, BURNS, COOKS_ARCH, LEGS, LIDS, S, A, SAYS, SPLASHES, by, inYard, isCook, isTroll, larderEmpty, nearest, note, say, stands, won, type BellSite } from './bell';
import { lidsBack, tickLids } from './bell-lids';
import { TROLL, goes, trollAt, trollEats, trollFeeds, trollLeaves, trollOut } from './bell-troll';
import type { Blow } from './blows';
import { BODY, DAMAGE, T } from './config';
import { EL, N_EL } from './elements';
import { strike } from './enemies';
import { len } from './geom';
import { tideHarm } from './tide';
import { soakOf } from './hit';
import { spawnEnemy } from './spawn';
import { floorDisc, surfAt } from './surfaces';
import { strips } from './bell-chain';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { clipRay, walkOf } from './walls';
import { EV, KIND, MAX_SEATS, SURF, type World } from './world';

/** What he is at. `up`: on his tower. `open`: he lies there without his lid. `rushes`: bell-lids.ts moves him. */
export const COOK = { up: 0, open: 1, climbs: 2, foot: 3, hammers: 4, pleads: 5, rushes: 6, runs: 7, beaten: 8 } as const;
export interface CookNow { readonly i: number; readonly does: number; readonly move: 'idle' | 'walk' | 'run' | 'hammer' | 'splash' | 'swing' | 'rush' | 'bare' | 'plead' | 'drop' | 'death'; readonly t: number; readonly up: boolean; readonly lid: boolean; readonly lids: number; readonly hp: number; /** He has lost his ladle to the troll. */ readonly empty: boolean }
export const cookBody = (w: World): number => (w.bell?.state[S.cook] ?? 0) - 1;
const smooth = 0.7;
/** s into drawing his ladle back for a throw, or -1. */
function draws(w: World): number { const st = w.bell!.state, d = st[S.cDoes], left = st[S.stewT] / 60, c = BELL.cook.stew; return left > 0 && left < c.winds && ((d === COOK.up && st[S.phase] === BELL_PHASE.yard) || d === COOK.foot || d === COOK.runs) ? c.winds - left : -1; }
/** Where he stands to knock: at the end of the log of his own arch, both fists on it. */
const HIS = { x: 2.3, y: 1.25, face: 0.52 } as const;
/** He goes backwards from the troll that comes for his ladle, until it is so near that he only stands there. */
const backsOff = (w: World): boolean => { const b = w.bodies, i = cookBody(w), k = trollAt(w); return i >= 0 && k >= 0 && w.bell!.state[S.does] === TROLL.takes && Math.abs(len(b.x[i] - b.x[k], b.y[i] - b.y[k]) - 9) <= 3; };
/** Where he pleads with it, from the middle of the gate: out in the open, between his arch and the wall. */
const PLEADS = { x: 5.5, y: -8, runs: 5 } as const;
export function cookNow(w: World): CookNow | null {
  const q = w.bell, i = cookBody(w);
  if (!q || i < 0) return null;
  const { state: st, at } = q, d = st[S.cDoes], thrown = st[S.struck] ? (w.clock[0] - st[S.struck]) / 60 : 9, swings = st[S.fellAt] ? (w.clock[0] - st[S.fellAt]) / 60 : 9, slow = len(w.bodies.vx[i], w.bodies.vy[i]) < 0.3, winds = draws(w);
  const move = d === COOK.open ? (st[S.cT] < 40 && st[S.phase] === BELL_PHASE.yard ? 'drop' : 'bare') : d === COOK.hammers ? 'hammer' : d === COOK.pleads ? (backsOff(w) ? 'plead' : st[S.steps] ? 'run' : 'idle') : d === COOK.beaten ? (st[S.cT] < T(st[S.fed] ? 5 : BELL.cook.up) ? 'drop' : 'run') : d === COOK.rushes ? (st[S.rush] === 2 ? 'rush' : 'idle')
    : thrown < smooth || winds >= 0 ? 'splash' : swings < BELL.cook.swing.s ? 'swing' : d === COOK.up || slow ? 'idle' : 'run';
  const t = move === 'splash' ? (thrown < smooth ? BELL.cook.stew.winds + thrown : winds) : move === 'swing' ? swings : st[S.cT] / 60;
  return { i, does: d, move, t, up: d === COOK.up || d === COOK.climbs, lid: !!st[S.lidUp], lids: st[S.lids], hp: at[A.max] ? at[A.hp] / at[A.max] : 1, empty: !!st[S.fed] && st[S.phase] === BELL_PHASE.larder && d !== COOK.hammers && d !== COOK.pleads };
}
export interface TowerNow { readonly storeys: number; /** Those that stand: whether, and whether there is glass round them (0 to 1). */ readonly legs: readonly { x: number; y: number; up: boolean; glass: number; hp: number }[]; /** s since it last came down, or -1. */ readonly fell: number }
export function towerNow(w: World, site: BellSite): TowerNow {
  const { state: st, at } = w.bell!, b = w.bodies;
  return { storeys: st[S.storeys], fell: at[A.gone] ? (w.clock[0] - at[A.gone]) / 60 : -1, legs: Array.from({ length: LEGS }, (_, k) => { const [x, y] = legAt(site, k), i = st[S.leg + k] - 1; return { x, y, up: i >= 0, glass: i >= 0 && glassed(w, k) ? 1 - at[A.glass + k] / BELL.tower.glass : 0, hp: i >= 0 ? b.hp[i] / b.maxHp[i] : 0 }; }) };
}
/** The tower while nobody of the Cook's is there: whole, or down. */
export const towerLeft = (site: BellSite, up: boolean): TowerNow => ({ storeys: up ? 2 : 0, fell: -1, legs: Array.from({ length: LEGS }, (_, k) => { const [x, y] = legAt(site, k); return { x, y, up, glass: 0, hp: 1 }; }) });
/** Stew in the air: where it will land, and 0 to 1 on its way there. */
export function splashesNow(w: World): { x: number; y: number; k: number; fx: number; fy: number }[] {
  const { state: st, at } = w.bell!, all = T(BELL.cook.stew.flies / BODY.pace), i = cookBody(w), out = [];
  for (let k = 0; k < SPLASHES; k++) if (st[S.splash + k]) out.push({ x: at[A.sx + k], y: at[A.sy + k], k: 1 - st[S.splash + k] / all, fx: i >= 0 ? w.bodies.x[i] : at[A.sx + k], fy: i >= 0 ? w.bodies.y[i] : at[A.sy + k] });
  return out;
}
/** How much supper seat s still smells of, 0 to 1. */
export const smellOf = (w: World, s: number): number => (w.bell && s < MAX_SEATS ? w.bell.state[S.smell + s] / T(BELL.cook.smells) : 0);
export function burnsNow(w: World): { x: number; y: number; t: number }[] { const { state: st, at } = w.bell!, out = []; for (let k = 0; k < BURNS; k++) if (st[S.burn + k]) out.push({ x: at[A.bx + k], y: at[A.by + k], t: st[S.burn + k] / 60 }); return out; }

const legAt = (site: BellSite, k: number): readonly [number, number] => [site.tower.x + (k % 2 ? 1 : -1) * BELL.tower.out, site.tower.y + (k > 1 ? 1 : -1) * BELL.tower.out];
const does = (w: World, what: number): void => { const st = w.bell!.state; st[S.cDoes] = what; st[S.cT] = 0; };

export function setCook(w: World, site: BellSite, p: number): void {
  const { state: st, at } = w.bell!, a = site.arches[COOKS_ARCH];
  st[S.cook] = spawnEnemy(w, ARCH.bellCook, site.tower.x, site.tower.y, { hp: at[A.max], face: 0.25 }) + 1;
  st[S.storeys] = p === BELL_PHASE.larder ? 0 : BELL.tower.storeys; st[S.stewT] = T(2);
  does(w, COOK.up);
  if (p < BELL_PHASE.larder) legsUp(w, site); else { cookStands(w, site); w.bodies.x[cookBody(w)] = a.x + HIS.x; }
}
/** New legs under what is left of the tower; as the round begins, with a shaman for its glass. */
export function legsUp(w: World, site: BellSite, shamans = true): void {
  const { state: st, at } = w.bell!, b = w.bodies;
  for (let k = 0; k < LEGS; k++) { if (st[S.leg + k]) b.kind[st[S.leg + k] - 1] = KIND.none; const [x, y] = legAt(site, k); st[S.leg + k] = spawnEnemy(w, ARCH.bellLeg, x, y, { hp: BELL.tower.hp * by(BELL.party, w) }) + 1; st[S.glass + k] = 0; at[A.glass + k] = 0; }
  if (st[S.phase] < BELL_PHASE.yard || !shamans) return;
  for (let k = 0; k < by(BELL.goblins.shamans, w); k++) if (!st[S.shaman + k]) st[S.shaman + k] = spawnEnemy(w, ARCH.shaman, site.shamans[k].x, site.shamans[k].y, { face: 0.25 }) + 1;
}
/** Round 3: he is on the ground, by his own hammer, with a lid over him. */
export function cookStands(w: World, site: BellSite): void {
  const { state: st, at } = w.bell!, i = cookBody(w), a = site.arches[COOKS_ARCH], b = w.bodies;
  st[S.storeys] = 0; st[S.lids] = BELL.cook.lid.many; st[S.lidUp] = 1; at[A.lidMax] = at[A.lid] = BELL.cook.lid.hp * by(BELL.party, w); st[S.stewT] = T(2.5);
  if (i >= 0) { b.x[i] = a.x + HIS.x; b.y[i] = a.y + HIS.y; b.face[i] = HIS.face; b.kx[i] = b.ky[i] = 0; }
  does(w, COOK.hammers);
}
/** The glass round leg k stands: a shaman holds it, and no Arcane has burst it just now. */
function glassed(w: World, k: number): boolean { const st = w.bell!.state; return !st[S.glass + k] && (st[S.phase] < BELL_PHASE.yard || (!st[S.shivers] && (st[S.shaman] > 0 || st[S.shaman + 1] > 0))); }
/** Is body i a shaman who shivers too much to hold his glass: soaked, or chilled? */
export function shivers(w: World, i: number): boolean { const b = w.bodies; return b.kind[i] === KIND.enemy && b.arch[i] === ARCH.shaman && (soakOf(w, i) > BELL.tower.shivers || b.chill[i] > BELL.tower.shivers || b.frozen[i] > 0); }
const legOf = (w: World, i: number): number => { const st = w.bell!.state; if (w.bodies.arch[i] === ARCH.bellLeg) for (let k = 0; k < LEGS; k++) if (st[S.leg + k] === i + 1) return k; return -1; };
function wearsGlass(w: World, k: number, runes: number): void {
  const { state: st, at } = w.bell!, i = st[S.leg + k] - 1;
  at[A.glass + k] += runes;
  if (at[A.glass + k] < BELL.tower.glass) return;
  at[A.glass + k] = 0; st[S.glass + k] = T(BELL.tower.again); note(w, EV.bellGlass, w.bodies.x[i], w.bodies.y[i], k);
}
const shrugs = (w: World, t: number): void => { if (w.clock[0] % 20 === 0) w.events.push({ tick: w.clock[0], kind: 'fizzle', who: t, x: w.bodies.x[t], y: w.bodies.y[t], ev: EV.blocked, text: 'Blocked' }); };
/** A spell's elements reach body t. True: that is all they do there. */
export function hitsBell(w: World, t: number, els: Uint8Array, at: number, o: { scale: number; heal: boolean; source: number }): boolean {
  if (!w.bell || t < MAX_SEATS) return false;
  const b = w.bodies, c = (id: number): number => els[at * N_EL + id - 1] * o.scale;
  if (b.arch[t] === ARCH.bellLink) { if (o.source >= 0 && o.source < MAX_SEATS) strips(w, t); return true; }
  if (isTroll(w, t) && trollEats(w)) { if (!o.heal) shrugs(w, t); return true; }
  const k = legOf(w, t);
  if (k >= 0 && glassed(w, k)) {
    if (!o.heal && c(EL.arcane)) wearsGlass(w, k, c(EL.arcane));
    shrugs(w, t);
    return true;
  }
  // Lightning runs through iron, into whoever is under it
  if (!o.heal && c(EL.lightning) && b.kind[t] === KIND.enemy && lidded(w, t)) { const own = c(EL.lightning) * DAMAGE.lightning * 1.1 * tideHarm(w, o.source, t); w.tally?.harm(w, t, o.source, own, 0, { els, at }); if (isCook(w, t)) w.bell!.at[A.hp] -= own; else b.hp[t] -= own; b.lastHit[t] = w.clock[0]; }
  return false;
}
/** A weapon's blow at body t. */
export function blowsAtBell(w: World, src: number, t: number, o: Blow): 'took' | undefined {
  if (!w.bell || t < MAX_SEATS || src >= MAX_SEATS) return undefined;
  if (w.bodies.arch[t] === ARCH.bellLink) { strips(w, t); return 'took'; }
  if (isTroll(w, t) && trollEats(w)) { w.events.push({ tick: w.clock[0], kind: 'fizzle', who: t, x: w.bodies.x[t], y: w.bodies.y[t], ev: EV.blocked, text: 'Blocked' }); return 'took'; }
  const k = legOf(w, t);
  if (k < 0 || !glassed(w, k)) return undefined;
  wearsGlass(w, k, (o.dmg * o.scale) / 60);
  return 'took';
}
/** Has body i a lid over it? */
export function lidded(w: World, i: number): boolean {
  const st = w.bell!.state;
  if (isCook(w, i)) return !!st[S.lidUp] && st[S.cDoes] !== COOK.open;
  if (w.bodies.arch[i] === ARCH.bellLid) for (let k = 0; k < LIDS; k++) if (st[S.runner + k] === i + 1) return !st[S.bare + k];
  return false;
}
/** The share of a spell or a blow that body i takes. */
export const bellTakes = (w: World, i: number): number => (i >= MAX_SEATS && lidded(w, i) ? BELL.cook.lid.lets : 1);
/** Nothing reaches him up there, or once he is beaten. */
export const cookShut = (w: World, i: number): boolean => { const d = w.bell!.state[S.cDoes]; return isCook(w, i) && (d === COOK.up || d === COOK.climbs || d === COOK.beaten || d === COOK.hammers || d === COOK.pleads); };

/** Leg k breaks under the troll's fist, glass or no glass. */
export function breaksLeg(w: World, k: number): void { const i = w.bell!.state[S.leg + k] - 1; if (i >= 0) w.bodies.hp[i] = 0; }
/** His lid is off, and he lies there: knocked off him by the troll, or worn off by spells. */
export function bares(w: World, byTroll: boolean): void {
  const { state: st, at } = w.bell!, i = cookBody(w), d = st[S.cDoes];
  if (i < 0 || st[S.phase] !== BELL_PHASE.larder || d === COOK.open || d === COOK.beaten) return;
  if (byTroll) { at[A.hp] -= at[A.max] * BELL.cook.struck; trollFeeds(w); }
  if (st[S.lidUp]) { st[S.lidUp] = 0; st[S.lids]--; note(w, EV.lidsOff, w.bodies.x[i], w.bodies.y[i], st[S.lids], i); }
  at[A.lid] = at[A.lidMax];
  does(w, COOK.open);
}
/** The troll has his ladle. */
export function takesLadle(w: World): void { const i = cookBody(w); if (i < 0) return; say(w, SAYS.ladle); note(w, EV.ladleGone, w.bodies.x[i], w.bodies.y[i], 0, i); does(w, COOK.rushes); }
export function cookFalls(w: World): void { const i = cookBody(w); if (i < 0) return; const b = w.bodies; w.bell!.state[S.lidUp] = 0; b.hp[i] = b.maxHp[i]; b.burn[i] = b.frozen[i] = b.stun[i] = b.down[i] = 0; does(w, COOK.beaten); }
export const clearBurns = (w: World): void => { w.bell!.state.fill(0, S.burn, S.burn + BURNS); };

/** Stew at wizard s, a little ahead of where they are going. */
function throws(w: World, s: number): void {
  const { state: st, at } = w.bell!, b = w.bodies, i = cookBody(w);
  for (let k = 0; k < SPLASHES; k++) {
    if (st[S.splash + k]) continue;
    const [ax, ay] = walkOf(w, s, (BELL.cook.stew.flies * 0.45) / BODY.pace);
    st[S.splash + k] = T(BELL.cook.stew.flies / BODY.pace); at[A.sx + k] = b.x[s] + ax; at[A.sy + k] = b.y[s] + ay;
    st[S.struck] = w.clock[0]; b.face[i] = atan2Turns(b.y[s] - b.y[i], b.x[s] - b.x[i]);
    note(w, EV.stewThrown, at[A.sx + k], at[A.sy + k], 0, i);
    return;
  }
}
/** Stew lands. */
function lands(w: World): void {
  const { state: st, at } = w.bell!, b = w.bodies, i = cookBody(w), c = BELL.cook.stew;
  for (let k = 0; k < SPLASHES; k++) {
    if (!st[S.splash + k] || --st[S.splash + k]) continue;
    const x = at[A.sx + k], y = at[A.sy + k];
    note(w, EV.stewLands, x, y, c.r);
    for (let s = 0; s < MAX_SEATS; s++) {
      const dx = b.x[s] - x, dy = b.y[s] - y, d = len(dx, dy);
      if (!stands(w, s) || d > c.r + b.r[s]) continue;
      strike(w, i, s, c.hurts, c.throws, d > 1e-6 ? dx / d : 0, d > 1e-6 ? dy / d : 1, c.burn);
      if (st[S.phase] === BELL_PHASE.larder && !st[S.fed]) say(w, SAYS.them, true);
      st[S.smell + s] = T(BELL.cook.smells); b.wet[s] = b.soak[s] = 0;
    }
  }
}
/** Whom he throws at: `many` of them, those who don't smell of it yet first. */
function aims(w: World, site: BellSite, many: number): void {
  const b = w.bodies, i = cookBody(w), st = w.bell!.state, taken: number[] = [];
  for (let n = 0; n < many; n++) {
    const pick = (fresh: boolean): number => nearest(w, b.x[i], b.y[i], (q) => !taken.includes(q) && (!fresh || !st[S.smell + q]) && len(b.x[q] - b.x[i], b.y[q] - b.y[i]) < BELL.cook.stew.far && (st[S.phase] !== BELL_PHASE.gate || inYard(w, site, q)))[0], a = pick(true), s = a >= 0 ? a : pick(false);
    if (s < 0) return;
    taken.push(s); throws(w, s);
  }
}

/** The tower comes down a storey, on whoever is under it, and he with it. */
function towerFalls(w: World, site: BellSite): void {
  const { state: st, at } = w.bell!, b = w.bodies, i = cookBody(w), t = site.tower;
  st[S.storeys]--; at[A.gone] = w.clock[0];
  for (let k = 0; k < LEGS; k++) { if (st[S.leg + k]) b.kind[st[S.leg + k] - 1] = KIND.none; st[S.leg + k] = 0; }
  note(w, EV.towerFalls, t.x, t.y, st[S.storeys]);
  for (let s = 0; s < MAX_SEATS; s++) { const dx = b.x[s] - t.x, dy = b.y[s] - t.y, d = len(dx, dy); if (stands(w, s) && d < BELL.tower.under) strike(w, i, s, BELL.tower.falls, 14, d > 1e-6 ? dx / d : 0, d > 1e-6 ? dy / d : 1); }
  // (on the side where most of the yard is)
  b.x[i] = t.x - 0.6; b.y[i] = t.y + 3.6; b.kx[i] = b.ky[i] = 0; b.face[i] = 0.25;
  does(w, COOK.open);
}
/** On foot he keeps away from what is after him: the best of eight ways, never into a corner if there is another. */
function flees(w: World, site: BellSite, from: readonly (readonly [number, number])[], speed: number): void {
  const b = w.bodies, i = cookBody(w);
  let best = -1e9, to: [number, number] = [b.x[i], b.y[i]];
  for (let k = 0; k < 12; k++) {
    const dx = cosTurns(k / 12), dy = sinTurns(k / 12), far = clipRay(w, b.x[i], b.y[i], dx, dy, 6, -1, true)[0] - b.r[i], x = b.x[i] + dx * far, y = b.y[i] + dy * far;
    if (far < 1 || y > site.gate.y - 3) continue;
    let near = 1e9;
    for (const [fx, fy] of from) near = Math.min(near, len(x - fx, y - fy));
    // (room to run on counts, and the middle of the yard has it; behind his arch, against the rocks, nobody would see him)
    const room = near + far * 0.5 - len(x - site.gate.x, y - site.gate.y + site.north / 2) * 0.35 - Math.max(0, Math.abs(x - site.gate.x) - 11) * 2 - Math.max(0, 5 - len(x - site.arches[COOKS_ARCH].x, y - site.arches[COOKS_ARCH].y)) * 1.5;
    if (room > best) { best = room; to = [x, y]; }
  }
  const x0 = b.x[i], y0 = b.y[i];
  goes(w, i, to[0], to[1], speed, 1.5);
  b.vx[i] = (b.x[i] - x0) * 60; b.vy[i] = (b.y[i] - y0) * 60;
}
/** The ladle, at whoever comes up to him. True while he is at it. */
function swings(w: World): boolean {
  const st = w.bell!.state, b = w.bodies, i = cookBody(w), c = BELL.cook.swing, t = st[S.fellAt] ? w.clock[0] - st[S.fellAt] : 9999;
  if (t < T(c.s)) {
    if (t !== T(c.lands)) return true;
    for (let s = 0; s < MAX_SEATS; s++) { const dx = b.x[s] - b.x[i], dy = b.y[s] - b.y[i], d = len(dx, dy) || 1; if (stands(w, s) && d < c.reach + b.r[s] && (dx * cosTurns(b.face[i]) + dy * sinTurns(b.face[i])) / d > 0.2) strike(w, i, s, c.hurts, c.throws, dx / d, dy / d); }
    return true;
  }
  const [s, d] = nearest(w, b.x[i], b.y[i]);
  if (s < 0 || d > c.from || t < T(c.s + 1.2)) return false;
  st[S.fellAt] = w.clock[0]; b.face[i] = atan2Turns(b.y[s] - b.y[i], b.x[s] - b.x[i]);
  return true;
}

export function tickCook(w: World, site: BellSite): void {
  const { state: st, at } = w.bell!, b = w.bodies, i = cookBody(w), p = st[S.phase];
  if (i < 0) return;
  st[S.cT]++;
  const shut = cookShut(w, i), lost = shut ? 0 : Math.max(0, b.maxHp[i] - b.hp[i]), floor = p === BELL_PHASE.yard ? at[A.max] * BELL.cook.left[BELL_PHASE.larder] : 0;
  // what spells do to him under his lid wears the lid
  if (lost > 0 && lidded(w, i)) { at[A.lid] -= lost / BELL.cook.lid.lets; if (at[A.lid] <= 0) bares(w, false); }
  at[A.hp] = Math.max(floor, at[A.hp] - lost);
  b.maxHp[i] = at[A.max]; b.hp[i] = at[A.max]; // (what is left of him is at[hp]: bellShare)
  if (shut) b.burn[i] = b.frozen[i] = b.stun[i] = b.down[i] = b.chill[i] = 0;
  if (p !== BELL_PHASE.won) lands(w);
  if (p === BELL_PHASE.larder && at[A.hp] <= 0) {
    // (everybody looks at him now: not in among the stones of his arch)
    const a = site.arches[COOKS_ARCH], south = b.y[i] > a.y ? 1 : -1;
    if (Math.abs(b.x[i] - a.x) < 4.4 && Math.abs(b.y[i] - a.y) < 2.6) b.y[i] = a.y + south * 2.6;
    won(w); return;
  }
  if (p === BELL_PHASE.yard && at[A.hp] <= floor + 1e-6) { larderEmpty(w, site); return; }
  for (let k = 0; k < LEGS; k++) if (st[S.glass + k]) st[S.glass + k]--;
  for (let k = 0; k < 2; k++) if (st[S.shaman + k]) { const s = st[S.shaman + k] - 1; if (b.kind[s] !== KIND.enemy || b.hp[s] <= 0 || b.arch[s] !== ARCH.shaman) { st[S.shaman + k] = 0; if (!st[S.shaman] && !st[S.shaman + 1]) for (let q = 0; q < LEGS; q++) if (st[S.leg + q]) note(w, EV.bellGlass, b.x[st[S.leg + q] - 1], b.y[st[S.leg + q] - 1], q); } }
  const cold = [0, 1].some((k) => st[S.shaman + k] > 0 && shivers(w, st[S.shaman + k] - 1));
  if (cold && !st[S.shivers]) for (let k = 0; k < LEGS; k++) if (st[S.leg + k] && glassed(w, k)) note(w, EV.bellGlass, b.x[st[S.leg + k] - 1], b.y[st[S.leg + k] - 1], k);
  st[S.shivers] = +cold;
  tickBurns(w);
  const d = st[S.cDoes], c = BELL.cook, [near] = nearest(w, b.x[i], b.y[i]);
  if (d === COOK.up) {
    b.x[i] = site.tower.x; b.y[i] = site.tower.y; b.kx[i] = b.ky[i] = 0;
    if (near >= 0 && w.clock[0] - st[S.struck] > 40) { const to = atan2Turns(b.y[near] - b.y[i], b.x[near] - b.x[i]); b.face[i] = to; }
    if (p === BELL_PHASE.waits) return;
    if (p === BELL_PHASE.yard && st[S.t] === T(3)) say(w, SAYS.legs);
    if (--st[S.stewT] <= 0) { st[S.stewT] = T(p === BELL_PHASE.gate ? c.stew.alone : c.stew.every); aims(w, site, 1); }
    let up = 0;
    for (let k = 0; k < LEGS; k++) { const q = st[S.leg + k] - 1; if (q < 0) continue; if (b.kind[q] !== KIND.enemy || b.arch[q] !== ARCH.bellLeg || b.hp[q] <= 0) { note(w, EV.legBreaks, ...legAt(site, k), k); st[S.leg + k] = 0; b.kind[q] = KIND.none; } else up++; }
    if (p === BELL_PHASE.yard && up <= LEGS - BELL.tower.need) towerFalls(w, site);
    return;
  }
  if (d === COOK.open) {
    // (once the tower has settled)
    if (p === BELL_PHASE.yard && st[S.cT] === T(1)) say(w, SAYS.fell, true);
    if (st[S.cT] < T(c.open)) return;
    if (p === BELL_PHASE.yard) { if (st[S.storeys] > 0) does(w, COOK.climbs); else { does(w, COOK.foot); st[S.stewT] = T(1); } return; }
    if (st[S.lids] > 0) st[S.lidUp] = 1;
    if (st[S.fed]) lidsBack(w);
    does(w, st[S.fed] ? COOK.rushes : COOK.runs); st[S.stewT] = T(0.8);
    return;
  }
  if (d === COOK.climbs) { if (st[S.cT] < T(c.climbs)) { const x0 = b.x[i], y0 = b.y[i]; goes(w, i, site.tower.x, site.tower.y, 3.4 / BODY.pace, 2); b.vx[i] = (b.x[i] - x0) * 60; b.vy[i] = (b.y[i] - y0) * 60; return; } b.x[i] = site.tower.x; b.y[i] = site.tower.y; legsUp(w, site, false); does(w, COOK.up); return; }
  if (d === COOK.hammers) { b.x[i] = site.arches[COOKS_ARCH].x + HIS.x; b.y[i] = site.arches[COOKS_ARCH].y + HIS.y; b.face[i] = HIS.face; if (st[S.cT] > T(1.2)) { does(w, st[S.fed] ? COOK.pleads : COOK.runs); if (st[S.fed]) say(w, SAYS.please); } return; }
  if (d === COOK.pleads) {
    const k = trollAt(w);
    if (k < 0) return;
    // out from between his arch and the rocks first, where everybody sees what comes
    const sx = site.gate.x + PLEADS.x, sy = site.gate.y + PLEADS.y;
    st[S.steps] = +(!backsOff(w) && len(b.x[i] - b.x[k], b.y[i] - b.y[k]) > 12 && len(b.x[i] - sx, b.y[i] - sy) > 0.4);
    if (st[S.steps]) { const x0 = b.x[i], y0 = b.y[i]; goes(w, i, sx, sy, PLEADS.runs, 2); b.vx[i] = (b.x[i] - x0) * 60; b.vy[i] = (b.y[i] - y0) * 60; return; }
    // (backwards, away from it, and round what is behind him, as long as there is room)
    const x = b.x[i] - b.x[k], y = b.y[i] - b.y[k], away = atan2Turns(y, x);
    b.vx[i] = b.vy[i] = 0; b.face[i] = atan2Turns(-y, -x);
    if (!backsOff(w)) return;
    for (const off of [0, 1, -1, 2, -2, 3, -3, 4, -4]) {
      const dx = cosTurns(away + off / 16), dy = sinTurns(away + off / 16);
      if (clipRay(w, b.x[i], b.y[i], dx, dy, 1.2, -1, true)[1] !== -1) continue;
      b.vx[i] = dx * c.backs * BODY.pace; b.vy[i] = dy * c.backs * BODY.pace; b.x[i] += b.vx[i] / 60; b.y[i] += b.vy[i] / 60; b.face[i] = atan2Turns(-dy, -dx);
      break;
    }
    return;
  }
  if (d === COOK.rushes) { tickLids(w, site); return; }
  if (d === COOK.beaten) {
    if (st[S.cT] === T(3)) trollLeaves(w);
    if (st[S.cT] > T(st[S.fed] ? 5 : c.up)) { const x0 = b.x[i], y0 = b.y[i]; goes(w, i, site.gate.x, b.y[i] < site.gate.y + 1 ? site.gate.y + 3 : site.gate.y + site.south + 14, 5, 2); b.vx[i] = (b.x[i] - x0) * 60; b.vy[i] = (b.y[i] - y0) * 60; }
    return;
  }
  // on foot
  if (b.stun[i] || b.frozen[i] || b.down[i] || swings(w)) return;
  const k = trollAt(w), after = d === COOK.runs && k >= 0 && st[S.does] === TROLL.follows && st[S.hunt] === i + 1, close = after ? len(b.x[k] - b.x[i], b.y[k] - b.y[i]) : 99;
  st[S.stewT]--;
  if (st[S.stewT] <= 0 || (after && close < 7 && st[S.stewT] < T(c.stew.last - 4))) { st[S.stewT] = T(d === COOK.foot ? c.stew.every : c.stew.last); aims(w, site, d === COOK.runs && st[S.party] > 3 ? 2 : 1); }
  // (he stands to throw)
  if (w.clock[0] - st[S.struck] < 24 || draws(w) >= 0) { b.vx[i] = b.vy[i] = 0; if (near >= 0 && draws(w) >= 0) b.face[i] = atan2Turns(b.y[near] - b.y[i], b.x[near] - b.x[i]); return; }
  const from: [number, number][] = [];
  if (k >= 0 && d === COOK.runs && st[S.does] !== TROLL.sulks) from.push([b.x[k], b.y[k]]);
  if (near >= 0 && !after) from.push([b.x[near], b.y[near]]);
  if (from.some(([x, y]) => len(x - b.x[i], y - b.y[i]) < (after ? 12 : 7))) flees(w, site, from, c.walks);
}
/** The yard's fires: each is fed until its time is up, unless Water has put it out. */
function tickBurns(w: World): void {
  const { state: st, at } = w.bell!, i = cookBody(w);
  for (let k = 0; k < BURNS; k++) if (st[S.burn + k]) {
    st[S.burn + k]--;
    if (st[S.burn + k] % 60 !== 1) continue;
    if (st[S.burn + k] < T(10) && surfAt(w, at[A.bx + k], at[A.by + k]) !== SURF.fire) { st[S.burn + k] = 0; continue; }
    floorDisc(w, at[A.bx + k], at[A.by + k], 1.25, EL.fire, 1, 1, i);
  }
}
/** One more of them. */
export function dropsPot(w: World, x: number, y: number): void {
  const { state: st, at } = w.bell!;
  let k = 0;
  for (let q = 1; q < BURNS; q++) if (st[S.burn + q] < st[S.burn + k]) k = q;
  st[S.burn + k] = T(11); at[A.bx + k] = x; at[A.by + k] = y;
  note(w, EV.potDrops, x, y);
}
/** What is left of his health, 0 to 1. */
export const cookHp = (w: World): number => { const at = w.bell!.at; return at[A.max] ? at[A.hp] / at[A.max] : 1; };
/** What a bar over the Cook or the troll shows, 0 to 1: their bodies are filled up every tick. 1 while nothing can be done to them; undefined for anybody else. */
export function bellShare(w: World, i: number): number | undefined {
  if (!w.bell || i < MAX_SEATS) return undefined;
  if (isCook(w, i)) return cookShut(w, i) ? 1 : cookHp(w);
  return isTroll(w, i) ? (trollOut(w) || trollEats(w) ? 1 : w.bell.at[A.troll] / BELL.troll.hp) : undefined;
}

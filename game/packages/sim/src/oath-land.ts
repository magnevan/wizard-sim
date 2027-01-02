/**
 * What moves by its own rules on the land of "The oath" (oath-tale.ts has its people and stops as data): the sworn knights, whom nobody
 * kills but who may be beaten, each in the way they ask for; the row of doors on the bridge; and King Sverre's own fight (oath-king.ts) in
 * his hollow, laid out only while somebody is near it.
 *
 * What the story rests on: a beaten knight thanks you, takes his stone on his back and goes up to the hill, and is there in the last fight.
 * One you left standing isn't. Doors that the levy never got there with are missing from the ring.
 *
 * It sits on the trip (trip.ts), which asks oathPhase for the two stops that are fights of their own. Its state is w.oath.land.
 * why: design/2026-12-30-the-oath-on-its-land, code/2026-12-29-a-fight-room-on-a-land
 */
import { ARCH, ARCHETYPES } from './archetypes';
import { BODY, T } from './config';
import type { Deeds } from './deeds';
import { FORM, clearForm, doorNow, doorsLeft, doorsPush, doorsUp, dragged, dropForm, formNow, layForm, moveForm, tickDoors, withDoors, carriesDoor } from './doors';
import { marker, nearest, taleEnded, wayTo, type FolkLine } from './folk';
import { angleDiff, len } from './geom';
import type { Mode, Rest } from './mode';
import { clearWay, wayBy, wayNear } from './nav';
import { along, roadsOf } from './night-road';
import { SWORN, WON_BITS } from './oath-tale';
import { OATH_PHASE, isKing, kingBlocks, kingShut, kingTakes, letsBy, newOath, oathForgets, oathNow, oathOn, oathSleeps, setOath, tickOath, type OathSite } from './oath-king';
import { MARCH, drumWaits, marches } from './oath-march';
import { oathSite } from './oath';
import { markerOf } from './room';
import { spawnAlly, spawnEnemy } from './spawn';
import { giveStory } from './story-gift';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { STOPS, STOP_PHASE, STOP_SLOTS } from './trip-stops';
import { onScreen } from './wayside';
import { AI, EV, KIND, MAX_BODIES, MAX_SEATS, TEAM, alive, type World } from './world';

export const OATH_LAND = {
  /** u from the hollow's middle that somebody has to be for the king's people to stand there, for the fight to be theirs, and for its words to reach them. */
  near: 85, fights: 48, hears: 50,
  /** A knight's health for one to four wizards, against his kind's own. */
  health: [1, 1.5, 1.9, 2.3] as readonly number[],
  /** s: down on one knee before he gets up once more; and, beaten for good, until he has said his thanks, has his stone on his back, and goes. u/s along the road to the hill. */
  again: 1.8, thanks: 1, lifts: 3.6, goes: 5, walks: 2.1,
  /** The one in the camp: u from him that a goblin leaves you for him, and the share of his health that no goblin gets him below. */
  camp: { reach: 5, keeps: 0.4 },
  /** The knight in the cutting: u from him past which what reaches him meets his gravestone, and the share of it that he feels. */
  stone: 6.5, behind: 0.1,
  /** The brothers: u between them, turns a second that the shield gets round (slower than a wizard who runs round the two of them), turns to either side of it that nothing gets past, and u from the spear that he covers him at all. */
  beside: 1.7, round: 0.06, covers: 0.2, keeps: 3.4,
  /** The knight who counts: strokes to win for one to four wizards, his own; health that counts as a stroke, and s between two; the share of a blow of his that you feel; and s he stands there before he begins again. */
  mine: [9, 11, 13, 15] as readonly number[], his: 9, stroke: 9, rests: 0.55, light: 0.4, anew: 4,
  /** The row on the bridge: doors, u it is seen from, u/s, s at its back until it falls; and who comes up behind you: s to the first, s between, how many times, and how many at once with one wizard. */
  row: { n: 3, lay: 48, sees: 15, pace: 1, breaks: 1.6, first: 8, every: 11, lots: 3, one: 2, leaves: 62 },
  /** The levy who bring doors: u from the first of a file that somebody is as it sets off, u/s it goes, u between two of them, and u it goes at most; u from a wizard that one of them has turned on him, and s from then until he lets go of his door, and up to so many more. */
  file: { sees: 28, pace: 1.15, apart: 1.9, goes: 34 }, turns: 12, lets: 1, more: 0.9,
  /** u from the street that the knights stand there from, once it is over. */
  honour: 55,
  /** u from Yrsa at the way in that she says who has come, and s after she has given away the crown that she speaks of the wedding. */
  counts: 11, wed: 6,
} as const;

const N = SWORN.length;
/** What the land remembers. `won`: a bit for each knight; `began`: the king has been fought; `round`: his; `laid`: his people stand there; `over`: he is dead and she has said so; the line being said, when, who by, and its two numbers; the row's phase, ticks, side it looks to, those who came, ticks at its back, whether it has walked; strokes counted, yours and his, and the clock of each side's last; ticks until he begins again; times he in the cutting has got up; the health counted towards a stroke; per knight his body and what he says; per one who goes up: his body, ticks, and how far along his way he is; the seven in the street; whether the item was given; how far the file at each of the two stops of the levy has gone (1/1000 u); per body ticks since one with a door over his head turned on somebody; the health of the knight in the camp as the last tick left him (1/100); and how many had come (+ 1) when she last said so to somebody at the hill. */
const L = { won: WON_BITS, began: 1, round: 2, laid: 3, over: 4, line: 5, lineAt: 6, who: 7, a: 8, b: 9, row: 10, rowT: 11, side: 12, lots: 13, back: 14, walks: 15, mine: 16, his: 17, mineAt: 18, hisAt: 19, anew: 20, ups: 21, dealt: 22, down: 23, body: 24, up: 24 + N, upT: 24 + 2 * N, honour: 24 + 3 * N, given: 31 + 3 * N, leg: 32 + 3 * N, file: 32 + 4 * N, let: 34 + 4 * N, camp: 34 + 4 * N + MAX_BODIES, told: 35 + 4 * N + MAX_BODIES, size: 36 + 4 * N + MAX_BODIES } as const;
const ROW = { none: 0, stands: 1, walks: 2, over: 3 } as const;
/** Steinar's knight counts out loud. */
const NUMBERS = ['Nought', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen'] as const;
const SAYS = ['', "Nobody passes who can't beat me.", 'Closer, please.', 'Once more. There are more of you.', "Well struck. Now I may go up. I'm not to say to whom.", 'My brother has that side. I have this one.', 'That was both of us. Thank you. We can carry our own.', "That's my stone you're eating off!", 'Thank you. They never even asked.', "When they've gone. I count better in the quiet.", '{a} to {b}.', "{a} to {b}. I'm beaten.", 'Nine. Again.', 'Dead, is he? Then I only need to lose.', "Take this. It never fitted him either.",
  'Only me so far. Five more of us are out on the roads.', '{a} of us so far, with {b} more out on the roads.', "That's all of us.", 'Go in there, and he comes out.', "There's a wedding, {way} of here. Nobody has asked me. I'm going.", "There's a wedding, {way} of here. Nobody has asked us. We're going."] as const;
const Z = { halt: 1, closer: 2, more: 3, struck: 4, sides: 5, both: 6, table: 7, asked: 8, quiet: 9, count: 10, beaten: 11, again: 12, lose: 13, crown: 14, alone: 15, some: 16, all: 17, goin: 18, wed: 19 } as const;
const STANDS = 4.2;

export const newOathLand = (): Int32Array => new Int32Array(L.size);
const q = (w: World): Int32Array => w.oath!.land;
/** Is this a land where the oath is told? (The king's test room has him and none of this.) */
export const inOath = (w: World): boolean => !!w.oath && !!w.trip;
const stopNo = (id: string): number => STOPS.findIndex((s) => s.id === id);
const STOP_OF = SWORN.map((s) => stopNo(s.stop)), HOLLOW = stopNo('hollow'), BRIDGE = stopNo('doorbridge'), STEINAR = stopNo('steinar'), CAMP = stopNo('stonecamp'), DRUMS = stopNo('smallbarrows'), SAVES = [stopNo('whitepath'), stopNo('besieged')];
const phaseOf = (w: World, k: number): number => w.trip!.stops[k * STOP_SLOTS];
const bits = (n: number): number => { let c = 0; for (let v = n; v; v &= v - 1) c++; return c; };
/** How many knights stand with Yrsa, and how many doors never got to the hill. */
export const knightsWon = (w: World): number => (inOath(w) ? bits(q(w)[L.won]) : 0);
export const doorsSaved = (w: World): number => (inOath(w) ? SAVES.filter((k) => k >= 0 && phaseOf(w, k) === STOP_PHASE.won).length : 0);
const up = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard && !w.bodies.downed[s];
function party(w: World): number { let n = 0; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) n++; return Math.max(1, Math.min(4, n)); }
const by = (list: readonly number[], w: World): number => list[party(w) - 1];
/** u from a point to the nearest wizard, up or down. */
function off(w: World, x: number, y: number): number { let d = Infinity; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) d = Math.min(d, len(w.bodies.x[s] - x, w.bodies.y[s] - y)); return d; }
function say(w: World, line: number, who: number, a = 0, b = 0): void { const n = q(w); n[L.line] = line; n[L.lineAt] = w.clock[0]; n[L.who] = who + 1; n[L.a] = a; n[L.b] = b; }

// ---- the sworn knights

/** Sworn knight k's body while he has something to fight about, or -1. */
export function swornBody(w: World, k: number): number { const i = q(w)[L.body + k] - 1; return i >= MAX_SEATS && w.bodies.kind[i] === KIND.enemy ? i : -1; }
const swornOf = (w: World, i: number): number => { if (!inOath(w) || i < MAX_SEATS || !w.trip!.stop[i]) return -1; for (let k = 0; k < N; k++) if (q(w)[L.body + k] === i + 1) return k; return -1; };
function find(w: World, k: number): number {
  const had = swornBody(w, k), t = w.trip!;
  if (had >= 0 && t.stop[had] === STOP_OF[k] + 1 && t.place[had] === SWORN[k].n) return had;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] === KIND.enemy && t.stop[i] === STOP_OF[k] + 1 && t.place[i] === SWORN[k].n) return i;
  return -1;
}
/** Is he on one knee, about to get up once more? */
const kneels = (w: World, k: number): boolean => k === 0 && q(w)[L.down] > 0;
/** Does he in the cutting, knight 0, have his stone before him? As long as nobody has come near. */
export const behindStone = (w: World, i: number): boolean => swornOf(w, i) === 0 && !kneels(w, 0) && off(w, w.bodies.x[i], w.bodies.y[i]) > OATH_LAND.stone;
/** Is Steinar's knight waiting: for the levy to be gone, or to begin again? */
const waits = (w: World, k: number): boolean => k === 4 && (q(w)[L.anew] > 0 || levyLeft(w));
function levyLeft(w: World): boolean { const t = w.trip!; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (t.stop[i] === STEINAR + 1 && t.place[i] !== SWORN[4].n && w.bodies.kind[i] === KIND.enemy && alive(w, i)) return true; return false; }
/** Does knight i turn away what comes from (x, y)? The brother's shield, and he in the camp, who bats bolts out of the air while he isn't in the middle of a blow. */
function turnsAway(w: World, i: number, dx: number, dy: number): boolean {
  const k = swornOf(w, i), b = w.bodies;
  if (k === 1) {
    const s = swornBody(w, 2);
    if (s < 0 || b.frozen[s] || b.stun[s] || b.down[s] || len(b.x[s] - b.x[i], b.y[s] - b.y[i]) > OATH_LAND.keeps) return false;
    return Math.abs(angleDiff(atan2Turns(b.y[s] - b.y[i], b.x[s] - b.x[i]), atan2Turns(dy, dx))) < OATH_LAND.covers;
  }
  return k === 3 && b.ai[i] === AI.approach && !b.frozen[i] && !b.stun[i] && !b.down[i] && Math.abs(angleDiff(b.face[i], atan2Turns(dy, dx))) < 0.2;
}
function shares(w: World, i: number, src: number): number {
  const b = w.bodies;
  if (i < MAX_SEATS) return src >= MAX_SEATS && swornOf(w, src) === 4 ? OATH_LAND.light : 1;
  const k = swornOf(w, i);
  if (k < 0) return 1;
  if (src < 0 || src >= MAX_BODIES) return k === 2 && swornBody(w, 1) >= 0 ? 0 : 1;
  const x = b.x[src] - b.x[i], y = b.y[src] - b.y[i];
  if (k === 0) return len(x, y) > OATH_LAND.stone ? OATH_LAND.behind : 1;
  if (k === 2) return swornBody(w, 1) >= 0 ? 0 : 1; // (nothing hurts whoever stands behind that shield: it is his brother you have to reach)
  return turnsAway(w, i, x, y) ? 0 : 1;
}
/** Where a sworn knight stands who isn't after anybody: the brother with the shield between the other and whoever is nearest, and Steinar's while he waits. */
function rests(w: World, i: number): Rest | undefined {
  const k = swornOf(w, i), b = w.bodies;
  if (k === 0 && kneels(w, 0)) return [b.x[i], b.y[i]];
  if (k === 4 && waits(w, 4)) { const m = marker(w, 'steinar-0'); return m && [m.x, m.y, 0.6]; }
  if (k !== 2) return undefined;
  const s = swornBody(w, 1);
  if (s < 0 || phaseOf(w, STOP_OF[2]) !== STOP_PHASE.fight) return undefined;
  const [to] = nearest(w, b.x[s], b.y[s]);
  if (to < 0) return undefined;
  // (round his brother and not through him, at his own pace; a wall that somebody has cast between them stops him)
  const now = atan2Turns(b.y[i] - b.y[s], b.x[i] - b.x[s]), want = atan2Turns(b.y[to] - b.y[s], b.x[to] - b.x[s]), turn = Math.max(-0.12, Math.min(0.12, angleDiff(want, now))), a = now + turn, r = OATH_LAND.beside + b.r[s];
  const x = b.x[s] + cosTurns(a) * r, y = b.y[s] + sinTurns(a) * r;
  return clearWay(w, b.x[i], b.y[i], x, y) ? [x, y, Math.min(1, (OATH_LAND.round * 6.28 * r) / ARCHETYPES[b.arch[i]].speed), want] : [b.x[i], b.y[i], 1, want];
}
/** Knight k is beaten: on one knee, and nobody's enemy any more. */
function beaten(w: World, k: number, i: number): void {
  const b = w.bodies, n = q(w), x = b.x[i], y = b.y[i], face = b.face[i];
  b.kind[i] = KIND.none; w.trip!.stop[i] = w.trip!.place[i] = 0; n[L.body + k] = 0;
  n[L.won] |= 1 << k;
  const a = spawnAlly(w, ARCH.oathKnight, x, y, { face });
  n[L.up + k] = a + 1; n[L.upT + k] = 0; n[L.leg + k] = -1;
  w.events.push({ tick: w.clock[0], kind: 'note', who: a, x, y, ev: EV.knightYields });
}
/** His last words here. */
const THANKS = [Z.struck, Z.both, 0, Z.asked, Z.beaten] as const;
/** The way of each of them up to the hill: along the roads, and on foot from the last of them. It follows from the land alone. */
let laidWays: { def: World['def']; ways: readonly (readonly { x: number; y: number }[])[] } | undefined;
function wayUp(w: World, k: number): readonly { x: number; y: number }[] {
  if (laidWays?.def !== w.def) {
    const hill = markerOf(w.def, 'hollow')!, roads = roadsOf(w.def), foot = { x: hill.x, y: hill.y + 40 };
    laidWays = { def: w.def, ways: SWORN.map((s) => { const from = markerOf(w.def, s.stop); return [...(from ? along(roads, from, { id: '', ...foot }) : []), foot]; }) };
  }
  return laidWays.ways[k];
}
/** u along his way between the spots that one who was lured far off it walks back to: few, as each is searched for over the land once. why: code/2027-01-02-a-knight-finds-his-way-back */
const BACK = 30;
/** u of his way that he looks ahead. */
const LOOKS = 13;
const wayLong = (way: readonly { x: number; y: number }[]): number => way.reduce((sum, m, k) => sum + (k ? len(m.x - way[k - 1].x, m.y - way[k - 1].y) : 0), 0);
const point = (way: readonly { x: number; y: number }[], u: number): [number, number] => { const [x, y] = onWay(way, u); return [x, y]; };
/** Those who have been beaten: thanks, his stone on his back, and off to the hill by the road, for as long as anybody can see him. Nobody sees one of them come or go but on his feet. */
function tickUp(w: World): void {
  const b = w.bodies, n = q(w), o = OATH_LAND;
  wayUp(w, 0); // (laid as the land begins, not in the middle of a fight)
  for (let k = 0; k < N; k++) {
    const i = n[L.up + k] - 1;
    if (i < 0) continue;
    if (b.kind[i] !== KIND.ally || b.arch[i] !== ARCH.oathKnight) { n[L.up + k] = 0; continue; }
    const t = ++n[L.upT + k];
    if (t === T(o.thanks) && THANKS[k]) { if (k === 4) say(w, Z.beaten, i, n[L.mine], n[L.his]); else say(w, THANKS[k], i); }
    if (t < T(o.goes) + (k === 2 ? 40 : 0)) continue;
    if (!onScreen(w, b.x[i], b.y[i])) { b.kind[i] = KIND.none; n[L.up + k] = 0; continue; }
    // (his own way is laid already: from the u of it nearest him on, to the furthest bit of it that he sees)
    const way = wayUp(w, k), at = (u: number): number => { const [x, y] = onWay(way, u); return len(x - b.x[i], y - b.y[i]); };
    const from = Math.max(0, n[L.leg + k]), to = n[L.leg + k] < 0 ? Math.ceil(wayLong(way)) : from + LOOKS;
    let leg = from; for (let u = from; u <= to; u++) if (at(u) < at(leg)) leg = u;
    n[L.leg + k] = leg;
    let ahead = LOOKS; while (ahead > 1 && !clearWay(w, b.x[i], b.y[i], ...point(way, leg + ahead))) ahead -= 2;
    const seen = ahead > 1, [tx, ty] = point(way, seen ? leg + ahead : Math.ceil((leg + 1) / 6) * 6), [x, y] = seen ? [tx, ty] : wayBy(w, i, tx, ty) ?? wayNear(w, i, ...point(way, Math.ceil((leg + 1) / BACK) * BACK)), dx = x - b.x[i], dy = y - b.y[i], d = len(dx, dy);
    if (d < 0.05) continue;
    let ux = dx / d, uy = dy / d;
    // (a wizard who stands in his way is walked round: by the same side all the way, unless something stands there)
    const [s, near] = nearest(w, b.x[i], b.y[i]);
    if (s >= 0 && near < b.r[i] + 1.1) {
      const sx = (b.x[s] - b.x[i]) / (near || 1), sy = (b.y[s] - b.y[i]) / (near || 1), side = clearWay(w, b.x[i], b.y[i], b.x[i] - sy * 1.6, b.y[i] + sx * 1.6) ? 1 : -1;
      if (sx * ux + sy * uy > 0.1) { ux = -sy * side; uy = sx * side; }
    }
    const turn = angleDiff(atan2Turns(uy, ux), b.face[i]), face = b.face[i] + Math.max(-0.012, Math.min(0.012, turn)), v = (o.walks * BODY.pace) / 60;
    b.face[i] = face - Math.floor(face);
    b.x[i] += ux * v; b.y[i] += uy * v;
  }
}
/** u along that way that the first of a file waits on the road, where nothing else says. */
const FIRST = 12;
/** The levy's own way to the hill from each of the two stops they bring doors from. It follows from the land alone. */
let laidFiles: { def: World['def']; ways: readonly { pts: readonly { x: number; y: number }[]; from: number }[] } | undefined;
function fileOf(w: World, k: number): { pts: readonly { x: number; y: number }[]; from: number } {
  if (laidFiles?.def !== w.def) {
    const hill = markerOf(w.def, 'hollow')!, roads = roadsOf(w.def), foot = { x: hill.x, y: hill.y + 40 };
    laidFiles = { def: w.def, ways: ['whitepath', 'besieged'].map((id, c) => {
      // (from the village by the road they came by, from where the first of them stand)
      const m = markerOf(w.def, id), to = (c && markerOf(w.def, `before-${id}`)) || { id: '', ...foot }, pts = m ? [...along(roads, m, to), to] : [];
      const at = c ? markerOf(w.def, 'raid-0') : undefined; let from = FIRST, best = Infinity;
      if (at) for (let d = 0; d < 60; d++) { const [x, y] = onWay(pts, d), e = len(x - at.x, y - at.y); if (e < best) { best = e; from = d; } }
      return { pts, from };
    }) };
  }
  return laidFiles.ways[k];
}
/** The point `d` u along a line, and the way it goes there. */
function onWay(pts: readonly { x: number; y: number }[], d: number): [number, number, number] {
  for (let n = 1; n < pts.length; n++) {
    const p = pts[n - 1], q = pts[n], l = len(q.x - p.x, q.y - p.y) || 1;
    if (d <= l || n === pts.length - 1) { const u = Math.min(1, d / l); return [p.x + (q.x - p.x) * u, p.y + (q.y - p.y) * u, atan2Turns(q.y - p.y, q.x - p.x)]; }
    d -= l;
  }
  return pts.length ? [pts[0].x, pts[0].y, 0] : [0, 0, 0];
}
/** Which of the two stops body i walks in file at, and how many go before him; or null for anybody else. */
function inFile(w: World, i: number): { k: number; before: number } | null {
  const k = SAVES.indexOf(w.trip!.stop[i] - 1), n = w.trip!.place[i];
  if (k < 0 || w.bodies.kind[i] !== KIND.enemy || phaseOf(w, SAVES[k]) !== STOP_PHASE.laid) return null;
  const s = STOPS[SAVES[k]], crew = (q: number): number => (q < s.who.length ? s.who[q] : s.more[(q - s.who.length) % s.more.length])[2];
  if (n >= 200 || crew(n) !== 0) return null; // (from 200 on: whoever a runner fetched, trip.ts HELPERS)
  let before = 0; for (let q = 0; q < n; q++) if (crew(q) === 0) before++;
  return { k, before };
}
/** Is the file at stop k on its way: has somebody come near, and has it any way left to go? */
function filesOff(w: World, k: number): boolean {
  const { pts, from } = fileOf(w, k), gone = q(w)[L.file + k];
  if (pts.length < 2 || gone >= OATH_LAND.file.goes * 1000) return false;
  const [x, y] = onWay(pts, from + gone / 1000);
  return nearest(w, x, y)[1] < OATH_LAND.file.sees;
}
/** Where one in the file is now, for as long as nobody there has noticed anybody. */
function filePlace(w: World, i: number): Rest | undefined {
  const f = inFile(w, i);
  if (!f) return undefined;
  const { pts, from } = fileOf(w, f.k);
  if (pts.length < 2) return undefined;
  const b = w.bodies, d = Math.max(0, from + q(w)[L.file + f.k] / 1000 - f.before * OATH_LAND.file.apart), [x, y, a] = onWay(pts, d);
  if (!filesOff(w, f.k)) return [x, y, 1, a];
  // (at the file's own pace towards a point ahead of his place, a little faster or slower as he is behind it or past it)
  const [tx, ty] = onWay(pts, d + 1.5), late = len(tx - b.x[i], ty - b.y[i]) - 1.5;
  return [tx, ty, (OATH_LAND.file.pace / (ARCHETYPES[b.arch[i]].speed * b.speedMult[i])) * Math.max(0.5, Math.min(1.8, 1 + late * 0.6)), a];
}
/** The files set off up to the hill as somebody comes near, and those who have turned on a wizard let go of what they carry. */
function tickLevy(w: World): void {
  const n = q(w), b = w.bodies, o = OATH_LAND;
  for (let k = 0; k < SAVES.length; k++) {
    if (phaseOf(w, SAVES[k]) !== STOP_PHASE.laid) { if (phaseOf(w, SAVES[k]) === STOP_PHASE.ahead) n[L.file + k] = 0; continue; }
    if (filesOff(w, k)) n[L.file + k] += Math.round((o.file.pace * BODY.pace * 1000) / 60);
  }
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    const k = w.trip!.stop[i] - 1;
    if (b.kind[i] !== KIND.enemy || !SAVES.includes(k)) continue;
    if (phaseOf(w, k) === STOP_PHASE.laid) n[L.let + i] = 0;
    else if (n[L.let + i] || b.ai[i] !== AI.approach || nearest(w, b.x[i], b.y[i])[1] < o.turns) n[L.let + i] = Math.min(T(9), n[L.let + i] + 1);
  }
}
/** A stroke counted: he says how it stands. */
function counts(w: World, i: number, yours: boolean): void {
  const n = q(w), o = OATH_LAND, at = yours ? L.mineAt : L.hisAt;
  if (n[at] && w.clock[0] - n[at] < T(o.rests)) return;
  n[at] = w.clock[0]; n[yours ? L.mine : L.his]++;
  if (n[L.his] >= o.his) { say(w, Z.again, i); n[L.mine] = n[L.his] = 0; n[L.anew] = T(o.anew); return; }
  if (n[L.mine] < by(o.mine, w)) say(w, Z.count, i, n[L.mine], n[L.his]);
}
function tickSworn(w: World): void {
  const b = w.bodies, n = q(w), o = OATH_LAND;
  for (let k = 0; k < N; k++) {
    const phase = phaseOf(w, STOP_OF[k]);
    if (phase !== STOP_PHASE.laid && phase !== STOP_PHASE.fight) { if (k === 4 && phase === STOP_PHASE.ahead) n[L.mine] = n[L.his] = n[L.anew] = 0; if (!k && phase === STOP_PHASE.ahead) n[L.ups] = n[L.down] = 0; n[L.body + k] = 0; continue; }
    const i = find(w, k);
    if (i < 0) { n[L.body + k] = 0; continue; }
    if (n[L.won] & (1 << k)) { b.kind[i] = KIND.none; w.trip!.stop[i] = 0; n[L.body + k] = 0; continue; } // (one who has gone up isn't here a second time)
    if (n[L.body + k] !== i + 1) { n[L.body + k] = i + 1; b.maxHp[i] = b.hp[i] = ARCHETYPES[b.arch[i]].hp * by(o.health, w); n[L.dealt] = 0; if (k === 3) b.team[i] = TEAM.strays; }
    const fights = phase === STOP_PHASE.fight, [, near] = nearest(w, b.x[i], b.y[i]);
    if (k === 0) {
      if (fights && !n[L.ups] && near < 16 && !n[L.dealt]) { n[L.dealt] = 1; say(w, taleEnded(w) ? Z.lose : Z.halt, i); }
      if (n[L.down] && !--n[L.down]) b.hp[i] = b.maxHp[i];
      if (b.hp[i] <= 1 && !n[L.down]) {
        if (n[L.ups] < party(w) - 1) { n[L.ups]++; n[L.down] = T(o.again); say(w, Z.more, i); } else beaten(w, k, i);
      }
      continue;
    }
    if (k === 4) {
      // (the levy that wanted the door has been sent home with the rest)
      if (taleEnded(w) && phase === STOP_PHASE.laid) for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (w.trip!.stop[j] === STEINAR + 1 && j !== i && b.kind[j] === KIND.enemy) { b.kind[j] = KIND.none; w.trip!.stop[j] = 0; }
      // (his strength isn't what is counted)
      if (waits(w, 4)) { b.hp[i] = b.maxHp[i]; if (n[L.anew]) n[L.anew]--; else if (fights && near < 12 && n[L.line] !== Z.quiet && w.clock[0] - n[L.lineAt] > T(9)) say(w, Z.quiet, i); continue; }
      if (fights || (taleEnded(w) && near < 9)) w.trip!.stops[STEINAR * STOP_SLOTS + 1] |= 1 << 1; // (his crew is up: trip.ts SS.up)
      if (n[L.mine] >= by(o.mine, w)) beaten(w, k, i);
      continue;
    }
    if (k === 1 && fights && near < 14 && !n[L.dealt]) { n[L.dealt] = 1; say(w, taleEnded(w) ? Z.lose : Z.sides, i); }
    if (k === 3 && fights && near < 16 && !n[L.dealt]) { n[L.dealt] = 1; say(w, Z.table, i); }
    if (b.hp[i] > 1) continue;
    if (k === 1) { const s = swornBody(w, 2); beaten(w, 1, i); if (s >= 0) beaten(w, 2, s); } else beaten(w, k, i);
  }
}
/** At the end of a tick, with everything that landed in it: what counts as a stroke at Steinar's, and who hears that they are too far off. */
function tally(w: World): void {
  const b = w.bodies, n = q(w), i = swornBody(w, 4), o = OATH_LAND;
  if (i >= 0 && !waits(w, 4)) {
    n[L.dealt] += Math.round((b.maxHp[i] - b.hp[i]) * 10); b.hp[i] = b.maxHp[i];
    if (n[L.dealt] >= o.stroke * 10) { n[L.dealt] = 0; counts(w, i, true); }
    for (const e of w.events) if (e.kind === 'hit' && e.who < MAX_SEATS && e.who >= 0 && (e.by === i || e.src === i)) counts(w, i, false);
  }
  // (goblins wear him in the camp down, but he goes on one knee for a wizard only)
  const h = swornBody(w, 3), least = h < 0 ? 0 : b.maxHp[h] * o.camp.keeps;
  if (h >= 0 && b.hp[h] < least) {
    let theirs = 0, yours = 0;
    for (const e of w.events) if (e.kind === 'hit' && e.who === h) { const src = e.by ?? e.src ?? -1; if (src >= MAX_SEATS && src < MAX_BODIES) theirs += e.amount ?? 0; else yours += e.amount ?? 0; }
    // (what a blow takes past his last health isn't his to get back: never more than he had, less what a wizard did)
    if (theirs > 0) b.hp[h] = Math.max(b.hp[h], Math.min(least, b.hp[h] + theirs, (n[L.camp] ? n[L.camp] / 100 : least) - yours));
  }
  n[L.camp] = h < 0 ? 0 : Math.round(b.hp[h] * 100);
  const c = swornBody(w, 0);
  if (c >= 0 && n[L.line] !== Z.closer && behindStone(w, c)) for (const e of w.events) if (e.kind === 'hit' && e.who === c && w.clock[0] - n[L.lineAt] > T(2)) { say(w, Z.closer, c); break; }
}
/** Is he in the camp up, and out to get his stone back? The goblins at his table and he go for one another as much as for you: he for whoever is nearest, they for him when he is close. why: design/2026-12-30-the-oath-on-its-land */
function feuds(w: World, i: number, t: number): boolean {
  if (!inOath(w) || phaseOf(w, CAMP) !== STOP_PHASE.fight) return false;
  const h = swornBody(w, 3), other = i === h ? t : t === h ? i : -1, b = w.bodies;
  if (h < 0 || other < 0 || w.trip!.stop[other] !== CAMP + 1 || !(w.trip!.stops[CAMP * STOP_SLOTS + 1] & (1 << 1))) return false;
  return i === h || len(b.x[i] - b.x[t], b.y[i] - b.y[t]) < OATH_LAND.camp.reach;
}
/** What flies at the knight in the camp he bats away, with the flat of his sword: at whoever is before him, a goblin or you. */
function bats(w: World): void {
  const i = swornBody(w, 3), m = w.missiles, b = w.bodies;
  if (i < 0 || phaseOf(w, CAMP) !== STOP_PHASE.fight) return;
  for (let j = 0; j < m.alive.length; j++) {
    if (!m.alive[j] || m.owner[j] === i || m.wait[j]) continue;
    const dx = m.x[j] - b.x[i], dy = m.y[j] - b.y[i], d = len(dx, dy);
    if (d > b.r[i] + 1.1 || dx * m.vx[j] + dy * m.vy[j] >= 0 || !turnsAway(w, i, dx, dy)) continue;
    // (back where it came from, a little to one side: he isn't aiming)
    const a = atan2Turns(-m.vy[j], -m.vx[j]) + ((j % 5) - 2) * 0.03, v = len(m.vx[j], m.vy[j]) * 0.8;
    m.vx[j] = cosTurns(a) * v; m.vy[j] = sinTurns(a) * v; m.owner[j] = i;
    w.events.push({ tick: w.clock[0], kind: 'move', who: i, text: 'parry', x: m.x[j], y: m.y[j], look: 0 });
  }
}

// ---- the row on the bridge

interface Row { x: number; y: number; ends: readonly { x: number; y: number }[]; from: readonly { x: number; y: number }[] }
let laidRow: { def: World['def']; row: Row | null } | undefined;
function rowSite(w: World): Row | null {
  if (laidRow?.def !== w.def) { const m = markerOf(w.def, 'doorbridge'), two = (id: string): { x: number; y: number }[] => [0, 1].map((k) => markerOf(w.def, `${id}-${k}`)!); laidRow = { def: w.def, row: m ? { x: m.x, y: m.y, ends: two('doorbridge-end'), from: two('doorbridge-from') } : null }; }
  return laidRow.row;
}
/** How far the row is from the end it goes to, and the way there. */
function goes(w: World, site: Row): readonly [number, number, number] { const f = formNow(w, FORM.row)!, end = site.ends[q(w)[L.side]], dx = end.x - f.x, dy = end.y - f.y, d = len(dx, dy); const ux = cosTurns(f.a), uy = sinTurns(f.a); return [ux, uy, dx * ux + dy * uy > 0 ? d : 0]; }
function atBack(w: World): boolean {
  const f = w.trip && formNow(w, FORM.row), b = w.bodies;
  if (!f) return false;
  for (let s = 0; s < MAX_SEATS; s++) { const x = b.x[s] - f.x, y = b.y[s] - f.y; if (up(w, s) && x * cosTurns(f.a) + y * sinTurns(f.a) < -0.2 && len(x, y) < 12) return true; }
  return false;
}
/** Everybody of the levy who belongs to no stop, near a point, is gone. */
function sweep(w: World, x: number, y: number, r: number): void { const b = w.bodies; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.skeleton && !w.trip!.stop[i] && len(b.x[i] - x, b.y[i] - y) < r) b.kind[i] = KIND.none; }
function rowGone(w: World, site: Row, to: number): void { clearForm(w, FORM.row); sweep(w, site.x, site.y, 60); const n = q(w); n[L.row] = to; n[L.rowT] = n[L.lots] = n[L.back] = 0; }
function tickRow(w: World): void {
  const n = q(w), o = OATH_LAND.row, site = rowSite(w), b = w.bodies;
  if (!site || n[L.row] === ROW.over) return;
  const near = off(w, site.x, site.y);
  if (taleEnded(w) && n[L.row] === ROW.none) { n[L.row] = ROW.over; return; }
  if (n[L.row] === ROW.none) {
    if (near > o.lay) return;
    // (they stand at the far end of it and look at whoever comes: at which end that is, the party decides)
    const [s] = [0, 1].sort((p, r) => off(w, site.ends[p].x, site.ends[p].y) - off(w, site.ends[r].x, site.ends[r].y)), to = site.ends[s], at = site.ends[1 - s], a = atan2Turns(to.y - at.y, to.x - at.x);
    n[L.side] = s; n[L.row] = ROW.stands; n[L.rowT] = n[L.lots] = n[L.back] = 0;
    layForm(w, FORM.row, o.n, at.x + cosTurns(a) * 1.4, at.y + sinTurns(a) * 1.4, a);
    return;
  }
  if (near > o.leaves) { rowGone(w, site, ROW.none); return; }
  const f = formNow(w, FORM.row);
  if (n[L.row] === ROW.stands) { if (f) for (let s = 0; s < MAX_SEATS; s++) if (up(w, s) && len(b.x[s] - f.x, b.y[s] - f.y) < o.sees) n[L.row] = ROW.walks; return; }
  n[L.rowT]++;
  const standing = f ? doorsLeft(w, FORM.row) > 0 : false, from = site.from[n[L.side]];
  if (standing && n[L.lots] < o.lots && n[L.rowT] >= T(o.first + n[L.lots] * o.every) && !onScreen(w, from.x, from.y)) {
    n[L.lots]++;
    const c = o.one - 1 + party(w);
    for (let k = 0; k < c; k++) spawnEnemy(w, ARCH.skeleton, from.x + (k - (c - 1) / 2) * 1.3, from.y + (k % 2), { face: atan2Turns(site.y - from.y, site.x - from.x) });
  }
  if (standing) {
    const [ux, uy, d] = goes(w, site), v = Math.min(d, ((o.pace * BODY.pace) / 60) * dragged(w, FORM.row));
    if (v > 1e-6 && doorsUp(w, FORM.row)) moveForm(w, FORM.row, f!.x + ux * v, f!.y + uy * v, f!.a);
    n[L.back] = atBack(w) ? n[L.back] + 1 : 0;
    if (n[L.back] > T(o.breaks)) dropForm(w, FORM.row, o.n);
    return;
  }
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.skeleton && !w.trip!.stop[i] && alive(w, i) && len(b.x[i] - site.x, b.y[i] - site.y) < 60) return;
  rowGone(w, site, ROW.over);
}

// ---- the king in his hollow

const byHill = (w: World, d: number): boolean => { const { mid } = oathSite(w); return off(w, mid.x, mid.y) < d; };
/** Until somebody goes in, she says who has come and who hasn't, and what going in does: the only warning a party gets that they are early. */
function counted(w: World): void {
  const n = q(w), now = oathNow(w)!, won = knightsWon(w);
  if (now.phase !== OATH_PHASE.waits || now.yrsa < 0 || nearest(w, w.bodies.x[now.yrsa], w.bodies.y[now.yrsa])[1] > OATH_LAND.counts) return;
  const since = w.clock[0] - n[L.lineAt], heard = n[L.line] >= Z.alone && n[L.line] <= Z.all;
  if (n[L.told] !== won + 1) { n[L.told] = won + 1; say(w, !won ? Z.alone : won < N ? Z.some : Z.all, now.yrsa, won + 1, N - won); } else if (heard && since >= T(STANDS)) say(w, Z.goin, now.yrsa);
}
function tickKing(w: World): void {
  const n = q(w), site: OathSite = oathSite(w), near = byHill(w, OATH_LAND.near);
  if (!near) { if (n[L.laid]) { n[L.round] = oathNow(w)!.round; oathSleeps(w); sweep(w, site.mid.x, site.mid.y, 60); n[L.laid] = 0; } return; }
  if (n[L.over]) return;
  if (!n[L.laid]) { n[L.laid] = 1; setOath(w, site, knightsWon(w), !n[L.began], Math.max(1, n[L.round])); }
  if (oathNow(w)!.phase !== OATH_PHASE.waits) n[L.began] = 1; else if (knightsWon(w) !== oathNow(w)!.allies.length - 1) setOath(w, site, knightsWon(w), !n[L.began], Math.max(1, oathNow(w)!.round));
  counted(w);
  if (!tickOath(w, site)) return;
  // he is dead, and she has said so. She gives away the only thing of his that anybody wanted
  n[L.over] = 1;
  const y = oathNow(w)!.yrsa, [s] = y >= 0 ? nearest(w, w.bodies.x[y], w.bodies.y[y]) : [-1];
  if (y >= 0) say(w, Z.crown, y);
  n[L.given] = s + 1;
}
/** How the two stops stand that are fights of their own, or undefined for any other. */
export function oathPhase(w: World, k: number): number | undefined {
  if (!inOath(w)) return undefined;
  const n = q(w), P = STOP_PHASE;
  if (k === BRIDGE) return n[L.row] === ROW.over ? P.won : n[L.row] === ROW.walks ? P.fight : n[L.row] === ROW.stands ? P.laid : P.ahead;
  if (k !== HOLLOW) return undefined;
  return n[L.over] ? P.won : !n[L.laid] ? P.ahead : oathOn(w) && byHill(w, OATH_LAND.fights) ? P.fight : P.laid;
}
/** Would somebody at a point be in the king's fight, or at the row? */
export function oathFight(w: World, x: number, y: number): boolean {
  if (!inOath(w)) return false;
  const site = rowSite(w);
  if (site && q(w)[L.row] === ROW.walks && len(x - site.x, y - site.y) < 40) return true;
  const { mid } = oathSite(w);
  return oathOn(w) && len(x - mid.x, y - mid.y) < OATH_LAND.fights;
}
/** Everybody was down at stop k: it is as it was before the fight, and the king has the wounds he had. */
export function oathAgain(w: World, k: number): void {
  if (!inOath(w)) return;
  const n = q(w), site = rowSite(w);
  if (k === BRIDGE && site) rowGone(w, site, ROW.none);
  if (k === HOLLOW) { setOath(w, oathSite(w), knightsWon(w), false, oathNow(w)!.round); const { mid } = oathSite(w); sweep(w, mid.x, mid.y, 60); }
  if (k === STEINAR) n[L.mine] = n[L.his] = n[L.anew] = 0;
  if (k === STOP_OF[0]) n[L.ups] = n[L.down] = 0;
}

// ---- when it is over

/** For pictures and tests: these knights (bits) are won, and the king is dead unless told otherwise. */
export function devOath(w: World, won: number, over = true): void { const n = q(w); n[L.won] = won; if (over) { n[L.over] = 1; n[L.given] = -1; w.trip!.stops[HOLLOW * STOP_SLOTS] = STOP_PHASE.won; } }

/** Those you beat stand along the street with Yrsa, for as long as the wedding lasts. */
function tickHonour(w: World): void {
  const n = q(w), b = w.bodies, m = marker(w, 'wedding');
  if (!m || !taleEnded(w)) return;
  const d = off(w, m.x, m.y), there = n[L.honour] > 0;
  // (they are there before anybody can see the street)
  if (!there && d < OATH_LAND.honour && [0, 1, 2, 3, 4, 5, 6].every((k) => { const p = marker(w, `honour-${k}`); return !p || !onScreen(w, p.x, p.y); })) {
    // (she takes the first place, across from the first of them)
    for (let k = 0, at = 0; k <= N; k++) {
      if (k && !(n[L.won] & (1 << (k - 1)))) continue;
      const p = marker(w, `honour-${at}`)!, over = marker(w, `honour-${at ^ 1}`) ?? m; // (each looks at whoever stands across the street)
      const i = spawnAlly(w, k ? ARCH.oathKnight : ARCH.yrsa, p.x, p.y, { face: atan2Turns(over.y - p.y, over.x - p.x) });
      n[L.honour + at++] = i + 1;
    }
  } else if (there && d > OATH_LAND.honour + 14) for (let k = 0; k < 7; k++) { const i = n[L.honour + k] - 1; if (i >= 0 && b.kind[i] === KIND.ally) b.kind[i] = KIND.none; n[L.honour + k] = 0; }
}

/** Who has been beaten, that the row on the bridge is down, how far the king had got, and whether his crown has been given away. */
const OATH_DEEDS: Deeds = {
  id: 'oath',
  keep: (w) => { const n = q(w); return { won: n[L.won], began: n[L.began], round: n[L.laid] ? oathNow(w)!.round : n[L.round], over: n[L.over], given: n[L.given] < 0 ? MAX_SEATS + 1 : n[L.given], row: n[L.row] === ROW.over ? 1 : 0 }; },
  bring: (w, had) => {
    const n = q(w), given = had('given');
    n[L.won] = had('won') & ((1 << N) - 1); n[L.began] = Math.min(1, had('began')); n[L.round] = Math.min(3, had('round')); n[L.over] = Math.min(1, had('over'));
    n[L.given] = given > MAX_SEATS ? -1 : given; n[L.row] = had('row') ? ROW.over : ROW.none;
  },
};

function tickLand(w: World): void {
  const n = q(w);
  tickSworn(w); tickUp(w); bats(w); tickRow(w); tickKing(w); tickHonour(w); tickLevy(w);
  if (n[L.given] > 0 && taleEnded(w)) { giveStory(w, n[L.given] - 1); n[L.given] = -1; }
  if (n[L.line] === Z.crown && w.clock[0] - n[L.lineAt] === T(OATH_LAND.wed) && marker(w, 'wedding')) say(w, n[L.won] ? Z.wed + 1 : Z.wed, n[L.who] - 1);
  const now = oathNow(w)!;
  tickDoors(w, (f) => (f === FORM.ring ? (now.phase !== OATH_PHASE.walks && now.phase !== OATH_PHASE.through) || now.dazed || now.shoves > 0 : n[L.row] !== ROW.walks));
}

// ---- for whoever draws and tells it

/** One who has been beaten and goes up: which of them, his body, s since, and whether his stone is on his back. */
export interface GoesUp { readonly k: number; readonly id: string; readonly i: number; readonly t: number; readonly carries: boolean }
export function goesUp(w: World): GoesUp[] {
  const out: GoesUp[] = [];
  if (inOath(w)) for (let k = 0; k < N; k++) { const i = q(w)[L.up + k] - 1; if (i >= 0) { const t = q(w)[L.upT + k] / 60; out.push({ k, id: SWORN[k].id, i, t, carries: t > OATH_LAND.lifts }); } }
  return out;
}
/** Is knight k up at the hill, or on his way? */
export const hasGone = (w: World, k: number): boolean => inOath(w) && !!(q(w)[L.won] & (1 << k));
/** Which sworn knight body i is, or -1; and those in the street afterwards. */
export const swornNo = (w: World, i: number): number => swornOf(w, i);
export const inHonour = (w: World, i: number): boolean => { if (inOath(w)) for (let k = 0; k < 7; k++) if (q(w)[L.honour + k] === i + 1) return true; return false; };
/** Is the knight in the cutting on one knee, about to get up? */
export const oathKneels = (w: World, i: number): boolean => swornOf(w, i) === 0 && kneels(w, 0);
/** The strokes at Steinar's: yours, those you need, and his. */
export const strokes = (w: World): { mine: number; need: number; his: number } | null => (inOath(w) && swornBody(w, 4) >= 0 && phaseOf(w, STEINAR) === STOP_PHASE.fight && !levyLeft(w) ? { mine: q(w)[L.mine], need: by(OATH_LAND.mine, w), his: q(w)[L.his] } : null);
/** The drummer at the small barrows: his body, s since he last struck, and whether he drums. He does before anybody comes, too: that is what is heard from the road. */
export function landDrum(w: World): { drummer: number; beat: number; on: boolean } | null {
  if (!inOath(w) || (phaseOf(w, DRUMS) !== STOP_PHASE.fight && phaseOf(w, DRUMS) !== STOP_PHASE.laid)) return null;
  const b = w.bodies, t = w.trip!;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (t.stop[i] === DRUMS + 1 && b.arch[i] === ARCH.deadDrummer && b.kind[i] === KIND.enemy && b.hp[i] > 0) return { drummer: i, beat: (w.clock[0] % T(MARCH.drums.beat)) / 60, on: !b.frozen[i] && !b.stun[i] && !b.down[i] };
  return null;
}
/** Is body i one of the levy on its way to the hill with somebody's door over its head? He keeps it until he has turned on somebody, a second or two into the fight or as he strikes. */
export function bringsDoor(w: World, i: number): boolean {
  if (!inOath(w) || w.bodies.kind[i] !== KIND.enemy || w.bodies.hp[i] <= 0 || w.bodies.arch[i] !== ARCH.skeleton || w.trip!.place[i] % 2 !== 1) return false;
  const k = w.trip!.stop[i] - 1, o = OATH_LAND;
  if (k < 0 || !SAVES.includes(k)) return false;
  return phaseOf(w, k) === STOP_PHASE.laid || (phaseOf(w, k) === STOP_PHASE.fight && w.bodies.ai[i] === AI.approach && q(w)[L.let + i] < T(o.lets + (o.more * ((w.trip!.place[i] >> 1) % 4)) / 3));
}
/** Are the king's words and hints anything to one of these seats? In his test room they are to all. */
export function nearOath(w: World, seats: readonly number[]): boolean {
  if (!w.oath || !w.trip) return !!w.oath;
  if (!q(w)[L.laid]) return false;
  const { mid } = oathSite(w);
  return seats.some((s) => len(w.bodies.x[s] - mid.x, w.bodies.y[s] - mid.y) < OATH_LAND.hears);
}
export function oathLandLine(w: World, seats: readonly number[]): FolkLine | undefined {
  if (!inOath(w)) return undefined;
  const n = q(w), b = w.bodies, i = n[L.who] - 1, line = n[L.line];
  if (!line || i < MAX_SEATS || b.kind[i] === KIND.none || w.clock[0] - n[L.lineAt] > T(STANDS) || !seats.some((s) => len(b.x[s] - b.x[i], b.y[s] - b.y[i]) < 26)) return undefined;
  return { key: `oath-${line}-${n[L.lineAt]}`, who: b.arch[i] === ARCH.yrsa ? 'Yrsa' : 'A sworn knight', text: SAYS[line].replace('{a}', NUMBERS[Math.min(15, n[L.a])]).replace('{b}', NUMBERS[Math.min(15, n[L.b])].toLowerCase()).replace('{way}', wayTo(w, 'hollow', { at: 'wedding' })), body: i, at: [b.x[i], b.y[i]] };
}

/** A road that may have the oath on it. */
export function withOath(m: Mode): Mode {
  const here = (w: World): boolean => !!markerOf(w.def, 'tale-oath') && !!markerOf(w.def, 'hollow-0');
  const d = withDoors(m, (w, i, k) => { const door = doorNow(w, k); return !!door && door.form === FORM.row && carriesDoor(w, i) === k && atBack(w); });
  return {
    ...d,
    state: (w, opts) => { if (here(w)) { d.state!(w, opts); w.oath = newOath(); } else m.state?.(w, opts); },
    director: (w) => { m.director(w); if (inOath(w)) tickLand(w); },
    late: (w) => { m.late?.(w); if (inOath(w)) { doorsPush(w); tally(w); } },
    pools: (w) => [...(d.pools?.(w) ?? []), ...(w.oath ? [w.oath] : [])],
    deeds: (w) => [...(d.deeds?.(w) ?? []), ...(inOath(w) ? [OATH_DEEDS] : [])],
    unhurt: (w, i) => (!!w.oath && i >= MAX_SEATS && (kingShut(w, i) || drumWaits(w, i) || (inOath(w) && (oathKneels(w, i) || (swornOf(w, i) === 4 && waits(w, 4)))))) || (d.unhurt?.(w, i) ?? false),
    share: (w, i, src, els, at, scale, spell) => (w.oath ? (isKing(w, i) ? kingTakes(w, i, src) : shares(w, i, src)) : 1) * (d.share?.(w, i, src, els, at, scale, spell) ?? 1),
    blocks: (w, i, x, y) => (!!w.oath && (kingBlocks(w, i, x, y) || turnsAway(w, i, -x, -y))) || (d.blocks?.(w, i, x, y) ?? false),
    planted: (w, i) => (marches(w, i) && !(w.bodies.kx[i] || w.bodies.ky[i])) || inHonour(w, i) || (d.planted?.(w, i) ?? false),
    passes: (w, i) => (i < MAX_SEATS && w.bodies.downed[i] > 0 && !!w.oath && oathOn(w)) || (inOath(w) && letsBy(w, oathSite(w), i)) || (d.passes?.(w, i) ?? false),
    spares: (w, i) => (!!w.oath && (isKing(w, i) || swornOf(w, i) >= 0)) || (d.spares?.(w, i) ?? false),
    onSpawn: (w, i) => { d.onSpawn?.(w, i); if (w.oath) { oathForgets(w, i); const n = w.oath.land; n[L.let + i] = 0; for (let k = 0; k < N; k++) { if (n[L.body + k] === i + 1) n[L.body + k] = 0; if (n[L.up + k] === i + 1) n[L.up + k] = 0; } for (let k = 0; k < 7; k++) if (n[L.honour + k] === i + 1) n[L.honour + k] = 0; } },
    enemies: { ...d.enemies, feuds: (w, i, t) => feuds(w, i, t) || d.enemies?.feuds?.(w, i, t) === true, restAt: (w, i) => (w.oath ? (marches(w, i) ? [w.bodies.x[i], w.bodies.y[i]] : inOath(w) ? rests(w, i) ?? filePlace(w, i) : undefined) : undefined) ?? d.enemies?.restAt?.(w, i) },
  };
}

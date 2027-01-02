/**
 * Someone you follow (docs/explorations/2026-12-22-opening-made-clear.md): the young guard from the start court to the
 * guards' yard, the orderly from the yard down to the infirmary, and one of the battery's gate people west along the
 * returning glass. Each walks a route of markers (`<prefix><n>`,
 * tools/kit/worlds/opening.world.json) ahead of the hindmost wizard who is playing:
 *
 *   COMING  (the guard) the court's lamps have burst: he runs up the walk to fetch you. (Whoever leads west) the sergeant
 *           is saying where the wall is still open: they run up from the gate past the crystal, and wait there to be seen.
 *   LEAD    goes LEAD.ahead u along the route past the hindmost and keeps that far on at the hindmost's own pace: sets off
 *           as you do, stops as you do, and looks back and waves once you have stood a while. Never past thorns that close
 *           the way while they do, and past them as soon as they are cut. Whoever runs ahead of them is left to the arrow (client view3d/guide.ts).
 *   BACK    nobody has gained LEAD.gained u in LEAD.dawdle s: they come back and call, and lead on once you move.
 *   THERE   at the route's end, with a wizard by them.
 *   OFF     not in this run: a start past their walk.
 *
 * Their bodies are allies: a blade only nudges one (with a flinch and a scolding), nothing takes their last health, and
 * no enemy rule is theirs. All of it lives in w.guide and runs inside step().
 * why: code/2026-12-22-guide-in-the-sim, code/2026-12-23-guides-keep-your-pace
 */
import { ARCH, ARCHETYPES } from './archetypes';
import { siteOf } from './battery';
import { GLASS } from './battery-glass';
import { letGo } from './battery-guard';
import type { Blow } from './blows';
import { BS } from './bout';
import { BODY, T } from './config';
import { DRUM_PHASE, DS, drumOver } from './drum';
import { turnToward } from './enemies';
import { gateFightOn, gateSpot } from './gate-fight';
import { len } from './geom';
import type { PlayerInput } from './input';
import type { Checkpoint, Mode } from './mode';
import { orderlyPlace } from './orderly';
import { ROAD, roadGroups, roadKnots } from './road';
import type { RoomDef } from './room';
import { spawnAlly } from './spawn';
import { framed, lineDone, say, saying } from './talk';
import { lineId, type LineKey } from './lines';
import { LESSON, LESSON_PHASE, TS } from './teaching';
import { atan2Turns } from './trig';
import { AI, KIND, MAX_SEATS, leavePlace, type Guide, type World } from './world';
import { lessonAwaits } from './yard-lesson';

export const LEAD = {
  /** u off the way west beyond which a wizard is somewhere else (joined late, far down the road): the one who leads waits for nobody there. */
  west: 60,
  /** u along the route past the hindmost wizard that they keep, and how many of those are gone before they go on though the wizard stands. */
  ahead: 7, closed: 4,
  /** With friends between them and the hindmost: u past the foremost of those that they keep, up to this many past the hindmost. */
  before: 4, atMost: 10,
  /** u/s along the route at which the hindmost is on the way, the share of its change taken up a tick as they get faster and slower (slowly, so they run on through your short stops), and the most of it that is matched. */
  moves: 1.5, ease: 0.08, slows: 0.03, most: 10,
  /** u/s faster or slower for each u they are short of or past that distance; the slowest they go before they stand and wait, and with the wizard standing. */
  pull: 0.6, slowest: 0.7, alone: 5,
  /** u past that distance within which they set off as the wizard does. */
  slack: 1,
  /** s they stand at least before they go on, and before they turn round to look back. */
  stand: 0.3, look: 1,
  /** s nobody gains on the route before they come back, the u that counts as gaining, and how far past the hindmost they come. */
  dawdle: 10, gained: 1.5, back: 2.5,
  /** u a wizard gains before they lead on again. */
  resume: 2,
  /** s without a key or a stick before a wizard is not waited for. */
  away: 45,
  /** u along the route from its start where the guard comes into sight, running back to it. */
  from: 41,
  /** u along the route from its start where he calls out his news, on his way up to the star's south edge (the start). */
  news: 4,
  /** u along the route the hindmost is when he talks about the machines: as he turns off for the main gate, with the long way still to go. */
  chat: 67, /** And u short of the route's end past which he saves his breath for who she is. */ quietEnd: 35,
  /** u from the sergeant that the hindmost wizard has her well in view. */
  sees: 22,
  /** u from the route's end that counts as there, and u from a wizard at which they have then arrived. */
  near: 1.2, met: 10,
  /** s of a flinch, and the u/s it pushes them. */
  flinch: 0.7, shove: 3,
  /** u short of standing thorns where they stop, how near their way a knot closes it, and u past the clump they run once it is cut, wherever the wizards are. */
  thorns: 2.5, wide: 0.85, through: 6,
  /** u short of the fight at the main gate that the young guard waits for it to be over. */
  clear: 5,
  /** s after the yard's drill is over before the orderly sets off, so the sergeant has sent you with her. */
  after: 6,
  /** s after the drill at which the orderly sets off even if the sergeant never sent you with her. */
  latest: 45,
  /** And when the yard ended before she sent you: nothing more will be said there. */
  quiet: 30,
  /** u along the way west where whoever leads it waits to be seen, between the crystal and the lotuses; and how far along it they still say where it goes. As they say it they run `off` u on, whoever follows. */
  ready: 24, wall: 90, off: 6,
  /** s after the glass sets off at which somebody leads the party west though the sergeant hasn't sent them. */
  unsent: 6,
  /** s without getting nearer before they are moved up the route. */
  stuck: 3,
} as const;

export const LEAD_PHASE = { wait: 0, coming: 1, lead: 2, back: 3, there: 4, off: 5 } as const;

/** Who leads. A place in the list is a slot in w.guide. */
export const LEADERS = [
  { id: 'guard', marker: 'guide-' },
  { id: 'orderly', marker: 'lead-nurse-' },
  { id: 'west', marker: 'lead-west-' },
] as const;
export const LEAD_GUARD = 0, ORDERLY_LEAD = 1, WEST_LEAD = 2;

/** w.guide.state, per leader: phase, body slot + 1, ticks waiting, ticks of flinch, lines said (bits), ticks stuck, whether they are on the move, ticks they have stood, which patient they are, plus one, and the seat whose pace they keep, plus one. */
const LS = { phase: 0, body: 1, still: 2, flinch: 3, said: 4, stuck: 5, going: 6, stood: 7, who: 8, seat: 9 } as const;
const N_LS = 10;
/** w.guide.pos, per leader: how far along the route they are, how far they are going, the hindmost's best, the thorns they wait by (0: none), how far they go whoever follows, the hindmost's pace (u/s along the route), and where that wizard was a tick ago. */
const LP = { s: 0, goal: 1, mark: 2, thorns: 3, past: 4, pace: 5, was: 6 } as const;
const N_LP = 7;

export const newGuide = (): Guide => ({ state: new Int32Array(N_LS * LEADERS.length), pos: new Float64Array(N_LP * LEADERS.length), idle: new Int32Array(MAX_SEATS) });

/** A leader's route: its points, and each one's distance along it. */
export interface LeadRoute { x: number[]; y: number[]; s: number[] }
let last: { def: RoomDef; routes: (LeadRoute | undefined)[] } | undefined;
/** Each leader's route in this room, in marker order; undefined where the room has none. */
export function leadRoutes(def: RoomDef): (LeadRoute | undefined)[] {
  if (last?.def === def) return last.routes;
  const routes = LEADERS.map(({ marker }) => {
    const r: LeadRoute = { x: [], y: [], s: [] };
    for (let n = 0; ; n++) {
      const m = def.markers.find((o) => o.id === `${marker}${n}`);
      if (!m) break;
      r.s.push(n ? r.s[n - 1] + len(m.x - r.x[n - 1], m.y - r.y[n - 1]) : 0);
      r.x.push(m.x); r.y.push(m.y);
    }
    return r.x.length > 1 ? r : undefined;
  });
  last = { def, routes };
  return routes;
}
export const hasGuide = (def: RoomDef): boolean => leadRoutes(def).some((r) => r);

/** The point `s` u along a route. */
export function routePoint(r: LeadRoute, s: number): [number, number] {
  let k = 1;
  while (k < r.s.length - 1 && r.s[k] < s) k++;
  const u = Math.min(1, Math.max(0, (s - r.s[k - 1]) / (r.s[k] - r.s[k - 1] || 1)));
  return [r.x[k - 1] + (r.x[k] - r.x[k - 1]) * u, r.y[k - 1] + (r.y[k] - r.y[k - 1]) * u];
}
/** How far along a route the point of it nearest (x, y) is, looking only between `from` and `to`. */
export function routeAt(r: LeadRoute, x: number, y: number, from = 0, to = Infinity): number {
  let best = from, bd = Infinity;
  for (let k = 1; k < r.s.length; k++) {
    if (r.s[k] < from || r.s[k - 1] > to) continue;
    const ax = r.x[k - 1], ay = r.y[k - 1], dx = r.x[k] - ax, dy = r.y[k] - ay, l = r.s[k] - r.s[k - 1];
    if (!l) continue;
    let u = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (l * l)));
    u = Math.min(1, Math.max(0, (Math.min(to, Math.max(from, r.s[k - 1] + u * l)) - r.s[k - 1]) / l));
    const d = len(x - ax - dx * u, y - ay - dy * u);
    if (d < bd) { bd = d; best = r.s[k - 1] + u * l; }
  }
  return best;
}

export const leadPhase = (w: World, n: number): number => (w.guide ? w.guide.state[n * N_LS + LS.phase] : LEAD_PHASE.off);
/** Leader n's body, or -1. */
export const leadBody = (w: World, n: number): number => (w.guide ? w.guide.state[n * N_LS + LS.body] - 1 : -1);
/** Which patient (an index into PATIENTS) leads the party west, or -1: the guard, or nobody yet. */
export const leadWho = (w: World): number => (w.guide ? w.guide.state[WEST_LEAD * N_LS + LS.who] - 1 : -1);
export const leadFlinch = (w: World, n: number): number => w.guide!.state[n * N_LS + LS.flinch];
/** Ticks leader n has stood waiting. */
export const leadWaiting = (w: World, n: number): number => w.guide!.state[n * N_LS + LS.still];
/** How far along its route leader n is. */
export const leadAlong = (w: World, n: number): number => w.guide!.pos[n * N_LP + LP.s];
/** Which leader body i is, or -1. */
export function leaderOf(w: World, i: number): number {
  if (!w.guide || w.bodies.kind[i] !== KIND.ally) return -1;
  for (let n = 0; n < LEADERS.length; n++) if (w.guide.state[n * N_LS + LS.body] === i + 1) return n;
  return -1;
}

/** A blade only nudges one, with a flinch and a scolding (Mode.struck). */
export function leaderStruck(w: World, src: number, t: number, o: Blow): 'nudge' | undefined {
  const n = leaderOf(w, t);
  if (n < 0) return undefined;
  if (src < MAX_SEATS && !o.p?.heal) {
    w.guide!.state[n * N_LS + LS.flinch] = T(LEAD.flinch);
    if (n === LEAD_GUARD) say(w, 'watchIt', 1, { again: 8, first: true });
  }
  return 'nudge';
}

/** Is seat i a wizard in the world? */
const here = (w: World, i: number): boolean => w.seats.active[i] !== 0 && w.bodies.kind[i] === KIND.wizard;
/** How far along r the hindmost wizard who is playing is; with all of them away, the hindmost of all. -1: nobody. */
function hindmost(w: World, r: LeadRoute, n: number): { s: number; seat: number } {
  let s = Infinity, seat = -1, any = Infinity, anySeat = -1;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!here(w, i)) continue;
    const at = routeAt(r, w.bodies.x[i], w.bodies.y[i]);
    if (n === WEST_LEAD) { const [x, y] = routePoint(r, at); if (len(w.bodies.x[i] - x, w.bodies.y[i] - y) > LEAD.west) continue; }
    if (at < any) { any = at; anySeat = i; }
    if (w.guide!.idle[i] < T(LEAD.away) && at < s) { s = at; seat = i; }
  }
  return seat >= 0 ? { s, seat } : { s: anySeat >= 0 ? any : -1, seat: anySeat };
}

/** How far past the hindmost (`behind` u along) a leader keeps: ahead of the whole party while it is together, and no further on for a friend who is far in front. */
function leadBy(w: World, r: LeadRoute, behind: number): number {
  let by: number = LEAD.ahead;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!here(w, i)) continue;
    const past = routeAt(r, w.bodies.x[i], w.bodies.y[i]) - behind;
    by = Math.max(by, Math.min(LEAD.atMost, past + LEAD.before));
  }
  return by;
}

/** Where a leader stops for the thorns that close the way (ROAD.shut) while they do, unless the hindmost (`behind` u along) is past them. */
function thornStop(w: World, r: LeadRoute, s: number, behind: number): number {
  let stop = Infinity;
  if (!w.road) return stop;
  const groups = roadGroups(w.def);
  for (let k = 0; k < groups.length; k++) {
    if (groups[k].id !== ROAD.shut) continue;
    const m = groups[k].markers[0], at = routeAt(r, m.x, m.y);
    if (at - LEAD.thorns < s - 1 || behind > at + 2) continue; // only a clump still ahead of them
    // a knot left at the side closes nothing
    const left = roadKnots(w, k), shut = groups[k].markers.some((o, j) => {
      if (left[j] <= 0) return false;
      const [px, py] = routePoint(r, routeAt(r, o.x, o.y, at - 4, at + 4));
      return len(px - o.x, py - o.y) < LEAD.wide;
    });
    if (shut) stop = Math.min(stop, Math.max(0, at - LEAD.thorns));
  }
  return stop;
}

/** Where the young guard stands clear of the fight at the main gate. */
const fightStop = (w: World, r: LeadRoute): number => routeAt(r, ...gateSpot(w.def, 'guard')) - LEAD.clear;

function say1(w: World, n: number, bit: number, key: LineKey, wait: number): void {
  const st = w.guide!.state, k = n * N_LS + LS.said;
  if (st[k] & bit) return;
  st[k] |= bit;
  say(w, key, wait);
}
const SAID = { came: 1, mends: 4, there: 8, thorns: 16, sergeant: 32, wall: 64 } as const;

/** Has wizard `seat` the sergeant in view, before she has begun with anybody? */
function seesHer(w: World, seat: number): boolean {
  const her = lessonAwaits(w) ? w.bout!.state[BS.her] : -1, b = w.bodies;
  return her >= 0 && !gateFightOn(w) && seat >= 0 && len(b.x[seat] - b.x[her], b.y[seat] - b.y[her]) < LEAD.sees;
}

/** Has any wizard leader body i on their screen? */
function seen(w: World, i: number): boolean {
  for (let s = 0; s < MAX_SEATS; s++) if (here(w, s) && framed(w, s, [w.bodies.x[i], w.bodies.y[i]])) return true;
  return false;
}

/** Is leader n's start due, and where along the route they come into the world. */
function due(w: World, n: number): number | undefined {
  if (n === LEAD_GUARD) {
    const t = w.teach?.state;
    const burst = !!t && (t[TS.phase] === LESSON_PHASE.dead || (t[TS.phase] === LESSON_PHASE.dying && t[TS.t] >= T(LESSON.burst)));
    return burst ? LEAD.from : undefined;
  }
  // west: as the sergeant says where the wall is still open, or a while after the glass set off if she can't
  if (n === WEST_LEAD) return w.battery && (saying(w, 'goWest') || w.battery.wellT[2] >= T(GLASS.from + LEAD.unsent)) ? 0 : undefined;
  // the orderly: once the drum someone played is stopped and the sergeant has sent you with her
  const d = w.drum?.state;
  return d && d[DS.entered] && d[DS.phase] === DRUM_PHASE.done ? 0 : undefined;
}

/** A soldier becomes someone you follow: their own body, unarmed of its fight. */
function recruit(w: World, i: number): void {
  leavePlace(w, i); // (a guide can't be warded)
  const b = w.bodies, a = ARCHETYPES[ARCH.guide];
  b.arch[i] = ARCH.guide; b.hp[i] = b.maxHp[i] = a.hp; b.speedMult[i] = 1; b.target[i] = -1; b.down[i] = 0; b.ai[i] = AI.approach; b.aiT[i] = 0;
}

/** The hindmost's pace along the route (u/s, never back), eased; a blink counts as a tick at LEAD.most, and another wizard falling hindmost as nothing. */
function keepPace(st: Int32Array, pos: Float64Array, o: number, p: number, hind: { s: number; seat: number }): number {
  if (hind.seat >= 0 && st[o + LS.seat] === hind.seat + 1) {
    const now = Math.min(LEAD.most, Math.max(0, ((hind.s - pos[p + LP.was]) * T(1)) / BODY.pace));
    pos[p + LP.pace] += (now - pos[p + LP.pace]) * (now > pos[p + LP.pace] ? LEAD.ease : LEAD.slows);
  }
  st[o + LS.seat] = hind.seat + 1; pos[p + LP.was] = hind.s;
  return hind.seat >= 0 ? pos[p + LP.pace] : 0;
}

function tickLeader(w: World, n: number, r: LeadRoute): void {
  const st = w.guide!.state, pos = w.guide!.pos, b = w.bodies, o = n * N_LS, p = n * N_LP;
  let phase = st[o + LS.phase];
  if (phase === LEAD_PHASE.off) return;
  if (phase === LEAD_PHASE.wait) {
    const from = due(w, n);
    if (from === undefined) return;
    // not before the sergeant has sent you with her and had her say (talk.ts tellAfter), or the two would talk at once
    // (with the yard ended before she had a word there is nothing to wait for)
    const latest = drumOver(w) && !w.talk?.told[lineId('thatsUs')] ? LEAD.quiet : LEAD.latest;
    if (n === ORDERLY_LEAD && (++st[o + LS.still] <= T(LEAD.after) || (st[o + LS.still] <= T(latest) && !(lineDone(w, 'thatsUs'))))) return;
    // the orderly is the woman in the yard (orderly.ts), who gets up from wherever she is
    const at = n === ORDERLY_LEAD ? orderlyPlace(w) : undefined;
    const [x, y] = at ? [at.x, at.y] : routePoint(r, from);
    // (and whoever leads west is one of those who hold the battery's gate)
    const theirs = n === WEST_LEAD ? letGo(w) : undefined;
    if (theirs) { if (theirs.body >= 0) recruit(w, theirs.body); st[o + LS.who] = theirs.who + 1; }
    const i = theirs && theirs.body >= 0 ? theirs.body : spawnAlly(w, ARCH.guide, x, y, {});
    if (i < 0) return; // no room: tried again next tick
    st[o + LS.body] = i + 1;
    st[o + LS.still] = 0;
    pos[p + LP.s] = pos[p + LP.goal] = from;
    phase = st[o + LS.phase] = n === ORDERLY_LEAD ? LEAD_PHASE.lead : LEAD_PHASE.coming;
    if (n === ORDERLY_LEAD) say1(w, n, SAID.came, 'followMe', 8);
  }
  const i = st[o + LS.body] - 1;
  if (i < 0) return;
  b.hp[i] = b.maxHp[i];
  if (st[o + LS.flinch] > 0) st[o + LS.flinch]--;
  const total = r.s[r.s.length - 1], hind = hindmost(w, r, n);
  let s = pos[p + LP.s];
  // where they are now: the nearest of the route round where they were
  s = routeAt(r, b.x[i], b.y[i], Math.max(0, s - 3), s + 3);
  const pace = keepPace(st, pos, o, p, hind);
  let v: number = ARCHETYPES[ARCH.guide].speed;
  const near = (u: number) => hind.seat >= 0 && len(b.x[hind.seat] - b.x[i], b.y[hind.seat] - b.y[i]) < u;

  // (he stays by the star until his news is out, unless they are off without it)
  if (n === LEAD_GUARD && phase === LEAD_PHASE.coming && ((s < 0.6 && lineDone(w, 'gotIn')) || hind.s > s + 1)) {
    phase = LEAD_PHASE.lead; pos[p + LP.mark] = Math.max(0, hind.s);
  }
  // (whoever leads west: once the sergeant has said where, and somebody sees them go; or after somebody who is off already)
  if (n === WEST_LEAD && phase === LEAD_PHASE.coming && ((s > LEAD.ready - 1 && !saying(w, 'goWest') && seen(w, i)) || hind.s > LEAD.ready + LEAD.ahead)) {
    phase = LEAD_PHASE.lead; pos[p + LP.mark] = Math.max(0, hind.s); st[o + LS.still] = 0;
    pos[p + LP.past] = LEAD.ready + LEAD.off; st[o + LS.going] = 1;
  }
  if (n === WEST_LEAD && (phase === LEAD_PHASE.lead || phase === LEAD_PHASE.back) && s < LEAD.wall && seen(w, i)) say1(w, n, SAID.wall, 'alongWall', 3);
  // his news once he is up the walk, after the teacher has spoken
  // (after the teacher's word on the lamps, which is asked for as the beat dies; 'This way' waits for her to send you)
  if (n === LEAD_GUARD && w.teach?.state[TS.phase] === LESSON_PHASE.dead && (s < LEAD.news || phase !== LEAD_PHASE.coming)) say1(w, n, SAID.came, 'gotIn', 12);
  // who she is, as the hindmost first sees her, once her fight at the gate is over (nothing to explain once she has begun)
  if (n === LEAD_GUARD && phase !== LEAD_PHASE.coming && seesHer(w, hind.seat)) say1(w, n, SAID.sergeant, 'theSergeant', 6);
  const go = () => { st[o + LS.going] = 1; };
  let goal = s;
  if (phase === LEAD_PHASE.coming) {
    goal = n === WEST_LEAD ? LEAD.ready : 0; go();
    // (nobody sees them there: they call, and come back for whoever is furthest behind)
    if (n === WEST_LEAD && s > LEAD.ready - 1 && !saying(w, 'goWest') && ++st[o + LS.still] > T(LEAD.dawdle)) {
      st[o + LS.still] = 0; say(w, 'comeOnWest', 3, { again: LEAD.dawdle });
      if (hind.seat >= 0) { phase = LEAD_PHASE.back; pos[p + LP.mark] = Math.max(0, hind.s); }
    }
  }
  else if (phase === LEAD_PHASE.lead || phase === LEAD_PHASE.back) {
    // the thorns that held them up are cut: on through, wherever the wizards stand
    const stop = thornStop(w, r, s, hind.s), end = Math.min(total, stop, n === LEAD_GUARD && gateFightOn(w) ? fightStop(w, r) : Infinity);
    if (stop === Infinity && pos[p + LP.thorns]) {
      pos[p + LP.past] = pos[p + LP.thorns] + LEAD.thorns + LEAD.through; pos[p + LP.thorns] = 0;
      phase = LEAD_PHASE.lead; pos[p + LP.mark] = hind.s; go();
    }
    if (phase === LEAD_PHASE.back && hind.s > pos[p + LP.mark] + LEAD.resume) { phase = LEAD_PHASE.lead; pos[p + LP.mark] = hind.s; go(); }
    if (phase === LEAD_PHASE.lead) {
      const far = Math.max(Math.max(0, hind.s) + leadBy(w, r, hind.s), pos[p + LP.past]), short = far - s, moves = pace >= LEAD.moves;
      const want = pace + LEAD.pull * short;
      goal = Math.max(s, Math.min(end, far));
      // (to the end of the way, or up to the thorns, there is nothing to wait for)
      const sets = goal - s > LEAD.closed || (goal === end && goal - s >= 0.5) || (moves && short > -LEAD.slack && end - s >= 0.5);
      if (sets && st[o + LS.stood] >= T(LEAD.stand)) go();
      if (end - s < 0.5 || (moves ? want < LEAD.slowest : goal - s < 0.5)) st[o + LS.going] = 0;
      if (moves) goal = Math.max(s, Math.min(end, Math.max(far, s + 2))); // on the way with you, however near the distance they keep
      v = Math.min(Math.max(v, pace + 1), Math.max(moves ? LEAD.slowest : LEAD.alone, want));
      if (!st[o + LS.going]) goal = s;
      if (goal === s && s >= total - LEAD.near && near(LEAD.met)) phase = LEAD_PHASE.there;
      else if (goal === s) {
        // waiting
        if (hind.s > pos[p + LP.mark] + LEAD.gained) { pos[p + LP.mark] = hind.s; st[o + LS.still] = 0; }
        st[o + LS.still]++;
        if (stop < total && s >= stop - LEAD.ahead) pos[p + LP.thorns] = stop;
        if (stop < total && s >= stop - 0.6 && n === ORDERLY_LEAD) say1(w, n, SAID.thorns, 'cutThrough', 4);
        // not while the thorns are what holds them up and you are at them
        if (st[o + LS.still] > T(LEAD.dawdle) && hind.s < s - LEAD.back - 1 && s < total - LEAD.near) {
          phase = LEAD_PHASE.back; st[o + LS.still] = 0; pos[p + LP.mark] = hind.s; go();
          say(w, n === LEAD_GUARD ? 'comeOn' : n === WEST_LEAD ? 'comeOnWest' : 'comeAlong', 3, { again: 6 });
        }
      } else st[o + LS.still] = 0;
    } else {
      goal = Math.min(s, Math.max(0, hind.s) + LEAD.back);
      if (s - goal > LEAD.closed && st[o + LS.stood] >= T(LEAD.stand)) go();
      if (s - goal < 0.5) st[o + LS.going] = 0;
      if (!st[o + LS.going]) goal = s;
    }
  }
  if (phase === LEAD_PHASE.there) {
    goal = total; go();
    if (n === WEST_LEAD) say1(w, n, SAID.there, 'itsDead', 6);
    else if (n !== LEAD_GUARD) say1(w, n, SAID.there, 'hereWeAre', 6);
    else if (lessonAwaits(w)) say1(w, n, SAID.sergeant, 'theSergeant', 6); // wherever she is (else somebody is on her floor already, and she has seen them)
  }

  // stuck against something: taken up the route a little
  if (Math.abs(goal - s) > 1 && len(b.vx[i], b.vy[i]) > 0 && Math.abs(s - pos[p + LP.s]) < 0.02 * BODY.pace * Math.min(1, b.speedMult[i])) {
    if (++st[o + LS.stuck] > T(LEAD.stuck)) { st[o + LS.stuck] = 0; const [x, y] = routePoint(r, s + Math.sign(goal - s) * 1.5); b.x[i] = x; b.y[i] = y; s += Math.sign(goal - s) * 1.5; }
  } else st[o + LS.stuck] = 0;

  b.speedMult[i] = v / ARCHETYPES[ARCH.guide].speed;
  st[o + LS.phase] = phase;
  pos[p + LP.s] = s;
  pos[p + LP.goal] = goal;
  // standing a while, they look back for you, the guard at the fight in his way, and whoever led west at the dark pylon
  const stands = Math.abs(goal - s) < 0.5;
  st[o + LS.stood] = stands ? st[o + LS.stood] + 1 : 0;
  const [lx, ly] = n === LEAD_GUARD && gateFightOn(w) && s > fightStop(w, r) - 1 ? gateSpot(w.def, 'goblin') : n === WEST_LEAD && phase === LEAD_PHASE.there ? darkPylon(w) : hind.seat >= 0 ? [b.x[hind.seat], b.y[hind.seat]] : [b.x[i], b.y[i]];
  if (stands && (phase !== LEAD_PHASE.lead || st[o + LS.stood] > T(LEAD.look)) && (lx !== b.x[i] || ly !== b.y[i])) turnToward(w, i, atan2Turns(ly - b.y[i], lx - b.x[i]));

  if (n === LEAD_GUARD && phase !== LEAD_PHASE.coming) {
    if (lineDone(w, 'postings')) say1(w, n, SAID.came << 8, 'thisWay', 10);
    if (hind.s > LEAD.chat && s < total - LEAD.quietEnd && lineDone(w, 'thisWay')) say1(w, n, SAID.mends, 'mends', 8);
  }
}

/** The first pylon past the glass's end (client view3d/shield-line.ts puts it there). */
const DARK = 11;
function darkPylon(w: World): [number, number] { const [x, y] = siteOf(w.def).end!; return [x - DARK, y]; }

/** Where leader body i walks to now (EnemyRules.allyPost), or undefined to stay where it is. */
export function leaderPost(w: World, i: number): [number, number] | undefined {
  const n = leaderOf(w, i);
  if (n < 0 || leadFlinch(w, n)) return undefined;
  const r = leadRoutes(w.def)[n]!, s = w.guide!.pos[n * N_LP + LP.s], goal = w.guide!.pos[n * N_LP + LP.goal];
  if (Math.abs(goal - s) < 0.5) return undefined;
  return routePoint(r, goal > s ? Math.min(goal, s + 2) : Math.max(goal, s - 2));
}

/** Each tick, before nav and the enemies. */
export function tickGuide(w: World): void {
  const routes = leadRoutes(w.def);
  for (let n = 0; n < LEADERS.length; n++) {
    const r = routes[n];
    if (!r) continue;
    tickLeader(w, n, r);
    const i = leadBody(w, n);
    if (i >= 0) { const k = len(w.bodies.kx[i], w.bodies.ky[i]); if (k > LEAD.shove) { w.bodies.kx[i] *= LEAD.shove / k; w.bodies.ky[i] *= LEAD.shove / k; } }
  }
}

/** Who is at the keys: a seat that hasn't pressed or pushed anything for a while is not waited for. */
export function guidePress(w: World, inputs: readonly PlayerInput[]): void {
  const idle = w.guide!.idle;
  for (let i = 0; i < MAX_SEATS; i++) {
    const p = inputs[i];
    idle[i] = !w.seats.active[i] || (p && (p.moveX || p.moveY || p.buttons || p.press0)) ? 0 : Math.min(idle[i] + 1, T(LEAD.away));
  }
}

/** Nobody leads: a start past their walk. */
const off = (w: World, n: number): void => { if (w.guide) w.guide.state[n * N_LS + LS.phase] = LEAD_PHASE.off; };

/** A world with people who lead the way. */
export function withGuide(m: Mode): Mode {
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (hasGuide(w.def)) w.guide = newGuide(); },
    press: (w, inputs) => { m.press?.(w, inputs); if (w.guide) guidePress(w, inputs); },
    director: (w) => { m.director(w); if (w.guide) tickGuide(w); },
    struck: (w, src, t, o) => leaderStruck(w, src, t, o) ?? m.struck?.(w, src, t, o),
    spares: (w, i) => leaderOf(w, i) >= 0 || (m.spares?.(w, i) ?? false),
    enemies: { ...m.enemies, allyPost: (w, i) => (leaderOf(w, i) >= 0 ? leaderPost(w, i) : m.enemies?.allyPost?.(w, i)) },
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.guide ? [w.guide] : [])],
    checkpoints: (m.checkpoints ?? []).map((c): Checkpoint => (c.id === 'start' ? c : {
      ...c,
      apply: (w) => { c.apply(w); off(w, LEAD_GUARD); if (c.id !== 'yard') off(w, ORDERLY_LEAD); },
    })),
  };
}

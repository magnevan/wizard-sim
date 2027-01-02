/**
 * "The spare sun" on its land (land-tales.ts `cult`): the last fight of sun.ts at the pit in the woods, and what is only here. Every cultist
 * throws off the hood and runs, wherever the party beats them. The first ones by the road hold out a spade, and mind only those who walk on
 * without it. A stone wagon that never got there leaves one mirror cracked. Once the lid is on it gets properly dark, and light again when the
 * party has heard out those who sit on the hill and wait for that. The pit's people are laid out only while somebody is near.
 * why: design/2026-12-30-the-spare-sun-on-a-land, code/2026-12-29-a-fight-room-on-a-land
 */
import type { Deeds } from './deeds';
import { ARCH } from './archetypes';
import { crowdBody, crowdDone, crowdWaves } from './bystanders';
import { canAct } from './cast';
import { BODY, T } from './config';
import { HOUR } from './day';
import { marker, taleEnded, wayTo, type FolkLine } from './folk';
import { turnToward } from './enemies';
import { len } from './geom';
import { BTN, type PlayerInput } from './input';
import type { Mode } from './mode';
import { moment } from './moment';
import { clearWay } from './nav';
import { packGive } from './pack';
import { markerOf } from './room';
import { HATS, SUN, SUN_PHASE, SUN_LAND as L, isSunPriest, mirrorPost, quits, sunAgain, sunForgets, sunLeft, sunLies, sunLine, sunNow, sunOn, sunRest, sunShut, sunSleeps, sunSpares, sunTakes, sunWaits, throwsHood, tickSun, newSun, nextHat, type SunNow, type SunSite } from './sun';
import { nearestSeat } from './speakers';
import { STOPS, STOP_PHASE, STOP_SLOTS } from './trip-stops';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { onScreen } from './wayside';
import { KIND, MAX_BODIES, MAX_SEATS, alive, type World } from './world';

export const SPARE = {
  /** u from the pit's middle that somebody has to be for its people to stand there (further than it is drawn: view3d/sun.ts SEEN), for its words and hints to be theirs, and for its fight to be. */
  near: 100, hears: 55, fights: 40,
  /** u from one of the first ones that they call out to you, and at which the spade can be taken; u past them that is walking on; and u from all of them at which they forget that they asked. */
  calls: 12, takes: 3.4, past: 6, forgets: 26,
  /** One who has had enough: u/s, s until they are gone where nobody looks, and at most; u of clear ground they want ahead of them. */
  runs: { speed: 6.4, gone: 3, most: 14, clear: 9 },
  /** Hours a second: as it gets dark after the end, and as the sun comes up. */
  falls: 0.14, rises: 0.17,
} as const;
/** What has become of the spade. */
export const SPADE = { offered: 0, taken: 1, refused: 2 } as const;
/** Whether it is still dark after the end, the sun is on its way up, or is up. */
export const DAWN = { dark: 0, comes: 1, up: 2 } as const;

const CULTIST = 'A cultist', STANDS = 4.2;
const SAYS = ["You've come to help! Here's a spade. They're ever so short of spades.", "Oh, lovely. Follow the banners, they'll show you where. And have a sandwich."] as const;

/** Once the lid lies shut, s since then: Ragna asks you home, the high priest says where he goes, and she sees off whoever still stands by her; u from her for that. */
const AFTER = { home: 6, hill: [6.6, 12], off: 14, every: 45, within: 8 } as const;
/** What Ragna says while the fight goes on: s between two times, u from her that somebody has to be. */
const RAGNA_CALLS = { every: 12, within: 11, light: ["I'm Ragna. Break the mirrors, and I'll see to the lid!", "It's the mirrors that keep him safe! Break them!", 'Put a wall in the light! He feels it then!'], edge: "He's only got the pit left! Put a wall in between!" } as const;
const land = (w: World): Int32Array => w.sun!.land;
export const inSun = (w: World): boolean => !!w.sun && !!w.trip && !!marker(w, 'tale-cult') && !!marker(w, 'pit');
const phaseOf = (w: World, id: string): number => w.trip!.stops[STOPS.findIndex((s) => s.id === id) * STOP_SLOTS];

let found: { def: World['def']; site: SunSite } | null = null;
export function landSun(w: World): SunSite {
  if (found?.def !== w.def) {
    const m = (id: string): { x: number; y: number } => markerOf(w.def, id)!, three = (id: string) => [0, 1, 2].map((k) => m(`${id}-${k}`));
    found = { def: w.def, site: { pit: m('pit'), dais: m('dais'), mirrors: three('mirror'), posts: three('priest'), ways: [0, 1, 2, 3].map((k) => m(`pit-way-${k}`)), home: m('hill') } };
  }
  return found.site;
}
function byPit(w: World, d: number): boolean {
  const { pit } = landSun(w), b = w.bodies;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && len(b.x[s] - pit.x, b.y[s] - pit.y) < d) return true;
  return false;
}
/** Is the fight at the pit, its words and its hints anything to one of these seats? In the test room it is to all. */
export const nearSun = (w: World, seats: readonly number[]): boolean => {
  if (!w.sun || !w.trip) return !!w.sun;
  if (!inSun(w)) return false;
  const { pit } = landSun(w), b = w.bodies;
  return seats.some((s) => len(b.x[s] - pit.x, b.y[s] - pit.y) < SPARE.hears);
};
/** Has the lid only just gone on, so that it gets dark all at once? What there is to say and see then is this. */
export const sunSets = (w: World, seats: readonly number[]): boolean => nearSun(w, seats) && sunNow(w)!.phase === SUN_PHASE.won && sunNow(w)!.shut < SUN.won;
/** How the pit's stop stands (STOP_PHASE), by its fight. */
export function pitPhase(w: World): number {
  return sunNow(w)!.phase === SUN_PHASE.won ? STOP_PHASE.won : !byPit(w, SPARE.near) ? STOP_PHASE.ahead : sunOn(w) && byPit(w, SPARE.fights) ? STOP_PHASE.fight : STOP_PHASE.laid;
}
/** Would somebody at a point be in the high priest's fight? */
export function pitFight(w: World, x: number, y: number): boolean {
  if (!inSun(w) || !sunOn(w)) return false;
  const { pit } = landSun(w);
  return len(x - pit.x, y - pit.y) < SPARE.fights;
}
/** Everybody was down there: the round begins again. */
export const pitAgain = (w: World): void => { if (inSun(w)) sunAgain(w, landSun(w)); };

// ---- the first ones by the road

const PICKETS = STOPS.findIndex((s) => s.id === 'pickets');
/** Do those of stop k take you for one who has come to help? Then nothing wakes them but a blow. */
export const sunWelcomes = (w: World, k: number): boolean => k === PICKETS && inSun(w) && land(w)[L.spade] !== SPADE.refused;
/** And once somebody has walked on without it, all of them come. */
export const sunTurns = (w: World, k: number): boolean => k === PICKETS && inSun(w) && land(w)[L.spade] === SPADE.refused;
/** Has the party left with their spade? Then nobody stands there any more. */
export const spadeSpent = (w: World, k: number): boolean => k === PICKETS && inSun(w) && land(w)[L.spade] === SPADE.taken;
/** The one of them who holds it out, or -1. */
function giver(w: World): number {
  if (!w.trip || phaseOf(w, 'pickets') !== STOP_PHASE.laid) return -1;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.trip.stop[i] === PICKETS + 1 && w.trip.place[i] === 0 && w.bodies.kind[i] === KIND.enemy && alive(w, i)) return i;
  return -1;
}
/** Can seat s take the spade now? */
export function canTakeSpade(w: World, s: number): boolean {
  if (!inSun(w) || land(w)[L.spade] !== SPADE.offered || !alive(w, s) || w.bodies.downed[s]) return false;
  const i = giver(w), b = w.bodies;
  return i >= 0 && len(b.x[s] - b.x[i], b.y[s] - b.y[i]) < SPARE.takes;
}
/** Is body i the one who holds the spade out? */
export const holdsSpade = (w: World, i: number): boolean => inSun(w) && land(w)[L.spade] === SPADE.offered && giver(w) === i;
export const hasSpade = (w: World): boolean => inSun(w) && land(w)[L.spade] === SPADE.taken;
function says(w: World, line: number, body: number): void { const q = land(w); q[L.line] = line; q[L.lineAt] = w.clock[0]; q[L.who] = body; }
function presses(w: World, inputs: readonly PlayerInput[]): void {
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!inputs[s] || !w.seats.active[s] || !(inputs[s].buttons & ~w.seats.prevButtons[s] & BTN.use) || !canTakeSpade(w, s) || !canAct(w, s)) continue;
    land(w)[L.spade] = SPADE.taken; packGive(w, 'provisions', 1); says(w, 2, giver(w));
  }
}
function tickSpade(w: World): void {
  const q = land(w), i = giver(w), b = w.bodies, before = marker(w, 'before-pickets'), behind = marker(w, 'behind-pickets');
  if (q[L.spade] !== SPADE.offered || i < 0 || !before || !behind) return;
  // (whoever holds it out turns to whoever is near)
  const to = nearestSeat(w, b.x[i], b.y[i]), near = to < 0 ? Infinity : len(b.x[to] - b.x[i], b.y[to] - b.y[i]);
  if (near < SPARE.calls) turnToward(w, i, atan2Turns(b.y[to] - b.y[i], b.x[to] - b.x[i]), 0.6);
  if (near > SPARE.forgets) { q[L.offered] = 0; q.fill(0, L.side, L.side + MAX_SEATS); return; }
  const dx = behind.x - before.x, dy = behind.y - before.y, long = len(dx, dy) || 1;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s] || !alive(w, s) || b.downed[s]) continue;
    const d = len(b.x[s] - b.x[i], b.y[s] - b.y[i]), by = ((b.x[s] - b.x[i]) * dx + (b.y[s] - b.y[i]) * dy) / long;
    if (d > SPARE.forgets) { q[L.side + s] = 0; continue; }
    // (which side each of them came from, and whether one who was asked has gone by to the other)
    if (!q[L.side + s]) { if (d < SPARE.calls) { q[L.side + s] = by < 0 ? 1 : 2; if (!q[L.offered]) { q[L.offered] = 1; says(w, 1, i); } } continue; }
    if ((q[L.side + s] === 1 ? by : -by) > SPARE.past) { q[L.spade] = SPADE.refused; return; }
  }
}

// ---- those who have had enough

/** The way that takes them furthest from every wizard, over clear ground. */
function wayOff(w: World, i: number): number {
  const b = w.bodies, d = SPARE.runs.clear;
  let best = b.face[i], most = -Infinity;
  for (let k = 0; k < 12; k++) {
    const a = k / 12, x = b.x[i] + cosTurns(a) * d, y = b.y[i] + sinTurns(a) * d;
    let near = Infinity;
    for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) near = Math.min(near, len(b.x[s] - x, b.y[s] - y));
    const worth = near - (clearWay(w, b.x[i], b.y[i], x, y) ? 0 : clearWay(w, b.x[i], b.y[i], b.x[i] + cosTurns(a) * 2, b.y[i] + sinTurns(a) * 2) ? 30 : 100);
    if (worth > most) { most = worth; best = a; }
  }
  return best;
}
/** Every cultist of the land's other places who is beaten: off with the hood, and home. */
function tickHoods(w: World): void {
  const b = w.bodies, { ran, way } = w.sun!, t = w.trip!, r = SPARE.runs;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (b.kind[i] === KIND.enemy && t.stop[i] && quits(w, i) && b.hp[i] <= 1) {
      throwsHood(w, i); t.stop[i] = t.place[i] = 0; way[i] = wayOff(w, i);
      const k = nextHat(w); if (k >= 0) says(w, 3 + k, i);
      continue;
    }
    if (!ran[i] || b.arch[i] !== ARCH.runaway || t.place[i]) continue; // (those of the pit's own fight run by its own ways: sun.ts)
    ran[i]++;
    if (ran[i] > T(r.most / BODY.pace) || (ran[i] > T(r.gone) && !onScreen(w, b.x[i], b.y[i]))) { b.kind[i] = KIND.none; ran[i] = 0; continue; }
    if (ran[i] < T(0.5)) continue;
    const step = (r.speed * BODY.pace) / 60;
    if (!clearWay(w, b.x[i], b.y[i], b.x[i] + cosTurns(way[i]) * 1.2, b.y[i] + sinTurns(way[i]) * 1.2)) { if (w.clock[0] % 6 === 0) way[i] = wayOff(w, i); b.face[i] = way[i]; continue; }
    b.x[i] += cosTurns(way[i]) * step; b.y[i] += sinTurns(way[i]) * step; b.face[i] = way[i];
  }
}

// ---- after the end

/** The hour that it stays once the sun is up: still low, on the side where those on the hill look for it. */
const RISEN = HOUR.sunrise + 0.4;
/** What the hour is, now that the lid is on: as dark as it hasn't been for weeks, until those on the hill have been heard out. Undefined where that isn't for this story to say. */
export function sunHour(w: World): number | undefined {
  if (!inSun(w) || !taleEnded(w)) return undefined;
  const q = land(w), h = w.day!.pos[0];
  // (a morning before noon runs on by itself: night-camp.ts)
  if (q[L.dawn] === DAWN.dark) return h < HOUR.clear ? undefined : Math.min(HOUR.late, h + SPARE.falls / 60);
  if (q[L.dawn] === DAWN.up) return h < RISEN ? Math.min(RISEN, h + SPARE.rises / 60) : h;
  if (h > HOUR.gold) return HOUR.night; // (the night before a morning is as dark as the one after an evening)
  const to = Math.min(HOUR.gold, h + SPARE.rises / 60);
  if (to >= HOUR.sunrise) { q[L.dawn] = DAWN.up; crowdWaves(w, 'calm-hill'); }
  return to;
}
/** The party has slept till morning: the sun has come up without anybody's help. */
export function sunSlept(w: World): void { if (inSun(w) && taleEnded(w)) land(w)[L.dawn] = DAWN.up; }
/** What is said from the end on: she speaks first, then he, who sees it go dark (sun.ts), and then both say where to go. */
function afterLine(w: World, { shut, priest }: SunNow, r: number, by: (x: number, y: number, d: number) => boolean): FolkLine | undefined {
  const b = w.bodies, says = (i: number, d: number, key: string, who: string, text: string): FolkLine | undefined => (i >= 0 && by(b.x[i], b.y[i], d) ? { key, who, text, body: i, at: [b.x[i], b.y[i]] } : undefined);
  const way = (id: string): string => wayTo(w, 'pit', { at: id });
  if (shut <= 0) return shut < SUN.lid.speaks - SUN.lid.from - SUN.lid.takes ? says(r, 40, 'ragna-stone', 'Ragna', 'Right. Help me with this stone.') : undefined;
  if (shut < AFTER.home) return says(r, 40, 'ragna-home', 'Ragna', `That's shut. I'm four days late for supper. Come and eat with us, it's ${way('arvid')} of here.`);
  if (shut >= AFTER.hill[0] && shut < AFTER.hill[1]) return says(priest, 40, 'priest-hill', 'The high priest', `I'll sit on the hill, ${way('hill')} of here. If it comes back, I want to see it.`);
  return shut >= AFTER.off && (shut - AFTER.off) % AFTER.every < STANDS ? says(r, AFTER.within, 'ragna-off', 'Ragna', "Go on, I'm right behind you. Tell him I'm coming.") : undefined;
}
export function sunLandLine(w: World, seats: readonly number[]): FolkLine | undefined {
  if (!inSun(w)) return undefined;
  const q = land(w), b = w.bodies, by = (x: number, y: number, d: number): boolean => seats.some((s) => len(b.x[s] - x, b.y[s] - y) < d);
  const i = q[L.who], line = q[L.line];
  if (line && w.clock[0] - q[L.lineAt] < T(line === 1 ? 7 : STANDS) && b.kind[i] !== KIND.none && by(b.x[i], b.y[i], 24)) return { key: `cult-${line}-${q[L.lineAt]}`, who: CULTIST, text: line < 3 ? SAYS[line - 1] : HATS[line - 3], body: i, at: [b.x[i], b.y[i]] };
  const now = sunNow(w)!, r = crowdBody(w, 'calm-ragna');
  const after = now.phase === SUN_PHASE.won ? afterLine(w, now, r, by) : undefined;
  if (after || moment(w)) return after;
  // (she calls out to whoever comes by her in the middle of it)
  const every = Math.floor(w.clock[0] / T(RAGNA_CALLS.every));
  if (sunOn(w) && !sunLine(w) && r >= 0 && w.clock[0] % T(RAGNA_CALLS.every) < T(STANDS) && by(b.x[r], b.y[r], RAGNA_CALLS.within)) return { key: `ragna-calls-${every}`, who: 'Ragna', text: now.phase === SUN_PHASE.light ? RAGNA_CALLS.light[every % RAGNA_CALLS.light.length] : RAGNA_CALLS.edge, body: r, at: [b.x[r], b.y[r]] };
  const m = sunOn(w) ? undefined : marker(w, 'letter');
  // (the words of the sack's tag: sack.ts)
  return m && by(m.x, m.y, 2.6) ? { key: 'letter', who: 'A letter on the table', text: '"Dig under the heavy stones. Take the lid off." Nobody has signed it. Under it is a mark you don\'t know.', body: -1, at: [m.x, m.y] } : undefined;
}

function tickLand(w: World): void {
  const q = land(w), site = landSun(w), near = byPit(w, SPARE.near), won = sunNow(w)!.phase === SUN_PHASE.won;
  if (near && !q[L.laid]) {
    q[L.laid] = 1;
    // (the wagon that was stopped had the mirror nearest the track on it)
    if (!won) sunWaits(w, site, q[L.phase], q[L.phase] || q[L.stand] ? q[L.stand] : 7, q[L.cracked] | (phaseOf(w, 'haulers') === STOP_PHASE.won ? 1 << SPARE_MIRROR : 0));
  } else if (!near && q[L.laid]) { const was = sunSleeps(w); q[L.laid] = 0; q[L.phase] = was.phase; q[L.stand] = was.stand; q[L.cracked] = was.cracked; }
  if (near) tickSun(w, site);
  // (he has gone from the pit once nobody looks: he sits on the hill by then)
  const him = won && sunNow(w)!.t > T(SUN.won) ? sunNow(w)!.priest : -1;
  if (him >= 0 && !onScreen(w, w.bodies.x[him], w.bodies.y[him])) sunSleeps(w);
  tickSpade(w); tickHoods(w);
  if (q[L.dawn] === DAWN.dark && taleEnded(w) && w.day!.pos[0] >= HOUR.dusk && crowdDone(w, 'calm-hill')) q[L.dawn] = DAWN.comes;
}
/** Which mirror comes on the wagon. */
export const SPARE_MIRROR = 1;

/** The spade by the road, the fight at the pit as it was left, and the morning after. */
const SUN_DEEDS: Deeds = {
  id: 'sun',
  keep: (w) => { const q = land(w), now = q[L.laid] ? sunLeft(w) : { phase: q[L.phase], stand: q[L.stand], cracked: q[L.cracked] }; return { spade: q[L.spade], dawn: q[L.dawn], ...now }; },
  bring: (w, had) => {
    const q = land(w);
    q[L.spade] = Math.min(SPADE.refused, had('spade')); q[L.dawn] = Math.min(DAWN.up, had('dawn'));
    q[L.phase] = Math.min(SUN_PHASE.won, had('phase')); q[L.stand] = had('stand') & 7; q[L.cracked] = had('cracked') & 7;
    if (q[L.phase] === SUN_PHASE.won) sunLies(w);
  },
};

/** A road that may have the spare sun on it. */
export function withSun(m: Mode): Mode {
  const here = (w: World): boolean => !!markerOf(w.def, 'tale-cult') && !!markerOf(w.def, 'pit');
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (here(w)) w.sun = newSun(); },
    press: (w, inputs) => { if (w.sun) presses(w, inputs); m.press?.(w, inputs); },
    director: (w) => { m.director(w); if (w.sun) tickLand(w); },
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.sun ? [w.sun] : [])],
    deeds: (w) => [...(m.deeds?.(w) ?? []), ...(w.sun ? [SUN_DEEDS] : [])],
    share: (w, i, src, els, at, scale, spell) => (w.sun ? sunTakes(w, i) : 1) * (m.share?.(w, i, src, els, at, scale, spell) ?? 1),
    unhurt: (w, i) => (i >= MAX_SEATS && sunShut(w, i)) || (m.unhurt?.(w, i) ?? false),
    noFreeze: (w, i) => isSunPriest(w, i) || (m.noFreeze?.(w, i) ?? false),
    spares: (w, i) => (!!w.sun && (sunSpares(w, i) || (!!w.trip!.stop[i] && quits(w, i)))) || (m.spares?.(w, i) ?? false),
    onSpawn: (w, i) => { m.onSpawn?.(w, i); sunForgets(w, i); },
    enemies: { ...m.enemies, restAt: (w, i) => (w.sun ? sunRest(w, landSun(w), i) : undefined) ?? m.enemies?.restAt?.(w, i), staysAt: (w, i) => (w.sun ? mirrorPost(w, landSun(w), i) : undefined) ?? m.enemies?.staysAt?.(w, i) },
  };
}

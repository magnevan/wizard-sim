/**
 * The barn with no silver in it (land-tales.ts `chief`). Once one of the three who lead the gang is beaten, Morten tells them of silver that
 * isn't there. The woman whose barn it is waits by the road: the party gets ready, and when one of them stands by her she shouts for it.
 * A good part of the gang walks in then, in a line and with eyes for the door only, until somebody is right beside them, is hurt, or has looked in.
 * Whoever falls here isn't in the camp any more (`barnBeaten`, trip.ts comers).
 *
 * Its goblins are of no stop: they carry BARN_TAG as their place. All of it is w.trip.barn, one set of slots.
 * why: design/2026-12-29-the-barn-with-no-silver
 */
import { ARCH } from './archetypes';
import { crowdBody, crowdDone, crowdHears } from './bystanders';
import { T } from './config';
import type { Deeds } from './deeds';
import { marker, nearest, taleEnded, taleStage, type FolkLine } from './folk';
import { len } from './geom';
import type { Rest } from './mode';
import { clearWay, footNear, wayNear } from './nav';
import { packGive } from './pack';
import { cosTurns, sinTurns } from './trig';
import { wallAt } from './walls';
import { alive, KIND, MAX_BODIES, MAX_SEATS, type World } from './world';

export const BARN = {
  /** u from her that the party has to have been since she asked, and within which one of them then stands, for this many s, for her to shout. */
  off: 5, by: 2.4, stands: 1.4,
  /** They come from a place by a road this far from the barn, u, that no wizard is within `unseen` of; and this far behind one another. */
  from: [26, 60], unseen: 26, apart: 1.7,
  /** How fast they walk in, a share of their own pace. */
  walks: 0.6,
  /** u at which one of them sees a wizard; and from the door at which the first has looked in, and how long he looks, s. */
  sees: 4.2, door: 1.8, looks: 1.6,
  /** Who comes, the first of them first, and who else for each friend. */
  who: [ARCH.swarmer, ARCH.swarmer, ARCH.grabber, ARCH.swarmer, ARCH.caster, ARCH.swarmer, ARCH.grabber, ARCH.swarmer], friend: [ARCH.swarmer, ARCH.caster],
  /** u from every wizard at which one of them gives up on them (with most of them gone so, she can shout again); and what she gives for it. */
  gone: 60, coins: 12, loaves: 2,
  /** s for a line, u within which it is heard. */
  says: 4, heard: 26,
} as const;
/** Nobody has called them; they walk in; they fight; beaten. */
export const BARN_PHASE = { waits: 0, comes: 1, fights: 2, beaten: 3 } as const;
const P = BARN_PHASE;
/** Slots of w.trip.barn: `ready`: the party has been away from her since she asked; `near` ticks one has stood by her; `looked` ticks since the first of them was at the door; `left`: how many went without a fight; `said` the line, + 1, `sayT` its ticks and `by` who says it, + 1; `told`: Morten has told the party of it. */
const S = { phase: 0, t: 1, ready: 2, near: 3, looked: 4, left: 5, said: 6, sayT: 7, by: 8, told: 9 } as const;
export const BARN_SLOTS = 10;
/** The `place` of a goblin who comes for the silver. */
const BARN_TAG = 254;
/** The crowds it goes by: hers, and Morten's. */
const HERS = 'calm-barn', HIS = 'calm-gate';

const hers = (w: World): boolean => !!w.trip && !!marker(w, 'silver-door');
export const barnPhase = (w: World): number => w.trip?.barn[S.phase] ?? P.waits;
/** Is a good part of the gang gone already? */
export const barnBeaten = (w: World): boolean => barnPhase(w) === P.beaten;
/** Does the party know of it, with something to do there yet? */
export const barnTold = (w: World): boolean => hers(w) && !!w.trip!.barn[S.told] && !barnBeaten(w) && !taleEnded(w);
/** Do they fight there? */
export const barnFights = (w: World): boolean => barnPhase(w) === P.fights;
export const ofBarn = (w: World, i: number): boolean => !!w.trip && i >= MAX_SEATS && !w.trip.stop[i] && w.trip.place[i] === BARN_TAG && w.bodies.kind[i] === KIND.enemy;
/** Is this one of them, with eyes for the silver only? */
export const barnLurks = (w: World, i: number): boolean => barnPhase(w) === P.comes && ofBarn(w, i);
/** Where one who walks in goes: to the door, and in a crowd before it. */
export function barnPost(w: World, i: number): Rest | undefined {
  if (!barnLurks(w, i)) return undefined;
  const door = marker(w, 'silver-door')!, b = w.bodies, a = (i * 0.38) % 1, r = 0.8 + (i % 3) * 0.7, d = len(door.x - b.x[i], door.y - b.y[i]);
  if (d < r + 0.6) return [b.x[i], b.y[i]];
  const own = d < 5, [x, y] = wayNear(w, i, door.x + (own ? cosTurns(a) * r * 0.5 : 0), door.y + (own ? sinTurns(a) * r * 0.5 : 0));
  return [x, y, BARN.walks];
}

const says = (w: World, line: number, by: number): void => { const f = w.trip!.barn; f[S.said] = line + 1; f[S.sayT] = 0; f[S.by] = by + 1; };
const all = (w: World): number[] => { const out: number[] = []; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (ofBarn(w, i) && alive(w, i)) out.push(i); return out; };

/** They come from the nearest place by a road that nobody of the party sees and from which there is a way, one behind the other. */
function calls(w: World, ways: readonly { readonly x: number; readonly y: number }[], foe: (arch: number, x: number, y: number) => number): boolean {
  const door = marker(w, 'silver-door')!, off = (m: { x: number; y: number }): number => len(m.x - door.x, m.y - door.y);
  const at = ways.filter((m) => off(m) > BARN.from[0] && off(m) < BARN.from[1] && nearest(w, m.x, m.y)[1] > BARN.unseen && wallAt(w, m.x, m.y, 1) < 0).sort((a, b) => off(a) - off(b)).slice(0, 6).find((m) => footNear(w, m.x, m.y, door.x, door.y));
  if (!at) return false;
  const friends = w.seats.active.reduce((n, on) => n + (on ? 1 : 0), 0) - 1, who: number[] = [...BARN.who];
  for (let n = 0; n < friends; n++) who.push(...BARN.friend);
  // (those further back stand further off, away from where the first of them goes)
  const e = off(at) || 1, ux = (at.x - door.x) / e, uy = (at.y - door.y) / e;
  let some = false;
  who.forEach((arch, n) => {
    const row = Math.floor(n / 2) * BARN.apart, side = (n % 2 ? 0.7 : -0.7), x = at.x + ux * row - uy * side, y = at.y + uy * row + ux * side, free = wallAt(w, x, y, 0.6) < 0 && clearWay(w, at.x, at.y, x, y);
    const i = foe(arch, free ? x : at.x, free ? y : at.y);
    if (i >= 0) { w.trip!.place[i] = BARN_TAG; some = true; }
  });
  return some;
}
/** As if she had never shouted. */
export function barnAgain(w: World): boolean {
  const p = barnPhase(w), f = w.trip!.barn;
  if (p !== P.comes && p !== P.fights) return false;
  for (const i of all(w)) { w.bodies.kind[i] = KIND.none; w.trip!.place[i] = 0; }
  const told = f[S.told]; f.fill(0); f[S.told] = told;
  return true;
}

/** Once a tick, after the road's stops. True as the last of them falls. */
export function tickBarn(w: World, ways: () => readonly { readonly x: number; readonly y: number }[], foe: (arch: number, x: number, y: number) => number): boolean {
  if (!hers(w)) return false;
  const f = w.trip!.barn, b = w.bodies, p = f[S.phase], door = marker(w, 'silver-door')!, her = crowdBody(w, HERS);
  f[S.t]++;
  if (f[S.said] && ++f[S.sayT] > T(BARN.says)) f[S.said] = 0;
  if (!f[S.told] && taleStage(w) === 1 && (crowdHears(w, HIS) || crowdHears(w, HERS))) f[S.told] = 1;
  if (p === P.beaten) return false;
  if (p === P.waits) {
    if (her < 0 || taleStage(w) !== 1 || !crowdDone(w, HERS)) { f[S.ready] = f[S.near] = 0; return false; }
    const [, d] = nearest(w, b.x[her], b.y[her]);
    if (d > BARN.off) f[S.ready] = 1;
    f[S.near] = f[S.ready] && d < BARN.by ? f[S.near] + 1 : 0;
    if (f[S.near] < T(BARN.stands)) return false;
    f[S.near] = 0;
    if (!calls(w, ways(), foe)) return false;
    f[S.phase] = P.comes; f[S.t] = f[S.looked] = f[S.left] = 0; says(w, LINE.shouts, her);
    return false;
  }
  const some = all(w);
  for (const i of some) if (nearest(w, b.x[i], b.y[i])[1] > BARN.gone && p === P.fights) { b.kind[i] = KIND.none; w.trip!.place[i] = 0; f[S.left]++; }
  if (p === P.comes) {
    const first = some.reduce((q, i) => (q < 0 || len(b.x[i] - door.x, b.y[i] - door.y) < len(b.x[q] - door.x, b.y[q] - door.y) ? i : q), -1);
    if (!f[S.said] && first >= 0 && f[S.t] > T(BARN.says + 1) && !f[S.looked] && nearest(w, b.x[first], b.y[first])[1] < BARN.heard && f[S.by] - 1 === her) says(w, LINE.walks, first);
    if (first >= 0 && len(b.x[first] - door.x, b.y[first] - door.y) < BARN.door && ++f[S.looked] === 1) says(w, LINE.empty, first);
    const seen = some.find((i) => b.hp[i] < b.maxHp[i] || nearest(w, b.x[i], b.y[i])[1] < BARN.sees);
    if (seen !== undefined || !some.length || f[S.looked] > T(BARN.looks) || some.some((i) => b.hp[i] <= 0)) { f[S.phase] = P.fights; f[S.t] = 0; if (seen !== undefined && !f[S.looked]) says(w, LINE.seen, seen); }
    return false;
  }
  if (all(w).length) return false;
  if (f[S.left] * 2 > BARN.who.length) { const told = f[S.told]; f.fill(0); f[S.told] = told; return false; }
  f[S.phase] = P.beaten; f[S.t] = 0;
  packGive(w, 'coin', BARN.coins); packGive(w, 'provisions', BARN.loaves);
  if (her >= 0) says(w, LINE.thanks, her);
  return true;
}

export const BARN_DEEDS: Deeds = {
  id: 'barn',
  keep: (w) => ({ told: w.trip!.barn[S.told], beaten: +barnBeaten(w) }),
  bring: (w, had) => { const f = w.trip!.barn; f[S.told] = +(had('told') > 0); if (had('beaten')) f[S.phase] = P.beaten; },
};

const LINE = { shouts: 0, walks: 1, empty: 2, seen: 3, thanks: 4 } as const;
const LINES = ['OH, WHAT A LOT OF SILVER! IN MY BARN! AND ME WITH A BAD BACK!', "Walk normally. We're just some people who like barns.", "It's a ladder. It's just a ladder.", "That's not silver! That's a WIZARD!", "All that for a ladder. Here. It's not silver, but it's something."] as const;
/** What she or one of them says now, for a screen near them. */
export function barnLine(w: World, seats: readonly number[]): FolkLine | undefined {
  const f = w.trip?.barn, i = f?.[S.said] ? f[S.by] - 1 : -1;
  if (!f || i < MAX_SEATS || !w.bodies.kind[i] || w.bodies.hp[i] <= 0) return undefined;
  const b = w.bodies, n = f[S.said] - 1;
  if (!seats.some((s) => len(b.x[s] - b.x[i], b.y[s] - b.y[i]) < BARN.heard)) return undefined;
  return { key: `barn/${n}`, who: b.kind[i] === KIND.enemy ? 'Goblin' : 'Marta', text: LINES[n], body: i, at: [b.x[i], b.y[i]] };
}

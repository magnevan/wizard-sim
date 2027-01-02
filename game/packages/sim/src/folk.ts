/** What everybody who lives on a road shares (villagers.ts, townsfolk.ts, bystanders.ts): what they can be doing, a line, where to turn, and what they know of the land. */
import { turnToward } from './enemies';
import { angleDiff, len } from './geom';
import type { ItemId } from './pack';
import { markerOf, type MarkerDef, type RoomDef } from './room';
import { STOPS, STOP_PHASE, STOP_SLOTS } from './trip-stops';
import { TALES, type Tale } from './land-tales';
import { chairOpen } from './chair';
import type { Town } from './townsfolk';
import { atan2Turns } from './trig';
import { alive, KIND, MAX_SEATS, type World } from './world';

/** What one of them is doing. `out` and `in`: in the doorway, on the way through it. `rises`: up again from crouching; `frees`: up from sitting tied. */
export const FOLK_DOES = { goes: 0, out: 1, in: 2, looks: 3, stands: 4, speaks: 5, points: 6, gives: 7, tends: 8, fetches: 9, runs: 10, cowers: 11, tied: 12, rises: 13, waves: 14, frees: 15, sleeps: 16 } as const;
export type Pt = readonly [number, number];
/** Something said. `by`: which of them; `does`: what goes with it; `gives`: what the party gets as it is said, `item`: with it the item of the land's story (story-gift.ts), `takes`: what it pays, if it has that much; `paid`: said only to a party that has paid somebody so, or only to one that hasn't. `{way}` is where the place they speak of lies, `{way:<stop>}` where that stop does; the words for the places themselves: placesIn. */
export interface Saying { readonly by: number; readonly text: string; readonly secs: number; readonly does?: number; readonly gives?: readonly (readonly [ItemId, number])[]; readonly takes?: readonly [ItemId, number]; readonly paid?: boolean; readonly item?: true;
  /** On the land of the oath: only said if a knight has been won, or only if none has. */
  readonly knights?: boolean }
/** What the road (trip.ts) tells of itself: how a stop stands, who hasn't noticed anybody, where a stop is, and the tag its people carry. */
export interface Road {
  /** Beaten; fought at all (a game master can pass one by); somebody there now, busy or fighting. */
  readonly won: (w: World, k: number) => boolean; readonly met: (w: World, k: number) => boolean; readonly laid: (w: World, k: number) => boolean;
  readonly lurks: (w: World, i: number) => boolean; readonly middle: (w: World, k: number) => { readonly x: number; readonly y: number } | undefined;
  readonly tag: number;
  readonly town: Town;
  /** Has crowd `id` gone from its place, though the story isn't over? */
  readonly left?: (w: World, id: string) => boolean;
}
/** A land's marker by its name. */
export const marker = (w: World, id: string): MarkerDef | undefined => markerOf(w.def, id);
/** The last land's story, kept: it is asked for many times a tick. */
let told: { def: RoomDef; tale: Tale | undefined } | undefined;
const TOLD = Object.keys(TALES).sort((a, b) => (a < b ? -1 : 1));
/** The story this land tells (land-tales.ts), if any, and has it ended? */
export function taleOf(w: World): Tale | undefined {
  if (told?.def !== w.def) { const id = TOLD.find((q) => marker(w, `tale-${q}`)); told = { def: w.def, tale: id ? TALES[id] : undefined }; }
  return told.tale;
}
export const taleEnded = (w: World): boolean => { const t = taleOf(w); return !!t && !chairOpen(w) && w.trip!.stops[STOPS.findIndex((s) => s.id === t.ends) * STOP_SLOTS] === STOP_PHASE.won; };
/** How far it has got: 0 as it was, 1 one of those it turns on (Tale.turns) is beaten, 2 over. */
export function taleStage(w: World): number {
  const t = taleOf(w);
  return !t ? 0 : taleEnded(w) ? 2 : t.turns?.on.some((id) => w.trip!.stops[STOPS.findIndex((s) => s.id === id) * STOP_SLOTS] === STOP_PHASE.won) ? 1 : 0;
}
/** Where the trouble of a land comes from that has no story of its own. */
const CAUSES = ['camp', 'barrow', 'dig'].map((id) => STOPS.findIndex((s) => s.id === id));
/** The same for a land without a story: over once every place its trouble comes from is beaten. And the first of those, for whoever speaks of it. */
export const plainCause = (w: World): string | undefined => { if (taleOf(w)) return undefined; for (const k of CAUSES) if (marker(w, STOPS[k].at)) return STOPS[k].id; return undefined; };
export const plainOver = (w: World): boolean => !!plainCause(w) && CAUSES.every((k) => !marker(w, STOPS[k].at) || w.trip!.stops[k * STOP_SLOTS] === STOP_PHASE.won);
/** Something a villager says now, for a screen: who, the words, and their body, or where a voice from behind the door comes from. */
export interface FolkLine { key: string; who: string; text: string; body: number; at: Pt; /** Shouted in a fight: a small box without a name, out of the way of what goes on. */ shout?: true }
/** The nearest wizard on their feet to (x, y): the seat, or -1, and u to them. */
export const nearest = (w: World, x: number, y: number): [number, number] => {
  let by = -1, d = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && w.bodies.kind[s] === KIND.wizard && alive(w, s)) { const e = len(w.bodies.x[s] - x, w.bodies.y[s] - y); if (e < d) { d = e; by = s; } }
  return [by, d];
};
/** Turned so that the arm they point with, out to their right, is towards (x, y). An arm straight at the camera (due south) can't be seen: it goes this much to a side of it, turns. */
export const ASIDE = 0.09;
export const pointTo = (w: World, i: number, x: number, y: number): void => { const b = w.bodies, dx = x - b.x[i], dy = y - b.y[i]; if (dx * dx + dy * dy < 1e-6) return; const off = angleDiff(atan2Turns(dy, dx), 0.25); turnToward(w, i, Math.abs(off) < ASIDE ? (off > -ASIDE / 2 ? ASIDE : -ASIDE) : off, 0.75); };
export const faceTo = (w: World, i: number, x: number, y: number): void => { const b = w.bodies, dx = x - b.x[i], dy = y - b.y[i]; if (dx * dx + dy * dy > 1e-6) turnToward(w, i, atan2Turns(dy, dx), 0.75); };

/** The first of these stops that is still to be beaten, of the one people live at (`own`), + 1; -1 when the first of them has been beaten; else the nearest other that waits; 0 none. */
export function trouble(w: World, own: number, tells: readonly { readonly stop: string }[], road: Road): number {
  const ended = taleEnded(w), left = (k: number): boolean => k >= 0 && k !== own && !!road.middle(w, k) && !road.won(w, k) && !(ended && taleOf(w)!.packs[STOPS[k].id]), id = (stop: string): number => STOPS.findIndex((s) => s.id === stop);
  for (const t of tells) if (left(id(t.stop))) return id(t.stop) + 1;
  if (tells.length && road.middle(w, id(tells[0].stop))) return -1; // (it is there, and beaten)
  const m = road.middle(w, own)!;
  let best = 0, d = Infinity;
  for (let k = 0; k < STOPS.length; k++) if (left(k)) { const q = road.middle(w, k)!, e = len(q.x - m.x, q.y - m.y); if (e < d) { d = e; best = k + 1; } }
  return best;
}
/** The stops that are a village, in the order one speaks for the others. */
export const VILLAGES = ['calm', 'calm2', 'village', 'besieged', 'taken'] as const;
const villageAt = (id: string): string => `{village:${id}}`;
/** A line's words for places, as said by somebody at `own` of the stop `told`: `{place}` is what the stop is called, `{village}` the village it is, `{home}` the one they live in, `{there}` where the land's other village is. A village's name is left as `{village:<stop>}`: the names come from the land's scene (client village-names.ts). why: design/2027-01-02-villages-are-named-after-what-lies-there */
export function placesIn(w: World, text: string, own: string, told: { readonly id: string; readonly name: string } | undefined): string {
  const is = (id: string | undefined): boolean => VILLAGES.some((v) => v === id), other = VILLAGES.find((id) => id !== own && marker(w, id));
  return text.replace('{place}', told ? (is(told.id) ? told.name.replace(/^the (\w+ )?village/, villageAt(told.id)) : told.name) : '').replace('{village}', villageAt(told?.id ?? own)).replace(/\{home\}/g, villageAt(own)).replace('{there}', other ? `in ${villageAt(other)}` : 'down the road');
}
export const WAYS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'] as const;
/** Which way stop `to` lies from the marker `from`, in a word. */
export function wayTo(w: World, from: string, to: { readonly at: string } | undefined): string {
  const m = marker(w, from), q = to && marker(w, to.at);
  return m && q ? WAYS[Math.round(((atan2Turns(q.y - m.y, q.x - m.x) + 1) % 1) * 8) % 8] : '';
}

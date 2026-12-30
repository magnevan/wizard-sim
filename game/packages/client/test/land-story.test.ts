/** What a wide land is about (tools/wilds/land-story.mjs): every trouble can be laid with the stops, villages and pieces the game has. */
import { describe, expect, it } from 'vitest';
import { ARVID, ESKIL, RAGNA, STOPS, SUN_PRIEST, VIDAR_FOLK, isCalm } from '@wizard-sim/sim';
import { TRIP_FOLK } from '../src/view3d/villagers';
import kit from '../../../../tools/kit/kit.json';
// @ts-expect-error -- a plain script without types
import * as story from '../../../../tools/wilds/land-story.mjs';
// @ts-expect-error -- a plain script without types
import { PLACES } from '../../../../tools/wilds/roads.mjs';

interface Trouble { name: string; cause: string; tracks: string[]; hub: string; people: string; must?: string; land?: string; roads: string[]; often?: number }
const { TROUBLES, ODD, SIGNS, REACH, ODD_FROM, dealTroubles, farFor } = story as {
  TROUBLES: Record<string, Trouble>; ODD: string[]; SIGNS: Record<string, [string, number, number][]>; REACH: number; ODD_FROM: number;
  dealTroubles: (rnd: () => number, land?: string) => Trouble[]; farFor: (k: number, n: number) => number;
};
const PIECES = (kit as { pieces: Record<string, unknown> }).pieces, places = PLACES as Record<string, { on: string }>;
/** Dice that fall the same way every time. */
const dice = (seed: number) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

describe("a land's trouble", () => {
  for (const [name, t] of Object.entries(TROUBLES)) it(`${name}: everybody in it is somebody the game has, on ground of their own kind`, () => {
    for (const id of [t.hub, ...t.tracks, ...t.roads, t.cause]) { expect(places[id], id).toBeDefined(); expect(STOPS.some((s) => s.id === id), id).toBe(true); }
    expect(t.cause === 'town' || t.tracks[0] === t.cause).toBe(true);
    expect(t.tracks.every((id) => places[id].on === 'track')).toBe(true);
    expect(t.roads.some((id) => ['track', 'end'].includes(places[id].on))).toBe(false);
    if (t.cause !== 'town') expect(t.roads).toContain(t.must);
    expect(t.tracks.includes('dig') ? t.cause : 'dig').toBe('dig'); // (the people at peace point at a dig before any barrow or camp, and at a barrow before a camp)
    if (t.tracks.includes('barrow') && t.tracks.includes('camp')) expect(t.cause).toBe('barrow');
    expect(new Set(t.roads).size).toBe(t.roads.length);
    expect(places[t.hub].on).toBe('end');
    expect(t.roads.length).toBeGreaterThanOrEqual(name === 'cult' ? 4 : 6); // (the sun cult's land has Arvid, Ragna and a hill besides; with the cause and the village, one more than the seven a land needs)
    expect(ODD.filter((id) => !t.roads.includes(id)).length).toBeGreaterThan(1);
    expect(SIGNS[t.people].every(([piece]) => piece in PIECES)).toBe(true);
  });

  it('the dark town is only where the lamps went out, and a fight on a bridge only where there are goblins', () => {
    for (const [name, t] of Object.entries(TROUBLES)) { expect([...t.tracks, ...t.roads].includes('town')).toBe(false); if (t.cause === 'town') expect(name).toBe('lamps'); if (t.roads.includes('bridge')) expect(t.tracks.some((id) => ['camp', 'fort', 'lake', 'hollow', 'stronghold'].includes(id))).toBe(true); }
    // (or where the dead king's levy hold it, the hollow, or the Cook's people, the stronghold)
    // (without room for the town, the camp that is there already is a chief's)
    expect(TROUBLES.lamps.tracks).toContain('camp');
    expect(TROUBLES.chief.cause).toBe('camp');
  });

  it('each comes up now and then, the frequent ones oftener, and a seed always deals the same', () => {
    const got: Record<string, number> = {};
    for (let s = 1; s <= 2000; s++) for (const land of ['pass', 'chalk']) { const first = dealTroubles(dice(s * 7919), land)[0].name; got[first] = (got[first] ?? 0) + 1; }
    expect(Object.keys(got).sort()).toEqual(Object.keys(TROUBLES).filter((n) => !TROUBLES[n].green).sort());
    // (the lake lies in the green country, which is no kind of land)
    let lakes = 0; for (let s = 1; s <= 300; s++) if (dealTroubles(dice(s * 7919))[0].name === 'lake') lakes++;
    expect(lakes).toBeGreaterThan(5);
    // (the war needs snow and the evening class chalk: elsewhere nobody is dealt them, and the rest come in the same order)
    for (let s = 1; s <= 300; s++) for (const land of ['pass', 'chalk']) { const all = dealTroubles(dice(s * 7919), land).map((t) => t.name); expect(dealTroubles(dice(s * 7919)).map((t) => t.name).filter((n) => !TROUBLES[n].green)).toEqual(all.filter((n) => !TROUBLES[n].land)); }
    expect(got.lamps).toBeGreaterThan(got.oath * 2);
    expect(dealTroubles(dice(5)).map((t) => t.name)).toEqual(dealTroubles(dice(5)).map((t) => t.name));
  });

  it('thins out away from its cause, and ends before the quiet part', () => {
    const far = Array.from({ length: 9 }, (_, k) => farFor(k, 9)), gaps = far.slice(1).map((d, k) => d - far[k]);
    gaps.slice(1).forEach((d, k) => expect(d).toBeGreaterThan(gaps[k]));
    expect(far[8]).toBeLessThanOrEqual(REACH);
    expect(ODD_FROM).toBeGreaterThan(REACH);
  });

  it('villages at peace have nobody to fight', () => {
    const calm = STOPS.filter(isCalm);
    expect(calm.map((s) => s.id)).toEqual(['calm', 'calm2', 'calm-cart', 'calm-home', 'calm-gate', 'calm-leaving', 'calm-gate-left', 'calm-back', 'calm-barn', 'calm-signe', 'calm-town', 'calm-inn', 'calm-lit', 'calm-bo', 'calm-bo-there', 'calm-egil', 'calm-egil-still', 'calm-turid', 'calm-jostein', 'calm-asta', 'calm-runner', 'calm-tormod', 'calm-borghild', 'calm-eskil', 'calm-tormod-there', 'calm-solfrid', 'calm-poles', 'calm-gaute', 'calm-vidar', 'calm-liv', 'calm-liv-home', 'calm-reidar', 'calm-arvid', 'calm-ragna', 'calm-supper', 'calm-hill', 'calm-ingrid', 'calm-steinar', 'calm-aksel', 'calm-berta', 'calm-wedding', 'calm-kaja', 'calm-solveig', 'calm-anders', 'calm-gunvor', 'calm-torleif', 'calm-thursday']);
    // (all but the first two are people of a story, stood by region-scene.mjs beside a road and in a village, not places of their own)
    for (const s of calm) { expect(s.who.length + s.more.length + s.crews.length).toBe(0); if (s.id === 'calm' || s.id === 'calm2') expect(places[s.id].on).toBe('end'); }
  });
});

it('draws each of the named people as themselves', () => {
  expect([ESKIL, RAGNA, ARVID, SUN_PRIEST, VIDAR_FOLK].map((k) => TRIP_FOLK[k])).toEqual(['eskil', 'ragna', 'arvid', 'sun-priest-bare', 'vidar']);
});

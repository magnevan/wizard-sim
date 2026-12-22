/** The background's pure half: which layers sound where, that places fade into each other, and that every file it names is there. */
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { DRUM_PHASE, DS, createWorld, markerOf } from '@wizard-sim/sim';
import { SETS, ambienceAt, layerKeys, layerOf, reach, type Mood, type SetName } from '../src/audio/ambience';
import DATA from '../src/audio/ambience.json';

const opening = createWorld(1, 1, { room: 'opening' });
const MARK = { start: 'start--bench', court: 'court--armillary', yard: 'drum', infirmary: 'infirmary--well', battery: 'battery--well' } as const;
const at = (place: keyof typeof MARK, set: SetName, mood?: Mood) => { const m = markerOf(opening.def, MARK[place])!; return ambienceAt(opening, m.x, m.y, set, mood); };
const keys = (m: ReadonlyMap<string, number> | object) => (m instanceof Map ? [...m.keys()] : Object.keys(m)).sort();

describe.each(SETS)('ambience, the %s set', (set) => {
  const places = DATA.sets[set].places;
  test('each place plays its own mix, and the choked infirmary and failing battery their uneasy one', () => {
    for (const p of ['start', 'court', 'yard'] as const) expect(keys(at(p, set)), p).toEqual(expect.arrayContaining(keys(places[p].calm)));
    for (const p of ['infirmary', 'battery'] as const) expect(keys(at(p, set)), p).toEqual(expect.arrayContaining(keys(places[p].uneasy)));
  });
  test('the yard is uneasy from the drum breaking loose until it stops', () => {
    const w = createWorld(1, 1, { room: 'opening' }), m = markerOf(w.def, MARK.yard)!;
    for (const [phase, mix] of [['calm', 'calm'], ['breaking', 'uneasy'], ['wild', 'uneasy'], ['brake', 'uneasy'], ['done', 'calm']] as const) {
      w.drum!.state[DS.phase] = DRUM_PHASE[phase];
      expect(keys(ambienceAt(w, m.x, m.y, set)), phase).toEqual(keys(places.yard[mix]));
    }
  });
  test('a mood can be asked for whatever is happening', () => {
    expect(keys(at('infirmary', set, 'calm'))).toEqual(expect.arrayContaining(keys(places.infirmary.calm)));
    expect(keys(at('start', set, 'uneasy'))).toEqual(expect.arrayContaining(keys(places.start.uneasy)));
  });
  test('the gorge sounds at the bridge and not in the start court', () => {
    const [layer, gain] = Object.entries(DATA.sets[set].lines.gorge).sort((a, b) => b[1] - a[1])[0];
    expect(ambienceAt(opening, 163, -60, set).get(layer)).toBeGreaterThanOrEqual(gain - 1e-9);
    if (!(layer in places.start.calm)) expect(at('start', set).has(layer)).toBe(false);
  });
  test('walking from place to place, no layer jumps', () => {
    const ids = [MARK.yard, MARK.start, MARK.court, MARK.infirmary, MARK.battery];
    let last: Map<string, number> | null = null, worst = 0;
    for (let i = 1; i < ids.length; i++) {
      const a = markerOf(opening.def, ids[i - 1])!, b = markerOf(opening.def, ids[i])!, n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y));
      for (let k = 0; k <= n; k++) {
        const now = ambienceAt(opening, a.x + ((b.x - a.x) * k) / n, a.y + ((b.y - a.y) * k) / n, set);
        expect(now.size).toBeGreaterThan(0);
        if (last) for (const key of new Set([...now.keys(), ...last.keys()])) worst = Math.max(worst, Math.abs((now.get(key) ?? 0) - (last.get(key) ?? 0)));
        last = now;
      }
    }
    expect(worst).toBeLessThan(0.08); // per unit walked
  });
  test('a room with none of the places is silent', () => {
    expect(ambienceAt(createWorld(1, 1, { room: 'practice' }), 0, 0, set).size).toBe(0);
  });
});

test('reach eases from 1 to 0', () => {
  expect([reach(0, 10, 20), reach(10, 10, 20), reach(15, 10, 20), reach(20, 10, 20)]).toEqual([1, 1, 0.5, 0]);
});
test('the files are the layers the sets name, no more and no fewer', () => {
  const dir = fileURLToPath(new URL('../public/audio/ambience/', import.meta.url));
  expect(readdirSync(dir).sort()).toEqual([...new Set(SETS.flatMap((s) => layerKeys(s).map((k) => `${layerOf(k).file}.ogg`)))].sort());
});

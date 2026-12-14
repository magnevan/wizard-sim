/**
 * Which extra's look an Ice-led cast hands its landings and shards to (view3d/fx/ice-stream.ts): the one whose shape
 * change the sim compiled into the spell, never the view's own ranking of the runes. Each recipe is cast through the
 * real sim by demo.ts's inputs; the looks are stand-ins that only count what they are handed.
 */
import { describe, expect, test } from 'vitest';
import * as THREE from 'three';
import { ARCH, EL, KEYED_EL, MAX_SEATS, NO_INPUT, QUEUE_MAX, compile, createWorld, devRefillRunes, devSpawnEnemy, devStage, elementName, specOf, step, type Element, type Mod } from '@wizard-sim/sim';
import { demoInput, parseDemo } from '../src/demo';
import { IceStreamFx } from '../src/view3d/fx/ice-stream';
import type { StreamExtra } from '../src/view3d/fx/stream-extra';

const EXTRAS = [EL.arcane, EL.lightning, EL.cold, EL.water];
/** The extra behind each shape change, as compile.ts MOD has it for an Ice-led spell. */
const BY_MOD: Record<string, number> = { push: EL.water, shatter: EL.cold, chain: EL.lightning, burst: EL.arcane };

type Handed = Record<string, { hits: number; shards: number }>;
/**
 * Casts `recipe` at three brutes and returns, per extra, the landings on bodies and the shards in flight its look was
 * handed, with the mod and the runes of the spell the sim cast (runes can merge or cancel in the queue).
 */
function handed(recipe: string, near: boolean): { got: Handed; mod: Mod | undefined; runes: string } {
  const w = createWorld(7, 1, { room: 'sanctum', dummies: false });
  w.bodies.x[0] = -4; w.bodies.y[0] = 0;
  w.mode = { ...w.mode, runeMax: (_w, _i, id) => (id > KEYED_EL ? 0 : QUEUE_MAX) };
  devRefillRunes(w, 0);
  for (const [x, y] of near ? [[-2.5, 0], [-3, 1.4], [-3, -1.4]] : [[1.5, 0], [2, 1.6], [2, -1.7]]) devSpawnEnemy(w, ARCH.brute, x, y);
  devStage(w, { hold: true, puppet: -1, goal: null, aim: 0 });
  const fx = new IceStreamFx(), got: Handed = {};
  let mod: Mod | undefined, runes = '';
  for (const el of EXTRAS) {
    const seen = new Set<number>(), mine = (got[elementName(el)] = { hits: 0, shards: 0 });
    const look: StreamExtra = {
      group: new THREE.Group(), linger: 60, reset() {}, dispose() {},
      update(_t, lands, _zaps, shards) {
        for (const L of lands) if (L.hit >= MAX_SEATS && !seen.has(L.seed)) { seen.add(L.seed); mine.hits++; }
        mine.shards = Math.max(mine.shards, shards.length);
      },
    };
    fx.carry(el, look);
  }
  const d = parseDemo(`${recipe}@1.5,0`)!;
  for (let k = 0; k < 150; k++) {
    step(w, Array.from({ length: MAX_SEATS }, (_, p) => (p === 0 ? demoInput(w, k, 0, d) : NO_INPUT)));
    if (mod === undefined && w.events.some((e) => e.kind === 'cast' && e.who === 0)) { const s = specOf(w, 0); mod = s.mod; runes = s.counts.join(); }
    fx.afterStep(w);
    fx.update(w, w.clock[0] / 60, 0.5);
  }
  return { got, mod, runes };
}
const none = { hits: 0, shards: 0 };

describe('the Ice stream, ring and burst hand their extra to the look the sim compiled', () => {
  test('an Ice ring with two Cold and one Arcane draws Cold on the bodies it strikes, not Arcane\'s burst', () => {
    const { got, mod } = handed('ice,cold,cold,arcane/area', true);
    expect(mod).toBe('shatter');
    expect(got.cold.hits).toBeGreaterThan(0);
    expect(got.arcane).toEqual(none);
  });

  test('a Shard stream with two Cold and one Arcane flies and lands as Cold\'s', () => {
    const { got, mod } = handed('ice,cold,cold,arcane/force', false);
    expect(mod).toBe('shatter');
    expect(got.cold.shards).toBeGreaterThan(0);
    expect(got.cold.hits).toBeGreaterThan(0);
    expect(got.arcane).toEqual(none);
  });

  test('every mix: the one look handed anything is the compiled mod\'s, and none when the spell has no mod', () => {
    const mixes: Element[][] = [
      ['ice', 'arcane'], ['ice', 'lightning'], ['ice', 'cold'], ['ice', 'water'], ['ice', 'arcane', 'cold'], ['ice', 'cold', 'arcane'],
      ['ice', 'water', 'water', 'arcane'], ['ice', 'lightning', 'lightning', 'arcane'], ['ice', 'lightning', 'cold', 'cold'],
      ['ice', 'arcane', 'arcane', 'water'], ['ice', 'lightning', 'lightning', 'cold'], ['ice', 'arcane', 'lightning'],
    ];
    const wrong: string[] = [];
    for (const q of mixes) for (const cast of ['force', 'area', 'conjure'] as const) {
      const recipe = `${q.join(',')}/${cast === 'conjure' ? 'weapon' : cast}`, { got, mod, runes } = handed(recipe, cast !== 'force');
      if (runes !== compile(q, cast).counts.join()) { wrong.push(`${recipe}: not cast as written (${runes})`); continue; }
      const want = mod ? elementName(BY_MOD[mod]) : '', busy = Object.keys(got).filter((k) => got[k].hits + got[k].shards > 0);
      if (busy.join() !== want) wrong.push(`${recipe}: compiled ${mod}, handed to [${busy.join()}]`);
    }
    expect(wrong).toEqual([]);
  });
});

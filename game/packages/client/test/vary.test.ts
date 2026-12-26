/** What keeps repeats apart (audio/vary.ts). */
import { beforeEach, describe, expect, it } from 'vitest';
import type { Plan } from '../src/audio/recipes';
import { composeMove } from '../src/audio/recipes';
import { VARY, Weary, deal, reshuffle, vary } from '../src/audio/vary';
import { seeded } from '../src/audio/variation';

beforeEach(reshuffle);
const plan = (): Plan => ({ name: 'x', wet: 0, layers: [0, 0.1, 0.2].map((at) => ({ clip: 'a', gain: 1, rate: 1, at, attack: 0.002, hold: 0, release: 0.05 })) });

describe('takes', () => {
  it('none comes back before the others have been heard, nor twice running', () => {
    for (const n of [2, 3, 5]) {
      const r = seeded(n), all = Array.from({ length: n * 20 }, () => deal(`k${n}`, n, r));
      for (let k = 0; k < all.length; k += n) expect(new Set(all.slice(k, k + n)).size).toBe(n);
      for (let k = 1; k < all.length; k++) expect(all[k]).not.toBe(all[k - 1]);
    }
  });
  it('the order isn\'t the same from deck to deck', () => {
    const r = seeded(1), decks = new Set(Array.from({ length: 20 }, () => [0, 1, 2, 3].map(() => deal('k', 4, r)).join()));
    expect(decks.size).toBeGreaterThan(8);
  });
});

describe('parts', () => {
  it('each moves by itself, and only a little', () => {
    const r = seeded(3), rel = new Set<number>();
    for (let k = 0; k < 40; k++) {
      const { layers: [a, b] } = vary(plan(), r);
      rel.add(b.rate / a.rate);
      for (const l of [a, b]) { expect(Math.abs(1200 * Math.log2(l.rate))).toBeLessThanOrEqual(VARY.whole + VARY.part); expect(l.gain).toBeGreaterThan(0.7); expect(l.gain).toBeLessThan(1.4); expect(l.lowpass).toBeGreaterThanOrEqual(VARY.dull); }
      expect(a.at).toBe(0); expect(b.at - 0.1).toBeLessThanOrEqual(VARY.late);
    }
    expect(rel.size).toBe(40);
  });
  it('one timed to a picture keeps its time, and a spare one is left out now and then', () => {
    const r = seeded(4), p = plan(); p.layers.forEach((l) => { l.fixedRate = true; });
    expect(vary(p, r).layers.map((l) => [l.rate, l.at])).toEqual([[1, 0], [1, 0.1], [1, 0.2]]);
    let there = 0;
    for (let k = 0; k < 400; k++) { const q = plan(); q.layers[1].spare = 0.25; there += vary(q, r).layers.length - 2; }
    expect(there / 400).toBeCloseTo(0.75, 1);
  });
  it('a held body moves in pitch with the rest, but starts on time', () => {
    const p = plan(); p.layers.forEach((l) => { l.loop = true; });
    const { layers } = vary(p, seeded(6));
    expect(layers.every((l) => l.rate !== 1)).toBe(true);
    expect(layers.map((l) => l.at)).toEqual([0, 0.1, 0.2]);
  });
  it('sixty swings of a sword are never quite alike, nor the same blade twice running', () => {
    const r = seeded(5), heard = Array.from({ length: 60 }, () => composeMove('strike', 'sigil', r).layers[0].clip);
    expect(new Set(heard).size).toBeGreaterThanOrEqual(4);
    for (let k = 1; k < heard.length; k++) expect(heard[k]).not.toBe(heard[k - 1]);
  });
});

describe('weariness', () => {
  it('a sound heard over and over sinks, less if it is yours, and comes back after a rest', () => {
    const w = new Weary(), many = (name: string, yours: boolean): number[] => Array.from({ length: 30 }, (_, k) => w.play(name, k * 0.1, yours));
    const theirs = many('a', false), mine = many('b', true);
    expect(theirs[0]).toBe(1); expect(theirs[2]).toBe(1);
    expect(theirs[29]).toBeCloseTo(Math.pow(10, -VARY.most / 20), 5); expect(mine[29]).toBeCloseTo(Math.pow(10, -VARY.yours / 20), 5);
    expect(w.play('c', 3, false)).toBe(1);
    expect(w.play('a', 40, false)).toBe(1);
  });
});

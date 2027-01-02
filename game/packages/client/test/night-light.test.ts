import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { HOUR } from '@wizard-sim/sim';
import { moodAt } from '../src/world/hours';
import { MOODS, nightK } from '../src/world/mood';
import { CARRIED, LIGHT_BUDGET, NIGHT_LIGHT, SpellLights } from '../src/view3d/fx/lights';

describe("the spells' light by night", () => {
  it('is theirs by day, at dusk and under a roof, and stronger from nightfall on', () => {
    for (const h of [HOUR.dark, HOUR.sunrise, 1.5, HOUR.gold, HOUR.storm, HOUR.sunset, HOUR.dusk]) expect(nightK(moodAt(h)), `hour ${h}`).toBe(0);
    for (const m of ['day', 'indoors', 'hall', 'golden', 'hollow', 'mountain'] as const) expect(nightK(MOODS[m]), m).toBe(0);
    expect(nightK(moodAt(HOUR.late))).toBe(1); expect(nightK(moodAt(HOUR.night))).toBe(1); expect(nightK(MOODS.night)).toBe(1);
    const coming = [6.2, 6.4, 6.6, 6.8].map((h) => nightK(moodAt(h)));
    expect(coming).toEqual([...coming].sort((a, b) => a - b));
  });
  it('reaches further and lies all along a beam, while a lamp stays as it was set', () => {
    const a = new THREE.Vector3(0, 1, 0), b = new THREE.Vector3(20, 1, 0), lit = (dark: number): THREE.PointLight[] => {
      const pool = new SpellLights(); pool.dark = dark;
      pool.glow(new THREE.Vector3(0, 0, 9), 0xffffff, 5, 8, 2); pool.begin();
      pool.add(0, 1, 0, 0xffffff, 1, 3); pool.along(a, b, 0xffffff, 1, 3); pool.end();
      return (pool.group.children as THREE.PointLight[]).filter((l) => l.intensity > 0);
    };
    const day = lit(0), night = lit(1);
    expect(day.length).toBe(2); expect(night.length).toBeGreaterThan(3); expect(night.length).toBeLessThanOrEqual(LIGHT_BUDGET);
    const at = (ls: THREE.PointLight[], x: number, z: number): THREE.PointLight => ls.find((l) => l.position.x === x && l.position.z === z)!;
    expect(at(day, 0, 0).intensity).toBe(1); expect(at(night, 0, 0).intensity).toBe(NIGHT_LIGHT.strength); expect(at(night, 0, 0).distance).toBeCloseTo(3 * NIGHT_LIGHT.reach);
    expect(at(day, 0, 9).intensity).toBe(5); expect(at(night, 0, 9).intensity).toBe(5);
  });
  it('goes with each wizard, who keep theirs among many spells and shine little more together than one alone', () => {
    const carried = (apart: number, seats: number, dark = 1): number[] => {
      const pool = new SpellLights(); pool.dark = dark;
      pool.carried(Array.from({ length: seats }, (_, k) => new THREE.Vector3(k * apart, 0, 0)), 1); pool.begin();
      for (let k = 0; k < 20; k++) pool.add(k, 1, 5, 0xffffff, 50, 3);
      pool.end();
      return (pool.group.children as THREE.PointLight[]).filter((l) => l.intensity > 0 && l.position.y === CARRIED.up).map((l) => l.intensity);
    };
    const sum = (v: number[]): number => v.reduce((a, b) => a + b, 0), one = CARRIED.strength;
    expect(carried(0, 1)).toEqual([one]); expect(carried(40, 4).length).toBe(4); expect(sum(carried(40, 4))).toBeCloseTo(4 * one, 1);
    expect(sum(carried(1, 4))).toBeLessThan(1.6 * one); expect(carried(40, 4, 0)).toEqual([]);
  });
});

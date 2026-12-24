// The way back to the graduation court as seen (view3d/homecoming.ts, letter.ts): its lamps are the map's own, nothing is asked of anybody on it, and the letter is to be read at one's own lantern.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { HOME, RS, byRing, createWorld, lanternAt, step, NO_INPUT, type World } from '@wizard-sim/sim';
import { courtPrompt } from '../src/court-text';
import { letterOpen } from '../src/letter';
import { roomView, type BannerKit } from '../src/room-views';
import { HomeLook, LETTER, lampLevel, waiting, waitingSpots } from '../src/view3d/homecoming';
import { lanternLevel } from '../src/view3d/teaching';
import { EVENING, MOOD_U, applyMood, setDusk } from '../src/world/mood';
import opening from '../src/world/kit-opening.json';

const won = (n = 1): World => createWorld(5, n, { room: 'opening', checkpoint: 'end' });
const run = (w: World, s: number): void => { for (let t = 0; t < s * 60; t++) step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]); };

describe('the way back', () => {
  it('has a lamp of the map at each place it lights, but for the passage, whose lanterns are its walls own', () => {
    const w = won(), lamps = (opening.instances as { p: string; x: number; y: number }[]).filter((i) => i.p.includes('lamp'));
    HOME.lamps.forEach((g, k) => {
      if (k >= 1 && k <= 8) return;
      for (const at of g) {
        const [x, y] = byRing(w, at);
        expect(Math.min(...lamps.map((l) => Math.hypot(l.x - 373 - x, l.y - 233 - y))), `group ${k}`).toBeLessThan(0.6);
      }
    });
  });

  it('lets evening fall over the light as it was set, and lift again without a trace', () => {
    const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight();
    scene.add(sun, hemi);
    const st = { renderer: { toneMappingExposure: 1 } as THREE.WebGLRenderer, scene, sun };
    const m = applyMood('golden', st), plants = MOOD_U.mdPlant.value.clone();
    const now = () => [sun.intensity, sun.color.getHex(), hemi.intensity, hemi.color.getHex(), hemi.groundColor.getHex(), st.renderer.toneMappingExposure, sun.shadow.intensity, ...MOOD_U.mdPlant.value.toArray()];
    const day = now();
    expect(setDusk(m, plants, 1, st).sunAt).toEqual([...EVENING.sunAt]);
    expect([sun.intensity, sun.color.getHex()]).toEqual([EVENING.sun, EVENING.sunCol]);
    expect(setDusk(m, plants, 0, st).sunAt).toEqual(m.sunAt);
    expect(now()).toEqual(day);
    applyMood('day', st);
  });

  it('catches brighter than it burns, and ends steady', () => {
    expect(lampLevel(-1)).toBe(0);
    expect(Math.max(...[0.2, 0.3, 0.4, 0.5].map(lampLevel))).toBeGreaterThan(1.2);
    expect(lampLevel(9)).toBe(1);
  });

  it('shows the way out with the wizards still in the picture', () => {
    for (const [cx, cy, half] of [[14, -12, 1], [-10, 12, 1], [18, 14, 6]]) {
      const w = won(), look = new HomeLook(), [x, y] = byRing(w, [cx, cy]);
      let most = 0;
      for (let t = 0; t < 60 * (HOME.latest + HOME.look + 1); t++) {
        step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]);
        const l = look.frame(w, x, y, half, 30);
        most = Math.max(most, -l.y);
        // (the rune panel begins about a quarter of the view under its middle)
        expect(-l.y + half).toBeLessThan(30 * l.pull * 0.25 + half * (l.pull < 1.01 ? 1 : 0) + 1e-6);
      }
      expect(most).toBeGreaterThan(5);
    }
  });

  it('gathers the people round the lanterns once one is lit, apart from each other and clear of the wizards', () => {
    const w = won(), n = waitingSpots(w).length, end = Array.from({ length: n }, (_, k) => waiting(k, 30));
    expect(waiting(0, -1)).toEqual(waiting(0, 0));
    expect(end.every((p) => p.face === undefined && Math.hypot(p.x, p.y + 3.4) > 4 && Math.hypot(p.x, p.y + 3.4) < 12)).toBe(true);
    for (let a = 0; a < n; a++) for (let b = 0; b < a; b++) expect(Math.hypot(end[a].x - end[b].x, end[a].y - end[b].y), `${a} ${b}`).toBeGreaterThan(1.3);
  });

  it('sputters, swells and then holds: a lantern', () => {
    expect([lanternLevel(-1), lanternLevel(0.5) < 0.5, lanternLevel(1.45) > 1.2]).toEqual([0, true, true]);
    expect(lanternLevel(9)).toBeCloseTo(1);
  });

  it('asks nothing of anybody', () => {
    const w = won(), said: unknown[] = [];
    run(w, 1);
    expect(courtPrompt(w, 0)).toBeUndefined();
    roomView(w).banner!({ prompt: (p: unknown) => { said.push(p); }, lesson: () => { said.push('lesson'); }, seat: () => 0 } as unknown as BannerKit, w, 0);
    expect(said).toEqual([undefined]);
    expect(w.ring!.state[RS.over]).toBe(1);
  });

  it('opens a letter for the wizard whose lantern it is, there, and folds it as they walk off', () => {
    const w = won(2), at = lanternAt(w, 0)!;
    [w.bodies.x[0], w.bodies.y[0]] = at;
    run(w, 1);
    expect(letterOpen(w, 0, false)).toBe(false);
    run(w, LETTER.opens);
    expect([letterOpen(w, 0, false), letterOpen(w, 1, false), letterOpen(w, -1, false)]).toEqual([true, false, false]);
    w.bodies.y[0] = at[1] + 5;
    expect([letterOpen(w, 0, true), letterOpen(w, 0, false)]).toEqual([true, false]);
    w.bodies.y[0] = at[1] + 9;
    expect(letterOpen(w, 0, true)).toBe(false);
  });
});

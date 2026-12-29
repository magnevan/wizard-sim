/** The opening's light through its day (world/hours.ts). */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { HOUR } from '@wizard-sim/sim';
import { GRADE, drawGraded, setGrade } from '../src/view3d/fx/stage';
import { LOOKS, VEIL, isDawn, moodAt, setHour } from '../src/world/hours';
import { MOODS, MOOD_U, applyMood } from '../src/world/mood';

const stage = () => {
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight();
  scene.add(sun, hemi);
  return { renderer: { toneMappingExposure: 1 } as THREE.WebGLRenderer, scene, sun, hemi };
};
const now = (st: ReturnType<typeof stage>) => [st.sun.intensity, st.sun.color.getHex(), st.hemi.intensity, st.hemi.color.getHex(), st.hemi.groundColor.getHex(), st.scene.environmentIntensity,
  st.renderer.toneMappingExposure, st.sun.shadow.intensity, ...[MOOD_U.mdPlant, MOOD_U.mdSun, MOOD_U.mdSunSet, MOOD_U.mdShade, MOOD_U.mdDapple, MOOD_U.mdDapPave, MOOD_U.mdSoft].flatMap((u) => u.value.toArray()),
  ...Object.values(GRADE).flatMap((u) => (typeof u.value === 'number' ? [u.value] : u.value.toArray()))];

describe('the hours', () => {
  it('goes on into the late hour without a jump', () => {
    expect(HOUR.late).toBeGreaterThan(HOUR.dusk);
    for (let h = HOUR.dusk; h < HOUR.late; h += 0.01) { const a = moodAt(h), b = moodAt(h + 0.01); expect(Math.abs(a.exposure - b.exposure) + Math.abs(a.sun - b.sun) + Math.abs(a.hemi - b.hemi), `light at ${h}`).toBeLessThan(0.05); }
  });

  it('leaves the golden light as it was at its own hours, whatever came before', () => {
    const st = stage();
    applyMood('golden', st); setGrade(3);
    const day = now(st);
    for (const h of [HOUR.dark, HOUR.gold, HOUR.storm, HOUR.clear, HOUR.dusk, HOUR.gold]) {
      setHour(h, st, true);
      if (h === HOUR.gold || h === HOUR.clear) expect(now(st), `${h}`).toEqual(day); else expect(now(st), `${h}`).not.toEqual(day);
    }
    applyMood('day', st); setGrade(0);
  });

  it('never jumps, but for the sun behind its cloud, where it gives no light', () => {
    const step = 0.01;
    for (let h = 0; h < HOUR.dusk; h += step) {
      const a = moodAt(h), b = moodAt(h + step);
      expect(Math.abs(b.sun - a.sun), `sun at ${h}`).toBeLessThan(0.3);
      expect(Math.abs(b.hemi - a.hemi), `sky at ${h}`).toBeLessThan(0.05);
      expect(Math.abs(b.exposure - a.exposure), `exposure at ${h}`).toBeLessThan(0.02);
      const moved = Math.hypot(...a.sunAt.map((v, i) => v - b.sunAt[i]));
      if (isDawn(h) === isDawn(h + step)) expect(moved, `the sun's place at ${h}`).toBeLessThan(2);
      else { expect(moved).toBeGreaterThan(20); expect(Math.max(a.sun, b.sun)).toBeLessThan(0.05); expect(Math.max(a.dapple!.k, b.dapple!.k)).toBeLessThan(0.01); }
    }
  });

  it('keeps the leaves as long while they show, so that they never slide', () => {
    for (let i = 1; i < LOOKS.length; i++) if (LOOKS[i].at > LOOKS[i - 1].at) expect(LOOKS[i].mood.dapple!.streak).toBe(LOOKS[i - 1].mood.dapple!.streak);
    expect(LOOKS.filter((l) => l.at === VEIL)).toHaveLength(2);
    expect(moodAt(HOUR.gold)).toBe(MOODS.golden);
  });

  it('is still there after a picture with a grade of its own', () => {
    const st = stage();
    applyMood('golden', st); setHour(HOUR.dark, st, true);
    const was = now(st);
    drawGraded(1, () => expect(now(st)).not.toEqual(was));
    expect(now(st)).toEqual(was);
    applyMood('day', st); setGrade(0);
  });
});

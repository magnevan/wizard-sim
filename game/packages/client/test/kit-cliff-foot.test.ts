import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildGround, cliffScree, groundFields } from '../src/world/kit-ground';
import { CLIFF_FOOT, cliffFootSpots, cliffFront } from '../src/world/kit-cliff';
import { screeGeometry } from '../src/world/kit-scree';

// the opening's compiled scene: its cliffs stand on the lawn along the walk from the infirmary to the battery (B-05)
const data = JSON.parse(readFileSync(new URL('../src/world/kit-opening.json', import.meta.url), 'utf8'));
buildGround(data.floors, data.instances, (p: string) => data.pieces?.[p]);
const F = groundFields()!;
const cell = (x: number, y: number) => Math.floor((y - F.y0) / 0.5) * F.nx + Math.floor((x - F.x0) / 0.5);

describe('the cliff foot on the lawn', () => {
  it('lays fallen stones only on clear lawn at the foot, never on paving or a worn path', () => {
    const s = cliffScree();
    expect(s.length).toBeGreaterThan(50);
    for (const st of s) {
      const q = cell(st.x, st.y);
      expect(F.lawn[q]).toBe(1);
      expect(F.top[q]).toBe(Math.fround(st.h));
      expect(F.dHard[q]).toBeGreaterThan(st.r + 0.5);
      expect(F.dWear[q]).toBeGreaterThan(st.r + 0.7);
    }
  });
  it('keeps stones apart', () => {
    const s = cliffScree();
    for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) expect(Math.hypot(s[i].x - s[j].x, s[i].y - s[j].y)).toBeGreaterThan((s[i].r + s[j].r) * 0.85);
  });
  it('wears a band of bare, shaded earth along the rock at B-05 and long grass past it', () => {
    // the face along y 251 east of the infirmary path: the lawn below it, just past where its rock meets the ground
    let bare = 0, shade = 0, grass = 0, n = 0;
    for (let x = 706; x < 720; x += 0.5) {
      const near = cell(x, 251 + cliffFront(true) + 0.2), far = cell(x, 251 + cliffFront(true) + CLIFF_FOOT.earth[1] + 0.6);
      n++; if (F.patch[near] > 0.5) bare++; if (F.B[near] > 0.5) shade++;
      if (F.G[far] > 0.3) grass++;
    }
    expect(bare / n).toBeGreaterThan(0.6);
    expect(shade / n).toBeGreaterThan(0.8);
    expect(grass).toBeGreaterThan(0);
  });
  it('places foot spots on the drop side of a face', () => {
    // a face running east, its drop to the south (+y): the way out is +y
    const sp = cliffFootSpots([[0, 0], [10, 0]]);
    expect(sp.length).toBeGreaterThan(2);
    for (const p of sp) expect(p.out[1]).toBeCloseTo(1);
  });
  it('draws each stone in a few dozen triangles', () => {
    const g = screeGeometry([{ x: 0, y: 0, h: 0, r: 0.5, seed: 0.3 }, { x: 3, y: 0, h: 0, r: 0.3, seed: 0.7 }], (m) => m / 0.6);
    const tris = g.getAttribute('position').count / 3;
    expect(tris).toBeGreaterThan(20);
    expect(tris).toBeLessThan(100);
    expect(g.getAttribute('aSoil').count).toBe(g.getAttribute('position').count);
  });
});

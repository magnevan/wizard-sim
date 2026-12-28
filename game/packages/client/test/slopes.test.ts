/** The slopes that join a generated land's shelves (world/slopes.ts), by the same rule as the land's compiler (its half: tools/kit/test_slopes.py). */
import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { bridgeWall } from '../src/world/kit-bridge';
import { bend, footOf } from '../src/world/relief';
import { holdRelief, reliefAt, setRelief, still } from '../src/world/relief-map';
import { runAll } from '../src/slices';
import { faceAt, joinedAt, lieOver, setSlopes } from '../src/world/slopes';

const M = 1 / 0.6, G = 2;
/** Heights in metres, a row of corners at a time; `wet`: corners under water. */
function land(rows: number[][], wet: number[] = []): void {
  const flat = rows.flat(), v = new DataView(new ArrayBuffer(flat.length * 2)), bits = new Uint8Array(Math.ceil(flat.length / 8));
  flat.forEach((m, k) => v.setInt16(k * 2, Math.round(m * 100), true)); for (const k of wet) bits[k >> 3] |= 1 << (k & 7);
  const b64 = (b: Uint8Array): string => btoa(String.fromCharCode(...b));
  setSlopes({ step: 1.5, steep: 1.2, h: b64(new Uint8Array(v.buffer)), water: b64(bits) }, G, [(rows[0].length - 1) * G, (rows.length - 1) * G]);
}
/** The drawn ground's height at x u from the west edge, m, over the shelf at `shelf` m. */
const height = (x: number, shelf: number): number => shelf + lieOver(x, 1, shelf * M) / M;

describe('slopes between shelves', () => {
  afterEach(() => setSlopes(undefined));
  it('leaves other lands level', () => { expect(lieOver(1, 1, 0)).toBe(0); expect(joinedAt(0, 1, 2, 1, 0, 1.5)).toBe(false); });
  it('draws two joined shelves as one slope, the same from either', () => {
    land([[0.5, 1], [0.5, 1]]);
    expect(joinedAt(0.5, 1, 1.5, 1, 0, 1.5)).toBe(true);
    for (const x of [0.2, 1, 1.8]) { expect(height(x, 0)).toBeCloseTo(0.5 + x / 4, 5); expect(height(x, 1.5)).toBeCloseTo(0.5 + x / 4, 5); }
  });
  it('breaks off where it is steep, each side at its own height', () => {
    land([[0.2, 3.1], [0.2, 3.1]]);
    expect(joinedAt(0.5, 1, 1.5, 1, 0, 3)).toBe(false);
    expect(height(1, 0)).toBeCloseTo(0.2, 5); expect(height(1, 3)).toBeCloseTo(3.1, 5);
  });
  it('keeps turf that hangs out over a cliff up at the brink, not on the ground below', () => {
    land([[3.1, 3.1, 0.2, 0.2], [3.1, 3.1, 0.2, 0.2]]);
    expect(height(4.4, 3)).toBeCloseTo(3.1, 5); expect(height(4.4, 0)).toBeCloseTo(0.2, 5);
  });
  it('joins nothing to water', () => { land([[0.5, 1], [0.5, 1]], [1, 3]); expect(joinedAt(0.5, 1, 1.5, 1, 0, 1.5)).toBe(false); expect(lieOver(1.9, 1, 1.5 * M)).toBe(0); });
  it('holds two corners on one shelf together, however far apart they are', () => { land([[0.76, 2.2], [0.76, 2.2]]); expect(height(1, 1.5)).toBeCloseTo(1.48, 5); });
  it('gives a cliff the ground above it for a top and the ground below it for a foot, also a little past its edge', () => {
    land([[3.4, 3.4, 0.3, 0.3], [3.4, 3.4, 0.3, 0.3]]); const at: [number, number] = [0, 0];
    for (const x of [1.6, 3, 4.4]) { faceAt(x, 1, 3 * M, 0, at); expect(at[0] / M).toBeCloseTo(3.4, 2); expect(at[1] / M).toBeCloseTo(0.3, 2); }
  });
  it('keeps the scene that is up on its own ground while the next one is built', () => {
    land([[0.5, 1], [0.5, 1]]); setRelief({ nx: 8, ny: 8, x0: 0, y0: 0, cell: 0.5, h: new Float32Array(64), top: new Float32Array(64) });
    const was = reliefAt(1, 1, 0), held = holdRelief(); setSlopes(undefined); setRelief(null);
    expect(was).toBeGreaterThan(1); expect(reliefAt(1, 1, 0)).toBe(0); expect(held(1, 1, 0)).toBe(was); expect(reliefAt(1, 1, 0)).toBe(0);
  });
});

describe('water, and what stands in it', () => {
  afterEach(() => { setSlopes(undefined); setRelief(null); });
  it('stays where it is, though the ground beside it slopes: a bridge\'s wall, and all of a river', () => {
    land([[3.3, 3.3, 0.2, 0.2], [3.3, 3.3, 0.2, 0.2]]); setRelief({ nx: 16, ny: 8, x0: 0, y0: 0, cell: 0.5, h: new Float32Array(128), top: new Float32Array(128) });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([4.5, -2, 0.5, 5.5, -2, 0.5, 5.5, -2, 1.5], 3));
    const wall = bridgeWall(g, new THREE.Texture()), other = new THREE.Mesh(g); runAll(bend(wall, false)); runAll(bend(other, false));
    const river = still(new THREE.Group().add(new THREE.Mesh(g))), sheet = river.children[0] as THREE.Mesh; runAll(bend(sheet, false)); expect(sheet.geometry).toBe(g);
    expect(wall.geometry).toBe(g); expect(other.geometry.getAttribute('position').getY(0)).toBeGreaterThan(-1);   // (anything else lying so deep comes up to the ground)
  });
});
describe('loose stones, many to a mesh', () => {
  afterEach(() => { setSlopes(undefined); setRelief(null); });
  it('moves each whole with its own spot, also beside a drop, and leaves one that lies in the water', () => {
    land([[3.3, 3.3, 0.2, 0.2], [3.3, 3.3, 0.2, 0.2]]); setRelief({ nx: 16, ny: 8, x0: 0, y0: 0, cell: 0.5, h: new Float32Array(128), top: new Float32Array(128) });
    // two stones of two corners each: one on the upper shelf at the brink, one far under every shelf
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([1.5, 5, 1, 3.5, 5.4, 1, 1, -4, 1, 1, -3, 1], 3)); g.userData.each = [2, 1.8, 3 * M, 1, 4, 1, -4, 1];
    const m = new THREE.Mesh(g); m.updateMatrixWorld(true); runAll(bend(m, false));
    const y = [0, 1, 2, 3].map((k) => m.geometry.getAttribute('position').getY(k));
    expect(y[0]).toBeCloseTo(5.5, 5); expect(y[1]).toBeCloseTo(5.9, 5); expect(y[2]).toBe(-4); expect(y[3]).toBe(-3);
  });
});
describe('a fence on a slope', () => {
  afterEach(() => { setSlopes(undefined); setRelief(null); });
  it('finds the ground it stands on from its own spans', () => {
    const foot = footOf([[0, 0, 0, 4, 0, 0], [4, 0, 1.5, 8, 0, 3]]);
    expect(foot(1, 0.2)).toBe(0); expect(foot(6, 0)).toBeCloseTo(2.25 * M, 5); expect(foot(20, 0)).toBeCloseTo(3 * M, 5);
  });
  it('is raised with the ground, and keeps its height where it is as high as the next shelf', () => {
    land([[0.6, 0.6], [0.6, 0.6]]); setRelief({ nx: 8, ny: 8, x0: 0, y0: 0, cell: 0.5, h: new Float32Array(64), top: new Float32Array(64) });
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.2, 0.3).translate(1, 1.1, 1)); wall.updateMatrixWorld(true);
    runAll(bend(wall, false, false, false, footOf([[0, 1, 0, 2, 1, 0]])));
    wall.geometry.computeBoundingBox(); const { min, max } = wall.geometry.boundingBox!;
    expect(min.y).toBeCloseTo(0.6 * M, 5); expect(max.y - min.y).toBeCloseTo(2.2, 5);
  });
});

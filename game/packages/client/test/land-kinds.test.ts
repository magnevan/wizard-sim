/** The kinds of generated land (tools/wilds/lands.mjs): which one a road is dealt, what it stands there, and that each can be drawn. */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
// @ts-expect-error a script without types
import { dressLand, landOf, LANDS } from '../../../../tools/wilds/lands.mjs';
import * as THREE from 'three';
import { kitArtFor } from '../src/view3d/kit-art-for';
import { setWood, WOOD_U } from '../src/world/wood-ground';
import { inLandRock, landName, landScarps, setLand } from '../src/world/land-look';

const at = (p: string) => fileURLToPath(new URL(`../../../../${p}`, import.meta.url));
const kit = JSON.parse(readFileSync(at('tools/kit/kit.json'), 'utf8'));
const has = (piece: string): boolean => { const [cls, name] = piece.split('.'); return !!(kit.pieces?.[piece] ?? kit[piece] ?? kit[cls]?.[name]); };
const ids = Array.from({ length: 400 }, (_, i) => `land${(i * 7919 + 4096).toString(16).padStart(8, '0')}`);

describe('kinds of land', () => {
  it('deals every kind, the same one to an id each time, and none to a road made by hand', () => {
    const dealt = ids.map((id) => landOf(id, '')?.name ?? 'wood');
    for (const name of ['wood', ...Object.keys(LANDS)]) expect(dealt.filter((d) => d === name).length, name).toBeGreaterThan(ids.length * 0.2);
    expect(ids.map((id) => landOf(id, '')?.name ?? 'wood')).toEqual(dealt);
    expect(landOf('trip2', '')).toBeNull();
    expect(landOf(ids[0], 'none')).toBeNull();
    expect(() => landOf(ids[0], 'marsh')).toThrow(/no land/);
  });

  it.each(Object.keys(LANDS))('%s stands only pieces and looks that exist, and has painted ground', (name) => {
    const land = LANDS[name], rolls = Array.from({ length: 100 }, (_, i) => i / 100);
    const pieces = new Set<string>([...rolls.map(land.tree), ...rolls.map(land.by), ...Object.values(land.swap), ...land.wood.pieces].filter(Boolean) as string[]);
    for (const p of pieces) expect(has(p), p).toBe(true);
    for (const look of [land.builders, land.others].filter(Boolean)) expect(existsSync(at(`tools/kit/looks/${look}.json`)), look).toBe(true);
    expect(existsSync(at(`game/content/generated/textures/land-${name}.png`))).toBe(true);
    setLand(name); expect(landName()).toBe(name); setLand();
  });

  it('puts rock only where the ground round it is level, a smaller one or none elsewhere', () => {
    const trees = Array.from({ length: 200 }, (_, i) => ({ id: `t${i}`, piece: 'setpiece.tree-oak', at: [i, 0] }));
    const count = (even: (at: number[], r: number) => boolean) => { const got = dressLand({ name: 'pass', ...LANDS.pass }, trees, 'seed', even) as { piece: string }[]; return (piece: string) => got.filter((o) => o.piece === piece).length; };
    expect(count(() => true)('dress.crag')).toBeGreaterThan(40);
    const narrow = count((_, r) => r < 2);
    expect(narrow('dress.crag') + narrow('dress.outcrop')).toBe(0);
    expect(narrow('dress.lawn-stone')).toBeGreaterThan(40);
    expect(count(() => false)('dress.lawn-stone')).toBe(0);
  });
});

describe("the old wood's ground", () => {
  const art = (p: string, land?: string) => kitArtFor({ floors: [{ mat: 'meadow' }], instances: [{ p }], land } as never, {}, () => true).textures;
  it('is loaded with the giant trees, and nowhere else', () => {
    expect(art('setpiece.tree-old')).toContain('land-wood');
    expect(art('setpiece.tree-oak')).not.toContain('land-wood');
    expect(art('setpiece.tree-old', 'chalk')).not.toContain('land-wood');
  });
  it('lies round every giant, however many a map has, and is gone on the next map', () => {
    const giants = Array.from({ length: 90 }, (_, k) => ({ p: 'setpiece.tree-old', x: (k % 10) * 12 + 1, y: Math.floor(k / 10) * 12 + 1 }));
    setWood([...giants, { p: 'setpiece.tree-oak', x: 900, y: 900 }]);
    const n = WOOD_U.grWoodN.value, at = WOOD_U.grWoodAt.value;
    const far = giants.map((g) => Math.min(...Array.from({ length: n }, (_, k) => Math.hypot(at[k * 2] - g.x, at[k * 2 + 1] - g.y))));
    expect(Math.max(...far)).toBeLessThan(24);
    expect(Math.max(...at.slice(0, n * 2))).toBeLessThan(200);
    setWood(null);
    expect([WOOD_U.grWood.value, WOOD_U.grWoodN.value]).toEqual([0, 0]);
  });
});

describe("a land's painted ground", () => {
  it('has a tile for every layer its shader asks for, and the loose stones their height', () => {
    for (const [land, tiles] of [['chalk', 4], ['pass', 5]] as const) {
      const png = readFileSync(at(`game/content/generated/textures/land-${land}.png`));
      expect([land, png.readUInt32BE(16), png.readUInt32BE(20), png[25]]).toEqual([land, 512, tiles * 576, 6]);   // (6: with alpha)
    }
  });
});

describe("a land's rock", () => {
  /** A shader's text as three gives it to a material, its includes still in it. */
  const assembled = (m: THREE.MeshStandardMaterial) => {
    const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    m.onBeforeCompile(sh as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
    return sh;
  };
  it.each([['plain', false], ['with a rim', true]] as const)('declares and fills in all that it reads, on a material of its own (%s)', (_, rim) => {
    const { vertexShader: v, fragmentShader: f } = assembled(inLandRock(new THREE.MeshStandardMaterial(), rim));
    const read = new Set(f.match(/\bv(?:Tp|Rim)\w*/g));
    expect(read.size).toBeGreaterThan(1);
    for (const n of read) { for (const s of [v, f]) expect(s.match(new RegExp(`varying \\w+ ${n};`, 'g')), n).toHaveLength(1); expect(v, n).toMatch(new RegExp(`\\b${n} = `)); }
  });
});

it('bares the low side of a step, and nothing out on level ground', () => {
  const nx = 60, ny = 40, N = nx * ny, top = Float32Array.from({ length: N }, (_, q) => (q % nx < 20 ? 2 : 0)), patch = new Float32Array(N);
  setLand('chalk');
  landScarps({ nx, ny, x0: 0, y0: 0, cell: 0.5, top, lawn: new Uint8Array(N).fill(1), patch, long: new Float32Array(N), worn: new Float32Array(N), dWear: new Float32Array(N).fill(9), noise: () => 0.5 });
  setLand();
  const row = Array.from(patch.slice(20 * nx, 21 * nx));
  expect(row[20]).toBe(1); expect(row[22]).toBeGreaterThan(0.5);
  expect(row.slice(28).every((v) => v === 0)).toBe(true); expect(row.slice(0, 18).every((v) => v === 0)).toBe(true);
});

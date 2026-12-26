/** The kinds of generated land (tools/wilds/lands.mjs): which one a road is dealt, what it stands there, and that each can be drawn. */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
// @ts-expect-error a script without types
import { dressLand, landOf, LANDS } from '../../../../tools/wilds/lands.mjs';
import { landName, setLand } from '../src/world/land-look';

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

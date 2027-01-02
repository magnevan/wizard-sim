import { beforeAll, describe, expect, it } from 'vitest';
import { CHALLENGES, KIND, MAX_SEATS, MAX_WALLS, MINE, NO_INPUT, PLACES, T, TERRAIN, challengeNow, createWorld, hashWorld, loadRoom, mineBlock, mineLeft, mineNow, mineStirs, mineStones, restore, snapshot, step, type World } from '../src';
import { weaponBlow, type Blow } from '../src/blows';
import { WALL, compile } from '../src/compile';
import { chain } from '../src/effects';
import { indoorsClip } from '../src/indoors';
import { damageWall } from '../src/walls';
import { blowMine } from '../src/mine';
import { N_EL } from '../src/elements';

const still = Array.from({ length: MAX_SEATS }, () => NO_INPUT), ID = 'out-of-the-mine';
const [px, py] = PLACES.deep, way = CHALLENGES.find((f) => f.id === ID)!.mine!;
/** The middle of its galleries from the first hall on, y; and a spot in the one behind the first rock. */
const mid = 11, BACK = way.blocks[0].at[2] + 20;
const mine = (players = 1): World => createWorld(7, players, { room: 'challenge', checkpoint: ID });
const run = (w: World, secs: number): void => { for (let t = 0; t < T(secs); t++) step(w, still); };
/** Nobody in it but the wizards. */
const empty = (players = 1): World => { const w = mine(players); for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) w.bodies.kind[i] = KIND.none; w.enc.state[1] |= 0x7fff00; return w; };
const put = (w: World, s: number, x: number, y: number): void => { w.bodies.x[s] = px + x; w.bodies.y[s] = py + y; };
/** The wall slot of the side of block k that faces left. */
const side = (w: World, k: number): number => { for (let q = 0; q < MAX_WALLS; q++) if (w.walls.type[q] && w.walls.x1[q] === px + way.blocks[k].at[0] && w.walls.x2[q] === w.walls.x1[q] && w.walls.y1[q] === py + way.blocks[k].at[1]) return q; return -1; };
const ice = (w: World, x: number): number => { const k = w.walls.type.indexOf(WALL.none), wl = w.walls; wl.type[k] = WALL.ice; wl.owner[k] = 0; wl.hp[k] = wl.maxHp[k] = 500; wl.born[k] = w.clock[0]; wl.x1[k] = wl.x2[k] = px + x; wl.y1[k] = py - 1; wl.y2[k] = py + 1; wl.els.fill(0, k * N_EL, (k + 1) * N_EL); return k; };

beforeAll(async () => { await loadRoom('challenge'); });

describe('a mine that comes down', () => {
  const roof = (w: World, edge: number, secs = 8): void => { w.mine!.st.n[0] = T(secs); w.mine!.st.edge[0] = edge; };
  it('is still, then falls in and comes on, and buries who is under it', () => {
    const w = empty(), b = w.bodies;
    const x = way.to - 1; put(w, 0, x, 0);
    run(w, way.begins - 0.2); expect([mineNow(w)!.begun, b.hp[0]]).toEqual([false, b.maxHp[0]]);
    expect(mineLeft(w, x)).toBeCloseTo(0.2, 1);
    run(w, 0.4); expect([mineNow(w)!.begun, b.downed[0]]).toEqual([true, 1]);
    expect(indoorsClip(w, px + way.to + 1, py, px + way.to - 4, py)).toBeLessThan(0.5); // (no way back)
  });
  it('tells how long it will be', () => {
    const w = empty(), x = BACK + 14; roof(w, BACK); put(w, 0, x, mid); w.bodies.hp[0] = w.bodies.maxHp[0] = 1e6;
    const secs = mineLeft(w, x); let t = 0; while (mineNow(w)!.to < x && t < T(30)) { step(w, still); t++; }
    expect(Math.abs(t / T(1) - secs)).toBeLessThan(MINE.lump / 2);
  });
  it('tells it right over stretches of different pace, and once the last block has given', () => {
    const out = way.blocks[way.blocks.length - 1].at[0] - 4;
    const wrong = [[BACK - 48, BACK, 1], [-30, -66, 1], [out, out - 38, 1], [out, out - 30, 0]].map(([x, edge, shut]) => {
      const w = empty(); roof(w, Math.min(x, edge)); if (!shut) w.mine!.st.hp[way.blocks.length - 1] = 0;
      put(w, 0, Math.max(x, edge), mid); w.bodies.maxHp[0] = 1e6;
      const at = Math.max(x, edge), secs = mineLeft(w, at); let t = 0;
      for (; mineNow(w)!.to < at && t < T(40); t++) { w.bodies.hp[0] = 1e6; w.bodies.x[0] = px + at; step(w, still); }
      return Math.abs(t / T(1) - secs);
    });
    expect(Math.max(...wrong)).toBeLessThan(MINE.lump / 2);
  });
  it('hurries while everybody is far ahead, and not for one who is, with another behind', () => {
    const far = empty(); roof(far, BACK - 50); put(far, 0, BACK, mid); run(far, 2);
    const near = empty(2); roof(near, BACK - 50); put(near, 0, BACK, mid); put(near, 1, BACK - 30, mid); run(near, 2);
    expect(mineNow(far)!.edge - BACK + 50).toBeGreaterThan(2 * (mineNow(near)!.edge - BACK + 50));
  });
  it('drops marked stones ahead of its edge, on everybody', () => {
    const w = empty(), b = w.bodies; roof(w, BACK - 15); put(w, 0, BACK + 15, mid); run(w, 0.5);
    const s = mineStones(w)[0]; expect(s.x).toBeGreaterThan(px + BACK - 15);
    b.x[0] = s.x; b.y[0] = s.y; const hp = b.hp[0];
    for (let t = 0; t < T(MINE.stones.warns) && b.hp[0] === hp; t++) { b.x[0] = s.x; b.y[0] = s.y; step(w, still); }
    expect(hp - b.hp[0]).toBe(MINE.stones.harm);
  });
  it('has blocks that stop a Blink until a wizard breaks them; an enemy\'s blow does nothing, a keg and a slam a part each', () => {
    const w = empty(), [x1, , x2] = way.blocks[0].at, { holds } = way.blocks[0], at = (): number => indoorsClip(w, px + x1 - 2, py + mid, px + x2 + 3, py + mid);
    expect(at()).toBeLessThan(0.5);
    damageWall(w, side(w, 0), 50, 0, NaN, NaN, 0, 0, 30); expect(mineBlock(w, 0).whole).toBe(1);
    blowMine(w, px + x1 - 2, py + mid, 3); expect(mineBlock(w, 0).whole).toBeCloseTo(1 - 1 / MINE.parts);
    blowMine(w, px + x1 - 6, py + mid, 3); expect(mineBlock(w, 0).whole).toBeCloseTo(1 - 1 / MINE.parts); // (too far)
    damageWall(w, side(w, 0), holds, 0, NaN, NaN, 0, 0, 0); expect([side(w, 0), at()]).toEqual([-1, 1]);
  });
  it('goes with the roof, and with it whatever wall a wizard has put up', () => {
    const w = empty(); roof(w, way.blocks[0].at[0] - 0.1, 20); put(w, 0, BACK, mid); const k = ice(w, way.blocks[0].at[0] - 1);
    run(w, 2.5); expect([side(w, 0), w.walls.type[k]]).toEqual([-1, WALL.none]);
  });
  it('throws the crowd by it down as it gives, and the mine then chases its wizard out without reaching who runs', () => {
    const w = empty(), b = w.bodies, last = way.blocks.length - 1, [x1] = way.blocks[last].at, i = 20; roof(w, x1 - 25, 30); put(w, 0, x1 - 2, mid);
    b.kind[i] = KIND.enemy; b.arch[i] = 0; b.hp[i] = b.maxHp[i] = 50; b.r[i] = 0.3; put(w, i, x1 - 4, mid + 1);
    damageWall(w, side(w, last), way.blocks[last].holds, 0, NaN, NaN, 0, 0, 0); expect(b.down[i]).toBeGreaterThan(0);
    for (let t = 0; t < T(8) && !challengeNow(w)!.over; t++) { b.hp[0] = b.maxHp[0]; step(w, [{ ...NO_INPUT, moveX: 127, aimX: 127 }, ...still.slice(1)]); }
    expect([challengeNow(w)!.over, b.downed[0]]).toEqual(['won', 0]); expect(mineNow(w)!.edge).toBeGreaterThan(x1 - 5);
  });
  it('can be struck open with a weapon and by Lightning', () => {
    const w = empty(), x = way.blocks[0].at[0]; put(w, 0, x - 1, mid);
    weaponBlow(w, 0, 0, { dmg: 15, scale: 1, reach: 3, half: 0.15, knock: 0, look: 0, p: null, move: 'strike' } as Blow);
    const { whole } = mineBlock(w, 0); expect(whole).toBeLessThan(1);
    chain(w, 0, compile(['lightning', 'lightning'], 'force'), 0, 1); expect(mineBlock(w, 0).whole).toBeLessThan(whole);
  });
  it('sends the crowd up out of burrows that show it first, and shuts those the roof has passed', () => {
    const w = empty(), b = w.bodies, hall = way.blocks[way.blocks.length - 1].at[0] - 15; roof(w, hall - 50, 60); put(w, 0, hall, mid);
    const { from, most } = way.stands[way.stands.length - 1], stirred = new Set<number>(), came: number[] = [];
    for (let t = 0; t < T(14); t++) { const had = [...b.kind]; b.hp[0] = b.maxHp[0]; step(w, still); way.burrows.forEach((_, k) => { if (mineStirs(w, k) > 0.5) stirred.add(k); }); for (let i = MAX_SEATS; i < had.length; i++) if (b.kind[i] === KIND.enemy && !had[i]) came.push(way.burrows.findIndex(([x, y]) => Math.hypot(b.x[i] - px - x, b.y[i] - py - y) < 1.5)); }
    expect(came.length).toBeGreaterThan(8); expect(came.every((k) => stirred.has(k) && from.includes(k))).toBe(true);
    expect([...b.kind.keys()].filter((i) => b.kind[i] === KIND.enemy && b.hp[i] > 0).length).toBeLessThanOrEqual(most);
    roof(w, way.out - 1, 90); expect(way.burrows.every((_, k) => mineStirs(w, k) === 0)).toBe(true);
  });
  it('has harder rock for more wizards', () => {
    const w = empty(3), { holds } = way.blocks[0]; damageWall(w, side(w, 0), holds, 0, NaN, NaN, 0, 0, 0);
    expect(mineBlock(w, 0).whole).toBeCloseTo(1 - 1 / (1 + 2 * MINE.party.rock));
  });
  it('is won by who gets out, with everybody who stands, and not by beating all', () => {
    const w = empty(2);
    run(w, 1); expect(challengeNow(w)!.over).toBeUndefined();
    put(w, 0, way.out + 2, 0); run(w, 0.5); expect(challengeNow(w)!.over).toBeUndefined();
    put(w, 1, way.out + 2, 1); run(w, 0.1); expect(challengeNow(w)!.over).toBe('won');
  });
  it('lets them keep their places until it begins', () => {
    const w = mine(), b = w.bodies, at = [...b.x], foes = [...b.kind.keys()].filter((i) => b.kind[i] === KIND.enemy); run(w, way.begins - 0.5);
    expect(foes.length).toBeGreaterThan(0); expect(foes.every((i) => Math.abs(b.x[i] - at[i]) < 0.5)).toBe(true);
  });
  it('goes on the same from a snapshot', () => {
    const w = mine(); run(w, way.begins - 1);
    const snap = snapshot(w); run(w, 6); const after = hashWorld(w);
    restore(w, snap); run(w, 6); expect(hashWorld(w)).toBe(after);
  });
  it('leaves the wizards room for their own walls', () => {
    const w = mine(); let n = 0; for (let k = 0; k < MAX_WALLS; k++) if (w.walls.type[k] && w.walls.owner[k] === TERRAIN) n++;
    expect(n).toBeLessThan(MAX_WALLS / 2.5);
  });
});

import { beforeAll, describe, expect, it } from 'vitest';
import { ARCH, BTN, CHALLENGES, EL, KIND, MAX_SEATS, MAX_WALLS, MINE, NO_INPUT, PLACES, T, TERRAIN, challengeNow, createWorld, devRefillRunes, hashWorld, loadRoom, mineBlock, mineNow, restore, snapshot, step, type PlayerInput, type World } from '../src';
import { weaponBlow, type Blow } from '../src/blows';
import { WALL, compile } from '../src/compile';
import { chain } from '../src/effects';
import { indoorsClip } from '../src/indoors';
import { damageWall } from '../src/walls';
import { N_EL } from '../src/elements';

const still = Array.from({ length: MAX_SEATS }, () => NO_INPUT), ID = 'the-falling-mine';
const [px, py] = PLACES.deep, way = CHALLENGES.find((f) => f.id === ID)!.mine!;
const mine = (players = 1): World => createWorld(7, players, { room: 'challenge', checkpoint: ID });
const run = (w: World, secs: number): void => { for (let t = 0; t < T(secs); t++) step(w, still); };
/** Nobody in it but the wizards. */
const empty = (players = 1): World => { const w = mine(players); for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) w.bodies.kind[i] = KIND.none; w.enc.state[1] |= 0x7fff00; return w; };
const put = (w: World, s: number, x: number, y: number): void => { w.bodies.x[s] = px + x; w.bodies.y[s] = py + y; };
/** The wall slot of the side of block k that faces left. */
const side = (w: World, k: number): number => { for (let q = 0; q < MAX_WALLS; q++) if (w.walls.type[q] && w.walls.x1[q] === px + way.blocks[k].at[0] && w.walls.x2[q] === w.walls.x1[q] && w.walls.y1[q] === py + way.blocks[k].at[1]) return q; return -1; };
const ice = (w: World, x: number): number => { const k = w.walls.type.indexOf(WALL.none), wl = w.walls; wl.type[k] = WALL.ice; wl.owner[k] = 0; wl.hp[k] = wl.maxHp[k] = 500; wl.born[k] = w.clock[0]; wl.x1[k] = wl.x2[k] = px + x; wl.y1[k] = py - 1; wl.y2[k] = py + 1; wl.els.fill(0, k * N_EL, (k + 1) * N_EL); return k; };

beforeAll(async () => { await loadRoom('challenge'); });

describe('a mine that falls in', () => {
  it('cracks, then buries who is under it, and its wizard comes out ahead with a third of their health gone', () => {
    const w = empty(), b = w.bodies, secs = way.sections[0][1];
    put(w, 0, -56, 1);
    run(w, secs - MINE.warns - 0.5); expect(mineNow(w)!.next!.cracks).toBe(false);
    run(w, 1); expect(mineNow(w)!.next!.cracks).toBe(true); expect(b.hp[0]).toBe(b.maxHp[0]);
    run(w, MINE.warns);
    expect(mineNow(w)).toMatchObject({ fallen: 1, to: -50 });
    expect(b.hp[0] / b.maxHp[0]).toBeCloseTo(1 - MINE.buries, 1);
    expect(b.x[0]).toBeGreaterThan(px - 50);
    expect(indoorsClip(w, b.x[0], b.y[0], px - 58, py)).toBeLessThan(0.5); // (no way back)
  });
  it('kills enemies, and throws a wizard past a block that is still shut', () => {
    const w = empty(), b = w.bodies, i = 20;
    Object.assign(w.mine!.st.n, { 0: 2, 1: 2 });
    b.kind[i] = KIND.enemy; b.arch[i] = ARCH.brute; b.hp[i] = b.maxHp[i] = 345; b.r[i] = 0.85; b.x[i] = px - 35; b.y[i] = py + 8;
    put(w, 0, -38.5, 0);
    run(w, 0.1);
    expect(b.hp[i] > 0 && b.kind[i] === KIND.enemy).toBe(false);
    expect(mineNow(w)!.to).toBe(-30);
    expect(b.x[0]).toBeGreaterThan(px - 30);
    expect(side(w, 0)).toBe(-1);
  });
  it('is held up once a section by a wizard\'s own rock or ice, which goes with it', () => {
    const w = empty();
    put(w, 0, -44, -2); w.mine!.st.n[1] = T(MINE.warns) - 5;
    const k = ice(w, -52); w.walls.hp[k] = 1e9;
    run(w, 1); expect(mineNow(w)!.next!.held).toBeGreaterThan(MINE.holds - 1.2);
    run(w, MINE.holds - 1); expect(mineNow(w)!.fallen).toBe(0);
    run(w, MINE.warns + 0.5); expect(mineNow(w)!.fallen).toBe(1);
    expect(w.walls.type[k]).toBe(WALL.none);
  });
  it('hurries while the last of them is far ahead, and never past its warning', () => {
    const w = empty(); put(w, 0, -20, 9);
    run(w, 5); expect(mineNow(w)!.next!.cracks).toBe(true);
    run(w, MINE.warns - 1.2); expect(mineNow(w)!.fallen).toBe(0);
  });
  it('has blocks that stop a Blink until a wizard breaks them: timber soonest by Fire, and the roof comes sooner for it', () => {
    const w = empty(), at = (x1: number, y: number, x2: number): number => indoorsClip(w, px + x1, py + y, px + x2, py + y);
    expect([at(-39, 0, -30) < 0.5, at(-7, -7, 3) < 0.5]).toEqual([true, true]);
    damageWall(w, side(w, 0), 50, 0, NaN, NaN, 0, 0, 30); expect(mineBlock(w, 0).whole).toBe(1); // (an enemy's blow does nothing)
    damageWall(w, side(w, 0), MINE.rocks / 2, 1, NaN, NaN, 0, 0, 0); expect(mineBlock(w, 0).whole).toBeCloseTo(0.5);
    damageWall(w, side(w, 0), MINE.rocks / 2, 0, NaN, NaN, 0, 0, 0); expect([side(w, 0), at(-39, 0, -30)]).toEqual([-1, 1]);
    const was = mineNow(w)!.next!.secs;
    damageWall(w, side(w, 1), MINE.timber / MINE.burns + 1, 1, NaN, NaN, 0, 0, 0);
    expect([side(w, 1), was - mineNow(w)!.next!.secs]).toEqual([-1, MINE.costs]);
  });
  it('never cuts its warning short when timber goes while a wall holds it', () => {
    const w = empty(); put(w, 0, -44, -2); w.mine!.st.n[1] = T(MINE.warns) - 5; ice(w, -52); run(w, 1);
    damageWall(w, side(w, 1), MINE.timber, 1, NaN, NaN, 0, 0, 0);
    const { secs, held } = mineNow(w)!.next!; expect(secs - held).toBeGreaterThan(MINE.warns - 0.2);
  });
  it('beats a wizard it has buried three times from full health', () => {
    const w = empty(2), b = w.bodies; put(w, 1, 0, 8);
    for (let k = 0; k < 3; k++) { expect(b.downed[0]).toBe(0); put(w, 0, mineNow(w)!.to + 2, 0); w.mine!.st.n[1] = 1; run(w, 0.05); }
    run(w, 0.1); expect(b.hp[0]).toBeLessThanOrEqual(0);
  });
  it('can be struck open with a weapon and by Lightning, from either side', () => {
    const w = empty();
    for (const [x, face] of [[-38, 0], [-32, 0.5]]) {
      put(w, 0, x, 0);
      weaponBlow(w, 0, face, { dmg: 15, scale: 1, reach: 3, half: 0.15, knock: 0, look: 0, p: null, move: 'strike' } as Blow);
      const { whole } = mineBlock(w, 0); expect(whole).toBeCloseTo(x < -35 ? 0.9 : 0.55, 1);
      const spec = compile(['lightning', 'lightning'], 'force'); chain(w, 0, spec, face, 1);
      expect(mineBlock(w, 0).whole).toBeLessThan(whole); w.mine!.st.hp[0] = MINE.rocks * 0.65;
    }
  });
  it('can be shot open', () => {
    const w = empty(), key = (id: number): PlayerInput => ({ ...NO_INPUT, press0: id, aimX: 128 });
    put(w, 0, -42, 0);
    let t = 0;
    for (; t < T(14) && side(w, 0) >= 0; t++) { if (t % 300 === 0) devRefillRunes(w, 0); const k = t % 150; step(w, [k < 30 && k % 10 === 0 ? key([EL.fire, EL.arcane, EL.fire][k / 10]) : { ...NO_INPUT, aimX: 128, buttons: k > 35 ? BTN.force : 0 }, ...still.slice(1)]); }
    expect(side(w, 0)).toBe(-1);
  });
  it('is won by who gets out, with everybody who stands, and not by beating all', () => {
    const w = empty(2);
    run(w, 1); expect(challengeNow(w)!.over).toBeUndefined();
    put(w, 0, 62, 0); run(w, 0.5); expect(challengeNow(w)!.over).toBeUndefined();
    put(w, 1, 62, 1); run(w, 0.1); expect(challengeNow(w)!.over).toBe('won');
  });
  it('lets them keep their places until they see a wizard', () => {
    const w = mine(), b = w.bodies, at = [...b.x]; put(w, 0, -53, 0); run(w, 4);
    const foes = [...b.kind.keys()].filter((i) => b.kind[i] === KIND.enemy);
    expect(foes.length).toBe(5); expect(foes.every((i) => Math.abs(b.x[i] - at[i]) < 0.5)).toBe(true);
    put(w, 0, -43, 8); run(w, 1); expect(foes.some((i) => Math.abs(b.x[i] - at[i]) > 1)).toBe(true);
  });
  it('goes on the same from a snapshot', () => {
    const w = mine(); put(w, 0, -56, 1); run(w, 12);
    const snap = snapshot(w); run(w, 6); const after = hashWorld(w);
    restore(w, snap); run(w, 6); expect(hashWorld(w)).toBe(after);
  });
  it('leaves the wizards room for their own walls', () => {
    const w = mine(); let n = 0; for (let k = 0; k < MAX_WALLS; k++) if (w.walls.type[k] && w.walls.owner[k] === TERRAIN) n++;
    expect(n).toBeLessThan(MAX_WALLS / 2.5);
  });
});

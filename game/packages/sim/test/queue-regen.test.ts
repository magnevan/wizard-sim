/** Queued runes come back in a fight only, and can't be saved for the next one. why: design/2026-12-30-queued-runes-come-back-in-a-fight */
import { beforeEach, describe, expect, it } from 'vitest';
import type { Element } from '@wizard-sim/rules';
import { ARCH, BTN, EL, KIND, N_EL, NO_INPUT, RUNES, T, WALL, WARD, createWorld, elementId, fighting, quiet, runeMax, spawnEnemy, step, wardsOn, type PlayerInput, type World } from '../src';
import { applyHit, type HitOpts } from '../src/hit';
import { strike } from '../src/enemies';
import { batterWall } from '../src/wallblow';
import { damageWall } from '../src/walls';

let w: World, foe: number;
/** Whoever has an input is stepped; the foe is held where it is, unhurt, and stunned, so that only the tests hit anybody. */
function tick(n = 1, over: Partial<PlayerInput> = {}): void {
  const b = w.bodies, x = b.x[foe], y = b.y[foe];
  for (let k = 0; k < n; k++) {
    if (b.kind[foe] === KIND.enemy) { b.stun[foe] = 99; b.x[foe] = x; b.y[foe] = y; b.hp[foe] = b.maxHp[foe]; }
    step(w, [{ ...NO_INPUT, ...over }, NO_INPUT]);
  }
}
const queue = (...els: Element[]): void => { for (const e of els) tick(1, { press0: elementId(e) }); };
const fire = (seat = 0): number => w.seats.runes[seat * N_EL + EL.fire - 1];
const PUFF: HitOpts = { scale: 0.01, heal: false, scald: false, freeze: false, source: 0, dirX: 1, dirY: 0, push: 0 };
const els = (e: Element): Uint8Array => { const a = new Uint8Array(N_EL); a[EL[e] - 1] = 1; return a; };
const hitFoe = (): void => { applyHit(w, foe, els('earth'), 0, { ...PUFF, down: false }); };
const max = (): number => runeMax(w, 0, EL.fire);
/** Seconds of regen that bring back `n` runes of one element, and a little more. */
const back = (n: number): number => Math.ceil(60 * n / RUNES.regen) + 10;

beforeEach(() => {
  w = createWorld(5, 2, { room: 'sanctum', dummies: false });
  foe = spawnEnemy(w, ARCH.swarmer, w.bodies.x[0] + 12, w.bodies.y[0]);
});

describe('runes behind a queued spell', () => {
  it('stay away while no enemy has been met, however near one stands', () => {
    queue('fire', 'fire', 'fire');
    tick(T(10));
    expect(quiet(w)).toBe(false); // (which is why quiet.ts can't be the test)
    expect(fire()).toBeCloseTo(max() - 3, 5);
  });

  it('come back once you hit an enemy, for five seconds after the last hit', () => {
    queue('fire', 'fire', 'fire', 'fire', 'fire');
    hitFoe();
    tick(T(RUNES.fightFor) - 2);
    expect(fire()).toBeCloseTo(RUNES.fightFor * RUNES.regen, 1);
    for (let k = 0; k < 6; k++) { hitFoe(); tick(T(2)); }
    expect(fire()).toBeCloseTo(max(), 5); // never above the pool
    tick(1, { buttons: BTN.clear }); tick(2);
    expect(fire()).toBeCloseTo(max(), 5); // nor after a cancel
  });

  it('never make a spell deeper than its pool', () => {
    const n = runeMax(w, 0, EL.earth), earth = EL.earth - 1;
    expect(n).toBe(4); // (fewer than the queue has places)
    queue('earth', 'earth', 'earth', 'earth');
    for (let k = 0; k < 6; k++) { hitFoe(); tick(T(2)); }
    expect(w.seats.runes[earth]).toBeCloseTo(n, 5);
    queue('earth');
    expect([w.seats.queueLen[0], w.seats.runes[earth]]).toEqual([n, n]);
  });

  it('come back when an enemy hits you, also a blow that is stopped, but not when you or a friend do', () => {
    queue('fire', 'fire');
    applyHit(w, 0, els('earth'), 0, { ...PUFF, source: 0 });
    applyHit(w, 0, els('earth'), 0, { ...PUFF, source: 1 });
    expect(fighting(w, 0) || fighting(w, 1)).toBe(false);
    strike(w, foe, 0, 0.1, 0, 1, 0);
    expect([fighting(w, 0), fighting(w, 1)]).toEqual([true, false]);
    tick(back(2));
    expect(fire()).toBeGreaterThan(max() - 2 + 1.9);
  });

  it('come back for whoever heals a friend who fights, for as long as that friend does', () => {
    const heal = { ...PUFF, heal: true };
    applyHit(w, 1, els('life'), 0, heal);
    expect(fighting(w, 0)).toBe(false);
    strike(w, foe, 1, 1, 0, 1, 0);
    tick(T(RUNES.fightFor - 1));
    applyHit(w, 1, els('life'), 0, heal);
    expect(fighting(w, 0)).toBe(true);
    tick(T(1) + 1);
    expect(fighting(w, 0)).toBe(false);
  });

  it('come back while an enemy batters your wall', () => {
    w.walls.type[0] = WALL.barrier; w.walls.owner[0] = 0;
    batterWall(w, 0, 1, 0, 0, 0, 0, 1, 0); // (a friend's blow)
    expect(fighting(w, 0)).toBe(false);
    batterWall(w, 0, 1, 0, 0, 0, 0, foe, 0);
    expect(fighting(w, 0)).toBe(true);
  });

  it('come back for whoever wards a hurt friend who fights with Life', () => {
    const b = w.bodies;
    b.x[1] = b.x[0] + 3; b.y[1] = b.y[0];
    const at = { aimX: 3 * 32, aimY: 0 };
    strike(w, foe, 1, 30, 0, 1, 0);
    for (const e of ['shield', 'life'] as Element[]) tick(1, { ...at, press0: elementId(e) });
    expect(fighting(w, 0)).toBe(false);
    tick(1, { ...at, buttons: BTN.self }); tick(40, at);
    expect(wardsOn(w, 1, WARD.ward).length).toBe(1);
    expect(fighting(w, 0)).toBe(true);
  });

  it('come back while a big foe breaks a wall of yours outside the usual blows, but not when a wagon does', () => {
    w.walls.type[0] = WALL.barrier; w.walls.owner[0] = 0;
    damageWall(w, 0, 1); expect(fighting(w, 0)).toBe(false);
    damageWall(w, 0, 1, 0, 0, 0, 0, 0, foe); expect(fighting(w, 0)).toBe(true);
  });

  it('come back while your ward on a friend takes an enemy\'s blows', () => {
    const b = w.bodies;
    b.x[1] = b.x[0] + 3; b.y[1] = b.y[0];
    const at = { aimX: 3 * 32, aimY: 0 };
    tick(1, { ...at, press0: elementId('shield') }); tick(1, { ...at, buttons: BTN.self }); tick(40, at);
    expect([wardsOn(w, 1, WARD.ward).length, fighting(w, 0)]).toEqual([1, false]);
    strike(w, foe, 1, 5, 0, 1, 0);
    expect(fighting(w, 0)).toBe(true);
  });

  it('are gone once you stop fighting, also with another enemy near: the next fight starts with full pools at most', () => {
    queue('fire', 'fire', 'fire');
    for (let k = 0; k < 4; k++) { hitFoe(); tick(T(2)); }
    expect(fire()).toBeGreaterThan(max() - 0.1);
    expect(fighting(w, 0)).toBe(true); // (time to cast it)
    tick(T(RUNES.fightFor));
    expect(quiet(w)).toBe(false);
    expect(fire()).toBeCloseTo(max() - 3, 5);
    tick(1, { buttons: BTN.clear }); tick(1);
    expect(fire()).toBeCloseTo(max(), 5);
  });

  it('never come back with the knob at 0', () => {
    const was = RUNES.fightFor;
    RUNES.fightFor = 0;
    try { queue('fire', 'fire'); for (let k = 0; k < 4; k++) { hitFoe(); tick(T(1)); } expect(fire()).toBeCloseTo(max() - 2, 5); } finally { RUNES.fightFor = was; }
  });
});

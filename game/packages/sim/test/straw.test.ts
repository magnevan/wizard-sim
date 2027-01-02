import { beforeAll, describe, expect, it } from 'vitest';
import { BTN, CHALLENGES, EL, KIND, MAX_SEATS, MAX_WALLS, N_EL, NO_INPUT, PLACES, STACK, STRAW, SURF, T, TERRAIN, challengeNow, createWorld, elementId, hashWorld, loadRoom, quantize, restore, snapshot, step, strawNow, type Element, type PlayerInput, type World } from '../src/index';
import { walledOff } from '../src/indoors';
import { castOnStraw } from '../src/straw';
import { cellAt, floorDisc, surfAt, touchFloor } from '../src/surfaces';

const F = CHALLENGES.find((f) => f.id === 'harvest-barn')!, [PX, PY] = PLACES[F.place];
const still = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const barn = (): World => createWorld(7, 1, { room: 'challenge', checkpoint: 'harvest-barn' });
/** Nobody is in the barn but the wizard, who can't be hurt, and one enemy far up the yard, so that the fight goes on. */
const alone = (w: World): void => { const b = w.bodies; for (let i = MAX_SEATS + 1; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) b.kind[i] = KIND.none; b.hp[0] = b.hp[MAX_SEATS] = 1e5; b.x[MAX_SEATS] = PX; b.y[MAX_SEATS] = PY - 18; };
const run = (w: World, secs: number): void => { for (let t = 0; t < T(secs); t++) { alone(w); step(w, still); } };
const runes = (...els: number[]): Uint8Array => { const c = new Uint8Array(N_EL); for (const e of els) c[e - 1]++; return c; };
const stack = (k: number): readonly [number, number, number, number] => F.straw!.stacks[k];
/** Everywhere within 1 u of the middle of stack k's side to the open floor. */
const byStack = (k: number) => (x: number, y: number): boolean => { const [x0, y0, x1, y1] = stack(k), sx = PX + (x0 > 0 ? x0 : x1); return Math.hypot(x - sx, y - PY - (y0 + y1) / 2) < 1; };
const light = (w: World, k: number): void => castOnStraw(w, runes(EL.fire), 0, byStack(k));

beforeAll(async () => { await loadRoom('challenge'); });

describe('the straw in the harvest barn', () => {
  it('is a wall until it has burnt down, and then open floor', () => {
    const w = barn(), [x0, , x1] = stack(4), y = PY + 4.5, across = (): boolean => walledOff(w, PX + x0 - 0.5, y, PX + x1 + 0.5, y);
    expect(across()).toBe(true);
    light(w, 4); expect(w.straw!.is[4]).toBe(STACK.burning);
    run(w, STRAW.burns - 0.5); expect(across()).toBe(true);
    run(w, 1); expect([w.straw!.is[4], across()]).toEqual([STACK.ash, false]);
    light(w, 4); expect(w.straw!.is[4]).toBe(STACK.ash);
  });

  it('shuts the lane beside it with fire, and lights the stack across it, but not the one past the open floor', () => {
    const w = barn(); light(w, 4);
    run(w, 3); expect(surfAt(w, PX - 9.6, PY + 4.5)).toBe(SURF.none);
    run(w, 4); expect(surfAt(w, PX - 8.2, PY + 4.5)).toBe(SURF.fire);
    run(w, 3); expect([...w.straw!.is.slice(0, 8)]).toEqual([1, 1, 1, 1, STACK.burning, STACK.burning, 1, 1]);
    run(w, 25); expect([...w.straw!.is.slice(0, 8)]).toEqual([1, 1, 1, 1, STACK.ash, STACK.ash, 1, 1]);
    expect(surfAt(w, PX - 8.2, PY + 4.5)).toBe(SURF.none);
  });

  it('is put out by Water, which keeps it from catching for a while, and water on the floor stops the fire', () => {
    const w = barn(); light(w, 4); run(w, 2);
    castOnStraw(w, runes(EL.water), 0, byStack(4));
    expect(w.straw!.is[4]).toBe(STACK.whole);
    light(w, 4); expect(w.straw!.is[4]).toBe(STACK.whole);
    run(w, STRAW.wet); light(w, 4); expect(w.straw!.is[4]).toBe(STACK.burning);
    const v = barn(); light(v, 4);
    for (let y = -0.5; y < 9; y += 0.5) floorDisc(v, PX - 8.2, PY + y, 0.8, EL.water);
    run(v, 11); expect(v.straw!.is[5]).toBe(STACK.whole);
  });

  it('catches from fire laid at its foot, not from a moment of it, and not from Fire with Water', () => {
    const w = barn();
    floorDisc(w, PX - 3.9, PY + 4.5, 0.8, EL.fire); run(w, 0.5); expect(w.straw!.is[4]).toBe(STACK.whole);
    run(w, 1.5); expect(w.straw!.is[4]).toBe(STACK.burning);
    const v = barn(); castOnStraw(v, runes(EL.fire, EL.water), 0, byStack(4)); castOnStraw(v, runes(EL.fire, EL.life), 0, byStack(4)); run(v, 1); expect(v.straw!.is[4]).toBe(STACK.whole);
  });

  it('keeps out fire on the other side of the barn\'s wall', () => {
    const w = barn(), [x0, y0, x1] = stack(0), x = PX + (x0 + x1) / 2, y = PY + y0 - 1.3;
    floorDisc(w, x, y, 1.2, EL.fire); castOnStraw(w, runes(EL.fire, EL.fire), 0, (px, py) => Math.hypot(px - x, py - y) < 1.5); run(w, 2);
    expect([w.straw!.is[0], surfAt(w, x, y)]).toEqual([STACK.whole, SURF.fire]);
  });

  it('leaves a longer fire on the floor beside it as it is', () => {
    const w = barn(), [x0, y0, , y1] = stack(6), c = cellAt(w, PX + x0 - 0.5, PY + (y0 + y1) / 2);
    touchFloor(w, c, EL.fire, 2, 3); const life = w.surf.life[c]; light(w, 6); run(w, 1);
    expect([w.surf.heat[c], w.surf.life[c] > life - T(1.5)]).toEqual([3, true]);
  });

  it('is lit and put out by every shape of a wizard\'s own spells', () => {
    const wrong: string[] = [], [x0, y0, , y1] = stack(6), at = [PX + x0, PY + (y0 + y1) / 2];
    // (rings and bursts from beside it, the rest from the middle of the floor)
    for (const [name, button, off, hold, weapon, ...els] of [['spray', BTN.force, 2.5, 70], ['ring', BTN.area, 1.5, 1], ['placed', BTN.area, 3, 30], ['bolt', BTN.force, 4, 50, 0, 'earth'], ['beam', BTN.force, 4, 110, 0, 'arcane'], ['sword', BTN.force, 1.2, 30, 1], ['sweep', BTN.area, 1.2, 1, 1], ['strike', BTN.area, 3, 30, 0, 'lightning'], ['discharge', BTN.area, 1.5, 1, 0, 'lightning']] as [string, number, number, number, number?, ...Element[]][]) for (const el of ['fire', 'water', 'cold'] as const) {
      if (el === 'water' && els.includes('lightning')) continue; // (the two undo each other)
      const w = barn(), b = w.bodies; w.straw!.is[6] = el === 'fire' ? STACK.whole : STACK.burning;
      const tick = (over: Partial<PlayerInput>, n: number): void => { for (let t = 0; t < n; t++) { alone(w); b.x[0] = at[0] - off; b.y[0] = at[1]; b.burn[0] = 0; step(w, [quantize({ ...NO_INPUT, aimX: (name === 'ring' ? 0 : off) * 32, aimY: 0, ...over }), ...still.slice(1)]); } };
      for (const e of [el, el, ...els]) tick({ press0: elementId(e) }, 1);
      if (weapon) { tick({ buttons: BTN.weapon }, 1); tick({}, 30); }
      tick({ buttons: button }, hold); tick({}, 1); tick({}, 60);
      if (w.straw!.is[6] !== (el === 'fire' ? STACK.burning : STACK.whole)) wrong.push(`${name} of ${el}: heat ${w.straw!.heat[6].toFixed(2)}, damp ${w.straw!.damp[6].toFixed(2)}`);
    }
    expect(wrong).toEqual([]);
  });

  it('is the harvest: with too little of it left the fight is lost', () => {
    const w = barn(); expect(strawNow(w)).toEqual({ left: 8, burning: 0, all: 8, keep: 3 });
    for (let k = 0; k < 5; k++) light(w, k);
    run(w, STRAW.burns - 1); expect(challengeNow(w)!.over).toBeUndefined();
    run(w, 6); expect(strawNow(w)!.left).toBe(3); expect(challengeNow(w)!.over).toBeUndefined();
    light(w, 6); light(w, 7); run(w, STRAW.burns + 1); expect(challengeNow(w)!.over).toBe('lost');
  });

  it('goes on the same from a snapshot', () => {
    const w = barn(), v = barn();
    expect([...w.walls.owner].filter((o, k) => o === TERRAIN && w.walls.type[k]).length).toBeLessThan(MAX_WALLS / 2 - 20);
    light(w, 4); run(w, 3); restore(v, snapshot(w)); run(w, 12); run(v, 12);
    expect(hashWorld(v)).toBe(hashWorld(w));
  });
});

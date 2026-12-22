import { describe, expect, it } from 'vitest';
import { ARCH, BTN, NO_INPUT, createWorld, devRefillRunes, elementId, quantize, replaceWorld, spawnEnemy, step, type PlayerInput, type World } from '@wizard-sim/sim';
import { TuneContext } from '../src/tune-context';
import { liveSubjects, usesOf } from '../src/tune/now';

const names = (ctx: TuneContext, w: World): string[] => liveSubjects(ctx, w, 0).map((l) => l.subject.name);
function play(w: World, ctx: TuneContext, n: number, input: Partial<PlayerInput> = {}): void {
  for (let i = 0; i < n; i++) { step(w, [quantize({ ...NO_INPUT, aimX: 6, aimY: 0, ...input })]); ctx.step(w, 0); }
}
function cast(w: World, ctx: TuneContext, el: 'fire' | 'cold'): void {
  devRefillRunes(w, 0);
  play(w, ctx, 1, { press0: elementId(el) }); play(w, ctx, 5);
  play(w, ctx, 40, { buttons: BTN.force }); play(w, ctx, 40);
}

describe('the Now page', () => {
  it('is empty until you do something', () => {
    expect(names(new TuneContext(), createWorld(1, 1, { dummies: false }))).toEqual([]);
  });
  it('lists the newest spell first, then the enemies near you, and drops a far one you never fought', () => {
    const w = createWorld(1, 1, { dummies: false }), ctx = new TuneContext();
    cast(w, ctx, 'fire'); cast(w, ctx, 'cold');
    expect(names(ctx, w)).toEqual(['Frost spray', 'Flamethrower']);
    spawnEnemy(w, ARCH.brute, w.bodies.x[0] + 60, w.bodies.y[0]);
    expect(names(ctx, w)).toHaveLength(2);
    spawnEnemy(w, ARCH.swarmer, w.bodies.x[0] + 8, w.bodies.y[0]);
    expect(names(ctx, w)).toHaveLength(3);
    // a spell cast again moves up rather than showing twice
    cast(w, ctx, 'fire');
    expect(names(ctx, w).slice(0, 2)).toEqual(['Flamethrower', 'Frost spray']);
  });
  it('forgets what you did minutes ago', () => {
    const w = createWorld(1, 1, { dummies: false }), ctx = new TuneContext();
    cast(w, ctx, 'fire');
    ctx.now += 60 * 700;
    expect(names(ctx, w)).toEqual([]);
  });
  it('remembers every enemy this world has had, and forgets them in the next', () => {
    const w = createWorld(1, 1, { dummies: false }), ctx = new TuneContext();
    spawnEnemy(w, ARCH.brute, w.bodies.x[0] + 60, w.bodies.y[0]);
    play(w, ctx, 31);
    expect([...ctx.seen]).toEqual([ARCH.brute]);
    // as the game does it: the next room comes into the same world object
    replaceWorld(w, createWorld(1, 1, { dummies: false, room: 'battery' }));
    play(w, ctx, 1);
    expect(ctx.seen.has(ARCH.brute)).toBe(false);
  });
  it('knows a plain room runs its own pools and no Survive', () => {
    expect(usesOf(createWorld(1, 1), 0)).toMatchObject({ survive: false, pools: true, ownregen: true, campregen: false });
  });
});

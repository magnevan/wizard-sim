// What the shield fight tells a player (flame-text.ts), and that its view holds still under a cast (view3d/flame-lead.ts); and the stopped wall's tries (view3d/glass-try.ts).
import { describe, expect, it } from 'vitest';
import { ARCH, CART, FLAME, FLAME_PHASE, FS, FTAG, FW, KIND, NO_INPUT, T, createWorld, flameSite, spawnEnemy, step, type World } from '@wizard-sim/sim';
import { flamePrompt } from '../src/flame-text';
import { FlameLead } from '../src/view3d/flame-lead';
import { TRY, glassTry } from '../src/view3d/glass-try';
import { VIEW_H } from '../src/view3d/camera3d';

const idle = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
const open = (): World => { const w = createWorld(3, 1, { room: 'opening', checkpoint: 'shield' }); step(w, idle); return w; };
const stand = (w: World, x: number, y: number): void => { const o = flameSite(w.def)!; w.bodies.x[0] = o.x + x; w.bodies.y[0] = o.y + y; };
const head = (w: World): string | undefined => flamePrompt(w, 0)?.head;
/** The wall stopped at the cart, somebody there. */
const atCart = (): World => { const w = open(), st = w.flame!.state; st[FS.phase] = FLAME_PHASE.cart; st[FS.glass] = T(60); st[FS.held] = 1; st[FS.calm] = T(60); stand(w, -28, 5); return w; };

describe('the shield fight\'s prompts', () => {
  it('steady the well: only where X works', () => {
    const w = open(), [x, y] = flameSite(w.def)!.well;
    for (let i = 4; i < w.bodies.kind.length; i++) if (w.flame!.tag[i] !== FTAG.guard && w.flame!.tag[i]) w.bodies.kind[i] = KIND.none;
    stand(w, x + FLAME.wellReach + 0.2, y);
    expect(head(w)).toBeUndefined();
    stand(w, x + FLAME.wellReach - 0.1, y);
    expect(head(w)).toBe('Steady the well');
  });

  it('light it again: only with nobody standing on the cart', () => {
    const w = atCart(), o = flameSite(w.def)!;
    w.flame!.wedge[FW.burned] = 0.3;
    expect(head(w)).toBe('It\'s out: light it again');
    w.flame!.tag[spawnEnemy(w, ARCH.swarmer, o.x - 28, o.y - 0.3)] = FTAG.stamper;
    expect(head(w)).toBeUndefined();
  });
});

describe('the lead to the cart', () => {
  const run = (l: FlameLead, w: World, s: number, still = false) => { let at = l.frame(w, w.bodies.x[0], w.bodies.y[0], 0, 0, 0, VIEW_H, still); for (let t = 0; t < s * 30; t++) at = l.frame(w, w.bodies.x[0], w.bodies.y[0], 0, 0, 1 / 30, VIEW_H, still); return at; };
  it('waits for the wall to run on past the mended pylon, holds still under a cast, and pulls out only near the cart', () => {
    const w = open(), st = w.flame!.state, l = new FlameLead(), o = flameSite(w.def)!;
    st[FS.phase] = FLAME_PHASE.cart; st[FS.glass] = 1; stand(w, o.pylon, 5);
    expect(run(l, w, 3).x).toBeCloseTo(0);
    st[FS.glass] = T(60);
    expect(run(l, w, 3, true).x).toBeCloseTo(0);
    const far = run(l, w, 3);
    expect(far.x).toBeLessThan(-9);
    expect(far.pull).toBe(1);
    stand(w, 12, 5);
    expect(run(l, w, 1.5).pull).toBeGreaterThan(1.2);
    expect(run(l, w, 9).pull).toBe(1);
  });
});

describe('the stopped wall', () => {
  it('sends its light to the cart, again and again, until a wizard is there', () => {
    const w = atCart(), st = w.flame!.state, x0 = flameSite(w.def)!.x, at = (s: number): number | undefined => { st[FS.stopped] = Math.round(s * 60); return glassTry(w)?.x; };
    expect(at(1)).toBeUndefined();
    st[FS.held] = 0;
    expect(at(TRY.run / 2)! - x0).toBeCloseTo((CART[1] + FLAME.pylons[1]) / 2, 0);
    for (const n of [0, 1, 5]) expect(at(n * TRY.every + TRY.run + TRY.stand / 2)! - x0).toBeCloseTo(CART[1]);
    expect(glassTry(w)!.met).toBeGreaterThan(0);
    expect(at(TRY.run + TRY.stand + TRY.back + 0.1)).toBeUndefined();
    st[FS.glass] = T(1);
    expect(at(1)).toBeUndefined();
  });

  it('keeps the cart in the picture until the soldier has called for it to burn', () => {
    const w = atCart(), l = new FlameLead(); w.flame!.state[FS.held] = 0; stand(w, 13, 6.7);
    let at = { x: 0, y: 0, pull: 1 };
    for (let t = 0; t < (FLAME.seen + 3) * 30; t++) at = l.frame(w, w.bodies.x[0], w.bodies.y[0], 0, 0, 1 / 30, VIEW_H);
    expect(at.pull).toBeGreaterThan(1.3);
  });
});

// What the shield fight tells a player (flame-text.ts), and that its view holds still under a cast (view3d/flame-lead.ts).
import { describe, expect, it } from 'vitest';
import { ARCH, FLAME, FLAME_PHASE, FS, FTAG, FW, KIND, NO_INPUT, T, createWorld, flameSite, spawnEnemy, step, wallShut, type World } from '@wizard-sim/sim';
import { flamePrompt } from '../src/flame-text';
import { FlameLead } from '../src/view3d/flame-lead';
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

  it('the opening ends here: a while after the wall stands shut, along the strip and down the ramp', () => {
    const w = atCart(), st = w.flame!.state;
    st[FS.phase] = FLAME_PHASE.done; st[FS.shut] = 1;
    st[FS.shut] -= wallShut(w); // shut this tick
    expect(head(w)).toBeUndefined();
    st[FS.shut] += T(25); // (sooner once the young guard has had his say)
    for (const [x, y] of [[-28, 5], [20, 6], [-75, 5], [-31.5, 13], [-31.5, 40], [-31.5, 72]]) { stand(w, x, y); expect(head(w)).toBe('The opening ends here for now'); }
    stand(w, 100, 5);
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
    expect(run(l, w, 6).pull).toBe(1);
  });
});

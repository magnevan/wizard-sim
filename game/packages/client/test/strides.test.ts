// The legs of a walk and a run cover the ground they show (tools/sprites-3d/strides.py measures the strides).
import { describe, expect, it } from 'vitest';
import { liveMeta, liveSlugs } from '../src/art/model-pose';
import { livePose } from '../src/art/live-pose';
import type { RigState } from '../src/art/rig-state';
import { BODY_SCALE } from '../src/view3d/bodies';

describe('strides', () => {
  it('a run goes faster than twice the walk for every body with a run of its own', () => {
    const slow = liveSlugs().flatMap((slug) => {
      const { walk, run } = liveMeta(slug)!.clips;
      if (!walk?.stride || !run?.stride || run.source === walk.source) return [];
      const ratio = run.stride / run.duration / (walk.stride / walk.duration);
      return ratio > 2 ? [] : [`${slug} ${ratio.toFixed(2)}`];
    });
    expect(slow).toEqual([]);
  });
  it('one loop passes as a body goes one stride at the size it is drawn', () => {
    const { run } = liveMeta('raider-hooded')!.clips, px = run.stride! * BODY_SCALE * 16;
    const at = (dist: number) => livePose('raider-hooded', { kind: 'goblin', spd: 1, dist, faceT: 0, flash: 0, dead: 0, fell: NaN, toUp: 0, hitT: NaN, hurtT: NaN, atk: -1, hold: 0 } as unknown as RigState, 9);
    expect(at(px * 0.25).move).toBe('run');
    expect(at(px * 0.25).t).toBeCloseTo(run.duration / 4);
    expect(at(px * 1.25).t).toBeCloseTo(run.duration / 4);
  });
});

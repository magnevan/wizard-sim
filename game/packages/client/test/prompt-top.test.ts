import { describe, expect, it } from 'vitest';
import { promptTop } from '../src/hud-core';

describe("a lesson's prompt (hud-core.ts promptTop)", () => {
  it('sits just over the rune panel, in the lower half of the view', () => {
    const y = promptTop(270, 202.5, 22, false);
    expect(y + 22).toBeLessThanOrEqual(202); expect(y).toBeGreaterThan(135);
  });
  it('clears the device bar while driving, lower than the rune panel', () => {
    const y = promptTop(270, 202.5, 22, true);
    expect(y + 22).toBeLessThan(270 - 50); expect(y).toBeGreaterThan(promptTop(270, 202.5, 22, false));
  });
  it('stays on screen in a tiny view', () => { expect(promptTop(60, 20, 22, false)).toBeGreaterThanOrEqual(3); });
});

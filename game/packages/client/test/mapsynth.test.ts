/** The ground trial: absent from the shaders without its option, and what "Time both" makes of its frames. */
import { describe, expect, it } from 'vitest';
import { type Leg, verdict, verdictText } from '../src/mapsynth-strip';
import { GROUND_GLSL } from '../src/world/kit-ground';

const leg = (on: boolean, wall: number, gpu: number | null): Leg => ({ on, wall: Array(200).fill(wall), gpu: gpu === null ? [] : Array(200).fill(gpu) });

describe('the Mapsynth ground trial', () => {
  it('leaves the ground shaders alone without ?mapsynth', () => {
    expect(GROUND_GLSL).not.toContain('grMs');
    expect(GROUND_GLSL).not.toContain('msT(');
  });
  it('goes by the graphics card where it has a clock: a capped frame rate hides the cost', () => {
    const v = verdict([leg(false, 16.7, 8), leg(true, 16.7, 9), leg(true, 16.7, 9.4), leg(false, 16.7, 8.4)]);
    expect(v.by).toBe('gpu');
    expect(v.extra.mean).toBeCloseTo(1);
    expect(verdictText(v)).toContain('1.00 ± 0.00 ms slower');
  });
  it('goes by the time between frames without one, and says when the noise is larger', () => {
    const v = verdict([leg(false, 20, null), leg(true, 22, null), leg(true, 19, null), leg(false, 20, null)]);
    expect(v.by).toBe('frame');
    expect(v.today.fps).toBeCloseTo(50);
    expect(verdictText(v)).toContain('No difference that shows');
  });
});

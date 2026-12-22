// Someone to follow (guide.ts): they wait for the hindmost wizard, come back after dawdling, and roll back.
import { describe, expect, it } from 'vitest';
import { LEAD, LEAD_GUARD, LEAD_PHASE, NO_INPUT, T, createWorld, leadAlong, leadBody, leadPhase, leadRoutes, routePoint, step, type PlayerInput, type World } from '../src';
import { TS, LESSON, LESSON_PHASE } from '../src/teaching';
import { hashWorld, restore, snapshot } from '../src';

const NONE: PlayerInput[] = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
const run = (w: World, ticks: number) => { for (let i = 0; i < ticks; i++) step(w, NONE); };
const put = (w: World, seat: number, s: number) => {
  const [x, y] = routePoint(leadRoutes(w.def)[LEAD_GUARD]!, s);
  w.bodies.x[seat] = x; w.bodies.y[seat] = y; w.bodies.vx[seat] = w.bodies.vy[seat] = 0;
};
/** A spot on the walk west of the start court, u along the route. */
const FROM = 40;
/** The opening with the court's lamps already burst. */
function burst(seats = 1): World {
  const w = createWorld(7, seats, { room: 'opening' });
  w.teach!.state[TS.phase] = LESSON_PHASE.dead;
  return w;
}

describe('the young guard', () => {
  it('is nowhere until the lamps burst, then leads from ahead', () => {
    const calm = createWorld(7, 1, { room: 'opening' });
    run(calm, T(LESSON.burst));
    expect(leadBody(calm, LEAD_GUARD)).toBe(-1);
    const w = burst();
    put(w, 0, FROM);
    run(w, T(8));
    expect(leadPhase(w, LEAD_GUARD)).toBe(LEAD_PHASE.lead);
    expect(Math.abs(leadAlong(w, LEAD_GUARD) - FROM - LEAD.ahead)).toBeLessThan(1.5);
  });

  it('waits for the hindmost wizard, then comes back for them', () => {
    const w = burst(2);
    put(w, 0, FROM); put(w, 1, FROM);
    run(w, T(8));
    put(w, 0, FROM + 30);
    run(w, T(3));
    expect(leadAlong(w, LEAD_GUARD)).toBeLessThan(FROM + LEAD.ahead + 1.5);
    run(w, T(LEAD.dawdle + 1));
    expect(leadPhase(w, LEAD_GUARD)).toBe(LEAD_PHASE.back);
    expect(leadAlong(w, LEAD_GUARD)).toBeLessThan(FROM + LEAD.back + 1.5);
  });

  it('rolls back with the world', () => {
    const w = burst();
    put(w, 0, FROM);
    run(w, T(3));
    const kept = snapshot(w);
    run(w, T(3));
    const after = hashWorld(w);
    restore(w, kept);
    run(w, T(3));
    expect(hashWorld(w)).toBe(after);
  });
});

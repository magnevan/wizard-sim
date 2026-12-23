// Someone to follow (guide.ts): they wait for the hindmost wizard, come back after dawdling, and roll back.
import { describe, expect, it } from 'vitest';
import { LEAD, LEAD_GUARD, LEAD_PHASE, DRUM_PHASE, DS, NO_INPUT, ORDERLY_LEAD, drumAt, endDrum, T, createWorld, leadAlong, leadBody, leadPhase, leadRoutes, lineDone, lineId, routeAt, routePoint, spokenIn, step, type PlayerInput, type World } from '../src';
import { TS, LESSON, LESSON_PHASE } from '../src/teaching';
import { ARCH, BODY, KIND, MAX_SEATS, hashWorld, restore, snapshot } from '../src';
import { angleDiff } from '../src/geom';

const NONE: PlayerInput[] = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
const run = (w: World, ticks: number) => { for (let i = 0; i < ticks; i++) step(w, NONE); };
const put = (w: World, seat: number, s: number, n: number = LEAD_GUARD) => {
  const [x, y] = routePoint(leadRoutes(w.def)[n]!, s);
  w.bodies.x[seat] = x; w.bodies.y[seat] = y; w.bodies.vx[seat] = w.bodies.vy[seat] = 0;
};
/** A spot on the walk west of the start court, u along the route. */
const FROM = 49;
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

  /** Walks seat 0 down the guard's whole route after him, then stands at the steps: what was said in the yard and on the way, in order. He gets to FROM when a walk from the court would, and stands `wait` s on the road. */
  function follow(on: (w: World) => void, wait = 0): string[] {
    const w = burst(), r = leadRoutes(w.def)[LEAD_GUARD]!, end = r.s[r.s.length - 1], said: string[] = [];
    put(w, 0, FROM);
    let hold = T(wait), court = T(FROM / BODY.walkSpeed);
    for (let k = 0; k < T(70); k++) {
      const at = routeAt(r, w.bodies.x[0], w.bodies.y[0]), [x, y] = routePoint(r, Math.min(end - 3, at + 2));
      const dx = x - w.bodies.x[0], dy = y - w.bodies.y[0], d = Math.hypot(dx, dy);
      step(w, [court-- <= 0 && d > 0.5 && !(at > 167 && hold-- > 0) ? { ...NO_INPUT, moveX: Math.round(dx / d * 127), moveY: Math.round(dy / d * 127) } : NO_INPUT]);
      on(w);
      for (const p of ['road', 'yard'] as const) { const l = spokenIn(w, p); if (l && !said.includes(l.key)) said.push(l.key); }
    }
    return said;
  }
  it('asks whether you mend machines once on the way, and says who the sergeant is once the fight at the gate is over', () => {
    for (const wait of [0, 6]) expect(follow(() => {}, wait), `${wait} s`).toEqual(['thisWay', 'mends', 'theSergeant']);
  });
  it('keeps who she is for the hindmost, not for a friend who stands by the yard already', () => {
    const w = burst(2), r = leadRoutes(w.def)[LEAD_GUARD]!;
    put(w, 0, FROM + 80); put(w, 1, r.s[r.s.length - 1] - 1);
    run(w, T(25)); // (he runs up to seat 0 from the court)
    expect(lineDone(w, 'theSergeant') || spokenIn(w, 'yard')?.key === 'theSergeant').toBe(false);
    put(w, 0, r.s[r.s.length - 1] - 3);
    let heard = false;
    for (let k = 0; k < T(8) && !heard; k++) { run(w, 1); heard = spokenIn(w, 'yard')?.key === 'theSergeant'; }
    expect(heard).toBe(true);
  });
  it('explains nothing once somebody has come onto her floor', () => {
    let done = false;
    const said = follow((w) => {
      if (done || !w.talk || spokenIn(w, 'yard')?.key !== 'theSergeant') return;
      done = true;
      const [x, y] = drumAt(w);
      w.bodies.x[0] = x; w.bodies.y[0] = y + 10;
    });
    expect(said.slice(said.indexOf('theSergeant'))).toEqual(['theSergeant', 'dangerous']);
  });

  it('waits for the hindmost wizard, then comes back for them', () => {
    const w = burst(2);
    put(w, 0, FROM); put(w, 1, FROM);
    run(w, T(8));
    put(w, 0, FROM + 30);
    run(w, T(3));
    expect(leadAlong(w, LEAD_GUARD)).toBeLessThan(FROM + LEAD.atMost + 1.5);
    run(w, T(LEAD.dawdle + 1));
    expect(leadPhase(w, LEAD_GUARD)).toBe(LEAD_PHASE.back);
    expect(leadAlong(w, LEAD_GUARD)).toBeLessThan(FROM + LEAD.back + 1.5);
  });

  it('keeps the orderly till the sergeant has sent you, though she spoke of the horn before', () => {
    const w = createWorld(7, 1, { room: 'opening' });
    run(w, 1);
    w.talk!.told[lineId('horn')] = 1;
    w.drum!.state[DS.entered] = 1; w.drum!.state[DS.phase] = DRUM_PHASE.done;
    run(w, T(LEAD.after + 2));
    expect(leadBody(w, ORDERLY_LEAD)).toBe(-1);
  });

  it('is followed by the orderly once the drill is over, past thorns someone has walked round', () => {
    const w = createWorld(7, 1, { room: 'opening' });
    run(w, 1);
    w.drum!.state[DS.entered] = 1;
    endDrum(w);
    run(w, T(LEAD.latest) + 2);
    expect(leadBody(w, ORDERLY_LEAD)).toBeGreaterThan(-1);
    const r = leadRoutes(w.def)[ORDERLY_LEAD]!, end = r.s[r.s.length - 1];
    // walk the route ahead of her and cut nothing
    for (let s = 0; s <= end; s += 3) { put(w, 0, s, ORDERLY_LEAD); run(w, T(1)); }
    run(w, T(20));
    expect(leadPhase(w, ORDERLY_LEAD)).toBe(LEAD_PHASE.there);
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

describe('whoever leads, on the move', () => {
  /** Seats 0 to n - 1 walk the guard's route at a wizard's pace, each `apart` u behind the last, for `s` s: how often he set off, his widest turn in a tick, the farthest he got ahead of the hindmost, and how far his pace was from a wizard's once he was ahead (the mean, u/s). */
  function walk(n: number, apart: number, s: number): { starts: number; turn: number; ahead: number; off: number } {
    const w = burst(n), r = leadRoutes(w.def)[LEAD_GUARD]!;
    for (let i = 0; i < n; i++) put(w, i, FROM - i * apart);
    let starts = 0, was = false, turn = 0, face = NaN, ahead = 0, off = 0, n10 = 0;
    for (let k = 0; k < T(s); k++) {
      step(w, NONE.map((_, i) => {
        if (i >= n || k < T(4)) return NO_INPUT;
        const [x, y] = routePoint(r, routeAt(r, w.bodies.x[i], w.bodies.y[i]) + 2), dx = x - w.bodies.x[i], dy = y - w.bodies.y[i], d = Math.hypot(dx, dy);
        return { ...NO_INPUT, moveX: Math.round(dx / d * 127), moveY: Math.round(dy / d * 127) };
      }));
      const g = leadBody(w, LEAD_GUARD);
      if (g < 0) continue;
      const v = Math.hypot(w.bodies.vx[g], w.bodies.vy[g]), on = v > 0;
      if (k > T(10)) { off += Math.abs(v - BODY.walkSpeed); n10++; }
      if (on && !was) starts++;
      was = on;
      if (face === face) turn = Math.max(turn, Math.abs(angleDiff(w.bodies.face[g], face)));
      face = w.bodies.face[g];
      ahead = Math.max(ahead, leadAlong(w, LEAD_GUARD) - Math.min(...Array.from({ length: n }, (_, i) => routeAt(r, w.bodies.x[i], w.bodies.y[i]))));
    }
    return { starts, turn, ahead, off: off / n10 };
  }
  it('keeps your pace without stopping, and turns round over a quarter second', () => {
    for (const n of [1, 4]) {
      const { starts, turn, ahead, off } = walk(n, 2, 24);
      expect(starts, `${n} wizards`).toBeLessThanOrEqual(2); // up to where he leads from, and off with them
      expect(off, `${n} wizards`).toBeLessThan(0.5);
      expect(turn).toBeLessThanOrEqual(2 / 60 + 1e-9);
      expect(ahead, `${n} wizards`).toBeLessThan((n > 1 ? LEAD.atMost : LEAD.ahead) + 1); // four walk 6 u long: he keeps ahead of the first
    }
  });

  it('stops as you stop, looks back only if you stay, and sets off as you do', () => {
    const w = burst(), r = leadRoutes(w.def)[LEAD_GUARD]!;
    put(w, 0, FROM);
    const go = (s: number) => {
      for (let k = 0; k < T(s); k++) {
        const [x, y] = routePoint(r, routeAt(r, w.bodies.x[0], w.bodies.y[0]) + 2), dx = x - w.bodies.x[0], dy = y - w.bodies.y[0], d = Math.hypot(dx, dy);
        step(w, [{ ...NO_INPUT, moveX: Math.round(dx / d * 127), moveY: Math.round(dy / d * 127) }]);
      }
    };
    const g = () => leadBody(w, LEAD_GUARD), moving = () => Math.hypot(w.bodies.vx[g()], w.bodies.vy[g()]) > 0;
    const looksBack = () => { const b = w.bodies, a = Math.atan2(b.y[0] - b.y[g()], b.x[0] - b.x[g()]) / (2 * Math.PI); return Math.abs(angleDiff(b.face[g()], a)) < 0.1; };
    run(w, T(6)); go(4);
    expect(moving()).toBe(true);
    run(w, T(1.2));
    expect(moving()).toBe(false); expect(looksBack()).toBe(false);
    run(w, T(1.5));
    expect(looksBack()).toBe(true);
    go(0.6);
    expect(moving()).toBe(true);
  });

  it('runs on through short stops', () => {
    const w = burst(), r = leadRoutes(w.def)[LEAD_GUARD]!;
    put(w, 0, FROM); run(w, T(6));
    let starts = 0, was = false;
    for (let k = 0; k < T(12); k++) {
      const [x, y] = routePoint(r, routeAt(r, w.bodies.x[0], w.bodies.y[0]) + 2), dx = x - w.bodies.x[0], dy = y - w.bodies.y[0], d = Math.hypot(dx, dy);
      step(w, [k % 60 < 30 ? { ...NO_INPUT, moveX: Math.round(dx / d * 127), moveY: Math.round(dy / d * 127) } : NO_INPUT]);
      const g = leadBody(w, LEAD_GUARD), on = Math.hypot(w.bodies.vx[g], w.bodies.vy[g]) > 0;
      if (on && !was) starts++;
      was = on;
    }
    expect(starts).toBeLessThanOrEqual(2);
  });

  /** The orderly up at the thorns on the ramp, wizard 0 standing `back` u short of them. */
  function atThorns(back: number) {
    const w = createWorld(7, 1, { room: 'opening' });
    run(w, 1);
    w.drum!.state[DS.entered] = 1;
    endDrum(w);
    run(w, T(LEAD.latest) + 2);
    const r = leadRoutes(w.def)[ORDERLY_LEAD]!, m = w.def.markers.find((o) => o.id === 'road-thorns-2-0')!, at = routeAt(r, m.x, m.y);
    for (let s = 0; s < at - back; s += 3) { put(w, 0, s, ORDERLY_LEAD); run(w, 30); }
    put(w, 0, at - back, ORDERLY_LEAD);
    run(w, T(5));
    const cut = (keep: (y: number) => boolean = () => false) => {
      const b = w.bodies;
      for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.thorns && Math.abs(b.x[i] - m.x) < 4 && !keep(b.y[i])) b.kind[i] = KIND.none;
    };
    return { w, at, cut };
  }
  it('sets off as soon as the thorns are cut, wherever the wizard stands', () => {
    // (after 20 s far behind her she has gone back for them)
    for (const [back, wait] of [[3, 0], [9, 0], [9, 20], [14, 0], [14, 20]] as const) {
      const { w, at, cut } = atThorns(back);
      run(w, T(wait));
      expect(leadAlong(w, ORDERLY_LEAD), `${back} u`).toBeLessThan(at);
      cut();
      let past = false;
      for (let k = 0; k < T(7) && !past; k++) { run(w, 1); past = leadAlong(w, ORDERLY_LEAD) > at + 3; }
      expect(past, `${back} u back, cut after ${wait} s`).toBe(true);
    }
  });
  it('is not kept by a knot left at the side, but is by one in the middle', () => {
    const side = atThorns(4);
    side.cut((y) => y < 9.7);
    run(side.w, T(4));
    expect(leadAlong(side.w, ORDERLY_LEAD)).toBeGreaterThan(side.at + 3);
    const mid = atThorns(4);
    mid.cut((y) => Math.abs(y - 10.5) < 0.1);
    run(mid.w, T(4));
    expect(leadAlong(mid.w, ORDERLY_LEAD)).toBeLessThan(mid.at);
  });
});

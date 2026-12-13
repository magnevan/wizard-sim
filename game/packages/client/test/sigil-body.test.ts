import { describe, expect, it } from 'vitest';
import { CAST_ID, EL, KIND, PHASE, QUEUE_MAX, createWorld } from '@wizard-sim/sim';
import { BodySigils, heldSpell } from '../src/view3d/fx/sigil-body';
import type { Pal } from '../src/view3d/fx/standins';

const pal: Pal = { mid: [1, 0, 0], light: [1, 1, 1], deep: [0, 0, 0] };

describe('body Sigils', () => {
  it('uses the held queue and cast of the right seat even while the owner queues something else', () => {
    const w = createWorld(7, 2, { room: 'sanctum', dummies: false }), s = w.seats;
    s.storeLen[1] = 1;
    s.storeQ[QUEUE_MAX] = EL.fire;
    s.storeCast[1] = CAST_ID.force;
    s.queue[QUEUE_MAX] = EL.cold;
    s.queueLen[1] = 1;
    expect(heldSpell(w, 0)).toBeUndefined();
    expect(heldSpell(w, 1)).toMatchObject({ shape: 'spray', form: EL.fire });
    s.storeCast[1] = CAST_ID.place;
    expect(heldSpell(w, 1)?.shape).toBe('patch');
  });

  it('replays the Double ending and spell release once and drops both on correction', () => {
    const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), s = w.seats;
    const fx = new BodySigils();
    s.double[0] = 6;
    w.bodies.kind[6] = KIND.double;
    w.bodies.x[6] = 3;
    s.storeLen[0] = 1;
    s.storeQ[0] = EL.fire;
    s.storeCast[0] = CAST_ID.force;
    w.clock[0] = 1;
    fx.afterStep(w, () => pal);
    w.clock[0]++;
    s.double[0] = -1;
    s.storeLen[0] = 0;
    s.castId[0] = CAST_ID.force;
    s.castLen[0] = 1;
    s.phase[0] = PHASE.channel;
    w.events.push({ tick: 1, kind: 'cast', who: 0, x: 0, y: 0 });
    fx.afterStep(w, () => pal);
    fx.rewind(1);
    fx.afterStep(w, () => pal);
    expect(fx.endings).toMatchObject([{ tick: 2, x: 3 }, { tick: 2, release: pal }]);
    fx.rewind(1);
    s.double[0] = 6;
    w.events.length = 0;
    s.phase[0] = PHASE.idle;
    fx.afterStep(w, () => pal);
    expect(fx.endings).toHaveLength(0);
  });
});

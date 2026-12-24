/** The box for a new power (gained.ts): its name at once and for a while whatever is cast, its keys once the light has landed and until it is cast. */
import { describe, expect, it } from 'vitest';
import { BSTEP, EL, ICE_PHASE, IS, LAMP_PHASE, LS, QS, QUARRY, RING_PHASE, RS, T, WELL, byStore, createWorld, grantRoute, markerOf, type World } from '@wizard-sim/sim';
import { fireComes } from '../src/battery-text';
import { courtPrompt } from '../src/court-text';
import { LANDED, NAMED, gained } from '../src/gained';
import { harborPrompt } from '../src/harbor-text';
import { quarryPrompt } from '../src/quarry-text';

const POWER = { head: 'A power', keys: [{ key: 'cold' }] } as const, NAME = { head: 'A power', keys: [] };
const at = (s: number, cast: boolean) => gained({ head: POWER.head, keys: [...POWER.keys] }, s, cast);

describe('the box for a new power', () => {
  it('names it at once, cast or not, and has its keys only until it is cast', () => {
    expect([at(-1, false), at(-1, true)]).toEqual([undefined, undefined]);
    for (const cast of [false, true]) { expect(at(0, cast)).toEqual(NAME); expect(at(NAMED - 0.1, cast)).toEqual(NAME); }
    expect([at(NAMED, true), at(LANDED + 1, true)]).toEqual([undefined, undefined]);
    expect(at(NAMED, false)).toEqual(NAME);
    expect(at(LANDED, false)).toEqual(POWER);
  });

  const world = (checkpoint: string): World => createWorld(5, 1, { room: 'opening', checkpoint });
  /** For each stop: its world `s` s after its power came, cast or not. */
  const STOPS: readonly [string, string, (s: number, cast: number) => [World, typeof harborPrompt]][] = [
    ['cold', 'cold in the store', (s, cast) => { const w = world('harbor'), st = w.ice!.state; st[IS.phase] = ICE_PHASE.store; st[IS.cold] = Math.max(1, T(s)); st[IS.cast] = cast; return [w, harborPrompt]; }],
    ['cold', 'cold as the ice already cracks', (s, cast) => { const w = world('harbor'), st = w.ice!.state; st[IS.phase] = ICE_PHASE.crack; st[IS.cold] = Math.max(1, T(s)); st[IS.cast] = cast; return [w, harborPrompt]; }],
    ['lightning', 'lightning', (s, cast) => { const w = world('lighthouse'), st = w.lamp!.state; st[LS.phase] = LAMP_PHASE.mended; st[LS.t] = T(s); st[LS.cast] = cast; return [w, harborPrompt]; }],
    ['earth', 'earth', (s, cast) => { const w = world('quarry'), st = w.quarry!.state, m = markerOf(w.def, 'earth-well')!; w.bodies.x[0] = m.x; w.bodies.y[0] = m.y + 5; st[QS.mend] = T(QUARRY.earth + s); st[QS.cast] = cast; grantRoute(w, EL.earth, 1); return [w, quarryPrompt]; }],
    ['arcane', 'arcane', (s, cast) => { const w = world('court'), st = w.ring!.state; st[RS.phase] = RING_PHASE.mended; st[RS.t] = T(s); st[RS.cast] = cast; return [w, courtPrompt]; }],
  ];
  it.each(STOPS)('%s: %s', (el, _, make) => {
    const head = `You've learned to call ${el[0].toUpperCase()}${el.slice(1)}`, show = (s: number, cast: number) => { const [w, prompt] = make(s, cast); return prompt(w, 0); };
    for (const cast of [0, 1]) for (const s of [0, 1, NAMED - 0.1]) expect(show(s, cast), `${s} s, cast ${cast}`).toEqual({ head, keys: [] });
    expect(show(NAMED + 0.1, 1)).toBeUndefined();
    expect(show(LANDED + 0.1, 0)?.keys[0]).toEqual({ key: el });
  });

  it('names Earth and Cold to a friend who is somewhere else, and shows them no keys for Earth', () => {
    for (const [k, head] of [[0, 'You\'ve learned to call Cold'], [3, 'You\'ve learned to call Earth']] as const) {
      const [o, asks] = STOPS[k][2](1, 0);
      o.bodies.x[0] -= 60; o.bodies.y[0] -= 60;
      expect(asks(o, 0)?.head).toBe(head);
    }
    const [w, prompt] = STOPS[3][2](1, 0);
    [w.bodies.x[0], w.bodies.y[0]] = byStore(w, [0, 40]);
    w.quarry!.state[QS.mend] = T(QUARRY.earth + LANDED + 1);
    expect(prompt(w, 0)).toBeUndefined();
  });

  it('names Fire while its light flies to them', () => {
    const w = world('battery'), d = w.battery!;
    w.enc.state[0] = 1; w.enc.state[1] = BSTEP.hands; d.wellT[0] = 0; d.wellT[1] = T(WELL.surge) - 1;
    expect(fireComes(w)).toBeUndefined();
    d.wellT[1] = T(WELL.surge);
    expect(fireComes(w)).toEqual({ head: 'You\'ve learned to channel Fire', keys: [] });
    d.wellT[0] = 1;
    expect(fireComes(w)).toBeUndefined();
  });
});

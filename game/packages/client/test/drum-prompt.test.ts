// The drum room's prompts in the sergeant's bout (drum-text.ts): the hop and the Heavy, each away once it has worked.
import { describe, expect, it } from 'vitest';
import { BOUT_PHASE, BOUT_SEAT, BS, EL, NO_INPUT, breakLoose, createWorld, step } from '@wizard-sim/sim';
import { drumPrompt } from '../src/drum-text';

describe('the bout’s prompts', () => {
  it('asks for the hop as a blow comes and the Heavy in an opening, one at a time, until each has worked', () => {
    const w = createWorld(7, 1, { room: 'drum' });
    step(w, [NO_INPUT]);
    w.seats.weapon[0] = EL.sigil; w.seats.weaponUses[0] = 30;
    const st = w.bout!.state, her = st[BS.her], head = () => drumPrompt(w, 0)?.head;
    expect(head()).toBe('Strike');
    w.bodies.x[0] = w.bodies.x[her] - 2; w.bodies.y[0] = w.bodies.y[her];
    st[BS.phase] = BOUT_PHASE.raise; st[BS.target] = 0;
    expect(head()).toBe('Hop back');
    w.bout!.seat[0] |= BOUT_SEAT.hopOk;
    expect(head()).toBeUndefined();
    st[BS.phase] = BOUT_PHASE.open;
    expect(head()).toBe('Heavy');
    w.bodies.x[0] = w.bodies.x[her] - 9;
    expect(head()).toBeUndefined();
    w.bodies.x[0] = w.bodies.x[her] - 2;
    w.bout!.seat[0] |= BOUT_SEAT.heavyOk;
    expect(head()).toBeUndefined();
    w.bout!.seat[0] &= ~(BOUT_SEAT.heavyOk | BOUT_SEAT.hopOk); // failed since
    expect(head()).toBe('Heavy');
  });
});

describe('the break’s prompt', () => {
  it('says to run in close while a wizard is far from the loose drum', () => {
    const w = createWorld(7, 1, { room: 'drum' });
    step(w, [NO_INPUT]);
    w.seats.weapon[0] = EL.sigil; w.seats.weaponUses[0] = 30;
    breakLoose(w);
    const conjure = drumPrompt(w, 0)?.head;
    expect(conjure).toBeDefined();
    w.seats.weapon[0] = EL.sigil; w.seats.weaponUses[0] = 30;
    expect(drumPrompt(w, 0)?.head).toBe("Run in close to the drum: the straw can't reach you there");
  });
});

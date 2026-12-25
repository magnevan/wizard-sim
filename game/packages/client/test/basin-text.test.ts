// What the dry basin tells a player (basin-text.ts): the two keys it can't show.
import { describe, expect, it } from 'vitest';
import { BA, BASIN, BASIN_PHASE, BTN, EL, KIND, NO_INPUT, T, basinSite, createWorld, selfWorks, step, type World } from '@wizard-sim/sim';
import { basinPrompt } from '../src/basin-text';

const idle = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
const open = (players = 1): World => { const w = createWorld(3, players, { room: 'opening', checkpoint: 'water' }); step(w, idle); return w; };
/** Wizard 0 stands there, counted from the well. */
const stand = (w: World, x: number, y: number): void => { const [wx, wy] = basinSite(w.def)!.well; w.bodies.x[0] = wx + x; w.bodies.y[0] = wy + y; };
const head = (w: World, i = 0): string | undefined => basinPrompt(w, i)?.head;

describe('the dry basin\'s prompts', () => {
  it('steady the well: only at it, and only once no goblin is near', () => {
    const w = open();
    expect(w.basin!.state[BA.phase]).toBe(BASIN_PHASE.well);
    stand(w, 0, -2.5);
    expect(head(w)).toBeUndefined();
    for (let i = 4; i < w.bodies.kind.length; i++) if (w.basin!.tag[i]) w.bodies.kind[i] = KIND.none;
    expect(head(w)).toBe('Steady the well');
    stand(w, 0, -2.5 - BASIN.reach);
    expect(head(w)).toBeUndefined();
  });

  it('Space for a ward: near the keeper with Shield and Fire loaded, until one has been cast', () => {
    const w = open(), press = (press0: number): void => step(w, [{ ...NO_INPUT, press0 }, ...idle.slice(1)]);
    // (with the blade in hand, as they come: it has the one Binding, so none is left for a guard)
    press(EL.sigil); step(w, [{ ...NO_INPUT, buttons: BTN.weapon }, ...idle.slice(1)]);
    for (let t = 0; t < 60; t++) step(w, idle);
    expect(w.seats.weapon[0]).toBeGreaterThan(0);
    stand(w, BASIN.keeper[0], BASIN.keeper[1] + 5);
    expect(head(w)).toBeUndefined();
    press(EL.shield);
    expect(head(w)).toBeUndefined();
    press(EL.fire);
    expect(basinPrompt(w, 0)).toEqual({ head: 'Ward yourself', keys: [{ key: 'space' }] });
    stand(w, -30, -12);
    expect(head(w)).toBeUndefined();
    stand(w, BASIN.keeper[0], BASIN.keeper[1] + 5);
    // the other way they had been taught does nothing, says so, and leaves the runes loaded
    const said = [];
    step(w, [{ ...NO_INPUT, buttons: BTN.weapon }, ...idle.slice(1)]); said.push(...w.events);
    for (let t = 0; t < 10; t++) { step(w, idle); said.push(...w.events); }
    expect(said.filter((e) => e.refused).length).toBe(1);
    expect(w.seats.queueLen[0]).toBe(2);
    expect(selfWorks(w, 0)).toBe(true);
    step(w, [{ ...NO_INPUT, buttons: BTN.self }, ...idle.slice(1)]);
    for (let t = 0; t < 30; t++) step(w, idle);
    expect(w.seats.queueLen[0]).toBe(0);
    press(EL.shield); press(EL.fire);
    expect(head(w)).toBeUndefined();
  });

  it('Water\'s keys: once it has landed, until that wizard has cast it', () => {
    const w = open(2), st = w.basin!.state;
    st[BA.phase] = BASIN_PHASE.calm; st[BA.t] = 1;
    expect(basinPrompt(w, 0)).toEqual({ head: 'You\'ve learned to call Water', keys: [] });
    st[BA.t] = T(4);
    expect(head(w)).toBe('You\'ve learned to call Water');
    st[BA.cast] = 1;
    expect(head(w)).toBeUndefined();
    expect(head(w, 1)).toBe('You\'ve learned to call Water');
  });
});

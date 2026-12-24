// What the dry basin tells a player (basin-text.ts): the two keys it can't show.
import { describe, expect, it } from 'vitest';
import { BA, BASIN, BASIN_PHASE, KIND, NO_INPUT, T, basinSite, createWorld, step, type World } from '@wizard-sim/sim';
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

  it('Water\'s keys: once it has landed, until that wizard has cast it', () => {
    const w = open(2), st = w.basin!.state;
    st[BA.phase] = BASIN_PHASE.calm; st[BA.t] = 1;
    expect(basinPrompt(w, 0)).toEqual({ head: 'You\'ve learned to call water', keys: [] });
    st[BA.t] = T(4);
    expect(head(w)).toBe('You\'ve learned to call water');
    st[BA.cast] = 1;
    expect(head(w)).toBeUndefined();
    expect(head(w, 1)).toBe('You\'ve learned to call water');
  });
});

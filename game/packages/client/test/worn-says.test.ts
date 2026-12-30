import { describe, expect, it } from 'vitest';
import { JEWELS, OWNS, WEARS, wearNo, type WearId, type World } from '@wizard-sim/sim';
import { room } from '../../sim/test/trip-walk';
import { wornSays } from '../src/worn-chips';

/** Seat 0 wears `id` in its first place. */
function wearing(id: WearId, level: number = OWNS.plain): World {
  const w = room(1, undefined, 3, 'trip4'), k = wearNo(id);
  w.items!.own[k] = level; w.items!.worn[0] = k + 1;
  return w;
}

describe('a worn item that is pointed at', () => {
  it('says what it does, ordinary or perfect', () => {
    const { name, says } = WEARS[wearNo('stone')];
    expect(wornSays(wearing('stone'), 0, 0)).toEqual({ name, perfect: false, says: says[0], now: '' });
    expect(wornSays(wearing('stone', OWNS.perfect), 0, 0)).toMatchObject({ perfect: true, says: says[1] });
  });
  it('says what the rod is turned to and how the crown\'s jewels stand', () => {
    expect(wornSays(wearing('rod'), 0, 0).now).toBe('Now it is Water');
    const w = wearing('crown'); w.items!.spent[1] = 1; w.items!.spent[2] = 2;
    expect(wornSays(w, 0, 0).now).toBe('Fire: whole, Cold: half left, Lightning: used up');
    w.items!.own[wearNo('crown')] = OWNS.perfect; expect(wornSays(w, 0, 0).now.split(', ')).toHaveLength(JEWELS.length);
  });
  it('says of an empty place where to fill it', () => expect(wornSays(wearing('stone'), 0, 1).says).toContain('camp'));
});

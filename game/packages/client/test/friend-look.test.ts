/** Whose place the view takes while this screen's wizard is out (view3d/friend-look.ts). */
import { describe, expect, it } from 'vitest';
import { createWorld, sinkOf, type World } from '@wizard-sim/sim';
import { FriendLook } from '../src/view3d/friend-look';

const mine = (s: number): boolean => s === 0;
/** Three wizards on a road, the first of them this screen's: down, and out if `out`. */
function party(out: boolean): World {
  const w = createWorld(1, 3, { room: 'trip' });
  for (let s = 0; s < 3; s++) { w.bodies.x[s] = [0, 40, 12][s]; w.bodies.y[s] = 0; }
  w.bodies.downed[0] = 1; sinkOf(w)!.out[0] = out ? 1 : 0;
  return w;
}
const after = (look: FriendLook, w: World, s: number): number => { let at = -1; for (let t = 0; t < s; t += 0.1) at = look.frame(w, mine, 0.1); return at; };

describe('the view while you are out', () => {
  it('goes to the nearest friend who stands, a moment after you are out, and not while you still sink', () => {
    expect(after(new FriendLook(), party(false), 5)).toBe(-1);
    const look = new FriendLook(), w = party(true);
    expect(after(look, w, 1)).toBe(-1);
    expect(after(look, w, 1)).toBe(2);
  });
  it('keeps to that friend until they fall, and comes back as you get up or with nobody left', () => {
    const look = new FriendLook(), w = party(true);
    after(look, w, 2);
    w.bodies.x[1] = 1;
    expect(after(look, w, 1)).toBe(2);
    w.bodies.downed[2] = 1;
    expect(look.frame(w, mine, 0.1)).toBe(1);
    expect(look.turned).toBe(true);
    w.bodies.downed[1] = 1;
    expect(look.frame(w, mine, 0.1)).toBe(-1);
    w.bodies.downed[1] = 0; w.bodies.downed[0] = 0;
    expect(look.frame(w, mine, 0.1)).toBe(-1);
  });
  it('passes over a friend whose player left while another stands', () => {
    const w = party(true);
    sinkOf(w)!.idle[2] = 1e6;
    expect(after(new FriendLook(), w, 2)).toBe(1);
    w.bodies.downed[1] = 1;
    expect(after(new FriendLook(), w, 2)).toBe(2);
  });
});

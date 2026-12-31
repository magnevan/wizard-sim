import { describe, expect, it } from 'vitest';
import { ARCH, EL, createWorld, spawnEnemy } from '@wizard-sim/sim';
import { callSky } from '../../sim/src/weather';
import { WeatherFx } from '../src/view3d/fx/weather';

describe('fog on the screen', () => {
  const w = createWorld(5, 2, { room: 'sanctum', dummies: false }), b = w.bodies, fx = new WeatherFx(() => 0);
  const foe = (x: number): number => spawnEnemy(w, ARCH.swarmer, b.x[0] + x, b.y[0]);
  const near = foe(3), byFriend = foe(27), between = foe(15), beyond = foe(60);
  b.x[1] = b.x[0] + 30; b.y[1] = b.y[0];
  const rune = new Uint8Array(11); rune[EL.steam - 1] = 1;
  const look = (...eyes: number[]): boolean[] => { Object.assign(fx, { eyes }); return [near, byFriend, between, beyond].map((i) => fx.hides(w, i)); };

  it('hides nobody before there is any', () => expect(look(0)).toEqual([false, false, false, false]));
  it('hides who is further off than you see, as far as the fog reaches', () => { callSky(w, 0, rune); expect(look(0)).toEqual([false, true, true, false]); });
  it('leaves whoever one of two on the same screen sees', () => expect(look(0, 1)).toEqual([false, false, true, false]));
});

/** One trial world: the game's sim with one walking style, a wizard who can't die, and groups of goblins. */
import { ARCH, BODY, BTN, EL, KIND, NO_INPUT, createTerrain, createWorld, devHeal, devRefillRunes, quantize, spawnEnemy, step, type PlayerInput, type World } from '@wizard-sim/sim';
import { after, before, born, holding, roleOf, setStyle, type Style } from './gait';
export { STYLES, type Style } from './gait';
export { ARCH, KIND, NO_INPUT, quantize, holding, roleOf };
/** What the page presses for a fire ring: three Fire, then the burst aimed at yourself. */
export const CAST = { fire: EL.fire, btn: BTN.weapon };
export const WALK = BODY.walkSpeed;

export interface Lab { w: World; style: Style; taken: number; bites: number; first: number; t: number }
export function make(style: Style, walls = false, seed = 1): Lab {
  const w = createWorld(seed, 1, { dummies: false, room: 'survive' });
  for (let i = 0; i < w.bodies.kind.length; i++) if (i > 0) w.bodies.kind[i] = 0;
  if (!walls) w.terrain = createTerrain({ ...w.def, rock: [], propRock: [] }); // an open field
  w.enc.state[0] = 0; // no waves
  w.mode = { ...w.mode, director: () => {}, press: undefined };
  w.bodies.x[0] = 0; w.bodies.y[0] = 0;
  setStyle(w, style);
  return { w, style, taken: 0, bites: 0, first: -1, t: 0 };
}
/** n goblins in a loose bunch, `dist` u away on bearing `ang`. */
export function group(l: Lab, n: number, dist: number, ang: number): void {
  const b = l.w.bodies;
  for (let k = 0; k < n; k++) {
    const r = 0.75 * Math.sqrt(k + 0.5), a = k * 2.4;
    const i = spawnEnemy(l.w, ARCH.swarmer, b.x[0] + Math.cos(ang) * dist + r * Math.cos(a), b.y[0] + Math.sin(ang) * dist + r * Math.sin(a), { face: ang / (Math.PI * 2) + 0.5 });
    if (i >= 0) born(l.w, i);
  }
}
export function tick(l: Lab, input: PlayerInput = NO_INPUT): void {
  const w = l.w, b = w.bodies;
  before(w);
  devRefillRunes(w, 0);
  const hp = b.hp[0];
  step(w, [input]);
  if (b.hp[0] < hp) { l.taken += hp - b.hp[0]; l.bites++; if (l.first < 0) l.first = l.t; }
  devHeal(w, 0);
  after(w);
  l.t++;
}

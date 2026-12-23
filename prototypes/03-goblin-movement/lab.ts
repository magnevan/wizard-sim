/** One trial world: the game's own sim, a wizard who can't die, and goblins and brutes to send at them, walking as they do now, or as they did at each step on the way there. */
import { ARCH, ARCHETYPES, BODY, BTN, EL, KIND, NO_INPUT, createTerrain, createWorld, devHeal, devRefillRunes, quantize, spawnEnemy, step, type PlayerInput, type World } from '@wizard-sim/sim';
import { FAN } from '@wizard-sim/sim/config';
export { ARCH, KIND, NO_INPUT, quantize };
/** What the page presses for a fire ring: three Fire, then the burst aimed at yourself. */
export const CAST = { fire: EL.fire, btn: BTN.weapon };
export const WALK = BODY.walkSpeed;
export const STYLES = ['first', 'spread', 'crowd', 'now'] as const;
export type Style = (typeof STYLES)[number];

const NOW = { ...FAN }, brute = ARCHETYPES[ARCH.brute] as { heavy?: boolean };
/** The game's rules as they are (now), with nobody skulking (crowd), with everyone going in at once too (spread), or with no fan and no shove either (first). */
function rules(style: Style): void {
  Object.assign(FAN, NOW, style === 'now' ? {} : style === 'crowd' ? { lurk: 0 } : style === 'spread' ? { fit: 0, lurk: 0 } : { gap: 0, uneven: 0, weave: 0 });
  brute.heavy = style !== 'first';
}

export interface Lab { w: World; style: Style; taken: number; bites: number; first: number; fallen: number; t: number }
export function make(style: Style, walls = false, seed = 1, seats = 1): Lab {
  const w = createWorld(seed, seats, { dummies: false, room: 'survive' });
  for (let i = seats; i < w.bodies.kind.length; i++) w.bodies.kind[i] = 0;
  if (!walls) w.terrain = createTerrain({ ...w.def, rock: [], propRock: [] }); // an open field
  w.enc.state[0] = 0; // no waves
  w.mode = { ...w.mode, director: () => {}, press: undefined };
  for (let s = 0; s < seats; s++) { w.bodies.x[s] = s * 6; w.bodies.y[s] = 0; }
  return { w, style, taken: 0, bites: 0, first: -1, fallen: 0, t: 0 };
}
/** n of an archetype in a loose bunch, `dist` u away on bearing `ang`. */
export function group(l: Lab, n: number, dist: number, ang: number, arch = ARCH.swarmer): void {
  const b = l.w.bodies;
  for (let k = 0; k < n; k++) {
    const r = 0.9 * Math.sqrt(k + 0.5), a = k * 2.4;
    spawnEnemy(l.w, arch, b.x[0] + Math.cos(ang) * dist + r * Math.cos(a), b.y[0] + Math.sin(ang) * dist + r * Math.sin(a), { face: ang / (Math.PI * 2) + 0.5 });
  }
}
/** Strikes down one of the goblins in reach of you, a different place in the crowd each time. */
export function fell(l: Lab, reach = 2.5): void {
  const b = l.w.bodies, near: number[] = [];
  for (let i = 4; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.swarmer && b.hp[i] > 0 && Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]) < reach) near.push(i);
  if (near.length) b.hp[near[(l.fallen++ * 5) % near.length]] = 0;
}
export function tick(l: Lab, ...inputs: PlayerInput[]): void {
  const w = l.w, b = w.bodies;
  rules(l.style);
  devRefillRunes(w, 0);
  const hp = b.hp[0];
  step(w, inputs.length ? inputs : [NO_INPUT]);
  if (b.hp[0] < hp) { l.taken += hp - b.hp[0]; l.bites++; if (l.first < 0) l.first = l.t; }
  for (let s = 0; s < 4; s++) if (b.kind[s] === KIND.wizard) devHeal(w, s);
  l.t++;
}

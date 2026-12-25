/** A goblin camp from a generated land, played as a real fight (wilds.ts): who notices whom, both ways in, and whether test wizards can win it. */
import { describe, expect, it } from 'vitest';
import { ARCH, CREW, EV, KIND, MAX_SEATS, NO_INPUT, WILDS, botInput, createWorld, markerOf, newBotMemory, quantize, step, type World } from '../src';
import { wayTo } from '../src/nav';

const at = (w: World, id: string): [number, number] => { const m = markerOf(w.def, id)!; return [m.x, m.y]; };
const foes = (w: World): number[] => [...w.bodies.kind].flatMap((k, i) => (k === KIND.enemy ? [i] : []));
const room = (seats = 1, seed = 3): World => createWorld(seed, seats, { room: 'wilds', dummies: false });
const still = (w: World, ticks: number): void => { for (let t = 0; t < ticks; t++) step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); };
const put = (w: World, x: number, y: number): void => { for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) { w.bodies.x[s] = x + s; w.bodies.y[s] = y; } };

/** Test wizards who walk to the camp and fight what they meet. Gives the time it took, who is left, and how often and how low they fell. */
function fight(seats: number, seed: number, secs = 240) {
  const w = room(seats, seed), mem = Array.from({ length: seats }, newBotMemory), stops = [at(w, 'cut-0'), at(w, 'camp-way'), at(w, 'fire')], leg = mem.map(() => 0);
  let falls = 0, woke = -1, t = 0, low = 1;
  for (; t < secs * 60 && foes(w).length; t++) {
    const b = w.bodies, all = foes(w);
    step(w, Array.from({ length: MAX_SEATS }, (_, s) => {
      if (s >= seats) return NO_INPUT;
      let near = Infinity, foe = -1; for (const i of all) { const d = Math.hypot(b.x[i] - b.x[s], b.y[i] - b.y[s]); if (d < near) { near = d; foe = i; } }
      const open = foe >= 0 && wayTo(w, s, b.x[foe], b.y[foe])[0] === b.x[foe]; // nothing solid between, or it walks round
      if ((near < 10 && open) || b.downed[s]) return botInput(w, s, mem[s]);
      const to = near < 10 ? [b.x[foe], b.y[foe]] : stops[leg[s]] ?? [b.x[foe], b.y[foe]]; if (near >= 10 && Math.hypot(to[0] - b.x[s], to[1] - b.y[s]) < 5) leg[s]++;
      const [x, y] = wayTo(w, s, to[0], to[1]), l = Math.hypot(x - b.x[s], y - b.y[s]) || 1;
      return quantize({ ...NO_INPUT, moveX: ((x - b.x[s]) / l) * 127, moveY: ((y - b.y[s]) / l) * 127, aimX: 32, aimY: 0 });
    }));
    for (const e of w.events) if (e.ev === EV.downed) falls++;
    for (let s = 0; s < seats; s++) low = Math.min(low, b.hp[s] / b.maxHp[s]);
    if (woke < 0 && w.enc.state[1] & (1 << CREW.camp)) woke = t / 60;
  }
  return { secs: Math.round(t / 60), left: foes(w).length, falls, low: Math.round(low * 100), woke: Math.round(woke) };
}

describe('the wilds camp', () => {
  it('everybody is at work until somebody is noticed', () => {
    const w = room(), was = foes(w).map((i) => [w.bodies.x[i], w.bodies.y[i]]);
    expect(was.length).toBe(14);
    still(w, 60 * 12);
    expect(w.enc.state[1]).toBe(0);
    const moved = foes(w).map((i, n) => Math.hypot(w.bodies.x[i] - was[n][0], w.bodies.y[i] - was[n][1]));
    expect(moved.filter((d) => d > 3).length).toBe(2); // the guards walk their round
    expect(Math.max(...moved)).toBeLessThan(20);
  });

  it('the woodcutters notice on their own; the guards rouse the camp unless they fall first', () => {
    const w = room(); put(w, at(w, 'cut-0')[0] + 4, at(w, 'cut-0')[1]); still(w, 2);
    expect(w.enc.state[1]).toBe(1 << CREW.cutters);
    const loud = room(), g = foes(loud).find((i) => loud.bodies.arch[i] === ARCH.shieldbearer)!;
    const [fx, fy] = at(loud, 'fire'), gx = loud.bodies.x[g] - fx, gy = loud.bodies.y[g] - fy, out = 1 + 8 / Math.hypot(gx, gy);
    put(loud, fx + gx * out, fy + gy * out); still(loud, 2);
    expect(loud.enc.state[1] & (1 << CREW.camp)).toBe(0);
    still(loud, WILDS.shout * 60 + 2);
    expect(loud.enc.state[1] & (1 << CREW.camp)).toBeTruthy();
  });

  it.each([1, 2, 4])('%i test wizards can win it, and it costs them', (n) => {
    const r = fight(n, 1);
    expect(r.left).toBe(0);
    expect(r.secs).toBeGreaterThan(45);
    expect(r.low).toBeLessThan(50);
    expect(r.woke).toBeGreaterThan(20); // the cutters were met first, and on their own
  });

  it('a friend brings three more', () => { expect([1, 2, 4].map((n) => foes(room(n)).length)).toEqual([14, 17, 23]); });
});

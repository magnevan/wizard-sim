/** A goblin camp from a generated land, played as a real fight (wilds.ts): who notices whom, both ways in, and whether test wizards can win it. */
import { describe, expect, it } from 'vitest';
import { AIM_UNIT, ARCH, BTN, CREW, EL, EV, KIND, MAX_SEATS, NO_INPUT, WILDS, botInput, createWorld, markerOf, newBotMemory, quantize, step, type World } from '../src';
import { wayTo } from '../src/nav';

const at = (w: World, id: string): [number, number] => { const m = markerOf(w.def, id)!; return [m.x, m.y]; };
const foes = (w: World): number[] => [...w.bodies.kind].flatMap((k, i) => (k === KIND.enemy ? [i] : []));
const room = (seats = 1, seed = 3): World => createWorld(seed, seats, { room: 'wilds', dummies: false });
const still = (w: World, ticks: number): void => { for (let t = 0; t < ticks; t++) step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); };
const put = (w: World, x: number, y: number): void => { for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) { w.bodies.x[s] = x + s; w.bodies.y[s] = y; } };

/** Test wizards who walk to the camp and fight what they meet. Gives the time it took, who is left, and how often and how low they fell. */
function fight(seats: number, seed: number, secs = 240) {
  const w = room(seats, seed), mem = Array.from({ length: seats }, newBotMemory), stops = [at(w, 'cut-0'), at(w, 'camp-way'), at(w, 'camp-0')], leg = mem.map(() => 0), mend = mem.map(() => ({ t: 0 }));
  let falls = 0, woke = -1, t = 0, low = 1, wipes = 0, friendly = 0, hurt = 0, held = 0;
  for (; t < secs * 60 && foes(w).length; t++) {
    const b = w.bodies, all = foes(w);
    step(w, Array.from({ length: MAX_SEATS }, (_, s) => {
      if (s >= seats) return NO_INPUT;
      let near = Infinity, foe = -1; for (const i of all) { const d = Math.hypot(b.x[i] - b.x[s], b.y[i] - b.y[s]); if (d < near) { near = d; foe = i; } }
      const open = foe >= 0 && wayTo(w, s, b.x[foe], b.y[foe])[0] === b.x[foe]; // nothing solid between, or it walks round
      if (b.downed[s]) return NO_INPUT;
      // a friend down near by is healed first, unless a goblin is on you
      let pal = -1; for (let p = 0; p < seats; p++) if (b.downed[p] && !w.wilds!.out[p] && Math.hypot(b.x[p] - b.x[s], b.y[p] - b.y[s]) < 14) pal = p;
      if (pal >= 0 && near > 2.5) {
        const dx = b.x[pal] - b.x[s], dy = b.y[pal] - b.y[s], d = Math.hypot(dx, dy) || 1, aim = { aimX: dx / AIM_UNIT, aimY: dy / AIM_UNIT }, m = mend[s];
        if (d > 5) { m.t = 0; const [x, y] = wayTo(w, s, b.x[pal], b.y[pal]), l = Math.hypot(x - b.x[s], y - b.y[s]) || 1; return quantize({ ...NO_INPUT, ...aim, moveX: ((x - b.x[s]) / l) * 127, moveY: ((y - b.y[s]) / l) * 127 }); }
        const k = m.t++ % 80; mem[s] = newBotMemory();
        return quantize({ ...NO_INPUT, ...aim, press0: k < 2 ? EL.life : 0, buttons: k > 4 && k < 70 ? BTN.force : 0 });
      }
      mend[s].t = 0;
      if (near < 10 && open) return botInput(w, s, mem[s]);
      const to = near < 10 ? [b.x[foe], b.y[foe]] : stops[leg[s]] ?? [b.x[foe], b.y[foe]]; if (near >= 10 && Math.hypot(to[0] - b.x[s], to[1] - b.y[s]) < 5) leg[s]++;
      const [x, y] = wayTo(w, s, to[0], to[1]), l = Math.hypot(x - b.x[s], y - b.y[s]) || 1;
      return quantize({ ...NO_INPUT, moveX: ((x - b.x[s]) / l) * 127, moveY: ((y - b.y[s]) / l) * 127, aimX: 32, aimY: 0 });
    }));
    for (const e of w.events) { if (e.ev === EV.downed) falls++; if (e.kind === 'hit' && e.who < MAX_SEATS && (e.amount ?? 0) > 0) { hurt += e.amount!; if (e.src !== undefined && e.src >= 0 && e.src < MAX_SEATS) friendly += e.amount!; } }
    if (held > 100 && !w.enc.state[3] && !b.downed.some((x) => x)) { wipes++; leg.fill(0); } held = w.enc.state[3];
    for (let s = 0; s < seats; s++) low = Math.min(low, b.hp[s] / b.maxHp[s]);
    if (woke < 0 && w.enc.state[1] & (1 << CREW.camp)) woke = t / 60;
  }
  return { wipes, friendly: Math.round((friendly / (hurt || 1)) * 100), hurt: Math.round(hurt), secs: Math.round(t / 60), left: foes(w).length, falls, low: Math.round(low * 100), woke: Math.round(woke) };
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
    // (four of them lose about one fight in ten, 36 seeds each way, so another seed gets a try; a lost fight runs its full four minutes, slow on GitHub)
    let r = fight(n, 1);
    for (let seed = 2; r.left && seed <= 3; seed++) r = fight(n, seed);
    expect(r.left).toBe(0);
    expect(r.secs).toBeGreaterThan(45);
    expect(r.low).toBeLessThan(50);
    expect(r.woke).toBeGreaterThan(20); // the cutters were met first, and on their own
  }, 120_000);

  it('with everybody down the party gets up a way back, and whoever is beaten stays beaten', () => {
    const w = room(2), b = w.bodies, gone = foes(w)[0], hurt = foes(w)[1];
    b.hp[gone] = 0; still(w, 2); b.hp[hurt] = 5;
    for (const s of [0, 1]) { b.x[s] = 20 + s; b.y[s] = -18; b.hp[s] = -1; w.wilds!.falls[s] = 1; }
    still(w, 2);
    expect([b.downed[0], b.downed[1]]).toEqual([1, 1]);
    still(w, WILDS.again * 60 + 5);
    expect([b.downed[0], b.downed[1]]).toEqual([0, 0]);
    expect(b.hp[0]).toBe(b.maxHp[0]);
    expect(Math.hypot(b.x[0] - w.starts[0][0], b.y[0] - w.starts[0][1])).toBeLessThan(3);
    expect(foes(w).length).toBe(16);
    expect(b.hp[hurt]).toBe(b.maxHp[hurt]);
    expect(w.enc.state[1]).toBe(0);
  });

  it('a friend brings three more', () => { expect([1, 2, 4].map((n) => foes(room(n)).length)).toEqual([14, 17, 23]); });
});

import { describe, expect, it } from 'vitest';
import {
  AI, ARCH, ARCHETYPES, EV, FOE_STAGE, KIND, MAX_SEATS, MISSILE, NO_INPUT, N_EL, SURF, T, coverFor, createWorld, driven, elementId, hiveOf, quantize, spawnEnemy, startFoes, step,
  type SimEvent, type World,
} from '../src';
import { DIRECTOR, JOBS } from '../src/config';
import { applyHit } from '../src/hit';
import { hitEvent } from '../src/payload';
import { compile } from '../src/compile';
import { fireSpell } from '../src/effects';
import type { Element } from '../src/elements';
import { callHelp } from '../src/jobs';
import { angleDiff } from '../src/geom';

const none = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
/** The test room, emptied: one wizard, who has health to spare, at (0, 6), and whoever a test puts there. */
function room(players = 1): World {
  const w = createWorld(7, players, { room: 'foes' });
  startFoes(w, FOE_STAGE.horn);
  for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) w.bodies.kind[i] = KIND.none;
  for (let s = 0; s < players; s++) { w.bodies.x[s] = s; w.bodies.y[s] = 6; w.bodies.hp[s] = w.bodies.maxHp[s] = 5000; }
  return w;
}
const run = (w: World, s: number, each?: () => void) => { for (let k = 0; k < T(s); k++) { step(w, none); each?.(); } };
const count = (w: World, arch: number) => [...w.bodies.kind.keys()].filter((i) => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === arch && w.bodies.hp[i] > 0).length;
const until = (w: World, s: number, done: () => boolean): boolean => { for (let k = 0; k < T(s); k++) { step(w, none); if (done()) return true; } return false; };

/** Fire's own spell, one rune, from seat 0 going (dx, dy), as a spray or a shot from the front lands. */
const fire = new Uint8Array(N_EL); fire[elementId('fire') - 1] = 1;
const shot = (w: World, t: number, dx: number, dy: number) => applyHit(w, t, fire, 0, { scale: 1, heal: false, scald: false, freeze: false, spell: true, source: 0, dirX: dx, dirY: dy, push: 0, frontal: true });

describe('the horn blower', () => {
  it('has three goblins come in from out of sight once he is heard, one more for a second wizard, and twice at the most', () => {
    for (const players of [1, 2]) {
      const w = room(players), i = spawnEnemy(w, ARCH.hornblower, 0, -6), n = ARCHETYPES[ARCH.hornblower].calls!.n + players - 1;
      let from = Infinity;
      expect(until(w, 6, () => count(w, ARCH.swarmer) > 0)).toBe(true);
      expect(count(w, ARCH.swarmer)).toBe(n);
      for (let j = MAX_SEATS; j < w.bodies.kind.length; j++) if (w.bodies.kind[j] === KIND.enemy && w.bodies.arch[j] === ARCH.swarmer) from = Math.min(from, Math.hypot(w.bodies.x[j] - w.bodies.x[0], w.bodies.y[j] - w.bodies.y[0]));
      expect(from).toBeGreaterThan(12);
      run(w, 40);
      expect(w.bodies.slamX[i]).toBe(2);
      expect(count(w, ARCH.swarmer)).toBe(2 * n);
    }
  });

  it('never has them come in on his own ground or in sight, wherever he stands', () => {
    for (const [x, y] of [[0, -13], [0, -6], [22, 6], [-14, 14], [28, -18]]) {
      const w = room(), i = spawnEnemy(w, ARCH.hornblower, x, y), b = w.bodies;
      b.speedMult[i] = 0;
      callHelp(w, i);
      expect(count(w, ARCH.swarmer)).toBe(3);
      for (let j = MAX_SEATS; j < b.kind.length; j++) if (b.kind[j] === KIND.enemy && b.arch[j] === ARCH.swarmer) {
        expect(Math.hypot(b.x[j] - x, b.y[j] - y)).toBeGreaterThan(10);
        expect(Math.abs(b.x[j] - b.x[0]) > DIRECTOR.viewHalfW || Math.abs(b.y[j] - b.y[0]) > DIRECTOR.viewHalfH).toBe(true);
      }
    }
  });

  it('is broken off by a stun as by a hit', () => {
    const w = room(), i = spawnEnemy(w, ARCH.hornblower, 0, -6);
    until(w, 4, () => w.bodies.ai[i] === AI.windup);
    w.bodies.stun[i] = 5;
    run(w, 3.5);
    expect(count(w, ARCH.swarmer)).toBe(0);
    expect(w.bodies.ai[i]).toBe(AI.cooldown);
  });

  it('is broken off by a hard enough hit, and tries again later', () => {
    const w = room(), i = spawnEnemy(w, ARCH.hornblower, 0, -6), c = ARCHETYPES[ARCH.hornblower].calls!;
    expect(until(w, 4, () => w.bodies.ai[i] === AI.windup)).toBe(true);
    w.bodies.hp[i] -= c.breakDamage;
    run(w, 2.6);
    expect(count(w, ARCH.swarmer)).toBe(0);
    expect(until(w, c.retry + 4, () => count(w, ARCH.swarmer) > 0)).toBe(true);
  });
});

describe('the wheel bearer', () => {
  it('stops what comes from the front, most of it for himself and all of it for whoever is right behind him, not from the side', () => {
    const w = room(), i = spawnEnemy(w, ARCH.wheeler, 0, 0, { face: 0.25 }), a = spawnEnemy(w, ARCH.caster, 0.3, -1.8), far = spawnEnemy(w, ARCH.caster, 3, -1.8);
    const whole = shot(w, i, 1, 0);
    expect(shot(w, i, 0, -1)).toBeCloseTo(whole * JOBS.guardLeaks);
    expect(shot(w, a, 0, -1)).toBe(0);
    expect(shot(w, far, 0, -1)).toBeGreaterThan(0);
    expect(shot(w, a, 1, 0)).toBeGreaterThan(0);
    expect(whole).toBeGreaterThan(0);
  });

  it('doesn\'t stop what sets out from behind him, and covers the archers who hide there', () => {
    const w = room(); spawnEnemy(w, ARCH.wheeler, 0, 0, { face: 0.25 });
    const a = spawnEnemy(w, ARCH.caster, 0, -2.4);
    w.bodies.y[0] = -1;
    expect(shot(w, a, 0, -1)).toBeGreaterThan(0);
    const v = room(), wheel = spawnEnemy(v, ARCH.wheeler, 0, 0, { face: 0.25 }), b = v.bodies, one = spawnEnemy(v, ARCH.caster, 0.5, -3.5);
    let covered = 0;
    run(v, 6, () => { b.x[wheel] = 0; b.y[wheel] = 0; const dx = b.x[one] - b.x[0], dy = b.y[one] - b.y[0], d = Math.hypot(dx, dy); if (coverFor(v, one, 0, dx / d, dy / d) === wheel) covered++; });
    expect(covered).toBeGreaterThan(T(3));
  });

  it('covers a cone behind him from rings and bursts too, but not from the ground shaking', () => {
    const hurt = (runes: Element[], cast: 'area' | 'conjure' = 'area', wheel = true) => {
      const w = room(); if (wheel) spawnEnemy(w, ARCH.wheeler, 0, 0, { face: 0.25 });
      const b = w.bodies, near = spawnEnemy(w, ARCH.straw, 0.5, -1.2), aside = spawnEnemy(w, ARCH.straw, 3, 1.2);
      b.y[0] = 1.8;
      fireSpell(w, 0, compile(runes, cast), 0.75, 0, 0, 0);
      return [near, aside].map((i) => b.hp[i] < b.maxHp[i]);
    };
    expect(hurt(['fire', 'fire', 'fire', 'fire'])).toEqual([false, true]);
    for (const el of ['fire', 'lightning'] as const) expect([false, true].map((wheel) => hurt([el, el, el, el], 'conjure', wheel)[0])).toEqual([true, false]);
    expect(hurt(['earth', 'earth', 'earth', 'earth'])).toEqual([true, true]);
  });

  it('stands between a wizard and those who fight from further back, wherever the wizard goes', () => {
    const w = room(), b = w.bodies, i = spawnEnemy(w, ARCH.wheeler, 5, -6), archers = [spawnEnemy(w, ARCH.caster, -1, -9), spawnEnemy(w, ARCH.caster, 1, -9)];
    let between = 0, n = 0;
    run(w, 12, () => {
      if (++n < T(5)) return;
      const mx = (b.x[archers[0]] + b.x[archers[1]]) / 2 - b.x[0], my = (b.y[archers[0]] + b.y[archers[1]]) / 2 - b.y[0], d = Math.hypot(mx, my), ox = b.x[i] - b.x[0], oy = b.y[i] - b.y[0];
      if (Math.abs(ox * my - oy * mx) / d < 1.2 && (ox * mx + oy * my) / d < d) between++;
    });
    expect(between / (n - T(5))).toBeGreaterThan(0.8);
    expect(Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0])).toBeGreaterThan(3);
  });

  it('goes for a wizard who comes close, and for one when nobody is left to guard', () => {
    const w = room(), b = w.bodies, i = spawnEnemy(w, ARCH.wheeler, 0, 0), a = spawnEnemy(w, ARCH.caster, 0, -4);
    b.y[0] = 2.5;
    expect(until(w, 4, () => b.ai[i] === AI.windup)).toBe(true);
    const v = room(), j = spawnEnemy(v, ARCH.wheeler, 0, -4);
    expect(until(v, 8, () => v.bodies.ai[j] === AI.windup)).toBe(true);
    expect(a).toBeGreaterThan(0);
  });

  it('covers one with a guard of his own whole too', () => {
    const w = room(); spawnEnemy(w, ARCH.wheeler, 0, 0, { face: 0.25 });
    for (const arch of [ARCH.shieldbearer, ARCH.wheeler]) {
      const j = spawnEnemy(w, arch, 0.3, -1.8, { face: 0.25 });
      expect(shot(w, j, 0, -1)).toBe(0);
      expect(w.bodies.grabHp[j]).toBe(0);
      w.bodies.kind[j] = KIND.none;
    }
  });

  it('is thrown on his back once his wheel has stopped as much as it holds, and covers nobody meanwhile', () => {
    const w = room(), b = w.bodies, i = spawnEnemy(w, ARCH.wheeler, 0, 0, { face: 0.25 }), a = spawnEnemy(w, ARCH.caster, 0.3, -1.8);
    let n = 0;
    while (!b.down[i] && n < 100) { shot(w, i, 0, -1); n++; }
    expect(b.hp[i]).toBeGreaterThan(b.maxHp[i] / 2);
    expect(shot(w, a, 0, -1)).toBeGreaterThan(0);
    run(w, JOBS.guardFloors + 0.1, () => { b.face[i] = 0.25; });
    expect(b.down[i]).toBe(0);
  });

  it('tells the view whose guard stopped a hit, where on it, and when it gives way', () => {
    const w = room(), b = w.bodies, i = spawnEnemy(w, ARCH.wheeler, 0, 0, { face: 0.25 }), a = spawnEnemy(w, ARCH.caster, 0.3, -1.8);
    w.events.length = 0;
    shot(w, a, 0, -1);
    const e = w.events.find((x) => x.ev === EV.blocked)!;
    expect([e.who, e.by]).toEqual([a, i]);
    expect(e.y2!).toBeGreaterThan(b.r[i]);           // (before him, on the side it came from)
    expect(Math.abs(e.x2!)).toBeLessThanOrEqual(b.r[i]);
    w.events.length = 0;
    for (let n = 0; !b.down[i] && n < 100; n++) shot(w, i, 0, -1);
    expect(w.events.filter((x) => x.ev === EV.guardGone).map((x) => x.who)).toEqual([i]);
  });

  it('marks a hit that is only what a guard let through, whoever dealt it, also the one that breaks the guard', () => {
    const w = room(), b = w.bodies, i = spawnEnemy(w, ARCH.wheeler, 0, 0, { face: 0.25 });
    const told = (dirY: number): SimEvent => { w.events.length = 0; hitEvent(w, i, shot(w, i, 0, dirY), 0, 0); return w.events.find((x) => x.kind === 'hit')!; };
    expect([told(-1).blunted, told(1).blunted]).toEqual([1, undefined]);
    let last = told(-1);
    for (let n = 0; !b.down[i] && n < 100; n++) last = told(-1);
    expect([b.down[i] > 0, last.blunted]).toEqual([true, 1]);
    expect(told(-1).blunted).toBeUndefined();   // (on his back he is open)
  });

  it('is open for a moment after his shove', () => {
    const w = room(), i = spawnEnemy(w, ARCH.wheeler, 0, 0, { face: 0.25 });
    w.bodies.ai[i] = AI.cooldown; w.bodies.aiT[i] = 1;
    const open = shot(w, i, 0, -1);
    w.bodies.aiT[i] = T(1);
    expect(shot(w, i, 0, -1)).toBeCloseTo(open * JOBS.guardLeaks);
  });
});

describe('the fire pot goblin', () => {
  it('throws a pot that bursts where it was marked, and the ground burns there', () => {
    const w = room(), i = spawnEnemy(w, ARCH.firepot, 0, -1), m = w.missiles;
    let j = -1;
    expect(until(w, 5, () => (j = m.alive.findIndex((on, k) => !!on && m.type[k] === MISSILE.pot)) >= 0)).toBe(true);
    const at = [m.tx[j], m.ty[j]];
    expect(Math.hypot(at[0], at[1] - 6)).toBeLessThan(0.3);
    expect(until(w, 3, () => !m.alive[j])).toBe(true);
    expect(w.bodies.hp[0]).toBeLessThan(5000);
    expect(w.surf.kind.some((k) => k === SURF.fire)).toBe(true);
    expect(w.bodies.kind[i]).toBe(KIND.enemy);
    w.bodies.kind[i] = KIND.none;
    run(w, 5);
    expect(w.surf.kind.some((k) => k === SURF.fire)).toBe(false);
  });

  it('misses a wizard who has left the mark, and goes up himself when fire kills him', () => {
    const w = room(), i = spawnEnemy(w, ARCH.firepot, 0, -1), m = w.missiles;
    until(w, 5, () => m.alive.some(Boolean));
    w.bodies.x[0] = 6;
    until(w, 3, () => !m.alive.some(Boolean));
    expect(w.bodies.hp[0]).toBe(5000);
    const by = spawnEnemy(w, ARCH.swarmer, w.bodies.x[i] + 1, w.bodies.y[i]), hp = w.bodies.hp[by];
    w.bodies.hp[i] = 1; shot(w, i, 0, -1);
    step(w, none);
    expect(w.bodies.kind[i]).toBe(KIND.none);
    expect(w.bodies.hp[by]).toBeLessThan(hp);
  });
});

describe('the drummer', () => {
  it('drives on the goblins who hear him, and strikes nobody', () => {
    const time = (drum: boolean): number => {
      const w = room(), g = spawnEnemy(w, ARCH.brute, 0, -8);
      if (drum) spawnEnemy(w, ARCH.drummer, 1.5, -9);
      let n = 0;
      until(w, 20, () => { n++; if (drum && n === 5) expect(driven(w, g)).toBe(true); return w.bodies.y[g] > 1; });
      return n;
    };
    expect(time(true)).toBeLessThan(time(false) * 0.85);
    const w = room(); spawnEnemy(w, ARCH.drummer, 0, 4);
    run(w, 6);
    expect(w.bodies.hp[0]).toBe(5000);
  });
});

describe('the bolt carrier', () => {
  it('hits hard, and slowly, whoever stands there', () => {
    const w = room(); spawnEnemy(w, ARCH.boltcart, 0, -5, { face: 0.25 });
    const hits: number[] = [];
    let hp = 5000;
    run(w, 12, () => { if (w.bodies.hp[0] < hp) { hits.push(hp - w.bodies.hp[0]); hp = w.bodies.hp[0]; w.bodies.x[0] = 0; w.bodies.y[0] = 6; } });
    expect(hits.length).toBeGreaterThanOrEqual(2);
    expect(hits.length).toBeLessThanOrEqual(3);
    expect(hits[0]).toBeGreaterThan(38);
    expect(hits[0]).toBeLessThan(50);
  });

  it('leads one who walks past far off, and is lost to one who runs round him close by', () => {
    /** The harm done in 30 s to a wizard who keeps walking round him, `r` u off. */
    const walk = (r: number): number => {
      const w = room(), i = spawnEnemy(w, ARCH.boltcart, 0, 0, { face: 0.25 }), b = w.bodies;
      b.x[0] = b.x[i]; b.y[0] = b.y[i] + r;
      for (let k = 0; k < T(30); k++) {
        const dx = b.x[0] - b.x[i], dy = b.y[0] - b.y[i], d = Math.hypot(dx, dy), pull = (r - d) * 0.5, mx = -dy / d + (dx / d) * pull, my = dx / d + (dy / d) * pull, n = Math.hypot(mx, my);
        step(w, [quantize({ ...NO_INPUT, moveX: (mx / n) * 127, moveY: (my / n) * 127 }), NO_INPUT, NO_INPUT, NO_INPUT]);
      }
      return 5000 - b.hp[0];
    };
    expect(walk(2.5)).toBe(0);
    expect(walk(11)).toBeGreaterThan(80);
  });

  it('never turns faster than his rate', () => {
    const w = room(), i = spawnEnemy(w, ARCH.boltcart, 0, 0, { face: 0.75 });
    let was = w.bodies.face[i], most = 0;
    run(w, 5, () => { most = Math.max(most, Math.abs(angleDiff(w.bodies.face[i], was))); was = w.bodies.face[i]; });
    expect(most).toBeGreaterThan(0);
    expect(most * 60).toBeLessThanOrEqual(ARCHETYPES[ARCH.boltcart].turn! + 1e-9);
  });
});

describe("the bolt carrier's bow on its post", () => {
  /** He stands at (0, 0) looking at 0.25 (+y); the wizard is 8 u off, `off` turns to the side of that. */
  const at = (off: number): { w: World; i: number } => {
    const w = room(), i = spawnEnemy(w, ARCH.boltcart, 0, 0, { face: 0.25 });
    w.bodies.x[0] = Math.cos((0.25 + off) * 2 * Math.PI) * 8; w.bodies.y[0] = Math.sin((0.25 + off) * 2 * Math.PI) * 8;
    return { w, i };
  };

  it('is aimed and shot to either side while the barrow stands still', () => {
    for (const off of [-0.06, 0.06]) {
      const { w, i } = at(off), b = w.bodies;
      run(w, 3, () => { expect(b.face[i]).toBe(0.25); expect(Math.abs(b.slamX[i])).toBeLessThanOrEqual(JOBS.greatCone); });
      expect(Math.sign(b.slamX[i])).toBe(Math.sign(off));
      expect(b.hp[0]).toBeLessThan(5000);
    }
  });

  it('is heaved round with the barrow for whoever is past that, about the wheel, and nothing is shot meanwhile', () => {
    const { w, i } = at(0.4), b = w.bodies, wheel = [0, JOBS.greatWheel];
    let heaved = 0, moved = 0;
    run(w, 6, () => {
      if (!b.slamY[i]) return;
      heaved++; expect(b.ai[i]).not.toBe(AI.windup);
      const a = b.face[i] * 2 * Math.PI;
      moved = Math.max(moved, Math.hypot(b.x[i] + Math.cos(a) * JOBS.greatWheel - wheel[0], b.y[i] + Math.sin(a) * JOBS.greatWheel - wheel[1]));
    });
    expect(heaved / T(1)).toBeGreaterThan(2);
    expect(moved).toBeLessThan(0.1);
    expect(b.hp[0]).toBeLessThan(5000);
  });

  it('is let go when he can do nothing, and his reload neither runs on nor back while he heaves, chilled or not', () => {
    const { w, i } = at(0.4), b = w.bodies;
    b.ai[i] = AI.cooldown; b.aiT[i] = 10;
    run(w, 1, () => { b.chill[i] = 0.5; });
    expect(b.slamY[i]).not.toBe(0);
    expect(Math.abs(b.aiT[i] - 10)).toBeLessThanOrEqual(1);
    b.stun[i] = T(1); step(w, none);
    expect(b.slamY[i]).toBe(0);
  });
});

describe('the brute with a rider', () => {
  it('has arrows come from his back every few seconds, not through a wall of distance, and slams as any brute does', () => {
    const arrows = (y: number): number => {
      const w = room(), i = spawnEnemy(w, ARCH.carrier, 0, y), m = w.missiles, was = new Uint8Array(m.alive.length);
      let n = 0;
      run(w, 9, () => {
        w.bodies.x[i] = 0; w.bodies.y[i] = y;
        for (let j = 0; j < was.length; j++) { const is = m.alive[j] && m.type[j] === MISSILE.arrow && m.owner[j] === i ? 1 : 0; if (is && !was[j]) n++; was[j] = is; }
      });
      return n;
    };
    expect(arrows(-2)).toBe(3);
    expect(arrows(-9)).toBe(0);
    const w = room(), i = spawnEnemy(w, ARCH.carrier, 0, 0);
    expect(until(w, 8, () => w.bodies.ai[i] === AI.cooldown)).toBe(true);
  });

  it('faces who he strikes at first, then neither turns nor walks till the blow is over', () => {
    const w = room(), i = spawnEnemy(w, ARCH.carrier, 0, 2), b = w.bodies, a = ARCHETYPES[ARCH.carrier];
    let blows = 0, face = NaN, x = 0, y = 0;
    for (let k = 0; k < T(12); k++) {
      b.x[0] = b.x[i] + 2.6 * Math.cos(k / 40); b.y[0] = b.y[i] + 2.6 * Math.sin(k / 40); // round him, close by
      const was = b.ai[i];
      step(w, none);
      const planted = b.ai[i] === AI.windup || (b.ai[i] === AI.cooldown && b.aiT[i] > 0 && b.aiT[i] < T(a.plants!) - 1);
      if (b.ai[i] === AI.windup && was !== AI.windup) {
        blows++; face = b.face[i]; x = b.x[i]; y = b.y[i];
        expect(Math.abs(angleDiff(Math.atan2(b.lockY[i] - y, b.lockX[i] - x) / (2 * Math.PI), face))).toBeLessThan(0.06);
      } else if (planted) {
        expect(b.face[i]).toBe(face);
        expect(Math.hypot(b.x[i] - x, b.y[i] - y)).toBeLessThan(0.5);
      }
    }
    expect(blows).toBeGreaterThan(3);
  });

  it('holds his fire while the brute is stunned', () => {
    const w = room(), i = spawnEnemy(w, ARCH.carrier, 0, -2);
    let shots = 0;
    run(w, 6, () => { w.bodies.stun[i] = 5; for (let j = 0; j < w.missiles.alive.length; j++) if (w.missiles.alive[j]) shots++; });
    expect(shots).toBe(0);
  });
});

describe('the beekeeper', () => {
  it('lets out swarms, two at a time at the most, and more once those are gone', () => {
    const w = room(), i = spawnEnemy(w, ARCH.beekeeper, 0, -4), b = w.bodies;
    let most = 0;
    run(w, 30, () => { most = Math.max(most, count(w, ARCH.bees)); });
    expect(most).toBe(2);
    const out = [...b.kind.keys()].filter((j) => b.kind[j] === KIND.enemy && b.arch[j] === ARCH.bees).map((j) => hiveOf(w, j)!);
    expect(out.map((h) => [h.keeper, h.nth])).toEqual([[i, 1], [i, 2]]);
    expect(out[0].age).toBeGreaterThan(out[1].age);
    expect(hiveOf(w, spawnEnemy(w, ARCH.bees, 5, 5))).toBeNull();
    expect(b.kind[i]).toBe(KIND.enemy);
    for (let j = MAX_SEATS; j < b.kind.length; j++) if (b.kind[j] === KIND.enemy && b.arch[j] === ARCH.bees) b.kind[j] = KIND.none;
    expect(until(w, 12, () => count(w, ARCH.bees) > 0)).toBe(true);
  });

  it('has bees that sting, and that one shot of fire clears', () => {
    const w = room();
    spawnEnemy(w, ARCH.bees, 0, 0);
    run(w, 4);
    expect(w.bodies.hp[0]).toBeLessThan(5000);
    const v = room(), i = spawnEnemy(v, ARCH.bees, 0, 0);
    shot(v, i, 0, -1); run(v, 3);
    expect(count(v, ARCH.bees)).toBe(0);
  });
});

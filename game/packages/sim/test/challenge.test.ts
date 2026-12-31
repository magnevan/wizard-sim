import { beforeAll, describe, expect, it } from 'vitest';
import { ARCHETYPES, CHALLENGE, CHALLENGES, EL, KIND, MAX_BODIES, MAX_SEATS, MAX_WALLS, NO_INPUT, PLACES, ROUNDS, TERRAIN, T, THORNS, challengeNow, createWorld, hashWorld, loadRoom, restore, snapshot, step, type World } from '../src/index';
import { ARMS } from '../src/config';
import { thornsClip } from '../src/thorns';
import { damageWall, wallAt } from '../src/walls';
import { WILD } from '../src/world';

const still = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const run = (w: World, secs: number): void => { for (let t = 0; t < T(secs); t++) step(w, still); };
const foes = (w: World): number[] => { const out: number[] = []; for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) out.push(i); return out; };
const beat = (w: World): void => { for (const i of foes(w)) w.bodies.hp[i] = 0; };
const fight = (id: string, players = 1): World => createWorld(7, players, { room: 'challenge', checkpoint: id });

beforeAll(async () => { await loadRoom('challenge'); });

describe('the fights to rate', () => {
  it('are each whole: their own id, a guess in words, and everybody on the field and off the rocks', () => {
    const wrong: string[] = [], ids = new Set<string>();
    for (const f of CHALLENGES) {
      const say = (what: string): void => { wrong.push(`${f.id}: ${what}`); };
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(f.id) || ids.has(f.id)) say('its id is taken, or not words with dashes');
      ids.add(f.id);
      const g = f.guess;
      for (const n of [g.looks, g.hard, g.fun]) if (!Number.isInteger(n) || n < 1 || n > 5) say(`a guess of ${n}`);
      if (!g.choice.trim() || !g.why.trim()) say('no choice, or no reason for the guess');
      if (!f.groups.length || f.groups.length > 20 || f.groups[0].left !== undefined || f.groups[0].at !== undefined) say('its groups');
      if ((f.rocks?.length ?? 0) + (f.thorns ?? []).reduce((n, [x1, y1, x2, y2]) => n + Math.ceil(Math.hypot(x2 - x1, y2 - y1) / THORNS.piece), 0) > MAX_WALLS / 4) say('more rock than leaves room for the wizards\' walls');
      const spots = [['start', ...(f.start ?? [0, 0])] as const, ...f.groups.flatMap((q) => q.who.map(([who, x, y]) => [who, x, y] as const))];
      if (spots.length > (MAX_BODIES - MAX_SEATS) / 2) say('too many');
      for (const [who, x, y] of spots) {
        if (Math.abs(x) > 31 || Math.abs(y) > 21) say(`${who} at ${x}, ${y} is off the field`);
        for (const [x1, y1, x2, y2] of [...f.rocks ?? [], ...f.thorns ?? []]) {
          const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2, k = Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / l2));
          if (Math.hypot(x - x1 - k * (x2 - x1), y - y1 - k * (y2 - y1)) < 0.9) say(`${who} at ${x}, ${y} stands in rock`);
        }
      }
    }
    expect(wrong).toEqual([]);
    expect(ROUNDS.map((r) => r.made)).toEqual(ROUNDS.map((r) => r.made).sort().reverse());
  });

  it('show all of the first group from where the wizards begin, so it can be judged by its looks', () => {
    const hidden: string[] = [];
    // (what the camera holds at 16:9 with the panels up: further up the screen than down)
    for (const f of CHALLENGES) for (const [who, x, y] of f.groups[0].who) {
      const [sx, sy] = f.start ?? [0, 0];
      if (Math.abs(x - sx) > 21 || y - sy < -19 || y - sy > 10) hidden.push(`${f.id}: ${who} at ${x}, ${y}`);
    }
    expect(hidden).toEqual([]);
    const popUp = CHALLENGES.flatMap((f) => f.groups.slice(1).flatMap((g) => g.who.filter(([, x]) => Math.abs(x - (f.start?.[0] ?? 0)) < 23).map(([who, x, y]) => `${f.id}: ${who} at ${x}, ${y}`)));
    expect(popUp).toEqual([]); // (and those who come later walk in from beside the screen)
  });

  it('have everybody clear of what stands at their place, on the one level', () => {
    const w = createWorld(7, 1, { room: 'challenge' }), { rows } = w.def.height!, wrong: string[] = [];
    const level = (x: number, y: number): string => rows[Math.floor((y + w.def.h / 2) * 2)][Math.floor((x + w.def.w / 2) * 2)];
    for (const f of CHALLENGES) {
      const [px, py] = PLACES[f.place], [sx, sy] = f.start ?? [0, 0];
      for (const [who, x, y] of [...CHALLENGE.seats.map(([x, y], i) => [`wizard ${i}`, sx + x, sy + y] as const), ...f.groups.flatMap((g) => g.who)]) {
        if (wallAt(w, px + x, py + y, who === 'ballista' ? 1.2 : 0.7, -1, true) >= 0 || level(px + x, py + y) !== level(px, py)) wrong.push(`${f.id} (${f.place}): ${who} at ${x}, ${y}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('begin with the first group only, and the next comes when few are left or its time is up', () => {
    const w = fight('three-calls'), f = CHALLENGES.find((c) => c.id === 'three-calls')!;
    expect(foes(w)).toHaveLength(f.groups[0].who.length);
    beat(w); run(w, 0.1);
    expect(foes(w).filter((i) => w.bodies.hp[i] > 0)).toHaveLength(f.groups[1].who.length);
    expect(challengeNow(w)!.over).toBeUndefined();
    const late = fight('two-stones');
    late.bodies.hp[0] = late.bodies.maxHp[0] = 1e5;
    late.bodies.hp[foes(late)[0]] -= 1;
    run(late, 8.8);
    expect(foes(late)).toHaveLength(7);
    run(late, 0.4);
    expect(foes(late)).toHaveLength(9);
  });

  it('leave a camp in peace until a wizard is near or hurts somebody', () => {
    const w = fight('quiet-camp');
    run(w, 5);
    expect(challengeNow(w)!.secs).toBe(0);
    expect(w.bodies.hp[0]).toBe(w.bodies.maxHp[0]);
    w.bodies.hp[foes(w)[0]] -= 1; run(w, 1);
    expect(challengeNow(w)!.secs).toBeGreaterThan(0.9);
  });

  it('are over with the last one down, or with every wizard down, and nothing more comes', () => {
    const w = fight('two-brutes');
    beat(w); run(w, 0.1);
    expect(challengeNow(w)!.over).toBe('won');
    run(w, 5);
    expect(challengeNow(w)).toMatchObject({ over: 'won', fight: { id: 'two-brutes' } });
    expect(foes(w)).toHaveLength(0);
    const l = fight('two-brutes'); l.bodies.hp[foes(l)[0]] -= 1;
    for (let t = 0; t < T(30) && !challengeNow(l)!.over; t++) { l.bodies.hp[0] = Math.min(l.bodies.hp[0], 1); step(l, still); }
    expect(challengeNow(l)!.over).toBe('lost');
  });

  it('have sturdier enemies where the fight says so', () => {
    const f = CHALLENGES.find((c) => c.tough)!, w = fight(f.id, 2), i = foes(w)[0];
    expect(w.bodies.maxHp[i]).toBeCloseTo(ARCHETYPES[w.bodies.arch[i]].hp * f.tough!, 3);
    expect(w.bodies.hp[i]).toBe(w.bodies.maxHp[i]);
  });

  it('have thorns that a Blink stops at and Fire opens, where the rocks of the older lanes let it by', () => {
    const over = (id: string, burnt = false): number => {
      const w = fight(id), y = w.bodies.y[0];
      if (burnt) for (let k = 0; k < MAX_WALLS; k++) if (w.walls.owner[k] === WILD && w.walls.y1[k] < y && Math.abs((w.walls.x1[k] + w.walls.x2[k]) / 2 - w.bodies.x[0]) < 3) damageWall(w, k, 100, 1);
      return thornsClip(w, w.bodies.x[0], y, w.bodies.x[0], y - ARMS.blink) * ARMS.blink;
    };
    expect(over('the-lane')).toBe(ARMS.blink);
    expect(over('thorn-lane')).toBeLessThan(3.5);
    expect(over('thorn-lane')).toBeGreaterThan(1.5);
    expect(over('thorn-lane', true)).toBe(ARMS.blink);
    const w = fight('thorn-lane'), all = [...w.walls.owner].filter((o) => o === WILD).length;
    expect(all).toBe(2 * Math.ceil(46 / THORNS.piece));
  });

  it('leave the field empty until one is named', () => {
    const w = createWorld(7, 1, { room: 'challenge' });
    run(w, 1);
    expect([challengeNow(w), w.mode.reached!(w), foes(w).length]).toEqual([null, undefined, 0]);
  });

  it('begin when one of them falls to a single blow from afar', () => {
    const w = fight('two-stones');
    run(w, 2); expect(challengeNow(w)!.secs).toBe(0);
    w.bodies.kind[foes(w)[0]] = KIND.none;
    run(w, 1); expect(challengeNow(w)!.secs).toBeGreaterThan(0);
  });

  it('come at once only where that is the fight', () => {
    const early = CHALLENGES.filter((f) => { const w = fight(f.id, MAX_SEATS); run(w, 3); return challengeNow(w)!.secs > 0; }).map((f) => f.id);
    expect(early).toEqual(CHALLENGES.filter((f) => f.sudden).map((f) => f.id));
  });

  it('go on the same from a snapshot, rocks, groups and all', () => {
    const w = fight('two-stones', 2);
    run(w, 5);
    const snap = snapshot(w), other = fight('two-stones', 2);
    restore(other, snap);
    w.bodies.hp[foes(w)[0]] -= 1; other.bodies.hp[foes(other)[0]] -= 1;
    run(w, 6); run(other, 6);
    expect(hashWorld(other)).toBe(hashWorld(w));
    expect([...w.walls.owner].filter((o) => o === TERRAIN).length).toBeGreaterThanOrEqual(2);
  });

  it('an archer with a stone in the way walks round it instead of shooting at it', () => {
    const w = fight('bows-stones'), b = w.bodies, bow = foes(w).filter((i) => ARCHETYPES[b.arch[i]].bolt);
    expect(bow.length).toBeGreaterThan(3);
    for (const i of foes(w)) if (i !== bow[0]) b.hp[i] = 0;
    // behind the long stone just north of where you begin, the archer straight across it
    const i = bow[0];
    const rock = Array.from({ length: MAX_WALLS }, (_, k) => k).filter((k) => w.walls.type[k]).map((k) => [w.walls.x1[k], w.walls.y1[k], w.walls.x2[k], w.walls.y2[k]]).sort((p, q) => q[1] - p[1]);
    expect(rock.length).toBeGreaterThan(5);
    const long = rock.find(([x1, y1, x2, y2]) => Math.abs(y1 - y2) < 0.01 && Math.abs(x2 - x1) > 1)!, x = (long[0] + long[2]) / 2, y = long[1];
    b.x[0] = x; b.y[0] = y + 1.5; b.x[i] = x; b.y[i] = y - 6;
    let loosed = 0, blocked = 0, was = 0;
    for (let t = 0; t < T(12); t++) {
      b.hp[0] = b.maxHp[0]; step(w, still);
      const n = Array.from(w.missiles.life).filter((l) => l > 0).length;
      if (n > was) { loosed++; if (Math.sign(b.y[i] - y) !== Math.sign(b.y[0] - y) && Math.abs(b.x[i] - x) < 1) blocked++; }
      was = n;
    }
    expect(blocked).toBe(0); expect(loosed).toBeGreaterThan(0);
  });

  it('can begin with a part of what you have spent, which then comes back', () => {
    const w = fight('gang-spent'), s = w.seats, at = (e: number): number => s.runes[e - 1];
    expect(s.conc[0]).toBeLessThanOrEqual(35); expect([at(EL.fire), at(EL.arcane), at(EL.lightning)]).toEqual([0, 0, 0]); expect(at(EL.water)).toBeGreaterThan(0);
    run(w, 4);
    expect(s.conc[0]).toBeGreaterThan(35); expect(at(EL.fire)).toBeGreaterThan(0);
  });
});

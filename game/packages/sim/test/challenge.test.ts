import { beforeAll, describe, expect, it } from 'vitest';
import { ARCH, ARCHETYPES, CHALLENGE, CHALLENGES, EL, GUARD, KIND, MAX_BODIES, MAX_SEATS, MAX_WALLS, N_EL, NO_INPUT, PLACES, ROUNDS, TERRAIN, T, THORNS, TWIST, challengeNow, createWorld, hashWorld, indoorsClip, loadRoom, restore, snapshot, step, type World } from '../src/index';
import { ARMS, CASTING, FRONT } from '../src/config';
import { disruptSeat } from '../src/held';
import { clearWay } from '../src/nav';
import { compile } from '../src/compile';
import { thornsClip } from '../src/thorns';
import { BIND, bindingSlots, dismissAt, dismissShieldAt, needsBinding } from '../src/structures';
import { damageWall, heldBindings, landAlong, wallAt } from '../src/walls';
import { AI, WILD } from '../src/world';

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
      if (spots.length - 1 > ((MAX_BODIES - MAX_SEATS) * 2) / 3) say('too many');
      for (const [who, x, y] of spots) {
        if (Math.abs(x) > (f.mine ? 140 : f.push ? 110 : 31) || Math.abs(y) > (f.push ? 45 : 21)) say(`${who} at ${x}, ${y} is off the field`);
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
      if (f.push && Math.hypot(x - sx, y - sy) > 25) continue; // (they keep their places along the way)
      if (f.outside && Math.hypot(x, y) > TWIST.hedge.from) continue; // (told of in words: the shaman and his guards are beyond the ring)
      if (Math.abs(x - sx) > 21 || y - sy < -19 || y - sy > 10) hidden.push(`${f.id}: ${who} at ${x}, ${y}`);
    }
    expect(hidden).toEqual([]);
    const popUp = CHALLENGES.flatMap((f) => (f.outside || f.push || f.mine ? [] : f.groups.slice(1).filter((g) => !g.hatch && !g.next)).flatMap((g) => g.who.filter(([, x, y]) => Math.abs(x - (f.start?.[0] ?? 0)) < 23 && y - (f.start?.[1] ?? 0) > -20).map(([who, x, y]) => `${f.id}: ${who} at ${x}, ${y}`)));
    expect(popUp).toEqual([]); // (and those who come later walk in from beside the screen, or above it, as seen from the start, or up through a hatch, or in by a gate)
  });

  it('let a Blink between walls go past a pillar, and never into it or through a wall', () => {
    const w = fight('the-pillars'), [px, py] = PLACES.verge, end = (tx: number, ty: number): number => indoorsClip(w, px + 1, py + 1, px + tx, py + ty);
    expect(end(8, 1)).toBe(1); // (past the one at 5, 1)
    expect(1 + 4 * end(5, 1)).toBeLessThan(4.2 - 0.45);
    expect(1 + 19 * end(20, 3)).toBeLessThan(11);
  });

  it('have everybody clear of what stands at their place, on the one level', () => {
    const w = createWorld(7, 1, { room: 'challenge' }), { rows } = w.def.height!, wrong: string[] = [];
    const level = (x: number, y: number): string => rows[Math.floor((y + w.def.h / 2) * 2)][Math.floor((x + w.def.w / 2) * 2)];
    for (const f of CHALLENGES) {
      const [px, py] = PLACES[f.place], [sx, sy] = f.start ?? [0, 0];
      for (const [who, x, y] of [...CHALLENGE.seats.map(([x, y], i) => [`wizard ${i}`, sx + x, sy + y] as const), ...(f.push ? [['stone', ...f.push.stone] as const, ...f.push.lights.map(([x, y]) => ['light', x, y] as const)] : []), ...f.groups.flatMap((g) => g.who)]) {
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

  it('send more for each of those who stand, and nobody once they are beaten', () => {
    const w = fight('bones-for-knights'), f = CHALLENGES.find((c) => c.id === 'bones-for-knights')!, { every, groups } = f.sends!;
    const up = (who: number): number[] => foes(w).filter((i) => w.bodies.arch[i] === who && w.bodies.hp[i] > 0), few = (): void => { for (const i of foes(w)) if (w.bodies.arch[i] !== ARCH.deadKnight) w.bodies.hp[i] = 0; };
    const on = (secs: number): void => { for (let t = 0; t < T(secs); t++) { w.bodies.hp[0] = w.bodies.maxHp[0] = 1e5; step(w, still); } };
    few(); on(every - 0.5); expect(foes(w)).toHaveLength(2);
    on(1); expect(foes(w)).toHaveLength(2 + groups[0].length + groups[1].length); // (one lot for each knight, from either side)
    const xs = foes(w).filter((i) => w.bodies.arch[i] !== ARCH.deadKnight).map((i) => w.bodies.x[i] - w.bodies.x[0]);
    expect([Math.min(...xs) < -18, Math.max(...xs) > 18, xs.some((x) => Math.abs(x) < 18)]).toEqual([true, true, false]);
    few(); w.bodies.hp[up(ARCH.deadKnight)[0]] = 0; on(every); expect(foes(w)).toHaveLength(1 + groups[1].length);
    w.bodies.hp[up(ARCH.deadKnight)[0]] = 0; on(every); expect(challengeNow(w)!.over).toBeUndefined(); expect(foes(w)).toHaveLength(groups[1].length);
    few(); on(0.1); expect(challengeNow(w)!.over).toBe('won');
  });

  it('bring nobody in behind a fence they would never find the way round', () => {
    // (the wizard has run far from the place, along the dark town's wall: a skeleton once stood behind it for the rest of the fight)
    const w = fight('bones-for-knights'), b = w.bodies, { every } = CHALLENGES.find((c) => c.id === 'bones-for-knights')!.sends!;
    for (const i of foes(w)) if (b.arch[i] !== ARCH.deadKnight) b.kind[i] = KIND.none;
    w.enc.state[2] = T(every) - 1; b.x[0] = -148; b.y[0] = -47; step(w, still);
    const came = foes(w).filter((i) => b.arch[i] !== ARCH.deadKnight);
    expect(came.length).toBeGreaterThan(3);
    expect(came.filter((i) => !clearWay(w, b.x[i], b.y[i], b.x[0], b.y[0]) || (Math.abs(b.x[i] - b.x[0]) < 22 && Math.abs(b.y[i] - b.y[0]) < 12))).toEqual([]);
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
    // (nobody moves while they wait, so a second shows as much as ten)
    const early = CHALLENGES.filter((f) => { const w = fight(f.id, MAX_SEATS); run(w, 1); return challengeNow(w)!.secs > 0; }).map((f) => f.id);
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

  it('archers with a stone in the way walk round it, stand still where they have a shot, and hit no stone', () => {
    let loosed = 0, met = 0, turned = 0;
    for (const [ox, oy] of [[0, 0], [-6, -3], [5, -6]]) {
      const w = fight('bows-stones'), b = w.bodies, bow = foes(w).filter((i) => ARCHETYPES[b.arch[i]].bolt), x = b.x[0] + ox, y = b.y[0] + oy;
      const was = bow.map(() => [0, 0, 0]);
      for (let t = 0; t < T(15); t++) {
        b.hp[0] = b.maxHp[0]; b.x[0] = x; b.y[0] = y; step(w, still);
        bow.forEach((i, n) => {
          const [vx, vy, ai] = was[n], dx = x - b.x[i], dy = y - b.y[i], d = Math.hypot(dx, dy);
          if (vx * b.vx[i] + vy * b.vy[i] < -0.5) turned++;
          if (ai === AI.windup && b.ai[i] === AI.cooldown) { loosed++; if (landAlong(w, b.x[i], b.y[i], dx / d, dy / d, 0.28, d - 0.8)) met++; }
          was[n] = [b.vx[i], b.vy[i], b.ai[i]];
        });
      }
    }
    expect(loosed).toBeGreaterThan(30); expect(met).toBe(0); expect(turned).toBeLessThan(15);
  });

  it('can begin with a part of what you have spent, which then comes back', () => {
    const w = fight('gang-spent'), s = w.seats, at = (e: number): number => s.runes[e - 1];
    expect(s.conc[0]).toBeLessThanOrEqual(10); expect([at(EL.fire), at(EL.arcane), at(EL.lightning)]).toEqual([0, 0, 0]); expect(at(EL.water)).toBeGreaterThan(0);
    run(w, 4); expect(s.conc[0]).toBeLessThan(CASTING.blinkCost); // (the first seconds have no Blink)
    run(w, 4); expect(s.conc[0]).toBeGreaterThan(CASTING.blinkCost); expect(at(EL.fire)).toBeGreaterThan(0);
  });
});

it('a fight begins with the sword and the shield in hand, as often as it is tried, and a trial of them off brings neither', () => {
  const was = { ...FRONT };
  try {
    for (const [gear, guard] of [[0, 0], [1, 0], [2, GUARD.bulwark]]) {
      Object.assign(FRONT, { arms: 1, infuse: 0.25, pays: 0.5, gear });
      for (let go = 0; go < 2; go++) {
        const w = fight('crowd-open'), s = w.seats, els = (a: Uint8Array): number[] => [...a.subarray(0, N_EL)].flatMap((n, e) => (n ? [e + 1] : []));
        expect([s.weapon[0], s.guard[0]]).toEqual([gear ? EL.fire : 0, guard]);
        if (gear) expect(els(s.weaponEls).sort()).toEqual([EL.fire, EL.lightning].sort());
        run(w, 1); expect([heldBindings(w, 0), bindingSlots(w, 0).every(([kind]) => kind === BIND.free)]).toEqual([0, true]); // (what you carry takes no Binding)
        disruptSeat(w, 0, 500);
        const { x, y } = w.bodies;
        expect([dismissAt(w, 0, x[0], y[0]), dismissShieldAt(w, 0, x[0], y[0])]).toEqual([false, false]); // (and Sigil or Shield twice on yourself leaves them)
        expect([s.weapon[0], s.guard[0], w.bodies.hp[0]]).toEqual([gear ? EL.fire : 0, guard, w.bodies.maxHp[0]]);
      }
    }
    { Object.assign(FRONT, { arms: 1, gear: 2 }); // (one of fire in its place takes a Binding, so it needs a free one)
      const w = fight('crowd-open'), ember = compile(['shield', 'fire'], 'conjure')!; expect([ember.shape, needsBinding(w, 0, ember)]).toEqual(['guard', true]); }
    Object.assign(FRONT, { arms: 0, gear: 2 });
    expect(fight('crowd-open').seats.weapon[0]).toBe(0);
  } finally { Object.assign(FRONT, was); }
});

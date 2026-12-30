import { describe, expect, it } from 'vitest';
import {
  ARCH, ARCHETYPES, BTN, EL, KIND, MARCH, MAX_SEATS, MOMENTS, NO_INPUT, OATH, OATH_PHASE, SLAB, SLAB_MOVE, STRUCT, T, WALL, aurasOn, createWorld, drumBeats, hashWorld, holds, marchNow, moment, oathLine, oathNow, oathSite, quantize, restore, slabNow, snapshot, step, wardsOn, type World,
} from '../src';
import { oathOnce, party } from './oath-party';

const room = (checkpoint: string, players = 1, seed = 11): World => createWorld(seed, players, { room: 'oath', checkpoint });
const run = (w: World, ticks: number, each: () => void = () => {}): void => { for (let n = 0; n < ticks; n++) { step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]); each(); } };
const put = (w: World, x: number, y: number, s = 0): void => { w.bodies.x[s] = x; w.bodies.y[s] = y; w.bodies.hp[s] = w.bodies.maxHp[s]; w.bodies.downed[s] = 0; };
const phase = (w: World): number => oathNow(w)!.phase;
const until = (w: World, ticks: number, done: () => boolean, each: () => void = () => {}): number => { let n = 0; while (n < ticks && !done()) { step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]); each(); n++; } expect(done()).toBe(true); return n; };
const wall = (w: World, x1: number, y1: number, x2: number, y2: number): number => {
  const wl = w.walls, k = wl.type.indexOf(WALL.none);
  wl.type[k] = WALL.rock; wl.owner[k] = 0; wl.x1[k] = x1; wl.y1[k] = y1; wl.x2[k] = x2; wl.y2[k] = y2; wl.hp[k] = wl.maxHp[k] = STRUCT.rockHp; wl.born[k] = w.clock[0]; wl.charge[k] = 0;
  return k;
};
/** The army marches, with everybody by the way out. */
function marching(players = 1): World {
  const w = room('king-2', players), { mid } = oathSite(w), away = (): void => { for (let s = 0; s < players; s++) put(w, mid.x + s, mid.y + 22, s); };
  until(w, T(6), () => phase(w) === OATH_PHASE.march, away); return w;
}
/** He hammers at her line, with everybody far behind him. */
function hammering(players = 1): World {
  const w = room('king-3', players), { mid } = oathSite(w), away = (): void => { for (let s = 0; s < players; s++) put(w, mid.x + s * 2, mid.y - 14, s); };
  until(w, T(20), () => (slabNow(w)?.blows ?? 0) > 0, away); return w;
}
const lie = (w: World, i: number): void => { w.bodies.hp[i] = 0; };

describe('the army marches', () => {
  it('nothing hurts him on top of his barrow, nor a drummer before he beats', () => {
    const w = room('king-2'); run(w, T(1.5)); const b = w.bodies, k = oathNow(w)!.king, d = marchNow(w)!.blocks[0].drummer;
    expect(w.mode.unhurt!(w, k)).toBe(true); expect(w.mode.unhurt!(w, d)).toBe(true); expect(b.arch[d]).toBe(ARCH.deadDrummer);
    until(w, T(6), () => phase(w) === OATH_PHASE.march); run(w, 60, () => put(w, 0, 2)); expect(w.mode.unhurt!(w, k)).toBe(true); expect(w.mode.unhurt!(w, d)).toBe(false);
  });
  it('goes straight down the hollow and back, half a file over the next time, and whoever fell climbs out again', () => {
    const w = marching(), { mid } = oathSite(w), far = (): void => put(w, mid.x, mid.y + 22), b0 = () => marchNow(w)!.blocks[0], x = b0().x, n = b0().members.length;
    expect(n).toBe(MARCH.files * MARCH.ranks[0]);
    run(w, T(4), far); expect(b0().x).toBe(x); expect(b0().goes).toBe(1);
    for (const i of b0().members.slice(0, 3)) lie(w, i);
    until(w, T(12), () => b0().goes === -1, far); expect(b0().members.length).toBe(n - 3);
    until(w, T(14), () => b0().goes === 1, far); run(w, T(MARCH.turns) + 2, far);
    expect(Math.abs(b0().x - x)).toBeCloseTo(MARCH.shift, 5); expect(b0().members.length).toBe(n);
  });
  it('stabs whoever stands before a fork and puts them aside, and nobody in a lane', () => {
    const w = marching(), b = w.bodies, i = marchNow(w)!.blocks[0].members.reduce((a, k) => (b.y[k] > b.y[a] ? k : a)), x = b.x[i], y = b.y[i] + 6; let hurt = 0;
    put(w, x, y); run(w, T(5), () => { hurt += w.events.filter((e) => e.kind === 'hit' && e.who === 0 && w.oath!.marchTag[e.by ?? 0]).length; });
    expect(hurt).toBeGreaterThan(0); expect(Math.abs(b.x[0] - x)).toBeGreaterThan(0.9);
    const lane = marching(), c = lane.bodies; put(lane, x + MARCH.gap / 2, y); run(lane, T(6), () => { lane.oath!.march[2] = 0; }); // (no gravestones)
    expect(c.hp[0]).toBe(c.maxHp[0]); expect(Math.abs(c.x[0] - x - MARCH.gap / 2)).toBeLessThan(0.05);
  });
  it('a wall holds the file behind it and no other, until they heave it over, and they catch up', () => {
    const w = marching(), b = w.bodies, { mid } = oathSite(w), far = (): void => put(w, mid.x, mid.y + 22), all = marchNow(w)!.blocks[0].members, x = Math.min(...all.map((i) => b.x[i])), file = all.filter((i) => Math.abs(b.x[i] - x) < 0.1), y = Math.max(...file.map((i) => b.y[i])) + 1.5;
    const k = wall(w, x - 1, y, x + 1, y); run(w, T(2.4), far);
    const other = all.filter((i) => !file.includes(i)), lead = (l: number[]): number => Math.max(...l.map((i) => b.y[i]));
    expect(lead(file)).toBeLessThan(y); expect(lead(other)).toBeGreaterThan(y + 1);
    run(w, T(MARCH.heaves), far); expect(w.walls.type[k]).toBe(WALL.none);
    run(w, T(4), far); expect(Math.abs(lead(file) - lead(other))).toBeLessThan(0.1);
  });
  it('stops dead while its drummer is frozen, and one that fell gets up again after a while', () => {
    const w = marching(), b = w.bodies, { mid } = oathSite(w), far = (): void => put(w, mid.x, mid.y + 22), d = marchNow(w)!.blocks[0].drummer;
    run(w, T(1), far); b.frozen[d] = T(1); run(w, 2, far); const y = marchNow(w)!.blocks[0].y; run(w, 40, far); expect(marchNow(w)!.blocks[0].y).toBe(y); expect(marchNow(w)!.blocks[0].halted).toBe(true);
    run(w, 60, far); expect(drumBeats(w, 0)).toBe(true);
    lie(w, d); run(w, T(3), far); expect(phase(w)).toBe(OATH_PHASE.march); expect(marchNow(w)!.blocks[0].halted).toBe(true); expect(marchNow(w)!.blocks[1].drummer).toBeGreaterThan(0);
    run(w, T(MARCH.drums.up[0] + 1), far); expect(drumBeats(w, 0)).toBe(true);
  });
  it('with both silent he comes down, shoves them on, can be hurt, and goes back up to full ranks', () => {
    const w = marching(), b = w.bodies, { mid } = oathSite(w), far = (): void => put(w, mid.x, mid.y + 22), k = oathNow(w)!.king; let shoved = 0;
    for (const q of marchNow(w)!.blocks) lie(w, q.drummer);
    run(w, T(OATH.comes.leaps) + 4, far); expect(phase(w)).toBe(OATH_PHASE.down); expect(w.mode.unhurt!(w, k)).toBe(false);
    b.hp[k] -= 40; const y = marchNow(w)!.blocks.map((q) => q.y);
    run(w, T(OATH.comes.stays[0]), () => { far(); shoved += w.events.filter((e) => e.kind === 'note' && e.x !== undefined && e.who === k).length; });
    expect(shoved).toBeGreaterThan(1); expect(marchNow(w)!.blocks.some((q, j) => q.y > y[j] + 1)).toBe(true);
    until(w, T(12), () => phase(w) === OATH_PHASE.march, far); expect(oathNow(w)!.hp).toBeCloseTo(2 / 3 - 40 / ARCHETYPES[ARCH.king].hp, 4); expect(drumBeats(w, 0) && drumBeats(w, 1)).toBe(true);
  });
  it('starts over with full ranks when they walk away or all fall, his wounds stay, and whoever has left the keys does not hold it', () => {
    const w = marching(), b = w.bodies, k = oathNow(w)!.king, idle = (): void => put(w, 0, 48);
    for (const q of marchNow(w)!.blocks) lie(w, q.drummer);
    run(w, T(2), () => put(w, 0, 2)); b.hp[k] -= 60; run(w, 1); const hp = oathNow(w)!.hp;
    run(w, T(OATH.away) + 5, idle); expect(oathNow(w)).toMatchObject({ phase: OATH_PHASE.waits, round: 2, king: -1 }); expect(marchNow(w)).toBeNull();
    run(w, T(30), idle); expect(phase(w)).toBe(OATH_PHASE.waits);
    put(w, 0, -10); run(w, 2); expect(phase(w)).toBe(OATH_PHASE.climbs); expect(oathNow(w)!.hp).toBeCloseTo(hp, 6);
    until(w, T(9), () => phase(w) === OATH_PHASE.march, () => put(w, 0, 2));
    b.hp[0] = 0; run(w, 4); w.wilds!.falls[0] = 2; w.wilds!.out[0] = 1; until(w, T(8), () => phase(w) === OATH_PHASE.climbs); expect(b.downed[0]).toBe(0);
  });
  /** He is down among the levy, with everybody by the way out. */
  const down = (players = 1): World => { const w = marching(players), { mid } = oathSite(w), far = (): void => { for (let s = 0; s < players; s++) put(w, mid.x + s, mid.y + 22, s); }; for (const q of marchNow(w)!.blocks) lie(w, q.drummer); until(w, T(3), () => phase(w) === OATH_PHASE.down && oathNow(w)!.stage === 1, far); return w; };
  it('shoves with his hand on somebody, who stumbles on before the rest', () => {
    const w = down(), b = w.bodies, k = oathNow(w)!.king, far = (): void => put(w, 1, 3), shoved = () => marchNow(w)!.blocks.find((q) => q.shoved >= 0);
    until(w, T(6), () => !!shoved(), far); const q = shoved()!, i = q.shoved, was = q.members.map((j) => b.y[j]);
    expect(b.y[i] - b.y[k]).toBeGreaterThan(2); expect(b.y[i] - b.y[k]).toBeLessThan(2.8); expect(Math.abs(b.x[i] - b.x[k])).toBeLessThan(0.7);
    run(w, T(0.2), far); q.members.forEach((j, n) => (j === i ? expect(b.y[j] - was[n]).toBeGreaterThan(0.8) : expect(b.y[j] - was[n]).toBeLessThan(0.05)));
    run(w, T(1.6), far); expect(b.y[q.members.find((j) => j !== i)!] - was[q.members.findIndex((j) => j !== i)]).toBeGreaterThan(3);
  });
  it('walls before his door do not keep him out, however many, and he goes nowhere frozen', () => {
    const w = down(), b = w.bodies, k = oathNow(w)!.king; let n = 0;
    until(w, T(12), () => oathNow(w)!.stage === 2, () => put(w, 1, 3));
    b.frozen[k] = 30; const x = b.x[k], y = b.y[k]; run(w, 60, () => { put(w, 1, 3); b.frozen[k] = 30; }); expect([b.x[k], b.y[k]]).toEqual([x, y]); b.frozen[k] = 0;
    until(w, T(9), () => phase(w) !== OATH_PHASE.down, () => { put(w, 1, 3); if (n++ % 30 === 0) { w.walls.type.fill(WALL.none); wall(w, -3, -34.5, 5, -34.5); } });
  });
  it('his stones are thrown at nobody who has left the keys', () => {
    const w = marching(2), at = new Set<number>();
    run(w, T(12), () => { put(w, 1, 3); put(w, 4, 3, 1); w.wilds!.idle[0] = 0; w.wilds!.idle[1] = T(600); if (marchNow(w)!.throws >= 0) at.add(marchNow(w)!.at); }); expect([...at]).toEqual([0]);
  });
});

describe('nobody comes out', () => {
  it('the door stops everything before him, and nothing from behind', () => {
    const w = hammering(), k = oathNow(w)!.king, b = w.bodies; expect(b.face[k]).toBeCloseTo(0.25, 1);
    put(w, b.x[k], b.y[k] + 4); expect(w.mode.share!(w, k, 0)).toBe(0); expect(w.mode.blocks!(w, k, 0, -1)).toBe(true);
    put(w, b.x[k], b.y[k] - 5); expect(w.mode.share!(w, k, 0)).toBe(1); expect(w.mode.blocks!(w, k, 0, 1)).toBe(false);
  });
  it('Yrsa alone holds him for about ten seconds, each knight longer, and so does a wall', () => {
    const lasts = (knights: number, walls = false): number => {
      const w = hammering(), b = w.bodies, st = w.oath!.state, k = oathNow(w)!.king, all = oathNow(w)!.allies; for (let q = knights + 1; q < all.length; q++) b.kind[all[q]] = KIND.none; st[9] = knights;
      let up = -1, n = 0;
      while (phase(w) === OATH_PHASE.door && n < T(90)) { step(w, [NO_INPUT]); n++; put(w, b.x[k], b.y[k] - 13); for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.skeleton) b.hp[i] = 0; if (walls && n < T(8) && (up < 0 || w.walls.type[up] === WALL.none)) up = wall(w, b.x[k] - 1.2, b.y[k] + 2, b.x[k] + 1.2, b.y[k] + 2); }
      return n / 60;
    };
    const alone = lasts(0); expect(alone).toBeGreaterThan(8); expect(alone).toBeLessThan(13); expect(lasts(2)).toBeGreaterThan(alone + 10); expect(lasts(0, true)).toBeGreaterThan(alone + 5);
    expect(holds(hammering(), 0)).toBe(6);
  }, 20000);
  it('hurt from behind he swings round, runs at whoever is out of reach, and goes back to it; from the front nothing turns him', () => {
    const w = hammering(), b = w.bodies, k = oathNow(w)!.king, seen = new Set<string>(); let hurt = 0; const x0 = b.x[k], y0 = b.y[k];
    b.hp[k] -= SLAB.smarts + 2;
    run(w, T(3), () => { const s = slabNow(w)!; if (!seen.has('runs')) { b.x[0] = x0; b.y[0] = y0 - 7; } if (s.move === SLAB_MOVE.swing) seen.add('swings'); if (s.rushes) seen.add('runs'); hurt += w.events.filter((e) => e.kind === 'hit' && e.who === 0 && e.by === k).length; });
    expect([...seen]).toEqual(['swings', 'runs']); expect(hurt).toBeGreaterThan(0);
    until(w, T(12), () => slabNow(w)!.move === SLAB_MOVE.hammer && slabNow(w)!.who < 0, () => put(w, 0, -34)); expect(b.face[k]).toBeCloseTo(0.25, 1);
  });
  it('through their line he walks slowly to the small barrows, wakes nobody, and is finished there', () => {
    const w = hammering(), b = w.bodies, k = oathNow(w)!.king, site = oathSite(w), behind = (): void => put(w, b.x[k] - 13, b.y[k]);
    until(w, T(60), () => phase(w) === OATH_PHASE.goes, () => put(w, 0, -34)); const n = until(w, T(60), () => phase(w) === OATH_PHASE.graves, behind); expect(n / 60).toBeGreaterThan(12);
    run(w, T(5), behind); expect(Math.hypot(b.x[k] - site.graves.x, b.y[k] - site.graves.y)).toBeLessThan(1); expect(slabNow(w)!.blows).toBeGreaterThan(0);
    b.hp[k] = 1; run(w, 2, behind); expect(phase(w)).toBe(OATH_PHASE.ended);
    until(w, T(10), () => moment(w)?.name === 'dismissed'); const said = new Set<string>(); expect(Math.hypot(b.x[oathNow(w)!.yrsa] - b.x[k], b.y[oathNow(w)!.yrsa] - b.y[k])).toBeLessThan(4.5);
    run(w, T(MOMENTS.dismissed.s + 3), () => { const l = oathLine(w); if (l) said.add(l.text); }); expect([...said]).toEqual(['Dismissed. Go home.', 'Three hundred years. You took your time.']);
    until(w, T(OATH.won), () => phase(w) === OATH_PHASE.waits && oathNow(w)!.round === 1); expect(oathNow(w)!.hp).toBe(1);
  });
  it('whoever stays at his back to the small barrows is never fetched away, nor are the fallen raised, and Yrsa and her knights get there', () => {
    const w = hammering(2), b = w.bodies, k = oathNow(w)!.king, site = oathSite(w); let jumps = 0, up = 0, lx = b.x[0], ly = b.y[0];
    until(w, T(60), () => phase(w) === OATH_PHASE.goes, () => { put(w, 0, -34); put(w, 2, -34, 1); });
    const at = (): void => { w.wilds!.idle[0] = w.wilds!.idle[1] = 0; if (Math.hypot(b.x[0] - lx, b.y[0] - ly) > 1.5) jumps++; b.hp[0] = b.maxHp[0]; b.downed[0] = 0; const dx = b.x[k] - b.x[0], dy = b.y[k] - b.y[0], d = Math.hypot(dx, dy); if (d > 5) { b.x[0] += (dx / d) * Math.min(d - 5, 0.4); b.y[0] += (dy / d) * Math.min(d - 5, 0.4); } lx = b.x[0]; ly = b.y[0]; if (!b.downed[1]) up++; };
    put(w, b.x[k], b.y[k] - 5); lx = b.x[0]; ly = b.y[0]; b.hp[1] = 0; w.wilds!.idle.fill(0); run(w, 4); up = jumps = 0;
    until(w, T(60), () => phase(w) === OATH_PHASE.graves, at); run(w, T(25), at); expect([jumps, up]).toEqual([0, 0]); expect(Math.hypot(b.x[k] - site.graves.x, b.y[k] - site.graves.y)).toBeLessThan(8);
    b.hp[k] = 1; expect(until(w, T(8.2), () => phase(w) === OATH_PHASE.ended && oathNow(w)!.stage > 0) / 60).toBeLessThan(6);
    for (const i of oathNow(w)!.allies) expect(Math.hypot(b.x[i] - b.x[k], b.y[i] - b.y[k])).toBeLessThan(5.6);
  }, 20000);
  it('once he is dead they come round him, never through him or each other, and stand behind Yrsa', () => {
    const w = hammering(), b = w.bodies, now = oathNow(w)!, k = now.king, [yrsa, ...knights] = now.allies;
    b.hp[k] = 1; const n = until(w, T(8), () => moment(w)?.name === 'dismissed'); expect(n / 60).toBeLessThan(5);
    expect(b.y[yrsa]).toBeLessThan(b.y[k] - 2.5);
    expect(knights.length).toBe(2); for (const i of knights) { expect(b.y[i]).toBeLessThan(b.y[yrsa] + 0.2); expect(Math.hypot(b.x[i] - b.x[yrsa], b.y[i] - b.y[yrsa])).toBeGreaterThan(2); }
    expect(Math.sign(b.x[knights[0]] - b.x[yrsa])).not.toBe(Math.sign(b.x[knights[1]] - b.x[yrsa]));
  });
  it('left alone, or with everybody down, he goes to the small barrows, his wounds stay, and nobody comes round beside him', () => {
    const w = hammering(), b = w.bodies, k = oathNow(w)!.king; b.hp[k] -= 30; run(w, 1); const hp = oathNow(w)!.hp;
    run(w, T(OATH.away) + 5, () => put(w, -18, 40)); expect(phase(w)).toBe(OATH_PHASE.goes); expect(oathNow(w)!.hp).toBe(hp);
    until(w, T(60), () => phase(w) === OATH_PHASE.graves, () => put(w, -18, 40)); run(w, T(60), () => put(w, -18, 40)); expect(phase(w)).toBe(OATH_PHASE.graves); expect(oathNow(w)!.hp).toBe(hp);
    put(w, b.x[k] - 2.2, b.y[k]); b.hp[0] = 0; run(w, 4); w.wilds!.falls[0] = 2; w.wilds!.out[0] = 1; until(w, T(6), () => !b.downed[0]); expect(Math.hypot(b.x[0] - b.x[k], b.y[0] - b.y[k])).toBeGreaterThan(9);
  });
});

describe('the later rounds, played', () => {
  it.each([[1, 1], [2, 2], [4, 1]])('a party of %i wins both (seed %i)', (players, seed) => {
    for (const [from, to] of [['king-2', OATH_PHASE.tears], ['king-3', OATH_PHASE.ended]] as const) {
      const w = room(from, players, seed), p = party(); let n = 0;
      for (; n < T(200) && phase(w) !== to; n++) oathOnce(w, p);
      expect(phase(w), from).toBe(to); expect(n / 60, from).toBeGreaterThan(15); expect(n / 60, from).toBeLessThan(120);
    }
  }, 60000);
  it('never catches or loses anybody: random walks, blinks, walls and wounds go on through every phase', () => {
    const wrong: string[] = [];
    for (const seed of [1, 2, 3]) {
      const w = room(seed === 3 ? 'king-3' : 'king-2', 1 + seed, seed), b = w.bodies, { mid } = oathSite(w); let r = seed * 7919, last = 0, was = -1; const rnd = (): number => { r = (r * 16807) % 2147483647; return r / 2147483647; }, seen = new Set<number>();
      let ways = [0, 0, 0, 0].map(() => [0, 0]);
      for (let n = 0; n < T(100); n++) {
        if (n % 40 === 0) ways = ways.map(() => [Math.round(rnd() * 254 - 127), Math.round(rnd() * 254 - 127)]);
        step(w, ways.map(([x, y], s) => quantize({ ...NO_INPUT, moveX: x, moveY: y, aimX: 60, press0: (n + s * 9) % 55 === 0 ? 1 + Math.floor(rnd() * 8) : 0, buttons: (n + s * 9) % 55 > 3 && (n + s * 9) % 55 < 25 ? BTN.force : 0 })));
        const now = oathNow(w)!; seen.add(now.phase); if (now.phase !== was) { was = now.phase; last = n; }
        if (n % 90 === 0 && now.king >= 0 && !w.mode.unhurt!(w, now.king) && rnd() < 0.5) b.hp[now.king] -= 25;
        if (n % 200 === 0) { const x = mid.x + rnd() * 30 - 15, y = mid.y + rnd() * 26 - 13; wall(w, x - 1.2, y, x + 1.2, y); }
        if (n % 300 === 0 && marchNow(w)) for (const q of marchNow(w)!.blocks) if (q.drummer >= 0 && rnd() < 0.7) b.hp[q.drummer] = 0;
        for (let i = 0; i < b.kind.length; i++) if (b.kind[i] && !(Number.isFinite(b.x[i]) && Number.isFinite(b.y[i]))) wrong.push(`seed ${seed} tick ${n}: body ${i} is nowhere`);
        if (n - last > T(75)) { wrong.push(`seed ${seed}: phase ${was} for ${(n - last) / 60} s`); break; }
        if (wrong.length > 5) break;
      }
      if (seen.size < 3) wrong.push(`seed ${seed} saw only ${[...seen]}`);
    }
    expect(wrong).toEqual([]);
  }, 60000);
  it('is the same again from a snapshot, in either round', () => {
    for (const from of ['king-2', 'king-3']) {
      const w = room(from, 2, 5), p = party();
      for (const at of [T(3), T(9), T(16)]) {
        while (w.clock[0] < at) oathOnce(w, p);
        const back = snapshot(w), inputs = Array.from({ length: 120 }, (_, n) => [0, 1].map((s) => quantize({ ...NO_INPUT, moveX: ((n * 7 + s * 50) % 200) - 100, moveY: ((n * 3) % 200) - 100, aimX: 60, aimY: -90, press0: n % 40 === 0 ? EL.fire : 0, buttons: n % 40 > 3 && n % 40 < 30 ? BTN.force : 0 })));
        const on = (): string => { for (const i of inputs) step(w, i); return String(hashWorld(w)); }, first = on();
        restore(w, back); expect(on(), from).toBe(first); restore(w, back);
      }
    }
  });
});

describe('what helps Yrsa helps her line against the door', () => {
  /** Blows of the door until her line breaks, a wizard behind her with these runes on her as soon as they are gone. */
  const lasts = (rune: number): number => {
    const w = room('king-3'), b = w.bodies, { mid } = oathSite(w); let n = 0;
    while (n++ < T(80) && phase(w) <= OATH_PHASE.door) {
      const i = oathNow(w)!.yrsa, on = phase(w) === OATH_PHASE.door, c = w.clock[0] % 30, loaded = w.seats.queueLen[0] > 0;
      if (on) put(w, b.x[i], b.y[i] + 6); else put(w, mid.x, mid.y - 6);
      for (let e = MAX_SEATS; e < b.kind.length; e++) if (b.kind[e] === KIND.enemy && b.arch[e] === ARCH.skeleton) b.hp[e] = 0;
      const wears = wardsOn(w, i).length + aurasOn(w, i).length > 0;
      step(w, [quantize({ ...NO_INPUT, aimX: (b.x[i] - b.x[0]) * 32, aimY: (b.y[i] - b.y[0]) * 32, press0: rune && on && !wears && !loaded && c === 0 ? rune : 0, buttons: on && loaded && c === 10 ? BTN.self : 0 }), NO_INPUT, NO_INPUT, NO_INPUT]);
    }
    expect(phase(w)).toBeGreaterThan(OATH_PHASE.door); return n;
  };
  it('a ward takes blows and Haste gives them back, and he gets through in the end all the same', () => {
    const bare = lasts(0), ward = lasts(EL.shield), haste = lasts(EL.sigil);
    expect(ward).toBeGreaterThan(bare + T(5)); expect(haste).toBeGreaterThan(bare + T(2));
  });
});

import { beforeAll, describe, expect, it } from 'vitest';
import { ARCH, BTN, CHALLENGES, EL, KIND, MAX_SEATS, NO_INPUT, N_EL, PLAYS, QUEUE_MAX, RIVAL, SHAPES, TEAM, challengeNow, createWorld, hashWorld, loadRoom, restore, rivalPlay, snapshot, step, wardsOn, type PlayerInput, type World } from '../src';
import { compile } from '../src/compile';
import { placeRadius } from '../src/effects';
import { LATEST } from '../src/rival-tiers';
import { concMax, isRival } from '../src/world';

const fight = (id: string, players = 1, seed = 7): World => createWorld(seed, players, { room: 'challenge', checkpoint: id });
const rivals = (w: World): number[] => Array.from({ length: MAX_SEATS }, (_, i) => i).filter((i) => isRival(w, i));
const still = (): PlayerInput[] => Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const runeTotal = (w: World, i: number): number => w.seats.runes.slice(i * N_EL, (i + 1) * N_EL).reduce((a, n) => a + n, 0);
/** You can't fall, and stand where you are: only his choices change. */
const spared = (w: World): void => { w.bodies.hp[0] = w.bodies.maxHp[0]; };
/** One spell of `el` after another, thrown at wizard `r`. */
function throwing(w: World, r: number, el: number, t: number): PlayerInput {
  const b = w.bodies, k = t % 100, aim = { aimX: Math.round((b.x[r] - b.x[0]) * 32), aimY: Math.round((b.y[r] - b.y[0]) * 32) };
  return { ...NO_INPUT, ...aim, press0: k === 5 ? el : 0, buttons: k > 8 && k < 75 ? BTN.force : 0 };
}
const wears = (w: World, r: number, el: number): boolean => wardsOn(w, r, 1).some((k) => w.seats.wardEls[k * N_EL + el - 1] > 0);

beforeAll(async () => { await loadRoom('challenge'); });

describe('enemy wizards', () => {
  it('are in every fight that names one, each in a seat nobody plays, and the fight is won when they fall', () => {
    for (const f of CHALLENGES.filter((q) => q.groups.some((g) => g.who.some(([who]) => who === 'apprentice' || who === 'wizard' || who === 'master wizard')))) {
      const w = fight(f.id), them = rivals(w);
      expect(them.length, f.id).toBeGreaterThan(0);
      for (const i of them) { expect(w.seats.active[i]).toBe(0); expect(w.bodies.team[i]).toBe(TEAM.enemies); }
      for (let i = 1; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) w.bodies.hp[i] = 0;
      for (let t = 0; t < 240 && !challengeNow(w)!.over; t++) step(w, still());
      expect(challengeNow(w)!.over, f.id).toBe('won');
      expect(rivals(w)).toEqual([]);
    }
  });

  // design/2027-01-02-stronger-placed-spells
  it('place their spells as wide as ever in the trial that widens yours', () => {
    const w = fight('the-old-master'), [r] = rivals(w), fire = compile(['fire'], 'place'), before = placeRadius(w, r, fire);
    SHAPES.placeWide = 1.35;
    try { expect(placeRadius(w, r, fire)).toBe(before); expect(placeRadius(w, 0, fire)).toBeCloseTo(before * 1.35); } finally { SHAPES.placeWide = 1; }
  });

  it('have less of everything than you, and pay for what they cast', () => {
    const w = fight('the-old-master'), [r] = rivals(w), s = w.seats;
    expect(concMax(w, r)).toBeLessThan(concMax(w, 0));
    expect(Math.max(...RIVAL.map((q) => q.harm))).toBeLessThan(1);
    expect(Math.max(...RIVAL.map((q) => q.pace))).toBeLessThan(1);
    const full = runeTotal(w, r), cast = new Set<string>();
    let least = full, conc = s.conc[r];
    for (let t = 0; t < 60 * 40; t++) {
      step(w, [throwing(w, r, EL.fire, t)]); spared(w); w.bodies.hp[r] = w.bodies.maxHp[r];
      least = Math.min(least, runeTotal(w, r)); conc = Math.min(conc, s.conc[r]);
      for (let e = 0; e < N_EL; e++) expect(s.runes[r * N_EL + e]).toBeGreaterThanOrEqual(0);
      const p = rivalPlay(w, r);
      if (p && s.phase[r]) cast.add(`${p.by} ${p.els.join()}`);
    }
    expect(least).toBeLessThan(full - 1);
    expect(conc).toBeLessThan(concMax(w, r) - 10);
    expect(cast.size).toBeGreaterThanOrEqual(8);
  });

  it('ward against the element you use, and change it when you do', () => {
    const held: Record<string, number> = {};
    for (const seed of [3, 5, 8]) {
      const w = fight('a-duel', 1, seed), [r] = rivals(w);
      for (const [leg, el] of [EL.fire, EL.cold].entries()) for (let t = 0; t < 60 * 25; t++) {
        step(w, [throwing(w, r, el, t)]); spared(w); w.bodies.hp[r] = w.bodies.maxHp[r]; w.seats.runes.fill(1, 0, N_EL);
        if (t > 60 * 12) { held[`${leg} ${el}`] = (held[`${leg} ${el}`] ?? 0) + +wears(w, r, el); held[`${leg} any`] = (held[`${leg} any`] ?? 0) + 1; }
      }
    }
    expect(held[`0 ${EL.fire}`] / held['0 any']).toBeGreaterThan(0.6);
    expect(held[`1 ${EL.cold}`] / held['1 any']).toBeGreaterThan(0.45);
  });

  it('freeze nobody again within five seconds of their thaw, however wet and cold they are', () => {
    const gaps: number[] = [];
    let froze = 0;
    for (const seed of [3, 5, 8]) {
      const w = fight('two-apprentices', 1, seed), b = w.bodies;
      let was = 0, end = -Infinity;
      for (let t = 0; t < 60 * 60; t++) {
        step(w, still()); spared(w); b.burn[0] = 0;
        if (b.frozen[0] && !was) { froze++; gaps.push((t - end) / 60); }
        if (!b.frozen[0]) { if (was) end = t; b.wet[0] = 60; }
        was = b.frozen[0];
      }
    }
    expect(froze).toBeGreaterThan(5);
    expect(gaps.filter((s) => s < 4.9)).toEqual([]);
  });

  it('remember far enough back to see which way you go', () => {
    for (const q of RIVAL) expect(Math.ceil(q.late * 60) + 6).toBeLessThanOrEqual(LATEST - 2);
  });

  it('go on the same from a snapshot, and the same inputs give the same fight', () => {
    const w = fight('two-apprentices'), a = fight('two-apprentices'), at = (q: World, t: number): void => step(q, [throwing(q, MAX_SEATS - 1, EL.fire, t)]);
    for (let t = 0; t < 500; t++) { at(w, t); at(a, t); }
    expect(hashWorld(a)).toBe(hashWorld(w));
    const snap = snapshot(w);
    for (let t = 500; t < 800; t++) at(w, t);
    const then = hashWorld(w);
    restore(w, snap);
    for (let t = 500; t < 800; t++) at(w, t);
    expect(hashWorld(w)).toBe(then);
  });

  it('give their seat to a player who joins, and fight on from another as hurt as they were', () => {
    const w = fight('a-duel'), [r] = rivals(w), b = w.bodies;
    b.hp[r] = b.maxHp[r] / 2;
    const ins = still(); ins[r] = { ...NO_INPUT, buttons: BTN.join };
    step(w, ins);
    expect(w.seats.active[r]).toBe(1);
    expect(b.kind[r]).toBe(KIND.wizard);
    expect(b.team[r]).toBe(TEAM.players);
    const [now] = rivals(w);
    expect(now).not.toBe(r);
    expect(b.hp[now] / b.maxHp[now]).toBeCloseTo(0.5, 1);
    expect(challengeNow(w)!.over).toBeFalsy();
  });

  it('keep what they had left when they move, and leave a stand-in when every seat is taken', () => {
    const priests = (w: World): number[] => Array.from(w.bodies.kind, (_, i) => i).filter((i) => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.cultPriest);
    expect(priests(fight('a-duel', MAX_SEATS)).length).toBe(1);
    const w = fight('a-duel', 2), [r] = rivals(w), s = w.seats;
    w.rivals!.mends[r] = 0; s.conc[r] = 30; s.runes.fill(0, r * N_EL, (r + 1) * N_EL);
    const join = (i: number): void => { const ins = still(); ins[i] = { ...NO_INPUT, buttons: BTN.join }; step(w, ins); };
    join(r);
    const [now] = rivals(w);
    expect(w.rivals!.mends[now]).toBe(0); expect(s.conc[now]).toBeLessThan(35); expect(runeTotal(w, now)).toBeLessThan(1);
    w.bodies.hp[now] = w.bodies.maxHp[now] / 2;
    join(now);
    expect(rivals(w)).toEqual([]);
    const [p] = priests(w);
    expect(w.bodies.hp[p] / w.bodies.maxHp[p]).toBeCloseTo(0.5, 1);
    for (let t = 0; t < 120; t++) step(w, still());
    expect(challengeNow(w)!.over).toBeFalsy();
  });

  it('cast only spells a player can, with runes they may hold', () => {
    for (const p of PLAYS) { expect(p.els.length).toBeLessThanOrEqual(QUEUE_MAX); expect(p.els.every((e) => e >= 1 && e <= N_EL)).toBe(true); }
  });
});

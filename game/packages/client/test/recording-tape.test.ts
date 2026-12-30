import { beforeAll, describe, expect, it } from 'vitest';
import { MAX_SEATS, NO_INPUT, botInput, createWorld, hashWorld, loadRoom, newBotMemory, step } from '@wizard-sim/sim';
import { MatchLog, plainInput, type LegFile } from '../src/match-log';
import { cutLeg } from '../src/match-replay';
import { RUN_UP, Tape } from '../src/recording/tape';

const TICKS = 600;
let leg: LegFile;
/** The match's own world at each tick. */
const was: number[] = [];

beforeAll(async () => {
  await loadRoom('sanctum');
  const w = createWorld(7, 1, { room: 'sanctum' }), log = new MatchLog(w, () => ({ room: 'sanctum', players: 1, runes: false })), bot = newBotMemory();
  for (let t = 0; t < TICKS; t++) {
    was.push(hashWorld(w));
    const inputs = Array.from({ length: MAX_SEATS }, (_, p) => plainInput(p ? NO_INPUT : botInput(w, 0, bot)));
    log.beforeStep(inputs, false); step(w, inputs); log.afterStep(false);
  }
  was.push(hashWorld(w));
  leg = JSON.parse(JSON.stringify(await log.file())).legs[0];
});

describe('a recording', () => {
  it('stands at its start once loaded, having found every hash', async () => {
    const tape = await Tape.load(leg);
    expect(tape.wrong).toEqual([]);
    expect(tape.compared).toBe(10);
    expect([tape.tick, tape.end]).toEqual([0, TICKS]);
    expect(hashWorld(tape.world)).toBe(was[0]);
  });

  it('goes to any moment, forth and back, and is the match there', async () => {
    const tape = await Tape.load(leg), off: number[] = [];
    for (const to of [431, 60, 599, 7, 0, 250, 249, TICKS]) {
      tape.rewindFor(to);
      if (tape.tick > Math.max(0, to - RUN_UP)) off.push(to);
      while (tape.tick < to) tape.step();
      if (hashWorld(tape.world) !== was[to]) off.push(to);
    }
    expect(off).toEqual([]);
    expect(tape.over).toBe(true);
  });

  it('marks the spells in order', async () => {
    const { marks } = await Tape.load(leg), casts = marks.filter((m) => m.kind === 'cast');
    expect(casts.length).toBeGreaterThan(0);
    expect(casts.every((m) => m.text && m.el > 0)).toBe(true);
    expect(marks.map((m) => m.tick)).toEqual(marks.map((m) => m.tick).sort((a, b) => a - b));
  });

  it('follows either of two wizards, each with their own spells', async () => {
    const w = createWorld(7, 2, { room: 'sanctum' }), log = new MatchLog(w, () => ({ room: 'sanctum', players: 2, runes: false })), bots = [newBotMemory(), newBotMemory()], cast = [0, 0];
    for (let t = 0; t < TICKS; t++) {
      const inputs = Array.from({ length: MAX_SEATS }, (_, p) => plainInput(p > 1 ? NO_INPUT : botInput(w, p, bots[p])));
      log.beforeStep(inputs, false); step(w, inputs); log.afterStep(false);
      for (const e of w.events) if (e.kind === 'cast' && e.text) cast[e.who]++;
    }
    const tape = await Tape.load(JSON.parse(JSON.stringify(await log.file())).legs[0]);
    expect(tape.players).toEqual([0, 1]);
    expect(cast.every((n) => n > 0)).toBe(true);
    expect([0, 1].map((seat) => { tape.seat = seat; return tape.marks.filter((m) => m.kind === 'cast').length; })).toEqual(cast);
  });

  it('is the match past a cheat, also when it is played on through it', async () => {
    const w = createWorld(7, 1, { room: 'sanctum' }), log = new MatchLog(w, () => ({ room: 'sanctum', players: 1, runes: false })), hashes: number[] = [];
    for (let t = 0; t < 240; t++) {
      if (t === 100) w.bodies.hp[0] = 7;
      hashes.push(hashWorld(w));
      const inputs = Array.from({ length: MAX_SEATS }, () => plainInput(NO_INPUT));
      log.beforeStep(inputs, t === 100); step(w, inputs); log.afterStep(t === 100);
    }
    const tape = await Tape.load(JSON.parse(JSON.stringify(await log.file())).legs[0]);
    expect(tape.wrong).toEqual([]);
    while (tape.tick < 200) tape.step();
    expect(hashWorld(tape.world)).toBe(hashes[200]);
  });

  it('is one fight cut out of the match, which starts and ends as it stood there', async () => {
    const part = JSON.parse(JSON.stringify(await cutLeg(leg, 130, 430))) as LegFile, tape = await Tape.load(part);
    expect([tape.wrong, tape.compared, tape.tick, tape.end, hashWorld(tape.world)]).toEqual([[], 5, 130, 430, was[130]]);
    while (!tape.over) tape.step();
    expect(hashWorld(tape.world)).toBe(was[430]);
    await expect(cutLeg(leg, 130, TICKS + 1)).rejects.toThrow(/has ticks 0 to 600/);
    await expect(cutLeg(leg, 130, 170)).resolves.toMatchObject({ first: 130, ticks: 40 });
    await expect(cutLeg({ ...leg, hashes: [] }, 130, 430)).rejects.toThrow(/can't be checked/);
    // (also just past its end, up to the next hash)
    await expect(cutLeg({ ...leg, hashes: leg.hashes.map(([t, h]) => [t, t === 480 ? h + 1 : h]) }, 130, 430)).rejects.toThrow(/differently here from tick 480/);
    await expect(cutLeg({ ...leg, hashes: leg.hashes.map(([t, h]) => [t, t === 240 ? h + 1 : h]) }, 130, 430)).rejects.toThrow(/differently here from tick 240/);
  });

  it('says where it parts from the match', async () => {
    const tape = await Tape.load({ ...leg, hashes: leg.hashes.map(([t, h]) => [t, t === 300 ? h + 1 : h]) });
    expect(tape.wrong).toEqual([300]);
  });
});

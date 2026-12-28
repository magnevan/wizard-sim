import { beforeAll, describe, expect, it } from 'vitest';
import { FOE_STAGE, KIND, MAX_SEATS, NO_INPUT, createWorld, loadRoom, startFoes, step, type World } from '@wizard-sim/sim';
import { Judge } from '../src/judge';
import { MatchLog } from '../src/match-log';
import { makeReport, reportText } from '../src/report-send';

const still = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
/** Steps until a question is up, at most `secs`. */
const until = (w: World, j: Judge, secs: number): string | null => { for (let t = 0; t < secs * 60 && !j.ask; t++) { step(w, still); j.step(w); } return j.ask; };
const beat = (w: World): void => { for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) w.bodies.hp[i] = 0; };

beforeAll(async () => { await loadRoom('foes'); });

describe('the two questions about a pack', () => {
  it('asks at the start and once it is beaten, and tells what the fight cost', () => {
    const w = createWorld(7, 1, { room: 'foes', checkpoint: 'ahead' }), j = new Judge();
    expect(until(w, j, 1)).toBe('looks');
    expect(j.answer(4)).toBeNull();
    expect(until(w, j, 0.3)).toBeNull();
    w.bodies.hp[0] -= 30; step(w, still); j.step(w);
    beat(w);
    expect(until(w, j, 2)).toBe('was');
    const told = j.answer(2)!;
    expect(told).toMatchObject({ pack: 'Ten enemies, all from one side', looked: 4, was: 2 });
    expect(told.lost).toBeGreaterThanOrEqual(30); expect(told.secs).toBeLessThan(5);
    // and the next pack begins with its own
    expect(until(w, j, 4)).toBe('looks');
  });

  it('counts what a fall cost, though the wizard is up again at once', () => {
    const w = createWorld(7, 1, { room: 'foes', checkpoint: 'bunch' }), j = new Judge();
    until(w, j, 1); j.answer(3);
    const had = w.bodies.hp[0]; w.bodies.hp[0] = -5; step(w, still); j.step(w);
    expect(w.bodies.hp[0]).toBeGreaterThan(50);
    beat(w); until(w, j, 2);
    const told = j.answer(5)!;
    expect(told.falls).toBe(1); expect(told.lost).toBeGreaterThanOrEqual(Math.floor(had));
  });

  it('drops the question when another world takes the place of this one', () => {
    const w = createWorld(7, 1, { room: 'foes', checkpoint: 'round' }), j = new Judge();
    until(w, j, 1); j.check(w); expect(j.ask).toBe('looks');
    j.check(createWorld(7, 1, { room: 'foes', checkpoint: 'round' })); expect(j.ask).toBeNull();
  });

  it('goes in a report as a line anyone can read', async () => {
    const w = createWorld(7, 1, { room: 'foes', checkpoint: 'round' }), log = new MatchLog(w, () => ({ room: 'foes', players: 1, runes: false }));
    log.beforeStep(still, false); step(w, still); log.afterStep(false);
    log.note('judged', { pack: 'The same ten, all round you', looked: 4, was: 2, secs: 31, lost: 40, falls: 1 });
    const text = reportText(makeReport('', 'R-1-test', { where: { name: 'New enemies', id: 'foes' }, rows: [], machine: [] }, await log.file()));
    expect(text).toContain('Pack "The same ten, all round you" looked 4 of 5, was 2 of 5 (31 s, 40 health lost, 1 fall)');
  });

  it('leaves a skipped pack alone until the next one', () => {
    const w = createWorld(7, 1, { room: 'foes', checkpoint: 'bunch' }), j = new Judge();
    until(w, j, 1); expect(j.answer(0)).toBeNull();
    beat(w);
    for (let t = 0; t < 150; t++) { step(w, still); j.step(w); expect(j.ask).toBeNull(); }
    expect(until(w, j, 2)).toBe('looks');
    expect(w.enc.state[1]).toBe(FOE_STAGE.apart);
  });

  it('asks nothing outside the packs, and again when the same pack is started over', () => {
    const w = createWorld(7, 1, { room: 'foes' }), j = new Judge();
    expect(until(w, j, 3)).toBeNull();
    startFoes(w, FOE_STAGE.round); expect(until(w, j, 1)).toBe('looks'); j.answer(3);
    w.clock[0] = 0; startFoes(w, FOE_STAGE.round);
    expect(until(w, j, 1)).toBe('looks');
  });
});

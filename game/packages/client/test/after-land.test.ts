import { beforeEach, describe, expect, it } from 'vitest';
import { ARCH, BTN, NO_INPUT, createWorld, elementId, quantize, spawnEnemy, step, tickOf, type World } from '@wizard-sim/sim';
import { RunStats, type RunStatsData, type SeatStats } from '../src/run-stats';
import { asPast, awards, core, favorite, findings, guard, manyFoes, oneFoe, runView, type Run } from '../src/after-land-model';
import { RunKeeper } from '../src/run-keeper';
import { keepRun, pastRuns } from '../src/run-history';

/** A count of `n` wizards with nothing in it, to put things in. */
function blank(n: number, fill: (s: SeatStats, i: number) => void = () => undefined): RunStatsData {
  const w = createWorld(7, n, { dummies: false }), run = new RunStats();
  run.after(w);
  run.data.seats.forEach((s, i) => { if (s) { s.casts = 1; fill(s, i); } });
  return { ...run.data, ticks: 60 * 600, fightTicks: 60 * 300 };
}
const attack = (title: string, fought: number, over: Partial<SeatStats['spells'][string]> = {}): SeatStats['spells'][string] => ({ title, look: 8, shape: 'beam', casts: fought, runes: fought, fought, foughtRunes: fought, hurts: true, mixes: { '8': fought }, damage: fought * 10, kills: 0, heal: 0, held: 0, landed: 0, bodies: 0, bestKills: 0, ...over });
const view = (d: RunStatsData, names = ['Ada', 'Bo', 'Cy', 'Di']): Run => runView(d, (s) => names[s], (s) => s === 0);
const put = (s: SeatStats, ...l: SeatStats['spells'][string][]): void => { for (const x of l) s.spells[x.title] = x; };

describe('what the page after a land says', () => {
  it('names foes in a sentence', () => {
    expect([oneFoe('Archer'), oneFoe('Brute'), oneFoe('The troll'), oneFoe('King Sverre')]).toEqual(['an Archer', 'a Brute', 'the troll', 'King Sverre']);
    expect([manyFoes('Archer'), manyFoes('Brute with a rider'), manyFoes('Smoke wolf'), manyFoes('Highwayman'), manyFoes('The troll'), manyFoes('Bees')]).toEqual(['Archers', 'Brutes with a rider', 'Smoke wolves', 'Highwaymen', 'the troll', 'Bees']);
  });

  it('escapes a player\'s name wherever it stands', () => {
    const run = view(blank(2, (s, i) => { s.taken = i ? 900 : 100; s.takenBy = { [ARCH.brute]: s.taken }; s.falls = [1, 2, 3, 4].map((k) => ({ tick: k * 60, bare: -1, arch: ARCH.brute, amount: 50 })); put(s, attack('Fire beam', 20, { kills: 30, bestKills: 9 })); s.kills = 40; }), ['<img src=x>', '"><script>']);
    const said = JSON.stringify([findings(run, []), awards(run), run.seats.map((s) => [core(run, s, []), guard(run, s)])]);
    expect(said).not.toMatch(/<img|<script/);
    expect(said).toContain('&#60;');
  });

  it('gives awards only for a clear win, and one each before a second', () => {
    expect(awards(view(blank(1)))).toEqual([]);
    expect(awards(view(blank(2, (s, i) => { s.damage = i ? 1000 : 1100; })))).toEqual([]);
    const won = awards(view(blank(3, (s, i) => { s.damage = [5000, 100, 100][i]; s.crowd = [4000, 0, 0][i]; s.big = [2000, 0, 0][i]; s.keptOn = 0; s.kept = i ? {} : { ward: { amount: 900, blows: 9, best: 100, bestFrom: ARCH.brute } }; s.taken = [100, 100, 400][i]; s.revives = [0, 1, 0][i]; })));
    expect(won).toHaveLength(4);
    expect(new Set(won.map((a) => a.i))).toEqual(new Set([0, 1, 2]));
  });

  it('calls nothing unusual for somebody before there is something to compare with', () => {
    const now = view(blank(1, (s) => put(s, attack('Fire beam', 30)))), other = asPast(view(blank(1, (s) => put(s, attack('Rock', 30)))), 'a');
    expect(findings(now, []).map((f) => f.kind)).toEqual([]);
    expect(findings(now, [other]).map((f) => f.kind)).toEqual([]);
    expect(findings(now, [other, other]).map((f) => f.kind)).toEqual(['fresh']);
    expect(findings(now, [other, asPast(now, 'b')]).map((f) => f.kind)).toEqual([]);
  });

  it('weighs a favorite by how rare it is with others, and knows only attacks in fights', () => {
    const run = view(blank(2, (s, i) => put(s, attack('Frost spray', i ? 30 : 12), attack('Arcane burst', i ? 0 : 10), attack('Heal', 40, { hurts: false }), attack('Rock', 0, { casts: 50 }))));
    expect(favorite(run, run.seats[0], [])?.title).toBe('Arcane burst');
    expect(favorite(run, run.seats[1], [])?.title).toBe('Frost spray');
    expect(core(run, run.seats[0], []).find((c) => c.name === 'Favorite spell')?.small).toBe('10 casts in fights, Bo none');
    const alone = view(blank(1, (s) => put(s, attack('Heal', 40, { hurts: false }))));
    expect(favorite(alone, alone.seats[0], [])).toBeUndefined();
  });

  it('shares what was stopped between what stopped it, a friend\'s wards apart', () => {
    const run = view(blank(2, (s, i) => { if (i) { s.heldFor = [100, 0, 0, 0]; return; } s.taken = 300; s.keptOn = 200; s.heldFor = [100, 0, 0, 0]; s.kept = { ward: { amount: 60, blows: 6, best: 20, bestFrom: ARCH.caster }, stone: { amount: 40, blows: 1, best: 40, bestFrom: ARCH.brute } }; }));
    const g = guard(run, run.seats[0]);
    expect(g.share).toBe('40%');
    expect(g.parts.map((p) => [p.name, Math.round(p.amount)])).toEqual([['Plain ward', 60], ['Floating rocks', 40], ['Friends’ wards', 100]]);
    expect(g.tale.map((t) => t[1]).join()).toContain('from an Archer');
    expect(g.idle).toBe('No blow was stopped by a worn shield or walls.');
  });

  it('tells friends on one machine apart by name, and times from where the count began', () => {
    const both = (n: number): Run => runView(blank(2, (s, i) => put(s, attack('Fire beam', i ? n : 2))), (s) => ['Ada', 'Bo'][s], () => true);
    const past = [asPast(both(40), 'a'), asPast(both(40), 'b')];
    expect(findings(both(3), past).filter((f) => f.kind === 'fresh')).toEqual([]);
    const now = runView(blank(2, (s, i) => put(s, attack('Fire beam', i ? 2 : 40))), (s) => ['Ada', 'Bo'][s], () => true);
    expect(findings(now, past).find((f) => f.kind === 'fresh')?.text).toBe('Never more than two on the lands before.');
    const late = view({ ...blank(1, (s) => { s.bestSave = { amount: 50, hp: 20, how: 'ward', from: 0, tick: 7200 }; }), from: 3600 });
    expect(findings(late, []).find((f) => f.kind === 'saved')?.head).toContain('1:00');
  });

  it('has something to say of an empty count', () => {
    const run = view(blank(4));
    expect([findings(run, []), awards(run)]).toEqual([[], []]);
    for (const s of run.seats) { expect(core(run, s, []).map((c) => c.name)).toEqual(['Beaten', 'Falls']); expect(guard(run, s).share).toBe('0%'); }
  });
});

describe('the count of a land', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } } });
  });
  /** A world that counts as a land of the trip. */
  const land = (): World => createWorld(7, 1, { room: 'trip' });

  it('listens on the trip only, and keeps a land worth comparing with', () => {
    const keeper = new RunKeeper((s) => `wizard ${s}`, (s) => s === 0), hall = createWorld(7, 1, { dummies: false });
    keeper.begin(hall, false);
    expect(hall.tally).toBeUndefined();
    const w = land();
    keeper.begin(w, false);
    spawnEnemy(w, ARCH.brute, w.bodies.x[0] + 1.6, w.bodies.y[0]);
    for (let k = 0; k < 100 * 60; k++) { w.bodies.hp[0] = w.bodies.maxHp[0]; step(w, [quantize({ ...NO_INPUT, press0: k === 5 ? elementId('fire') : 0, buttons: k > 10 && k < 60 ? BTN.force : 0 })]); keeper.after(w, false); if (k === 300) expect(keeper.look()).toBeNull(); }
    const got = keeper.look()!;
    expect(got).toMatchObject({ land: 'trip', title: 'The land behind you' });
    expect(got.run.seats).toHaveLength(1);
    expect(got.run.seats[0]).toMatchObject({ who: 'wizard 0', me: true });
    expect(got.run.ticks).toBe(6000);
    expect(tickOf(w)).toBe(6000);
    keeper.close();
    expect(pastRuns()).toEqual([]); // (too short a land)
    expect(keeper.look()).toBeNull();
  });

  it('keeps the last twenty lands, and reads nothing that isn\'t one', () => {
    const run = asPast(view(blank(1, (s) => put(s, attack('Fire beam', 3)))), 'x');
    for (let k = 0; k < 25; k++) keepRun({ ...run, land: String(k) });
    expect(pastRuns().map((r) => r.land)).toEqual(Array.from({ length: 20 }, (_, k) => String(k + 5)));
    keepRun({ ...run, land: '24', ticks: run.ticks - 1 }); // (a second, shorter stretch on the same land)
    expect(pastRuns().filter((r) => r.land === '24')).toEqual([{ ...run, land: '24' }]);
    store.set('wizard-sim.lands-counted', JSON.stringify([run, null, { v: 1 }, { ...run, seats: [{ spells: { a: 'x' } }] }]));
    expect(pastRuns()).toEqual([run]);
    store.set('wizard-sim.lands-counted', '{');
    expect(pastRuns()).toEqual([]);
  });
});

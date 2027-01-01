/** The live game master and the game's own numbers: finding them, setting them, and whose they are afterwards. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_SEATS, NO_INPUT, applyOverrides, createWorld, findTunable, overrides, replaceWorld, resetTuning, step, type World } from '@wizard-sim/sim';
import type { GmBoard } from '../src/gm/wire';
import { changedText, changesText, knobsText, readKnob } from '../src/gm/knobs';
import { GmLink } from '../src/gm/link';
import { STORE_KEY, forgetLent, lend, loadSaved, ownTuning, replaceTuning, saveTuning } from '../src/tune-io';
import { TuningSaid } from '../src/net/tuning-said';
import { usesOf } from '../src/tune/now';

vi.mock('../src/panel-bar', () => ({ PanelButton: class { el = { style: {} }; onToggle = (): void => {}; } }));
vi.mock('../src/gm/panel', () => ({ GmPanel: class { isOpen = false; toggle(): void {} show(_: GmBoard): void {} } }));

const trip = (): World => createWorld(3, 1, { room: 'trip', dummies: false });
afterEach(() => { resetTuning(); forgetLent(); });

/** A link in a world, what it sent and told; `online`: a change waits until `land` is called. */
function link(w: World, mine = true, online = false) {
  const sent: [string, Record<string, unknown>][] = [], told: string[] = [];
  let next: Record<string, number> | null = null, n = 0;
  const l = new GmLink({
    world: w, seat: () => 0, alone: () => true, playing: () => true, fights: { watching: () => false, turn: () => {} }, cheat: () => {}, note: () => {}, tell: (t) => told.push(t),
    tuning: { now: () => next ?? overrides(), mine: () => mine, set: (m) => { if (online) next = m; else replaceTuning(m); } },
  }, (e, d) => sent.push([e, d as Record<string, unknown>]));
  const go = (ticks: number): void => { for (let t = 0; t < ticks; t++) { step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); l.step(); } };
  const ask = (what: 'look' | 'move' | 'knobs', words = '', late = 4000): void => l.ask({ n: ++n, id: `m${n}`, what, words: words.split(' ').filter(Boolean), why: 'because', until: Date.now() + late });
  return { go, ask, told, land: () => { replaceTuning(next!); next = null; }, answers: () => sent.filter(([e]) => e === 'gm:answer').map(([, d]) => d), news: () => sent.filter(([e]) => e === 'gm:news').flatMap(([, d]) => (d.news as { text: string }[]).map((x) => x.text)) };
}

describe('a game master\'s move and the page', () => {
  it('is not made once whoever asked has been told that nobody answered, and says so', () => {
    const w = trip(), l = link(w); l.go(2);
    l.ask('move', 'scale camp 2', -1);
    expect(l.answers().at(-1)).toMatchObject({ ok: false }); expect(l.answers().at(-1)!.text).toMatch(/too late/);
    l.ask('look', '', -1); expect(l.answers().at(-1)).toMatchObject({ ok: true });
  });

  it('is answered for when they come to another land before it was made', () => {
    const w = trip(), l = link(w); l.go(5);
    l.ask('move', 'scale camp 2'); expect(l.answers()).toHaveLength(0);
    replaceWorld(w, trip()); l.go(1);
    expect(l.answers()).toHaveLength(1); expect(l.answers()[0]).toMatchObject({ ok: false }); expect(l.answers()[0].text).toMatch(/another land/);
  });
});

describe('the game master and the game\'s numbers', () => {
  it('lists what is changed, and finds a number by what it is about', () => {
    const uses = usesOf(trip(), 0);
    expect(changedText(uses)).toMatch(/all the game's own/);
    applyOverrides({ 'runes.regen': 0.8 });
    expect(changedText(uses)).toMatch(/- runes\.regen 0\.8 \(usually 0\.6, .*set by the players\): Runes regained/);
    expect(knobsText([], uses)).toMatch(/Changed:\n- runes\.regen 0\.8[^]*Groups .*Enemy: /);
    expect(knobsText(['brute', 'speed'], uses).split('\n')[0]).toMatch(/^- enemy\.brute\.speed /);
    expect(knobsText(['runes.regen'], uses)).toMatch(/Works with:\n- /);
    expect(knobsText(['zzz'], uses)).toMatch(/No knob is about/);
    expect(knobsText(['damage'], uses).split('\n').length).toBeLessThan(30);
  });

  it('reads a value, and says what is wrong with one', () => {
    const uses = usesOf(trip(), 0);
    expect(readKnob(['runes.regen', '0.8'], {}, uses)).toEqual({ id: 'runes.regen', value: 0.8, says: 'Runes, regen: 0.6 to 0.8' });
    expect(readKnob(['runes.regen', 'usual'], { 'runes.regen': 0.8 }, uses)).toMatchObject({ value: 0.6 });
    for (const [words, no] of [['runes.luck 1', /No knob/], ['runes.regen', /to/], ['runes.regen -1', /to/], ['runes.regen 1e9', /to/], ['runes.regen 99', /to/], ['runes.regen 0.6', /already/], ['runes.regen back', /not changed/], ['campaign.regen 0.8', /does nothing here/]] as const) expect(readKnob(words.split(' '), {}, uses), words).toMatch(no);
  });

  it('sets one at once offline, tells the players, and gives back what they had after the trip', () => {
    const w = trip(), g = link(w);
    applyOverrides({ 'runes.regen': 0.8, 'body.walkSpeed': 6 });
    g.go(1);
    expect(g.news().join()).toMatch(/not the game's own: .*regen: 0\.6 to 0\.8/);
    g.ask('move', 'set runes.regen 0.3');
    expect(g.answers().at(-1)).toMatchObject({ ok: true, met: true, says: 'Runes, regen: 0.8 to 0.3' });
    expect(findTunable('runes.regen')!.get()).toBe(0.3); expect(g.told).toHaveLength(1);
    g.ask('look'); expect(g.answers().at(-1)!.text).toMatch(/runes\.regen 0\.3 \(.*set by you, they had 0\.8/);
    const n = g.news().length; g.go(200); expect(g.news().slice(n).join()).not.toMatch(/Values/);
    replaceWorld(w, createWorld(1, 1, { room: 'practice', dummies: false })); g.go(1);
    expect(overrides()).toEqual({ 'runes.regen': 0.8, 'body.walkSpeed': 6 });
  });

  it('tells of what a player turns once it has settled', () => {
    const g = link(trip()); g.go(5);
    for (const v of [0.8, 0.7, 0.4]) { applyOverrides({ 'runes.regen': v }); g.go(20); }
    expect(g.news().join()).not.toMatch(/regen/);
    g.go(150);
    expect(g.news().filter((x) => /regen/.test(x))).toEqual(['Values changed (Tune panel): Runes, regen: 0.6 to 0.4']);
  });

  it('in a match waits for the tick it lands on, and only the host\'s page can', () => {
    const g = link(trip(), true, true); g.go(5); g.ask('move', 'set runes.regen 0.3'); g.go(20);
    expect(g.answers()).toHaveLength(0);
    g.ask('move', 'set runes.regen 0.4'); expect(g.answers().at(-1)!.text).toMatch(/on its way/);
    g.land(); g.go(1);
    expect(g.answers().at(-1)).toMatchObject({ ok: true, met: true });
    const f = link(trip(), false); f.go(1); f.ask('move', 'set runes.regen 0.4');
    expect(f.answers().at(-1)).toMatchObject({ ok: false }); expect(f.answers().at(-1)!.text).toMatch(/hosts the match/);
  });

  it('is never saved as the player\'s own, unless they turn it themselves', () => {
    const kept = new Map<string, string>(), store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); }, removeItem: (k: string) => { kept.delete(k); } };
    const saved = (): unknown => { saveTuning(store); return JSON.parse(kept.get(STORE_KEY) ?? '{}'); };
    const set = (id: string, v: number): void => { lend(id, findTunable(id)!.get(), v); applyOverrides({ [id]: v }); };
    applyOverrides({ 'runes.regen': 0.8 });
    set('runes.regen', 0.3); set('body.walkSpeed', 7); set('runes.regen', 0.2);
    expect(saved()).toEqual({ 'runes.regen': 0.8 });
    applyOverrides({ 'runes.regen': 0.4 });
    expect(saved()).toEqual({ 'runes.regen': 0.4 });
    set('runes.regen', 0.5);
    expect(ownTuning()).toEqual({ 'runes.regen': 0.4 });
    loadSaved(store); expect(overrides()).toEqual({ 'runes.regen': 0.4 });
  });

  it('keeps what was lent through a dropped connection: the rejoin puts the match\'s values back', () => {
    lend('runes.regen', 0.6, 0.3); loadSaved({ getItem: () => null, setItem: () => {}, removeItem: () => {} });
    expect(ownTuning()).toEqual({});
    applyOverrides({ 'runes.regen': 0.3 });
    expect(changedText(usesOf(trip(), 0))).toMatch(/set by you, they had 0\.6/);
    expect(ownTuning()).toEqual({});
  });

  it('tells a friend once a change has stood, from what they were last told, and in the next room too', () => {
    vi.useFakeTimers();
    let first: Record<string, number> | null = {}, now: Record<string, number> = {};
    const heard: [object, object][] = [], said = new TuningSaid(() => first, () => now, (from, to) => heard.push([from, to]));
    const to = (m: Record<string, number>, ms = 100): void => { now = m; said.changed(); vi.advanceTimersByTime(ms); };
    to({}, 2000); expect(heard).toEqual([]);
    to({ a: 0.7 }); to({ a: 0.8 }); to({}); to({ a: 0.4 }, 2000);
    expect(heard).toEqual([[{}, { a: 0.4 }]]);
    first = { a: 0.4 }; to({ a: 0.4 }, 2000); to({ a: 0.4, b: 1 }, 2000);
    expect(heard.slice(1)).toEqual([[{ a: 0.4 }, { a: 0.4, b: 1 }]]);
    first = null; to({}, 2000); expect(heard).toHaveLength(2);
    vi.useRealTimers();
  });

  it('says what changed between two tunings', () => {
    expect(changesText({}, {})).toBeNull();
    expect(changesText({ 'runes.regen': 0.8 }, { 'body.walkSpeed': 6 })).toMatch(/regen: 0\.8 to 0\.6.*; .*0?.* to 6|to 6; .*regen/);
  });
});

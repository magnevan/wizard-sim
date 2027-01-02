/** A trial's rules with friends: whoever leads picks them, every page runs them, also one that comes later or comes back, and the match's own tuning comes back outside the fights. */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { BTN, CHALLENGES, NO_INPUT, challengeNow, checkpointOf, createWorld, findTunable, inLobby, loadRoom, overrides, quantize, readMade, resetTuning, sayGear, loadoutOf, packGear, EL, SAY_SWAP, type Challenge, type PlayerInput, type World } from '@wizard-sim/sim';
import { subscribe, type Bus } from '../src/net/bus';
import type { NetPlay } from '../src/net/netplay';
import { TODAY, TRIALS, dropTrial, playBy, rulesIn, trialNamed, type Trial } from '../src/trial-rules';

const el = () => ({ style: {} as Record<string, string>, dataset: {} as Record<string, string>, innerHTML: '', addEventListener: () => {}, id: '' });
vi.stubGlobal('document', { createElement: el, body: { appendChild: () => {} } });
vi.stubGlobal('window', { setInterval: () => 0, addEventListener: () => {} });

const NEW = trialNamed('new-combat-casters')!, HOLDS = trialNamed('holds-new-combat')!;
/** ms an input is under way, so that the pages have to guess and take it back. */
const LAG = 90;
type Page = { net: NetPlay; w: World; /** The tuning in force as this page last stepped: one process holds them all. */ on: Record<string, number> };

async function match(room = 'lobby', tuning: Record<string, number> = {}) {
  const { NetPlay } = await import('../src/net/netplay'), pages: { self: string; handlers: Map<string, ((d: unknown, f: string) => void)[]> }[] = [];
  const bus = (self: string): Bus => {
    const me = { self, handlers: new Map<string, ((d: unknown, f: string) => void)[]>() };
    pages.push(me);
    return {
      kind: 'broadcast', self,
      emit: (topic, data) => {
        const text = JSON.stringify(data, (_k, v: unknown) => (v === Infinity ? 1e308 : v)), say = (): void => { for (const p of pages) if (p !== me) for (const fn of p.handlers.get(topic) ?? []) fn(JSON.parse(text, (_k, v: unknown) => (v === 1e308 ? Infinity : v)), self); };
        if (topic === 'ls') setTimeout(say, LAG); else say();
      },
      on: (topic, fn) => subscribe(me.handlers, topic, fn),
    };
  };
  const page = (id: string): Page => {
    const w = createWorld(1, 1, { room: room as 'lobby' }), p: Page = { w, net: null!, on: {} };
    p.net = new NetPlay(bus(id), w, room, () => { const s = p.net.session!; s.hooks = { before: () => { p.net.beforeTick(w.clock[0]); p.on = overrides(); } }; });
    return p;
  };
  const a = page('aaaa'), b = page('bbbb');
  a.net.host(); vi.advanceTimersByTime(1600);
  b.net.join([...(b.net as unknown as { open: Map<string, unknown> }).open.keys()][0]);
  resetTuning(); for (const [id, v] of Object.entries(tuning)) findTunable(id)!.set(v);
  a.net.start(); vi.advanceTimersByTime(1500);
  let now = 0;
  const frames = (ps: Page[], n: number, does: (p: Page, f: number) => PlayerInput = () => NO_INPUT): void => {
    for (let f = 0; f < n; f++) {
      now += 17;
      for (const p of ps) {
        const s = p.net.session;
        // (one process: each page's tuning is put back before it goes on)
        (p.net as unknown as { tuneOn: number }).tuneOn = -1;
        p.net.pump(now);
        if (!s || p.net.session !== s) continue;
        for (let r = 1 + Math.max(0, Math.min(6, s.lag - 2)); r > 0; r--) { while (s.nextScheduled <= p.w.clock[0] + s.delay) s.pushLocal(quantize(does(p, f))); s.advance(1); }
      }
      vi.advanceTimersByTime(17);
    }
  };
  return { a, b, page, frames };
}
/** The leader goes on to a fight or the hall, by these rules if any are picked. */
const goOn = (p: Page, to: string, t?: Trial): void => { if (t) p.net.pickRules(t); p.net.switchRoom(to === 'lobby' || to === 'practice' ? to : 'challenge', to === 'lobby' || to === 'practice' ? undefined : to); };
const CROWD = checkpointOf(CHALLENGES.find((f) => f.step?.n === 3)!);
/** A fight of the game master's. */
const MADE = readMade({ id: 'pair', name: 'The pair', place: 'verge', groups: [{ who: [['goblin', -2, -12], ['goblin', 2, -12], ['brute', 0, -14]] }], guess: { looks: 2, hard: 2, fun: 3, choice: 'Near or far.', why: 'To see.' } }) as Challenge;
/** Both walk about, strike and cast, each otherwise. */
const fights = (p: Page, f: number): PlayerInput => { const k = f + 37 * p.net.seat; return { ...NO_INPUT, moveX: k % 200 < 100 ? 90 : -90, moveY: k % 130 < 65 ? -80 : 60, buttons: k % 50 < 6 ? BTN.force : k % 50 < 12 ? BTN.cast : 0, press0: k % 23 === 0 ? 1 + (k % 8) : 0, aimX: k % 90 < 45 ? 64 : -40, aimY: -50 }; };
const apart = (...ps: Page[]) => ps.flatMap((p) => p.net.session!.desyncs);

beforeAll(async () => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] }); await loadRoom('challenge'); await loadRoom('lobby'); await loadRoom('practice'); });
afterEach(() => { dropTrial(); resetTuning(); });

describe('a trial\'s rules in a match', () => {
  it('are on for everybody from the next room on, and stay until others are picked', async () => {
    const { a, b, frames } = await match('lobby', { 'casting.concMax': 90 });
    frames([a, b], 20); expect([a.on, b.on]).toEqual([{ 'casting.concMax': 90 }, { 'casting.concMax': 90 }]);
    goOn(a, 'lobby', HOLDS); frames([a, b], 60);
    expect([a, b].map((p) => [inLobby(p.w), rulesIn(p.on)?.id, p.on['casting.concMax']])).toEqual([[true, HOLDS.id, 90], [true, HOLDS.id, 90]]);
    // (the sword and the shield are in both pairs of hands)
    for (const p of [a, b]) expect([...p.w.seats.weapon.slice(0, 2)].every((x) => x > 0)).toBe(true);
    goOn(a, CROWD); frames([a, b], 400, fights);
    expect([a, b].map((p) => [challengeNow(p.w)?.fight.id, rulesIn(p.on)?.id])).toEqual([a, b].map(() => [CHALLENGES.find((f) => f.step?.n === 3)!.id, HOLDS.id]));
    goOn(a, CROWD, TODAY); frames([a, b], 60);
    expect([a, b].map((p) => p.on)).toEqual([{ 'casting.concMax': 90 }, { 'casting.concMax': 90 }]);
    expect(apart(a, b)).toEqual([]);
  });

  it('change nothing where none are picked, also if the host had a trial on alone', async () => {
    const { a, b, frames } = await match('lobby', { 'hunt.round': 1 });
    goOn(a, CROWD); frames([a, b], 40); expect([a.on, b.on]).toEqual([{ 'hunt.round': 1 }, { 'hunt.round': 1 }]);
    a.net.leave(); b.net.leave(); resetTuning(); playBy(NEW);
    a.net.host(); vi.advanceTimersByTime(1600); a.net.start(); frames([a], 20); expect(a.on).toEqual({});
  });

  it('go off outside the fights, with what the host turned meanwhile kept', async () => {
    const { a, b, frames } = await match('lobby', { 'hunt.round': 1, 'casting.concMax': 90 });
    goOn(a, CROWD, NEW); frames([a, b], 40);
    a.net.proposeTuning({ ...a.net.tuning, 'body.walkSpeed': 6, 'hunt.block': 8 }); frames([a, b], 80);
    expect([b.on['body.walkSpeed'], b.on['hunt.block'], b.on['hunt.ring'], rulesIn(b.on)]).toEqual([6, 8, 1, null]);
    a.net.proposeTuning({ ...a.net.tuning, 'hunt.ring': 3 }); frames([a, b], 80); a.net.proposeTuning({ ...a.net.tuning, 'hunt.ring': 1 }); frames([a, b], 80); // (and back)
    goOn(a, 'practice'); frames([a, b], 40);
    expect(b.on).toEqual({ 'hunt.round': 1, 'casting.concMax': 90, 'body.walkSpeed': 6, 'hunt.block': 8 }); expect(a.on).toEqual(b.on); expect(apart(a, b)).toEqual([]);
  });

  it('leave nothing behind once the host has reset everything', async () => {
    const { a, b, frames } = await match('lobby', { 'hunt.round': 1 });
    goOn(a, CROWD, NEW); frames([a, b], 40); a.net.proposeTuning({}); frames([a, b], 80); goOn(a, 'practice'); frames([a, b], 40);
    expect([a.on, b.on]).toEqual([{}, {}]);
  });

  it('are there for a friend who comes back in the middle of a fight, and for one who leads after the host has gone', async () => {
    const { a, b, page, frames } = await match();
    goOn(a, checkpointOf(MADE), HOLDS); frames([a, b], 200, fights);
    const { match: m } = a.net; b.net.leave(); frames([a], 200, fights);
    const c = page('cccc'); frames([a], 200, fights); c.net.join(m);
    await vi.waitFor(() => { frames([a], 5, fights); expect(c.net.state).toBe('playing'); }, { timeout: 5000 });
    frames([a, c], 400, fights); frames([a, c], 30);
    expect([c.net.seat, rulesIn(c.on)?.id, challengeNow(c.w)?.fight.id, ...apart(a, c)]).toEqual([1, HOLDS.id, 'gm-pair']);
    a.net.leave(); frames([c], 300, fights); expect(c.net.isHost).toBe(true);
    goOn(c, CROWD); frames([c], 40); expect(rulesIn(c.on)?.id).toBe(HOLDS.id);
    goOn(c, 'lobby', NEW); frames([c], 40); expect(rulesIn(c.on)?.id).toBe(NEW.id);
  });

  it('hand each page the weapons its own player chose, in step through swaps and into the fight', { timeout: 60000 }, async () => {
    const { a, b, frames } = await match(), CARRY = trialNamed('carried-new-combat')!;
    const chose = [{ arm: EL.cold, other: EL.lightning, off: 1 }, { arm: EL.arcane, other: EL.earth, off: 3 }], say = ([kind, n, word = 0]: readonly number[]): PlayerInput => ({ ...NO_INPUT, press0: kind, press1: n + 1, aimX: word });
    const plays = (p: Page, f: number): PlayerInput => (f === 30 ? say(sayGear(chose[p.net.seat])) : f > 120 && f % 90 === 40 + p.net.seat * 20 ? say(SAY_SWAP) : f < 60 ? NO_INPUT : fights(p, f));
    goOn(a, 'lobby', CARRY); frames([a, b], 200, plays);
    goOn(a, CROWD); frames([a, b], 500, plays); frames([a, b], 30);
    for (const p of [a, b]) expect([0, 1].map((i) => packGear(loadoutOf(p.w, i)))).toEqual(chose.map(packGear));
    expect(rulesIn(b.on)?.id).toBe(CARRY.id); expect(apart(a, b)).toEqual([]); expect(a.net.session!.replayed).toBeGreaterThan(0);
    expect([...a.w.seats.weapon.slice(0, 2)]).toEqual([...b.w.seats.weapon.slice(0, 2)]);
  });

  // (one of each kind: enemies and casters, gear in hand, a slower pace)
  it.each(TRIALS.filter((t) => [NEW.id, HOLDS.id, 'slower-all'].includes(t.id)).map((t) => [t.name, t] as const))('%s: two pages stay in step through a fight', { timeout: 60000 }, async (_name, t) => {
    const { a, b, frames } = await match();
    goOn(a, CROWD, t); frames([a, b], 400, fights); frames([a, b], 30);
    expect([a, b].map((p) => rulesIn(p.on)?.id)).toEqual([t.id, t.id]);
    expect(apart(a, b)).toEqual([]); expect(a.net.session!.replayed + b.net.session!.replayed).toBeGreaterThan(0);
  });
});

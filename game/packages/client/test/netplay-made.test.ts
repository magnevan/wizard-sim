/** The game master's fights with friends: the whole fight goes along to the hall's great door, into the match, and to somebody who comes back. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { CHALLENGES, KIND, MAX_SEATS, NO_INPUT, aimWord, challengeNow, checkpointOf, createWorld, fightBehind, fightFlaws, hashWorld, inLobby, loadRoom, quantize, readMade, stepAt, turnBook, type Challenge, type PlayerInput, type World } from '@wizard-sim/sim';
import { subscribe, type Bus } from '../src/net/bus';
import type { NetPlay } from '../src/net/netplay';
import type { RatingSaid } from '../src/net/peer-msg';

const el = () => ({ style: {} as Record<string, string>, dataset: {} as Record<string, string>, innerHTML: '', addEventListener: () => {}, id: '' });
vi.stubGlobal('document', { createElement: el, body: { appendChild: () => {} } });
vi.stubGlobal('window', { setInterval: () => 0, addEventListener: () => {} });

/** A fight with everything a made one can bring: rooms, a gate, a barred door, things, acts and a twist, and longer than a message's words may be. */
const CELLAR = readMade({
  id: 'bell-cellar', name: 'The bell cellar', place: 'verge', players: 2, dark: true, start: [-10, 0], sees: 5, twist: 'stone', rule: 'Ring the bell and the gate opens. The heart is worth 35 health.',
  rooms: [{ from: [-14, -5], to: [-4, 5], floor: 'stone' }, { from: [-4, -8], to: [12, 6], floor: 'tiles' }, { from: [12, -6], to: [24, 6] }],
  doors: [{ at: [-4, 0], bar: [-6, 0] }, { at: [12, 0], id: 'gate', shut: true }],
  things: [{ id: 'heart', label: '35 health', lies: 12, moves: 'floats', at: [[-8, 3]], parts: [{ shape: 'gem', size: [0.6, 0.8, 0.6], at: [0, 0.5, 0], color: '#ff4a6a', glows: true }] }, { id: 'bell', at: [[0, -4]], label: 'Ring', parts: [{ shape: 'cone', size: [1, 1, 1], color: '#c9a24a' }] }],
  acts: [{ when: { take: 'heart' }, does: [{ do: 'heal', health: 35 }] }, { when: { stand: 'bell', secs: 1 }, times: 1, does: [{ do: 'open', door: 'gate' }, { do: 'say', text: 'The gate goes up.' }] }, { when: { at: 1 }, does: [{ do: 'boon', kind: 'pace', by: 1.3, secs: 15, to: 'all' }] }],
  groups: [{ who: [['goblin', 2, -2], ['goblin', 4, 2], ['archer', 9, 0]] }, { left: 0, who: [['brute', 20, 0]] }], guess: { looks: 2, hard: 3, fun: 4, choice: 'The bell or the heart.', why: 'To see.' },
}) as Challenge;
const SMALL = readMade({ id: 'pair', name: 'The pair', place: 'verge', groups: [{ who: [['goblin', -2, -12], ['goblin', 2, -12]] }], guess: { looks: 2, hard: 2, fun: 3, choice: 'Near or far.', why: 'To see.' } }) as Challenge;

type Said = { topic: string; data: { t?: string }; from: string };
/** Pages that hear each other, but for what `lost` says is lost on the way. */
function table() {
  const pages: { self: string; handlers: Map<string, ((d: unknown, f: string) => void)[]> }[] = [], said: Said[] = [], on = { lost: (_m: Said): boolean => false };
  const bus = (self: string): Bus => {
    const me = { self, handlers: new Map<string, ((d: unknown, f: string) => void)[]>() };
    pages.push(me);
    return {
      kind: 'broadcast', self,
      emit: (topic, data) => { const m = { topic, data: data as Said['data'], from: self }; if (topic !== 'ls') said.push(m); if (!on.lost(m)) for (const p of pages) if (p !== me) for (const fn of p.handlers.get(topic) ?? []) fn(JSON.parse(JSON.stringify(data, (_k, v: unknown) => (v === Infinity ? 1e308 : v)), (_k, v: unknown) => (v === 1e308 ? Infinity : v)), self); },
      on: (topic, fn) => subscribe(me.handlers, topic, fn),
    };
  };
  return { bus, said, on };
}
type Page = { net: NetPlay; w: World; next: PlayerInput | null; way: number };

async function hall() {
  const { NetPlay } = await import('../src/net/netplay'), t = table();
  const page = (id: string): Page => { const w = createWorld(1, 1, { room: 'lobby' }); return { w, net: new NetPlay(t.bus(id), w, 'lobby', () => {}), next: null, way: 0 }; };
  const a = page('aaaa'), b = page('bbbb');
  a.net.host(); vi.advanceTimersByTime(1600);
  b.net.join([...(b.net as unknown as { open: Map<string, unknown> }).open.keys()][0]); a.net.start(); vi.advanceTimersByTime(1500);
  let now = 0;
  /** Frames of both pages; each plays `does` unless it has something to press. What main3d.ts does at a door, the host does here. */
  const frames = (pages: Page[], n: number, does: (p: Page) => PlayerInput = () => NO_INPUT, until = (): boolean => false): void => {
    for (let f = 0; f < n && !until(); f++) {
      now += 17;
      for (const p of pages) {
        p.net.pump(now);
        const s = p.net.session; if (!s) continue;
        for (let r = 1 + Math.max(0, Math.min(6, s.lag - 2)); r > 0 && p.net.session === s; r--) {
          while (s.nextScheduled <= p.w.clock[0] + s.delay) { s.pushLocal(quantize(p.next ?? does(p))); p.next = null; }
          s.advance(1);
          const to = p.net.isHost ? p.w.mode.leaveTo?.(p.w) : undefined;
          if (to) p.net.switchRoom(to.room, to.checkpoint);
        }
      }
      vi.advanceTimersByTime(17);
    }
  };
  return { ...t, a, b, page, frames };
}
const turn = (p: Page, f: Challenge): void => { p.w.made = f; p.net.sayMade(checkpointOf(f)); const [press0, say, word] = turnBook(f); p.next = { ...NO_INPUT, press0, press1: say + 1, ...aimWord(word) }; };
/** Round the book and onto the great door's step. */
const toDoor = (p: Page): PlayerInput => {
  if (!inLobby(p.w)) return NO_INPUT;
  const q = stepAt(p.w, 0), side = p.net.seat ? 4 : -4, way = [[side, -2], [side, -9], [q.x + side / 4, -12], [q.x + side / 4, q.y]], b = p.w.bodies, [x, y] = way[p.way], dx = x - b.x[p.net.seat], dy = y - b.y[p.net.seat], n = Math.hypot(dx, dy);
  if (n < 0.5) { if (p.way < 3) p.way++; return { ...NO_INPUT, aimX: 64 }; }
  return { ...NO_INPUT, moveX: Math.round((127 * dx) / n), moveY: Math.round((127 * dy) / n) };
};
const rating: RatingSaid = { id: 'gm-pair', at: '2027-01-01T00:00:00Z', looks: 2, hard: 4, fun: 5, words: 'We split up', knew: false, end: 'won', secs: 40, lost: 0.5, falls: 1, goes: 1 };

beforeAll(async () => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] }); await loadRoom('challenge'); await loadRoom('lobby'); });

describe('a made fight with a friend', () => {
  it('is a sound one', () => { expect(typeof CELLAR === 'string' ? CELLAR : fightFlaws(CELLAR, createWorld(1, 1, { room: 'challenge' }))).toEqual([]); expect(checkpointOf(CELLAR).length).toBeGreaterThan(1000); });

  it('stands behind the great door on both pages, and both walk into the same one, rooms and all', async () => {
    const { a, b, frames, on, said } = await hall(), told: string[] = [];
    b.net.onMade = (f) => told.push(f.id);
    // (the first times it is said are lost)
    let lose = 3; on.lost = (m) => m.data.t === 'made' && lose-- > 0;
    frames([a, b], 30); turn(a, CELLAR); frames([a, b], 20);
    expect([fightBehind(a.w, 0)?.id, fightBehind(b.w, 0)?.id, b.w.enc.state[1]]).toEqual(['gm-bell-cellar', undefined, a.w.enc.state[1]]);
    frames([a, b], 200); expect(fightBehind(b.w, 0)).toEqual(CELLAR); expect(told).toEqual(['gm-bell-cellar']);
    frames([a, b], 900, toDoor, () => !inLobby(a.w) && !inLobby(b.w));
    expect([a, b].map((p) => challengeNow(p.w)?.fight)).toEqual([CELLAR, CELLAR]);
    expect(said.filter((m) => m.data.t === 'start').length).toBeGreaterThan(1);
    // (b wakes them and takes the heart)
    frames([a, b], 400, (p) => ({ ...NO_INPUT, moveX: p.net.seat ? 90 : 0, moveY: p.net.seat ? 40 : -20, aimX: 64 }));
    frames([a, b], 30);
    expect([a, b].flatMap((p) => p.net.session!.desyncs)).toEqual([]); expect(a.net.session!.replayed + b.net.session!.replayed).toBeGreaterThanOrEqual(0);
    expect(a.w.clock[0]).toBeGreaterThan(300);
  });

  it('can be brought by the friend who does not host, and the newest one counts', async () => {
    const { a, b, frames } = await hall();
    frames([a, b], 20); turn(b, CELLAR); frames([a, b], 60); expect(fightBehind(a.w, 0)?.id).toBe('gm-bell-cellar');
    const told: string[] = []; a.net.onMade = (f) => told.push(f.id); a.w.made = CELLAR; b.net.sayMade(checkpointOf(SMALL)); b.net.sayMade(checkpointOf(CELLAR)); frames([a, b], 60); expect(told).toEqual([]);
    turn(a, SMALL); frames([a, b], 400); expect([a, b].map((p) => fightBehind(p.w, 0)?.id)).toEqual(['gm-pair', 'gm-pair']);
    // (both at once: the same one on both pages)
    turn(a, CELLAR); turn(b, SMALL); frames([a, b], 400); expect(a.w.made?.id).toBe(b.w.made?.id);
    frames([a, b], 900, toDoor, () => !inLobby(a.w) && !inLobby(b.w)); expect(challengeNow(a.w)?.fight.id).toBe(challengeNow(b.w)?.fight.id);
  });

  for (const where of ['the hall', 'the fight'] as const) it(`is there for a friend who comes back to ${where}`, async () => {
    const { a, b, page, frames } = await hall();
    frames([a, b], 20); turn(a, CELLAR); frames([a, b], 60);
    if (where === 'the fight') { frames([a, b], 900, toDoor, () => !inLobby(a.w) && !inLobby(b.w)); frames([a, b], 60); }
    const { match } = a.net; b.net.leave(); frames([a], 200);
    const c = page('cccc'); frames([a], 200); c.net.join(match);
    await vi.waitFor(() => { frames([a], 5); expect(c.net.state).toBe('playing'); }, { timeout: 5000 });
    expect(where === 'the hall' ? fightBehind(c.w, 0) : challengeNow(c.w)?.fight).toEqual(CELLAR);
    expect(c.w.starts).toEqual(a.w.starts);
    frames([a, c], 300, (p) => ({ ...NO_INPUT, moveX: p.net.seat ? 90 : 0, aimX: 64 })); frames([a, c], 30);
    expect([c.net.seat, ...[a, c].flatMap((p) => p.net.session!.desyncs)]).toEqual([1]);
    expect(c.net.began.checkpoint).toBe(a.net.began.checkpoint);
  });

  it('is rated by both, and each rating is told once on the other page', async () => {
    const { a, b, frames } = await hall(), heard: unknown[] = [];
    a.net.onRated = (r, seat) => heard.push([seat, r]);
    frames([a, b], 20); b.net.sayRated(rating); frames([a, b], 200); expect(heard).toEqual([[1, rating]]);
    b.net.sayRated({ ...rating, met: 'yes' }); frames([a, b], 200); expect(heard).toHaveLength(2);
  });

  it('changes nothing for a listed fight', async () => {
    const { a, b, frames } = await hall(), f = CHALLENGES[3], [press0, say, word] = turnBook(f);
    frames([a, b], 20); b.next = { ...NO_INPUT, press0, press1: say + 1, ...aimWord(word) }; frames([a, b], 900, toDoor, () => !inLobby(a.w) && !inLobby(b.w));
    expect([a, b].map((p) => challengeNow(p.w)?.fight)).toEqual([f, f]); frames([a, b], 40);
    expect(a.w.bodies.kind.slice(MAX_SEATS).filter((k) => k === KIND.enemy).length).toBeGreaterThan(0); expect(typeof hashWorld(a.w)).toBe('number');
  });
});

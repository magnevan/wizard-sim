import { expect, it, vi } from 'vitest';
import { inParts, joiner, webrtcBus } from '../src/net/webrtc';

type Ear = (...a: unknown[]) => void;
class Ears { ears = new Map<string, Ear[]>(); on(e: string, f: Ear) { this.ears.set(e, [...(this.ears.get(e) ?? []), f]); } say(e: string, ...a: unknown[]) { for (const f of this.ears.get(e) ?? []) f(...a); } }
class Conn extends Ears {
  open = true; dataChannel = { bufferedAmount: 0 }; sent: string[] = [];
  constructor(readonly peer: string) { super(); }
  send(m: { s: string }) { this.sent.push(JSON.parse(m.s).t); this.dataChannel.bufferedAmount += m.s.length; }
}
const made = vi.hoisted(() => [] as { say(e: string, ...a: unknown[]): void }[]);
vi.mock('peerjs', () => ({ default: class extends Ears { id = 'me'; constructor() { super(); made.push(this); setTimeout(() => this.say('open')); } destroy() {} } }));

it('skips match packets on a connection that is backed up, and nothing else', async () => {
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
  const bus = webrtcBus();
  await bus.connect();
  const [ada, bo] = [new Conn('ada'), new Conn('bo')];
  for (const c of [ada, bo]) { made[0].say('connection', c); c.say('open'); }
  /** A later turn of the page's loop: Ada's channel is empty, Bo's holds `bos` bytes. */
  const turn = async (bos: number, ms: number) => { await Promise.resolve(); ada.dataChannel.bufferedAmount = 0; bo.dataChannel.bufferedAmount = bos; clock.mockReturnValue(ms); ada.sent = []; bo.sent = []; };
  bus.emit('np', {}); bus.emit('ls', {});
  expect(bo.sent).toEqual(['np', 'ls']); // what this turn sent doesn't count as a backlog
  await turn(500, 1033);
  for (const topic of ['ls', 'np', 'nc', 'lobby']) bus.emit(topic, {});
  expect(ada.sent).toEqual(['ls', 'np', 'nc', 'lobby']);
  expect(bo.sent).toEqual(['nc', 'lobby']);
  await turn(500, 1400);
  bus.emit('ls', {});
  expect(bo.sent).toEqual([]);
  await turn(500, 1510); // too long without one, whatever else was sent: inputs are repeated for 2 s only
  bus.emit('ls', {});
  expect(bo.sent).toEqual(['ls']);
  await turn(0, 1573);
  bus.emit('ls', {});
  expect(bo.sent).toEqual(['ls']);
});

it('sends no part over the 16300 bytes at which PeerJS ends the connection, whatever is in it, and puts them together again', () => {
  const size = (v: unknown): number => new TextEncoder().encode(JSON.stringify(v)).length, long = [0, 1, 2, 3].map((k) => JSON.stringify(Array.from({ length: 700 }, () => ['goblin', -2, -12])) + 'é🔔"\\\n漢'.repeat(900 + k));
  for (const s of [...long, 'a'.repeat(60000), '"'.repeat(7000), 'short']) {
    const parts = inParts({ t: 'nc', d: { fight: s } }, 7), join = joiner();
    expect(Math.max(...parts.map(size))).toBeLessThan(16200);
    expect(parts.map((p) => join(JSON.parse(JSON.stringify(p)))).at(-1)).toEqual({ t: 'nc', d: { fight: s } });
  }
  expect(inParts({ t: 'np', d: 'short' }, 1)).toHaveLength(1);
});

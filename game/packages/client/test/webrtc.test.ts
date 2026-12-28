import { expect, it, vi } from 'vitest';
import { webrtcBus } from '../src/net/webrtc';

type Ear = (...a: unknown[]) => void;
class Ears { ears = new Map<string, Ear[]>(); on(e: string, f: Ear) { this.ears.set(e, [...(this.ears.get(e) ?? []), f]); } say(e: string, ...a: unknown[]) { for (const f of this.ears.get(e) ?? []) f(...a); } }
class Conn extends Ears {
  open = true; dataChannel = { bufferedAmount: 0 }; sent: string[] = [];
  constructor(readonly peer: string) { super(); }
  send(m: { s: string }) { this.sent.push(JSON.parse(m.s).t); }
}
const made = vi.hoisted(() => [] as { say(e: string, ...a: unknown[]): void }[]);
vi.mock('peerjs', () => ({ default: class extends Ears { id = 'me'; constructor() { super(); made.push(this); setTimeout(() => this.say('open')); } destroy() {} } }));

it('skips match packets on a connection that is backed up, and nothing else', async () => {
  const bus = webrtcBus();
  await bus.connect();
  const [ada, bo] = [new Conn('ada'), new Conn('bo')];
  for (const c of [ada, bo]) { made[0].say('connection', c); c.say('open'); }
  bo.dataChannel.bufferedAmount = 500;
  for (const topic of ['ls', 'np', 'nc', 'lobby']) bus.emit(topic, {});
  expect(ada.sent).toEqual(['ls', 'np', 'nc', 'lobby']);
  expect(bo.sent).toEqual(['nc', 'lobby']);
  bo.dataChannel.bufferedAmount = 0;
  bus.emit('ls', {});
  expect(bo.sent).toEqual(['nc', 'lobby', 'ls']);
});

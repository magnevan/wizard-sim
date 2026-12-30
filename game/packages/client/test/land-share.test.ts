// A land from a friend in the room: in parts, over a line that loses some, from whoever has it, and only from people in the room.
import { describe, expect, it } from 'vitest';
import { sharesLands } from '../src/land-share';
import type { Land } from '../src/lands';
import { subscribe, type Bus, type Handlers } from '../src/net/bus';

const ID = 'landb1000001';
const land = (id = ID, size = 60_000): Land => ({ room: { id, markers: [] }, kit: { pieces: Array.from({ length: size / 10 }, (_, i) => (i * 7919) % 100_003) } });
/** Pages that hear each other; `loses` says which message (by its number) is lost. */
function line(ids: string[], loses: (n: number, m: { t?: string }) => boolean = () => false): Bus[] {
  const all = ids.map((id) => ({ id, handlers: new Map() as Handlers }));
  let n = 0;
  const to = (h: Handlers, topic: string, m: unknown, from: string): void => { if (loses(n++, m as { t?: string })) return; const s = JSON.stringify(m); setTimeout(() => { for (const f of h.get(topic) ?? []) f(JSON.parse(s), from); }, 1); };
  return all.map(({ id, handlers }) => ({ kind: 'webrtc', self: id, emit: (topic, m) => { for (const o of all) if (o.id !== id) to(o.handlers, topic, m, id); }, tell: (peer, topic, m) => { const o = all.find((x) => x.id === peer); if (o) to(o.handlers, topic, m, id); }, on: (topic, f) => subscribe(handlers, topic, f) }));
}
const room = (bus: Bus, ids: string[]): Parameters<typeof sharesLands>[0] => ({ bus, host: ids[0], members: ids.map((id) => ({ id })) });
const none = async (): Promise<null> => null;

describe('a land from a friend', () => {
  it('comes whole, also where every fourth part is lost', async () => {
    const ids = ['a', 'b'], [a, b] = line(ids, (n) => n % 4 === 3);
    sharesLands(room(a, ids), async (id) => land(id));
    expect(await sharesLands(room(b, ids), none)(ID)).toEqual(land());
  });
  it('comes from the next in the room where the host hasn\'t got it, and two at once both come', async () => {
    const ids = ['a', 'b', 'c'], [a, b, c] = line(ids);
    sharesLands(room(a, ids), none); sharesLands(room(b, ids), async (id) => land(id, 200));
    const ask = sharesLands(room(c, ids), none);
    expect(await Promise.all([ask(ID), ask('landb1000002')])).toEqual([land(ID, 200), land('landb1000002', 200)]);
  });
  it('is nothing when nobody has it, or what comes is another', async () => {
    const ids = ['a', 'b'], [a, b] = line(ids);
    sharesLands(room(a, ids), async (id) => (id === ID ? null : land(ID, 200)));
    const ask = sharesLands(room(b, ids), none);
    expect([await ask(ID), await ask('landb1000002')]).toEqual([null, null]);
  });
  it('goes to nobody who isn\'t in the room', async () => {
    const [a, b] = line(['a', 'b']); let asked = 0;
    sharesLands(room(a, ['a']), async (id) => { asked++; return land(id); });
    b.emit('land', { t: 'want', to: 'a', id: ID, at: [0] });
    await new Promise((r) => { setTimeout(r, 30); });
    expect(asked).toBe(0);
  });
});

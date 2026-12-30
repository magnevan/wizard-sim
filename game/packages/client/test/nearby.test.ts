import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Nearby, boardId, publicAddress } from '../src/net/nearby';
import { parseNear, type NearRoom } from '../src/net/room-msg';

type Ear = (...a: unknown[]) => void;
/** A signalling server and its peers, in memory. */
const net = vi.hoisted(() => {
  class Ears {
    ears = new Map<string, Ear[]>();
    on(e: string, f: Ear) { this.ears.set(e, [...(this.ears.get(e) ?? []), f]); }
    off(e: string, f: Ear) { this.ears.set(e, (this.ears.get(e) ?? []).filter((g) => g !== f)); }
    say(e: string, ...a: unknown[]) { for (const f of this.ears.get(e) ?? []) f(...a); }
  }
  class Conn extends Ears {
    open = false; other!: Conn;
    send(m: unknown) { const s = JSON.stringify(m); setTimeout(() => { if (this.other.open) this.other.say('data', JSON.parse(s)); }); }
    close() { if (!this.open) return; this.open = false; const o = this.other; setTimeout(() => { if (o.open) { o.open = false; o.say('close'); } }); this.say('close'); }
  }
  const server = new Map<string, FakePeer>();
  const made: FakePeer[] = [];
  let n = 0;
  class FakePeer extends Ears {
    id: string; destroyed = false; disconnected = false; conns: Conn[] = [];
    constructor(id?: unknown) {
      super(); made.push(this);
      this.id = typeof id === 'string' ? id : `p${n++}`;
      setTimeout(() => {
        if (server.has(this.id)) { this.say('error', { type: 'unavailable-id' }); return; }
        server.set(this.id, this); this.say('open');
      });
    }
    connect(id: string) {
      const a = new Conn(), b = new Conn();
      a.other = b; b.other = a;
      setTimeout(() => {
        const to = server.get(id);
        if (!to) { this.say('error', { type: 'peer-unavailable', message: `Could not connect to peer ${id}` }); return; }
        this.conns.push(a); to.conns.push(b);
        to.say('connection', b);
        a.open = b.open = true; b.say('open'); a.say('open');
      });
      return a;
    }
    destroy() { if (this.destroyed) return; this.destroyed = true; if (server.get(this.id) === this) server.delete(this.id); for (const c of this.conns) c.close(); this.say('close'); }
  }
  return { server, made, FakePeer };
});
vi.mock('peerjs', () => ({ default: net.FakePeer }));

const HOME = () => Promise.resolve('203.0.113.7'), CAFE = () => Promise.resolve('198.51.100.9');
const room = (code: string, more: Partial<NearRoom> = {}): NearRoom => ({ code, name: 'Ada', count: 1, playing: false, build: 'b1', ...more });
const codes = (n: Nearby) => n.rooms.map((r) => r.code).sort();
let pages: Nearby[] = [];
const page = (at = HOME, mine?: NearRoom, reads = !mine) => { const p = new Nearby(reads, () => {}, at); pages.push(p); if (mine) p.show(mine); return p; };
const pass = (ms = 10_000) => vi.advanceTimersByTimeAsync(ms);

beforeEach(async () => { await import('peerjs'); vi.useFakeTimers(); vi.stubGlobal('document', { hidden: false }); });
afterEach(() => { for (const p of pages) p.stop(); pages = []; net.server.clear(); vi.useRealTimers(); vi.unstubAllGlobals(); });

it('shows every room of the network, and none of another', async () => {
  page(HOME, room('AAAA')); await pass();
  page(HOME, room('BBBB')); page(CAFE, room('CCCC'));
  const home = page(), cafe = page(CAFE);
  await pass();
  expect(codes(home)).toEqual(['AAAA', 'BBBB']);
  expect(codes(cafe)).toEqual(['CCCC']);
});

it('a reader who was there first finds the room when it opens, and follows it', async () => {
  const reader = page();
  await pass();
  expect(reader.up).toBe(false); // a reader never holds the board: it leaves as soon as it has found a room
  const host = page(HOME, room('AAAA'));
  await pass();
  expect(codes(reader)).toEqual(['AAAA']);
  host.show(room('AAAA', { count: 3, playing: true })); await pass(100);
  expect(reader.rooms[0]).toMatchObject({ count: 3, playing: true });
  host.show(null); await pass(100);
  expect(reader.rooms).toEqual([]);
});

it('another host takes the board over when the page that held it goes', async () => {
  const first = page(HOME, room('AAAA')); await pass();
  page(HOME, room('BBBB'));
  const reader = page(); await pass();
  first.stop(); await pass(20_000);
  expect(codes(reader)).toEqual(['BBBB']);
});

it('a guest who becomes the host shows the room from then on', async () => {
  const host = page(HOME, room('AAAA')), guest = page(HOME, undefined, false), reader = page();
  await pass();
  host.stop(); guest.show(room('AAAA', { name: 'Bo' })); await pass(20_000);
  expect(reader.rooms).toMatchObject([{ code: 'AAAA', name: 'Bo' }]);
});

it('keeps a room whose code a stranger also claims', async () => {
  page(HOME, room('AAAA', { name: 'Ada' })); await pass();
  page(HOME, room('AAAA', { name: 'Mallory', build: 'other' }));
  const reader = page(); await pass();
  expect(reader.rooms).toEqual([room('AAAA', { name: 'Ada' })]);
});

it('a host whose laptop moves to another network is listed there instead', async () => {
  let at = '203.0.113.7';
  const host = page(() => Promise.resolve(at), room('AAAA')), home = page(), cafe = page(CAFE);
  await pass();
  expect(codes(home)).toEqual(['AAAA']);
  at = '198.51.100.9';
  net.server.get(boardId('203.0.113.7'))!.say('disconnected'); await pass(20_000);
  expect(host.up).toBe(true);
  expect(codes(home)).toEqual([]);
  expect(codes(cafe)).toEqual(['AAAA']);
});

it('a peer that never got onto the signalling server is not left trying', async () => {
  const first = page(HOME, room('AAAA')); await pass();
  const { signalled } = await import('../src/net/webrtc');
  net.made.length = 0;
  const refused = signalled(boardId('203.0.113.7'), () => false).catch((e: { type: string }) => e.type);
  await pass(100);
  expect(await refused).toBe('unavailable-id');
  expect(net.made.map((p) => p.destroyed)).toEqual([true]);
  expect(first.up).toBe(true);
});

it('without a public address nothing happens, and it asks less and less often', async () => {
  const ask = vi.fn(() => Promise.resolve(null));
  const p = page(ask as unknown as typeof HOME, room('AAAA'));
  await pass(600_000);
  expect(p.up).toBe(false);
  expect(net.server.size).toBe(0);
  expect(ask.mock.calls.length).toBeLessThan(20);
});

it('reads the public address from a STUN candidate only', () => {
  expect(publicAddress('candidate:1 1 udp 1677729535 203.0.113.7 61000 typ srflx raddr 0.0.0.0 rport 0')).toBe('203.0.113.7');
  expect(publicAddress('candidate:1 1 udp 2113937151 192.168.1.4 61000 typ host')).toBeNull();
  expect(publicAddress('candidate:1 1 udp 1677729535 2001:db8::1 61000 typ srflx raddr :: rport 0')).toBeNull();
  expect(boardId('203.0.113.7')).not.toBe(boardId('203.0.113.8'));
  expect(boardId('203.0.113.7')).not.toContain('203');
});

it("holds a stranger's room to its shape", () => {
  expect(parseNear(room('ABCD', { name: ' A\u202eda ' }))).toEqual(room('ABCD'));
  for (const bad of [null, 'x', {}, room('AB'), room('AB/?'), room('ABCD', { count: 5 }), room('ABCD', { count: 0.5 }), { ...room('ABCD'), playing: 1 }]) expect(parseNear(bad)).toBeNull();
});

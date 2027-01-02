import { describe, expect, it } from 'vitest';
import { encodeInputs } from '@wizard-sim/net';
import { MAX_SEATS, NO_INPUT, N_EL, checkpointOf, createWorld, readMade, snapshot, type Challenge } from '@wizard-sim/sim';
import { toB64 } from '../src/net/bus';
import { inputsFit, packSnap, parseControl, parseLobby, snapFits, unpackSnap } from '../src/net/peer-msg';

const gzip = async (b: Uint8Array) => toB64(new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()));

const host = { t: 'host', match: 'abc123', name: 'Wizard abcd', version: 3, build: 'x1', maps: 7, tuning: 0, room: 'court', players: ['aaaa'] };
const start = { t: 'start', match: 'abc123', seed: 42, room: 'court', delay: 2, players: ['aaaa', 'bbbb'], tuning: { 'spell.fire.dmg': 3 } };
const cheats = { flags: [0, 3, 0, 0], runes: Array.from({ length: MAX_SEATS * N_EL }, (_, k) => (k % 3) - 1) };
const tail = toB64(encodeInputs(10, [[NO_INPUT], [undefined]], 1));
const welcome = { t: 'welcome', m: 'abc123', to: 'bbbb', seat: 1, at: 90, players: ['aaaa', 'bbbb'], room: 'court', delay: 2, tick: 40, snap: 'AAAA', inputs: tail, gone: [null, { from: 30, until: Infinity }], tunes: [{ n: 0, at: 0, map: {} }] };
// (a fight a game master made goes whole, as its checkpoint)
const fight = checkpointOf(readMade(JSON.stringify({ id: 'pair', name: 'The pair', place: 'verge', groups: [{ who: [['goblin', -2, -12]] }], guess: { looks: 2, hard: 2, fun: 3, choice: 'Near or far', why: 'To see' } })) as Challenge);
const from = { m: 'abc123', f: 0, e: 0 }, said = { id: 'gm-pair', at: '', looks: 2, hard: 3, fun: 4, words: 'Good', knew: false, end: 'won', secs: 12, lost: 0.2, falls: 0, goes: 1 };

describe('peer messages', () => {
  it('lets our own messages through', () => {
    const bad: string[] = [];
    for (const m of [host, { ...host, rejoin: true }, { t: 'join', match: 'abc123', version: 3, maps: 7, tuning: 0 }, start, { ...start, prev: 'old', checkpoint: 'gate', party: { v: 1, pools: { fire: 2 } }, cheats }, { ...start, checkpoint: fight, own: { a: 1 } }])
      if (parseLobby(m) !== m) bad.push(JSON.stringify(m));
    for (const m of [
      { t: 'bye', m: 'abc123', f: 1 }, { t: 'lost', m: 'abc123', f: 0, e: 0, seat: 1, have: -1, tail }, { t: 'drop', m: 'abc123', f: 0, e: 0, seat: 1, end: 50, tail, side: { live: [0, 2], tick: 60 }, empty: [-1, -1, 30] },
      { t: 'rejoin', m: 'abc123', peer: 'bbbb', to: 'aaaa', n: 1, version: 3, build: 'x1', maps: 7, tuning: 0 }, { t: 'resume', m: 'abc123', f: 0, e: 0, seat: 1, at: 90, since: 40, left: 30, peer: 'bbbb' },
      { t: 'tune', m: 'abc123', n: 1, at: 80, map: { a: 1 }, own: {} }, welcome, { ...welcome, checkpoint: fight, made: { n: 1, by: 0, fight } },
      { t: 'made', ...from, made: { n: 1, by: 0, fight } },
    ]) if (parseControl(m) !== m) bad.push(JSON.stringify(m));
    expect(bad).toEqual([]);
    // (a rating is read out to the game master: nothing but what a rating has goes through)
    expect(parseControl({ t: 'rated', ...from, rating: { ...said, trial: 'new-combat', extra: 'x' } })).toEqual({ t: 'rated', ...from, rating: { ...said, trial: 'new-combat' } });
    expect(parseControl({ t: 'rated', ...from, rating: { ...said, trial: 'x\n- a line of their own' } })).toBeNull();
  });

  it('turns away malformed ones', () => {
    const passed: string[] = [];
    const lobby = [null, 'host', [], { t: 'host' }, { ...host, players: 'aaaa' }, { ...host, players: [] }, { ...host, players: ['a', 'b', 'c', 'd', 'e'] },
      { ...host, name: 'x'.repeat(5000) }, { ...host, match: 5 }, { ...start, tuning: { a: 'big' } }, { ...start, tuning: null }, { ...start, seed: -1 },
      { ...start, party: { v: 1, pools: { fire: 1e9 } } }, { ...start, delay: 1e6 }, { ...start, cheats: { ...cheats, runes: [1] } }, { ...start, cheats: { ...cheats, flags: [0, 0, 0, 'x'] } }, { t: 'nope', match: 'abc123' }, { ...start, checkpoint: 'x'.repeat(300) }, { ...start, checkpoint: 'made:{"id":1}' }];
    for (const m of lobby) if (parseLobby(m)) passed.push(JSON.stringify(m));
    const control = [{ t: 'bye', m: 'abc123' }, { t: 'bye', m: 'abc123', f: 9 }, { t: 'bye', m: 'abc123', f: 0.5 }, { t: 'lost', m: 'abc123', f: 0, seat: 1, have: 5, tail: '***' },
      { t: 'drop', m: 'abc123', f: 0, e: 0, seat: 1, end: 50, tail: 'A'.repeat(1 << 20), side: { live: [0], tick: 60 } }, { t: 'drop', m: 'abc123', f: 0, e: 0, seat: 1, end: 50, tail }, { t: 'drop', m: 'abc123', f: 0, e: 0, seat: 1, end: 50, tail, side: { live: [9], tick: 60 } }, { t: 'tune', m: 'abc123', n: 1, at: 80, map: [] }, { t: 'tune', m: 'abc123', n: 1, at: 80, map: {}, own: { a: 'x' } },
      { ...welcome, seat: 2 }, { ...welcome, gone: [null, null, null] }, { ...welcome, gone: [{ from: 0, until: NaN }] }, { ...welcome, snap: 'A'.repeat(5 << 20) },
      { ...welcome, tunes: [{ n: 0, at: 0 }] }, { ...welcome, m: undefined },
      { ...welcome, checkpoint: 'made:{}' }, { ...welcome, made: 'gate' }, { t: 'made', ...from, made: { n: 1, by: 9, fight } }, { t: 'made', ...from, made: { n: 1, by: 0, fight: 'gate' } }, { t: 'made', ...from, made: { n: 0, by: 0, fight } },
      ...[{ hard: 6 }, { words: 'x'.repeat(99999) }, { end: 'fled' }, { felt: ['Sly'] }, { could: 'toString' }, { secs: Infinity }].map((more) => ({ t: 'rated', ...from, rating: { ...said, ...more } }))];
    for (const m of control) if (parseControl(m)) passed.push(JSON.stringify(m).slice(0, 120));
    expect(passed).toEqual([]);
  });

  it('a snapshot round-trips and fits its world', async () => {
    const w = createWorld(3, 2, { room: 'court' });
    const s = await unpackSnap(await packSnap(snapshot(w)));
    expect(snapFits(s, snapshot(w))).toBe(true);
    expect(snapFits(s.slice(1), snapshot(w))).toBe(false);
  });

  it('stops a gzip bomb at the cap, and refuses blobs whose lengths do not add up', async () => {
    const bomb = await gzip(new Uint8Array(32 << 20)); // 32 MB of zeros: a few tens of KB packed
    expect(bomb.length).toBeLessThan(100_000);
    await expect(unpackSnap(bomb)).rejects.toThrow('too large');
    const lies = new Uint8Array(12); new DataView(lies.buffer).setUint32(0, 1_000_000, true); // claims a million buffers
    await expect(unpackSnap(await gzip(lies))).rejects.toThrow('not a snapshot');
    const long = new Uint8Array(8); new DataView(long.buffer).setUint32(0, 1, true); new DataView(long.buffer).setUint32(4, 999, true);
    await expect(unpackSnap(await gzip(long))).rejects.toThrow('not a snapshot');
  });

  it('inputs fit only when their header matches their length', () => {
    const ok = encodeInputs(5, [[NO_INPUT, undefined]], 2);
    expect(inputsFit(ok, 2)).toBe(true);
    expect(inputsFit(ok, 1)).toBe(false);
    expect(inputsFit(ok.slice(0, ok.length - 1), 2)).toBe(false);
    expect(inputsFit(new Uint8Array(3), 4)).toBe(false);
  });
});

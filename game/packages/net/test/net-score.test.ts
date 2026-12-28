/** The netcode scorer (tools/net-score): on a made-up stretch of play, a quick line shows no corrections, a slow one does, and both end in the match's own world. */
import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { BTN, INPUT_BYTES, NO_INPUT, createWorld, encodeInput, snapshot, type PlayerInput } from '@wizard-sim/sim';
import { NET_DELAY as GAME_DELAY } from '../../client/src/net/netplay';
import { xorRows, type LegFile } from '../../client/src/match-log';
import { LEAD, type Pack, type Stretch } from '../../../tools/net-score/format';
import { layout } from '../../../tools/net-score/layout';
import { LINKS } from '../../../tools/net-score/link';
import { busy } from '../../../tools/net-score/pack';
import { NET_DELAY, scoreStretch } from '../../../tools/net-score/score';

/** Walks to and fro with a restless hand, and swings now and then. */
const restless = (t: number): PlayerInput => {
  const a = Math.sin(t / 25) * 2, [x, y] = [Math.cos(a), Math.sin(a)];
  return { ...NO_INPUT, buttons: t % 90 < 6 ? BTN.weapon : 0, moveX: Math.round(x * 127) + 0, moveY: Math.round(y * 127) + 0, aimX: Math.round(x * 100) + 0, aimY: Math.round(y * 100) + 0 };
};

function made(): [Pack, Stretch] {
  const w = createWorld(7, 1, { room: 'sanctum' }), rows: number[][] = [];
  for (let t = 0; t < 500; t++) { const i = restless(t); rows.push([i.buttons, i.press0, i.press1, i.moveX, i.moveY, i.aimX, i.aimY]); }
  const s: Stretch = { tick: 0, from: LEAD, to: LEAD + 240, rows, world: deflateSync(Buffer.concat(snapshot(w))).toString('base64'), tuning: {} };
  return [{ v: 1, name: 'made', room: 'sanctum', players: 1, runes: false, starts: w.starts, seats: 1, minutes: 500 / 3600, names: layout(w), stretches: [s] }, s];
}

describe('the netcode scorer', () => {
  it('counts nothing on a line quicker than the input delay, and corrections on a slow one', async () => {
    LINKS.next = { rtt: 10, jitter: 0, loss: 0, run: 1 };
    const [p, s] = made(), { results, differ } = await scoreStretch(p, s, ['next', 'overseas'], 'sent', 1), [next, far] = results;
    expect(differ).toEqual([]);
    for (const r of results) { expect(r.wrongWorlds + r.unfinished).toBe(0); expect(r.checked).toBeGreaterThan(5); expect(r.count.ticks).toBe(240); }
    expect(next.count).toMatchObject({ again: 0, friendMoved: 0, hitsUndone: 0, deathsUndone: 0, frozen: 0, wrong: 0 });
    expect(far.count.friendMoved).toBeGreaterThan(0.1);
    expect(far.count.again).toBeGreaterThan(240);
    expect(far.count.wrong).toBeGreaterThan(0);
    // the same weather every time, so versions can be compared
    expect((await scoreStretch(p, s, ['overseas'], 'sent', 1)).results[0]).toEqual(far);
  });

  it('a line that drops out for two seconds freezes the page that watches', async () => {
    const [p, s] = made(), { results: [r] } = await scoreStretch(p, s, ['dropout'], 'sent', 1);
    expect(r.wrongWorlds + r.unfinished).toBe(0);
    expect(r.count.frozen).toBeGreaterThan(30);
  });

  it('leaves out stretches in which nobody does anything for a second', () => {
    const rows = [...Array.from({ length: 100 }, (_, t) => restless(t)), ...Array.from({ length: 200 }, () => NO_INPUT), ...Array.from({ length: 50 }, (_, t) => restless(t))];
    const buf = new Uint8Array(rows.length * INPUT_BYTES), v = new DataView(buf.buffer);
    rows.forEach((x, t) => encodeInput(x, v, t * INPUT_BYTES));
    const leg = { first: 0, ticks: rows.length, seats: 1, inputs: Buffer.from(xorRows(buf, INPUT_BYTES)).toString('base64') } as LegFile;
    expect(busy(leg)).toEqual([[0, 101], [300, 350]]);
  });

  it("plays with the game's own input delay", () => expect(NET_DELAY).toBe(GAME_DELAY));
});

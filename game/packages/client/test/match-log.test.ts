import { beforeAll, describe, expect, it } from 'vitest';
import {
  BTN, EL, MAX_SEATS, NO_INPUT, applyOverrides, botInput, createWorld, devHeal, hashWorld, loadRoom, newBotMemory, resetTuning, scriptedInput, step, tunables,
  type PlayerInput, type World,
} from '@wizard-sim/sim';
import { LoopbackHub, RollbackSession } from '@wizard-sim/net';
import { makeReport, reportText } from '../src/report-send';
import { KEY_TICKS, MatchLog, plainInput, xorRows, type Place } from '../src/match-log';
import { replayLeg } from '../src/match-replay';

const place = (w: World, players = 2): Place => ({ room: w.def.id, players, runes: false });

/** Offline play as main3d's runStep does it: two bots (or the script), the log written round each step. */
function play(w: World, log: MatchLog, ticks: number, before: (t: number) => boolean = () => false): void {
  const bots = [newBotMemory(), newBotMemory()];
  let edited = false;
  for (let k = 0; k < ticks; k++) {
    if (before(k)) edited = true;
    const inputs: PlayerInput[] = Array.from({ length: MAX_SEATS }, (_, p) => plainInput(p < 2 ? botInput(w, p, bots[p]) : NO_INPUT));
    log.beforeStep(inputs, edited);
    step(w, inputs);
    log.afterStep(edited);
    log.shown();
  }
}

beforeAll(async () => { await Promise.all((['sanctum', 'opening', 'court'] as const).map((r) => loadRoom(r))); });

describe('the match log', () => {
  it('XORs rows and back', () => {
    const b = Uint8Array.from({ length: 60 }, (_, i) => (i * 37) & 255);
    expect(xorRows(xorRows(b, 12), 12, true)).toEqual(b);
  });

  it('plays an offline match again to the same world, through JSON', async () => {
    const w = createWorld(7, 2, { room: 'sanctum' }), log = new MatchLog(w, () => place(w));
    play(w, log, 900);
    const f = JSON.parse(JSON.stringify(await log.file()));
    expect(f.legs).toHaveLength(1);
    const r = await replayLeg(f.legs[0]);
    expect(r.wrong).toEqual([]);
    expect(r.compared).toBe(15);
    expect(hashWorld(r.world)).toBe(hashWorld(w));
  });

  it('plays a Flame sword trial again with the trial\'s rules', async () => {
    const w = createWorld(7, 1, { room: 'sanctum' });
    w.mode = { ...w.mode, swordTrial: true };
    const log = new MatchLog(w, () => ({ ...place(w, 1), sword: true }));
    for (let k = 0; k < 180; k++) {
      const buttons = k > 4 && k < 8 ? BTN.weapon : k > 60 && k % 45 < 2 ? BTN.force : 0;
      const inputs = [plainInput({ ...NO_INPUT, aimX: 200, buttons, press0: k === 2 ? EL.sigil : 0, press1: k === 2 ? EL.fire : 0 }), NO_INPUT, NO_INPUT, NO_INPUT];
      log.beforeStep(inputs, false); step(w, inputs); log.afterStep(false);
    }
    expect(w.seats.weapon[0]).toBe(EL.fire);
    const r = await replayLeg(JSON.parse(JSON.stringify(await log.file())).legs[0]);
    expect(r.wrong).toEqual([]);
    expect(hashWorld(r.world)).toBe(hashWorld(w));
  });

  it('starts part-way (a campaign room entered at a checkpoint, with a party) from its own snapshot', async () => {
    const w = createWorld(7, 1, { room: 'opening', checkpoint: 'ambush', party: { v: 1, pools: { fire: 1 } } }), log = new MatchLog(w, () => place(w, 1));
    play(w, log, 300);
    const r = await replayLeg((await log.file()).legs[0]);
    expect(r.wrong).toEqual([]);
    expect(hashWorld(r.world)).toBe(hashWorld(w));
  });

  it('stands a player who joins later where the way in put the party', async () => {
    const w = createWorld(7, 1, { room: 'opening', checkpoint: 'here:-18,-66' }), log = new MatchLog(w, () => place(w, 1));
    const join = (k: number): PlayerInput[] => [NO_INPUT, { ...NO_INPUT, buttons: k > 60 && k < 64 ? BTN.join : 0 }, NO_INPUT, NO_INPUT];
    for (let k = 0; k < 180; k++) { log.beforeStep(join(k), false); step(w, join(k)); log.afterStep(false); }
    expect(w.seats.active[1]).toBe(1);
    const r = await replayLeg(JSON.parse(JSON.stringify(await log.file())).legs[0]);
    expect(r.wrong).toEqual([]);
    expect(hashWorld(r.world)).toBe(hashWorld(w));
  });

  it("refuses a leg whose sizes don't add up", async () => {
    const w = createWorld(7, 2, { room: 'sanctum' }), log = new MatchLog(w, () => place(w));
    play(w, log, 10);
    const leg = (await log.file()).legs[0];
    for (const bad of [{ ticks: 1e15, seats: 0 }, { ticks: 11 }, { seats: 5 }]) await expect(replayLeg({ ...leg, ...bad })).rejects.toThrow('add up');
  });

  it('follows a tuning changed in play to the tick', async () => {
    const w = createWorld(7, 2, { room: 'sanctum' }), log = new MatchLog(w, () => place(w));
    const speed = tunables().find((t) => /^body\..*speed/i.test(t.id))!;
    try {
      play(w, log, 400, (t) => { if (t === 130) applyOverrides({ [speed.id]: speed.def * 1.5 }); return false; });
      const f = await log.file();
      expect(f.legs[0].tunes.map((t) => t.at)).toEqual([0, 130]);
      const r = await replayLeg(f.legs[0]);
      expect(r.wrong).toEqual([]);
      expect(hashWorld(r.world)).toBe(hashWorld(w));
    } finally { resetTuning(); }
  });

  it('picks up again after the Tools panel edits the world', async () => {
    const w = createWorld(7, 2, { room: 'sanctum' }), log = new MatchLog(w, () => place(w));
    play(w, log, 600, (t) => { if (t === 200) { w.bodies.hp[0] -= 7; devHeal(w, 1); return true; } return false; });
    const f = await log.file();
    expect(f.legs[0].keyframes.some((k) => k.edited)).toBe(true);
    const r = await replayLeg(f.legs[0]);
    expect(hashWorld(r.world)).toBe(hashWorld(w));
  });

  it('takes no world for an edited one because one before it was', async () => {
    const w = createWorld(7, 2, { room: 'sanctum' }), log = new MatchLog(w, () => place(w));
    play(w, log, 300, () => true);
    const f = await log.file();
    expect(f.legs[0].keyframes.some((k) => k.edited)).toBe(false);
  });

  it('starts a new leg for a new world, and lets go of the oldest minutes', async () => {
    const w = createWorld(7, 2, { room: 'sanctum' }), log = new MatchLog(w, () => place(w));
    play(w, log, 50);
    Object.assign(w, createWorld(7, 2, { room: 'court' }));
    play(w, log, KEY_TICKS + 40);
    const f = await log.file();
    expect(f.legs.map((l) => [l.room, l.first, l.ticks])).toEqual([['sanctum', 0, 50], ['court', 0, KEY_TICKS + 40]]);
    expect(f.legs[1].keyframes.map((k) => k.tick)).toEqual([0, KEY_TICKS]);
    // the second leg without its first minute
    const legs = (log as unknown as { legs: { dropOldest(): boolean }[] }).legs;
    expect(legs[1].dropOldest()).toBe(true);
    const cut = (await log.file()).legs[1];
    expect([cut.first, cut.ticks]).toEqual([KEY_TICKS, 40]);
    const r = await replayLeg(cut);
    expect(hashWorld(r.world)).toBe(hashWorld(w));
  });

  for (const [name, link] of [['a slow, lossy link', { latency: 6, jitter: 4, loss: 0.1, seed: 5 }], ['a link with no delay', {}]] as const) {
    it(`online, over ${name}: both pages keep the same confirmed match, whatever they guessed`, async () => {
      const hub = new LoopbackHub(2, link), seats = [0, 1];
      const pages = seats.map((seat) => {
        const world = createWorld(11, 2, { room: 'sanctum' });
        const s = new RollbackSession(world, hub.endpoint(seat), seats, 2, false), log = new MatchLog(world, () => place(world));
        log.beginOnline(place(world), { match: 'm1', seat, tunes: [{ at: 0, map: {} }] });
        s.onConfirm = (t, i, after) => log.confirmed(t, i, after);
        return { s, log, world };
      });
      for (let frame = 0; frame < 4000 && pages.some((p) => p.s.tick < 700); frame++) {
        pages.forEach(({ s, world }, p) => {
          s.poll();
          if (s.tick < 700 && s.nextScheduled <= s.tick + s.delay) s.pushLocal(scriptedInput(s.nextScheduled + p * 31, p));
          s.flush();
          if (world.clock[0] < 700) s.advance(1);
        });
        hub.tick();
      }
      for (let k = 0; k < 60; k++) { pages.forEach(({ s }) => { s.poll(); s.flush(); s.advance(0); }); hub.tick(); }
      const [a, b] = await Promise.all(pages.map(async (p) => (await p.log.file()).legs[0]));
      expect(a.ticks).toBe(700);
      expect(a.inputs).toBe(b.inputs);
      expect(a.hashes).toEqual(b.hashes);
      expect(a.hashes).toHaveLength(11);
      const r = await replayLeg(a);
      expect(r.wrong).toEqual([]);
      expect(hashWorld(r.world)).toBe(hashWorld(pages[0].world));
      expect(hashWorld(pages[1].world)).toBe(hashWorld(pages[0].world));
      if (link.latency) expect(pages[0].s.replayed).toBeGreaterThan(0);
      // each page checked the other's hashes: with no delay too
      expect((pages[0].s as unknown as { lastHash: [number, number] }).lastHash[0]).toBeGreaterThan(600);
    });
  }

  it('keeps errors from before the first step, and counts one that repeats', async () => {
    const w = createWorld(7, 2, { room: 'sanctum' }), log = new MatchLog(w, () => place(w));
    for (let k = 0; k < 500; k++) log.error('still loading');
    play(w, log, 5);
    log.error('later');
    expect((await log.file()).legs[0].notes.map((n) => [n.text, n.times])).toEqual([['still loading', 500], ['later', undefined]]);
  });

  it('notes who went down, a seat that left, a desync, and an error once it repeats', async () => {
    const w = createWorld(7, 2, { room: 'sanctum' }), log = new MatchLog(w, () => place(w));
    log.beginOnline(place(w), { match: 'm1', seat: 0, tunes: [] });
    w.bodies.downed[1] = 1; log.shown();
    const net = { rtt: 40, seats: ['here', 'here'], replayed: 0, waited: 0, lag: 0, desyncs: [] as { tick: number; mine: number; theirs: number; peer: number }[], rewinds: [] };
    log.frame(1000, net);
    log.frame(1016, { ...net, seats: ['here', 'gone'], desyncs: [{ tick: 30, mine: 1, theirs: 2, peer: 1 }] });
    for (let k = 0; k < 50; k++) log.error(new Error(`boom ${k}`));
    for (let k = 0; k < 50; k++) log.error('the same');
    const notes = (await log.file()).legs[0].notes;
    expect(notes.slice(0, 3).map((n) => n.kind)).toEqual(['downed', 'seat', 'desync']);
    expect(notes.filter((n) => n.kind === 'error')).toHaveLength(20);
  });

  it('keeps how deep the rewinds went and how long they took, and the report says so', async () => {
    const w = createWorld(7, 2, { room: 'sanctum' }), log = new MatchLog(w, () => place(w));
    log.beginOnline(place(w), { match: 'm1', seat: 0, tunes: [] });
    const net = { rtt: 40, seats: ['here', 'here'], replayed: 0, waited: 0, lag: 0, desyncs: [], rewinds: [] as { ticks: number; ms: number }[] };
    log.frame(1000, net);
    log.frame(2000, { ...net, rewinds: [{ ticks: 2, ms: 1.04 }, { ticks: 40, ms: 61.27 }] });
    log.frame(6100, { ...net, rewinds: [{ ticks: 3, ms: 2 }] });
    const file = await log.file();
    expect(file.legs[0].times[0].slice(7)).toEqual([3, 40, 2, 61.3]);
    const about = { where: { name: 'The Sanctum', id: 'sanctum' }, rows: [], machine: [] };
    expect(reportText(makeReport('', 'R-1-test', about, file))).toContain('Rewinds: usually 3 ticks in 2 ms; the longest took 61.3 ms (0:00, longest frame then 4100 ms), the deepest went back 40 ticks');
    file.legs[0].times[0].length = 7; // a report from before they were kept
    expect(reportText(makeReport('', 'R-1-test', about, file))).not.toContain('Rewinds');
  });
});

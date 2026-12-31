/**
 * How two players fought together, from an F9 report's replay: harm by enemies and by each other, who healed and warded whom, how far apart
 * they stood while fighting, and what had hit whoever fell. Run it in a checkout of the report's build (a replay fits no other), with a
 * node_modules folder whose @wizard-sim links are its own.
 * REPORT=file.json.gz LANDS=<folder with its lands> LEG=0 FROM=<tick> TO=<tick> npx vitest run --config vitest.probe.config.ts tools/fights/pair.probe.ts
 * A friend's regeneration aura counts as healing by yourself, and the first healing of your own Life ward as by the world: neither event says who.
 * Fighting: a wizard and an enemy hurt each other within the last 5 s. Damage a ward took isn't counted, for enemies or friends.
 */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { it } from 'vitest';
import { MAX_SEATS, useLands, type World } from '../../packages/sim/src';
import { wardsOn } from '../../packages/sim/src/wards';
import { replayLeg } from '../../packages/client/src/match-replay';

const { REPORT, LANDS, LEG = '0', FROM = '0', TO = 'Infinity' } = process.env, QUIET = 300, NEAR = [3, 6, 12, Infinity];

it('pair', async () => {
  useLands(async (id) => JSON.parse(readFileSync(`${LANDS}/${id}.json`, 'utf8')).room);
  const leg = JSON.parse(gunzipSync(readFileSync(REPORT!), { maxOutputLength: 64 << 20 }).toString()).log.legs[Number(LEG)];
  const count: Record<string, number> = {}, near = NEAR.map(() => 0), falls: { tick: number; seat: number; byFriend: number }[] = [], shots: [tick: number, on: number, amount: number][] = [];
  const add = (k: string, v: number) => { count[k] = (count[k] ?? 0) + v; };
  let last = -Infinity, ticks = 0, was: number[] = [];
  const whose = (by: number, on: number) => (by === on ? 'self' : by < 0 ? 'world' : by < MAX_SEATS ? 'friend' : 'enemy');
  const each = (w: World) => {
    const b = w.bodies, s = w.seats, t = w.clock[0], on = t > Number(FROM);
    for (const e of w.events) {
      const by = e.by ?? e.src ?? -1, n = e.amount ?? 0;
      if (n <= 0 || e.who < 0) continue;
      if (e.kind === 'hit') {
        if ((e.who < MAX_SEATS ? by >= MAX_SEATS : by >= 0 && by < MAX_SEATS)) last = t;
        if (on && e.who < MAX_SEATS) { add(`harm by ${whose(by, e.who)}`, n); if (whose(by, e.who) === 'friend') shots.push([t, e.who, n]); }
      } else if (on && e.kind === 'heal' && e.who < MAX_SEATS) add(`healed by ${whose(by, e.who)}`, n);
    }
    if (on) for (let i = 0; i < 2; i++) if (b.downed[i] && !was[i]) falls.push({ tick: t, seat: i, byFriend: shots.filter(([at, who]) => who === i && at > t - QUIET).reduce((a, q) => a + q[2], 0) });
    was = [...b.downed];
    if (!on || t - last >= QUIET) return;
    ticks++;
    for (let i = 0; i < 2; i++) {
      const by = wardsOn(w, i).map((k) => s.wardBy[k]);
      if (by.length) add('s with a ward on', 1 / 60);
      if (by.includes(1 - i)) add("s with a friend's ward on", 1 / 60);
    }
    if (!b.downed[0] && !b.downed[1]) near[NEAR.findIndex((q) => Math.hypot(b.x[0] - b.x[1], b.y[0] - b.y[1]) < q)]++;
  };
  const r = await replayLeg(leg, each, Number(TO));
  const all = near.reduce((a, q) => a + q, 0) || 1;
  console.log(`${leg.room}: ${r.compared} hashes compared, ${r.wrong.length} wrong; ${(ticks / 3600).toFixed(1)} min of fighting`);
  console.log(Object.entries(count).sort().map(([k, v]) => `${k} ${v.toFixed(0)}`).join(', '));
  console.log(`apart: ${NEAR.map((q, k) => `${q === Infinity ? 'further' : `under ${q} u`} ${((near[k] / all) * 100).toFixed(0)} %`).join(', ')}`);
  console.log(`falls: ${falls.map((f) => `seat ${f.seat} at ${f.tick}, friend's hits in the 5 s before ${f.byFriend.toFixed(0)}`).join('; ') || 'none'}`);
}, 600_000);

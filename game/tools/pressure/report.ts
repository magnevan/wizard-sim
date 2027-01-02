/**
 * A rated fight as its player fought it, and at each second the futures of an ordinary wizard: node tools/pressure/run.mjs report <report.json.gz> [futures a second: 48] [every: 1 s] [walks, quick or stands].
 * Run it in a checkout of the build the report came from, as a replay fits no other. README.md beside this file.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { challengeNow, snapshotInto } from '../../packages/sim/src';
import { concMax } from '../../packages/sim/src/world';
import { legInputs, type LegFile } from '../../packages/client/src/match-log';
import { legWorld, replayLeg } from '../../packages/client/src/match-replay';
import { Ordinary, foesIn, look } from './ordinary';

const [out, shard, of, file, N = '48', every = '1', how = ''] = process.argv.slice(2), SH = +shard, OF = +of;
const rep = JSON.parse(gunzipSync(readFileSync(file)).toString('utf8')), leg = rep.log.legs.at(-1) as LegFile; if (rep.rated?.id && !(leg as { checkpoint?: unknown }).checkpoint) (leg as { checkpoint?: unknown }).checkpoint = rep.rated.id; // (a fight with a rule of its own needs its id)
const inputs = legInputs(leg), who = new Ordinary((await legWorld(leg)).world, how as never), rows: any[] = [], hurt: number[][] = [], marks: unknown[] = [], line: number[][] = []; let at = 0, over: unknown, max = 1, k = 0, took = 0, n = 0;
const r = await replayLeg(leg, (w) => {
  const now = challengeNow(w); if (!now || over) return; over = now.over; const b = w.bodies; if (!now.secs) { at = 0; k = 0; hurt.length = 0; rows.length = 0; marks.length = 0; line.length = 0; return; }
  const t = at / 60; at++; max = b.maxHp[0];
  for (const e of w.events) { if (e.kind === 'hit' && e.who === 0 && e.amount) hurt.push([+t.toFixed(2), +(e.amount / max).toFixed(4)]); if (e.who === 0 && e.kind === 'cast') marks.push([+t.toFixed(2), 'cast', e.text]); if (e.who === 0 && e.kind === 'blink') marks.push([+t.toFixed(2), 'blink']); if (e.who === 0 && e.text === 'downed') marks.push([+t.toFixed(2), 'fell']); }
  if ((at - 1) % 6 === 0) { const f = foesIn(w); line.push([+(b.hp[0] / max).toFixed(3), f.length, +f.reduce((p, i) => p + b.hp[i], 0).toFixed(0), +(w.seats.conc[0] / concMax(w, 0)).toFixed(2)]); }
  if (Math.abs(t - k * +every) > 1e-6 || over || b.hp[0] <= 0 || b.downed[0]) { if (t > k * +every) k++; return; }
  const row: any = { t: +t.toFixed(2), ...look(w) };
  if (k % OF === SH) { const snap = snapshotInto(w, null), last = inputs(w.clock[0] - 1)[0], p = performance.now(); row.f = Array.from({ length: +N }, (_, q) => who.play(snap, k * 1000 + q, { secs: 6, came: true }, last)); took += performance.now() - p; n += +N; }
  rows.push(row); k++;
});
writeFileSync(out, JSON.stringify({ id: rep.rated.id, report: rep.id, rated: rep.rated, over, wrong: r.wrong.length, compared: r.compared, secs: at / 60, rows, hurt, marks, line }));
if (!SH) console.log(rep.rated.id, over, (at / 60).toFixed(0), 's,', r.compared, 'checks', r.wrong.length, 'wrong,', (took / n).toFixed(1), 'ms a future');

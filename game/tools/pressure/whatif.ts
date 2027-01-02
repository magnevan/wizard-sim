/**
 * Moments of a rated fight with one thing changed in each (full health, no archers, everyone further off), to see what the pressure there
 * came from: node tools/pressure/run.mjs whatif <report.json.gz> <times, s, with commas> [futures: 40]. README.md beside this file.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { ARCHETYPES, KIND, N_EL, challengeNow, snapshotInto, type World } from '../../packages/sim/src';
import { concMax, runeMax } from '../../packages/sim/src/world';
import { legInputs, type LegFile } from '../../packages/client/src/match-log';
import { legWorld, replayLeg } from '../../packages/client/src/match-replay';
import { Ordinary, foesIn, look } from './ordinary';

const SMALL = new Set(['swarmer', 'skeleton', 'cultist']), SHOOTS = new Set(['caster', 'boltcart', 'firepot', 'necromancer', 'cultPriest', 'shaman', 'beekeeper']);
const less = (is: (id: string) => boolean) => (w: World) => { const b = w.bodies; for (const i of foesIn(w)) if (is(ARCHETYPES[b.arch[i]].id)) { b.kind[i] = KIND.none; b.hp[i] = 0; } };
const EDITS: Record<string, ((w: World) => void) | undefined> = {
  'as it was': undefined,
  'full health': (w) => { w.bodies.hp[0] = w.bodies.maxHp[0]; },
  'full Concentration': (w) => { w.seats.conc[0] = concMax(w, 0); }, 'no Concentration': (w) => { w.seats.conc[0] = 0; },
  'all runes back': (w) => { for (let e = 1; e <= N_EL; e++) { const m = runeMax(w, 0, e); if (m) w.seats.runes[e - 1] = m; } }, 'no runes': (w) => { for (let e = 1; e <= N_EL; e++) w.seats.runes[e - 1] = 0; },
  'without the shooters': less((id) => SHOOTS.has(id)), 'without the small ones': less((id) => SMALL.has(id)), 'without the big ones': less((id) => !SMALL.has(id) && !SHOOTS.has(id)),
  'everyone 5 u further': (w) => { const b = w.bodies; for (const i of foesIn(w)) { const dx = b.x[i] - b.x[0], dy = b.y[i] - b.y[0], d = Math.hypot(dx, dy) || 1; b.x[i] += dx / d * 5; b.y[i] += dy / d * 5; } },
};
{
  const [out, shard, of, file, times, N = '40'] = process.argv.slice(2), SH = +shard, OF = +of, want = times.split(',').map(Number);
  const rep = JSON.parse(gunzipSync(readFileSync(file)).toString('utf8')), leg = rep.log.legs.at(-1) as LegFile; if (rep.rated?.id && !(leg as { checkpoint?: unknown }).checkpoint) (leg as { checkpoint?: unknown }).checkpoint = rep.rated.id;
  const inputs = legInputs(leg), who = new Ordinary((await legWorld(leg)).world), rows: any[] = []; let at = 0, over: unknown;
  await replayLeg(leg, (w) => {
    const now = challengeNow(w); if (!now || over) return; over = now.over; if (!now.secs) { at = 0; rows.length = 0; return; } const k = want.indexOf(at / 60); at++; if (k < 0 || w.bodies.hp[0] <= 0) return;
    const snap = snapshotInto(w, null), last = inputs(w.clock[0] - 1)[0], L: any = look(w), b = w.bodies, kinds = foesIn(w).map((i) => ARCHETYPES[b.arch[i]].id);
    const has: Record<string, boolean> = { 'without the shooters': kinds.some((q) => SHOOTS.has(q)), 'without the small ones': kinds.some((q) => SMALL.has(q)), 'without the big ones': kinds.some((q) => !SHOOTS.has(q) && !SMALL.has(q)) };
    const row: any = { id: rep.rated.id, t: want[k], hp: L.hp, conc: L.conc, runes: L.runes, kinds, e: {} };
    Object.entries(EDITS).forEach(([name, edit], q) => { if (q % OF !== SH || has[name] === false) return; row.e[name] = Array.from({ length: +N }, (_, j) => { const f = who.play(snap, want[k] * 1000 + j, { secs: 6, came: true }, last, edit); return { hp: f.hp, foe: f.foe }; }); });
    rows.push(row);
  });
  writeFileSync(out, JSON.stringify(rows));
}

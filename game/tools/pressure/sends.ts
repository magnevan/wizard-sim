/**
 * The same enemies sent in different ways, fought by the scripted wizard, with its futures at each second: node tools/pressure/run.mjs sends
 * [futures: 16] [tries: 6] [level: player] [part of a plan's name, or several with commas]. README.md beside this file.
 */
import { writeFileSync } from 'node:fs';
import { createWorld, loadRoom, snapshotInto, step, challengeNow, NO_INPUT, MAX_SEATS, KIND, type World } from '../../packages/sim/src';
import { checkpointOf } from '../../packages/sim/src/made';
import { plainInput } from '../../packages/client/src/match-log';
import { Mind, SKILLS } from '../wizard/mind';
import { Ordinary, foesIn, look } from './ordinary';
import { caught } from './field';
const [out, shard, of, N = '16', TRIES = '6', LEVEL = 'player', which] = process.argv.slice(2), SH = +shard, OF = +of, n = +N; await loadRoom('challenge');
type Foe = [string, number, number];
const line = (who: string, k: number, x: number, gap = 1.6): Foe[] => Array.from({ length: k }, (_, i) => [who, x + Math.floor(i / 6) * Math.sign(x) * 1.5, +(((i % 6) - (Math.min(6, k) - 1) / 2) * gap).toFixed(1)]);
const wave = (side: number, brute: number): Foe[] => [...line('goblin', 7, 11 * side), ...line('archer', 2, 14 * side, 5), ...(brute ? line('brute', brute, 12.5 * side, 3).map(([w, x, y]) => [w, x, y + 1] as Foe) : [])];
const off = (w: Foe[], d: number, dy = 0): Foe[] => w.map(([k, x, y]) => [k, x + Math.sign(x) * d, y + dy]), far = (w: Foe[]): Foe[] => off(w, 11);
const waves = [wave(1, 0), wave(-1, 1), wave(1, 0), wave(-1, 1)];
// the same thirty-eight in eleven small packs, for sending by a drawn curve
const packs: Foe[][] = [line('goblin', 4, 11), line('goblin', 4, -22), line('archer', 2, 22, 5), line('goblin', 4, 22), line('brute', 1, -22), line('goblin', 4, -22), line('archer', 3, -24, 4), line('goblin', 4, 22), line('goblin', 4, -22), [...line('brute', 1, 22), ...line('goblin', 1, 20)], [...line('archer', 3, 24, 4), ...line('goblin', 3, -22)]];
interface Plan { groups: { who: Foe[]; at?: number; left?: number }[]; /** The pressure wanted t s into the fight: the next group is sent when it is below. */ want?: (t: number) => number; gap?: number; /** The last one left moves, charges, strikes and rests half as fast again (in this lab alone). */ mad?: boolean }
const PLANS: Record<string, Plan> = {
  'all at once': { groups: [{ who: [...wave(1, 0), ...wave(-1, 1), ...off(wave(1, 0), 3, 0.7), ...off(wave(-1, 1), 3, 0.7)] }] },
  'when all are beaten': { groups: waves.map((w, k) => (k ? { who: far(w), left: 0 } : { who: w })) },
  'when 3 are left': { groups: waves.map((w, k) => (k ? { who: far(w), left: 3 } : { who: w })) },
  'every 8 s': { groups: waves.map((w, k) => (k ? { who: far(w), at: 8 * k, left: 0 } : { who: w })) },
  'every 15 s': { groups: waves.map((w, k) => (k ? { who: far(w), at: 15 * k, left: 0 } : { who: w })) },
  'drawn: steady': { groups: packs.map((who) => ({ who })), want: () => 0.45, gap: 2 },
  'drawn: steady, 5 s apart': { groups: packs.map((who) => ({ who })), want: () => 0.45, gap: 5 },
  'drawn: steady, 8 s apart': { groups: packs.map((who) => ({ who })), want: () => 0.45, gap: 8 },
  'drawn: two peaks': { groups: packs.map((who) => ({ who })), want: (t) => (t % 28 < 14 ? 1.1 : 0.05), gap: 1.5 },
  'drawn: climbing': { groups: packs.map((who) => ({ who })), want: (t) => 0.1 + t / 50, gap: 2 },
  'two knights': { groups: [{ who: [['dead knight', 9, -3], ['dead knight', 9, 3]] }] },
  'two knights, rage': { groups: [{ who: [['dead knight', 9, -3], ['dead knight', 9, 3]] }], mad: true },
  'two knights, a call': { groups: [{ who: [['dead knight', 9, -3], ['dead knight', 9, 3]] }, { left: 1, who: [...line('skeleton', 4, 20), ...line('skeleton', 4, -20)] }] },
};
const names = Object.keys(PLANS).filter((k) => !which || which.split(',').some((q) => k.includes(q))), rest = Array.from({ length: MAX_SEATS - 1 }, () => NO_INPUT), rows: unknown[] = []; let job = 0; const T0 = performance.now();
for (let go = 0; go < +TRIES; go++) for (const name of names) { if (job++ % OF !== SH) continue;
  const plan = PLANS[name], groups = structuredClone(plan.groups) as any[]; if (plan.want) groups.forEach((g, k) => { if (k) { g.at = 600; g.left = 0; } });
  const f = { id: `dyn-${names.indexOf(name)}-${go}`, name: 'Lab', place: 'crossroads', start: [0, 0], sudden: true, roams: true, groups, guess: { looks: 1, hard: 1, fun: 1, choice: '.', why: '.' } } as any;
  const make = () => createWorld(11 + go * 7, 1, { room: 'challenge', checkpoint: checkpointOf(f) }), w = make(), b = w.bodies, mind = new Mind(w, (SKILLS as any)[LEVEL], 11 + go * 7, 0, make), who = new Ordinary(make()), r: any[] = [], came: number[] = [], fell: number[] = []; let t = 0, last = 0, lost = 0, next = 1, were = 0, few = 0, many = false;
  const pace = Float64Array.from(b.speedMult), rage = plan.mad ? (v: World, at: number) => { const up = foesIn(v), i = up[0]; if (up.length !== 1) return; v.bodies.speedMult[i] = (pace[i] || 1) * 1.5; if (at % 2 === 0) v.bodies.aiT[i]++; } : undefined;
  b.x[0] += (go % 5) * 0.4 - 0.8; b.y[0] += (go % 3) * 0.5 - 0.5;
  for (; t < 130 * 60 && !challengeNow(w)!.over; t++) {
    if (t % 60 === 0) { const snap = snapshotInto(w, null), fs = Array.from({ length: n }, (_, q) => { const z = who.play(snap, 1000 * t + q + go * 77, { secs: 6, came: true, each: rage }); return { hp: z.hp, foe: z.foe, by: z.by }; }), L: any = look(w);
      r.push({ t: t / 60, x: L.x, y: L.y, hp: L.hp, conc: L.conc, runes: L.runes, foes: L.foes.length, f: fs });
      if (plan.want && next < groups.length) { const bits = (v: number) => -Math.log2((v + 0.04) / 1.04), p = [1, 2, 3, 4, 5, 6].reduce((a, s) => a + bits(fs.reduce((q, z) => q + Math.min(...z.hp.slice(0, s * 2)), 0) / n), 0) / 6;
        if ((p < plan.want(t / 60) && t / 60 - last >= plan.gap!) || !L.foes.length) { w.made!.groups[next].at = t / 60 as never; next++; last = t / 60; } } }
    const before = w.enc.state[1] >> 8; rage?.(w, t); step(w, [plainInput(mind.next()), ...rest]); if ((w.enc.state[1] >> 8) !== before) { came.push(+(t / 60).toFixed(1)); many = false; few = 0; }
    for (const e of w.events) if (e.kind === 'hit' && e.who === 0 && e.amount) lost += e.amount;
    const up: number[] = []; for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0) up.push(i); if (up.length < were) for (let q = up.length; q < were; q++) fell.push(+(t / 60).toFixed(1)); were = up.length; many ||= up.length > 2; few = up.length && up.length <= 2 ? few + 1 : 0; if (caught(w, few, many && !name.startsWith('two'))) few = 0;
  }
  rows.push({ k: go * names.length + names.indexOf(name), name, go, over: challengeNow(w)!.over ?? 'unfinished', secs: t / 60, lost: lost / b.maxHp[0], came, fell, rows: r });
}
writeFileSync(out, JSON.stringify(rows)); if (!SH) console.log(job, 'fights', ((performance.now() - T0) / 1000).toFixed(0), 's');

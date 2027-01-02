/**
 * What a friend is worth: plays the fights to rate with one scripted wizard and with two, and with two against more or tougher enemies, to
 * find what makes a fight as hard for each of two as it was for one.
 * FIGHTS=id,id (default: every fight made for one) N=12 WAYS=person ON="1;2;2 more=0.5;2 health=1.5;2 blow=1.5" SHARD=0/4 OUT=file.jsonl npx vitest run --config vitest.probe.config.ts tools/challenges/party.probe.ts
 * WAYS=line+aid plays a different pilot in each seat. RULES='{"FRIENDLY.damage":0}' plays by other numbers of config.ts, by their path.
 * `more`: the share of each kind that comes on top, beside its own; `health`, `blow`: times their health and harm. `lost` is healths for each wizard.
 */
import { appendFileSync } from 'node:fs';
import { it } from 'vitest';
import { firstFoe, isRival, ARCHETYPES, CHALLENGES, KIND, MAX_SEATS, NO_INPUT, challengeNow, createWorld, loadRoom, step, type Challenge, type Foes, type PlayerInput } from '../../packages/sim/src';
import * as config from '../../packages/sim/src/config';
import { PILOTS, newMem, pilot } from '../packs/bench';

interface Terms { players: number; more: number; health: number; blow: number }
const terms = (s: string): Terms => { const [n, ...rest] = s.trim().split(/\s+/), t: Terms = { players: Number(n), more: 0, health: 1, blow: 1 }; for (const r of rest) { const [k, v] = r.split('='); t[k as 'more'] = Number(v); } return t; };
for (const [path, v] of Object.entries(JSON.parse(process.env.RULES ?? '{}') as Record<string, number>)) {
  const [table, key] = path.split('.'), t = (config as unknown as Record<string, Record<string, number>>)[table];
  if (typeof t?.[key] !== 'number') throw new Error(`no number ${path}`);
  t[key] = v;
}
const N = Number(process.env.N ?? 12), CAP = 120, [shard, of] = (process.env.SHARD ?? '0/1').split('/').map(Number);
const ways = (process.env.WAYS ?? 'person').split(','), on = (process.env.ON ?? '1;2').split(';');

/** The fight with `share` more of each kind (rounded over the whole fight, the nearest kinds first), each a step outside one of its own. */
function grown(f: Challenge, share: number): Challenge {
  const owed: Record<string, number> = {};
  return { ...f, id: `${f.id}+${share}`, groups: f.groups.map((g) => {
    const extra: Foes[] = [];
    g.who.forEach((q) => {
      if (q[0] === 'war drum') return;
      owed[q[0]] = (owed[q[0]] ?? (share % 1 ? 0.5 : 0)) + share;
      for (let k = 1; owed[q[0]] >= 1; owed[q[0]]--, k++) { const l = Math.hypot(q[1], q[2]) || 1, d = 1.5 * k; extra.push([q[0], q[1] + (q[1] / l) * d, q[2] + (q[2] / l) * d * 0.5, ...(q[3] ? [q[3]] : [])] as Foes); }
    });
    return { ...g, who: [...g.who, ...extra] };
  }) };
}

function play(id: string, way: string, t: Terms, seed: number) {
  const w = createWorld(seed, t.players, { room: 'challenge', checkpoint: id }), b = w.bodies, P = t.players, names = way.split('+'), ps = Array.from({ length: P }, (_, s) => PILOTS[names[s % names.length] as keyof typeof PILOTS]), each = new Array<number>(P).fill(0), by: Record<string, number> = {};
  const mems = Array.from({ length: P }, (_, s) => { const m = newMem((seed + s) % 2 ? 1 : -1, s); m.warded = 'wards' in ps[s]; m.rest += s * 25; return m; }), known = new Int32Array(b.kind.length).fill(-1);
  for (let s = 0; s < P; s++) { b.x[s] += ((seed * 7) % 5) * 0.4 - 0.8; b.y[s] += ((seed * 3) % 5) * 0.3 - 0.6; }
  let lost = 0, falls = 0, tick = 0, health = 0;
  for (; tick < CAP * 60 && !challengeNow(w)!.over; tick++) {
    const foes: number[] = [];
    for (let i = firstFoe(w); i < b.kind.length; i++) {
      if (b.kind[i] !== KIND.enemy) { known[i] = -1; continue; }
      if (known[i] !== b.arch[i]) { known[i] = b.arch[i]; b.maxHp[i] *= t.health; b.hp[i] *= t.health; b.dmgMult[i] *= t.blow; if (ARCHETYPES[b.arch[i]].hp < 900) health += b.maxHp[i]; }
      if (b.hp[i] > 0) foes.push(i);
    }
    const was = Array.from({ length: P }, (_, s) => Math.max(0, b.hp[s]));
    const inputs: PlayerInput[] = Array.from({ length: MAX_SEATS }, (_, s) => (s < P && foes.length && !b.downed[s] ? pilot(w, ps[s], foes, mems[s]) : NO_INPUT));
    // (somebody lying there hasn't left: any aim says so)
    for (let s = 0; s < P; s++) if (b.downed[s]) inputs[s] = { ...NO_INPUT, aimX: 32 };
    step(w, inputs);
    for (let s = 0; s < P; s++) { const d = Math.max(0, was[s] - Math.max(0, b.hp[s])) / b.maxHp[s]; lost += d / P; each[s] += d; }
    for (const e of w.events) {
      if (e.who >= 0 && e.who < P && e.text === 'downed') falls++;
      const from = e.by ?? e.src ?? -1;
      if (e.kind === 'hit' && e.who >= 0 && e.who < P && e.amount && from !== e.who) { const k = from >= MAX_SEATS || isRival(w, from) ? ARCHETYPES[b.arch[from]].name : from >= 0 ? 'friend' : 'ground'; by[k] = (by[k] ?? 0) + e.amount / b.maxHp[e.who] / P; }
    }
  }
  return { secs: tick / 60, over: challengeNow(w)!.over, lost, falls: falls / P, by, health, each };
}

it('party', async () => {
  await loadRoom('challenge');
  const ids = process.env.FIGHTS?.split(',') ?? CHALLENGES.map((f) => f.id);
  for (const id of ids.filter((_, k) => k % of === shard)) {
    const f = CHALLENGES.find((c) => c.id === id)!;
    for (const way of ways) for (const s of on) {
      const t = terms(s), g = t.more ? grown(f, t.more) : f;
      if (g !== f && !CHALLENGES.some((c) => c.id === g.id)) (CHALLENGES as Challenge[]).push(g);
      const all = Array.from({ length: N }, (_, k) => play(g.id, way, t, 11 + k * 7)), mean = (h: (q: (typeof all)[0]) => number) => all.reduce((a, q) => a + h(q), 0) / N;
      const by: Record<string, number> = {}; for (const q of all) for (const [k, v] of Object.entries(q.by)) by[k] = (by[k] ?? 0) + v / N;
      const r = { id, way, on: s.trim(), won: mean((q) => +(q.over === 'won')), wiped: mean((q) => +(q.over === 'lost')), secs: mean((q) => q.secs), lost: mean((q) => q.lost), falls: mean((q) => q.falls), health: mean((q) => q.health), each: all[0].each.map((_, k) => mean((q) => q.each[k])), by };
      if (process.env.OUT) appendFileSync(process.env.OUT, JSON.stringify(r) + '\n');
      console.log(`${id.padEnd(16)} ${way.padEnd(7)} ${r.on.padEnd(16)} won ${(r.won * 100).toFixed(0)} %, wiped ${(r.wiped * 100).toFixed(0)} %, ${r.secs.toFixed(0)} s, ${r.lost.toFixed(2)} healths each, ${r.falls.toFixed(2)} falls each, enemies ${r.health.toFixed(0)}  ${Object.entries(by).sort((a, c) => c[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', ')}`);
    }
  }
}, 3_600_000);

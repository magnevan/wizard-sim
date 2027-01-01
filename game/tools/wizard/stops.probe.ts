/**
 * How hard a land story's stop is for one scripted wizard and for two (bench.ts's), with as many enemies as each friend brings (config.ts
 * PARTY.crowd) and as much more health on the big ones (PARTY.health): stories.mjs beside this file plays them with one wizard who thinks ahead.
 * FIGHTS=taken/village,gang/bridge (default: every stop with a list of its own) N=4 ON="1;2;2 0.75;2 0.4 0.75" WAY=person TUNE=hunt.block=12,hunt.ring=1 SHARD=0/4 OUT=file.jsonl npx vitest run --config vitest.probe.config.ts tools/wizard/stops.probe.ts
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { it } from 'vitest';
import { KIND, MAX_SEATS, NO_INPUT, STOPS, STOP_PHASE, createWorld, markerOf, moment, step, stopPhase, type Room, type RoomDef, type World } from '../../packages/sim/src';
import { findTunable } from '../../packages/sim/src/tuning';
import { PARTY } from '../../packages/sim/src/config';
import { footNear, wayTo } from '../../packages/sim/src/nav';
import { registerRoom } from '../../packages/sim/src/world';
import stories from '../../packages/client/src/land-stories.json';
import { PILOTS, newMem, pilot } from '../packs/bench';

const N = Number(process.env.N ?? 4), CAP = 150, [shard, of] = (process.env.SHARD ?? '0/1').split('/').map(Number), way = PILOTS[(process.env.WAY ?? 'person') as keyof typeof PILOTS];
const on = (process.env.ON ?? '1;2;2 0.5;2 0.75').split(';').map((s) => { const [n, crowd, health] = s.trim().split(' ').map(Number); return { players: n, crowd: crowd || 0, health: health || 0 }; });
for (const t of (process.env.TUNE ?? '').split(',').filter(Boolean)) { const [id, v] = t.split('='); findTunable(id)!.set(Number(v)); }

/** Stands the party on foot from the stop, out of its sight. */
function stand(w: World, m: { x: number; y: number }, players: number, seed: number): boolean {
  for (const r of [30, 26, 34, 22]) for (let q = 0; q < 16; q++) {
    const a = (((q * 7 + seed) % 16) / 8) * Math.PI, x = m.x + Math.cos(a) * r, y = m.y + Math.sin(a) * r;
    if (!footNear(w, x, y, m.x, m.y)) continue;
    for (let s = 0; s < players; s++) { w.bodies.x[s] = x + s * 1.2; w.bodies.y[s] = y; }
    return true;
  }
  return false;
}

function play(room: Room, id: string, players: number, crowd: number, health: number, seed: number) {
  PARTY.crowd = crowd; PARTY.health = health;
  const w = createWorld(seed, players, { room }), b = w.bodies, m = markerOf(w.def, STOPS.find((s) => s.id === id)!.at)!, met = new Set<number>();
  if (!stand(w, m, players, seed)) return null;
  const mems = Array.from({ length: players }, (_, s) => { const q = newMem((seed + s) % 2 ? 1 : -1, s); q.warded = 'wards' in way; q.rest += s * 25; return q; });
  let lost = 0, secs = 0, over = '', faced = 0; const known = new Int32Array(b.kind.length).fill(-1);
  for (let t = 0; t < (CAP + 20) * 60 && !over && secs < CAP; t++) {
    const foes: number[] = [];
    for (let i = MAX_SEATS; i < b.kind.length; i++) {
      if (b.kind[i] !== KIND.enemy || b.hp[i] <= 0) { known[i] = -1; continue; }
      if (known[i] < 0 && secs) { known[i] = 1; faced += b.maxHp[i]; met.add(i); }
      foes.push(i);
    }
    const was = Array.from({ length: players }, (_, s) => Math.max(0, b.hp[s]));
    const inputs = Array.from({ length: MAX_SEATS }, (_, s) => {
      if (s >= players) return NO_INPUT;
      if (b.downed[s]) return { ...NO_INPUT, aimX: 32 };
      const near = foes.filter((i) => Math.hypot(b.x[i] - b.x[s], b.y[i] - b.y[s]) < 20);
      if (near.length && Math.hypot(m.x - b.x[s], m.y - b.y[s]) < 34) return pilot(w, way, near, mems[s]);
      const [x, y] = wayTo(w, s, m.x, m.y), dx = x - b.x[s], dy = y - b.y[s], d = Math.hypot(dx, dy) || 1;
      return { ...NO_INPUT, moveX: Math.round((dx / d) * 127), moveY: Math.round((dy / d) * 127), aimX: 32 };
    });
    const still = !!moment(w); step(w, inputs);
    if (still) continue;
    const phase = stopPhase(w, id);
    if (phase === STOP_PHASE.fight || secs) secs += 1 / 60;
    for (let s = 0; s < players; s++) lost += Math.max(0, was[s] - Math.max(0, b.hp[s])) / b.maxHp[s] / players;
    if (phase === STOP_PHASE.won) over = 'won'; else if (Array.from({ length: players }, (_, s) => b.downed[s]).every((v) => v > 0)) over = 'lost';
  }
  return { over, lost, secs, faced };
}

it('stops', async () => {
  const asked = process.env.FIGHTS?.split(','), all: [Room, string, string][] = [];
  for (const s of stories) {
    if (asked && !asked.some((f) => f.startsWith(`${s.id}/`))) continue;
    const def = (JSON.parse(gunzipSync(readFileSync(`kept-lands/${s.kept}.json.gz`)).toString()) as { room: RoomDef }).room;
    registerRoom(s.kept as Room, def);
    for (const p of STOPS) if (p.who.length && markerOf(def, p.at) && (!asked || asked.includes(`${s.id}/${p.id}`))) all.push([s.kept as Room, s.id, p.id]);
  }
  if (process.env.LIST) { console.log(all.map((a) => `${a[1]}/${a[2]}`).join(',')); return; }
  let i = 0;
  for (const [room, story, id] of all) for (let n = 0; n < N; n++) for (const { players, crowd, health } of on) if (i++ % of === shard) {
    const r = play(room, id, players, crowd, health, 11 + n * 7), row = { id: `${story}/${id}`, players, crowd, health, n, ...r };
    if (process.env.OUT) appendFileSync(process.env.OUT, `${JSON.stringify(row)}\n`); else console.log(JSON.stringify(row));
  }
}, 3_600_000);

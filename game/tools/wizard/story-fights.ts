/** One process's share of the land stories' fights (stories.mjs starts them). A line of JSON for each fight. */
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { CHAIR_PHASE, KIND, MAX_SEATS, NO_INPUT, STOPS, STOP_PHASE, chairNow, chairTold, createWorld, loadRoom, markerOf, moment, step, stopPhase, type Room, type RoomDef, type World } from '../../packages/sim/src';
import { BARN_PHASE } from '../../packages/sim/src/barn';
import { CHAIR } from '../../packages/sim/src/chair';
import * as config from '../../packages/sim/src/config';
import { footNear, wayTo } from '../../packages/sim/src/nav';
import { STOP_SLOTS } from '../../packages/sim/src/trip-stops';
import { ARCHETYPES } from '../../packages/sim/src/archetypes';
import { registerRoom } from '../../packages/sim/src/world';
import { plainInput } from '../../packages/client/src/match-log';
import stories from '../../packages/client/src/land-stories.json';
import { Mind, skillOf, type Skill } from './mind';
import { taper } from './tape';
import { watcher } from './watch';

interface Job { fights: string[]; skills: string[]; n: number; grown: number[]; secs: number; shard: number; of: number; set?: Partial<Skill>; rules?: Record<string, number>; beaten?: string[]; /** A folder to write each fight into, for `npm run recording`. */ tape?: string; /** The gang's barn is behind them: half its camp is gone (barn.ts). */ barn?: boolean }
const o = JSON.parse(process.argv[2]) as Job;
const tables = { ...config, CHAIR, ARCHETYPES: Object.fromEntries(ARCHETYPES.map((a) => [a.id, a])) } as unknown;
for (const [path, v] of Object.entries(o.rules ?? {})) { const at = path.split('.'), last = at.pop()!, t = at.reduce((q, k) => (q as Record<string, unknown>)?.[k], tables) as Record<string, number> | undefined; if (!at.length || typeof t?.[last] !== 'number') throw new Error(`no number ${path}`); t[last] = v; }

const SLOT = { phase: 0, by: 3 }, k = (id: string): number => STOPS.findIndex((s) => s.id === id);
/** A story's own land; `trip` is the prepared road (`trip/town`). */
const land = (story: string): Room => { if (story === 'trip') return 'trip'; const s = stories.find((q) => q.id === story); if (!s) throw new Error(`no story ${story}: ${stories.map((q) => q.id).join(', ')}`); registerRoom(s.kept as Room, (JSON.parse(gunzipSync(readFileSync(`kept-lands/${s.kept}.json.gz`)).toString()) as { room: RoomDef }).room); return s.kept as Room; };
/** Somewhere the stop, or one of those there, can be walked to from, out of its sight. */
function stand(w: World, at: readonly { x: number; y: number }[], seed: number): void {
  for (const { x, y } of at) for (const r of [34, 30, 26, 22, 40, 46, 18]) for (let q = 0; q < 16; q++) { const a = (q * 7 + seed) % 16 / 8 * Math.PI, sx = x + Math.cos(a) * r, sy = y + Math.sin(a) * r; if (footNear(w, sx, sy, x, y)) { w.bodies.x[0] = sx; w.bodies.y[0] = sy; return; } }
  throw new Error('no way to it');
}
for (const q of o.beaten ?? []) if (k(q) < 0) throw new Error(`no stop ${q}`);
await loadRoom('trip');
let i = 0;
for (const fight of o.fights) {
  const [story, id] = fight.split('/'), room = land(story), chair = id === 'chief', stop = chair ? 'camp' : id;
  for (let n = 0; n < o.n; n++) for (const by of o.grown) for (const who of o.skills) if (i++ % o.of === o.shard) {
    const seed = 11 + n * 7, checkpoint = story === 'trip' ? id : '', fresh = (): World => createWorld(seed, 1, { room, checkpoint }), w = fresh(), b = w.bodies, st = w.trip!.stops, m = STOPS[k(stop)] && markerOf(w.def, STOPS[k(stop)].at)!, took = performance.now();
    if (!m) { console.log(`${fight}: this land has no such stop`); continue; }
    STOPS.forEach((_, q) => { st[q * STOP_SLOTS + SLOT.by] = by; }); for (const q of o.beaten ?? []) st[k(q) * STOP_SLOTS + SLOT.phase] = STOP_PHASE.won; if (o.barn) w.trip!.barn[0] = BARN_PHASE.beaten;
    try { stand(w, [m, ...STOPS[k(stop)].who.map((p) => markerOf(w.def, p[0])!).filter(Boolean)], seed); } catch (e) { console.log(`${fight}: ${(e as Error).message}`); continue; }
    // (the chief has himself carried off from stop to stop, and the fight goes with him)
    const goal = (): { x: number; y: number } => { const c = chair && chairNow(w); if (c) return c; const at = chair ? chairTold(w) : -1; return at >= 0 ? markerOf(w.def, STOPS[at].at)! : m; };
    let secs = 0, over: 'won' | 'lost' | undefined; let foot = 0; const phases: Record<string, number> = {}, lostIn: Record<string, number> = {};
    const on = (): boolean => STOPS.some((q) => stopPhase(w, q.id) === STOP_PHASE.fight) || !!chairNow(w)?.roused;
    const mind = new Mind(w, { ...skillOf(who)!, ...o.set }, seed, 0, fresh, undefined, { waits: () => secs === 0 && !on(), toward: () => { const g = goal(); return wayTo(w, 0, g.x, g.y); }, middle: () => { const g = goal(); return [g.x, g.y]; }, r: 26 });
    const seen = watcher(w, 0, () => ({ secs, over })), tape = o.tape ? taper(w, checkpoint, w.def.id) : null; let began = 0;
    for (let t = 0; t < o.secs * 60 && !over; t++) {
      let input = mind.next(); const g = goal();
      let near = 99; for (let q = MAX_SEATS; q < b.kind.length; q++) if (b.kind[q] === KIND.enemy && b.hp[q] > 0) near = Math.min(near, Math.hypot(b.x[q] - b.x[0], b.y[q] - b.y[0]));
      if (near > 21 && Math.hypot(g.x - b.x[0], g.y - b.y[0]) > 3 && !input.buttons && !input.press0 && (secs || t > 300)) { // (whatever starts only once somebody is on the bridge, or at the gate, waits for that)
        const [x, y] = wayTo(w, 0, g.x, g.y), dx = x - b.x[0], dy = y - b.y[0], d = Math.hypot(dx, dy) || 1; input = { ...NO_INPUT, moveX: Math.round(dx / d * 127), moveY: Math.round(dy / d * 127), aimX: 32 }; }
      input = plainInput(input); const hp = b.hp[0], still = !!moment(w);
      const all = [input, ...Array.from({ length: MAX_SEATS - 1 }, () => NO_INPUT)]; tape?.put(all); step(w, all); if (!secs) began = t;
      if (still) continue;
      if (on() || secs) secs += 1 / 60;
      seen.tick(input);
      const c = chair ? chairNow(w) : undefined, p = c ? Object.keys(CHAIR_PHASE)[c.phase] : 'none'; if (p === 'afoot' && !foot) foot = b.hp[c!.chief] / b.maxHp[c!.chief]; if (secs) { phases[p] = (phases[p] ?? 0) + 1 / 60; lostIn[p] = (lostIn[p] ?? 0) + Math.max(0, hp - b.hp[0]) / b.maxHp[0]; }
      if (b.downed[0]) over = 'lost'; else if (chair ? c?.phase === CHAIR_PHASE.sulks : stopPhase(w, stop) === STOP_PHASE.won) over = 'won';
    }
    if (tape) writeFileSync(`${o.tape}/${fight.replace('/', '-')}-${who}-g${by}-${seed}.json`, JSON.stringify({ v: 1, legs: [await tape.leg()], who, began }));
    const r = (q: Record<string, number>) => Object.fromEntries(Object.entries(q).map(([a, v]) => [a, +v.toFixed(2)]));
    console.log(JSON.stringify({ id: fight, who, grown: by, seed, ...seen.end(), ...(chair && { phases: r(phases), lostIn: r(lostIn), foot: +foot.toFixed(2) }), used: mind.used, took: +((performance.now() - took) / 1000).toFixed(1) }));
  }
}

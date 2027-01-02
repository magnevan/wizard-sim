/** The page's worker: plays the futures of a moment, or a whole fight a second at a time (page/build.js asks it). */
import { ready, field, Seer, Fight, snapshotInto, ARCHETYPES, KIND, MAX_SEATS, type Setup } from './field';
let seer: Seer | null = null, rocksOf = '', stop = 0, go: ((send: boolean) => void) | null = null;
const r1 = (v: number) => Math.round(v * 10) / 10, post = (m: unknown) => (self as any).postMessage(m);
const seerFor = (rocks?: number[][]) => { const k = JSON.stringify(rocks ?? []); if (!seer || k !== rocksOf) { seer = new Seer(rocks); rocksOf = k; } return seer; };
const short = (z: any) => ({ hp: z.hp, foe: z.foe, by: z.by, at: z.at });
const bodies = (w: any) => { const b = w.bodies, o: number[][] = []; for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0) o.push([i, b.arch[i], r1(b.x[i]), r1(b.y[i]), +(b.hp[i] / b.maxHp[i]).toFixed(2)]); return o; };
const wait = () => new Promise((ok) => setTimeout(ok));
const hear = async ({ data: m }: MessageEvent) => {
  await ready; if (m.kind === 'stop') { stop = m.id; go?.(false); return; } if (m.kind === 'go') { go?.(!!m.send); return; }
  if (m.kind === 'look') { const w = field(m.setup as Setup), snap = snapshotInto(w, null), s = seerFor(m.setup.rocks); for (let q = 0; q < m.n; q++) { post({ id: m.id, kind: 'future', seed: m.from + q, f: short(s.play(snap, (m.from + q) * 977)) }); await wait(); if (stop >= m.id) break; } post({ kind: 'free' }); return; }
  if (m.kind === 'futures') { if (stop >= m.id) { post({ kind: 'free' }); return; } const s = seerFor(m.rocks), f: unknown[] = []; for (let q = 0; q < m.n; q++) f.push(short(s.play(m.snap, m.t * 1000 + m.from + q))); post({ id: m.id, kind: 'futures', t: m.t, f }); post({ kind: 'free' }); return; }
  if (m.kind === 'fight') {
    const f = new Fight(m.led ? m.groups.map((g: any) => ({ ...g, at: 1e9 })) : m.groups, m.o); let frames: unknown[] = [], acts: unknown[] = [], lastCast = '';
    for (;;) {
      if (f.t % 60 === 0 || f.over) { const b = f.w.bodies; const told = f.over ? null : new Promise<boolean>((ok) => { go = ok; }); post({ id: m.id, kind: 'second', t: f.t / 60, frames, acts, came: f.came, over: f.over, hp: b.hp[0] / b.maxHp[0], lost: f.lost, snap: f.over ? null : f.snap() }); frames = []; acts = []; if (told) { if (await told) f.next(); go = null; } await wait(); if (stop >= m.id || f.over || f.t >= m.secs * 60) { if (!f.over) post({ id: m.id, kind: 'second', t: f.t / 60, frames, acts, came: f.came, over: 'time', hp: b.hp[0] / b.maxHp[0], lost: f.lost, snap: null }); return; } }
      f.tick(); const w = f.w; for (const e of w.events as any[]) { if (e.who === 0 && e.kind === 'cast') acts.push([+(f.t / 60).toFixed(1), 'cast', e.text]); if (e.who === 0 && e.kind === 'blink') acts.push([+(f.t / 60).toFixed(1), 'blink']); if (e.who === 0 && e.kind === 'hit' && e.amount) acts.push([+(f.t / 60).toFixed(1), 'hurt', +(e.amount / w.bodies.maxHp[0]).toFixed(3)]); if (e.kind === 'burst' && e.ev === undefined) acts.push([+(f.t / 60).toFixed(1), 'ring', r1(e.x), r1(e.y), r1(e.amount ?? 1)]); }
      if (f.t % 6 === 0) { const b = w.bodies; frames.push([r1(b.x[0]), r1(b.y[0]), +(b.hp[0] / b.maxHp[0]).toFixed(2), bodies(w)]); }
    }
  }
};
// (thrown where the page's `onerror` hears of it)
self.onmessage = (e: MessageEvent) => { hear(e).catch((err) => setTimeout(() => { throw err; })); };
ready.then(() => post({ kind: 'ready', kinds: ARCHETYPES.map((a: any) => a.id), r: ARCHETYPES.map((a: any) => a.radius ?? a.r ?? 0.35) }));

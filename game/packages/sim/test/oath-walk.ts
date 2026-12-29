/** Random parties round the king's ring, to see whether it ever catches (oath-king.ts): for its test. */
import { DOOR_IS, FORM, MAX_SEATS, MAX_WALLS, NO_INPUT, OATH_PHASE, STRUCT, WALL, createWorld, devRefillRunes, doorsNow, formNow, oathNow, oathSite, insideRing, kingNow, quantize, ringEdge, ringR, step, type PlayerInput, type World } from '../src';

/** What one run of `seconds` found: the longest it stood still while it should walk (s), and everything that was odd. */
export interface Walk { stuck: number; walked: number; /** Times a wizard was in the ring, and s of the longest. */ ins: number; within: number; shoves: number; opened: number; walls: number; odd: string[] }
export function walkAbout(seed: number, seconds: number): Walk {
  let q = (seed * 2654435761) >>> 0;
  const rnd = (): number => { q = (Math.imul(q, 1664525) + 1013904223) >>> 0; return q / 4294967296; };
  const players = 1 + (seed % 4), w = createWorld(seed, players, { room: 'oath', checkpoint: seed % 3 ? 'king' : 'king-5' }), b = w.bodies, wl = w.walls, site = oathSite(w);
  const out: Walk = { stuck: 0, walked: 0, ins: 0, within: 0, shoves: 0, opened: 0, walls: 0, odd: [] }, odd = (what: string): void => { if (out.odd.length < 5) out.odd.push(`seed ${seed} at ${(w.clock[0] / 60).toFixed(1)} s: ${what}`); };
  const goes = Array.from({ length: MAX_SEATS }, () => ({ a: rnd() * 6.28, u: 5, runes: [0, 0, 0], b: 0, t: 0 }));
  /** Ticks each has been in there on end, held, in the king, and in each door. */
  const inside = [0, 0, 0, 0], held = [0, 0, 0, 0], in_ = [0, 0, 0, 0], wood = new Int32Array(64);
  let still = 0, was = formNow(w, FORM.ring);
  for (let n = 0; n < seconds * 60; n++) {
    const f = formNow(w, FORM.ring), now = oathNow(w)!;
    const inputs: PlayerInput[] = goes.map((g, s) => {
      if (!w.seats.active[s]) return NO_INPUT;
      if (--g.t < 0) Object.assign(g, { t: 20 + Math.floor(rnd() * 90), a: rnd() * 6.28, u: rnd() < 0.3 ? 0 : rnd() * 9, runes: [1, 2, 3].map(() => 1 + Math.floor(rnd() * 8)), b: [0, 1, 2, 4, 8][Math.floor(rnd() * 5)] });
      const x = (f?.x ?? site.mid.x) + Math.cos(g.a) * g.u, y = (f?.y ?? site.mid.y) + Math.sin(g.a) * g.u, dx = x - b.x[s], dy = y - b.y[s], d = Math.hypot(dx, dy) || 1;
      return quantize({ ...NO_INPUT, moveX: d > 0.5 ? (dx / d) * 127 : 0, moveY: d > 0.5 ? (dy / d) * 127 : 0, aimX: ((f?.x ?? 0) - b.x[s]) * 32, aimY: ((f?.y ?? 0) - b.y[s]) * 32, press0: g.t === 18 ? g.runes[0] : g.t === 16 ? g.runes[2] : 0, press1: g.t === 18 ? g.runes[1] : 0, buttons: g.t < 14 && g.t > 1 ? g.b : 0 });
    });
    if (n % 90 === 0) for (let s = 0; s < players; s++) devRefillRunes(w, s);
    // a wall across its way, or anywhere by it, rock or a barrier
    if (f && rnd() < 1 / 200) {
      const a = rnd() * 6.28, u = 1 + rnd() * 6, t = rnd() * 6.28, long = 1 + Math.floor(rnd() * 5);
      for (let i = 0; i < long; i++) for (let k = 0; k < MAX_WALLS; k++) if (!wl.type[k]) {
        const x = f.x + Math.cos(a) * u + Math.cos(t) * i * 1.2, y = f.y + Math.sin(a) * u + Math.sin(t) * i * 1.2;
        wl.type[k] = i % 2 || seed % 2 ? WALL.rock : WALL.barrier; wl.owner[k] = 0; wl.x1[k] = x; wl.y1[k] = y; wl.x2[k] = x + Math.cos(t) * 1.2; wl.y2[k] = y + Math.sin(t) * 1.2; wl.hp[k] = wl.maxHp[k] = STRUCT.rockHp * 4; wl.born[k] = w.clock[0]; wl.charge[k] = 0; out.walls++;
        break;
      }
    }
    // and now and then one of them is all at once in there with him, up or down
    if (f && now.phase === OATH_PHASE.walks && rnd() < 1 / 240) { const s = Math.floor(rnd() * players), a = rnd() * 6.28, u = rnd() * 3; b.x[s] = f.x + Math.cos(a) * u; b.y[s] = f.y + Math.sin(a) * u; inside[s] = 0; }
    step(w, inputs);
    for (let s = 0; s < players; s++) { b.hp[s] = b.maxHp[s]; b.downed[s] = 0; }
    const g = formNow(w, FORM.ring), then = oathNow(w)!;
    if (!g || then.phase !== OATH_PHASE.walks) { still = 0; was = g; continue; }
    const moved = was ? Math.hypot(g.x - was.x, g.y - was.y) : 1, turned = was ? Math.abs(((g.a - was.a + 1.5) % 1) - 0.5) : 0;
    out.walked += moved;
    if (moved > 0.35) odd(`it jumped ${moved.toFixed(2)} u`);
    if (turned > 0.01) odd(`it spun ${turned.toFixed(3)}`);
    // (bracing and dazed it means to stand)
    still = moved > 1e-4 || turned > 1e-5 || then.winds || then.dazed || then.shoves ? 0 : still + 1;
    out.stuck = Math.max(out.stuck, still / 60);
    if (Math.hypot(g.x - site.mid.x, g.y - site.mid.y) + ringEdge(g.n) > site.r - 1) odd('it left the floor');
    const k = then.king, { hands } = kingNow(w)!;
    if (Math.hypot(b.x[k] - g.x, b.y[k] - g.y) > ringR(g.n) - 2) odd(`he stood in his own doors, ${Math.hypot(b.x[k] - g.x, b.y[k] - g.y).toFixed(2)} u out`);
    for (let s = 0; s < players; s++) {
      if (!insideRing(w, s)) { inside[s] = 0; continue; }
      if (!inside[s]) out.ins++;
      out.within = Math.max(out.within, ++inside[s] / 60);
      // (the Prism's Phase drifts through anybody, for less than that)
      in_[s] = Math.hypot(b.x[s] - b.x[k], b.y[s] - b.y[k]) < b.r[k] ? in_[s] + 1 : 0;
      if (in_[s] === 45) odd(`wizard ${s} stands in the king`);
    }
    for (const d of doorsNow(w)) if (d.form === FORM.ring && d.is === DOOR_IS.up) for (let s = 0; s < players; s++) {
      const dx = b.x[s] - d.x, dy = b.y[s] - d.y, c = Math.cos(d.face * 2 * Math.PI), si = Math.sin(d.face * 2 * Math.PI), stuck = Math.abs(dx * c + dy * si) < 0.3 && Math.abs(dy * c - dx * si) < 1.1;
      wood[s * 16 + d.k] = stuck ? wood[s * 16 + d.k] + 1 : 0;
      if (wood[s * 16 + d.k] === 30) odd(`wizard ${s} is stuck in door ${d.k}: frozen ${b.frozen[s]} hop ${w.seats.hopT[s]}`);
    }
    for (let s = 0; s < players; s++) { if (!Number.isFinite(b.x[s])) odd('lost'); held[s] = b.root[s] > 0 ? held[s] + 1 : 0; if (held[s] > 75) odd(`wizard ${s} is held for good (${hands.length} hands)`); }
    was = g;
  }
  const end = oathNow(w)!; out.shoves = end.shoved; out.opened = end.opened;
  return out;
}
/** s until somebody inside the ring, `u` from its middle the way `a` (turns), who simply walks one way (`way`, turns) is out of it, with the king and the forks at them. */
export function walksOff(seed: number, a: number, u: number, way: number): number {
  const w = createWorld(seed, 1, { room: 'oath', checkpoint: 'king' }), b = w.bodies, site = oathSite(w), to = way * 2 * Math.PI;
  for (let n = 0; n < 240; n++) { step(w, [NO_INPUT]); b.x[0] = site.mid.x; b.y[0] = site.mid.y + 20; b.hp[0] = 100; }
  const f = formNow(w, FORM.ring)!; b.x[0] = f.x + Math.cos(a * 2 * Math.PI) * u; b.y[0] = f.y + Math.sin(a * 2 * Math.PI) * u;
  let n = 0;
  for (; n < 600 && insideRing(w, 0); n++) { step(w, [quantize({ ...NO_INPUT, moveX: Math.cos(to) * 127, moveY: Math.sin(to) * 127 })]); b.hp[0] = 100; }
  return n / 60;
}

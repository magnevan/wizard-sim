/** Random parties round the king's square, to see whether it ever catches (oath-king.ts): for its test. */
import { FORM, KIND, MAX_SEATS, MAX_WALLS, NO_INPUT, OATH_PHASE, STRUCT, WALL, createWorld, devRefillRunes, formNow, oathNow, oathSite, quantize, squareHalf, squareReach, step, type PlayerInput, type World } from '../src';

/** What one run of `seconds` found: the longest it stood still while it should walk (s), and everything that was odd. */
export interface Walk { stuck: number; walked: number; turns: number; shoves: number; opened: number; walls: number; odd: string[] }
export function walkAbout(seed: number, seconds: number): Walk {
  let q = (seed * 2654435761) >>> 0;
  const rnd = (): number => { q = (Math.imul(q, 1664525) + 1013904223) >>> 0; return q / 4294967296; };
  const players = 1 + (seed % 4), w = createWorld(seed, players, { room: 'oath', checkpoint: seed % 3 ? 'king' : 'king-5' }), b = w.bodies, wl = w.walls, site = oathSite(w);
  const out: Walk = { stuck: 0, walked: 0, turns: 0, shoves: 0, opened: 0, walls: 0, odd: [] }, odd = (what: string): void => { if (out.odd.length < 5) out.odd.push(`seed ${seed} at ${(w.clock[0] / 60).toFixed(1)} s: ${what}`); };
  const goes = Array.from({ length: MAX_SEATS }, () => ({ a: rnd() * 6.28, u: 5, runes: [0, 0, 0], b: 0, t: 0 }));
  const inside = [0, 0, 0, 0];
  let still = 0, was = formNow(w, FORM.square), turning = false;
  for (let n = 0; n < seconds * 60; n++) {
    const f = formNow(w, FORM.square), now = oathNow(w)!;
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
    step(w, inputs);
    for (let s = 0; s < players; s++) { b.hp[s] = b.maxHp[s]; b.downed[s] = 0; }
    const g = formNow(w, FORM.square), then = oathNow(w)!;
    if (!g || then.phase !== OATH_PHASE.walks) { still = 0; was = g; continue; }
    const moved = was ? Math.hypot(g.x - was.x, g.y - was.y) : 1, turned = was ? Math.abs(g.a - was.a) : 0;
    out.walked += moved;
    if (moved > 0.35) odd(`it jumped ${moved.toFixed(2)} u`);
    if (turned > 0.01) odd(`it spun ${turned.toFixed(3)}`);
    if (turning && !then.turns && Math.abs(g.a * 4 - Math.round(g.a * 4)) > 1e-6) odd(`it stopped turning at ${g.a}`);
    if (!turning && then.turns) out.turns++;
    turning = then.turns;
    // (bracing and dazed it means to stand)
    still = moved > 1e-4 || turned > 1e-5 || then.winds || then.dazed || then.shoves ? 0 : still + 1;
    out.stuck = Math.max(out.stuck, still / 60);
    if (Math.hypot(g.x - site.mid.x, g.y - site.mid.y) + squareReach(g.n) > site.r - 1) odd('it left the floor');
    const [hx, hy] = squareHalf(g.n), c = Math.cos(g.a * 2 * Math.PI), si = Math.sin(g.a * 2 * Math.PI);
    for (let s = 0; s < players; s++) {
      const dx = b.x[s] - g.x, dy = b.y[s] - g.y, u = Math.abs(dx * c + dy * si), v = Math.abs(-dx * si + dy * c);
      inside[s] = b.kind[s] === KIND.wizard && u < hx - 0.3 && v < hy - 0.3 ? inside[s] + 1 : 0;
      if (inside[s] === 60) odd(`wizard ${s} has been inside it for a second: ${(b.x[s] - g.x).toFixed(1)}, ${(b.y[s] - g.y).toFixed(1)}, frozen ${b.frozen[s]} hop ${w.seats.hopT[s]} v ${b.vx[s].toFixed(1)} ${b.vy[s].toFixed(1)}, square ${(g.y - site.mid.y).toFixed(1)}`);
      if (!Number.isFinite(b.x[s])) odd('lost');
    }
    was = g;
  }
  const end = oathNow(w)!; out.shoves = end.shoved; out.opened = end.opened;
  return out;
}

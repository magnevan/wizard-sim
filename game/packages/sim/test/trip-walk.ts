/** Test wizards on the trip through generated land (trip.test.ts). */
import { ARCH, KIND, MAX_SEATS, NO_INPUT, STOPS, STOP_PHASE, botInput, createWorld, gateOpen, markerOf, newBotMemory, quantize, step, stopPhase, stopsNow, type PlayerInput, type Room, type World } from '../src';
import { wayTo } from '../src/nav';

export const at = (w: World, id: string): [number, number] => { const m = markerOf(w.def, id)!; return [m.x, m.y]; };
export const room = (seats = 1, checkpoint?: string, seed = 3, road: Room = 'trip'): World => createWorld(seed, seats, { room: road, dummies: false, checkpoint });
export const foes = (w: World, arch = -1): number[] => [...w.bodies.kind].flatMap((k, i) => (k === KIND.enemy && w.bodies.arch[i] !== ARCH.lamp && (arch < 0 || w.bodies.arch[i] === arch) ? [i] : []));
const toward = (w: World, s: number, x: number, y: number): PlayerInput => { const [a, b] = wayTo(w, s, x, y), dx = a - w.bodies.x[s], dy = b - w.bodies.y[s], l = Math.hypot(dx, dy) || 1; return quantize({ ...NO_INPUT, moveX: (dx / l) * 127, moveY: (dy / l) * 127, aimX: 32 }); };

/** Test wizards who walk the whole road and fight what they meet. Says when each stop was over, s. */
export function walk(seats: number, from: string | undefined, secs: number, seed = 3, watch?: (w: World, t: number) => void, road: Room = 'trip') {
  const w = room(seats, from, seed, road), goal = stopsNow(w).map((q) => STOPS[q.k]).find((q) => q.out === 'villager')!, mem = Array.from({ length: seats }, newBotMemory), b = w.bodies, leg = Array.from({ length: seats }, () => 0), over: Record<string, number> = {};
  // (one that has stood still on its way for a second, wedged between two things, walks off some other way for a moment)
  const last = Array.from({ length: seats }, () => [0, 0, 0]), free = (s: number, i: PlayerInput): PlayerInput => { const l = last[s]; if (Math.hypot(b.x[s] - l[0], b.y[s] - l[1]) > 0.8) { l[0] = b.x[s]; l[1] = b.y[s]; l[2] = 0; } else l[2]++; const a = Math.floor(l[2] / 60) * 2.4; return l[2] > 60 && (i.moveX || i.moveY) ? { ...i, moveX: Math.round(Math.cos(a) * 127), moveY: Math.round(Math.sin(a) * 127) } : i; };
  let falls = 0, t = 0, laid = 0;
  const end = at(w, goal.at), inputs = (s: number): PlayerInput => {
    if (s >= seats || b.downed[s]) return NO_INPUT;
    const x = b.x[s], y = b.y[s], near = foes(w).map((i) => [Math.hypot(b.x[i] - x, b.y[i] - y), i]).sort((p, q) => p[0] - q[0])[0];
    // (the old gate: one stays by its stone until the light is full, whatever comes)
    const stone = markerOf(w.def, 'hold'), waits = stopPhase(w, 'hold'), off = stone ? Math.hypot(stone.x - x, stone.y + 2 - y) : Infinity;
    if (stone && !gateOpen(w) && (waits === STOP_PHASE.fight || (waits === STOP_PHASE.laid && !near && off < 24)) && off > (waits === STOP_PHASE.fight ? 2.4 : 1) && off < 40) return toward(w, s, stone.x, stone.y + 2);
    if (near && near[0] < 10 && wayTo(w, s, b.x[near[1]], b.y[near[1]])[0] === b.x[near[1]]) return botInput(w, s, mem[s]);
    // on along the road, but not past a fight that isn't over
    const busy = STOPS.find((q) => stopPhase(w, q.id) === STOP_PHASE.fight || stopPhase(w, q.id) === STOP_PHASE.laid);
    if (near && busy) return toward(w, s, b.x[near[1]], b.y[near[1]]);
    let best = 0, d = Infinity;
    for (let n = 0; markerOf(w.def, `way-${n}`); n++) { const [mx, my] = at(w, `way-${n}`), e = Math.hypot(mx - x, my - y); if (e < d) { d = e; best = n; } }
    leg[s] = Math.max(best + 1, d < 6 ? best + 1 : best);
    return toward(w, s, ...(markerOf(w.def, `way-${leg[s]}`) ? at(w, `way-${leg[s]}`) : end));
  };
  for (; t < secs * 60; t++) {
    const was = [...b.downed];
    step(w, Array.from({ length: MAX_SEATS }, (_, s) => (s < seats ? free(s, inputs(s)) : NO_INPUT)));
    for (let s = 0; s < seats; s++) if (b.downed[s] && !was[s]) falls++;
    for (const s of STOPS) if (!over[s.id] && stopPhase(w, s.id) === STOP_PHASE.won) over[s.id] = Math.round(t / 60);
    watch?.(w, t);
    laid = Math.max(laid, foes(w).length);
    if (Math.hypot(b.x[0] - end[0], b.y[0] - end[1]) < 8 && over[goal.id]) break;
  }
  return { secs: Math.round(t / 60), there: t < secs * 60, over, falls, most: laid, at: [Math.round(b.x[0]), Math.round(b.y[0])], left: foes(w).length };
}

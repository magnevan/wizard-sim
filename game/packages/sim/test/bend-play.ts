// Scripted play of the bend above the opening's quarry (bend.ts) for its tests and its measuring: real inputs from the checkpoint on.
import { ARCH, BEND_PHASE, BTN, EL, EV, bendPhase, byBend, createWorld, step, type PlayerInput, type World } from '../src';
import { aimAt, begin, casting, foe, goTo, hands, inputs, rune, type Hands } from './ice-play';

export const bend = (players = 1, seed = 5): World => createWorld(seed, players, { room: 'opening', checkpoint: 'bend' });
/** The brute's slot, or -1. */
export const bruteOf = (w: World): number => w.bend!.tag.findIndex((t, i) => t === 1 && w.bodies.hp[i] > 0);

/** `hammer`: Cold on the wet brute, then Earth on him frozen; `fire`: Fire and Lightning; `blade`: blows alone. */
export type How = 'hammer' | 'fire' | 'blade';
function fight(w: World, i: number, h: Hands, how: How): Partial<PlayerInput> {
  const b = w.bodies, near = foe(w, i, (t) => w.bend!.tag[t] > 0), br = bruteOf(w), [ox, oy] = byBend(w, [0, 0]);
  if (!near) return {};
  const t = br >= 0 && !(near[1] < 1.9 && near[0] !== br) ? br : near[0], brute = t === br, d = Math.hypot(b.x[t] - b.x[i], b.y[t] - b.y[i]), aim = aimAt(w, i, b.x[t], b.y[t]);
  // back down the cut from a brute who can walk, and round its corner to an archer
  const cut = b.y[i] > oy + 4, to: readonly [number, number] = cut && !brute ? (b.x[i] < ox - 3.5 ? [ox - 1.6, oy + 30] : [ox - 1.6, oy]) : [b.x[t], b.y[t]];
  const walk = brute && !b.frozen[t] && d < 5 && how !== 'blade' ? (b.y[i] < oy + 26 ? goTo(w, i, ox - 2.4 + (i % 2) * 1.6, oy + 30) : goTo(w, i, ox - 8, oy + 33)) : (cut && !brute) || d > (how === 'blade' || !brute ? 1.5 : 7) ? goTo(w, i, ...to) : {};
  // (a friend in the line would take the blow, and one lying there would never get up: step aside until it is clear)
  const ux = (b.x[t] - b.x[i]) / d, uy = (b.y[t] - b.y[i]) / d, off = (k: number): number => (b.x[k] - b.x[i]) * uy - (b.y[k] - b.y[i]) * ux, along = (k: number): number => (b.x[k] - b.x[i]) * ux + (b.y[k] - b.y[i]) * uy;
  const inLine = [0, 1, 2, 3].find((k) => k !== i && w.seats.active[k] && along(k) > 0 && along(k) < d && Math.abs(off(k)) < 0.9);
  const c = casting(h);
  if (c) return { ...walk, ...aim, ...c };
  if (b.hp[i] < 50 && rune(w, i, EL.life) >= 1) { begin(h, EL.life, BTN.self, 8); return walk; }
  if (inLine !== undefined && d < 8.5 && how === 'hammer' && brute && b.frozen[t]) { const q = off(inLine) > 0 ? -1 : 1; return { ...goTo(w, i, b.x[i] + uy * q * 2, b.y[i] - ux * q * 2), ...aim }; }
  if (how !== 'blade' && d < 8.5 && !(cut && !brute)) {
    if (how === 'hammer' && brute) {
      if (b.frozen[t]) { if (rune(w, i, EL.earth) >= 1) begin(h, EL.earth, BTN.force, 30); } else if (b.wet[t] && rune(w, i, EL.cold) >= 1 && rune(w, i, EL.earth) >= 0.9) begin(h, EL.cold, BTN.area, 6);
      else if (!b.wet[t] && rune(w, i, EL.water) >= 1) begin(h, EL.water, BTN.area, 6);
    } else { const el = [EL.lightning, EL.fire].find((q) => rune(w, i, q) >= 1); if (el) begin(h, el, BTN.area, 6); }
  }
  return { ...walk, ...aim, ...(d < 2 + (brute ? 0.6 : 0) && w.clock[0] % 24 < 5 ? { buttons: BTN.force } : {}) };
}

export interface Told { brute: number; seconds: number; hurt: number; downs: number; shatters: number; retries: number }
/** From the cut's foot until nobody is left: s from their waking to the brute's end and to the last one's, damage and times down between them, how often he broke, and starts over. `see` looks on after each tick. */
export function clearBend(players: number, how: How, seed = 5, limit = 120, see?: (w: World) => void): Told {
  const w = bend(players, seed), b = w.bodies, hs = Array.from({ length: players }, hands), out: Told = { brute: -1, seconds: -1, hurt: 0, downs: 0, shatters: 0, retries: 0 };
  let on = -1;
  for (let t = 0; t < limit * 60; t++) {
    const hp = hs.map((_, i) => b.hp[i]);
    step(w, inputs(Object.fromEntries(hs.map((h, i) => [i, bendPhase(w) === BEND_PHASE.wait ? goTo(w, i, ...byBend(w, [-1.6 + (i % 2) * 1.4, 4])) : fight(w, i, h, how)]))));
    see?.(w);
    hs.forEach((_, i) => { out.hurt += Math.max(0, hp[i] - Math.max(0, b.hp[i])); });
    for (const e of w.events) { if (e.ev === EV.downed) out.downs++; if (e.kind === 'shatter' && b.arch[e.who] === ARCH.brute) out.shatters++; if (e.ev === EV.wiped) { out.retries++; out.brute = -1; } }
    if (on < 0 && bendPhase(w) === BEND_PHASE.on) on = t;
    if (on >= 0 && out.brute < 0 && bruteOf(w) < 0) out.brute = Math.round((t - on) / 6) / 10;
    if (bendPhase(w) === BEND_PHASE.won) { out.seconds = Math.round((t - on) / 6) / 10; break; }
  }
  out.hurt = Math.round(out.hurt);
  return out;
}

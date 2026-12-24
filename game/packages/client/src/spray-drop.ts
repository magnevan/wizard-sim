/**
 * A spray's raindrop for drawing (the sim's test is geom.ts inDrop, its size config.ts sprayShape): the outline from the
 * hands, along the edges tangent to the round bulb and round its far end, as points (sim x, y). `face` in radians.
 */
import { possessed, possession, sprayShape, type World } from '@wizard-sim/sim';

/** The drop's edge half-angle (radians) and reach at n runes; a fixture's own, given the world and the seat that casts through one. */
export function sprayDrop(n: number, w?: World, seat = -1): { range: number; rb: number; half: number } {
  const d = w && possessed(w, seat) ? sprayShape(n, possession(w).spray(w, seat).range, possession(w).perRune.spray) : sprayShape(n);
  return { range: d.range, rb: d.rb, half: Math.atan(d.tanHalf) };
}

/**
 * The sim's test (geom.ts inDrop), copied for drawing only (the effects ask which bodies the water reaches; the sim
 * keeps its own): is a body at (px, py), radius pr, inside the drop from (ox, oy) along the unit (dx, dy)?
 */
export function inDropXY(ox: number, oy: number, dx: number, dy: number, range: number, rb: number, px: number, py: number, pr = 0): boolean {
  const rx = px - ox, ry = py - oy, along = rx * dx + ry * dy, side = Math.abs(rx * dy - ry * dx);
  const c = range - rb, bx = along - c;
  if (bx * bx + side * side <= (rb + pr) * (rb + pr)) return true;
  if (along * along + side * side <= pr * pr) return true;
  const t2 = c * c - rb * rb;
  if (t2 <= 0 || along < 0 || along * along + side * side > t2 + pr * pr) return false;
  return side <= along * (rb / Math.sqrt(t2)) + pr;
}

export function dropOutline(x: number, y: number, face: number, n: number, steps = 32): [number, number][] {
  const { range, rb, half } = sprayDrop(n), c = range - rb, t = Math.sqrt(Math.max(0, c * c - rb * rb));
  const cx = x + Math.cos(face) * c, cy = y + Math.sin(face) * c, pts: [number, number][] = [[x, y]];
  // from the tangent point on one side round the far end to the other (the bulb's arc beyond the tangent points)
  const a0 = face - (Math.PI / 2 + half), a1 = face + (Math.PI / 2 + half);
  pts.push([x + Math.cos(face - half) * t, y + Math.sin(face - half) * t]);
  for (let k = 0; k <= steps; k++) { const a = a0 + ((a1 - a0) * k) / steps; pts.push([cx + Math.cos(a) * rb, cy + Math.sin(a) * rb]); }
  pts.push([x + Math.cos(face + half) * t, y + Math.sin(face + half) * t], [x, y]);
  return pts;
}

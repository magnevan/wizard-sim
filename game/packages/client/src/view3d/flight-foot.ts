/**
 * Where a flight or ramp is walked on: its paving, as the sim's room has it (tools/kit/room.py). Its drawn model is wider,
 * by its side walls and their railings, and whoever walks along the outside of those stands on the ground beside it.
 * why: code/2026-12-22-beside-a-ramp-is-not-on-it
 */
export interface FlightRun { x: number; y: number; x2: number; y2: number; dx: number; dy: number; len: number }

/** Is scene point (x, z) on the flight whose head runs from (x, y) to (x2, y2) and which goes `len` u down (dx, dy)? */
export function onFlight(f: FlightRun, x: number, z: number): boolean {
  const w = Math.hypot(f.x2 - f.x, f.y2 - f.y) || 1, px = x - f.x, py = z - f.y;
  const along = px * f.dx + py * f.dy, across = (px * (f.x2 - f.x) + py * (f.y2 - f.y)) / w;
  return along >= 0 && along <= f.len && across >= 0 && across <= w;
}

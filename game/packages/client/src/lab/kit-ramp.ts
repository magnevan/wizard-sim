/**
 * Where a ramp (a connector of style 'ramp') runs alongside a wall a hand's breadth away, the strip between them was
 * left as a trench: the ramp read as floating beside the wall. Each side of a ramp is matched here to the edge sections
 * running parallel to it within HUG u, and the ramp then fills the strip (kit-render.ts):
 *   - 'drop': the wall falls away beyond the ramp (the ramp rides on its top). The ramp's cheek stands on the wall, its
 *     outer face flush with it, with a sloped coping and a balustrade following the slope; the wall's own balustrade
 *     and piers under the ramp are left out.
 *   - 'rise': the wall rises beside the ramp (the ramp runs down along its face). The strip is filled to the wall's face,
 *     and the wall (kit-masonry.ts) gets no buttresses or blind arches, which would stand through the ramp.
 * A side with nothing along it at all (no wall, no cliff: rampOpen) stands over lower ground: it gets a wall of its own
 * under its edge, down to the ramp's foot, with the same coping and balustrade, and a plinth along its foot. A side cut
 * into a bank ('bank': a cliff or a higher floor along it) gets only the coping, in place of a kerb.
 * why: code/2026-12-15-masonry-walls-by-rule
 */
export type RampInst = { x: number; y: number; x2?: number; y2?: number; dx?: number; dy?: number; len?: number; h: number; low?: number };
export type EdgeInst = { p: string; x: number; y: number; x2?: number; y2?: number; h: number; low?: number };
/** One side of a ramp against a wall: how far the wall's line is from the ramp's edge (u), which way it goes, and the strip's floor (m). */
export type Hug = { d: number; kind: 'drop' | 'rise' | 'bank'; floor: number; secs: EdgeInst[] };

export const HUG = 1.25;

/** A ramp's two sides (the head's start side, then its end side), each against a wall or null. */
export function rampHugs(r: RampInst, edges: EdgeInst[]): [Hug | null, Hug | null] {
  const W = Math.hypot(r.x2! - r.x, r.y2! - r.y), ax = (r.x2! - r.x) / W, ay = (r.y2! - r.y) / W, ox = r.dx ?? 0, oy = r.dy ?? 0, L = r.len ?? 0;
  const out: [Hug | null, Hug | null] = [null, null];
  for (const s of edges) {
    if (!s.p.startsWith('edge.') || s.x2 == null || s.low == null) continue;
    const sl = Math.hypot(s.x2 - s.x, s.y2! - s.y);
    if (sl < 1e-6) continue;
    const sx = (s.x2 - s.x) / sl, sy = (s.y2! - s.y) / sl;
    if (Math.abs(sx * oy - sy * ox) > 1e-3) continue;   // not along the ramp
    const c = (s.x - r.x) * ax + (s.y - r.y) * ay, t0 = (s.x - r.x) * ox + (s.y - r.y) * oy, t1 = (s.x2 - r.x) * ox + (s.y2! - r.y) * oy;
    if (Math.max(t0, t1) <= 0.01 || Math.min(t0, t1) >= L - 0.01) continue;   // beside the ramp's length
    for (const side of [0, 1] as const) {
      const d = side ? c - W : -c;
      if (d <= 0.01 || d > HUG) continue;
      // the section's lower floor (its frame's +z: (-sy, sx)) toward the ramp: the wall rises beside it
      const toward = side ? -1 : 1, lowToRamp = (-sy * ax + sx * ay) * toward > 0;
      const kind = lowToRamp ? 'rise' : 'drop', floor = lowToRamp ? s.low : s.h;
      const was = out[side];
      if (!was || d < was.d - 1e-6) out[side] = { d, kind, floor, secs: [s] };
      else if (Math.abs(d - was.d) < 1e-6 && was.kind === kind && was.floor === floor) was.secs.push(s);
    }
  }
  return out;
}

/**
 * Whether each side of a ramp is open: no edge section and no cliff runs along it within HUG u, inside or out (cut
 * into a bank, a side has its bank's face there).
 */
export function rampOpen(r: RampInst, edges: EdgeInst[], cliffs: { pts?: number[][] }[]): [boolean, boolean] {
  const W = Math.hypot(r.x2! - r.x, r.y2! - r.y), ax = (r.x2! - r.x) / W, ay = (r.y2! - r.y) / W, ox = r.dx ?? 0, oy = r.dy ?? 0, L = r.len ?? 0;
  const open: [boolean, boolean] = [true, true];
  const lines: [number, number, number, number][] = [
    ...edges.filter((s) => s.x2 != null).map((s): [number, number, number, number] => [s.x, s.y, s.x2!, s.y2!]),
    ...cliffs.flatMap((c) => (c.pts ?? []).slice(1).map((q, i): [number, number, number, number] => [c.pts![i][0], c.pts![i][1], q[0], q[1]])),
  ];
  for (const [x0, y0, x1, y1] of lines) {
    const sl = Math.hypot(x1 - x0, y1 - y0);
    if (sl < 1e-6 || Math.abs(((x1 - x0) * oy - (y1 - y0) * ox) / sl) > 1e-3) continue;
    const c = (x0 - r.x) * ax + (y0 - r.y) * ay, t0 = (x0 - r.x) * ox + (y0 - r.y) * oy, t1 = (x1 - r.x) * ox + (y1 - r.y) * oy;
    if (Math.max(t0, t1) <= 0.01 || Math.min(t0, t1) >= L - 0.01) continue;
    if (Math.abs(c) <= HUG) open[0] = false;
    if (Math.abs(c - W) <= HUG) open[1] = false;
  }
  return open;
}

/** The ramp's surface height (m) at t u down its length. */
export const rampAt = (r: RampInst, t: number) => r.h - ((r.h - (r.low ?? r.h)) * Math.max(0, Math.min(r.len ?? 1, t))) / (r.len || 1);

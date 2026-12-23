import { describe, expect, test } from 'vitest';
import * as fs from 'fs';
import { BANK, contactBand, fitStraights, flightUpper, footTufts, mitres, roundFaces, smoothLine, squareBack, stairProfile, stepFoot, stepLine, stepPlan, stepRunFaces, stepRunParts, STEP, tintOf } from '../src/world/kit-steps';
import type { Run } from '../src/world/kit-masonry';
import type { WallSeg } from '../src/world/kit-masonry';
import type { Pt } from '../src/world/building/model';

const key = (p: number[]) => p.map((v) => Math.round(v * 1e4)).join(',');

describe('steps as runs', () => {
  test('the profile climbs tread by tread from the foot to the upper floor', () => {
    const { prof, n, rise } = stairProfile(0.5);
    expect(n).toBe(3);
    expect(rise).toBeCloseTo(0.5 / 3);
    expect(prof[0]).toEqual([-STEP.back, -STEP.under]);
    expect(prof[prof.length - 1][1]).toBeCloseTo(0.5 + STEP.proud);
    // never higher further out
    for (let j = 2; j + 1 < prof.length; j++) expect(prof[j + 1][1]).toBeGreaterThanOrEqual(prof[j][1] - 1e-9);
  });

  test('a bend is rounded, and the treads meet across every joint (no wedge, no overlap)', () => {
    // a chamfered corner traced in cells: 4 u east, a 1 u diagonal, 4 u south
    const pts: Pt[] = [[0, 0], [2, 0], [4, 0], [5, 1], [5, 3], [5, 5], [4, 6], [2, 6], [1, 7], [1, 9]];
    for (const dir of [pts, [...pts].reverse()]) {
      const faces = stepRunFaces({ pts: dir, closed: false, h: 0.5, low: 0 });
      const tops = faces.filter((f) => f.out[2] > 0.9 * Math.hypot(...f.out) && f.pts.every((p) => p[2] < 0.45));
      expect(tops.length).toBeGreaterThan(6);
      // each tread's top: every inside joint edge (a pair of corners) is shared by exactly two faces of that tread
      const byZ = new Map<number, typeof tops>();
      for (const f of tops) { const z = Math.round(f.pts[0][2] * 1000); byZ.set(z, [...(byZ.get(z) ?? []), f]); }
      const bad: string[] = [];
      for (const [z, fs] of byZ) {
        const edges = new Map<string, number>();
        for (const f of fs) for (let i = 0; i < f.pts.length; i++) { const a = key(f.pts[i]), b = key(f.pts[(i + 1) % f.pts.length]); const k = a < b ? a + '|' + b : b + '|' + a; edges.set(k, (edges.get(k) ?? 0) + 1); }
        // a strip of n quads has n - 1 inner joints, each shared twice
        const shared = [...edges.values()].filter((c) => c === 2).length;
        if (shared !== fs.length - 1) bad.push(`tread at ${z} mm: ${shared} joints shared for ${fs.length} pieces`);
        // and no quad folds over (its corners keep their turn)
        for (const f of fs) {
          const [a, b, c, d] = f.pts, cr = (p: number[], q: number[], r: number[]) => (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]);
          const s = [cr(a, b, c), cr(b, c, d), cr(c, d, a), cr(d, a, b)];
          if (!(s.every((v) => v > -1e-9) || s.every((v) => v < 1e-9))) bad.push(`tread at ${z} mm folds`);
        }
      }
      expect(bad).toEqual([]);
    }
  });

  test('an open run ends in cheeks; a loop has none', () => {
    const open = stepRunFaces({ pts: [[0, 0], [6, 0]], closed: false, h: 0.5, low: 0 });
    const loop = stepRunFaces({ pts: [[0, 0], [6, 0], [6, 6], [0, 6]], closed: true, h: 0.5, low: 0 });
    const lip = (fs: typeof open) => fs.some((f) => f.pts.some((p) => p[2] > 0.5 + STEP.proud + STEP.lip / 2));
    expect(lip(open)).toBe(true);
    expect(lip(loop)).toBe(false);
    expect(open.some((f) => f.concave)).toBe(true);   // the cheeks' sides, the profile's ends closed
  });

  test('a chamfered corner, as edges are traced, rounds into a curve of small turns', () => {
    const r = smoothLine([[0, 0], [2.4, 0], [3, 0.6], [3, 3]], false);
    let worst = 0;
    for (let i = 1; i + 1 < r.length; i++) {
      const a = r[i - 1], b = r[i], c = r[i + 1], d0 = Math.atan2(b[1] - a[1], b[0] - a[0]), d1 = Math.atan2(c[1] - b[1], c[0] - b[0]);
      worst = Math.max(worst, Math.abs(Math.atan2(Math.sin(d1 - d0), Math.cos(d1 - d0))));
    }
    expect(r.length).toBeGreaterThan(6);
    expect(worst).toBeLessThan(Math.PI / 10);
  });

  test('a closed ring of steps round a wide disc (a sunk plaza painted whole) builds, and its line follows the ring', () => {
    // 25 u across the radius: smooth enough that every point of the line is within a hair of its neighbours' chord
    for (const kind of ['edge.steps', 'sweep.steps']) for (const dir of [1, -1]) {
      const R = 25, N = 96, P: Pt[] = Array.from({ length: N }, (_, i) => [R * Math.cos((dir * 2 * Math.PI * i) / N), R * Math.sin((dir * 2 * Math.PI * i) / N)]);
      const segs = P.map((p, i) => ({ x: p[0], y: p[1], x2: P[(i + 1) % N][0], y2: P[(i + 1) % N][1], h: 1, low: 0, p: kind })) as unknown as WallSeg[];
      const plan = stepPlan(segs, []);
      expect(plan.length).toBe(1);
      expect(plan[0].r.closed).toBe(true);
      const parts = stepRunParts(plan[0].r, plan[0].keep, plan[0].pin);
      expect(parts.line.length).toBeGreaterThan(8);
      expect(parts.stretches.length).toBeGreaterThan(0);
      for (const [x, y] of parts.line) expect(Math.abs(Math.hypot(x, y) - R * 0.6)).toBeLessThan(0.6);
    }
  });

  test('the line never runs in behind a jagged traced edge, so the upper floor never stands out over the steps', () => {
    // a traced edge (u), its lower floor on the left: a straight, two chamfer jogs, a straight
    const traced: Pt[] = [[0, 0], [2, 0], [4, 0], [5, 1], [7, 1], [8, 2], [10, 2], [12, 2]];
    const line = stepLine(traced, false, 0.75).map(([x, y]): Pt => [x / 0.6, y / 0.6]);
    let worst = 0;
    for (const p of line) {
      let best = Infinity, side = 0;
      for (let i = 0; i + 1 < traced.length; i++) {
        const a = traced[i], b = traced[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
        const d = Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
        // (behind: the upper side, the traced line's right as it runs)
        if (d < best) { best = d; side = dx * (p[1] - a[1]) - dy * (p[0] - a[0]) < 0 ? 1 : -1; }
      }
      if (side > 0) worst = Math.max(worst, best);
    }
    expect(worst * 0.6).toBeLessThan(0.06);
  });

  // every steps run of the scenes the game ships, as the game draws them
  const scenes = ['opening', 'district'].map((sc) => {
    const d = JSON.parse(fs.readFileSync(new URL(`../src/world/kit-${sc}.json`, import.meta.url), 'utf8'));
    const segs = d.instances.filter((i: { p: string; x2?: number; low?: number }) => /^(edge|sweep)\.steps/.test(i.p) && i.x2 != null && i.low != null) as WallSeg[];
    return { sc, plan: stepPlan(segs, d.floors) };
  });
  // the court as it stood before its 2026-12-18 rebuild: paved runs meeting end to end, a road run traced with a jog
  const oldCourt = JSON.parse(fs.readFileSync(new URL('./fixtures/old-court-steps.json', import.meta.url), 'utf8'));
  const oldPlan = stepPlan(oldCourt.instances.filter((i: { p: string; x2?: number; low?: number }) => /^(edge|sweep)\.steps/.test(i.p) && i.x2 != null && i.low != null) as WallSeg[], oldCourt.floors);
  const cross = (p: number[], q: number[], r: number[]) => (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]);

  test('on every run of the opening and the district, each tread is one strip: its pieces meet at every joint, none folds', () => {
    const bad: string[] = [];
    for (const { sc, plan } of scenes) for (const { r, keep, pin } of plan) {
      const parts = stepRunParts(r, keep, pin), top = r.h - r.low + STEP.proud;
      const ups = parts.stretches.flat().filter((f) => f.out[2] > 0.9 * Math.hypot(...f.out) && f.pts[0][2] <= top + 1e-6);
      const byZ = new Map<number, typeof ups>();
      for (const f of ups) { const z = Math.round(f.pts[0][2] * 1000); byZ.set(z, [...(byZ.get(z) ?? []), f]); }
      for (const [z, fs] of byZ) {
        const edges = new Map<string, number>();
        for (const f of fs) for (let i = 0; i < f.pts.length; i++) { const a = key(f.pts[i]), b = key(f.pts[(i + 1) % f.pts.length]); const k = a < b ? a + '|' + b : b + '|' + a; edges.set(k, (edges.get(k) ?? 0) + 1); }
        const shared = [...edges.values()].filter((c) => c === 2).length, want = fs.length - (r.closed ? 0 : 1);
        if (shared !== want) bad.push(`${sc} run at ${r.pts[0]}: tread at ${z} mm: ${shared} of ${want} joints shared`);
        for (const f of fs) {
          const [a, b, c, d] = f.pts, q = [cross(a, b, c), cross(b, c, d), cross(c, d, a), cross(d, a, b)];
          if (!(q.every((v) => v > -1e-9) || q.every((v) => v < 1e-9))) bad.push(`${sc} run at ${r.pts[0]}: a piece of the tread at ${z} mm folds`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  test('on every run of the opening and the district, the top course covers everything from the traced edge to the first nosing', () => {
    const bad: string[] = [];
    for (const { sc, plan } of scenes) for (const { r, keep, pin } of plan) {
      const { stretches, line, traced } = stepRunParts(r, keep, pin);
      if (!line.length) continue;
      // the top course's pieces in plan (each stretch's last face)
      const tops = stretches.map((fs) => fs[fs.length - 1].pts.map((p) => [p[0], p[1]]));
      const covered = (p: number[]) => tops.some((q) => { const s = q.map((_, i) => cross(q[i], q[(i + 1) % 4], p)); return s.every((v) => v >= -1e-7) || s.every((v) => v <= 1e-7); });
      const nearest = (p: number[]) => {
        let best: number[] = line[0], bd = Infinity;
        for (let i = 0; i < (r.closed ? line.length : line.length - 1); i++) {
          const a = line[i], b = line[(i + 1) % line.length], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
          const q = [a[0] + dx * t, a[1] + dy * t], d = Math.hypot(p[0] - q[0], p[1] - q[1]);
          if (d < bd) { bd = d; best = q; }
        }
        return best;
      };
      const ends = r.closed ? [] : [traced[0], traced[traced.length - 1]];
      let miss = 0, worst = 0;
      for (let i = 0; i < (r.closed ? traced.length : traced.length - 1); i++) {
        const a = traced[i], b = traced[(i + 1) % traced.length];
        for (let t = 0.05; t < 1; t += 0.1) {
          const s = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
          if (ends.some((e) => Math.hypot(e[0] - s[0], e[1] - s[1]) < 0.6)) continue;   // (an end: its cheek or the run it meets)
          const q = nearest(s);
          for (let k = 0; k <= 4; k++) {
            const p = [s[0] + (q[0] - s[0]) * (k / 4) * 0.98, s[1] + (q[1] - s[1]) * (k / 4) * 0.98];
            // (within 3 cm of the nosing: the traced edge may stand that far in front of the smoothed line)
            if (!covered(p) && Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.03) { miss++; worst = Math.max(worst, Math.hypot(q[0] - s[0], q[1] - s[1])); }
          }
        }
      }
      if (miss) bad.push(`${sc} run at ${r.pts[0]} (drop ${r.h - r.low}): ${miss} points uncovered, up to ${worst.toFixed(2)} m from the line`);
    }
    expect(bad).toEqual([]);
  });

  test('two runs meeting end to end share the point, with no cheek between them', () => {
    let met = 0;
    const bad: string[] = [];
    for (const { sc, plan } of [...scenes, { sc: 'old court', plan: oldPlan }]) for (const { r, keep, pin } of plan) {
      if (!pin.first && !pin.last) continue;
      met++;
      const { ends, line, traced } = stepRunParts(r, keep, pin);
      // the line runs backwards: its start is the traced last point
      for (const [on, end, at] of [[pin.last, ends[0], line[0]], [pin.first, ends[1], line[line.length - 1]]] as const) {
        if (!on) continue;
        const want = at === line[0] ? traced[0] : traced[traced.length - 1];
        if (Math.hypot(at[0] - want[0], at[1] - want[1]) > 1e-6) bad.push(`${sc} run at ${r.pts[0]}: shared end off its point`);
        if (end.length !== 1 || !end[0].concave) bad.push(`${sc} run at ${r.pts[0]}: a cheek at a shared end`);
      }
    }
    expect(met).toBeGreaterThan(0);
    expect(bad).toEqual([]);
  });
  test('a straight edge with a one-cell jog is fitted as one straight, on the lower side of every point; an arc is not', () => {
    // metres, the lower floor on the right (south, -y, of a line running east)
    const jog: Pt[] = [[0, 0], [3, 0], [3.6, 0.6], [9, 0.6]];
    const f = fitStraights(jog, false, [true, true, true]);
    expect(f.length).toBe(2);
    const d = [f[1][0] - f[0][0], f[1][1] - f[0][1]];
    for (const p of jog) expect(d[0] * (p[1] - f[0][1]) - d[1] * (p[0] - f[0][0])).toBeGreaterThan(-1e-6);
    const arc: Pt[] = Array.from({ length: 13 }, (_, k): Pt => [10 * Math.sin(k * 0.06), 10 * Math.cos(k * 0.06) - 10]);
    expect(fitStraights(arc, false, arc.slice(1).map(() => false))).toBe(arc);
  });

  test('the start court\'s road run (traced with a jog) is drawn straight, and every run there takes the court\'s one tint', () => {
    const plan = oldPlan;
    const court = plan.filter(({ r }) => r.pts.some((p) => Math.hypot(p[0] - 373 + 55, p[1] - 233 - 45) < 8));
    expect(court.length).toBeGreaterThan(2);
    expect(new Set(court.map((c) => c.upper))).toEqual(new Set(['cobble']));
    const road = court.find(({ r }) => r.h === -0.15)!;
    const { line } = stepRunParts(road.r, road.keep, road.pin);
    // (away from its ends, which bend back onto the points the runs either side share)
    const end = (p: Pt) => Math.min(Math.hypot(p[0] - line[0][0], p[1] - line[0][1]), Math.hypot(p[0] - line[line.length - 1][0], p[1] - line[line.length - 1][1]));
    const mid = line.filter((p) => end(p) > 2);
    expect(mid.length).toBeGreaterThan(5);
    const a = mid[0], b = mid[mid.length - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const off = Math.max(...mid.map((p) => Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l));
    expect(off).toBeLessThan(0.01);
    // and its top course's back edge is as straight there (not following the jog it covers)
    const { stretches } = stepRunParts(road.r, road.keep, road.pin);
    const backs = stretches.map((fs) => fs[fs.length - 1].pts[3]).filter((p) => end([p[0], p[1]]) > 2.5);
    expect(backs.length).toBeGreaterThan(5);
    const c = backs[0], e = backs[backs.length - 1], cl = Math.hypot(e[0] - c[0], e[1] - c[1]);
    expect(Math.max(...backs.map((p) => Math.abs((e[0] - c[0]) * (p[1] - c[1]) - (e[1] - c[1]) * (p[0] - c[0])) / cl))).toBeLessThan(0.01);
  });
  test('the start court\'s straight flights take the court\'s tint too', () => {
    const d = oldCourt, plan = oldPlan;
    const court = d.instances.filter((i: { p: string; x: number; y: number; style?: string }) => i.p.startsWith('connector.flight') && i.style !== 'ramp' && Math.hypot(i.x - 373 + 65, i.y - 233 - 40) < 30);
    expect(court.length).toBeGreaterThan(1);
    for (const f of court) expect(flightUpper(f, plan, d.floors)).toBe('cobble');
  });
  test('two straights either side of a short bend each keep their own straight back edge', () => {
    // metres: 6 m at a slant, a bend of two short turns, 6 m east; the second straight's top course is deeper, and the
    // bend is shorter than the ease, so each straight's ease reaches into the other
    const line: Pt[] = [];
    let p: Pt = [0, 0], a = 0.1;
    const walk = (n: number, turn: number) => { for (let k = 0; k < n; k++) { line.push(p); a -= turn; p = [p[0] + 0.2 * Math.cos(a), p[1] + 0.2 * Math.sin(a)]; } };
    walk(30, 0); walk(2, 0.05); walk(31, 0);
    line.push(p);
    const ms = mitres(line, false), split = 31, back = line.map((_, i) => (i <= split ? 0.4 : 0.9));
    const out = squareBack(line, ms, back, false);
    const off = (ks: number[]) => {
      const q0 = out[ks[0]], q1 = out[ks[ks.length - 1]], l = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]);
      return Math.max(...ks.map((k) => Math.abs((q1[0] - q0[0]) * (out[k][1] - q0[1]) - (q1[1] - q0[1]) * (out[k][0] - q0[0])) / l));
    };
    const range = (i: number, j: number) => Array.from({ length: j - i + 1 }, (_, k) => i + k);
    expect(off(range(0, 29))).toBeLessThan(0.002);
    expect(off(range(33, line.length - 1))).toBeLessThan(0.002);
  });
  test('the tint comes from the upper floor\'s tinted family, else the lower floor\'s, else the upper\'s own', () => {
    expect(tintOf('meadow', 'cobble')).toBe('cobble');
    expect(tintOf('cobble', 'meadow')).toBe('cobble');
    expect(tintOf('flags', 'meadow')).toBe('flags');
    expect(tintOf(undefined, undefined)).toBeUndefined();
    // a flight touching no run: from a meadow at its head down into a cobbled court, it takes the court's tint
    const sq = (x: number, y: number, w: number) => [[[[x, y], [x + w, y], [x + w, y + w], [x, y + w]]]];
    const floors = [{ h: 1, mat: 'meadow', polys: sq(0, -10, 10) }, { h: 0, mat: 'cobble', polys: sq(0, 2, 10) }];
    expect(flightUpper({ x: 2, y: 0, x2: 6, y2: 0, h: 1, low: 0, dx: 0, dy: 1, len: 2 }, [], floors)).toBe('cobble');
  });
  test('a flight touching two runs takes the nearest one\'s tint, whatever their order', () => {
    const run = (y: number): Run => ({ pts: [[0, y], [10, y]], closed: false, h: 1, low: 0 } as unknown as Run);
    const near = { r: run(-1), upper: 'near' }, far = { r: run(-4), upper: 'far' };
    const f = { x: 2, y: 0, x2: 6, y2: 0, h: 1, low: 0, dx: 0, dy: 1, len: 2 };
    expect(flightUpper(f, [far, near])).toBe('near');
    expect(flightUpper(f, [near, far])).toBe('near');
  });
  test('on every run, the contact band never folds over itself, and fades out at an open end', () => {
    const bad: string[] = [];
    for (const { sc, plan } of scenes) for (const { r, keep, pin } of plan) {
      const { line, prof } = stepRunParts(r, keep, pin);
      if (line.length < 2) continue;
      const { inner, outer, alpha } = contactBand(stepFoot(line, prof[1][0], r.closed), r.closed), n = line.length;
      for (let i = 0; i < (r.closed ? n : n - 1); i++) {
        const j = (i + 1) % n, e = [inner[j][0] - inner[i][0], inner[j][1] - inner[i][1]], f = [outer[j][0] - outer[i][0], outer[j][1] - outer[i][1]];
        if (e[0] * f[0] + e[1] * f[1] <= 0) bad.push(`${sc} run at ${r.pts[0].map((v) => v.toFixed(0))}: quad ${i} folds`);
      }
      if (!r.closed && (alpha[0] > 1e-6 || alpha[n - 1] > 1e-6)) bad.push(`${sc} run at ${r.pts[0]}: open end not faded`);
    }
    expect(bad).toEqual([]);
  });
  test('the foot\'s tufts keep their spacing across segments shorter than it', () => {
    // 2 m of foot in 5 cm segments
    const foot = Array.from({ length: 41 }, (_, i) => ({ p: [i * 0.05, 0] as Pt, out: [0, 1] as Pt }));
    const t = footTufts(foot, false, 0);
    expect(t.length).toBeGreaterThanOrEqual(Math.floor(2 / (0.26 * 0.6)));
    expect(t.length).toBeLessThanOrEqual(Math.ceil(2 / (0.26 * 0.6)) + 1);
    for (let k = 1; k < t.length; k++) expect(t[k].x - t[k - 1].x).toBeCloseTo(0.26, 3);
  });
});

describe('a basin and round steps', () => {
  test('a basin\'s bank is one upright face from its ledge up to a coping that stands out over it', () => {
    const { prof, reach } = stairProfile(0.9, undefined, true), face = prof.filter((p) => p[0] === 0).map((p) => p[1]);
    expect(Math.max(...face) - Math.min(...face)).toBeGreaterThan(0.45);
    expect(reach).toBe(BANK.foot);
    expect(Math.max(...prof.map((p) => p[1]))).toBeCloseTo(0.9 + BANK.proud);
  });
  test('round steps climb evenly from their ground to their floor', () => {
    const up = roundFaces({ x: 0, y: 0, r: 2.7, h: 0.6, low: 0, n: 4, tread: 0.2 }).filter((f) => f.out[2] === 1);
    expect([...new Set(up.map((f) => +f.pts[0][2].toFixed(3)))]).toEqual([0.15, 0.3, 0.45, 0.6]);
    expect(Math.max(...up.flatMap((f) => f.pts.map((p) => Math.hypot(p[0], p[1]))))).toBeCloseTo(2.7 * 0.6 + 0.6);
  });
});

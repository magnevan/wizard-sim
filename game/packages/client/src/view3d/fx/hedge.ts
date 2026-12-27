/**
 * The living hedge (a rock wall with Life runes in it): no stone, but a tangle of thin thorny canes that burst out of the ground,
 * looping through each other, leaves on every side, with a few long ones lashing out over the top. Its leaves and height are the wall's health. A blow shakes it, and fire
 * runs along it and leaves charred stumps until it grows back.
 * why: code/2026-12-21-coat-and-hedge-looks
 */
import { EL, EV, N_EL, TERRAIN, WALL, workAdd, type World } from '@wizard-sim/sim';
import type { SpellLights } from './lights';
import type { V3 } from './math';
import type { Batch, RGB } from './standins-batch';
import { TickList } from './tick-list';
import { BARK, HORN, LEAF as CARD, ThicketMesh, type Chunk } from './thicket-mesh';
import { WeaponSurface } from './weapon-surface';

const hash = (n: number): number => { const x = Math.sin(n * 12.9898 + 3.7) * 43758.5453; return x - Math.floor(x); };
const clamp = (x: number): number => Math.max(0, Math.min(1, x));

/** When it has stopped growing (s); the longest hedge a fire is followed along (u); how fast fire runs along it (u/s); then at a spot (s): when the leaves there start to go, are burnt off, sprout again, and stand full. */
const GROWN = 1.3, LONGEST = 40, RUN = 3.2, CATCH = 0.25, BURNT = 1.7, SPROUT = 2.5, HEALED = 4.4;
/** Fire striking within this far (u) and this soon (ticks) of a blaze already running is the same blaze; blows this near together (ticks) are one. */
const SAME_R = 0.9, SAME_T = 24, SAME_BLOW = 5;
/** How long a blow shakes it (s) and how far off (u); and on each u of it, hoops of cane, and long canes lashing out. */
const SHAKE = 1.5, REACH = 4, HOOPS = 8, LASHES = 1.7;

/** Colours over the painted bark and leaves, and the plain ones of thorns and earth. */
const WOOD: V3 = [1, 0.92, 0.86], SPRING: V3 = [1.75, 1.6, 0.8], ROOT_HORN: V3 = [0.2, 0.075, 0.04], HORN_POINT: V3 = [1.0, 0.69, 0.4], SOIL: V3 = [0.11, 0.06, 0.04], RIM: V3 = [0.36, 0.2, 0.15];
/** The thorns nobody cast (sim thorns.ts) are another plant: a few canes as thick as an arm, all but bare, in dark wood with dull thorns. */
const WILD_WOOD: V3 = [0.185, 0.2, 0.18], WILD_POINT: V3 = [0.13, 0.085, 0.06], WILD_SOIL: V3 = [0.02, 0.012, 0.009], WILD_RIM: V3 = [0.03, 0.02, 0.014];
const ORANGE: RGB = [1.5, 0.24, 0.005];

/** A spot along the hedge: how much of its leaf stands (0..1), how hard it burns, and how black its wood is. */
interface Spot { leaf: number; flame: number; char: number }

/** Fire landing on a hedge: where, and which cast's wall (owner, born), so it runs over every segment of it. */
interface Blaze { tick: number; owner: number; born: number; x: number; y: number }

/** A blow landing on one: where, on which wall slot, how hard (u of sway), and which way it throws the plant (a unit vector over the ground). */
interface Blow extends Blaze { wall: number; amp: number; to: [number, number] }

/** Where flames may stand on it. */
interface Seat { p: V3; size: number }

/** One wall's plant as last built, and what it was built from. */
interface Kept { key: string; chunk: Chunk; seats: Seat[]; used: boolean }

/** Is wall k a living hedge? */
export const isHedge = (w: World, k: number): boolean => w.walls.type[k] === WALL.rock && w.walls.owner[k] !== TERRAIN && w.walls.els[k * N_EL + EL.life - 1] > 0;

/** Where wild thorns stood and were burnt or cut down, `since` s ago: charred ends beside the stones and scorched earth between. */
export interface Stubs { id: number; x1: number; y1: number; x2: number; y2: number; since: number }

export class Hedges {
  /** The flames, in the weapons' own fire. */
  readonly fire = new WeaponSurface();
  readonly blazes = new TickList<Blaze>((r) => r, () => HEALED + LONGEST / RUN);
  readonly blows = new TickList<Blow>((r) => r, () => SHAKE);
  /** The plant itself. */
  readonly plant = new ThicketMesh();
  private readonly kept = new Map<number, Kept>();

  afterStep(w: World): void {
    const tick = w.clock[0], wl = w.walls;
    if (this.blazes.length) { this.blazes.rewind(tick - 1); this.blazes.prune(tick); }
    if (this.blows.length) { this.blows.rewind(tick - 1); this.blows.prune(tick); }
    for (const e of w.events) {
      if (e.kind !== 'note' || e.ev !== EV.wallHit || !isHedge(w, e.who)) continue;
      const owner = wl.owner[e.who], born = wl.born[e.who];
      if (!this.blows.some((r) => r.owner === owner && r.born === born && tick - r.tick < SAME_BLOW && Math.hypot(r.x - e.x, r.y - e.y) < SAME_R))
        this.blows.push({ tick, owner, born, wall: e.who, x: e.x, y: e.y, amp: Math.min(0.6, 0.16 + 0.02 * (e.amount ?? 0)), to: this.away(w, e.who, e.x, e.y) });
      if (e.look !== EL.fire) continue;
      if (this.blazes.some((r) => r.owner === owner && r.born === born && tick - r.tick < SAME_T && Math.hypot(r.x - e.x, r.y - e.y) < SAME_R)) continue;
      this.blazes.push({ tick, owner, born, x: e.x, y: e.y });
    }
  }

  /** Which way a blow at (x, y) throws wall k: straight across it, away from the nearest body standing. */
  private away(w: World, k: number, x: number, y: number): [number, number] {
    const b = w.bodies, wl = w.walls, dx = wl.x2[k] - wl.x1[k], dz = wl.y2[k] - wl.y1[k], l = Math.hypot(dx, dz) || 1;
    let best = Infinity, side = 1;
    for (let i = 0; i < b.hp.length; i++) {
      const d = b.hp[i] > 0 ? Math.hypot(b.x[i] - x, b.y[i] - y) : Infinity;
      if (d < best) { best = d; side = (b.y[i] - y) * dx - (b.x[i] - x) * dz > 0 ? -1 : 1; }
    }
    return [-dz / l * side, dx / l * side];
  }

  rewind(tick: number): void { this.blazes.rewind(tick); this.blows.rewind(tick); }
  reset(): void { this.blazes.reset(); this.blows.reset(); this.kept.clear(); }

  /** Each frame: `begin` before the first `draw`, `finish` after the last. */
  begin(t: number): void { this.fire.begin(t); this.plant.begin(t); }
  finish(): void {
    for (const [k, r] of this.kept) if (r.used) r.used = false; else this.kept.delete(k);
    this.fire.finish(); this.plant.finish(); workAdd('hedge verts', this.plant.verts);
  }
  dispose(): void { this.fire.dispose(); this.plant.dispose(); }

  /** What is left of wild thorns. */
  stubs(w: World, B: Batch, s: Stubs, t: number, lights?: SpellLights | null): void { this.draw(w, B, -1 - s.id, t, 0.1, lights, s); }

  /** Draws wall k's thicket, and the fire on it, at time t (s). `hp` is its share of health. `gone`: it isn't there any more, and this is what is left of it. */
  draw(w: World, B: Batch, k: number, t: number, hp: number, lights?: SpellLights | null, gone?: Stubs): void {
    const wl = w.walls, ax = gone?.x1 ?? wl.x1[k], az = gone?.y1 ?? wl.y1[k], bx = gone?.x2 ?? wl.x2[k], bz = gone?.y2 ?? wl.y2[k], len = Math.hypot(bx - ax, bz - az), from = gone ? 0 : wl.born[k], age = gone ? 9 : t - from / 60, wild = !!gone || wl.owner[k] < 0;
    if (len < 0.001 || age <= 0) return;
    const dx = (bx - ax) / len, dz = (bz - az) / len, seed = k * 311 + from, mine = (r: { owner: number; born: number; tick: number }) => !gone && r.owner === wl.owner[k] && r.born === wl.born[k] && r.tick / 60 <= t;
    const midX = (ax + bx) / 2, midZ = (az + bz) / 2, fires = this.blazes.items.filter((r) => mine(r) && (wl.owner[k] >= 0 || Math.hypot(midX - r.x, midZ - r.y) < len)), blows = this.blows.items.filter((r) => mine(r) && t - r.tick / 60 < SHAKE && Math.hypot(midX - r.x, midZ - r.y) < REACH + len);
    // a spot along it: how much of its leaf stands, how hard it burns, how black its wood is
    const embers = gone && this.blazes.items.some((r) => r.owner < 0 && Math.hypot((ax + bx) / 2 - r.x, (az + bz) / 2 - r.y) < len) ? clamp(1 - gone.since / 6) : 0; // (what Fire didn't cut down doesn't glow)
    const spot = (along: number): Spot => {
      if (gone) return { leaf: 0, flame: 0.5 * embers * (0.6 + 0.4 * hash(seed + Math.round(along * 3))), char: 1 };
      let leaf = 1, flame = 0, char = 0;
      for (const r of fires) {
        const a = t - r.tick / 60 - Math.hypot(ax + dx * along - r.x, az + dz * along - r.y) / RUN;
        if (a <= 0 || a >= HEALED) continue;
        const back = clamp((a - SPROUT) / (HEALED - SPROUT));
        leaf = Math.min(leaf, a < SPROUT ? 1 - clamp((a - CATCH) / (BURNT - CATCH)) : back);
        flame = Math.max(flame, Math.min(1, a / 0.2) * clamp((BURNT + 0.5 - a) / 0.7));
        char = Math.max(char, clamp((a - 0.2) / 0.6) * (1 - back));
      }
      return { leaf, flame, char };
    };
    // the ground under its spine, and a little past its ends
    const floor = Array.from({ length: 9 }, (_, i) => { const a = -1 + (len + 2) * i / 8; return B.ground(ax + dx * a, az + dz * a); });
    const under = (along: number): number => { const x = Math.max(0, Math.min(7.999, (along + 1) / (len + 2) * 8)), i = Math.floor(x); return floor[i] + (floor[i + 1] - floor[i]) * (x - i); };
    const put = (p: V3): V3 => [ax + dx * p[0] - dz * p[1], under(p[0]) + p[2], az + dz * p[0] + dx * p[1]];   // p: along, out, up
    /** How far the blows throw a point (its place, its height): hardest where they landed and high up, leaves a beat late, dying away. */
    const shake = (x: number, z: number, h: number, leaf: boolean): [number, number] => {
      const along = (x - ax) * dx + (z - az) * dz, off = Math.abs((z - az) * dx - (x - ax) * dz);
      let sx = 0, sz = 0;
      for (const r of blows) {
        const d = Math.hypot(x - r.x, z - r.y), b = t - r.tick / 60 - d * 0.05 - (leaf ? 0.05 : 0);
        if (b <= 0 || d >= REACH) continue;
        const amp = r.amp * Math.min(1, b / 0.09) * Math.exp(-3.4 * b) * (1 - (d / REACH) ** 2) * Math.min(1.6, 0.15 + 0.5 * h) * (1 + 0.5 * off) * (leaf ? 1.15 : 1);
        const shove = amp * Math.cos(20 * b), jar = 0.45 * amp * Math.sin(27 * b + 2 * along);
        sx += r.to[0] * shove + dx * jar; sz += r.to[1] * shove + dz * jar;
      }
      return [sx, sz];
    };

    const M = this.plant, turn = (n: V3): V3 => { const l = Math.hypot(...n) || 1; return [(dx * n[0] - dz * n[1]) / l, n[2] / l, (dz * n[0] + dx * n[1]) / l]; };
    /** A limb through `pts` (along, out, up), `n` sided and lumpy, in bark. */
    const limb = (pts: V3[], radius: (u: number) => number, n: number, tint: V3, burn: number, glow: number, wild: number): void => {
      const J = pts.length - 1, round = Math.max(1, Math.round(radius(0) * 4)), grain = 0.42 * Math.min(2.4, 0.3 / radius(0));
      let prev = 0, run = hash(wild) * 5, s0: V3 = [0, 1, 0];
      for (let j = 0; j <= J; j++) {
        const a = pts[Math.max(0, j - 1)], b = pts[Math.min(J, j + 1)], u = j / J, rad = radius(u);
        const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], dl = Math.hypot(...d) || 1; d[0] /= dl; d[1] /= dl; d[2] /= dl;
        // carried along the limb, so its bark doesn't spin where it bends
        const k = s0[0] * d[0] + s0[1] * d[1] + s0[2] * d[2], e: V3 = [s0[0] - k * d[0], s0[1] - k * d[1], s0[2] - k * d[2]], el = Math.hypot(...e) || 1; s0 = [e[0] / el, e[1] / el, e[2] / el];
        const q: V3 = [d[1] * s0[2] - d[2] * s0[1], d[2] * s0[0] - d[0] * s0[2], d[0] * s0[1] - d[1] * s0[0]];
        if (j) run += Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1], pts[j][2] - pts[j - 1][2]) * grain;
        const first = M.verts;
        for (let i = 0; i <= n; i++) {
          const w2 = i / n * 6.28319, c = Math.cos(w2), f = Math.sin(w2), lobe = 1 + 0.17 * Math.sin(3 * w2 + 3.2 * u + wild) + 0.08 * Math.sin(5 * w2 - 7 * u + 2 * wild) + 0.1 * Math.sin(9 * u + wild) * Math.cos(w2);
          const nn: V3 = [s0[0] * c + q[0] * f, s0[1] * c + q[1] * f, s0[2] * c + q[2] * f], rr = rad * lobe, up = pts[j][2] + nn[2] * rr;
          const shade = (0.55 + 0.45 * clamp(up / 0.55)) * (0.85 + 0.15 * lobe);
          M.vert(put([pts[j][0] + nn[0] * rr, pts[j][1] + nn[1] * rr, Math.max(-0.02, up)]), turn(nn), i / n * round, run, [tint[0] * shade, tint[1] * shade, tint[2] * shade], BARK, burn, glow);
        }
        if (j) for (let i = 0; i < n; i++) { M.tri(prev + i, prev + i + 1, first + i + 1); M.tri(prev + i, first + i + 1, first + i); }
        prev = first;
      }
    };
    /** A hooked thorn on a limb at p, out along d and curving up. */
    const thorn = (p: V3, d: V3, size: number, burn: number): void => {
      const b: V3 = [-d[1], d[0], 0], bl = Math.hypot(b[0], b[1]) || 1, side: V3 = [b[0] / bl, b[1] / bl, 0], over: V3 = [-d[0] * d[2], -d[1] * d[2], 1 - d[2] * d[2]];
      let prev = 0;
      for (let j = 0; j < 3; j++) {
        const u = j / 2, w2 = size * 0.27 * (1 - u) ** 0.85, bend = size * 0.5 * u * u, first = M.verts, c: V3 = [p[0] + d[0] * size * u, p[1] + d[1] * size * u, p[2] + d[2] * size * u + bend];
        for (let i = 0; i <= 4; i++) {
          const a = i / 4 * 6.28319, ca = Math.cos(a), sa = Math.sin(a), nn: V3 = [side[0] * ca + over[0] * sa, side[1] * ca + over[1] * sa, over[2] * sa], tone = clamp(u * 1.35 - 0.1), POINT = wild ? WILD_POINT : HORN_POINT;
          M.vert(put([c[0] + nn[0] * w2, c[1] + nn[1] * w2, c[2] + nn[2] * w2 * 1.5]), turn(nn), 0, 0, [ROOT_HORN[0] + (POINT[0] - ROOT_HORN[0]) * tone, ROOT_HORN[1] + (POINT[1] - ROOT_HORN[1]) * tone, ROOT_HORN[2] + (POINT[2] - ROOT_HORN[2]) * tone], HORN, burn, 0);
        }
        if (j) for (let i = 0; i < 4; i++) { M.tri(prev + i, prev + i + 1, first + i + 1); M.tri(prev + i, first + i + 1, first + i); }
        prev = first;
      }
    };
    /** A knot of leaf cards growing out of a limb at p, facing out of the thicket (o). */
    const leaves = (id: number, p: V3, size: number, n: number, sp: Spot, fresh: number, deep: number, o: V3): void => {
      const stand = clamp((hp * 1.25 - hash(id + 1)) * 5) * clamp(sp.leaf * 1.5 - 0.5 * hash(id + 2)), hot = clamp(1.5 * sp.flame);
      if (stand < 0.04) return;
      const c = put(p);
      for (let i = 0; i < n; i++) {
        const q = (j: number) => hash(id + i * 23 + j), cell = deep < 1 ? (q(3) < 0.6 ? 2 : 0) : q(3) < 0.45 ? 0 : q(3) < 0.85 ? 1 : 3;
        // facing out and up and a little toward the camera, each turned its own way; it grows outward from the limb
        const roll = (i / n - 0.5) * 4.4 + 1.1 * (q(4) - 0.5), nx = 0.7 * o[0] + 0.8 * (q(6) - 0.5), ny = 0.6 * o[1] + 0.55 + 0.4 * (q(7) - 0.5), nz = 0.55 * o[2] + 0.55 + 0.5 * (q(8) - 0.5), nl = Math.hypot(nx, ny, nz);
        const N3: V3 = [nx / nl, ny / nl, nz / nl], kx = -N3[1] * N3[0], ky = 1 - N3[1] * N3[1], kz = -N3[1] * N3[2], kl = Math.hypot(kx, ky, kz) || 1, U: V3 = [kx / kl, ky / kl, kz / kl], R: V3 = [U[1] * N3[2] - U[2] * N3[1], U[2] * N3[0] - U[0] * N3[2], U[0] * N3[1] - U[1] * N3[0]];
        const cr = Math.cos(roll), sr = Math.sin(roll), A: V3 = [U[0] * cr + R[0] * sr, U[1] * cr + R[1] * sr, U[2] * cr + R[2] * sr], S2: V3 = [R[0] * cr - U[0] * sr, R[1] * cr - U[1] * sr, R[2] * cr - U[2] * sr];
        const L = size * (0.8 + 0.5 * q(9)) * stand * (1 - 0.3 * hot), low = cell === 2 ? -0.5 : -0.08, lift = 0.05 + 0.12 * i / n, u0 = (cell % 2) / 2 + 0.004, v0 = cell < 2 ? 0.504 : 0.004, flip = q(10) > 0.5;
        const sun = deep * (0.62 + 0.38 * clamp(p[2] / 1.5)) * (0.8 + 0.35 * q(11)), young = Math.max(fresh, q(12) > 0.84 ? 0.4 : 0), tint: V3 = [sun * (1 + (SPRING[0] - 1) * young), sun * (1 + (SPRING[1] - 1) * young), sun * (1 + (SPRING[2] - 1) * young)];
        const first = M.verts;
        for (let k2 = 0; k2 < 4; k2++) {
          const x = k2 % 2, y = k2 >> 1, a = (y + low) * L, b = (x - 0.5) * L;
          const nn: V3 = [N3[0] + 0.7 * (A[0] * (y - 0.3) + S2[0] * (x - 0.5)), N3[1] + 0.7 * (A[1] * (y - 0.3) + S2[1] * (x - 0.5)), N3[2] + 0.7 * (A[2] * (y - 0.3) + S2[2] * (x - 0.5))];
          M.vert([c[0] + A[0] * a + S2[0] * b + N3[0] * lift, Math.max(under(p[0]) + 0.02, c[1] + A[1] * a + S2[1] * b + N3[1] * lift), c[2] + A[2] * a + S2[2] * b + N3[2] * lift], nn, u0 + (flip ? 1 - x : x) * 0.492, v0 + y * 0.492, tint, CARD, hot, 0);
        }
        M.tri(first, first + 1, first + 3); M.tri(first, first + 3, first + 2);
      }
    };

    const born = clamp(age / 0.9), seats: Seat[] = [];
    const build = (): void => {
    const lerp = (a: V3, b: V3, u: number): V3 => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
    /** Which way is out of the thicket at p, in the world: off its spine, and up. */
    const outward = (p: V3): V3 => { const v = turn([0.25 * (p[0] - len / 2) / Math.max(1, len), p[1] * 1.6, 0.35 + 0.3 * p[2]]); return v; };

    /**
     * One thorny cane along `pts`, grown to `g` of its length: bark, thorns all round it, and sprays of leaves. `inner` is how deep in the
     * tangle it runs (0 on the outside, 1 in the dark of it).
     */
    const cane = (id: number, pts: V3[], g: number, thick: number, tint: V3, inner: number, thorns: number, sprays: readonly number[], spray: number, taper: number): void => {
      const r = (j: number) => hash(id + j), J = pts.length - 1, s = spot(clamp(pts[J >> 1][0] / len) * len);
      const path = (u: number): V3 => { const x = clamp(u) * J, j = Math.min(J - 1, Math.floor(x)); return lerp(pts[j], pts[j + 1], x - j); };
      // burnt or hurt, it breaks off short, and grows out again
      const keep = Math.min(1 - (0.05 + 0.3 * r(1)) * (1 - s.leaf) * s.char, r(2) > 1.3 * hp ? 0.25 + 0.4 * r(3) : 1), end = Math.min(g, keep);
      if (end < 0.04) return;
      const fat = (u: number) => thick * Math.min(1, 0.4 + g) * (1 - taper * u) * (1 - 0.94 * clamp((u * end - end + 0.16) / 0.16)), dark = 1 - 0.6 * inner;
      const n = Math.max(4, Math.ceil(J * end)), glow = s.char * clamp(1.2 * s.flame + 0.5 * (1 - s.leaf));
      limb(Array.from({ length: n + 1 }, (_, j) => path(end * j / n)), fat, 5, [tint[0] * dark, tint[1] * dark, tint[2] * dark], s.char, glow, id % 50);
      for (let q = 0; q < thorns; q++) {
        const u = (q + 0.3 + 0.5 * r(20 + q)) / thorns;
        if (u > end) break;
        const p = path(u), b = path(Math.min(1, u + 0.03)), d: V3 = [b[0] - p[0], b[1] - p[1], b[2] - p[2]], dl = Math.hypot(...d) || 1, a = 2.4 * q + 6.28 * r(40 + q);
        // square to the cane, each a turn further round it, and leaning out of the thicket
        let e: V3 = [Math.cos(a), Math.sin(a) + 0.9 * Math.sign(p[1] || 1), 0.45 + 0.4 * r(60 + q)];
        const k2 = (e[0] * d[0] + e[1] * d[1] + e[2] * d[2]) / (dl * dl); e = [e[0] - k2 * d[0], e[1] - k2 * d[1], e[2] - k2 * d[2]];
        const el = Math.hypot(...e) || 1; e = [e[0] / el, e[1] / el, e[2] / el];
        const rr = fat(u / end) * 0.6;
        thorn([p[0] + e[0] * rr, p[1] + e[1] * rr, p[2] + e[2] * rr], e, (0.16 + 0.1 * r(80 + q)) * (thick / 0.075) ** 0.6 * (1 - 0.35 * taper * u), s.char);
      }
      const fresh = Math.max(1 - born, s.char > 0 ? s.leaf * s.char : 0);
      for (const [q, u] of sprays.entries()) {
        const grow = clamp((g - u) / 0.12);
        if (grow > 0) leaves(id + 500 + q * 37, path(Math.min(u, end)), spray * (0.75 + 0.5 * r(100 + q)) * grow, inner > 0.5 ? 1 : 2, s, Math.max(fresh, taper > 0.6 ? 0.5 * u : 0), 1 - 0.45 * inner, outward(path(u)));
      }
      if (inner < 0.5) seats.push({ p: path(Math.min(r(4) > 0.4 ? 0.5 : 0.2, end)), size: 0.3 });
    };

    // hoops of cane, feet in the ground, looping through one another: along its front and its back, over its top, and through the dark inside
    const H = Math.max(3, Math.round(len * (wild ? 3.6 : HOOPS))), full = 0.75 + 0.25 * hp;
    for (let i = 0; i < H; i++) {
      const id = seed + i * 1013, r = (j: number) => hash(id + j), mid = (i + 0.5 + 0.7 * (r(5) - 0.5)) * len / H, kind = i % 4, side = kind < 2 ? (kind ? 1 : -1) : 0;
      const g0 = clamp((age - 0.02 - 0.3 * r(6)) / 0.5), g = 1 - (1 - g0) ** 2.4;
      if (g <= 0.02 || (gone && Math.abs(mid / len - 0.5) < 0.32)) continue;
      const over = kind === 2, S = over ? 0.5 + 0.12 * r(7) : 0.5 + 0.5 * r(7), tall = (over ? 1.75 + 0.55 * r(8) : side ? 1.15 + 0.95 * r(8) : 1.2 + 0.6 * r(8)) * full, skew = 0.7 * (r(9) - 0.5), flip = r(10) > 0.5 ? 1 : -1, wob = 6.28 * r(11), o0 = side * (0.34 + 0.16 * r(12)), lean = -side * 0.22 * r(13);
      // over the top it runs from front to back; the rest stand along the hedge, bellied out over their feet
      const pts = Array.from({ length: 17 }, (_, j): V3 => {
        const a = (-0.25 + 1.5 * j / 16) * Math.PI, x = -flip * S * Math.cos(a), h = tall * (0.414 + 0.586 * Math.sin(a)), u = h / tall, w2 = 0.07 * Math.sin(3 * a + wob);
        return over ? [mid + skew * Math.cos(a) * 1.3 + w2, x, h - 0.04] : [mid + x + skew * u * 0.6, o0 * (1 + 0.25 * Math.sin(Math.PI * u)) + lean * u + (side ? 0 : 0.5 * (r(14) - 0.5)) + w2 + 0.1 * Math.cos(a) * flip, h - 0.04];
      });
      const red = 0.85 + 0.35 * r(15);
      if (wild) { cane(id, pts, g, 0.16 + 0.09 * r(16), [WILD_WOOD[0] * red, WILD_WOOD[1] * red, WILD_WOOD[2] * red], kind === 3 ? 0.5 : 0, 4, !gone && r(17) > 0.72 ? [0.5] : [], 0.3, 0.3); continue; }
      cane(id, pts, g, 0.052 + 0.028 * r(16), [WOOD[0] * red, WOOD[1] * red, WOOD[2] * red], kind === 3 ? 1 : 0, kind === 3 ? 0 : 7, kind === 3 ? [0.35, 0.7] : over ? [0.24, 0.5, 0.76] : [0.2 + 0.2 * r(17), 0.62 + 0.2 * r(18)], 0.62, 0.15);
    }

    // a few long canes lash up out of it and hook over, every which way
    const W = gone ? 0 : Math.max(1, Math.round(len * (wild ? 0.9 : LASHES)));
    for (let i = 0; i < W; i++) {
      const id = seed + 77 + i * 1409, r = (j: number) => hash(id + j), a0 = (i + 0.5 + 0.5 * (r(5) - 0.5)) * len / W, g0 = clamp((age - 0.12 - 0.25 * r(6)) / 0.55), g = 1 - (1 - g0) ** 3;
      if (g <= 0.02) continue;
      // outward from the end it is nearest, and turn about to the front and the back
      const endward = clamp(Math.abs(a0 / len - 0.5) * 2 - 0.3) * Math.sign(a0 - len / 2), face = i % 2 ? 1 : -1, phi0 = Math.atan2(face * (0.35 + 0.5 * r(7)), endward * 2 + 2.4 * (r(8) - 0.5)), L = (2.7 + 0.9 * r(9)) * full, bend = 1.35 + 0.5 * r(10), step = L / 22;
      let p: V3 = [a0, -face * 0.12, -0.04];
      const pts: V3[] = [p];
      for (let j = 1; j <= 22; j++) {
        const u = j / 22, el = 1.5 - bend * u - 3.3 * u ** 5, phi = phi0 + 0.9 * (r(11) - 0.5) * u + 0.25 * Math.sin(5 * u + 6 * r(12));
        p = [p[0] + Math.cos(phi) * Math.cos(el) * step, p[1] + Math.sin(phi) * Math.cos(el) * step, p[2] + Math.sin(el) * step];
        pts.push(p);
      }
      if (wild) cane(id, pts, g, 0.17 + 0.04 * r(14), WILD_WOOD, 0, 6, [], 0, 0.72);
      else cane(id, pts, g, 0.082 + 0.022 * r(14), WOOD, 0, 11, [0.4, 0.55, 0.7, 0.84, 0.97], 0.36, 0.72);
    }

    // leaf all through the middle of it, dark, so nobody sees through; and the broken ground it stands in
    const D = wild ? 0 : Math.max(3, Math.round(len * 9));
    for (let i = 0; i < D; i++) {
      const id = seed + 5000 + i * 53, r = (j: number) => hash(id + j), a = (i + r(1)) * len / D, h = 0.1 + 1.25 * ((i * 0.618) % 1) * full, s = spot(a), grow = clamp((age - 0.1 - 0.25 * h) / 0.35), p: V3 = [a, 0.5 * (r(2) - 0.5), h];
      if (grow > 0) leaves(id + 20, p, 0.95 * grow, 2, s, Math.max(1 - born, s.char > 0 ? s.leaf * s.char : 0), 0.42, outward(p));
    }
    const E = Math.max(2, Math.round(len * 2.4)), open = clamp(age / 0.3), soil = wild ? WILD_SOIL : SOIL;
    for (let i = 0; i < E; i++) {
      const id = seed + 9000 + i * 211, r = (j: number) => hash(id + j), a0 = (i + 0.5) * len / E, o0 = 0.3 * (r(1) - 0.5), s = spot(a0), ring = M.verts;
      M.vert(put([a0, o0, 0.09]), [0, 1, 0], 0, 0, [soil[0] * 0.5, soil[1] * 0.5, soil[2] * 0.5], HORN, 0.3 * s.char, 0);
      for (let q = 0; q <= 18; q++) {
        const a = q / 18 * 6.28319, R = (0.3 + 0.2 * hash(id + q % 18)) * open * (gone ? 1.7 : 1) * (q % 2 ? 1 : 0.8), nn: V3 = [Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.8];
        for (const [m, h, c] of [[0.62, 0.05, soil], [1, 0.012, wild ? WILD_RIM : RIM]] as const) M.vert(put([a0 + Math.cos(a) * R * m * 0.85, o0 + Math.sin(a) * R * m * 1.25, h]), turn(nn), 0, 0, c, HORN, 0.3 * s.char, 0);
        if (q) { const v = ring + 1 + 2 * q; M.tri(ring, v - 2, v); M.tri(v - 2, v - 1, v + 1); M.tri(v - 2, v + 1, v); }
      }
      for (let q = 0; q < (wild ? 0 : 4); q++) {   // (clods: a wild one stands in smooth dark earth)
        const face = q % 2 ? 1 : -1, px = a0 + (r(140 + q) - 0.5) * 0.6, py = o0 + face * (0.48 + 0.24 * r(144 + q)), z = (0.05 + 0.07 * r(148 + q) ** 2) * open, tip = 0.9 * (r(152 + q) - 0.5), yaw = 3 * r(156 + q), tone = 0.5 + 0.22 * r(160 + q), cy = Math.cos(yaw), sy = Math.sin(yaw);
        for (const [nx, ny, nz] of [[0, 0, 1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]]) {
          const f1 = M.verts;
          for (let e = 0; e < 4; e++) {
            const x = e % 2 ? 1 : -1, y = e > 1 ? 1 : -1, bx2 = nx || x, by2 = ny || (nx ? x : y), bz2 = nz ? 1 : y, lx = bx2 * z * 1.3, ly = by2 * z, lz = bz2 * z * 0.6 + tip * lx;
            const nick = (n2: number) => 0.62 + 0.6 * hash(id + q * 11 + (bx2 > 0 ? 1 : 0) + (by2 > 0 ? 2 : 0) + (bz2 > 0 ? 4 : 0) + n2 * 97);
            M.vert(put([px + (lx * cy - ly * sy) * nick(1), py + (lx * sy + ly * cy) * nick(2), Math.max(0, z * 0.45 + lz * nick(3))]), turn([nx * cy - ny * sy, nx * sy + ny * cy, nz]), 0, 0, [tone * 1.1, tone * 0.6, tone * 0.45], HORN, 0.4 * s.char, 0);
          }
          M.tri(f1, f1 + 1, f1 + 3); M.tri(f1, f1 + 3, f1 + 2);
        }
      }
    }

    };

    // It is built only when it has changed: every frame as it grows, 20 times a second while it burns and sprouts again, and otherwise kept
    const alight = fires.some((r) => { const a = t - r.tick / 60, d = Math.hypot(midX - r.x, midZ - r.y); return a > (d - len) / RUN && a < HEALED + (d + len) / RUN; });
    const key = `${from}|${ax}|${az}|${bx}|${bz}|${Math.round(hp * 100)}|${age < GROWN ? t : embers > 0 ? Math.floor(t * 6) : alight ? Math.floor(t * 20 + k * 0.382) : 'still'}`, v0 = M.verts, c0 = M.corners;
    let kept = this.kept.get(k);
    if (kept?.key === key) M.paste(kept.chunk);
    else {
      build();
      M.each(v0, (pos, state, i) => { state[i] += 0.1 * Math.max(0, Math.min(3, pos[i + 1] - under((pos[i] - ax) * dx + (pos[i + 2] - az) * dz))); });
      this.kept.set(k, kept = { key, chunk: M.cut(v0, c0), seats, used: true });
      workAdd('hedge builds', 1);
    }
    kept.used = true;
    if (blows.length) M.each(v0, (pos, state, i) => {
      const kind = Math.round(state[i]), [x, z] = shake(pos[i], pos[i + 2], (state[i] - kind) * 10, kind === CARD);
      pos[i] += x; pos[i + 2] += z;
    });

    // leaves knocked loose by a blow, from the wall it struck
    for (const r of blows) if (r.wall === k) for (let i = 0; i < 9; i++) {
      const c = (j: number) => hash(r.tick * 3 + i * 17 + j), a = t - r.tick / 60, u = a / SHAKE, ang = 6.28 * c(1), sp = 0.5 + 1.3 * c(2), x = r.x + Math.cos(ang) * sp * a, z = r.y + Math.sin(ang) * sp * a, h = 0.9 + 1.2 * c(3) + 1.6 * a - 2.6 * a * a;
      if (h < 0.05 || r.amp < 0.05) continue;
      const y = B.ground(x, z) + h, sz = 0.3 * (1 - u * u), rot = 5 * a * (c(4) - 0.3) + 6 * c(4), tip = 4 * a + 6 * c(6), cr = Math.cos(rot) * sz, sr = Math.sin(rot) * sz, ct = Math.cos(tip), st = Math.sin(tip), first = M.verts;
      for (let k2 = 0; k2 < 4; k2++) { const p = k2 % 2 - 0.5, q = (k2 >> 1) - 0.5, e = (q * cr + p * sr); M.vert([x + p * cr - q * sr, y + e * ct, z + e * st], [0, 0.8, 0.6], 0.504 + (p + 0.5) * 0.492, 0.504 + (q + 0.5) * 0.492, [0.9, 0.95, 0.8], CARD, 0, 0); }
      M.tri(first, first + 1, first + 3); M.tri(first, first + 3, first + 2);
    }

    // the fire: tongues out of every mass of leaf and then out of the bare wood, facing the camera
    let hot = 0;
    kept.seats.forEach(({ p, size }, i) => {
      const s = spot(p[0]);
      if (s.flame <= 0.03) return;
      hot = Math.max(hot, s.flame);
      for (let q = 0; q < 2; q++) {
        const r = (j: number) => hash(seed + i * 57 + q * 19 + j), beat = t * (1.1 + 0.6 * r(1)) + r(2), f = beat % 1, turn = hash(Math.floor(beat) + i * 3 + q), swell = Math.sin(Math.PI * f) ** 0.6 * s.flame;
        const high = (0.8 + 1.1 * turn) * swell * (0.8 + 0.3 * p[2]), wide = (0.13 + 0.34 * size) * swell, c = put([p[0] + 0.4 * (turn - 0.5), p[1] + 0.3 * (r(4) - 0.5), Math.max(0, p[2] - 0.25)]);
        this.fire.patch(EL.fire, 9, 5, (u, v) => {
          const x = 2 * v - 1, half = wide * Math.sin(Math.PI * Math.min(1, 0.3 + 0.7 * u)) * (1 - 0.6 * u);
          return [[c[0] + half * x + 0.22 * u * u * Math.sin(5 * u - 8 * t + i), c[1] + high * u, c[2] + 0.3 + 0.12 * (1 - x * x)], 0.74 - 0.56 * u - 0.24 * x * x, s.flame * (1 - x ** 4) * (1 - u ** 3) * Math.min(1, 6 * u + 0.2)];
        });
      }
      const f = (t * 0.9 + hash(i + seed)) % 1;
      B.blob(B.glowBuf, ...put([p[0] + 0.4 * Math.sin(5 * f + i), p[1], p[2] + 0.4 + 1.8 * f]), 0.045, ORANGE, s.flame * Math.sin(Math.PI * f));
    });
    if (hot > 0) lights?.add((ax + bx) / 2, B.ground(ax, az) + 1.5, (az + bz) / 2, 0xff7a20, 9 * hot, 5.5);
  }
}

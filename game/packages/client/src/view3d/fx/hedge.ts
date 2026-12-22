/**
 * The living hedge (a rock wall with Life runes in it): stems and leaves over the cast stone of solid-walls.ts. How much of it
 * is in leaf is the wall's health, so blows tear gaps down to the stone and regrowth closes them with pale new shoots. Fire
 * runs along it from where it struck, low and quick, and leaves the leaves behind it charred until they recover.
 * why: code/2026-12-21-coat-and-hedge-looks
 */
import { EL, EV, MAX_WALLS, N_EL, WALL, workAdd, type World } from '@wizard-sim/sim';
import type { SpellLights } from './lights';
import type { V3 } from './math';
import type { Batch, RGB } from './standins-batch';
import { TickList } from './tick-list';
import { WeaponSurface } from './weapon-surface';

const hash = (n: number): number => { const x = Math.sin(n * 12.9898 + 3.7) * 43758.5453; return x - Math.floor(x); };
const clamp = (x: number): number => Math.max(0, Math.min(1, x));
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** How fast fire runs along the hedge (u/s), how long it burns at a spot (s), and when the char there has healed (s). */
const RUN = 2.6, BURN = 2, HEALED = 4.2;
/** Fire striking within this far (u) and this soon (ticks) of a blaze already running is the same blaze. */
const SAME_R = 0.9, SAME_T = 24;
/** The hedge's height (u), a little over the stone's; tufts of leaves along each u of it, and leaves in a tuft (the last three its heart). */
const TALL = 2.1, TUFTS = 31, LEAVES = 8;
/** Half the hedge's thickness at height h (u): just outside the stone's buttresses, drawn in over them. */
const thick = (h: number): number => 0.66 - 0.2 * clamp((h - 0.8) / 1.1);
const clampTo = (x: number, hi: number): number => Math.max(0, Math.min(hi, x));

const DARK: RGB = [0.018, 0.1, 0.022], LEAF: RGB = [0.07, 0.31, 0.035], SHOOT: RGB = [0.42, 0.86, 0.1], CHAR: RGB = [0.035, 0.018, 0.012];
const BARK: RGB = [0.1, 0.062, 0.028], ORANGE: RGB = [1.5, 0.24, 0.005];

/** Fire landing on a hedge: where, and which cast's wall (owner, born), so it runs over every segment of it. */
interface Blaze { tick: number; owner: number; born: number; x: number; y: number }

/** Is wall k a living hedge? */
export const isHedge = (w: World, k: number): boolean => w.walls.type[k] === WALL.rock && w.walls.owner[k] >= 0 && w.walls.els[k * N_EL + EL.life - 1] > 0;

export class Hedges {
  /** The flames, in the weapons' own fire. */
  readonly fire = new WeaponSurface();
  readonly blazes = new TickList<Blaze>((r) => r, () => HEALED + 4);

  afterStep(w: World): void {
    const tick = w.clock[0], wl = w.walls;
    if (this.blazes.length) { this.blazes.rewind(tick - 1); this.blazes.prune(tick); }
    for (const e of w.events) {
      if (e.kind !== 'note' || e.ev !== EV.wallHit || e.look !== EL.fire || !isHedge(w, e.who)) continue;
      const owner = wl.owner[e.who], born = wl.born[e.who];
      if (this.blazes.some((r) => r.owner === owner && r.born === born && tick - r.tick < SAME_T && Math.hypot(r.x - e.x, r.y - e.y) < SAME_R)) continue;
      this.blazes.push({ tick, owner, born, x: e.x, y: e.y });
    }
  }

  rewind(tick: number): void { this.blazes.rewind(tick); }
  reset(): void { this.blazes.reset(); }

  /** Each frame: `begin` before the first `draw`, `finish` after the last. */
  begin(t: number): void { this.fire.begin(t); }
  finish(): void { this.fire.finish(); }
  dispose(): void { this.fire.dispose(); }

  /** Draws wall k's leaves, and the fire on them, at time t (s). `hp` is its share of health. */
  draw(w: World, B: Batch, k: number, t: number, hp: number, lights?: SpellLights | null): void {
    const wl = w.walls, ax = wl.x1[k], az = wl.y1[k], bx = wl.x2[k], bz = wl.y2[k], len = Math.hypot(bx - ax, bz - az), age = t - wl.born[k] / 60;
    if (len < 0.001 || age <= 0) return;
    const dx = (bx - ax) / len, dz = (bz - az) / len, seed = k * 311 + wl.born[k], grown = clamp((age - 0.18) / 0.55);
    if (!grown) return;
    const fires = this.blazes.items.filter((r) => r.owner === wl.owner[k] && r.born === wl.born[k] && r.tick / 60 <= t);
    // flame and char `along` the segment: each blaze reaches a spot later the farther it is
    let last = NaN, was: [number, number] = [0, 0];   // the spot asked about last: a patch asks for each column ten times over
    const heat = (along: number): [number, number] => {
      if (along === last) return was;
      let flame = 0, char = 0;
      for (const r of fires) {
        const a = t - r.tick / 60 - Math.hypot(ax + dx * along - r.x, az + dz * along - r.y) / RUN;
        if (a <= 0) continue;
        flame = Math.max(flame, Math.min(1, a / 0.16) * clamp((BURN - a) / 0.5));
        char = Math.max(char, clamp((a - 0.45) / 0.7) * clamp((HEALED - a) / 1.4));
      }
      last = along;
      return was = [flame, char];
    };
    const at = (along: number, out: number, h: number): V3 => {
      const x = ax + dx * along - dz * out, z = az + dz * along + dx * out;
      return [x, B.ground(x, z) + h, z];
    };

    // stems weaving up both faces
    const low = 1 - 0.45 * (1 - hp);   // the stone sinks as it is hurt, and the hedge with it
    for (let i = 0, n = Math.max(2, Math.round(len * 1.6)); i < n * 2; i++) {
      const r = (j: number) => hash(seed + i * 37 + j), face = i % 2 ? 1 : -1, foot = (Math.floor(i / 2) + r(1)) * len / n;
      const line = Array.from({ length: 9 }, (_, j) => {
        const u = j / 8, h = TALL * low * (0.6 + 0.4 * r(2)) * grown * u;
        return at(clampTo(foot + 0.7 * (r(3) - 0.5) * u + 0.13 * Math.sin(7 * u + 6 * r(4)), len), face * (thick(h) + 0.03), h);
      });
      B.ribbon(B.solidBuf, line, 0.1, BARK, 1, BARK, 1, 0.04);
    }

    // tufts of leaves on the hull, each with its own share of health above which it stands
    const n = Math.round(len * TUFTS);
    workAdd('hedge leaves', n * LEAVES);
    const up: V3 = [0, 1, 0];
    for (let i = 0; i < n; i++) {
      const r = (j: number) => hash(seed + i * 53 + j), crown = i % 3 === 0;
      const over = hp * 1.1 - r(2), size = clamp(over * 5) * clamp(grown * 1.7 - r(3) * 0.7);
      if (size <= 0.03) continue;
      // spread evenly along the wall, jittered
      const along = ((i * 0.618 + 0.25 * r(1)) % 1) * len, char = fires.length ? heat(along)[1] : 0;
      const face = r(4) < 0.5 ? -1 : 1, h = (crown ? TALL * (0.86 + 0.15 * r(5)) : TALL * (0.1 + 0.82 * r(5))) * low, out = crown ? face * 0.28 * r(6) : face * (thick(h) + 0.04 * r(6));
      const c = at(along, out, h), tilt = crown ? 0.25 : 1;
      // outward from the hull, then two directions across it
      const nx = -dz * face * tilt, nz = dx * face * tilt, ny = crown ? 1 : 0.35, nl = Math.hypot(nx, ny, nz), N: V3 = [nx / nl, ny / nl, nz / nl];
      const S: V3 = [dx, 0, dz], T: V3 = [N[1] * S[2] - N[2] * S[1], N[2] * S[0] - N[0] * S[2], N[0] * S[1] - N[1] * S[0]];
      const fresh = hp < 0.985 ? clamp(1 - over * 2.6) : 0, turn = 6.28 * r(7), sway = 0.06 * Math.sin(1.7 * t + 2 * along + 6 * r(8));
      const tone = 0.7 + 0.6 * r(9), high = 0.55 + 0.6 * clamp(h / TALL);
      for (let q = 0; q < LEAVES; q++) {
        const rq = hash(seed + i * 53 + q * 7 + 20), inner = q >= LEAVES - 3, a = turn + q * (inner ? 2.1 : 6.28 / (LEAVES - 3)) + 0.5 * rq + sway;
        const lie = inner ? 0.55 : 1.15, L = (inner ? 0.23 : 0.33) * (0.8 + 0.4 * rq) * size * (1 - 0.4 * char), ca = Math.cos(a) * lie, sa = Math.sin(a) * lie;
        const dir = (e: 0 | 1 | 2) => N[e] * 0.6 + S[e] * ca + T[e] * sa + up[e] * 0.12;
        const d: V3 = [dir(0), dir(1), dir(2)], dl = Math.hypot(...d);
        const sx = -Math.sin(a), sy = Math.cos(a), W = L * 0.34, m = L * 0.48 / dl;
        const lift = inner ? 0.07 : 0;
        const root: V3 = [c[0] + N[0] * lift, c[1] + N[1] * lift, c[2] + N[2] * lift];
        const tip: V3 = [root[0] + d[0] / dl * L, root[1] + d[1] / dl * L, root[2] + d[2] / dl * L];
        const mid = (k2: number): V3 => [0, 1, 2].map((e) => root[e] + d[e] * m + (S[e] * sx + T[e] * sy) * W * k2 + N[e] * 0.035) as V3;
        // lit from above: a leaf that faces up is brighter, and the inner ones brighter than the ring under them
        const sun = high * tone * (0.62 + 0.5 * clamp(d[1] / dl)) * (inner ? 1.35 : 0.85);
        const base = mix(mix(DARK, LEAF, 0.45 + 0.55 * rq), SHOOT, Math.max(inner ? 0.14 : 0, 0.85 * fresh));
        const col = mix([base[0] * sun, base[1] * sun, base[2] * sun], CHAR, 0.92 * char), dim = (f: number): RGB => [col[0] * f, col[1] * f, col[2] * f];
        B.tri(B.solidBuf, root, mid(1), tip, dim(0.4), 1, dim(1.1), 1, dim(1.35), 1);
        B.tri(B.solidBuf, root, tip, mid(-1), dim(0.4), 1, dim(0.95), 1, dim(0.72), 1);
        // the last of the char still glows at its edge
        if (char > 0.5 && rq > 0.86) B.blob(B.glowBuf, ...tip, 0.035, ORANGE, (char - 0.5) * (0.6 + 0.4 * Math.sin(9 * t + i)));
      }
    }

    if (!fires.length) return;
    let lit = 0;
    // a band of flame along the top, two curtains deep: tongues rise and fall along it, and its foot sits down in the leaves
    const top = low * TALL;
    // it runs on through a joint with the next segment of the cast, and tapers off at an end
    const joined = (x: number, z: number): boolean => {
      for (let o = 0; o < MAX_WALLS; o++)
        if (o !== k && isHedge(w, o) && wl.born[o] === wl.born[k] && wl.owner[o] === wl.owner[k] && (Math.hypot(wl.x1[o] - x, wl.y1[o] - z) < 0.1 || Math.hypot(wl.x2[o] - x, wl.y2[o] - z) < 0.1)) return true;
      return false;
    };
    const openA = !joined(ax, az), openB = !joined(bx, bz), from = openA ? 0 : -0.12, to = openB ? len : len + 0.12;   // lapped at a joint, where the wall turns
    for (const side of [-1, 1])
      this.fire.patch(EL.fire, Math.max(6, Math.round(len * 9)), 9, (u, v) => {
        const along = from + (to - from) * u, end = Math.min(1, openA ? 0.15 + along / 0.5 : 1, openB ? 0.15 + (len - along) / 0.5 : 1), flame = heat(along)[0] * end;
        const q = ax + dx * along + 0.8 * (az + dz * along) + side * 7.3;
        const tongue = 0.5 + 0.5 * Math.sin(4.3 * q - 5 * t + 1.7 * Math.sin(1.9 * q + 3.1 * t)), fine = 0.5 + 0.5 * Math.sin(10.7 * q + 9 * t + 2 * Math.sin(3.9 * q - 6 * t));
        const tall = flame * (0.75 + 0.85 * tongue ** 1.6 + 0.25 * fine);
        lit = Math.max(lit, flame);
        return [at(along + 0.2 * Math.sin(3.3 * q - 7 * t) * flame * v * v, side * (0.42 - 0.3 * v), top * 0.76 + tall * v), 0.8 - 0.68 * v, Math.min(1, flame * 1.3) * (1 - v ** 4) * Math.min(1, 0.1 + 4 * v) * (end < 1 ? end * end : 1)];
      });
    // tongues licking up its faces, and embers off the top
    for (let i = 0, m = Math.max(2, Math.round(len * 3)); i < m; i++) {
      const r = (j: number) => hash(seed + i * 29 + j), along = (i + r(1)) * len / m, [flame] = heat(along);
      if (flame <= 0.02) continue;
      const f = (t * (1.1 + 0.6 * r(2)) + r(3)) % 1, face = i % 2 ? 1 : -1, h0 = top * (0.05 + 0.35 * r(4)), tall = flame * (0.65 + 0.5 * r(6)) * (0.6 + 0.4 * Math.sin(Math.PI * f)), wide = 0.26 * flame;
      this.fire.patch(EL.fire, 8, 4, (u, v) => {
        const w = wide * Math.sin(Math.PI * Math.min(1, 0.2 + 0.8 * u)) * (1 - 0.4 * u), s = 2 * v - 1;
        return [at(along + w * s + 0.12 * u * Math.sin(6 * u - 10 * t + i), face * (thick(h0) + 0.14), h0 + tall * u), 0.8 - 0.62 * u, flame * (1 - s ** 4) * (1 - u ** 3)];
      });
      B.blob(B.glowBuf, ...at(along + 0.25 * Math.sin(5 * f + i), face * 0.2, top + 0.2 + 1.4 * f), 0.045, ORANGE, flame * Math.sin(Math.PI * f));
    }
    if (lit > 0) lights?.add((ax + bx) / 2, B.ground(ax, az) + 1.5, (az + bz) / 2, 0xff7a20, 8 * lit, 5);
  }
}

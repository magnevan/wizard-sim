import { Color, SkinnedMesh, Vector3 } from 'three';
import { simX, simY } from '../scene-map';
import { ARMS, EL, MAX_SEATS, N_EL, PF, SHAPES, TAP, elementName, heavyCharge, type World } from '@wizard-sim/sim';
import { extrasOf } from '../../art/accent';
import { blowEls } from '../../art/infuse';
import type { Batch, RGB } from './standins-batch';
import type { Pal, StandinFrame } from './standins';
import { TickList } from './tick-list';

type Point = [number, number, number];
type Palette = (el: number) => Pal;
const tau = 2 * Math.PI,
  white: RGB = [1, 1, 1];
const noise = (n: number) => {
  const v = Math.sin(71.47 * n) * 9712;
  return v - Math.floor(v);
};
const path = (n: number, fn: (u: number) => Point) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));
const material = (el: number, counts: Uint8Array, i: number) =>
  el === EL.sigil ? el : blowEls(el, extrasOf(counts, i, el))[0] || el;

// A dark back on the bright paving, a coloured penumbra and a tapering hot edge.
function stroke(b: Batch, pts: Point[], p: Pal, width: number, a: number, end = 1) {
  b.ribbon(b.tintBuf, pts, width * 1.8, p.deep, a, p.mid, a, width * end * 1.8);
  b.ribbon(b.glowBuf, pts, width * 2.8, p.mid, a * 0.45, p.mid, a * 0.2, width * end * 2);
  b.ribbon(b.glowBuf, pts, width * 0.65, p.light, a, white, a, width * end * 0.5);
}

function spark(b: Batch, c: Point, p: Pal, r: number, a: number) {
  b.blob(b.tintBuf, ...c, r * 1.4, p.deep, 0.75 * a);
  b.blob(b.glowBuf, ...c, r * 2, p.mid, a);
  b.blob(b.glowBuf, ...c, r * 0.72, white, a);
}

// A cut crystal with an off-centre ridge, rotating around its flight axis.
function spike(b: Batch, [x, h, y]: Point, dx: number, dy: number, r: number, len: number, roll: number, p: Pal) {
  const tip: Point = [x + dx * len * 0.32, h, y + dy * len * 0.32];
  const tail: Point = [x - dx * len * 0.68, h, y - dy * len * 0.68];
  const rim = path(5, (u) => {
    const a = u * tau + roll,
      s = Math.cos(a) * r;
    return [x - dy * s - dx * len * 0.25, h + r * Math.sin(a), y + dx * s - dy * len * 0.25];
  });
  for (let j = 0; j < 5; j++) {
    const c = [p.light, p.deep, p.mid, white, p.deep][j];
    b.tri(b.solidBuf, rim[j], rim[j + 1], tip, c, 1, c, 1, p.light);
    b.tri(b.solidBuf, rim[j + 1], rim[j], tail, c, 1, p.deep, 1, p.mid);
  }
}

function shower(b: Batch, [x, h, y]: Point, el: number, p: Pal, k: number, size: number, seed: number) {
  const fade = 1 - k,
    stone = el === EL.earth,
    frost = el === EL.cold || el === EL.ice;
  for (let j = 0; j < 14; j++) {
    const a = j * 2.4 + seed,
      dx = Math.cos(a),
      dy = Math.sin(a);
    const d = size * (0.25 + noise(j + seed)) * (1 - fade * fade);
    const z = h + k * (noise(j + 17) * 2.8 - 0.35) - k * k * (stone ? 3 : el === EL.fire || el === EL.life ? 0.2 : 1.7);
    const c: Point = [x + dx * d, Math.max(0.07, z), y + dy * d],
      r = (0.06 + noise(j + 3) * 0.09) * fade;
    if (stone) b.ball(...c, r * 1.45, j % 2 ? p.mid : p.light, true, undefined, 1, a + k * 6);
    else if (frost) spike(b, c, dx, dy, r * 0.65, r * 3.8, a + k * 4, p);
    else if (el === EL.water) b.ball(...c, r * 0.8, j % 3 ? p.mid : p.light);
    else stroke(b, [c, [c[0] - dx * r * 2, c[1] - r, c[2] - dy * r * 2]], p, r * 0.7, fade, 0);
  }
}

interface Trace {
  tick: number;
  move: string;
  el: number;
  tint: number;
  x: number;
  y: number;
  face: number;
  reach: number;
  life: number;
}

/** Only moves and contacts need history. All holds, conjures and flying geometry follow the world directly. */
export class WeaponFx {
  readonly traces = new TickList<Trace>(
    (r) => r,
    (r) => r.life + 0.1,
  );
  constructor(private pal: Palette) {}

  afterStep(w: World) {
    const tick = w.clock[0],
      s = w.seats,
      m = w.missiles;
    if (this.traces.length) {
      this.traces.rewind(tick - 1);
      this.traces.prune(tick);
    }
    for (const e of w.events) {
      const move = e.text ?? '';
      if (e.kind === 'move' && /^(strike|sweep|dash|lash)$/.test(move)) {
        const el = e.look || (s.wand[e.who] ? EL.sigil : 0);
        if (!el) continue;
        const dx = (e.x2 ?? e.x) - e.x,
          dy = (e.y2 ?? e.y) - e.y;
        const tint = material(el, s.weaponEls, e.who);
        const life = move === 'sweep' ? 0.53 : el === EL.earth ? 0.55 : el === EL.life ? 0.27 : 0.35;
        this.traces.push({ tick, move, el, tint, x: e.x, y: e.y, face: Math.atan2(dy, dx), reach: Math.hypot(dx, dy), life });
        for (const hit of w.events) {
          if ((hit.kind === 'hit' || hit.kind === 'heal') && hit.src === e.who && hit.look === e.look)
            this.contact(tick, hit.x, hit.y, el, tint);
        }
      }
      if (e.kind === 'fizzle' || e.kind === 'hit') {
        for (let j = 0; j < m.alive.length; j++) {
          if (
            e.kind === 'fizzle'
              ? m.alive[j] || m.owner[j] !== e.who || m.x[j] !== e.x || m.y[j] !== e.y
              : !m.alive[j] ||
                !m.pierce[j] ||
                m.owner[j] !== e.src ||
                m.lastHit[j] !== e.who ||
                Math.hypot(e.x - m.x[j], e.y - m.y[j]) > m.r[j] + w.bodies.r[e.who] + 0.4
          )
            continue;
          const el = shotKind(w, j);
          if (!el) continue;
          this.contact(tick, e.x, e.y, el, material(el, m.els, j), el === EL.ice && m.type[j] === 0);
          break;
        }
      }
    }
  }

  private contact(tick: number, x: number, y: number, el: number, tint: number, split = false) {
    this.traces.push({ tick, x, y, el, tint, move: split ? 'split' : 'hit', face: 0, reach: 0, life: split ? 0.5 : 0.32 });
  }

  draw(b: Batch, w: World, f: StandinFrame, at: (i: number) => [number, number]) {
    for (const r of this.traces.items) {
      const k = (f.t - r.tick / 60) / r.life;
      if (k < 0 || k >= 1) continue;
      const p = this.pal(r.tint);
      if (r.move === 'hit' || r.move === 'split') {
        const c: Point = [r.x, b.ground(r.x, r.y) + 1, r.y];
        shower(b, c, r.el, p, k, r.move === 'split' ? 2.1 : 1, r.tick);
        spark(b, c, p, 0.76 * (1 - k), 1 - k);
        f.lights?.add(...c, new Color(...p.mid), 5 * (1 - k), 3);
      } else swing(b, r, p, k);
    }
    const s = w.seats;
    for (let i = 0; i < MAX_SEATS; i++) {
      const el = s.weapon[i] || (s.wand[i] ? EL.sigil : 0);
      if (!s.active[i] || !el || w.bodies.downed[i]) continue;
      const [x, y] = at(i),
        g = b.ground(x, y),
        t = f.t;
      const age = t - s.wandBorn[i] / 60;
      if (el !== EL.life && el !== EL.sigil && age >= 0.55 && s.handT[i] <= TAP && !s.specT[i]) continue;
      const p = this.pal(material(el, s.weaponEls, i)),
        hand: Point = f.castAt?.(i) ?? [x, g + 1.3, y];
      if (el === EL.life || el === EL.sigil) {
        // These two equips have no rigid carrier. Use the same skinned surface as the ward.
        const mesh = f.wardMesh?.(i);
        const palm = (name: string): Point => {
          const bone = mesh instanceof SkinnedMesh ? mesh.skeleton.getBoneByName(name) : null;
          if (!bone) return hand;
          const pos = bone.getWorldPosition(new Vector3());
          return [simX(pos.x), pos.y, simY(pos.z)];
        };
        if (el === EL.life) {
          for (const name of ['LeftHand', 'RightHand']) {
            const c = palm(name);
            spark(b, c, p, 0.36 + 0.04 * Math.sin(5 * t), 0.9);
            b.ball(...c, 0.14, this.pal(EL.life).light);
          }
        } else {
          const c = palm('RightHand'),
            a = Math.atan2(s.aimY[i], s.aimX[i]);
          const tip: Point = [c[0] + 0.58 * Math.cos(a), c[1] + 0.64, c[2] + 0.58 * Math.sin(a)];
          stroke(b, [c, tip], p, 0.105, 1, 0.55);
          stroke(
            b,
            path(4, (u) => [tip[0] + 0.24 * Math.cos(tau * u + t), tip[1] + 0.27 * Math.sin(tau * u + t), tip[2]]),
            p,
            0.075,
            1,
          );
          spark(b, tip, p, 0.21, 0.95);
        }
      }
      if (age >= 0 && age < 0.55) {
        const k = age / 0.55,
          seal = this.pal(EL.sigil);
        for (let j = 0; j < 3; j++) {
          const pts = path(18, (u) => {
            const a = (j * tau) / 3 + u * 2.6 + k * 4,
              d = (1.5 - u * 0.8) * (1 - k);
            return [hand[0] + Math.cos(a) * d, hand[1] + (u - 0.5) * 2.4 * (1 - k), hand[2] + Math.sin(a) * d];
          });
          stroke(b, pts, j === 0 ? p : seal, 0.15, 1 - k * k, 0.15);
        }
        spark(b, hand, p, 0.75 * Math.sin(k * Math.PI), 1 - k * k);
        b.circle(b.glowBuf, x, y, 1.25 * (1 - k), 0.09, seal.light, 1 - k);
        f.lights?.add(...hand, new Color(...p.mid), 6 * (1 - k), 4);
      }
      if (s.handT[i] > TAP && el !== EL.life) {
        const q = heavyCharge(s.handT[i]);
        spark(b, hand, p, 0.32 + q * 0.4, 0.9);
        for (let j = 0; j < 3; j++)
          stroke(
            b,
            path(10, (u) => {
              const a = t * 6 + (j * tau) / 3 + u * 1.9,
                d = 0.85 - 0.48 * q;
              return [hand[0] + Math.cos(a) * d, hand[1] + Math.sin(a) * d, hand[2] + 0.2 * Math.cos(a * 2)];
            }),
            p,
            0.07 + 0.06 * q,
            0.95,
            0.1,
          );
      }
      const l = s.linkTo[i];
      if (l >= 0 && w.bodies.kind[l]) {
        const [lx, ly] = at(l),
          h = b.ground(lx, ly) + 1.2,
          green = this.pal(EL.life);
        const point = (u: number, j: number): Point => {
          const a = u * 9 - t * 7 + j * Math.PI,
            d = Math.sin(u * Math.PI);
          return [
            hand[0] + (lx - hand[0]) * u,
            hand[1] + (h - hand[1]) * u + d * (0.34 + 0.15 * Math.cos(a)),
            hand[2] + (ly - hand[2]) * u + d * 0.19 * Math.sin(a),
          ];
        };
        for (let j = 0; j < 2; j++)
          stroke(
            b,
            path(24, (u) => point(u, j)),
            green,
            0.11,
            0.95,
            0.65,
          );
        for (let j = 0; j < 4; j++) spark(b, point((t * 0.95 + j / 4) % 1, j), green, 0.2, 0.95);
      }
      if (s.specT[i] > 0) channel(b, x, g, y, s.specT[i] / 60, el, this.pal(el));
    }
  }
}

function channel(b: Batch, x: number, g: number, y: number, t: number, el: number, p: Pal) {
  const mend = el === EL.life,
    radius = mend ? ARMS.auraRange : 1.55,
    fade = Math.min(1, t * 5);
  if (mend) {
    b.ring(b.tintBuf, x, y, radius * 0.7, radius, p.mid, 0, p.deep, 0.42 * fade);
    b.circle(b.glowBuf, x, y, radius, 0.085, p.light, 0.85 * fade);
    const f = t % 1;
    b.circle(b.glowBuf, x, y, radius * f, 0.16, p.light, (1 - f) * fade);
  }
  for (let j = 0; j < (mend ? 18 : 9); j++) {
    const u = (noise(j) + t * 0.78) % 1,
      a = j * 2.4 + t * (mend ? 0.45 : 1.9);
    const d = radius * (mend ? 0.92 + 0.08 * u : 1 - u),
      h = g + (mend ? u : 1.6 * u);
    const c: Point = [x + d * Math.cos(a), h, y + d * Math.sin(a)],
      k = Math.sin(Math.PI * u) * fade;
    if (mend) {
      for (const dx of [0, 0.14])
        stroke(
          b,
          [
            [c[0] - dx, h - 0.14 + dx, c[2]],
            [c[0] + dx, h + 0.14 - dx, c[2]],
          ],
          p,
          0.065,
          k,
        );
    } else {
      stroke(
        b,
        path(10, (v) => {
          const r = d + v * 0.68;
          return [x + r * Math.cos(a - v * 0.65), h * (1 - v * 0.35) + g * v * 0.35, y + r * Math.sin(a - v * 0.65)];
        }),
        p,
        0.13,
        k,
        0,
      );
      spark(b, c, p, 0.24, k);
    }
  }
}

function swing(b: Batch, r: Trace, p: Pal, k: number) {
  const { x, y, face, reach, el, move } = r,
    g = b.ground(x, y),
    fade = 1 - k;
  const point = (d: number, s: number, h: number): Point => [
    x + Math.cos(face) * d - Math.sin(face) * s,
    g + h,
    y + Math.sin(face) * d + Math.cos(face) * s,
  ];
  const sweep = move === 'sweep',
    stone = el === EL.earth;
  if (!sweep && (el === EL.water || el === EL.cold || el === EL.life || move === 'lash')) {
    const dash = move === 'dash',
      fork = el === EL.water;
    for (let j = -1; j <= 1; j++) {
      const pts = path(15, (u) => {
        const d = reach * (1 - u * fade),
          s = j * (fork ? 0.33 : dash ? 0.42 : 0.22);
        return point(d, s + Math.sin(u * 6) * s * u, 1.2 + Math.sin(u * Math.PI) * (el === EL.life ? 0.5 : 0.12) + j * 0.09);
      });
      stroke(b, pts, p, j === 0 ? 0.23 : 0.11, fade, 0);
    }
    if (dash || fork) shower(b, point(reach, 0, 1.15), el, p, k, 0.72, r.tick);
    return;
  }
  const half = sweep ? Math.PI : tau * ((ARMS.blowHalf as Record<string, number>)[elementName(el)] ?? SHAPES.swingHalfAngle);
  const n = sweep ? 54 : 24;
  const edge = (u: number, inner: number): Point => {
    const a = face + (u * 2 - 1) * half + (sweep ? k * 4 : 0);
    const d = reach * (1 - inner * 0.42 * Math.sin(Math.PI * u) * fade);
    const z = stone ? 0.18 : 1.05 + 0.35 * Math.sin(a - face + k * 2);
    return [
      x + d * Math.cos(a),
      g + z + inner * 0.16 + (el === EL.lightning ? 0.23 * (noise(Math.round(u * n) + Math.floor(k * 6)) - 0.5) : 0),
      y + d * Math.sin(a),
    ];
  };
  if (!stone) {
    for (let i = 0; i < n; i++) {
      const u = i / n,
        v = (i + 1) / n;
      b.tri(b.tintBuf, edge(u, 0), edge(v, 0), edge(v, 1), p.mid, 0.92 * fade, p.deep, 0.88 * fade, p.deep, 0);
      b.tri(b.tintBuf, edge(u, 0), edge(v, 1), edge(u, 1), p.mid, 0.92 * fade, p.deep, 0, p.deep, 0);
    }
  }
  stroke(
    b,
    path(n, (u) => edge(u, 0)),
    p,
    stone ? 0.24 : 0.18,
    fade,
    0.24,
  );
  for (let i = 0; i < n; i++) {
    const u = i / n,
      c = edge(u, 0),
      a = face + (2 * u - 1) * half;
    if (stone) {
      const d = reach * (0.54 + noise(i) * 0.46);
      const px = x + Math.cos(a) * d,
        py = y + Math.sin(a) * d;
      b.strip(b.tintBuf, x, y, px, py, 0.07, p.deep, fade);
      b.ball(
        px,
        g + Math.sin(k * Math.PI) * noise(i + 4) * 0.68,
        py,
        fade * (0.1 + 0.25 * noise(i + 8)),
        i % 3 ? p.mid : p.light,
        true,
        undefined,
        1,
        i + k * 4,
      );
    } else if (el === EL.fire) {
      flame(b, c, p, fade, i + k * 0.5, -Math.sin(a), Math.cos(a), i);
    } else if (el === EL.water) {
      const drift = noise(i + 1) * k * 0.53;
      b.ball(
        c[0] + drift * Math.cos(a),
        c[1] + Math.sin(k * Math.PI) * noise(i) * 0.9,
        c[2] + drift * Math.sin(a),
        (0.035 + 0.13 * noise(i + 5)) * fade,
        i % 3 ? p.light : p.mid,
      );
    } else if (i % 4 === 0) spark(b, c, p, 0.21, fade);
  }
  if (el === EL.lightning && !sweep)
    stroke(
      b,
      path(15, (u) => point(u * reach, Math.sin(u * 7) * 0.45, 1.2 + 0.25 * noise(u + k))),
      p,
      0.17,
      fade,
      0.45,
    );
}

// Weapon shots override the spell missile speed. Payload and type exclude ordinary enemy bolts.
function shotKind(w: World, j: number) {
  const m = w.missiles;
  if (m.flags[j] & PF.pin) return EL.cold;
  const speed = Math.hypot(m.vx[j], m.vy[j]);
  if (m.els[j * N_EL + EL.ice - 1] && Math.abs(speed - ARMS.arrowSpeed) < 0.05) return EL.ice;
  if (m.type[j] === 0 && m.els[j * N_EL + EL.arcane - 1] && Math.abs(speed - ARMS.boltSpeed) < 0.05 && m.owner[j] < MAX_SEATS)
    return EL.arcane;
  return 0;
}

export function weaponShot(b: Batch, w: World, j: number, f: StandinFrame, pal: Palette) {
  const el = shotKind(w, j);
  if (!el) return false;
  const m = w.missiles,
    p = pal(material(el, m.els, j)),
    r = m.r[j],
    t = f.t;
  const sp = Math.hypot(m.vx[j], m.vy[j]) || 1,
    dx = m.vx[j] / sp,
    dy = m.vy[j] / sp;
  const x = m.x[j] + (m.vx[j] * f.alpha) / 60,
    y = m.y[j] + (m.vy[j] * f.alpha) / 60,
    h = b.ground(x, y) + 1.25;
  const c: Point = [x, h, y],
    len = el === EL.cold ? 2.5 : r * 7;
  b.strip(b.tintBuf, x, y, x - dx * len, y - dy * len, r * 1.6, p.deep, 0.52, p.mid, 0);
  stroke(b, [c, [x - dx * len * 1.5, h, y - dy * len * 1.5]], p, r * 1.45, 0.85, 0);
  if (el === EL.arcane) {
    spark(b, c, p, r * 2, 1);
    b.ball(...c, r, p.light);
    f.lights?.add(...c, new Color(...p.mid), 3, 3);
  } else spike(b, c, dx, dy, r, len, t * 11, p);
  if (el === EL.arcane || m.pierce[j] || m.type[j] === 0) {
    for (const side of [-1, 1])
      stroke(
        b,
        path(18, (u) => {
          const a = u * 9 - t * 12,
            d = side * r * (1.4 - u);
          return [x - dx * u * len - dy * d * Math.sin(a), h + d * Math.cos(a), y - dy * u * len + dx * d * Math.sin(a)];
        }),
        p,
        r * 0.42,
        0.95,
        0,
      );
  }
  return true;
}

export function weaponWave(b: Batch, w: World, j: number, t: number, pal: Palette) {
  const v = w.waves,
    x = v.x[j],
    y = v.y[j],
    dx = v.dx[j],
    dy = v.dy[j],
    half = v.half[j],
    d = v.travelled[j];
  const el = v.range[j] === ARMS.quakeRange ? EL.earth : v.range[j] === ARMS.tideRange ? EL.water : EL.fire;
  const p = pal(material(el, v.els, j)),
    fade = Math.min(1, (v.range[j] - d) * 2);
  const point = (back: number, side: number, h: number): Point => {
    const a = x - dx * back - dy * side,
      c = y - dy * back + dx * side;
    return [a, b.ground(a, c) + h, c];
  };
  if (el === EL.earth) {
    for (let i = 0; i < d * 4; i++) {
      const back = d - i * 0.25,
        s = (noise(i) - 0.5) * half;
      const a = point(back, s, 0),
        c = point(back + 0.25, (noise(i - 1) - 0.5) * half, 0);
      b.strip(b.tintBuf, a[0], a[2], c[0], c[2], 0.27, p.deep, fade);
      const k = Math.max(0, 1 - back / 3) * fade;
      if (k > 0)
        b.ball(
          ...point(back, s, k * (0.25 + noise(i + 5) * 0.6)),
          0.37 * k,
          i % 3 ? p.mid : p.light,
          true,
          undefined,
          1,
          i + back,
        );
    }
    return;
  }
  const fire = el === EL.fire;
  const crest = (u: number, back: number): Point => {
    const s = 2 * u - 1,
      h = (1 - s * s) * (0.9 + 0.14 * Math.sin(24 * u + t * 17));
    return point(0.48 * s * s + back, s * half, 0.12 + h * (1 - back));
  };
  // A continuous rolling face, breaking up into spray or flame behind its lip.
  const lip = path(32, (u) => crest(u, 0));
  for (let i = 0; i < 32; i++) {
    const u = i / 32,
      v = (i + 1) / 32;
    b.quad(b.tintBuf, lip[i], lip[i + 1], crest(v, 1), crest(u, 1), p.mid, fade, p.deep, 0.18 * fade);
    b.quad(
      b.tintBuf,
      lip[i],
      lip[i + 1],
      point(0, v * 2 * half - half, 0.05),
      point(0, u * 2 * half - half, 0.05),
      p.light,
      0.78 * fade,
      p.deep,
      0.85 * fade,
    );
  }
  b.ribbon(b.veilBuf, lip, 0.72, p.mid, 0.9 * fade);
  b.ribbon(b.glowBuf, lip, 0.09, p.light, fade);
  for (let i = 0; i < 52; i++) {
    const u = noise(i + 2),
      a = (t * 2 + noise(5 * i)) % 1,
      c = crest(u, a);
    if (fire) {
      c[1] += a * 0.52;
      flame(b, c, p, fade * (1 - a * a), i + t, -dx, -dy, i);
    } else {
      c[1] += a * (1.65 - 1.65 * a);
      const r = (0.035 + 0.12 * noise(i + 1)) * (1 - a) * fade;
      b.ball(...c, r, i % 3 ? p.light : white);
      b.ribbon(b.veilBuf, [c, crest(u, Math.min(1, a + 0.32))], r * 3, p.light, 0.75 * fade, p.mid, 0, 0);
    }
  }
}

function flame(b: Batch, c: Point, p: Pal, fade: number, phase: number, dx: number, dy: number, i: number) {
  const h = (0.28 + 0.97 * noise(i + 6)) * Math.sqrt(fade),
    a = phase * 8,
    w = 0.26 + 0.47 * noise(i + 8);
  const tongue = path(6, (u) => {
    const d = h * u * (0.48 + 0.22 * Math.cos(a)),
      bend = h * u * 0.19 * Math.sin(a + u * 7);
    return [c[0] + dx * d - dy * bend, c[1] + h * u, c[2] + dy * d + dx * bend];
  });
  b.ribbon(b.veilBuf, tongue, w, p.deep, 0.87 * fade, p.mid, 0, 0.05);
  b.ribbon(b.veilBuf, tongue, w * 0.68, p.mid, fade, p.mid, 0.33 * fade, 0.01);
  b.ribbon(b.veilBuf, tongue, w * 0.23, p.light, fade, p.mid, 0, 0);
  if (i % 4 === 0) b.blob(b.glowBuf, ...tongue[6], 0.06, p.light, fade);
}

import { Color, SkinnedMesh, Vector3 } from 'three';
import { simX, simY } from '../scene-map';
import {
  ARMS,
  chainAt,
  FRONT_KIND,
  CELL,
  SURF,
  SURFACE,
  EL,
  EV,
  HIT_KIND,
  MAX_BODIES,
  MAX_SEATS,
  N_EL,
  PF,
  RHYTHM,
  SHAPES,
  TAP,
  weaponKey,
  BLOW_SWEEP,
  blowKey,
  heavyCharge,
  siphonTarget,
  sweepFling,
  sweepTurn,
  type World,
  GUARD_EL,
  anyRunes, formOf,
} from '@wizard-sim/sim';
import { extrasOf } from '../../art/accent';
import { addedEls, blowEls } from '../../art/infuse';
import { WHIP_WIND, windSwing } from '../../art/live-pose';
import { WeaponSurface, type Point } from './weapon-surface';
import type { Strand } from './added';
import type { SpellFrame } from '../spells3d';
import type { SpellLights } from './lights';
import { inFlight } from './from-sim';
import { AirPaths } from './air-path';
import { TickList } from './tick-list';
import { blowStop, felled, harmedBy, hefty, stopWarp, strikeStopOf } from '../hitstop';
import { WhipRope, type Drive } from './whip-rope';
type Frame = Pick<SpellFrame, 'bodyAt' | 'wardMesh' | 'castAt' | 'weaponAt' | 'weaponBase'> & { t: number; alpha: number; lights?: SpellLights };
type Ground = (x: number, y: number) => number;
const tau = 2 * Math.PI;
/** A blow with a cone under this half-angle (turns) is drawn as a line. */
const THIN = 0.08;
/** A timed Sweep's ring lingers this long (s) after its spin. */
const SWEEP_TAIL = 0.3;
/** The whip's crack (whip-rope.ts): pulled out over LASH_LEAD s before contact, let go LASH_HOLD s after, at LASH_PULL a substep. */
const LASH_LEAD = 0.1, LASH_HOLD = 0.04, LASH_PULL = 0.22;
/** The whip Sweep wind-up's turn (rad) and its sense against the facing angle (the body's turn runs to its right). */
const WHIP_WIND_RAD = (WHIP_WIND * Math.PI) / 180, WIND_SIGN = 1;
const noise = (n: number) => {
  const v = Math.sin(71.47 * n) * 9712;
  return v - Math.floor(v);
};
const material = (el: number, counts: Uint8Array, i: number) => blowEls(el, extrasOf(counts, i, el))[0] || el;

interface Trace {
  who?: number;
  tick: number;
  move: string;
  el: number;
  tint: number;
  /** What its swing is drawn as, when not as the weapon's: a blow of bare steel. */
  as?: number;
  /** Its cone's half-angle (turns), when not the weapon's own. */
  half?: number;
  /** Its place in a chain of Strikes (sim FRONT.chain): 1 cuts back the other way, 2 comes down from overhead. */
  at?: number;
  x: number;
  y: number;
  face: number;
  reach: number;
  life: number;
  /** A timed blow's hit-stop (s, hitstop.ts): the trace holds with the swing, then catches up, from `stopAt` s after it began (0 default). */
  stop?: number;
  stopAt?: number;
  /** Where a contact's spray leaves from (the trident's prong tips), taken from the drawn weapon on its first frame. */
  from?: Point;
  /** A timed Sweep's spin (s, sim ARMS.sweepSpin): its ring is drawn behind the blade as it turns. */
  spin?: number;
  /** The blow met nobody: only the air it cut is drawn, fainter. */
  missed?: boolean;
}

/** The chips a harmless blow throws: how long they fly (s), and how big they are against an ordinary contact's. */
const KNOCK_LIFE = 0.45, KNOCK_CHIP = 1.8;
/** How bright a blow that met nobody is drawn, against one that did. */
const MISSED = 0.5;

/** Only moves and contacts need history. All holds, conjures and flying geometry follow the world directly. */
export class WeaponFx {
  readonly frostCells = new Set<number>();
  private pins = new TickList<{ tick: number; x: number; y: number }>(
    (r) => r,
    () => SURFACE.ice,
  );
  readonly traces = new TickList<Trace>(
    (r) => r,
    (r) => r.life + 0.1,
  );
  private readonly surface = new WeaponSurface();
  /** Each seat's whip lash (whip-rope.ts), made when it first holds the whip. */
  private readonly ropes: (WhipRope | null)[] = Array.from({ length: MAX_SEATS }, () => null);
  /** The trident's charged swell per seat (its charge and facing), carried forward into the wave once released (`at`). */
  private readonly swells: ({ q: number; face: number; at: number } | null)[] = Array.from({ length: MAX_SEATS }, () => null);
  /** What the added elements burn along on the weapons that have no solid part to bear them: the lash, the healing hands (added.ts). */
  readonly strands: Strand[] = [];
  readonly group = this.surface.group;
  constructor(private ground: Ground, private air = new AirPaths(ground)) {}
  dispose() {
    this.surface.dispose();
  }
  rewind(tick: number) {
    this.pins.rewind(tick);
    this.traces.rewind(tick);
  }
  reset() {
    this.pins.reset();
    this.frostCells.clear();
    this.traces.reset();
  }

  afterStep(w: World) {
    const tick = w.clock[0],
      s = w.seats,
      m = w.missiles;
    if (this.pins.length) {
      this.pins.rewind(tick - 1);
      this.pins.prune(tick);
    }
    if (this.traces.length) {
      this.traces.rewind(tick - 1);
      this.traces.prune(tick);
    }
    for (const e of w.events) {
      const move = e.text ?? '';
      if (e.kind === 'move' && /^(strike|sweep|dash|lash)$/.test(move)) {
        const el = e.look;
        if (!el) continue;
        const dx = (e.x2 ?? e.x) - e.x,
          dy = (e.y2 ?? e.y) - e.y;
        // a blow of a weapon that spends its own runes (sim FRONT.infuse) is drawn by what it carries
        const tint = e.el === undefined ? material(el, s.weaponEls, e.who) : e.el || EL.sigil;
        const spin = move === 'sweep' && strikeStopOf(el) ? (ARMS.sweepSpin[weaponKey(el)] ?? 0) : 0;
        const life = spin ? spin + SWEEP_TAIL : move === 'sweep' ? 0.53 : el === EL.earth ? 0.55 : el === EL.life ? 0.27 : 0.35;
        const swung: Trace = {
          tick,
          who: e.who,
          move,
          el,
          tint,
          x: e.x,
          y: e.y,
          face: Math.atan2(dy, dx),
          reach: Math.hypot(dx, dy),
          life,
          ...(spin ? { spin } : {}),
          ...(e.el === undefined ? {} : { half: e.half, ...(e.el ? {} : { as: EL.sigil }) }),
          ...(move === 'strike' && e.who < MAX_SEATS && chainAt(w, e.who) ? { at: chainAt(w, e.who) } : {}),
          ...(e.met === 0 ? { missed: true } : {}),
        };
        this.traces.push(swung);
        let struck = false;
        const heft = move === 'strike' && hefty(w, e.who);
        for (const hit of w.events) {
          if ((hit.kind === 'hit' || hit.kind === 'heal') && hit.src === e.who && !hit.dot && hit.look === e.look) {
            this.contact(tick, hit.x, hit.y, el, tint);
            if (heft && hit.kind === 'hit') {
              this.traces.push({ tick, x: hit.x, y: hit.y, el, tint, move: 'crash', face: Math.atan2(hit.y - e.y, hit.x - e.x), reach: Math.min(2.2, 0.9 + (hit.amount ?? 0) / 30) * (felled(w, hit.who) ? 1.4 : 1) * (chainAt(w, e.who) === 2 ? 1.35 : 1), life: 0.26 });
            }
            struck = true;
          }
        }
        const d = (move === 'strike' || (move === 'sweep' && spin)) && struck ? (heft ? blowStop(w, e, harmedBy(w, e.who)) : strikeStopOf(el)) : 0;
        if (d) swung.stop = d; // the swing's trace, not the contact bursts pushed after it
        // the whip cracks at its tip, struck or not (a Heavy's at the first body the chain takes)
        if (el === EL.lightning && (move === 'strike' || move === 'lash')) this.traces.push({ tick, who: e.who, move: 'crack', el, tint, x: e.x2 ?? e.x, y: e.y2 ?? e.y, face: swung.face, reach: 0, life: 0.22 });
        // the trident throws spray along the shove, off each body it struck
        if (el === EL.water && move === 'strike')
          for (const hit of w.events)
            if (hit.kind === 'hit' && hit.src === e.who && !hit.dot && hit.look === e.look)
              this.traces.push({ tick, who: e.who, move: 'spray', el, tint, x: hit.x, y: hit.y, face: Math.atan2(hit.y - e.y, hit.x - e.x), reach: 0, life: 0.5 });
        // the healing hands' palms pulse as they push
        if (el === EL.life && move === 'strike') this.traces.push({ tick, who: e.who, move: 'pulse', el, tint, x: e.x, y: e.y, face: swung.face, reach: 0, life: 0.3 });
        continue;
      }
      // a blow that did no harm: chips off what it met, and none of the blade's own light
      if (e.ev === EV.knock) {
        const src = e.src ?? e.who, dx = w.bodies.x[src] - e.x, dy = w.bodies.y[src] - e.y, d = Math.hypot(dx, dy) || 1, r = Math.min(d, w.bodies.r[e.who] + 0.1);
        this.traces.push({ tick, x: e.x + (dx / d) * r, y: e.y + (dy / d) * r, el: EL.earth, tint: EL.earth, move: 'knock', face: 0, reach: 0, life: KNOCK_LIFE });
        continue;
      }
      // a guard beaten down (sim FRONT.back) bursts where it stood, and gathers there again
      if (e.kind === 'move' && (move === 'guardbreak' || move === 'guardback') && e.who >= 0 && w.seats.guard[e.who]) {
        const face = tau * w.bodies.face[e.who], tint = GUARD_EL[w.seats.guard[e.who]];
        for (let j = -2; j <= 2; j++) this.traces.push({ tick, x: e.x + Math.cos(face + j * 0.35) * 0.9, y: e.y + Math.sin(face + j * 0.35) * 0.9, el: tint, tint, move: 'knock', face: 0, reach: 0, life: move === 'guardbreak' ? 0.8 : KNOCK_LIFE });
        continue;
      }
      // the bow's loose: a puff of frost out of the back of the bow
      if (e.kind === 'move' && (move === 'arrow' || move === 'volley' || move === 'hail') && e.who >= 0 && e.who < MAX_SEATS) {
        this.traces.push({ tick, who: e.who, move: 'puff', el: EL.ice, tint: EL.ice, x: e.x, y: e.y, face: tau * w.bodies.face[e.who], reach: 0, life: move === 'arrow' ? 0.55 : 0.7 });
        // Hail: the lobbed arrow, the circle where it lands, and the icicles that rain on it (sim ZONE.hail)
        if (move === 'hail' && e.x2 !== undefined && e.y2 !== undefined)
          this.traces.push({ tick, who: e.who, move: 'hail', el: EL.ice, tint: EL.ice, x: e.x2, y: e.y2, face: 0, reach: ARMS.hailRadius, life: ARMS.hailFuse + ARMS.hailFall + HAIL_TAIL });
        continue;
      }
      // the wand's release: a flash at its orb
      if (e.kind === 'move' && (move === 'bolt' || move === 'chargedbolt') && e.look) {
        this.traces.push({ tick, who: e.who, move: 'release', el: e.look, tint: material(e.look, s.weaponEls, e.who), x: e.x, y: e.y, face: 0, reach: 0, life: move === 'bolt' ? 0.16 : 0.26 });
        continue;
      }
      // a wand's bolt or a bow's arrow landing on a body: a pop where it lands
      if (e.kind === 'hit' && !e.dot && e.src !== undefined && e.src >= 0 && e.src < MAX_SEATS && w.bodies.lastKind[e.who] === HIT_KIND.missile && (e.amount ?? 0) > 0) {
        const el = s.weapon[e.src];
        if ((el === EL.arcane || el === EL.ice) && e.look === el && !this.traces.items.some((q) => q.tick === tick && q.move === 'hit' && q.x === e.x && q.y === e.y)) this.contact(tick, e.x, e.y, el, material(el, s.weaponEls, e.src));
      }
      // a timed Sweep's blade reaching a body later in its spin: its contact, and the first one's stop (hitstop.ts)
      if ((e.kind === 'hit' || e.kind === 'heal') && !e.dot && e.src !== undefined && e.src >= 0 && e.src < MAX_SEATS && w.bodies.lastKind[e.who] === HIT_KIND.melee) {
        const r = this.traces.items.findLast((q) => q.who === e.src && q.spin && q.el === e.look);
        if (r && r.tick !== tick && (tick - r.tick) / 60 <= r.spin! + 1 / 60) {
          this.contact(tick, e.x, e.y, r.el, r.tint);
          if (r.stop === undefined) { r.stop = strikeStopOf(r.el); r.stopAt = (tick - r.tick) / 60; }
        }
      }
      if (e.kind === 'hit' && w.bodies.lastKind[e.who] === HIT_KIND.wave && w.bodies.lastHit[e.who] === tick) {
        const waves = w.waves;
        for (let j = 0; j < waves.alive.length; j++) {
          if (waves.owner[j] !== e.src || !waves.hit[j * MAX_BODIES + e.who]) continue;
          if (!waves.alive[j] && waves.travelled[j] < waves.range[j]) continue;
          if (Math.hypot(waves.x[j] - e.x, waves.y[j] - e.y) > waves.half[j] + w.bodies.r[e.who] + 0.6) continue;
          const el = frontElement(w, j);
          this.contact(tick, e.x, e.y, el, material(el, waves.els, j));
          break;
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
          if (el === EL.cold && m.lastHit[j] >= 0 && e.kind === 'fizzle') this.pins.push({ tick, x: e.x, y: e.y });
          this.contact(tick, e.x, e.y, el, material(el, m.els, j));
          break;
        }
      }
    }
  }

  /**
   * The whip's pull toward a straight lash for seat i at time t: ramping up over the last LASH_LEAD s before a blow's
   * contact (the sim's countdown) and let go LASH_HOLD s after it; through a Sweep's spin it follows the blade round.
   */
  private lashDrive(w: World, i: number, t: number): Drive | null {
    const s = w.seats, face = tau * w.bodies.face[i];
    const r = this.traces.items.findLast((q) => q.who === i && q.el === EL.lightning && (q.move === 'strike' || q.move === 'lash' || q.move === 'sweep'));
    const age = r ? t - r.tick / 60 : Infinity;
    if (r && r.spin && age >= 0 && age < r.spin + 0.05) {
      const a = r.face - tau * sweepTurn(Math.min(1, age / r.spin), sweepFling('lightning'));
      return { dx: Math.cos(a), dy: Math.sin(a), k: 0.35, fall: 0.3 };
    }
    if (r && age >= 0 && age < LASH_HOLD) {
      const k = LASH_PULL * (1 - age / LASH_HOLD);
      const n = Math.hypot(Math.cos(r.face), Math.sin(r.face));
      return { dx: Math.cos(r.face) / n, dy: Math.sin(r.face) / n, k, fall: 0.45 };
    }
    if (s.blowT[i] > 0 && s.blowK[i]) {
      const spin = s.blowK[i] >= BLOW_SWEEP ? Math.max(1, Math.round((ARMS.sweepSpin.lightning ?? 0) * 60)) : 0;
      const tc = (s.blowT[i] - spin) / 60;
      // a Sweep's wind-up: the lash trails the body as it turns back and swings through into the spin (live-pose WHIP_WIND)
      if (spin && tc >= 0) {
        const x = 1 - tc / Math.max(0.01, ARMS.strikeStartup.lightning ?? 0.25), a = face + WIND_SIGN * windSwing(x) * WHIP_WIND_RAD;
        return { dx: Math.cos(a), dy: Math.sin(a), k: 0.35 * Math.min(1, x * 2), fall: 0.3 };
      }
      if (tc >= 0 && tc < LASH_LEAD) return { dx: Math.cos(face), dy: Math.sin(face), k: LASH_PULL * Math.pow(1 - tc / LASH_LEAD, 2), fall: 0.45 };
    }
    return null;
  }

  private contact(tick: number, x: number, y: number, el: number, tint: number) {
    this.traces.push({
      tick,
      x,
      y,
      el,
      tint,
      move: 'hit',
      face: 0,
      reach: 0,
      life: 0.32,
    });
  }

  draw(w: World, f: Frame) {
    const ground = this.ground;
    const b = this.surface,
      t = f.t,
      s = w.seats;
    const at = (i: number): [number, number] => f.bodyAt?.(i) ?? [w.bodies.x[i], w.bodies.y[i]];
    // the weapon's working end; the trident's prop marks its tip at the prongs' hub, so it is carried on to their points
    const socket = (i: number): Point | undefined => {
      const q = f.weaponAt?.(i);
      if (!q) return undefined;
      const p: Point = [simX(q.x), q.y, simY(q.z)], g = s.weapon[i] === EL.water ? f.weaponBase?.(i) : null;
      if (!g) return p;
      const d: Point = [p[0] - simX(g.x), p[1] - g.y, p[2] - simY(g.z)], n = Math.hypot(...d) || 1;
      return [p[0] + (d[0] / n) * PRONGS, p[1] + (d[1] / n) * PRONGS, p[2] + (d[2] / n) * PRONGS];
    };
    b.begin(t);
    this.strands.length = 0;
    this.frostCells.clear();
    for (const pin of this.pins.items) {
      const r = ARMS.frostRadius,
        dims = w.dims;
      // Match floorDisc's lattice. Fire can melt individual cells before the pin's frost expires.
      for (let dx = -r; dx <= r; dx += CELL)
        for (let dy = -r; dy <= r; dy += CELL) {
          if (dx * dx + dy * dy > r * r) continue;
          const i = Math.floor((pin.x + dx + dims.w / 2) / CELL),
            j = Math.floor((pin.y + dy + dims.h / 2) / CELL);
          const cell = j * dims.gw + i;
          if (i < 0 || i >= dims.gw || w.surf.kind[cell] !== SURF.ice || this.frostCells.has(cell)) continue;
          this.frostCells.add(cell);
          const fade = Math.min(1, w.surf.life[cell] / 60);
          b.patch(EL.cold, 4, 4, (u, v) => {
            const x = (i + u) * CELL - dims.w / 2,
              y = (j + v) * CELL - dims.h / 2;
            const grain = noise(Math.round(8 * x) + Math.round(8 * y) * 137);
            // soft-edged: the frost thins out toward the patch's ragged rim, so the cells never show as squares
            const a = Math.atan2(y - pin.y, x - pin.x), d = Math.hypot(x - pin.x, y - pin.y) / (r * (0.85 + 0.1 * Math.sin(3 * a + pin.tick) + 0.06 * Math.sin(7 * a)));
            const soft = Math.max(0, 1 - d * d) ** 1.5;
            return [[x, ground(x, y) + 0.036 + 0.045 * grain, y], grain * 0.72, fade * soft * (0.28 + 0.55 * grain)];
          });
        }
    }
    for (const r of this.traces.items) {
      const age = t - r.tick / 60, from = r.stopAt ?? 0;
      const k = (age < from ? age : from + stopWarp(age - from, r.stop ?? 0)) / r.life;
      if (k < 0 || k >= 1) continue;
      const g = ground(r.x, r.y);
      if (r.move === 'hit') {
        const c: Point = [r.x, g + 1, r.y];
        if (r.tint === EL.life) lifePulse(b, f, c, r.face, k, tau / 7);
        else burst(b, r.tint, c, k, 1, r.tick);
        light(f, r.tint, c, 6 * (1 - k));
      } else if (r.move === 'crash') crash(b, f, [r.x, g + 1, r.y], r.face, k, r.reach, r.tint, r.tick);
      else if (r.move === 'knock') burst(b, r.tint, [r.x, g + 1, r.y], k, 1.1, r.tick, KNOCK_CHIP);
      else if (r.move === 'crack') crack(b, f, [r.x, g + 1.15, r.y], k, r.tick);
      else if (r.move === 'spray') {
        if (!r.from && r.who !== undefined) r.from = socket(r.who);
        spray(b, r, g, k);
      }
      else if (r.move === 'puff') {
        if (!r.from && r.who !== undefined) r.from = socket(r.who);
        if (r.from) frostPuff(b, r.from, r.face, k, r.life > 0.6 ? 1.5 : 1);
      } else if (r.move === 'hail') {
        if (!r.from && r.who !== undefined) r.from = socket(r.who);
        hail(b, f, r, g, k * r.life, r.tick);
      } else if (r.move === 'release' || r.move === 'pulse') {
        const c = r.who !== undefined ? (r.move === 'release' ? socket(r.who) : f.castAt?.(r.who)) : undefined;
        if (c && r.move === 'pulse') lifePulse(b, f, c, r.face, k);
        else if (c) release(b, f, r.tint, c, k, r.life > 0.2 ? 1.6 : 1);
      } else swing(b, r, g, k, t, r.who !== undefined && s.weapon[r.who] === r.el ? socket(r.who) : undefined);
    }
    for (let i = 0; i < MAX_SEATS; i++) {
      const el = s.weapon[i];
      if (!s.active[i] || !el || w.bodies.downed[i]) continue;
      const [x, y] = at(i),
        g = ground(x, y),
        age = t - s.wandBorn[i] / 60;
      // the trident's swell, released: the same water rolls forward round the wizard into the wave
      const sw = this.swells[i];
      if (sw && !(s.handT[i] > TAP)) {
        if (sw.at < 0) sw.at = t;
        const k = (t - sw.at) / SWELL_CARRY;
        if (k >= 1 || el !== EL.water) this.swells[i] = null;
        else carrySwell(b, material(el, s.weaponEls, i), [x, g, y], sw.face, sw.q, k, t);
      }
      // the whip's lash: a rope hung from the handle, driven out straight at each blow (hidden while the charge coils it)
      if (el === EL.lightning) {
        const start = socket(i);
        if (start) {
          const rope = (this.ropes[i] ??= new WhipRope()), face = tau * w.bodies.face[i];
          rope.step(t, start, face, this.lashDrive(w, i, t), ground);
          if (s.handT[i] <= TAP) {
            const added = addedEls(el, extrasOf(s.weaponEls, i, el)), fast = Math.min(1, rope.tipSpeed() / 40), flick = Math.floor(t * 20);
            const path = (u: number): Point => {
              const c = rope.at(u), j = 0.03 * fast * u * (noise(Math.round(u * 24) + flick * 7) - 0.5);
              return [c[0] + j, c[1] + j, c[2] - j];
            };
            cord(b, el, path, 30, 0.07 + 0.05 * fast, 0.4 + 0.3 * fast);
            // the elements added to it run inside the lash, each its own stretch of it
            for (let k = 0, n = Math.max(1, added.length); k < n; k++) cord(b, added[k] ?? el, (u) => path((k + u) / n), Math.ceil(30 / n), added.length ? 0.04 : 0.03, 1, 0.85 + 0.15 * fast);
            for (let k = 0, n = 3 * added.length; k < n; k++) this.strands.push({ el: added[Math.floor(k / 3)], a: path(0.3 + 0.7 * k / n), b: path(0.3 + 0.7 * (k + 1) / n), r: 0.035, seed: i });
            if (fast > 0.3) light(f, el, rope.at(1), 8 * fast);
          }
        }
      } else this.ropes[i] = null;
      if (el === EL.sigil) {
        const tip = socket(i), q = f.weaponBase?.(i);
        if (tip && q) plainBlade(b, f, tip, [simX(q.x), q.y, simY(q.z)], Math.min(1, Math.max(0, (age - 0.08) / 0.4)), s.handT[i], t);
      }
      if (el !== EL.life && age >= 0.55 && s.handT[i] <= TAP && !s.specT[i]) continue;
      const p = material(el, s.weaponEls, i),
        hand: Point = socket(i) ?? f.castAt?.(i) ?? [x, g + 1.3, y];
      // a Heavy held: the weapon's own charge look, stage by stage (the healing hands' hold is the Link)
      if (s.handT[i] > TAP && el !== EL.life) {
        const tip = socket(i), q = f.weaponBase?.(i), base: Point | undefined = q ? [simX(q.x), q.y, simY(q.z)] : undefined;
        const held = s.handT[i], face = tau * w.bodies.face[i];
        if (tip && base && el === EL.fire) chargeSword(b, f, p, tip, base, held, t);
        else if (tip && el === EL.earth) chargeMaul(b, f, p, tip, [x, g, y], held, t, i);
        else if (tip && el === EL.lightning) chargeWhip(b, f, p, tip, [x, g, y], held, t);
        else if (tip && base && el === EL.cold) chargeSpear(b, f, p, tip, base, held, t);
        else if (tip && el === EL.water) {
          chargeTrident(b, f, p, tip, [x, g, y], face, held, t);
          this.swells[i] = { q: chargeQ(held), face, at: -1 };
        }
        else if (tip && el === EL.arcane) chargeWand(b, f, p, tip, held, t);
        else if (tip && el === EL.ice) chargeBow(b, f, p, tip, face, held, t);
        continue;
      }
      const charge = s.handT[i] > TAP && el !== EL.life;
      if ((age >= 0 && age < 0.55) || charge) {
        const q = charge ? heavyCharge(s.handT[i]) : age / 0.55;
        const size = charge ? 0.42 + q * 0.24 : Math.sin(q * Math.PI) * 0.7;
        if (el === EL.life) {
          // the hands gather three strands of light spiralling into the palms, no beads
          for (let j = 0; j < 3; j++)
            cord(b, p, (u) => {
              const a = (j * tau) / 3 + u * 2.6 + q * 4, d = (1.5 - u * 0.8) * (1 - q);
              return [hand[0] + Math.cos(a) * d, hand[1] + (u - 0.5) * 2.4 * (1 - q), hand[2] + Math.sin(a) * d];
            }, 18, 0.05, 1 - q * q, 0.6);
          light(f, p, hand, 6 * (1 - q));
        } else {
        for (let j = 0; j < (charge && el === EL.ice ? 10 : 30); j++) {
          const u = charge ? (noise(j) + t * 1.6) % 1 : q;
          const a = j * 2.4 + u * 4,
            d = (charge ? 1 : 1.65) * (1 - u) * (0.5 + noise(j + 7));
          const c: Point = [
            hand[0] + d * Math.cos(a),
            hand[1] + (noise(j + 5) - 0.5) * 2.6 * d,
            hand[2] + d * Math.sin(a),
          ];
          gem(b, p, c, 0.055 + 0.09 * noise(j + 4), 0.36, a + 1.57, Math.sin(u * Math.PI));
        }
        if (!charge || (el !== EL.ice && el !== EL.arcane)) gem(b, p, hand, size * 0.57, size * 1.3, t * 7, 0.88);
        light(f, p, hand, size * 9);
        }
      }
      if (el === EL.life) {
        const mesh = f.wardMesh?.(i);
        for (const name of ['LeftHand', 'RightHand']) {
          const pos =
            mesh instanceof SkinnedMesh ? mesh.skeleton.getBoneByName(name)?.getWorldPosition(new Vector3()) : null;
          const c: Point = pos ? [simX(pos.x), pos.y, simY(pos.z)] : hand;
          palmGlow(b, f, c, t);
          // the added ones take a hand each, one alone both
          const added = addedEls(el, extrasOf(s.weaponEls, i, el)), right = name === 'RightHand' ? 1 : 0;
          added.forEach((id, k) => {
            if (added.length > 1 && k % 2 !== right) return;
            // (stones circle the palm; everything else burns on it)
            if (id === EL.earth) for (let j = 0; j < 4; j++) { const a = t * 1.7 + (j * tau) / 4; gem(b, id, [c[0] + 0.21 * Math.cos(a), c[1] + 0.05 * Math.sin(a * 2 + j), c[2] + 0.21 * Math.sin(a)], 0.05, 0.1, a * 2, 1); }
            else this.strands.push({ el: id, a: [c[0], c[1] - 0.05 - 0.12 * (k >> 1), c[2]], b: [c[0], c[1] + 0.06 - 0.12 * (k >> 1), c[2]], r: 0.1, seed: i + right * 0.7 });
          });
        }
        const l = s.linkTo[i];
        if (l >= 0 && w.bodies.kind[l]) {
          const [lx, ly] = at(l);
          link(b, hand, [lx, ground(lx, ly) + 1.2, ly], t);
        }
      }
      if (s.specT[i]) {
        const from = el === EL.arcane ? siphonTarget(w, i) : -1;
        if (from >= 0) {
          const [fx, fy] = at(from);
          drain(b, f, [fx, ground(fx, fy) + 1.1, fy], hand, s.specT[i] / 60);
        } else channel(b, [x, g, y], s.specT[i] / 60, el, hand);
      }
    }
    for (let j = 0; j < w.waves.alive.length; j++) if (w.waves.alive[j]) wave(b, w, j, t, ground);
    for (let j = 0; j < w.missiles.alive.length; j++) if (inFlight(w, j)) shot(b, w, j, f, this.air);
    b.finish();
  }
}
/** A Heavy's charge stages begin at these ticks held (sim chargeStage): the pose, the second stage, full. */
const STAGE_AT = [TAP + 1, Math.round(ARMS.chargeStage2 * 60), TAP + Math.round(RHYTHM.chargeMax * 60)];
/** The stage (1..3) `held` ticks of RMB have reached, and the seconds since it began. */
function stageOf(held: number): [number, number] {
  const n = held >= STAGE_AT[2] ? 3 : held >= STAGE_AT[1] ? 2 : 1;
  return [n, (held - STAGE_AT[n - 1]) / 60];
}
/** A stage's flash: a small accent for its first moments (FLASH s), a little brighter at full. */
const FLASH = 0.14;
const flashOf = (n: number, age: number) => (age < FLASH ? (1 - age / FLASH) * (n === 3 ? 0.8 : 0.45) : 0);
/** How far a held Heavy's charge has built, 0 at the charge pose to 1 at full, continuously (the stages are accents on it). */
const chargeQ = (held: number) => Math.min(1, Math.max(0, (held - STAGE_AT[0]) / (STAGE_AT[2] - STAGE_AT[0])));

/** The direction from a weapon toward the game's camera, near enough. */
const TO_CAM: Point = [0, 0.8, 0.6];
/**
 * The plain blade (Sigil alone): light drawn into a blade over the sword's steel, out of a small rune turning at its guard.
 * `grown` 0..1 as it is conjured, hilt to tip; a held Heavy swells and whitens it by stages, as the flame sword's heat climbs.
 */
function plainBlade(b: WeaponSurface, f: Frame, tip: Point, base: Point, grown: number, held: number, t: number) {
  if (grown <= 0) return;
  const charging = held > TAP, q = charging ? chargeQ(held) : 0, [n, age] = stageOf(held), fl = charging ? flashOf(n, age) : 0;
  const A = [0, 1, 2].map((e) => tip[e] - base[e]) as Point, len = Math.hypot(...A) || 1;
  for (let e = 0; e < 3; e++) A[e] /= len;
  // two directions across it: S level (any level one if it stands straight up), T the rest
  const sl = Math.hypot(A[0], A[2]), S: Point = sl > 1e-4 ? [-A[2] / sl, 0, A[0] / sl] : [1, 0, 0];
  const T: Point = [A[1] * S[2] - A[2] * S[1], A[2] * S[0] - A[0] * S[2], A[0] * S[1] - A[1] * S[0]];
  // `out`: drawn that far (u) toward the camera, high to the south, so the steel under it doesn't show through
  const at = (d: number, x: number, y: number, out = 0): Point => [
    base[0] + A[0] * d + S[0] * x + T[0] * y + out * TO_CAM[0],
    base[1] + A[1] * d + S[1] * x + T[1] * y + out * TO_CAM[1],
    base[2] + A[2] * d + S[2] * x + T[2] * y + out * TO_CAM[2],
  ];
  const guard = 0.2 * len, reach = (len * (1.1 + 0.35 * q) - guard) * grown;
  const breath = 0.03 * Math.sin(3 * t);
  // the blade: four-sided, widest a third of the way up, drawn to a point; in three shells: an amber glow, the gold body and a white core
  for (const [wide, heat, alpha, out] of [[2.2, 0.12, 0.3 + 0.15 * q, 0.04], [1.05, 0.42, 1, 0.1], [0.45, 1, 1, 0.17]] as const)
    b.patch(EL.sigil, 9, 8, (u, v) => {
      const a = v * tau, sharp = 1 - 0.3 * Math.sin(2 * a) ** 2, r = (0.095 + 0.06 * q + 0.04 * fl) * wide * sharp * Math.min(1, 0.55 + 1.6 * u, 2.6 * (1 - u));
      return [at(guard + reach * u + (wide > 1 ? 0.06 * (2 * u - 1) : 0), r * Math.cos(a), r * Math.sin(a), out), heat + 0.25 * q + 0.3 * fl + breath + 0.14 * Math.sin(9 * u - 6 * t), alpha];
    });
  // the rune: a ring and a triangle in it, turned to the camera so it reads as a glyph and not a hilt
  const rune = at(guard, 0, 0, 0.16);
  const R = (0.25 + 0.05 * q) * Math.min(1, grown * 2.5), spin = 0.9 * t + 5 * q;
  const line = (p: (u: number) => [number, number], m: number) => b.patch(EL.sigil, m, 5, (u, v) => {
    const [x, y] = p(u), a = v * tau, d = Math.hypot(x, y) || 1, r = 0.027;
    const X = x + (x / d) * r * Math.cos(a), Y = y + (y / d) * r * Math.cos(a), Z = r * Math.sin(a);
    return [[rune[0] + X, rune[1] + TO_CAM[2] * Y + TO_CAM[1] * Z, rune[2] - TO_CAM[1] * Y + TO_CAM[2] * Z], 0.5 + 0.35 * Math.cos(a), 1];
  });
  line((u) => [R * Math.cos(tau * u), R * Math.sin(tau * u)], 24);
  line((u) => {
    const s = u * 3, j = Math.floor(s) % 3, k = s % 1, a = spin + (j * tau) / 3, c = a + tau / 3;
    return [R * (Math.cos(a) * (1 - k) + Math.cos(c) * k), R * (Math.sin(a) * (1 - k) + Math.sin(c) * k)];
  }, 18);
  if (fl > 0) gem(b, EL.sigil, tip, 0.13 * fl, 0.34 * fl, t * 9, Math.min(1, fl));
  light(f, EL.sigil, at(guard + reach * 0.5, 0, 0), (1.6 + 4 * q + 8 * fl) * grown);
}

/**
 * The flame sword's charge: heat climbs the blade from the tip to the hilt and brightens as it climbs (orange, then
 * yellow, then white at full), flames licking off it, growing all the while; each stage adds a small flash; held past
 * full a steady shimmer.
 */
function chargeSword(b: WeaponSurface, f: Frame, p: number, tip: Point, base: Point, held: number, t: number) {
  const [n, age] = stageOf(held), fl = flashOf(n, age), q = chargeQ(held);
  const along = (u: number): Point => [tip[0] + (base[0] - tip[0]) * u, tip[1] + (base[1] - tip[1]) * u, tip[2] + (base[2] - tip[2]) * u];
  const reach = (0.25 + 0.75 * q) * 0.92;
  const shimmer = q >= 1 ? 0.05 * Math.sin(t * 23) : 0;
  const heat = 0.32 + 0.63 * q + 0.2 * fl + shimmer;
  b.patch(p, 14, 6, (u, v) => {
    const c = along(u * reach), a = v * tau, r = (0.06 + 0.03 * fl) * (1 - 0.4 * u);
    return [[c[0] + r * Math.cos(a), c[1] + r * Math.sin(a), c[2] + r * Math.sin(a + 1.3)], heat * (1 - 0.35 * u), 0.9];
  });
  // the licks: more and taller as it charges (each fades in as the charge reaches it)
  for (let j = 0; j < 19; j++) {
    const on = Math.min(1, Math.max(0, (q * 19 + 4 - j) / 2));
    if (on <= 0) continue;
    const v = (noise(j) + t * (1.3 + 1.2 * q)) % 1, c = along(noise(j + 3) * reach), k = 1 + 2 * q;
    gem(b, p, [c[0], c[1] + v * (0.18 + 0.14 * k), c[2]], (0.04 + 0.02 * k) * (1 - v) * on, 0.16 + 0.06 * k, 1.57, 1 - v);
  }
  if (fl > 0) gem(b, p, tip, 0.12 * fl, 0.3 * fl, t * 9, Math.min(1, fl));
  light(f, p, along(reach / 2), 2 + 6 * q + 8 * fl);
}

/**
 * The stone maul's charge: stones lift from the floor round the wizard one after another as it charges and cling to the
 * head; each stage adds a small puff of grit; held past full they shiver in place.
 */
function chargeMaul(b: WeaponSurface, f: Frame, p: number, head: Point, feet: Point, held: number, t: number, who: number) {
  const [n, age] = stageOf(held), fl = flashOf(n, age), q = chargeQ(held), N = 12, span = (STAGE_AT[2] - STAGE_AT[0]) / 60;
  for (let j = 0; j < N; j++) {
    // stone j sets off j / N of the way through the charge and rises over 0.3 s
    const since = (held - STAGE_AT[0]) / 60 - (j / N) * span;
    if (since < 0) continue;
    const rise = Math.min(1, since / 0.3), e = rise * rise * (3 - 2 * rise);
    const id = j * 7 + who * 31, a = noise(id) * tau, d = 1.1 + 0.6 * noise(id + 2);
    const from: Point = [feet[0] + d * Math.cos(a), feet[1] + 0.05, feet[2] + d * Math.sin(a)];
    const cling = 0.16 + 0.12 * (j / N), ca = a + j, shiver = q >= 1 ? 0.012 * Math.sin(t * 40 + id) : 0;
    const to: Point = [head[0] + cling * Math.cos(ca) + shiver, head[1] + cling * Math.sin(ca * 1.7) * 0.6, head[2] + cling * Math.sin(ca)];
    const arc = Math.sin(e * Math.PI) * 0.35;
    const c: Point = [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e + arc, from[2] + (to[2] - from[2]) * e];
    gem(b, p, c, 0.08 + 0.04 * noise(id + 4), 0.18, a + t * (1 - e) * 4, 1);
  }
  if (fl > 0) burst(b, p, head, Math.min(0.99, age / FLASH), 0.25 + 0.12 * n, held);
}

/** A ring of jagged arcs (sim units round `c`, at height h above it), flickering on `t`. */
function arcRing(b: WeaponSurface, p: number, c: Point, radius: number, h: number, t: number, seed: number, fade: number) {
  const flick = Math.floor(t * 22);
  for (let j = 0; j < 7; j++) {
    if (noise(j + seed + flick * 13) < 0.3) continue;
    const a0 = (j / 7) * tau + t * 1.5 + seed, span = 0.55;
    cord(b, p, (u) => {
      const a = a0 + span * u, jag = (noise(Math.round(u * 6) + j * 9 + flick * 5) - 0.5) * 0.18;
      return [c[0] + (radius + jag) * Math.cos(a), c[1] + h + jag * 0.8, c[2] + (radius + jag) * Math.sin(a)];
    }, 6, 0.03, fade, 0.8);
  }
}

/**
 * The whip's charge: the lash coils round the wizard from the hand, crackling, and a ring of arcs is added round the
 * body at each stage; a flash at each stage.
 */
function chargeWhip(b: WeaponSurface, f: Frame, p: number, hand: Point, feet: Point, held: number, t: number) {
  const [n, age] = stageOf(held), fl = flashOf(n, age), flick = Math.floor(t * 18);
  const coil = (u: number): Point => {
    const a = u * tau * 1.6 + t * 2.2, r = 0.62 + 0.12 * u, jag = (noise(Math.round(u * 30) + flick * 7) - 0.5) * 0.12;
    const ring: Point = [feet[0] + (r + jag) * Math.cos(a), feet[1] + 1.5 - 1.1 * u + jag, feet[2] + (r + jag) * Math.sin(a)];
    const w = Math.max(0, 1 - u * 5) ** 2;
    return ring.map((v, i) => v + (hand[i] - v) * w) as Point;
  };
  cord(b, p, coil, 40, 0.09, 0.4);
  cord(b, p, coil, 40, 0.035, 1, 0.85);
  for (let k = 1; k <= n; k++) arcRing(b, p, feet, 0.95 + 0.18 * k, 0.25 + 0.4 * k, t, k * 3, Math.min(1, (k === n ? age : 1) / 0.12));
  if (fl > 0) gem(b, p, hand, 0.16 * fl, 0.4 * fl, t * 9, Math.min(1, fl));
  light(f, p, hand, 3 + 2 * n + 8 * fl);
}

/** The whip's crack at its tip: a white spark and a few short forks snapping out. */
function crack(b: WeaponSurface, f: Frame, c: Point, k: number, seed: number) {
  const e = 1 - k;
  gem(b, EL.lightning, c, 0.22 * e, 0.5 * e, seed, 1);
  for (let j = 0; j < 6; j++) {
    const a = j * 2.4 + seed, up = (noise(j + seed) - 0.4) * 1.2, len = (0.35 + 0.4 * noise(j + 3)) * (0.4 + k);
    cord(b, EL.lightning, (u) => [c[0] + u * len * Math.cos(a), c[1] + u * len * up + 0.06 * Math.sin(u * 13 + j), c[2] + u * len * Math.sin(a)], 5, 0.03, e, 0.8);
  }
  light(f, EL.lightning, c, 14 * e);
}

/** The spear's charge: frost crawls up the shaft from the head to the hand, further at each stage, crystals growing on it. */
function chargeSpear(b: WeaponSurface, f: Frame, p: number, tip: Point, base: Point, held: number, t: number) {
  const [n, age] = stageOf(held), fl = flashOf(n, age);
  const along = (u: number): Point => [tip[0] + (base[0] - tip[0]) * u, tip[1] + (base[1] - tip[1]) * u, tip[2] + (base[2] - tip[2]) * u];
  const reach = Math.min(1, (n - 1 + Math.min(1, age / 0.25)) / 3 + 0.2);
  b.patch(p, 12, 6, (u, v) => {
    const c = along(u * reach), a = v * tau, r = 0.05 + 0.025 * n * (1 - u);
    return [[c[0] + r * Math.cos(a), c[1] + r * Math.sin(a), c[2] + r * Math.sin(a + 1.3)], 0.55 + 0.3 * fl, 0.75];
  });
  const crystals = 3 + 4 * n;
  for (let j = 0; j < crystals; j++) {
    const c = along(noise(j + 3) * reach), a = noise(j) * tau, sz = (0.04 + 0.025 * n) * (0.6 + noise(j + 8));
    gem(b, p, [c[0] + 0.05 * Math.cos(a), c[1] + 0.05 * Math.sin(a), c[2]], sz, sz * 3, a, 0.9);
  }
  if (fl > 0) gem(b, p, tip, 0.14 * fl, 0.35 * fl, t * 9, Math.min(1, fl));
  light(f, p, along(reach / 2), 2 + 2 * n + 8 * fl);
}

/**
 * The trident's charge: water is drawn up off the floor round the wizard and gathers on the prongs, a growing knot of
 * water turning round the head; behind the wizard a swell rises and rolls as the charge builds. All of it grows
 * continuously; the stages only add a small surge.
 */
function chargeTrident(b: WeaponSurface, f: Frame, p: number, tip: Point, feet: Point, face: number, held: number, t: number) {
  const [n, age] = stageOf(held), fl = flashOf(n, age), q = chargeQ(held);
  const fx = Math.cos(face), fy = Math.sin(face);
  // drops drawn in from a ring on the floor, curving up into the prongs (more of them as it charges)
  const drops = 6 + Math.round(18 * q);
  for (let j = 0; j < drops; j++) {
    const u = (noise(j) + t * (0.9 + 0.8 * q)) % 1, a = noise(j + 5) * tau + u * 1.8, d = (1 - u) * (0.9 + 0.5 * noise(j + 2));
    const e = u * u;
    const c: Point = [tip[0] + d * Math.cos(a) * (1 - e) + (feet[0] - tip[0]) * (1 - u) * 0.3, feet[1] + 0.1 + (tip[1] - feet[1] - 0.1) * Math.sin(u * Math.PI / 2), tip[2] + d * Math.sin(a) * (1 - e) + (feet[2] - tip[2]) * (1 - u) * 0.3];
    const sz = 0.03 + 0.03 * noise(j + 7);
    gem(b, p, c, sz, sz * 2.6, a + 1.57, Math.min(1, u * 4) * 0.9);
  }
  // the knot of water round the prongs: two loops turning, thickening with the charge
  for (const side of [-1, 1]) {
    const r = 0.1 + 0.12 * q;
    cord(b, p, (u) => {
      const a = u * tau + side * t * (3 + 2 * q);
      return [tip[0] + r * Math.cos(a), tip[1] + side * 0.05 * Math.sin(2 * a + t * 5) + 0.03 * Math.sin(a * 3), tip[2] + r * Math.sin(a)];
    }, 20, 0.025 + 0.035 * q, 0.85, 0.5);
  }
  // the swell behind the wizard: rising with the charge, rolling forward and back
  const scale = (0.15 + 0.6 * q) * (1 + 0.15 * fl), roll = 0.25 * Math.sin(t * 2.6);
  const at = (u: number, back: number, h: number): Point => {
    const side = (2 * u - 1) * (1 + 0.3 * q), d = 1.05 + roll + back * 0.45 - (2 * u - 1) ** 2 * 0.4;
    return [feet[0] - fx * d - fy * side, feet[1] + h * scale, feet[2] - fy * d + fx * side];
  };
  breaker(b, p, at, t, Math.min(1, 0.35 + 0.55 * q), false);
  light(f, p, tip, 2 + 5 * q + 6 * fl);
}

/**
 * The bow's loose: a jet of frost blown out of the back of the bow, opposite the shot: fast frost streaks first, then
 * mist puffs thrown back that slow, spread, swell and thin out.
 */
function frostPuff(b: WeaponSurface, c: Point, face: number, k: number, size: number) {
  const bx = -Math.cos(face), by = -Math.sin(face), back = face + Math.PI;
  for (let j = 0; j < 12; j++) {
    const at = j * 0.025, q = Math.max(0, Math.min(1, (k - at) / (1 - at)));
    if (q <= 0) continue;
    const d = (0.12 + (0.75 + 0.6 * noise(j)) * (1 - (1 - q) ** 3)) * size;
    const side = (noise(j + 3) - 0.5) * 0.55 * d, up = 0.08 + (noise(j + 8) - 0.2) * 0.3 * d;
    const r = (0.06 + 0.16 * q) * size * (0.7 + 0.6 * noise(j + 5)), a0 = 0.8 * (1 - q) ** 1.5 * Math.min(1, q * 10);
    const o: Point = [c[0] + bx * d - by * side, c[1] + up, c[2] + by * d + bx * side];
    b.patch(EL.cold, 6, 8, (u, v) => {
      const a = v * tau, s = Math.sin(Math.PI * u) * r;
      return [[o[0] + (u - 0.5) * 3 * r * bx + s * Math.cos(a) * -by, o[1] + s * Math.sin(a), o[2] + (u - 0.5) * 3 * r * by + s * Math.cos(a) * bx], 0.35 + 0.6 * Math.sin(Math.PI * u), a0];
    });
  }
  for (let j = 0; j < 6; j++) {
    const q = Math.min(1, k * 2.2 * (0.8 + 0.4 * noise(j + 11)));
    if (q >= 1) continue;
    const d = (0.15 + 1.5 * (1 - (1 - q) ** 2)) * size, side = (noise(j + 13) - 0.5) * 0.35 * d;
    gem(b, EL.ice, [c[0] + bx * d - by * side, c[1] + 0.05 + (noise(j + 17) - 0.5) * 0.15, c[2] + by * d + bx * side], 0.022, 0.3 * size, back, 0.9 * (1 - q));
  }
}

/** How long (s) Hail's shattered icicles and frost linger after the last one lands. */
const HAIL_TAIL = 0.45;
/** Hail's icicles: how many fall, from how high (u), each falling for HAIL_DROP s before it lands. */
const HAIL_N = 18, HAIL_HIGH = 3.2, HAIL_DROP = 0.14;
/** An upright icicle, point down at `tip`, `len` u tall and `r` wide at its top. */
function icicle(b: WeaponSurface, [x, h, y]: Point, len: number, r: number, alpha: number) {
  b.patch(EL.ice, 3, 4, (u, v) => {
    const a = v * tau + 0.6, rad = r * Math.min(1, u * 1.4);
    return [[x + rad * Math.cos(a), h + u * len, y + rad * Math.sin(a)], 0.3 + 0.6 * (1 - u), alpha];
  });
}
/**
 * The bow's Hail at time `s` (s) after the loose: the arrow lobbed high from the bow to the circle's centre over the
 * fuse, with a frost trail; the circle marked by a ring of rime crystals rising round its rim and a frost bloom inside
 * (the telegraph everyone reads); then icicles streaking down over the fall, each shattering on the floor in frost.
 */
function hail(b: WeaponSurface, f: Frame, r: Trace, g: number, s: number, seed: number) {
  const fuse = ARMS.hailFuse, fall = ARMS.hailFall, R = r.reach, c: Point = [r.x, g, r.y];
  // the lob: a high arc from the bow, landing as the fuse runs out
  if (r.from && s < fuse) {
    const o = r.from, at = (u: number): Point => [o[0] + (c[0] - o[0]) * u, o[1] + (g + 0.1 - o[1]) * u + 2.8 * Math.sin(Math.PI * u), o[2] + (c[2] - o[2]) * u];
    const u = s / fuse, p = at(u), q = at(Math.max(0, u - 0.04));
    cord(b, EL.cold, (v) => at(Math.max(0, u - 0.3 + 0.3 * v)), 12, 0.05, 0.5, 0.4);
    gem(b, EL.ice, p, 0.05, 0.42, Math.atan2(p[2] - q[2], p[0] - q[0]), 1);
  }
  // the circle: rime crystals rising round the rim, a frost bloom inside; fading once the hail has fallen
  const grow = Math.min(1, s / 0.25), fade = s < fuse + fall ? 1 : Math.max(0, 1 - (s - fuse - fall) / HAIL_TAIL);
  const rim = 34;
  for (let j = 0; j < rim; j++) {
    const a = (j / rim) * tau + noise(j + seed) * 0.15, h = (0.2 + 0.22 * noise(j + 3)) * grow, glint = Math.max(0, Math.cos(a - s * 9)) ** 8;
    icicle(b, [c[0] + R * Math.cos(a), g + h + 0.01, c[2] + R * Math.sin(a)], -h, 0.06 + 0.03 * noise(j + 5), (0.75 + 0.25 * glint) * fade);
  }
  b.patch(EL.cold, 18, 10, (u, v) => {
    const a = u * tau, d = v * R * grow, frost = 0.12 + 0.3 * v ** 3 + 0.12 * Math.max(0, Math.sin(a * 7 + v * 9));
    return [[c[0] + d * Math.cos(a), g + 0.02, c[2] + d * Math.sin(a)], 0.15 + 0.4 * v ** 4, frost * fade * Math.min(1, s / 0.15)];
  });
  // the icicles: each lands at its own moment in the fall, somewhere in the circle, streaking down and shattering
  for (let j = 0; j < HAIL_N; j++) {
    const land = fuse + (fall * (j + noise(j + seed + 7))) / HAIL_N, a = noise(j + seed) * tau, d = R * 0.9 * Math.sqrt(noise(j + seed + 3));
    const x = c[0] + d * Math.cos(a), y = c[2] + d * Math.sin(a), dt = s - land;
    if (dt < -HAIL_DROP) continue;
    if (dt < 0) {
      const h = g + HAIL_HIGH * (-dt / HAIL_DROP);
      icicle(b, [x, h, y], 0.75, 0.1, 1);
      cord(b, EL.cold, (u) => [x, h + 0.75 + u * 1.1, y], 6, 0.05, 0.6, 0.5);
    } else if (dt < HAIL_TAIL) {
      const k = dt / HAIL_TAIL;
      burst(b, EL.ice, [x, g + 0.15, y], k, 0.6, seed + j);
      if (k < 0.5) icicle(b, [x, g + 0.02, y], 0.45 * (1 - 2 * k), 0.08, 1 - 2 * k);
    }
  }
  light(f, EL.ice, [c[0], g + 0.5, c[2]], (2 + 4 * grow) * fade);
}

/** The trident's prongs past the hub its prop marks as the tip (u). */
const PRONGS = 0.42;
/** How long (s) the released swell takes to roll from behind the wizard to the wave's start, where it hands over. */
const SWELL_CARRY = 0.2;
/** The released swell (k 0..1 of SWELL_CARRY): from behind the wizard it surges forward past him, cresting higher as it
 *  goes, and fades as it reaches the front, where the sim's wave has started. */
function carrySwell(b: WeaponSurface, p: number, feet: Point, face: number, q: number, k: number, t: number) {
  const fx = Math.cos(face), fy = Math.sin(face), e = k * k * (3 - 2 * k);
  const scale = (0.15 + 0.6 * q) * (1 + 0.6 * Math.sin(Math.PI * k)), base = 1.05 - 1.9 * e;
  const at = (u: number, back: number, h: number): Point => {
    const side = (2 * u - 1) * (1 + 0.3 * q + 0.3 * e), d = base + back * 0.45 - (2 * u - 1) ** 2 * 0.4 * (1 - 2 * e);
    return [feet[0] - fx * d - fy * side, feet[1] + h * scale, feet[2] - fy * d + fx * side];
  };
  breaker(b, p, at, t, Math.min(1, 0.35 + 0.55 * q) * Math.min(1, (1 - k) / 0.35), false);
}

/** The trident's spray: water thrown from the prong tips along the shove, past the body it struck, arcing and falling. */
function spray(b: WeaponSurface, r: Trace, g: number, k: number) {
  const dx = Math.cos(r.face), dy = Math.sin(r.face), o = r.from;
  const ox = o ? o[0] : r.x, oy = o ? o[2] : r.y, oh = o ? o[1] - g : 1;
  for (let j = 0; j < 26; j++) {
    const sp = 1.4 + 2.4 * noise(j + r.tick), side = (noise(j + 4) - 0.5) * 1.2, up = 0.6 + 2 * noise(j + 9);
    const d = sp * k, s = side * k, h = oh + up * k - 3.2 * k * k;
    if (h < 0.05) continue;
    const sz = (0.04 + 0.06 * noise(j + 2)) * (1 - k * 0.6);
    gem(b, r.tint, [ox + dx * d - dy * s, g + h, oy + dy * d + dx * s], sz, sz * 2.4, r.face, 1 - k);
  }
}

/**
 * The wand's charge (Heavy, concept wand-heavy-siphon-1 panel 3): the orb swells, and a ring of crystal shards orbits it
 * for each stage reached, faster when full.
 */
function chargeWand(b: WeaponSurface, f: Frame, p: number, orb: Point, held: number, t: number) {
  const [n, age] = stageOf(held), fl = flashOf(n, age);
  gem(b, p, orb, 0.08 + 0.04 * n + 0.06 * fl, 0.18 + 0.08 * n, t * 5, 1);
  for (let k = 1; k <= n; k++) {
    const tilt = k * 1.1, r = 0.2 + 0.08 * k, spin = t * (3 + k + (n === 3 ? 2 : 0)), grow = Math.min(1, (k === n ? age : 1) / 0.15);
    const ring = (u: number): Point => {
      const a = u * tau + spin * 0.3, x = r * grow * Math.cos(a), z = r * grow * Math.sin(a);
      return [orb[0] + x, orb[1] + z * Math.sin(tilt), orb[2] + z * Math.cos(tilt)];
    };
    cord(b, p, ring, 24, 0.012, 0.55);
    for (let j = 0; j < 3; j++) { const u = (spin / tau + j / 3) % 1; crystal(b, p, ring(u), 0.035, 0.16, u * tau + spin * 0.3 + Math.PI / 2, 1, spin); }
  }
  light(f, p, orb, 3 + 3 * n + 8 * fl);
}

/** A release: the wand's flash at its orb as the bolt leaves (and a small recoil), the hands' green pulse as they push. */
function release(b: WeaponSurface, f: Frame, p: number, c: Point, k: number, size: number) {
  const e = 1 - k;
  gem(b, p, c, (0.1 + 0.25 * k) * size * e, (0.2 + 0.4 * k) * size, k * 5, e);
  light(f, p, c, 10 * size * e);
}

/** A heavier blow landing: a flash where it struck, and bright shards thrown on along the blow, `size` u far. why: design/2027-01-01-step-in-and-heavier-hits */
function crash(b: WeaponSurface, f: Frame, [x, h, y]: Point, face: number, k: number, size: number, p: number, seed: number) {
  const gone = 1 - k, out = 1 - gone ** 3, dx = Math.cos(face), dy = Math.sin(face);
  for (let j = 0; j < 11; j++) {
    const side = ((j + 0.5) / 11 - 0.5) * 2.5 + 0.3 * (noise(j + seed) - 0.5), up = 0.75 * noise(j + seed + 4) - 0.1, far = size * (0.55 + 0.75 * noise(j + seed + 9)) * Math.cos(side * 0.8);
    const cx = dx * Math.cos(side) - dy * Math.sin(side), cy = dy * Math.cos(side) + dx * Math.sin(side), from = far * out * out, to = from + far * 0.75 * gone, wide = (0.05 + 0.06 * noise(j + 2)) * gone;
    // a long thin shard, lying along its way, seen from above and from the side
    for (const flat of [0, 1]) b.patch(p, 8, 1, (u, v) => {
      const d = from + (to - from) * u, s = (v - 0.5) * 2 * wide * Math.sin(Math.PI * Math.min(1, 0.15 + 0.85 * u));
      return [[x + cx * d - (flat ? cy * s : 0), Math.max(0.06, h + up * d + (flat ? 0 : s)), y + cy * d + (flat ? cx * s : 0)], 0.6 + 0.4 * gone, gone];
    });
  }
  if (k < 0.5) { const q = 1 - k * 2; for (let j = 0; j < 3; j++) gem(b, p, [x, h, y], 0.2 * size * q, size * (0.9 + 0.5 * k), face + (j * Math.PI) / 3, q); }
  light(f, p, [x, h, y], 14 * size * gone);
}

/** The bow's charge (the draw itself is the pose's): frost forms on the lance's tip, more at each stage; a glint at full. */
function chargeBow(b: WeaponSurface, f: Frame, p: number, grip: Point, face: number, held: number, t: number) {
  const [n, age] = stageOf(held), fl = flashOf(n, age);
  const tip: Point = [grip[0] + Math.cos(face) * 0.35, grip[1], grip[2] + Math.sin(face) * 0.35];
  for (let j = 0; j < 3 * n; j++) {
    const a = noise(j) * tau, sz = 0.03 + 0.015 * n;
    gem(b, p, [tip[0] + 0.04 * Math.cos(a), tip[1] + 0.04 * Math.sin(a), tip[2]], sz, sz * 3.2, a + face, 0.9);
  }
  if (n === 3) {
    const g = fl > 0 ? fl : 0.25 + 0.15 * Math.sin(t * 9);
    gem(b, EL.ice, tip, 0.03 * g, 0.7 * g, face + Math.PI / 2, Math.min(1, g));
    gem(b, EL.ice, tip, 0.03 * g, 0.7 * g, face, Math.min(1, g));
  }
  light(f, p, tip, 2 + 2 * n + 8 * fl);
}

// Weapon shots override the spell missile speed. Payload and type exclude ordinary enemy bolts.
export function shotKind(w: World, j: number) {
  const m = w.missiles;
  if (m.flags[j] & PF.pin) return EL.cold;
  const speed = Math.hypot(m.vx[j], m.vy[j]);
  if (m.els[j * N_EL + EL.ice - 1] && Math.abs(speed - ARMS.arrowSpeed) < 0.05) return EL.ice;
  if (
    m.type[j] === 0 &&
    m.els[j * N_EL + EL.arcane - 1] &&
    Math.abs(speed - ARMS.boltSpeed) < 0.05 &&
    m.owner[j] < MAX_SEATS
  )
    return EL.arcane;
  return 0;
}

const lights: Record<number, Color> = {
  [EL.fire]: new Color(0xff8233),
  [EL.life]: new Color(0xc8f0a0),
  [EL.arcane]: new Color(0xff50f0),
  [EL.lightning]: new Color(0xc7a8ff),
  [EL.cold]: new Color(0x8fd4ff),
  [EL.ice]: new Color(0xbff4ff),
  [EL.sigil]: new Color(0xffd98a),
};
function light(f: Frame, p: number, c: Point, k: number) {
  if (lights[p]) f.lights?.add(...c, lights[p], k, 3);
}

function gem(b: WeaponSurface, p: number, [x, h, y]: Point, r: number, len: number, a: number, alpha: number) {
  const sharp = p === EL.ice || p === EL.cold,
    stone = p === EL.earth;
  const dx = Math.cos(a),
    dy = Math.sin(a);
  b.patch(p, sharp ? 2 : 4, stone ? 5 : 7, (u, v) => {
    const angle = tau * v + a,
      rad = r * Math.sin(Math.PI * u) * (stone ? 0.72 + 0.32 * Math.sin(3 * angle + u * 4) : 1);
    const d = (sharp ? u * u - 0.36 : u - 0.5) * len,
      side = Math.cos(angle) * rad;
    return [
      [x + d * dx - side * dy, h + rad * Math.sin(angle), y + d * dy + side * dx],
      0.28 + 0.72 * Math.sin(Math.PI * u),
      alpha,
    ];
  });
}
function burst(b: WeaponSurface, p: number, [x, h, y]: Point, k: number, size: number, seed: number, chunk = 1) {
  for (let j = 0; j < 26; j++) {
    const a = j * 2.4 + seed,
      d = size * (0.25 + noise(j + seed)) * k * (2 - k),
      r = chunk * (0.055 + 0.12 * noise(j + 2)) * (1 - k);
    const z = h + k * noise(j + 18) * 2.8 - k * k * (p === EL.fire || p === EL.life ? 0.3 : 2.3);
    gem(
      b,
      p,
      [x + d * Math.cos(a), Math.max(0.08, z), y + d * Math.sin(a)],
      r,
      r * (p === EL.ice ? 5 : 2.4),
      a,
      1 - k * k,
    );
  }
}

// Roll the cross section over the crest. The leading face folds back on itself above the trough.
function breaker(
  b: WeaponSurface,
  p: number,
  at: (u: number, back: number, h: number) => Point,
  t: number,
  fade: number,
  loop: boolean,
) {
  const n = loop ? 96 : 32;
  const height = (u: number) =>
    (loop ? 0.88 : 1.4 * Math.sin(Math.PI * u)) *
    (0.89 + 0.14 * Math.sin(tau * 5 * u + t * 8) + 0.1 * Math.sin(tau * 13 * u - t * 10));
  b.patch(p, n, 12, (u, v) => {
    const lip = Math.sin(Math.PI * v),
      h = height(u) * Math.sqrt(fade);
    const back = (1 - v) * 1.48 - 0.51 * lip * lip;
    return [at(u, back, 0.08 + h * lip), lip * lip, fade * Math.min(1, lip * 2.6)];
  });
  for (let j = 0; j < n * 2; j++) {
    const u = noise(j + 3),
      k = (noise(j) + t * 2.3) % 1,
      r = (0.03 + 0.092 * noise(j + 7)) * (1 - k) * fade;
    gem(
      b,
      p,
      at(u, 0.19 + k * 0.63, height(u) * Math.sqrt(fade) + k * (2.3 * noise(j + 4) - 2 * k)),
      r,
      2 * r,
      j,
      fade,
    );
  }
}
/** A finisher's path (Trace.at 2): from this far up and back (rad), this high as a share of its reach, and leaning this far to the side that turns its flat to the camera. */
const CHOP = { from: 1.6, high: 0.9, slant: 0.45 };
function swing(b: WeaponSurface, r: Trace, g: number, k: number, t: number, socket?: Point) {
  const { x, y, face, reach, move, tint: p } = r, el = r.as ?? r.el,
    fade = (r.missed ? MISSED : 1) * (r.spin ? Math.min(1, ((1 - k) * r.life) / SWEEP_TAIL) : 1 - k),
    sweep = move === 'sweep';
  const point = (d: number, s: number, h: number): Point => [
    x + Math.cos(face) * d - Math.sin(face) * s,
    g + h,
    y + Math.sin(face) * d + Math.cos(face) * s,
  ];
  const half = sweep
    ? Math.PI
    : tau * (r.half ?? (ARMS.blowHalf as Record<string, number>)[blowKey(el)] ?? SHAPES.swingHalfAngle);
  // a timed Sweep's ring runs from where its spin started (u 0) to the blade (u 1), the way the blade turns (sim sweepTurn)
  const turned = r.spin ? tau * sweepTurn((k * r.life) / r.spin, sweepFling(weaponKey(el))) : 0;
  const chop = r.at === 2 && half < Math.PI;
  const arc = (u: number, back: number, h: number): Point => {
    if (chop) { // from over the head down to the ground ahead, leaning so that it isn't seen on its edge
      const a = CHOP.from * (1 - u), far = Math.max(0.1, reach - back), s = (Math.cos(face) < 0 ? 1 : -1) * CHOP.slant * Math.sin(a);
      return point(far * Math.cos(a), s * far, h * 0.4 + far * CHOP.high * Math.max(0, Math.sin(a)));
    }
    if (r.at === 1) u = 1 - u;
    const a = r.spin ? face - turned * u : face + (2 * u - 1) * half + (sweep ? k * 2 : 0);
    return [x + (reach - back) * Math.cos(a), g + h, y + (reach - back) * Math.sin(a)];
  };
  if (el === EL.water) {
    if (sweep) breaker(b, p, arc, t, fade, true);
    else {
      // the thrust's water leaves the prong tips (the posed socket) and runs on along the blow, three short jets
      const o = socket ?? point(reach, 0, 1.2), dx = Math.cos(face), dy = Math.sin(face), len = 0.35 + 1.1 * k;
      for (let j = -1; j <= 1; j++)
        b.patch(p, 16, 8, (u, v) => {
          const a = v * tau,
            radius = (0.11 + 0.05 * Math.sin(u * 14 - t * 18)) * Math.sin(Math.PI * u),
            d = u * len, s = j * (0.04 + 0.22 * u) + radius * Math.cos(a);
          return [[o[0] + dx * d - dy * s, o[1] + radius * Math.sin(a) - 0.35 * d * d, o[2] + dy * d + dx * s], u, fade];
        });
      burst(b, p, o, k, 0.6, r.tick);
    }
    return;
  }
  otherSwing(b, r, k, t, point, arc, socket);
}
function frontElement(w: World, j: number) {
  if (w.waves.alive[j] !== FRONT_KIND.ordinary && anyRunes()) return formOf(w.waves.els, j);
  if (w.waves.alive[j] === FRONT_KIND.crescent) return EL.fire;
  if (w.waves.alive[j] === FRONT_KIND.fissure) return EL.earth;
  const range = w.waves.range[j];
  return range === ARMS.quakeRange ? EL.earth : range === ARMS.tideRange ? EL.water : EL.fire;
}

function wave(b: WeaponSurface, w: World, j: number, t: number, ground: Ground) {
  const v = w.waves,
    dx = v.dx[j],
    dy = v.dy[j],
    d = v.travelled[j],
    half = v.half[j];
  const el = frontElement(w, j);
  const p = material(el, v.els, j),
    fade = Math.min(1, (v.range[j] - d) * 2);
  const at = (u: number, back: number, h: number): Point => {
    const side = (2 * u - 1) * half;
    const depth = back + (el === EL.earth ? 0 : (2 * u - 1) ** 2 * 0.85);
    const x = v.x[j] - dx * depth - dy * side,
      y = v.y[j] - dy * depth + dx * side;
    return [x, ground(x, y) + h, y];
  };
  if (el === EL.water) breaker(b, p, at, t, fade, false);
  else if (el === EL.fire) flames(b, p, at, t, fade, false, 0);
  else quake(b, p, at, d, fade);
}

type Path = (u: number) => Point;
// Circular cross sections around a path in the horizontal plane, with the centre hotter than the shell; `hot` is
// the shell's heat (a core cord's runs near white).
function cord(b: WeaponSurface, p: number, path: Path, n: number, width: number, fade: number, hot = 0.38) {
  const pts = Array.from({ length: n + 1 }, (_, i) => path(i / n));
  b.patch(p, n, 8, (u, v) => {
    const i = Math.round(u * n),
      a = pts[Math.max(i - 1, 0)],
      c = pts[Math.min(i + 1, n)];
    const angle = Math.atan2(c[2] - a[2], c[0] - a[0]),
      [x, h, y] = pts[i];
    const r = width * Math.pow(Math.sin(u * Math.PI), 0.45),
      side = Math.sin(v * tau) * r;
    return [
      [x - Math.sin(angle) * side, h + Math.cos(v * tau) * r, y + Math.cos(angle) * side],
      hot + (1 - hot) * Math.cos(v * tau) ** 4,
      fade,
    ];
  });
}

function shot(b: WeaponSurface, w: World, j: number, f: Frame, air: AirPaths) {
  const el = shotKind(w, j);
  if (!el) return;
  const m = w.missiles,
    p = material(el, m.els, j),
    r = m.r[j],
    t = f.t;
  const a = Math.atan2(m.vy[j], m.vx[j]),
    dx = Math.cos(a),
    dy = Math.sin(a);
  const x = m.x[j] + (m.vx[j] * f.alpha) / 60,
    y = m.y[j] + (m.vy[j] * f.alpha) / 60,
    h = air.slot(w, j, f.alpha / 60) + 1.25;
  if (el === EL.arcane) {
    if (m.pierce[j]) wandLance(b, f, p, [x, h, y], a, t, j);
    else wandWisp(b, f, p, [x, h, y], a, t, j);
    return;
  }
  // the bow's lance (a piercing ice shot): a long, slim, sharp crystal, not the shot's hit radius made solid
  const slim = el === EL.ice && !!m.pierce[j],
    thin = slim ? 0.3 : 1,
    len = el === EL.cold ? 2.6 : r * (slim ? 11 : 8);
  const at = (d: number, s: number, z: number): Point => [x - d * dx - s * dy, h + z, y - d * dy + s * dx];
  const tail = len * 1.55;
  for (let i = 0; i < 24; i++) {
    const u = (noise(i) + t * 2) % 1,
      angle = i * 2.4,
      d = r * u * 1.4 * thin;
    gem(
      b,
      EL.cold,
      at(u * tail, d * Math.cos(angle), d * Math.sin(angle)),
      r * (0.24 + 0.62 * u) * thin,
      len * 0.32,
      a,
      (1 - u) * 0.46,
    );
  }
  if (el === EL.ice && m.pierce[j]) {
    // A single long crystal sheds chips behind its widest section as it passes through bodies.
    for (let i = 0; i < 17; i++) {
      const u = (t * 3 + noise(i)) % 1,
        angle = i * 2.4,
        spread = r * (0.75 + 1.6 * u) * 0.45;
      gem(
        b,
        p,
        at(len * 0.23 + tail * u, spread * Math.cos(angle), spread * Math.sin(angle)),
        r * (1 - u) * 0.12,
        len * 0.12,
        a + 0.25 * Math.cos(angle),
        1 - u,
      );
    }
  }
  gem(b, p, at(0, 0, 0), r * 1.2 * thin, len, a, 1);
}

/** The wand's Strike wisp (concept wand-shots-2, panel 4): how far (u) its path wobbles to each side, and how often (rad per u). */
const WISP_SWAY = 0.07, WISP_WAVE = 3.6;
/**
 * The wand's Strike: a darting wisp, a small white-hot heart in a magenta glow, wobbling along its path and leaving a
 * soft ribbon of afterglow that tapers and fades behind it, with a few motes shed from the ribbon.
 */
function wandWisp(b: WeaponSurface, f: Frame, p: number, c: Point, a: number, t: number, j: number) {
  const dx = Math.cos(a), dy = Math.sin(a), run = t * ARMS.boltSpeed, ph = noise(j) * tau;
  // the point d u behind the heart on the wobbling path the wisp has flown (fixed in the world, so the tail trails the sway)
  const sway = (d: number) => WISP_SWAY * Math.sin(WISP_WAVE * (run - d) + ph) + 0.4 * WISP_SWAY * Math.sin(2.3 * WISP_WAVE * (run - d) + ph * 2);
  const s0 = sway(0);
  const path = (d: number, rise = 0): Point => {
    const s = sway(d) - s0 * Math.max(0, 1 - d * 3);
    return [c[0] - d * dx - s * dy, c[1] + rise + 0.05 * Math.sin(WISP_WAVE * 0.7 * (run - d) + ph), c[2] - d * dy + s * dx];
  };
  // the ribbon: overlapping lengths so it is thick at the heart and thins to nothing
  for (const [len, width, fade, hot] of [[1.4, 0.09, 0.4, 0.3], [0.8, 0.14, 0.55, 0.45], [0.35, 0.2, 0.8, 0.7]] as const)
    cord(b, p, (u) => path(u * len), 18, width, fade, hot);
  for (let i = 0; i < 6; i++) {
    const u = (noise(i + j) + t * 3) % 1, d = 0.15 + u * 1.2;
    gem(b, p, path(d, 0.06 * (noise(i + 4) - 0.5) + 0.12 * u), 0.045 * (1 - u), 0.09 * (1 - u), a, (1 - u) * 0.9);
  }
  const head = path(0);
  gem(b, p, head, 0.26, 0.46, a, 0.55);
  gem(b, p, head, 0.12, 0.24, a + t * 9, 1);
  light(f, p, head, 6);
}

/** A faceted crystal (four facets round, sharp at the front) along angle a, for the wand's lance. */
function crystal(b: WeaponSurface, p: number, [x, h, y]: Point, r: number, len: number, a: number, alpha: number, roll = 0) {
  const dx = Math.cos(a), dy = Math.sin(a);
  b.patch(p, 3, 4, (u, v) => {
    const angle = tau * v + roll, rad = r * (u < 0.3 ? u / 0.3 : (1 - u) / 0.7);
    const d = (0.3 - u) * len, side = Math.cos(angle) * rad;
    return [[x + d * dx - side * dy, h + rad * Math.sin(angle), y + d * dy + side * dx], 0.22 + 0.55 * Math.max(0, 1 - Math.abs(u - 0.3) * 3) ** 2, alpha];
  });
}
/**
 * A glass pane across angle a (a square on its corner), bright at its rim, for the wand's lance: leaned back PANE_LEAN
 * from upright so the steep game camera sees its face, not its edge.
 */
const PANE_LEAN = 0.95;
function pane(b: WeaponSurface, p: number, [x, h, y]: Point, size: number, a: number, alpha: number) {
  const sx = -Math.sin(a), sy = Math.cos(a), lz = Math.cos(PANE_LEAN), lb = Math.sin(PANE_LEAN), bx = -Math.cos(a), by = -Math.sin(a);
  b.patch(p, 4, 4, (u, v) => {
    const s = (u - v) * size, z = (u + v - 1) * size, rim = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2;
    return [[x + s * sx + z * lb * bx, h + z * lz, y + s * sy + z * lb * by], 0.1 + 0.8 * rim ** 6, alpha * (0.3 + 0.7 * rim ** 4)];
  });
}

/**
 * The wand's charged bolt (concept wand-heavy-siphon-1, panel 3): a long faceted magenta crystal with a white-hot
 * point, shedding glass panes behind it that hang and fade, and a few diamond shards spun off its flanks.
 */
function wandLance(b: WeaponSurface, f: Frame, p: number, c: Point, a: number, t: number, j: number) {
  const dx = Math.cos(a), dy = Math.sin(a), run = t * ARMS.boltSpeed;
  const at = (d: number, s = 0, z = 0): Point => [c[0] - d * dx - s * dy, c[1] + z, c[2] - d * dy + s * dx];
  crystal(b, p, at(0.5), 0.24, 2.4, a, 1, Math.PI / 4);
  crystal(b, p, at(0.1), 0.09, 0.8, a, 1, Math.PI / 4 + t * 4);
  // panes left behind every PANE_GAP u of flight: each fixed where it was left, fading as the lance pulls away
  const PANE_GAP = 0.55, back = run % PANE_GAP;
  for (let i = 0; i < 4; i++) {
    const d = 1.4 + back + i * PANE_GAP, e = Math.max(0, 1 - (d - 1.4) / (PANE_GAP * 4));
    pane(b, p, at(d), 0.4 * (0.6 + 0.4 * e), a, e);
  }
  for (let i = 0; i < 8; i++) {
    const u = (noise(i + j * 3) + t * 2.5) % 1, side = (i % 2 ? 1 : -1) * (0.2 + 0.45 * u), d = 0.6 + 2 * u;
    crystal(b, p, at(d, side, 0.1 * (noise(i + 9) - 0.5) + 0.08 * u), 0.06 * (1 - u * 0.6), 0.24, a + side, (1 - u) * 0.95, i);
  }
  light(f, p, at(0), 8);
}
function link(b: WeaponSurface, a: Point, c: Point, t: number) {
  for (const side of [-1, 1]) {
    const path = (u: number): Point => {
      const f = Math.sin(Math.PI * u),
        angle = 10 * u - t * 6;
      return [
        a[0] + u * (c[0] - a[0]),
        a[1] + u * (c[1] - a[1]) + f * (0.52 + side * 0.2 * Math.sin(angle)),
        a[2] + u * (c[2] - a[2]) + side * f * 0.24 * Math.cos(angle),
      ];
    };
    cord(b, EL.life, path, 28, 0.05, 0.86, 0.5);
    for (let j = 0; j < 4; j++) {
      const u0 = (t * 0.84 + j / 4 + (side + 1) / 8) % 1, len = 0.22;
      cord(b, EL.life, (u) => path(Math.min(1, Math.max(0, u0 - len / 2 + len * u))), 10, 0.07, 0.95 * Math.sin(Math.PI * u0), 0.65);
    }
  }
}
/** drain's soft shells, each [times the half-width, share of the alpha]: the stream's, and the small wisps' and comets'. */
const THREAD_SHELLS = [[2.3, 0.1], [1.7, 0.15], [1.25, 0.24], [0.75, 0.6]] as const, WISP_SHELLS = [[1.8, 0.2], [0.85, 0.65]] as const;

/**
 * Siphon on a target: its magic frays off its body, gathers into a thread that narrows all the way to the wand, and runs
 * along it as comets with their tails toward the target, so a still shows who is drained.
 */
function drain(b: WeaponSurface, f: Frame, from: Point, orb: Point, t: number) {
  const on = Math.min(1, t * 6);
  const path = (u: number): Point => [
    from[0] + u * (orb[0] - from[0]),
    from[1] + u * (orb[1] - from[1]) + 0.52 * Math.sin(Math.PI * u),
    from[2] + u * (orb[2] - from[2]),
  ];
  const along = Math.atan2(orb[2] - from[2], orb[0] - from[0]), sx = -Math.sin(along), sy = Math.cos(along);
  // a soft tube along p, feathered by fainter shells round its core: r its half-width, heat and alpha along its length;
  // the small ones round the stream (fine false) take fewer shells and segments
  const wisp = (p: (u: number) => Point, r: (u: number) => number, heat: (u: number) => number, alpha: (u: number) => number, fine = false) => {
    for (const [grow, thin] of fine ? THREAD_SHELLS : WISP_SHELLS)
      b.patch(EL.arcane, fine ? 26 : 12, fine ? 8 : 6, (u, v) => {
        const c = p(u), a = v * tau, w = r(u) * grow, side = Math.sin(a) * w;
        // brighter and darker folds running with the flow
        const fold = 0.14 * Math.sin(17 * u - 10 * t + 2 * Math.sin(a + 5 * u)) + 0.08 * Math.sin(31 * u - 15 * t + a);
        return [[c[0] + sx * side, c[1] + Math.cos(a) * w, c[2] + sy * side], Math.max(0, heat(u) + fold), alpha(u) * thin * (1 + 1.6 * fold) * on];
      });
  };
  // the stream itself, solid from a third of the way in, thin and hot at the wand
  wisp(path, (u) => (0.05 + 0.17 * (1 - u) ** 1.3) * (1 + 0.16 * Math.sin(13 * u - 11 * t)), (u) => 0.12 + 0.5 * u ** 2, (u) => 0.85 * Math.min(1, u * 3.2), true);
  // uneven wisps lifting off the target's body and folding into it
  for (let j = 0; j < 4; j++) {
    const spin = j * 1.75 + 0.5 * Math.sin(1.3 * t + j), low = [-0.55, 0.5, -0.1, 0.85][j], n = noise(j + 3);
    wisp((u) => {
      const c = path(0.42 * u ** 1.4), k = (1 - u) ** 1.5, sway = 0.12 * Math.sin(5 * u - 5 * t + j * 2) * u * (1 - u) * 4;
      return [c[0] + sx * (0.55 * Math.cos(spin) * k + sway), c[1] + low * k + sway * 0.6, c[2] + sy * (0.55 * Math.cos(spin) * k + sway)];
    }, (u) => (0.05 + 0.09 * n) * Math.sin(Math.PI * Math.min(1, 0.12 + 0.8 * u)), (u) => 0.1 + 0.32 * u, (u) => 0.75 * Math.min(1, u * 4));
  }
  // comets: a hot head running to the wand, its tail thinning back toward the target
  for (let j = 0; j < 4; j++) {
    const u0 = (t * 0.8 + j / 4) % 1, k = Math.min(1, u0 * 5, (1 - u0) * 8), tail = 0.24;
    wisp((v) => path(Math.max(0, u0 - tail * (1 - v))), (v) => 0.15 * k * v ** 1.5 * Math.min(1, (1 - v) * 7 + 0.15), (v) => 0.3 + 0.65 * v ** 2, (v) => 0.95 * k * v);
  }
  gem(b, EL.arcane, orb, 0.22 * on, 0.44 * on, t * 5, 0.9 * on);
  light(f, EL.arcane, orb, 6 * on);
  light(f, EL.arcane, from, 2 * on);
}
/** The healing hands at rest: a soft light on each palm with two thin strands turning round the wrist (no beads). */
function palmGlow(b: WeaponSurface, f: Frame, c: Point, t: number) {
  for (let j = 0; j < 2; j++) {
    const r = 0.12 + 0.03 * j, spin = t * (2.4 + j) + j * Math.PI;
    cord(b, EL.life, (u) => {
      const a = spin + u * tau * 0.7;
      return [c[0] + r * Math.cos(a), c[1] + 0.07 * Math.sin(a * 2 + t), c[2] + r * Math.sin(a)];
    }, 10, 0.028, 0.75, 0.7);
  }
  light(f, EL.life, c, 2.2 + 0.4 * Math.sin(5 * t));
}
/** The hands' Strike at contact (a fan along the push) and a Life hit (all round, spread tau / 7): short green-gold streaks thrown out, fading as they spread. */
function lifePulse(b: WeaponSurface, f: Frame, c: Point, face: number, k: number, spread = 0.32) {
  const e = 1 - k;
  for (let j = 0; j < 7; j++) {
    const a = face + (j - 3) * spread + 0.08 * Math.sin(j * 2.4), d0 = 0.1 + 0.7 * k, d1 = 0.3 + 1.1 * k;
    const z = (noise(j + 3) - 0.5) * 0.5;
    cord(b, EL.life, (u) => {
      const d = d0 + (d1 - d0) * u;
      return [c[0] + d * Math.cos(a), c[1] + z * d, c[2] + d * Math.sin(a)];
    }, 6, 0.05 * e + 0.01, e, 0.8);
  }
  light(f, EL.life, c, 8 * e);
}

function channel(b: WeaponSurface, [x, g, y]: Point, t: number, p: number, core: Point) {
  const fade = Math.min(1, t * 6);
  if (p === EL.life) {
    const radius = ARMS.auraRange;
    b.patch(p, 96, 14, (u, v) => {
      const a = u * tau,
        r = radius * v;
      const pulse = 0.5 + 0.5 * Math.cos(t * 6 - v * 9);
      return [
        [x + r * Math.cos(a), g + 0.055 + v ** 12 * (0.35 + 0.21 * Math.sin(a * 9 - t * 4)), y + r * Math.sin(a)],
        pulse * 0.61 + 0.36 * v,
        fade * (0.12 + pulse * 0.32 + v ** 9 * 0.48),
      ];
    });
    // small crosses of light rising round the edge
    for (let j = 0; j < 18; j++) {
      const u = (noise(j) + t * 0.63) % 1,
        a = j * 2.4 + t * 0.34,
        r = radius * (0.8 + 0.18 * noise(j + 4)),
        cx = x + r * Math.cos(a), cy = y + r * Math.sin(a), h = g + 0.15 + u * 1.5, s = 0.18,
        tx = -Math.sin(a), ty = Math.cos(a), k = Math.sin(Math.PI * u) * fade;
      cord(b, p, (v) => [cx, h - s + 2 * s * v, cy], 3, 0.045, k, 0.75);
      cord(b, p, (v) => [cx + tx * s * (2 * v - 1), h, cy + ty * s * (2 * v - 1)], 3, 0.045, k, 0.75);
    }
  } else {
    for (let j = 0; j < 6; j++) {
      const path = (u: number): Point => {
        const a = t * 2.6 + (j * tau) / 6 + u * 2.8,
          r = 2.1 * (1 - u) ** 1.3;
        return [
          x + u * (core[0] - x) + r * Math.cos(a),
          g + 0.09 + u * u * (core[1] - g - 0.09),
          y + u * (core[2] - y) + r * Math.sin(a),
        ];
      };
      cord(b, p, path, 28, 0.105, fade);
      for (let i = 0; i < 5; i++) {
        const u = (noise(i + 7 * j) + t * 1.3) % 1;
        gem(b, p, path(u), 0.135 * u, 0.4 * u, t, fade);
      }
    }
  }
}

type Profile = (u: number, back: number, h: number) => Point;
function flames(b: WeaponSurface, p: number, at: Profile, t: number, fade: number, loop: boolean, base: number) {
  const n = loop ? 100 : 38;
  // A scalloped fire curtain with a white-hot foot and wind-swept, cooling tongues.
  b.patch(p, n, 10, (u, v) => {
    const h =
      (loop ? 1 : Math.sin(Math.PI * u) ** 0.55) *
      (1.48 + 0.46 * Math.sin(11 * tau * u - t * 13) + 0.19 * Math.sin(7 * tau * u + t * 9));
    return [
      at(u - 0.046 * v * v, 0.08 + 0.79 * v * v, base + h * v * Math.sqrt(fade)),
      0.91 - v * 0.83,
      fade * (1 - v ** 4),
    ];
  });
  b.patch(p, n, 6, (u, v) => [
    at(u, v * (loop ? 0.64 : Math.sin(u * Math.PI)), base + 0.1 + 0.18 * Math.sin(v * Math.PI)),
    1 - v,
    fade * (1 - v),
  ]);
  for (let j = 0; j < n; j++) {
    const v = (noise(j) + t * 1.6) % 1;
    gem(
      b,
      p,
      at(noise(j + 5), v * 0.55, base + 0.28 + v * (0.6 + noise(j + 8))),
      0.051 * (1 - v),
      0.16,
      j,
      (1 - v) * fade,
    );
  }
}

function quake(b: WeaponSurface, p: number, at: Profile, d: number, fade: number) {
  // Slabs lever out in pairs along a jagged fault, then settle behind the travelling head.
  for (let j = 0; j < d * 3; j++) {
    const back = d - j / 3,
      k = Math.max(0, 1 - back / 3),
      u = 0.32 + 0.36 * noise(j);
    for (const side of [-1, 1]) {
      const r = (0.17 + 0.21 * noise(j + side * 7)) * fade;
      gem(b, p, at(u + side * 0.26, back, 0.045 + k * r * 1.8), r * (0.48 + k), r * 2.6, j + side * k, fade);
      if (k > 0)
        gem(b, p, at(u + side * (1 - k) * 0.8, back, k * 1.3 * noise(j + 5)), 0.105 * k, 0.25 * k, side * back, fade);
    }
  }
}

function otherSwing(b: WeaponSurface, r: Trace, k: number, t: number, point: Profile, arc: Profile, socket?: Point) {
  const { reach, move, tint: p } = r, el = r.as ?? r.el,
    fade = (r.missed ? MISSED : 1) * (r.spin ? Math.min(1, ((1 - k) * r.life) / SWEEP_TAIL) : 1 - k),
    loop = move === 'sweep';
  if (r.half !== undefined && r.half < THIN) {
    // a long thin cut: a blade of light from the hand to its end
    for (const [wide, heat] of [[0.26, 0.45], [0.09, 0.95]] as const)
      for (const up of [0, 1]) b.patch(p, 30, 2, (u, v) => { const s = (v - 0.5) * 2 * wide * Math.sin(Math.PI * Math.min(1, 0.1 + 0.9 * u)) ** 0.5; return [point(0.6 + (reach - 0.6) * u, up ? 0 : s, 1 + (up ? s : 0)), heat, fade * (1 - 0.5 * u)]; });
    return;
  }
  if (el === EL.fire) flames(b, p, arc, t, fade, loop, 0.68);
  if (el === EL.sigil)
    // the edge's path left in the air: bright where the blade is, thinning back along the swing
    for (const [deep, heat, alpha] of [[1.4, 0.5, 0.95], [0.32, 0.95, 1]] as const)
      b.patch(p, loop ? 64 : 26, 6, (u, v) => {
        const body = loop ? 0.25 + 0.75 * u : Math.sin(Math.PI * Math.min(1, 0.08 + 0.92 * u)) ** 0.7;
        return [arc(u, 0.62 * deep * body * v, 1 + 0.12 * Math.sin(Math.PI * v)), heat * (1 - 0.55 * v), alpha * fade * (1 - v) ** 0.8 * (0.25 + 0.75 * u)];
      });
  if (el === EL.earth) {
    const n = loop ? 72 : 25;
    for (let j = 0; j < n; j++) {
      const u = j / n,
        d = reach * noise(j + 12) * 0.57,
        size = (0.2 + 0.26 * noise(j)) * Math.sqrt(fade);
      gem(b, p, arc(u, d, 0.07 + Math.sin(k * Math.PI) * noise(j + 5) * 0.87), size, size * 2.1, j + k * 6, fade);
      gem(b, p, arc(u, d * 0.65, 0.07 + k * noise(j + 7) * 1.7), size * 0.27, size * 0.81, j + k * 4, fade);
    }
  }
  if (el === EL.lightning && move !== 'strike') {
    const n = loop ? 76 : 28;
    const path = (u: number) => {
      const offset = noise(Math.round(u * n) + Math.floor(k * 7)) - 0.5;
      const target = move === 'lash'
        ? point(reach * u, offset * 0.61 + Math.sin(9 * u) * 0.34, 1.24 + offset * 0.42)
        : arc(
            u,
            0.49 * offset + (loop ? 0 : reach * (1 - u) ** 3),
            1.12 + offset * 0.74 + 0.27 * Math.sin(10 * u + t * 8),
          );
      if (!socket) return target;
      const weight = Math.max(0, 1 - u * (loop ? 8 : 3)) ** 2;
      return target.map((v, i) => v + (socket[i] - v) * weight) as Point;
    };
    cord(b, p, path, n, 0.24, 0.37 * fade);
    cord(b, p, path, n, 0.078, fade, 0.8);
    for (let j = 1; j < n; j += 6) {
      const [x, h, y] = path(j / n);
      cord(
        b,
        p,
        (u) => [
          x + u * Math.sin(j * 2.4),
          h + u * Math.cos(j * 1.7) + 0.16 * Math.sin(u * 11),
          y + 0.72 * u * Math.cos(j * 2.4),
        ],
        7,
        0.046,
        fade,
      );
    }
  }
  if (el === EL.cold || el === EL.life) {
    const dash = move === 'dash';
    if (el === EL.life) link(b, point(0.4, 0, 1.2), point(reach, 0, 1.2), t);
    else {
      const n = dash ? 40 : 22;
      for (let j = 0; j < n; j++) {
        const u = noise(j),
          s = (noise(j + 6) - 0.5) * (dash ? 1.35 : 0.7),
          radius = (0.15 + 0.33 * noise(j + 5)) * fade;
        gem(
          b,
          p,
          point(reach * u, s, (dash ? 0.47 : 1.18) + k * noise(j + 1)),
          radius,
          0.9 + radius,
          r.face,
          0.32 * fade,
        );
      }
      gem(b, p, point(reach * 0.78, 0, 1.25), 0.21 * fade, reach * 0.64, r.face, fade);
    }
    burst(b, p, point(reach, 0, 1.2), k, 0.86, r.tick);
  }
}

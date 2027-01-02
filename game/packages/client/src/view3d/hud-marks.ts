/**
 * The HUD's marks attached to the world in the 3D view, drawn in HUD px (whole art pixels) at
 * where each body's point projects: the health bar over a hurt body, with the burn it will still take and its chill
 * strip, a "?" over an enemy steam has hidden everyone from, the damage and heal numbers that rise off a body, and Survive's rally ring
 * round a downed wizard with its progress and RALLY over them. The ring lies on the ground,
 * as an ellipse fitted to the projected circle; it isn't hidden by what stands in front of it.
 * `w` is the world as the view draws it (spells3d.ts statusView): a beam's target shows its burn and chill bars only once
 * the beam's line arrives, as on the body.
 * why: code/2026-12-14-beam-status-wait
 */
import { ARCH, KIND, bellShare, sunk, MAX_BODIES, MAX_SEATS, MAX_WALLS, MAX_ZONES, OLD, ORDER, ORDER_NAME, OATH_PHASE, PERKS, PT, SINK, STATUS, normalHp, oathNow, T, drumStopped, goesUnder, lordBeaten, lifeHpOf, lostInSteam, patientOf, rallyOf, sinkOf, sleeperOf, steamAbout, wayfarerOf, wellFree, workAdd, onLoad, type World, vidarDone, isRival } from '@wizard-sim/sim';
import { LOAD_TOP } from './furrow-fx';
import { PERCH } from './oath-army';
import { healthCol } from '../edge-marks-core';
import { DEBT, MENDED, healedNow } from './sunk-ring';
import { optOn } from '../dev-options';
import { arcOf, growthOf } from './fx/ward-arc';
import * as X from '../art/px';
import { clamp, easeOut, rand } from '../art/util';

/** What the marks need from the view: a body's drawn spot (sim u), and a sim point at a height over the ground -> HUD px. */
export interface MarkView {
  at(i: number): [number, number];
  /** Sim (x, y) at `h` u over the ground there -> HUD px (NaN when it is behind the camera). */
  toHud(x: number, y: number, h: number): { x: number; y: number };
  /** How far off the ground body i hangs (u), and its bars with it. */
  lift?(i: number): number;
}

/** The orders view's colour per group. */
const GROUP_COL = ['#ffd36b', '#7fd0ff', '#ff8a7a', '#9cf09a', '#d8a0ff', '#ffb060', '#80f0e0', '#f0f0f0'];

const FOE_H: Readonly<Partial<Record<number, number>>> = {
  [ARCH.oathSword]: 3.8, [ARCH.oathSpear]: 3.8, [ARCH.oathShield]: 3.8,
  [ARCH.follower]: 3.1, [ARCH.tallShade]: 5.2, [ARCH.crossbow]: 2.7, [ARCH.roper]: 2.3, [ARCH.doorwoman]: 2.9, [ARCH.fencer]: 2.7, [ARCH.captain]: 3.6,
  [ARCH.skeleton]: 2.3, [ARCH.deadDrummer]: 2.7, [ARCH.landlord]: 5.6, [ARCH.highwayman]: 2.7, [ARCH.cultist]: 2.4, [ARCH.cultBruiser]: 2.8, [ARCH.cultPriest]: 2.8, [ARCH.necromancer]: 3.8, [ARCH.deadKnight]: 3.8, [ARCH.warlord]: 5, [ARCH.vidar]: 3.2, [ARCH.iceWall]: 3, [ARCH.sunpriest]: 4.5, [ARCH.mirror]: 3.7, [ARCH.king]: 5.6, [ARCH.yrsa]: 4.2, [ARCH.oathKnight]: 3.8, [ARCH.door]: 3, [ARCH.bellTroll]: 6.8, [ARCH.bellCook]: 3.2, [ARCH.bellGate]: 3.4, [ARCH.bellLeg]: 2.6, [ARCH.bellLink]: 4.6, [ARCH.bellLid]: 2.4, [ARCH.carrier]: 4, [ARCH.hornblower]: 2.4, [ARCH.shade]: 2.6, [ARCH.yoke]: 7.6, [ARCH.yokeRoot]: 2, [ARCH.fern]: 1.9, [ARCH.rootwalker]: 2.6, [ARCH.pod]: 1, [ARCH.rootling]: 1.3, [ARCH.boar]: 1.8, [ARCH.greatBoar]: 2.9, [ARCH.stag]: 4.6, [ARCH.wolf]: 2.6, [ARCH.greyWolf]: 2.6 };
/** The king stands on top of his barrow (oath-people.ts), or with `leaps` is on his way down from it. */
export const onTop = (w: World, leaps = false): boolean => { const now = oathNow(w); return !!now && ((leaps && now.phase === OATH_PHASE.down && now.stage === 0) || now.phase === OATH_PHASE.march || (now.phase === OATH_PHASE.climbs && now.stage > 1)); };
/** A body's drawn height (u, to the top of its head or hat): the models' (view3d/bodies.ts: the wizard 2.7, a goblin 2.1). */
export function bodyHeight(w: World, i: number): number {
  const k = w.bodies.kind[i];
  if (k === KIND.wizard) return 2.7;
  if (k === KIND.dummy) return 2.4;
  if (wayfarerOf(w, i) >= 0) return 2.5; // the two at the ramp stand with their heads together
  if (patientOf(w, i) === OLD) return 3.6; // clear of his face as he lies on the stretcher
  if (sleeperOf(w, i) >= 0) return 2.4;
  const a = w.bodies.arch[i];
  if (a === ARCH.rival) return 2.7;
  if (a === ARCH.king && onTop(w)) return FOE_H[a]! + PERCH;
  if (onLoad(w, i)) return 1.8 + LOAD_TOP;
  return a === ARCH.brute || a === ARCH.chief ? 3.4 : a === ARCH.bramble ? 1.6 : a === ARCH.torchbearer ? 1.5 : FOE_H[a] ?? 1.8;
}

/** u to a boss at which a wizard's bars start on their way down from over the hat to under the feet, and at which they are there; and u down that is. */
const UNDER = { from: 5.6, at: 4.4, down: -0.9 } as const;
/** How far up (u) body i's bars and numbers stand: over its head; for a wizard with a boss right behind, as the camera looks, under the feet, so that they don't lie across him. */
export function barHeight(w: World, i: number): number {
  const b = w.bodies, top = bodyHeight(w, i) * growthOf(w, i);
  if (b.kind[i] !== KIND.wizard || !w.oath) return top;
  let k = 0;
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (b.kind[j] === KIND.enemy && b.arch[j] === ARCH.king) { const dy = b.y[i] - b.y[j], d = Math.hypot(b.x[i] - b.x[j], dy); k = Math.max(k, clamp((UNDER.from - d) / (UNDER.from - UNDER.at), 0, 1) * clamp(dy + 0.5, 0, 1)); }
  return top + (UNDER.down - top) * k * k * (3 - 2 * k);
}

/** One rising number: who it's on, where it was hit, its amount (or text), whether it's a heal, when it started. */
interface Pop { who: number; x: number; y: number; n: number; heal: boolean; text?: string; t0: number; seed: number; hx: number; hy: number; placed: boolean }
const POP_LIFE = 0.9;

/** HUD px from the view's top that the king's bar stops at. */
const TOP = 16;
/** Does body i show a health bar: hurt, burning or chilled? */
const barred = (w: World, i: number): boolean => {
  const b = w.bodies, who = patientOf(w, i);
  if (who >= 0 && w.inf!.phase[who] !== PT.down) return false; // the hurt at the well show theirs only while they can be healed
  if (sleeperOf(w, i) >= 0 && !wellFree(w)) return false; // nor before anyone has Life to heal them with
  if (w.bodies.arch[i] === ARCH.drum && drumStopped(w)) return false; // a wreck has no health to show
  if (b.arch[i] === ARCH.king && oathNow(w)?.phase === OATH_PHASE.climbs && oathNow(w)!.stage === 1) return false; // he is inside his barrow
  if (lordBeaten(w, i)) return false;
  if (vidarDone(w, i)) return false; // he kneels there, and nobody fights him any more
  if (goesUnder(w, i)) return false; // it would hang in the air where they stood
  if (isRival(w, i)) return true; // always: its red tells him from a friend
  if (lifeHpOf(w, i) > 0) return true; // a Life ward's extra shows for as long as it is worn
  return b.hp[i] < b.maxHp[i] || (bellShare(w, i) ?? 1) < 1 || b.chill[i] > 0.02 || (b.burn[i] > 0 && b.burnPool[i] > 0);
};

/** How far (px) the health bar over them stands up to clear their ward's arc. */
const archLift = (w: World, i: number): number => (arcOf(w, i).length ? 7 : 0);

/** Just over where body i's health bar is or would be, clear of what a Life ward adds to it (HUD px; NaN behind the camera). */
export function overBar(w: World, i: number, v: MarkView): { x: number; y: number } {
  const [sx, sy] = v.at(i), p = v.toHud(sx, sy, barHeight(w, i) + (v.lift?.(i) ?? 0));
  return { x: Math.round(p.x), y: Math.round(p.y) - 9 - archLift(w, i) - (i < MAX_SEATS && w.seats.lifeHp[i] > 0 ? 3 : 0) };
}

/** Just over body i's head, or over the arc of their ward (HUD px; NaN behind the camera). */
export function overHead(w: World, i: number, v: MarkView): { x: number; y: number } {
  const [sx, sy] = v.at(i), p = v.toHud(sx, sy, barHeight(w, i) + (v.lift?.(i) ?? 0));
  return { x: p.x, y: p.y - archLift(w, i) };
}

export class HudMarks {
  /** Room taken over a seat's health bar (HUD px; friend-runes.ts, self-marks.ts): the numbers rise from above it. */
  over: (seat: number) => number = () => 0;
  /** The seat whose health is told by the bars over your own wizard (self-marks.ts), or -1: none is drawn here for it. */
  own = -1;
  private pops: Pop[] = [];

  /** A sim event (t: sim seconds): hits and heals become numbers. */
  onEvent(kind: string, who: number, x: number, y: number, amount: number | undefined, text: string | undefined, tick: number, t: number): void {
    if ((kind !== 'hit' && kind !== 'heal') || who < 0) return;
    const amt = Math.round(amount ?? 0), heal = kind === 'heal';
    // a body taking hit after hit (a beam, a spray) shows one number that keeps counting up
    const open = !text && this.pops.find((p) => p.who === who && p.heal === heal && !p.text && t - p.t0 < 0.45);
    if (open) { open.n += amt; open.t0 = t; return; }
    if (amt > 0 || text) this.pops.push({ who, x, y, n: amt, heal, text, t0: t, seed: tick * 13 + (who + 2) * 101 + Math.round(x * 7), hx: 0, hy: 0, placed: false });
  }

  /** The room changed (its clock started over): forget what was showing. */
  reset(): void { this.pops.length = 0; }

  draw(c: X.Ctx, w: World, v: MarkView, t: number, ct: number): void {
    if (rallyOf(w)) this.rallies(c, w, v, ct);
    else if (sinkOf(w)) this.sunk(c, w, v);
    this.bars(c, w, v);
    this.lost(c, w, v, ct);
    this.drawPops(c, w, v, t);
    if (optOn('orders')) this.orders(c, w, v);
  }

  /** The dev view of the director (sim director.ts; ?orders=1): each grouped body's group and its order, over its head. */
  private orders(c: X.Ctx, w: World, v: MarkView): void {
    const b = w.bodies;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
      const g = b.grp[i];
      if (!b.kind[i] || g < 0) continue;
      const [sx, sy] = v.at(i), p = v.toHud(sx, sy, bodyHeight(w, i));
      if (Number.isNaN(p.x)) continue;
      const o = w.dir.order[g], tgt = o === ORDER.body ? w.dir.body[g] : -1;
      const str = `G${g} ${ORDER_NAME[o] ?? '?'}${tgt >= 0 ? ' ' + tgt : ''}`.toUpperCase();
      X.text(c, str, Math.round(p.x - str.length * 2), Math.round(p.y) - 16, GROUP_COL[g % GROUP_COL.length], '#0a0810');
    }
  }

  /** The health bar over each hurt (or burning, or chilled) body: 12 px wide (a brute's 18, the warlord's 34). */
  private bars(c: X.Ctx, w: World, v: MarkView): void {
    const b = w.bodies;
    for (let i = 0; i < MAX_BODIES; i++) {
      if (!b.kind[i] || b.downed[i]) continue;
      if (i === this.own || !barred(w, i) || sunk(w, i)) continue;
      const chill = Math.min(1, b.chill[i]), burning = b.burn[i] > 0 ? b.burnPool[i] : 0;
      const [sx, sy] = v.at(i), p = v.toHud(sx, sy, barHeight(w, i) + (v.lift?.(i) ?? 0));
      if (Number.isNaN(p.x)) continue;
      // (up on his barrow he can be over the view's top, while it is his health they fight for)
      if (b.arch[i] === ARCH.king && onTop(w)) p.y = Math.max(p.y, TOP);
      const own = normalHp(w, i), more = b.maxHp[i] - own, has = Math.max(0, Math.min(own, b.hp[i])), sound = bellShare(w, i) ?? has / own;
      const wd = b.arch[i] === ARCH.warlord ? 34 : (b.arch[i] === ARCH.brute || b.arch[i] === ARCH.carrier || b.arch[i] === ARCH.chief || b.arch[i] === ARCH.bellTroll || b.arch[i] === ARCH.bellCook) && b.kind[i] === KIND.enemy ? 18 : 12, cold = chill > 0.02;
      const x = Math.round(p.x - wd / 2), y = Math.round(p.y) - 7 - archLift(w, i);
      // a Life ward: a thick gold rim round the bar while there is extra health, a thin dull one when it is spent
      if (more > 0 && b.hp[i] <= own + 0.5) X.rect(c, x - 2, y - 2, wd + 4, cold ? 7 : 6, '#94702f');
      else if (more > 0) {
        const h = cold ? 9 : 8;
        X.rect(c, x - 4, y - 3, wd + 8, h, '#5a2d08'); X.rect(c, x - 3, y - 4, wd + 6, h + 2, '#5a2d08');
        X.rect(c, x - 3, y - 2, wd + 6, h - 2, '#f0ae24'); X.rect(c, x - 2, y - 3, wd + 4, h, '#f0ae24'); X.rect(c, x - 2, y - 3, wd + 4, 1, '#fff0a8');
      }
      X.rect(c, x - 1, y - 1, wd + 2, cold ? 5 : 4, '#120e1a'); X.rect(c, x, y, wd, 2, '#3a1420');
      const fill = Math.max(1, Math.round(wd * sound));
      X.rect(c, x, y, fill, 2, b.team[i] === 1 ? healthCol(sound) : '#e05a5a');
      // the health this burn will still take, if nothing puts it out
      if (burning > 0) { const left = Math.round(wd * Math.max(0, Math.min(1, (b.hp[i] - burning) / own))); if (left < fill) X.rect(c, x + left, y, fill - left, 2, '#ff9a2a'); }
      // and its extra health is gold laid over the (then full) bar
      if (more > 0) {
        const at = (hp: number): number => Math.round(wd * Math.max(0, Math.min(1, (hp - own) / more))), f = at(b.hp[i]), left = burning > 0 ? at(b.hp[i] - burning) : f;
        if (f > 0) { X.rect(c, x, y, f, 2, '#ffd048'); X.rect(c, x, y, f, 1, '#fff6c0'); }
        if (left < f) X.rect(c, x + left, y, f - left, 2, '#ff7a2a');
      }
      // the frost pool, a 1 px strip that brightens once there's enough for Water to freeze
      if (cold) { X.rect(c, x, y + 2, wd, 1, '#1c2c44'); X.rect(c, x, y + 2, Math.max(1, Math.round(wd * chill)), 1, chill >= STATUS.freezeMin ? X.FROST[1] : X.FROST[3]); }
    }
  }

  /** Steam hides you (sim veil.ts): a "?" bobs over each enemy that has lost its target to it, so the team sees the cover working. */
  private lost(c: X.Ctx, w: World, v: MarkView, ct: number): void {
    if (!steamAbout(w)) return;
    let asked = 0;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
      if (w.bodies.kind[i] !== KIND.enemy) continue;
      asked++;
      if (!lostInSteam(w, i)) continue;
      const [sx, sy] = v.at(i), p = v.toHud(sx, sy, bodyHeight(w, i));
      if (Number.isNaN(p.x)) continue;
      // close over the head, or over the health bar when it shows one; each at its own moment of the bob
      X.text(c, '?', Math.round(p.x) - 3, Math.round(p.y - (barred(w, i) ? 20 : 14) + Math.sin(ct * 4 + i * 1.7)), '#fff6e4', '#2a2433', 2);
    }
    workAdd('lost marks', asked * MAX_SEATS * (MAX_ZONES + MAX_WALLS));   // the slots hiddenFrom may look through
  }

  /** Small damage and heal numbers: rise a few pixels over the head and fade (dithered), following the body while it lives. */
  private drawPops(c: X.Ctx, w: World, v: MarkView, t: number): void {
    const b = w.bodies;
    for (let k = this.pops.length - 1; k >= 0; k--) {
      const f = this.pops[k], e = t - f.t0;
      if (e > POP_LIFE || e < -0.1) { this.pops.splice(k, 1); continue; }
      if (b.kind[f.who]) { const [x, y] = v.at(f.who); f.hx = x; f.hy = y; f.placed = true; }
      const p = f.placed ? v.toHud(f.hx, f.hy, barHeight(w, f.who)) : v.toHud(f.x, f.y, 2);
      if (Number.isNaN(p.x)) continue;
      // clear of the bars, which stand higher over an arc or in a Life ward's rim
      const lift = f.placed ? archLift(w, f.who) + (lifeHpOf(w, f.who) > 0 && f.who !== this.own ? 4 : 0) + (f.who < MAX_SEATS ? this.over(f.who) : 0) : 0;
      const q = Math.max(0, e) / POP_LIFE, px2 = p.x + (rand(f.seed, 1) - 0.5) * 8, py2 = p.y - 14 - lift - easeOut(Math.min(1, q * 1.6)) * 8;
      if (q > 0.7 && X.bay(Math.round(px2), Math.round(py2 + e * 60)) < (q - 0.7) / 0.3) continue;
      const str = f.text ? f.text : (f.heal ? '+' : '') + f.n;
      const col = f.text ? '#ffd36b' : f.heal ? X.LIFE[1] : f.n >= 20 ? '#ffd860' : '#f4f0f8';
      X.text(c, str, Math.round(px2 - str.length * 2), Math.round(py2), col, '#120e1a');
    }
  }

  /**
   * A wizard below zero (sim sink.ts): over them the health they owe (the ring round them is sunk-ring.ts), a bar that
   * grows from its right end to the left as they sink and shrinks as they are healed (framed green). Sunk to the floor it is full and grey.
   */
  private sunk(c: X.Ctx, w: World, v: MarkView): void {
    const b = w.bodies, k = sinkOf(w)!, WD = 24;
    for (let d = 0; d < MAX_SEATS; d++) {
      if (b.kind[d] !== KIND.wizard || !b.downed[d]) continue;
      const [sx, sy] = v.at(d), top = v.toHud(sx, sy, 1.2);
      if (Number.isNaN(top.x)) continue;
      const out = k.out[d] === 1, healed = healedNow(w, d);
      const x = Math.round(top.x - WD / 2), y = Math.round(top.y) - 8, fill = Math.round(WD * clamp(-b.hp[d] / (SINK.floor * b.maxHp[d]), 0, 1));
      // (green is only ever the frame: green in the bar would read as health they have)
      if (healed) X.rect(c, x - 2, y - 2, WD + 4, 7, MENDED);
      X.rect(c, x - 1, y - 1, WD + 2, 5, '#120e1a'); X.rect(c, x, y, WD, 3, '#3a1420');
      if (fill > 0) X.rect(c, x + WD - fill, y, fill, 3, out ? '#6d6878' : DEBT);
    }
  }

  /**
   * Rally (Survive): a downed wizard lies in a faint dashed green ring the size of the rally range; while someone rallies
   * them a ring outside the body fills clockwise in the rescuer's colour, and RALLY floats over them.
   */
  private rallies(c: X.Ctx, w: World, v: MarkView, ct: number): void {
    const r = rallyOf(w)!, b = w.bodies, TAU = Math.PI * 2;
    for (let d = 0; d < MAX_SEATS; d++) {
      if (b.kind[d] !== KIND.wizard || !b.downed[d]) continue;
      const [sx, sy] = v.at(d), o = v.toHud(sx, sy, 0);
      if (Number.isNaN(o.x)) continue;
      /** The ground circle of radius R u round the body, as a screen ellipse. */
      const radii = (R: number): [number, number] => {
        const e = v.toHud(sx + R, sy, 0), n = v.toHud(sx, sy - R, 0), s = v.toHud(sx, sy + R, 0);
        return [Math.abs(e.x - o.x), Math.abs(s.y - n.y) / 2];
      };
      const p = 0.5 + 0.5 * Math.sin(ct * 3), [R0x, R0y] = radii(PERKS.rallyRange);
      for (let k = 0; k < 16; k++) { const a0 = (k / 16) * TAU + ct * 0.4; X.ring(c, o.x, o.y, R0x, R0y, X.LIFE[2], 0.35 + 0.15 * p, a0, a0 + TAU / 32); }
      const by = r.rallyBy[d], f = clamp(r.rally[d] / T(PERKS.rallyTime), 0, 1);
      if (by < 0 || f <= 0) continue;
      const team = X.TEAMS[by % 4], [rx, ry] = radii(b.r[d] + 0.75), k = ry / Math.max(1, rx), a0 = -Math.PI / 2, a1 = a0 + f * TAU;
      X.ellipse(c, o.x, o.y, rx, ry, X.LIFE[3], 0.15 + 0.2 * f);
      for (let j = -1; j <= 1; j++) X.ring(c, o.x, o.y, rx + j, (rx + j) * k, '#1a1726', 0.7);
      X.ring(c, o.x, o.y, rx - 1, (rx - 1) * k, X.LIFE[1], 0.9, a0, a1);
      X.ring(c, o.x, o.y, rx, rx * k, team.light, 1, a0, a1);
      X.ring(c, o.x, o.y, rx + 1, (rx + 1) * k, team.main, 1, a0, a1);
      X.rect(c, o.x + Math.cos(a1) * rx - 1, o.y + Math.sin(a1) * ry - 1, 3, 3, '#ffffff');
      const label = 'RALLY', tw = label.length * 4 - 1, top = v.toHud(sx, sy, 1.2);
      X.text(c, label, Math.round(o.x - Math.floor(tw / 2)), Math.round(top.y) - 10 - Math.round(p), team.light, '#0a0810');
    }
  }
}

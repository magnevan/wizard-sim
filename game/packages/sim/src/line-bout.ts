/**
 * The sergeant plays the goblin (docs/explorations/2026-12-22-opening-made-clear.md): a chalk line at the foot of the yard's
 * steps is the gate, she walks for it, and only a wizard who bars her way is swung at. It runs in the opening's guards'
 * yard (yard-gate.ts) and in the practice room, on her body and state from bout.ts.
 *
 *   SHOW   (st.show, over the phases below) until a wizard steps in front of the line she and the old soldier show it:
 *          he hops and throws her once, is too slow once, and she taps the line.
 *   BACK, WAIT  to her place, and there until a wizard is in front of the line or she has waited long enough.
 *   WALK   for the line, never faster for anyone.
 *   RAISE  somebody bars her way: the maul goes up and she keeps walking, to them if they are in front of the line. It starts to fall only with them within LINE.fall.
 *   SWING  it falls on everyone near. A hop pressed while it falls beats it (bout.ts hopNow).
 *   OPEN   she leans on the maul: a Heavy with the plain blade, from any side, throws her back the way she came (THROWN).
 *   RECOVER  she shakes that off. Won after LINE.throws, once everyone who counts has landed one: KNEEL, RISE.
 *   TAP    nobody stopped her: her foot is on the line.
 *   CLEAR  (at her place) the drum is loose, after a win, LINE.taps taps, or LINE.limit s from her first raise.
 *
 * All of it lives in w.bout and her body, and runs inside step(). why: code/2026-12-22-line-bout
 */
import { ARCH } from './archetypes';
import type { Blow } from './blows';
import {
  BOUT, BOUT_PHASE, BOUT_SEAT, BS, boutCounts, dodged, faceHer, glance, go, layHer, markHops, meet, steady,
} from './bout';
import { T } from './config';
import { DID, DRUM_PHASE, DS, breakLoose, drumAt, practiceDrum } from './drum';
import { EL } from './elements';
import { len } from './geom';
import { EV, KIND, MAX_SEATS, type World } from './world';

export const LINE = {
  /** u from the drum's middle: the line's middle, half its length (from wall to wall at the steps' foot), and her place. */
  x: 0, y: 11.5, half: 5.5, startX: 10.5, startY: 2,
  /** u: the ground in front of the line reaches this far in from it, past its ends, and behind it. */
  deep: 3.5, side: 1, behind: 1.2,
  /** u/s: for the line, and back to her place. */
  walk: 2.5, back: 4.5,
  /** u from whoever bars her way: the maul goes up (sooner for somebody new, or after LINE.easeAt taps), falls, and she comes no nearer. */
  raiseAt: 5, raiseEarly: 7, fall: 1.8, near: 1.5,
  /** u either side of her path that a wizard bars it. */
  wide: 1.8,
  /** s the maul is up at least; the same, sooner. */
  raise: 1.2, raiseLong: 2.2,
  /** s the opening lasts. u a Heavy throws her, and s it takes her to slide that far and to shake it off. */
  open: 2.8, throwBack: 4, slide: 0.5, shake: 0.7,
  /** s her foot is on the line, and that she stands at her place before she sets off. */
  tap: 1.4, ready: 0.4,
  /** s the line that says why has before she sets off. */
  brief: 5,
  /** u up her path from the line that she says it, and s before it is over that she turns for her place. */
  tellAt: 6.5, tellEnd: 1.9,
  /** s after the first pair of straw falls, and after the first lit blade, that she sets off with nobody in front of the line. */
  afterFold: 20, afterBlade: 25,
  /** Throws that win it. Taps after which the maul goes up sooner, and after which the drum breaks loose; so it does `limit` s from her first raise. */
  throws: 2, easeAt: 2, taps: 4, limit: 60,
  /** s on the ground, laughing, and getting up. */
  sit: 2.4, rise: 0.7,
} as const;

/** The old soldier, no body: he stands, walks, hops, strikes, lies knocked down, gets up again, or sits hurt where he fell. */
export const BRAM = { stand: 0, walk: 1, hop: 2, strike: 3, down: 4, rise: 5, sit: 6 } as const;
export const BRAM_AT = {
  /** u up her path from the line that he bars it; from the drum's middle, where he stands once the show is over (behind her place, clear of the wizards and of any way she takes, and in front of the wall as the camera sees it). */
  post: 3.2, sideX: 10.6, sideY: 4.6,
  /** u/s he walks. s before the maul lands that he hops, how long that takes, and u it carries him back; u aside a blow knocks him. */
  walk: 3.5, hopAt: 0.4, hop: 0.35, hopFar: 2, knock: 2.2,
  /** s into the opening that he starts his Heavy, and that it takes to land. */
  strikeAt: 0.9, strike: 0.6,
  /** s after she turns from the line that he starts to get up, once she is past him, and that it takes. u he keeps from her as he walks, going round her. */
  riseAt: 0.9, rise: 1, clear: 1.9,
  /** s between one showing and the next. s he takes to sit up once the drum that knocked him down has stopped. */
  rest: 1.5, sit: 2,
} as const;

/** Are she and the old soldier showing it? */
export const lineShow = (w: World): boolean => !!w.bout && w.bout.state[BS.show] === 1;
/** Is the yard laid out: is the old soldier somewhere in it (w.bout.at)? */
export const lineLaid = (w: World): boolean => !!w.bout && (practiceDrum(w) || w.drum!.state[DS.laid] === 1);

/** The line's middle. */
export const lineAt = (w: World): [number, number] => { const [x, y] = drumAt(w); return [x + LINE.x, y + LINE.y]; };
const startAt = (w: World): [number, number] => { const [x, y] = drumAt(w); return [x + LINE.startX, y + LINE.startY]; };
/** Is she at her place, and not on her way? */
export const atPlace = (w: World): boolean => { const [x, y] = startAt(w), her = w.bout!.state[BS.her]; return her >= 0 && len(w.bodies.x[her] - x, w.bodies.y[her] - y) < 0.2; };
/** The spot `u` up her path from the line's middle. */
const upPath = (w: World, u: number): [number, number] => {
  const [lx, ly] = lineAt(w), [sx, sy] = startAt(w), d = len(sx - lx, sy - ly);
  return [lx + ((sx - lx) / d) * u, ly + ((sy - ly) / d) * u];
};
/** Where the old soldier bars her way in the show. */
const postAt = (w: World): [number, number] => upPath(w, BRAM_AT.post);
const sideAt = (w: World): [number, number] => { const [x, y] = drumAt(w); return [x + BRAM_AT.sideX, y + BRAM_AT.sideY]; };

/** Her body at her place (unless she is `gone` to the battery) and the old soldier at his, once the drum is laid. `over`: the drum was stopped before anyone came. */
export function layLine(w: World, over = false, gone = false): void {
  if (!gone) layHer(w, ...startAt(w));
  restart(w);
  if (!over) return;
  const at = w.bout!.at, [x, y] = sideAt(w);
  at[0] = x; at[1] = y;
  quietLine(w);
}

/** The exercise over where it stands, for a yard ended early: no blow, target or ring left hanging, and the old soldier sat down where he is. */
export function quietLine(w: World): void {
  const st = w.bout!.state;
  for (const k of [BS.t, BS.dur, BS.rockT, BS.glanceT, BS.show, BS.brief]) st[k] = 0;
  st[BS.phase] = BOUT_PHASE.clear; st[BS.target] = -1;
  st[BS.bram] = BRAM.sit; st[BS.bramT] = T(BRAM_AT.sit);
}

/** From the top: the show. */
function restart(w: World): void {
  const bt = w.bout!, st = bt.state, [x, y] = postAt(w);
  for (const k of [BS.lit, BS.throws, BS.taps, BS.felled, BS.raised, BS.brief, BS.fresh, BS.bram, BS.bramT]) st[k] = 0;
  st[BS.show] = 1; st[BS.target] = -1;
  for (let i = 0; i < MAX_SEATS; i++) bt.seat[i] &= BOUT_SEAT.in;
  bt.at[0] = x; bt.at[1] = y;
  if (w.talk && practiceDrum(w)) w.talk.told.fill(0); // (elsewhere it runs once, and others have spoken)
  go(w, BOUT_PHASE.back);
}

/** Is wizard i on the ground in front of the line? */
export function inFront(w: World, i: number): boolean {
  const [lx, ly] = lineAt(w), dx = Math.abs(w.bodies.x[i] - lx), dy = ly - w.bodies.y[i];
  return w.bodies.kind[i] === KIND.wizard && dx <= LINE.half + LINE.side && dy <= LINE.deep && dy >= -LINE.behind;
}

/**
 * Is wizard i at it: on the floor, and at the keys lately. In front of the line a longer wait is the exercise itself (she
 * has said to wait for the fall), so there it is as long as they count at all.
 */
export function atLine(w: World, i: number): boolean {
  return boutCounts(w, i) && w.bout!.offT[i] === 0 && (w.bout!.idleT[i] <= T(BOUT.aimIdle) || inFront(w, i));
}

/** Has everyone who counts landed a Heavy (and does anyone count)? */
export function lineShown(w: World): boolean {
  let n = 0;
  for (let i = 0; i < MAX_SEATS; i++) if (boutCounts(w, i)) { if (!(w.bout!.seat[i] & BOUT_SEAT.done)) return false; n++; }
  return n > 0;
}
/** Can wizard i stop her: at it and up, not beaten this time, and with a Heavy still to land (once everyone has, all can again). */
export function canBar(w: World, i: number): boolean {
  const s = w.bout!.seat[i];
  return atLine(w, i) && !(w.bodies.down[i] > 0) && !(s & BOUT_SEAT.beaten) && (!(s & BOUT_SEAT.done) || lineShown(w));
}

/** Where on the line she is heading: behind the nearest wizard in front of it, and of her, who can stop her, else its middle. */
function goal(w: World): [number, number] {
  const [lx, ly] = lineAt(w), b = w.bodies, her = w.bout!.state[BS.her];
  let x = lx, best = Infinity;
  if (!w.bout!.state[BS.show]) for (let i = 0; i < MAX_SEATS; i++) {
    if (!canBar(w, i) || !ahead(w, i)) continue;
    const d = len(b.x[i] - b.x[her], b.y[i] - b.y[her]);
    if (d < best) { best = d; x = Math.max(lx - LINE.half, Math.min(lx + LINE.half, b.x[i])); }
  }
  return [x, ly];
}

/** Is wizard i in front of the line with her still to come past them? */
const ahead = (w: World, i: number): boolean => inFront(w, i) && w.bodies.y[i] >= w.bodies.y[w.bout!.state[BS.her]];

/** Does somebody at (px, py) stand between her and (gx, gy), or just behind it? */
function between(w: World, px: number, py: number, gx: number, gy: number): boolean {
  const b = w.bodies, her = w.bout!.state[BS.her], dx = gx - b.x[her], dy = gy - b.y[her], d = len(dx, dy);
  const rx = px - b.x[her], ry = py - b.y[her];
  if (d < 0.05) return ry >= 0 && len(rx, ry) <= LINE.wide; // on the line already
  const along = (rx * dx + ry * dy) / d, off = Math.abs(rx * dy - ry * dx) / d;
  return along > 0 && along <= d + LINE.behind && off <= LINE.wide;
}

/** Whoever bars her way to (gx, gy), nearest first, and how far off: a seat, MAX_SEATS for the old soldier, -1 for nobody. */
function barring(w: World, gx: number, gy: number): { who: number; d: number } {
  const b = w.bodies, bt = w.bout!, her = bt.state[BS.her];
  if (bt.state[BS.show]) {
    const there = bt.state[BS.bram] !== BRAM.down && between(w, bt.at[0], bt.at[1], gx, gy);
    return { who: there ? MAX_SEATS : -1, d: len(bt.at[0] - b.x[her], bt.at[1] - b.y[her]) };
  }
  let who = -1, best = Infinity;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!canBar(w, i) || !(ahead(w, i) || between(w, b.x[i], b.y[i], gx, gy))) continue;
    const d = len(b.x[i] - b.x[her], b.y[i] - b.y[her]);
    if (d < best) { best = d; who = i; }
  }
  return { who, d: best };
}

/** A step straight to (x, y) at `speed`. True: she is there. */
function stepTo(w: World, x: number, y: number, speed: number): boolean {
  const b = w.bodies, her = w.bout!.state[BS.her], dx = x - b.x[her], dy = y - b.y[her], d = len(dx, dy), step = speed / 60;
  if (d <= step) { b.x[her] = x; b.y[her] = y; return true; }
  faceHer(w, x, y);
  b.x[her] += (dx / d) * step; b.y[her] += (dy / d) * step;
  return false;
}

/** Nobody is beaten any more: she has tapped the line, or been thrown. */
const forgive = (w: World): void => { for (let i = 0; i < MAX_SEATS; i++) w.bout!.seat[i] &= ~BOUT_SEAT.beaten; };

/** A Heavy landed in her opening: back the way she came, whichever side it came from. */
function throwHer(w: World): void {
  const bt = w.bout!, st = bt.state, b = w.bodies, her = st[BS.her], [sx, sy] = startAt(w);
  const dx = sx - b.x[her], dy = sy - b.y[her], d = len(dx, dy), far = d > 1e-6 ? Math.min(LINE.throwBack, d) / d : 0;
  bt.aim[0] = dx * far; bt.aim[1] = dy * far;
  st[BS.throws]++;
  st[BS.rockT] = T(BOUT.rock);
  forgive(w);
  go(w, BOUT_PHASE.thrown, LINE.slide);
}

/** The maul lands: everyone near who hasn't hopped goes down until she straightens. In the show it is meant for the old soldier alone. */
function lands(w: World): void {
  const b = w.bodies, bt = w.bout!, st = bt.state, her = st[BS.her];
  if (!st[BS.show]) for (let i = 0; i < MAX_SEATS; i++) {
    if (b.kind[i] !== KIND.wizard || b.down[i] > 0) continue;
    const near = len(b.x[i] - b.x[her], b.y[i] - b.y[her]) <= BOUT.reach;
    if (dodged(w, i) && (near || i === st[BS.target])) bt.seat[i] |= BOUT_SEAT.hopOk;
    else if (near && meet(w, i, LINE.open)) bt.seat[i] |= BOUT_SEAT.beaten;
  }
  go(w, BOUT_PHASE.open, LINE.open);
}

/** The show is over: she says why, then goes to her place, and he out of the way. */
function endShow(w: World): void {
  const st = w.bout!.state;
  st[BS.show] = 0; st[BS.throws] = 0; st[BS.target] = -1;
  st[BS.brief] = T(LINE.brief);
  go(w, BOUT_PHASE.back);
}

/** She is done, whatever she was at. */
function clear(w: World): void {
  const st = w.bout!.state;
  go(w, BOUT_PHASE.clear);
  st[BS.target] = -1; st[BS.show] = 0; st[BS.brief] = 0;
}

/** The drum's turn. */
function loosen(w: World): void {
  clear(w);
  breakLoose(w);
}

/** The old soldier's walk, a step at a time, round her if she is in his way. True: he is there. */
function bramTo(w: World, [x, y]: readonly [number, number], speed: number): boolean {
  const at = w.bout!.at, dx = x - at[0], dy = y - at[1], d = len(dx, dy), step = speed / 60;
  if (d <= step) { at[0] = x; at[1] = y; return true; }
  const b = w.bodies, her = w.bout!.state[BS.her], hx = b.x[her] - at[0], hy = b.y[her] - at[1], h = len(hx, hy);
  let ux = dx / d, uy = dy / d;
  if (h > 1e-6 && h < BRAM_AT.clear && ux * hx + uy * hy > 0) { // toward her: along her side that is nearer his way, and off a little
    const side = ux * hy - uy * hx > 0 ? 1 : -1, off = 1 - h / BRAM_AT.clear;
    const tx = (side * hy - hx * off) / h, ty = (-side * hx - hy * off) / h, t = len(tx, ty);
    ux = tx / t; uy = ty / t;
  }
  at[0] += ux * step; at[1] += uy * step;
  return false;
}

/** The old soldier each tick: his half of the show, and out of the way after it. */
function tickBram(w: World): void {
  const bt = w.bout!, st = bt.state, b = w.bodies, her = st[BS.her], p = st[BS.phase];
  const act = (a: number) => { st[BS.bram] = a; st[BS.bramT] = 0; };
  st[BS.bramT]++;
  if (w.drum!.state[DS.phase] !== DRUM_PHASE.calm) { // the first arm round knocks him flat; once it has stopped he sits up, hurt, and stays there (in the practice room he gets up to show it again)
    const stopped = w.drum!.state[DS.phase] === DRUM_PHASE.done;
    if (w.drum!.state[DS.phase] === DRUM_PHASE.wild && st[BS.bram] !== BRAM.down) act(BRAM.down);
    else if (stopped && !practiceDrum(w)) { if (st[BS.bram] !== BRAM.sit) act(BRAM.sit); }
    else if (stopped && st[BS.bram] === BRAM.down) act(BRAM.rise);
    else if (stopped && st[BS.bram] !== BRAM.stand && (st[BS.bram] !== BRAM.rise || st[BS.bramT] >= T(BRAM_AT.rise))) act(BRAM.stand);
    return;
  }
  const dx = bt.at[0] - b.x[her], dy = bt.at[1] - b.y[her], d = len(dx, dy) || 1, ux = dx / d, uy = dy / d;
  const slide = (x: number, y: number, far: number, s: number) => { if (st[BS.bramT] <= T(s)) { bt.at[0] += (x * far) / T(s); bt.at[1] += (y * far) / T(s); } };
  if (st[BS.bram] === BRAM.down && (!st[BS.show] || (p === BOUT_PHASE.back && st[BS.t] >= T(BRAM_AT.riseAt)))) act(BRAM.rise);
  if (st[BS.bram] === BRAM.rise) { if (st[BS.bramT] >= T(BRAM_AT.rise)) act(BRAM.stand); return; }
  if (!st[BS.show]) {
    act(bramTo(w, sideAt(w), BRAM_AT.walk) ? BRAM.stand : BRAM.walk);
    return;
  }
  switch (st[BS.bram]) {
    case BRAM.hop: slide(ux, uy, BRAM_AT.hopFar, BRAM_AT.hop); if (st[BS.bramT] >= T(BRAM_AT.hop)) act(BRAM.stand); return;
    case BRAM.strike:
      if (st[BS.bramT] === T(BRAM_AT.strike) && p === BOUT_PHASE.open) throwHer(w);
      if (st[BS.bramT] >= T(BRAM_AT.strike) + T(0.4)) act(BRAM.stand);
      return;
    case BRAM.down: slide(-uy, ux, BRAM_AT.knock, 0.3); return;
  }
  if (p === BOUT_PHASE.swing) { if (!st[BS.throws] && st[BS.dur] - st[BS.t] === T(BRAM_AT.hopAt)) act(BRAM.hop); return; }
  if (p === BOUT_PHASE.open) {
    if (st[BS.throws]) { if (st[BS.t] <= 1) act(BRAM.down); return; }
    if (st[BS.t] >= T(BRAM_AT.strikeAt)) { if (d <= 2.4) act(BRAM.strike); else { st[BS.bram] = BRAM.walk; bramTo(w, [b.x[her], b.y[her]], BRAM_AT.walk); } }
    return;
  }
  st[BS.bram] = p !== BOUT_PHASE.raise && !bramTo(w, postAt(w), BRAM_AT.walk) ? BRAM.walk : BRAM.stand;
}

/** Is it time she set off whether or not anyone is in front of the line, or will be in `early` s? */
const timeUp = (st: Int32Array, early = 0): boolean => st[BS.felled] >= T(LINE.afterFold - early) || st[BS.lit] >= T(LINE.afterBlade - early);

/** The exercise each tick, before the drum's. */
export function tickLine(w: World): void {
  const bt = w.bout!, st = bt.state, b = w.bodies, her = st[BS.her], loose = w.drum!.state[DS.phase];
  if (her < 0) return; // she has gone to the battery (battery-guard.ts)
  steady(w);
  tickBram(w);
  if (loose !== DRUM_PHASE.calm) {
    if (st[BS.phase] !== BOUT_PHASE.clear) clear(w);
    if (loose !== DRUM_PHASE.still) stepTo(w, ...startAt(w), LINE.back); // she stops with everything else in the stillness
    return;
  }
  if (st[BS.phase] === BOUT_PHASE.clear) restart(w); // calm again
  const show = st[BS.show] === 1;
  let here = false, busy = false, lit = false;
  for (let i = 0; i < MAX_SEATS; i++) if (boutCounts(w, i)) { here = true; busy ||= atLine(w, i); lit ||= w.seats.weapon[i] === EL.sigil; }
  if (busy) { // the clocks stand still while nobody is at it
    if (lit || st[BS.lit]) st[BS.lit]++;
    if (st[BS.felled] || w.drum!.did.some((d) => d & DID.fold)) st[BS.felled]++;
    if (st[BS.raised]) st[BS.raised]++;
  }
  if (st[BS.brief] > 0) st[BS.brief]--;
  st[BS.t]++;
  markHops(w);
  let front = false, ready = false;
  for (let i = 0; i < MAX_SEATS; i++) if (canBar(w, i) && inFront(w, i)) { front = true; ready ||= w.seats.weapon[i] === EL.sigil; }
  if (show && (front || timeUp(st, LINE.brief))) { endShow(w); return; }
  const over = st[BS.t] >= st[BS.dur], won = !show && st[BS.throws] >= LINE.throws && lineShown(w);
  // (never with everybody gone; in the show only when the yard is hurried along, yard-gate.ts)
  const late = here && ((!show && st[BS.taps] >= LINE.taps) || st[BS.raised] >= T(LINE.limit));
  switch (st[BS.phase]) {
    case BOUT_PHASE.back:
      if (st[BS.brief] > T(LINE.tellEnd)) { // she says why from near enough to be seen, facing the line
        if (stepTo(w, ...upPath(w, LINE.tellAt), LINE.back)) faceHer(w, ...lineAt(w));
        break;
      }
      if (stepTo(w, ...startAt(w), LINE.back)) go(w, BOUT_PHASE.wait, show ? BRAM_AT.rest : LINE.ready);
      if (late) loosen(w);
      break;
    case BOUT_PHASE.wait: {
      const [lx, ly] = lineAt(w);
      faceHer(w, lx, ly);
      if (late) loosen(w);
      else if (won) go(w, BOUT_PHASE.kneel, LINE.sit);
      else if (over && (show ? st[BS.bram] === BRAM.stand : busy && !st[BS.brief] && (ready || timeUp(st)))) {
        if (show) st[BS.throws] = 0;
        go(w, BOUT_PHASE.walk);
      }
      break;
    }
    case BOUT_PHASE.walk: {
      if (late) { loosen(w); break; }
      if (won) { go(w, BOUT_PHASE.kneel, LINE.sit); break; }
      if (!show && !busy) { st[BS.target] = -1; go(w, BOUT_PHASE.back); break; } // the yard waits
      const [gx, gy] = goal(w), { who, d } = barring(w, gx, gy);
      st[BS.target] = who < MAX_SEATS ? who : -1;
      const fresh = who >= 0 && who < MAX_SEATS && !(bt.seat[who] & BOUT_SEAT.swung), early = fresh || (!show && st[BS.taps] >= LINE.easeAt);
      if (who >= 0 && d <= (early ? LINE.raiseEarly : LINE.raiseAt)) {
        st[BS.fresh] = fresh ? 1 : 0;
        if (who < MAX_SEATS) { bt.seat[who] |= BOUT_SEAT.swung; st[BS.raised] ||= 1; }
        go(w, BOUT_PHASE.raise, early ? LINE.raiseLong : LINE.raise);
      } else if (stepTo(w, gx, gy, LINE.walk)) { if (!show) st[BS.taps]++; go(w, BOUT_PHASE.tap, LINE.tap); }
      break;
    }
    case BOUT_PHASE.raise: {
      const [gx, gy] = goal(w), { who, d } = barring(w, gx, gy);
      if (late) { loosen(w); break; } // nothing has started to fall
      if (who < 0) { st[BS.target] = -1; go(w, BOUT_PHASE.walk); break; } // they stood aside
      st[BS.target] = who < MAX_SEATS ? who : -1;
      if (who < MAX_SEATS && !(bt.seat[who] & BOUT_SEAT.swung)) { // somebody new has stepped nearer: their own warning, from the top
        bt.seat[who] |= BOUT_SEAT.swung; st[BS.fresh] = 1;
        go(w, BOUT_PHASE.raise, LINE.raiseLong);
        break;
      }
      // on toward the line, or to whoever is in front of it: the maul is meant for them now, though they stand off her path
      const them = who < MAX_SEATS && ahead(w, who);
      if (d > LINE.near) stepTo(w, them ? b.x[who] : gx, them ? Math.min(b.y[who], gy) : gy, LINE.walk);
      if (d <= LINE.fall && over) go(w, BOUT_PHASE.swing, BOUT.swing);
      break;
    }
    case BOUT_PHASE.swing:
      if (over) lands(w);
      break;
    case BOUT_PHASE.open:
      if (over) go(w, BOUT_PHASE.walk);
      break;
    case BOUT_PHASE.thrown: {
      const u = (k: number) => 1 - (1 - k / st[BS.dur]) * (1 - k / st[BS.dur]), step = u(st[BS.t]) - u(st[BS.t] - 1); // fast, then slower
      b.x[her] += bt.aim[0] * step; b.y[her] += bt.aim[1] * step;
      if (over) go(w, BOUT_PHASE.recover, LINE.shake);
      break;
    }
    case BOUT_PHASE.recover:
      if (over) go(w, won ? BOUT_PHASE.kneel : BOUT_PHASE.walk, won ? LINE.sit : 0);
      break;
    case BOUT_PHASE.tap:
      if (!over) break;
      forgive(w);
      if (late) loosen(w); else go(w, BOUT_PHASE.back);
      break;
    case BOUT_PHASE.kneel:
      if (over) go(w, BOUT_PHASE.rise, LINE.rise);
      break;
    case BOUT_PHASE.rise:
      if (over) loosen(w);
      break;
  }
}

/** mode.ts struck: a blow at the sergeant. A plain-blade Heavy into an opening throws her; nothing hurts her. */
export function lineStruck(w: World, src: number, t: number, o: Blow): 'skip' | 'took' | undefined {
  const bt = w.bout!, st = bt.state, p = st[BS.phase];
  if (t !== st[BS.her] || w.bodies.arch[t] !== ARCH.sergeant) return undefined;
  if (src >= MAX_SEATS || p === BOUT_PHASE.clear) return 'skip';
  const heavy = o.heavy && o.look === EL.sigil && !st[BS.show];
  // a friend's Heavy landing with the one that threw her counts for them too, but throws her no further
  if (heavy && (p === BOUT_PHASE.open || p === BOUT_PHASE.thrown)) {
    // the opening is theirs who still have to: until they have, a finished wizard's Heavy only rocks her
    const mine = !(bt.seat[src] & BOUT_SEAT.done) || lineShown(w);
    if (!mine) st[BS.rockT] = T(BOUT.rock);
    bt.seat[src] |= BOUT_SEAT.done | BOUT_SEAT.heavyOk;
    w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.boutRock, who: src, x: w.bodies.x[t], y: w.bodies.y[t] });
    if (mine && p === BOUT_PHASE.open) throwHer(w);
    return 'took';
  }
  if (p === BOUT_PHASE.open) bt.seat[src] &= ~BOUT_SEAT.heavyOk;
  glance(w, src);
  return 'skip';
}

/**
 * Off-screen marks, for an arena the camera pans over: a dart on the edge of the view for enemies outside it (red;
 * bigger for a pack), one in the seat's colour with their number, in a ring of their health, for each wizard outside it (pulsing while downed), a
 * violet flame for each open portal, a gold star for the altars, a pot helmet for the warlord while he is fought and a bound figure for somebody goblins are carrying off, each pointing the way. Enemies close together share
 * one mark, so a wave coming in reads as a few marks, not a fringe of them. `edgeMarks` says what is marked and where;
 * `paintMarks` draws them on a canvas of their own (view3d/hud3d.ts), smooth, in the painted HUD's dress.
 */
import { ARCH, HAUL_PHASE, SLEDGE_PHASE, SUN_PHASE, isLord, isSunPriest, lordBeaten, nearSun, nearWar, sunNow, warNow, KIND, MAX_PORTALS, N_ALTARS, MAX_SEATS, PHASE_ENC, YTAG, chases, drillBody, standsBy, hasWay, idles, atWork, lurks, goesOff, makesOff, marches, sledgeNow, type World, isTorchbearer, normalHp, sinkOf, SINK, vidarDone, firstFoe, sunk } from '@wizard-sim/sim';
import { TEAMS } from './art/px';
import { DEBT, MENDED, healedNow } from './view3d/sunk-ring';

/** px at a view 1080 high: how far in from the edge a mark stands, and how near along the edge enemies' marks merge. */
const INSET = 44, BUCKET = 48;
/** An enemy pack this big gets the bigger dart, and this big a pulsing one. */
const PACK = 3, HORDE = 5;
/** u: an enemy further off than this isn't marked yet. */
const FAR = 45;

export interface EdgeMark {
  kind: 'foe' | 'wizard' | 'portal' | 'altars' | 'captive' | 'lord' | 'priest';
  /** screen px: where it stands; (ux, uy) the way it points */
  x: number; y: number; ux: number; uy: number;
  /** how many it stands for (a pack of enemies) */
  n: number;
  /** a wizard's seat, and whether they are down */
  seat?: number; down?: boolean;
  health?: MarkHealth;
}

/** A wizard's health for the ring round their mark, as shares of a full one: what they have, a Life ward's extra laid over it, and,
 * where the downed sink (sim sink.ts), how far below zero they are, whether they are out, and whether somebody is healing them. */
export interface MarkHealth { has: number; more: number; debt: number; out: boolean; mending: boolean }
const share = (x: number): number => Math.max(0, Math.min(1, x));
export function markHealth(w: World, i: number): MarkHealth {
  const b = w.bodies, own = normalHp(w, i), extra = b.maxHp[i] - own, sunk = b.downed[i] ? sinkOf(w) : null;
  return {
    has: b.downed[i] ? 0 : share(b.hp[i] / own), more: extra > 0 && !b.downed[i] ? share((b.hp[i] - own) / extra) : 0,
    debt: sunk ? share(-b.hp[i] / (SINK.floor * b.maxHp[i])) : 0, out: !!sunk?.out[i], mending: !!sunk && healedNow(w, i),
  };
}
/** A friend's health as it falls, over their head (view3d/hud-marks.ts) and round their mark. */
export const healthCol = (has: number): string => (has > 0.5 ? '#5fe07a' : has > 0.25 ? '#e6c84a' : '#e05a5a');

/** Same px: the least there is between two marks, and between a mark's middle and a panel. */
const GAP = 50, CLEAR = 48;

type Side = 'left' | 'right' | 'top' | 'bottom';
/** A place `s` px along a side of the view, and the way to what is marked there. */
interface Spot { side: Side; s: number; ux: number; uy: number }

/** What the marks need of a camera. */
export interface EdgeCamera {
  /** The play area on screen (screen px), between whatever the HUD covers. */
  playRect(): { x0: number; y0: number; x1: number; y1: number };
  /** A world point -> screen px. */
  viewToScreen(x: number, y: number): { x: number; y: number };
  /** Does a panel hide this place in the play area (px)? */
  hidden?(x: number, y: number): boolean;
}

/** A panel lying over the view, screen px. */
export interface Cover { x0: number; y0: number; x1: number; y1: number }

/** Is enemy i a threat to a wizard of this screen's: near enough, and after somebody or, having seen nobody yet, with a way to that wizard? One making off isn't. */
function threat(w: World, i: number, mine: (seat: number) => boolean): boolean {
  const b = w.bodies;
  if (makesOff(w, i) || goesOff(w, i)) return false;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s] || b.kind[s] !== KIND.wizard || !mine(s) || Math.hypot(b.x[i] - b.x[s], b.y[i] - b.y[s]) > FAR) continue;
    if (b.target[i] >= 0 || hasWay(w, i, s)) return true;
  }
  return false;
}

/** Is body i an enemy that a red arrow points to when off screen: a threat (above), and none of those who only wait, work or are after others? */
export function coming(w: World, i: number, mine: (seat: number) => boolean): boolean {
  const b = w.bodies;
  // (a shade that is away stands nowhere)
  if (sunk(w, i)) return false;
  // (the levy in their ranks come and go by themselves; whoever drums for them is what to look for)
  if (marches(w, i) && b.arch[i] !== ARCH.deadDrummer) return false;
  // the old yard's straw, sack and sparring soldiers, the infirmary's vine knots, the drum's bodies, the battery's raiders, the shield fight's runners (their fires show the way), the harbor's goblins at their places and its statues, the high priest once he is beaten, and those still after the harbor's people: no threat
  return !(b.kind[i] !== KIND.enemy || (w.yard && w.yard.tag[i] !== YTAG.none && w.yard.tag[i] !== YTAG.goblin) || w.inf?.tag[i] || w.battery?.raid[i] || (w.flame && isTorchbearer(w, i)) || drillBody(b.arch[i]) || standsBy(b.arch[i]) || b.arch[i] === ARCH.heap || idles(w, i) || atWork(w, i) || lurks(w, i) || chases(w, i) || vidarDone(w, i) || (isSunPriest(w, i) && sunNow(w)!.phase === SUN_PHASE.won) || lordBeaten(w, i)) && threat(w, i, mine);
}

/** The marks for everything worth knowing about that is off screen; `k`: screen px per px of a view 1080 high; `at`: where body i is drawn;
 * `covers`: the panels over the view, which the marks keep clear of; `mine`: is that seat's wizard this screen's? */
export function edgeMarks(w: World, cam: EdgeCamera, k: number, at: (i: number) => [number, number], covers: readonly Cover[] = [], mine: (seat: number) => boolean = () => true): EdgeMark[] {
  const out: EdgeMark[] = [];
  if (w.enc.state[0] === PHASE_ENC.over) return out;
  const r = cam.playRect(), inset = INSET * k, gap = GAP * k, clear = CLEAR * k;
  const X0 = r.x0 + inset, Y0 = r.y0 + inset, X1 = r.x1 - inset, Y1 = r.y1 - inset, mx = (X0 + X1) / 2, my = (Y0 + Y1) / 2;
  /** The way to a world point off screen, and where along the view's edge it is marked; null when it is in view. */
  const place = (x: number, y: number): Spot | null => {
    const p = cam.viewToScreen(x, y);
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || (p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1 && !cam.hidden?.(p.x, p.y))) return null;
    const dx = p.x - mx, dy = p.y - my, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
    const tx = dx ? ((dx > 0 ? X1 : X0) - mx) / dx : Infinity, ty = dy ? ((dy > 0 ? Y1 : Y0) - my) / dy : Infinity;
    return tx < ty ? { side: dx > 0 ? 'right' : 'left', s: my + dy * tx, ux, uy } : { side: dy > 0 ? 'bottom' : 'top', s: mx + dx * ty, ux, uy };
  };
  /** Where a mark `s` along a side stands: on the edge, or just past a panel that lies there. */
  const stand = (side: Side, s: number): { x: number; y: number } => {
    const x = side === 'left' ? X0 : side === 'right' ? X1 : s, at = side === 'top' ? Y0 : side === 'bottom' ? Y1 : s;
    let y = at;
    const under = (c: Cover, mx: number): boolean => mx > c.x0 - clear && mx < c.x1 + clear && at > c.y0 - clear && at < c.y1 + clear;
    for (const c of covers) if (under(c, x)) {
      // (at the bottom it steps aside where that is nearer than over it, and free)
      const aside = x > (c.x0 + c.x1) / 2 ? c.x1 + clear : c.x0 - clear;
      if (side === 'bottom' && c.y1 >= r.y1 && aside >= X0 && aside <= X1 && Math.abs(aside - x) < at - c.y0 + clear && !covers.some((o) => o !== c && under(o, aside))) return { x: aside, y: at };
      y = c.y0 + c.y1 < r.y0 + r.y1 ? Math.max(y, c.y1 + clear) : Math.min(y, c.y0 - clear);
    }
    // (over one panel it may meet the next: a tip stands on the HUD's own top)
    if (side === 'bottom' && y < at) for (const c of [...covers].sort((a, b) => b.y1 - a.y1)) if (x > c.x0 - clear && x < c.x1 + clear && y > c.y0 - clear && y < c.y1 + clear) y = c.y0 - clear;
    return { x, y };
  };
  /** Adds a mark, at the free spot nearest its own along the edge: foes chase a friend off screen, so theirs is the same way. */
  const add = (m: Omit<EdgeMark, 'x' | 'y' | 'ux' | 'uy'>, q: Spot): void => {
    const upright = q.side === 'left' || q.side === 'right', lo = upright ? Y0 : X0, hi = upright ? Y1 : X1, step = gap / 4;
    let at = stand(q.side, q.s);
    for (let i = 1; out.some((o) => Math.hypot(o.x - at.x, o.y - at.y) < gap) && i < 80; i++) {
      const s = q.s + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * step;
      if (s >= lo && s <= hi) at = stand(q.side, s);
    }
    out.push({ ...m, ...at, ux: q.ux, uy: q.uy });
  };
  const b = w.bodies, run = w.run;
  // the wizards first, so theirs keep their places: each screen follows its own
  for (let s = 0; s < MAX_SEATS; s++) {
    const q = b.kind[s] === KIND.wizard ? place(...at(s)) : null;
    if (q) add({ kind: 'wizard', n: 1, seat: s, down: !!b.downed[s], health: markHealth(w, s) }, q);
  }
  // somebody goblins are dragging off: which way they went
  const sledge = sledgeNow(w), gone = sledge?.phase === HAUL_PHASE.off ? place(...at(sledge.who)) : null;
  if (gone) add({ kind: 'captive', n: 1 }, gone);
  // the warlord, whose wagon goes off down the slope and comes back
  const war = warNow(w), on = !!war && war.phase !== SLEDGE_PHASE.waits && war.phase !== SLEDGE_PHASE.won && war.lord >= 0 && nearWar(w, Array.from({ length: MAX_SEATS }, (_, s) => s).filter((s) => w.seats.active[s] && mine(s))), lord = on ? place(...at(war.lord)) : null;
  if (lord) add({ kind: 'lord', n: 1 }, lord);
  // the high priest, when he has gone round the pit
  const sun = w.trip ? sunNow(w) : null, his = !!sun && sun.phase === SUN_PHASE.edge && sun.priest >= 0, priest = his && nearSun(w, Array.from({ length: MAX_SEATS }, (_, s) => s).filter((s) => w.seats.active[s] && mine(s))) ? place(...at(sun.priest)) : null;
  if (priest) add({ kind: 'priest', n: 1 }, priest);
  // Survive's pick: one mark toward the altars while they are off screen, as they rise somewhere else each time
  if (run && w.enc.state[0] === PHASE_ENC.pick) {
    let x = 0, y = 0;
    for (let a = 0; a < N_ALTARS; a++) { x += run.ax[a] / N_ALTARS; y += run.ay[a] / N_ALTARS; }
    const q = place(x, y);
    if (q) add({ kind: 'altars', n: 1 }, q);
  }
  // open portals (the next wave's, during the lull and the pick; still spilling, during the wave)
  for (let i = 0; i < MAX_PORTALS; i++) {
    const q = w.enc.total[i] && w.enc.left[i] ? place(w.enc.px[i], w.enc.py[i]) : null;
    if (q) add({ kind: 'portal', n: 1 }, q);
  }
  // enemies, merged along the edge
  const packs = new Map<string, Spot & { n: number }>();
  for (let i = firstFoe(w); i < b.kind.length; i++) {
    if (((on || war?.phase === SLEDGE_PHASE.won) && isLord(w, i)) || (his && i === sun.priest) || !coming(w, i, mine)) continue;
    const q = place(...at(i));
    if (!q) continue;
    const key = `${q.side}${Math.round(q.s / (BUCKET * k))}`, p = packs.get(key);
    if (p) { p.s += q.s; p.ux += q.ux; p.uy += q.uy; p.n++; } else packs.set(key, { ...q, n: 1 });
  }
  for (const p of packs.values()) { const l = Math.hypot(p.ux, p.uy) || 1; add({ kind: 'foe', n: p.n }, { side: p.side, s: p.s / p.n, ux: p.ux / l, uy: p.uy / l }); }
  return out.reverse(); // the wizards' drawn last, on top
}

const RIM = '#170c14', GOLD = '#ffd98a';
/** The ring's middle and width, px of the mark's own. */
const RING_R = 18, RING_W = 5.4;
/** The ring of a wizard's health, round their medallion: it empties back to the top as they are hurt. Below zero what they owe
 * fills it the other way round, in the colours of the bar over the downed, with that bar's green frame while they are healed. */
function healthRing(c: CanvasRenderingContext2D, h: MarkHealth): void {
  const TOP = -Math.PI / 2, TAU = Math.PI * 2;
  c.fillStyle = h.mending ? MENDED : RIM; c.beginPath(); c.arc(0, 0, RING_R + RING_W / 2 + (h.mending ? 2 : 1.4), 0, TAU); c.fill();
  c.shadowBlur = 0; c.lineWidth = RING_W;
  /** `x` of the way round from the top; `back`: the other way */
  const arc = (x: number, colour: string, back = false): void => { if (x <= 0) return; c.strokeStyle = colour; c.beginPath(); c.arc(0, 0, RING_R, TOP, TOP + (back ? -x : x) * TAU, back); c.stroke(); };
  arc(1, '#54222f');
  arc(h.has, healthCol(h.has)); arc(h.more, '#ffd048');
  arc(h.debt, h.out ? '#6d6878' : DEBT, true);
}
/** Draws the marks; `t` seconds, for their pulse. */
export function paintMarks(c: CanvasRenderingContext2D, marks: readonly EdgeMark[], k: number, t: number): void {
  const beat = 0.5 + 0.5 * Math.sin(t * 6.5);
  for (const m of marks) {
    const big = m.kind === 'foe' ? (m.n >= PACK ? 1.25 : 1) : 1.15;
    c.save();
    c.translate(m.x, m.y); c.scale(k * big, k * big); c.lineJoin = 'round';
    c.shadowColor = '#000a'; c.shadowBlur = 7 * k;
    const a = Math.atan2(m.uy, m.ux);
    /** a swept dart, its tip toward the thing; `back`: how far from the middle it starts */
    const dart = (back: number, len: number, half: number, light: string, dark: string, rim: string) => {
      c.save(); c.rotate(a);
      const g = c.createLinearGradient(back, 0, back + len, 0); g.addColorStop(0, dark); g.addColorStop(1, light);
      c.beginPath(); c.moveTo(back + len, 0); c.quadraticCurveTo(back + len * 0.35, half * 0.45, back, half); c.quadraticCurveTo(back + len * 0.28, 0, back, -half); c.quadraticCurveTo(back + len * 0.35, -half * 0.45, back + len, 0); c.closePath();
      c.lineWidth = 5; c.strokeStyle = rim; c.stroke(); c.shadowBlur = 0; c.fillStyle = g; c.fill();
      c.restore();
    };
    /** a medallion in a gilt ring */
    const disc = (r: number, light: string, dark: string, ring: string) => {
      const g = c.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r); g.addColorStop(0, light); g.addColorStop(1, dark);
      c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.lineWidth = 6; c.strokeStyle = RIM; c.stroke(); c.shadowBlur = 0; c.fillStyle = g; c.fill(); c.lineWidth = 2.4; c.strokeStyle = ring; c.stroke();
    };
    if (m.kind === 'foe') {
      const hot = m.n >= HORDE ? beat : 0;
      dart(-9, 25, 11, hot > 0.5 ? '#ffd0b0' : '#ff8a66', '#c22a20', RIM);
    } else if (m.kind === 'wizard') {
      const pal = TEAMS[m.seat! % TEAMS.length];
      if (m.down) c.globalAlpha = 0.55 + 0.45 * beat;
      dart(18, 16, 11, pal.light, pal.main, RIM);
      if (m.health) healthRing(c, m.health);
      disc(12.5, pal.light, pal.main, m.down ? '#ff6a5a' : GOLD);
      c.fillStyle = '#fff'; c.strokeStyle = RIM; c.lineWidth = 3; c.font = "700 16px 'Palatino Linotype', Georgia, serif"; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.strokeText(String(m.seat! + 1), 0, 1); c.fillText(String(m.seat! + 1), 0, 1);
    } else if (m.kind === 'portal') {
      dart(13, 17, 10, '#e2b0ff', '#8a35e0', RIM); disc(15, '#4a1590', '#1a0636', '#c78bff');
      // a small flame of the portal's own fire
      c.beginPath(); c.moveTo(0, -11); c.bezierCurveTo(7, -3, 8, 8, 0, 9); c.bezierCurveTo(-8, 8, -6, 0, -2.5, -3); c.bezierCurveTo(-1, -5, 0, -8, 0, -11); c.closePath();
      c.fillStyle = beat > 0.5 ? '#d9a0ff' : '#b970f8'; c.fill();
    } else if (m.kind === 'captive') {
      dart(13, 17 + 3 * beat, 10, '#fff3cf', '#e0a044', RIM); disc(16, '#6a4a2a', '#2c1a0e', '#ffe2a0');
      // a head and a body with rope round it
      c.fillStyle = '#ffeccb'; c.beginPath(); c.arc(0, -6, 3.8, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.moveTo(-5, 10); c.quadraticCurveTo(-6.5, -1, 0, -1); c.quadraticCurveTo(6.5, -1, 5, 10); c.closePath(); c.fill();
      c.strokeStyle = '#8a5a30'; c.lineWidth = 1.8; for (const y of [2.6, 6.4]) { c.beginPath(); c.moveTo(-6, y); c.lineTo(6, y); c.stroke(); }
    } else if (m.kind === 'priest') {
      dart(13, 17 + 3 * beat, 10, '#ffeeb8', '#d8942c', RIM); disc(16, '#8a5a18', '#3a2008', GOLD);
      // his mask: a round face with rays
      c.fillStyle = '#ffd98a'; c.beginPath();
      for (let k = 0; k < 16; k++) { const a = (k * Math.PI) / 8, d = k % 2 ? 7.5 : 12; c.lineTo(Math.cos(a) * d, Math.sin(a) * d); }
      c.closePath(); c.fill(); c.fillStyle = '#3a2008'; for (const x of [-2.8, 2.8]) { c.beginPath(); c.arc(x, -0.6, 1.5, 0, Math.PI * 2); c.fill(); }
    } else if (m.kind === 'lord') {
      dart(13, 17 + 3 * beat, 10, '#ffeeb8', '#d8942c', RIM); disc(16, '#4a5a34', '#1c2614', GOLD);
      // a pot upside down, with its two ears, over two eyes
      c.fillStyle = '#c9d0d8'; c.beginPath(); c.moveTo(-8, 1); c.lineTo(-7, -7); c.quadraticCurveTo(0, -12, 7, -7); c.lineTo(8, 1); c.closePath(); c.fill();
      c.fillRect(-11.5, -4, 3.5, 2.4); c.fillRect(8, -4, 3.5, 2.4);
      c.fillStyle = '#ffd23c'; for (const x of [-3.6, 3.6]) { c.beginPath(); c.arc(x, 5.4, 2, 0, Math.PI * 2); c.fill(); }
    } else {
      dart(13, 17, 10, '#ffeeb8', '#d8942c', RIM); disc(15, '#5a3a18', '#2a1608', GOLD);
      c.beginPath();
      for (let i = 0; i < 8; i++) { const q = (i * Math.PI) / 4 - Math.PI / 2, d = i % 2 ? 3.4 : 10 + beat; c.lineTo(Math.cos(q) * d, Math.sin(q) * d); }
      c.closePath(); c.fillStyle = '#ffe49a'; c.fill();
    }
    c.restore();
  }
}

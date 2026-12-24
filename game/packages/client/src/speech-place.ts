/**
 * Where the box with somebody's words goes on one screen (captions.ts draws it): over their head with a tail to it, or
 * beside them where that would leave the view or cover a wizard or a key prompt; with the speaker off the view, at its
 * edge on their side with an arrow to them. All in CSS px.
 */
export interface Rect { x0: number; y0: number; x1: number; y1: number }
export type Side = 'over' | 'over-left' | 'over-right' | 'right' | 'left' | 'under' | 'edge';
/** The box's top left corner, and its tail: where its point's base is on the box's rim and the way it points (radians, 0 right, a quarter turn down). */
export interface SpeechPlace { side: Side; x: number; y: number; tail: { x: number; y: number; angle: number } }

export interface SpeechAsk {
  /** The box's size, and how far its tail, and its arrow at the edge, reach out of it. */
  w: number; h: number; tail: number; arrow: number;
  /** The view that is free for it. */
  view: Rect;
  /** The speaker: the top of their head, and where their feet are. */
  head: { x: number; y: number }; feet: { x: number; y: number };
  /** What it must not cover, the speaker aside. */
  keep: readonly Rect[];
  /** Who the arrow at the edge must not point at: it would read as their words; and the player's own wizard, whom it must not point across either. */
  past?: readonly Rect[]; me?: Rect;
  /** Where it was a frame ago: it stays on that side while it can. */
  last?: Side;
}

/** px of air a new side must have to spare before the box leaves the one it is on for it. */
const SPARE = 16;
/** The least px between the tail and the box's corner. */
const CORNER = 18;
/** Half a body's width, as a share of its height on screen. */
const WIDE = 0.3;

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(Math.max(a, b), v));
const hits = (a: Rect, b: Rect): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

export function placeSpeech(q: SpeechAsk): SpeechPlace {
  const { w, h, tail, view: v, head, feet } = q;
  const mid = { x: (head.x + feet.x) / 2, y: (head.y + feet.y) / 2 };
  if (mid.x < v.x0 || mid.x > v.x1 || head.y > v.y1 || feet.y < v.y0) return atEdge(q, mid);

  const half = Math.max(8, (feet.y - head.y) * WIDE), body: Rect = { x0: mid.x - half, y0: head.y, x1: mid.x + half, y1: feet.y };
  const over = head.y - tail - h, across = clamp(head.x - w / 2, v.x0, v.x1 - w), beside = clamp(head.y - h * 0.3, v.y0, v.y1 - h);
  const at: [Side, number, number][] = [
    ['over', across, over],
    ['over-right', head.x - CORNER, over],
    ['over-left', head.x - w + CORNER, over],
    ['right', body.x1 + tail, beside],
    ['left', body.x0 - tail - w, beside],
    ['under', across, feet.y + tail],
  ];
  const fits = (x: number, y: number, spare: number): boolean => {
    const box = { x0: x - spare, y0: y - spare, x1: x + w + spare, y1: y + h + spare };
    return y >= v.y0 + spare && y + h <= v.y1 && x >= v.x0 && x + w <= v.x1 && !hits({ x0: x, y0: y, x1: x + w, y1: y + h }, body) && !q.keep.some((k) => hits(box, k));
  };
  const pick = at.find(([side, x, y]) => fits(x, y, side === q.last || !q.last ? 0 : SPARE)) ?? at.find(([, x, y]) => fits(x, y, 0))
    // nowhere beside them is free: over the head, as far up as what is in the way
    ?? ['over', across, clamp(lifted(q.keep, across, over, w, h), v.y0, v.y1 - h)] as [Side, number, number];
  const [side, x, y] = pick, tx = clamp(head.x, x + CORNER, x + w - CORNER), ty = clamp(head.y + (feet.y - head.y) * 0.2, y + CORNER, y + h - CORNER);
  return { side, x, y, tail: side === 'right' ? { x, y: ty, angle: Math.PI } : side === 'left' ? { x: x + w, y: ty, angle: 0 }
    : side === 'under' ? { x: tx, y, angle: -Math.PI / 2 } : { x: tx, y: y + h, angle: Math.PI / 2 } };
}

/** The height a box at (x, y) goes up to, to clear what it is over. */
function lifted(keep: readonly Rect[], x: number, y: number, w: number, h: number): number {
  for (const k of keep) if (hits({ x0: x, y0: y, x1: x + w, y1: y + h }, k)) y = Math.min(y, k.y0 - h);
  return y;
}

/** At the view's edge, on the line from its middle to the speaker, clear of what it must not cover; slid along the edge
 *  until it and its arrow are clear of everybody else. */
function atEdge({ w, h, arrow, view: v, keep, past = [], me }: SpeechAsk, to: { x: number; y: number }): SpeechPlace {
  const x0 = v.x0 + arrow, y0 = v.y0 + arrow, x1 = v.x1 - arrow - w, y1 = v.y1 - arrow - h;
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, dx = to.x - w / 2 - mx, dy = to.y - h / 2 - my;
  const t = Math.min(1, dx ? ((dx > 0 ? x1 : x0) - mx) / dx : Infinity, dy ? ((dy > 0 ? y1 : y0) - my) / dy : Infinity);
  const x = clamp(mx + dx * t, x0, x1), edge = clamp(my + dy * t, y0, y1);
  /** How high it stands at x: on the edge, or up over what it must not cover there. */
  const height = (x: number): number => {
    let y = edge;
    for (const k of keep) if (hits({ x0: x, y0: y, x1: x + w, y1: y + h }, k)) y = clamp(k.y0 - h - 4, y0, y1);
    return y;
  };
  /** Straight below or above the view: then the arrow leaves that side of the box, nearer upright than level. */
  const below = to.x >= v.x0 && to.x <= v.x1 && (to.y > v.y1 || to.y < v.y0);
  // the arrow leaves the box toward the speaker
  const from = (x: number, y: number) => {
    if (below) {
      const px = clamp(to.x, x + CORNER, x + w - CORNER), down = to.y > v.y1, py = down ? y + h : y, up = Math.abs(to.y - py);
      return { x: px, y: py, angle: Math.atan2(down ? up : -up, clamp(to.x - px, -up, up)) };
    }
    const cx = x + w / 2, cy = y + h / 2, ax = to.x - cx, ay = to.y - cy;
    const s = Math.min(ax ? (w / 2) / Math.abs(ax) : Infinity, ay ? (h / 2) / Math.abs(ay) : Infinity);
    return { x: cx + ax * s, y: cy + ay * s, angle: Math.atan2(ay, ax) };
  };
  // is the box over someone who isn't speaking, or does its arrow, or a little past the tip, land on them? And nowhere on its way out of the view on the player's own wizard
  const points = (x: number, y: number): boolean => {
    const a = from(x, y), at = (r: number, k: Rect): boolean => {
      const px = a.x + Math.cos(a.angle) * arrow * r, py = a.y + Math.sin(a.angle) * arrow * r;
      return px > k.x0 && px < k.x1 && py > k.y0 && py < k.y1;
    };
    if (past.some((k) => hits({ x0: x, y0: y, x1: x + w, y1: y + h }, k) || [0.5, 1, 1.5, 2].some((r) => at(r, k)))) return true;
    if (me) for (let r = 0.5; r * arrow < v.x1 - v.x0; r += 0.5) if (at(r, me)) return true;
    return false;
  };
  // the first place along the edge clear of them and of what it must not cover, else where it was
  const bad = (x: number, y: number): boolean => points(x, y) || keep.some((k) => hits({ x0: x, y0: y, x1: x + w, y1: y + h }, k));
  let at = x, y = height(x);
  for (let n = 1; n <= 8 && bad(at, y); n++) { at = clamp(x + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * w * 0.3, x0, x1); y = height(at); }
  if (bad(at, y)) { at = x; y = height(x); }
  return { side: 'edge', x: at, y, tail: from(at, y) };
}

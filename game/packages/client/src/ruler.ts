/**
 * The ruler (the Tools panel's Ruler box, or ?ruler=1): distances in the sim's own unit, u, drawn over the fight. Rings on the ground round your
 * wizard every few u, and a line to the cursor marked at every u with its length at the end. Distances are along the map,
 * middle to middle, as the rules measure them. Only on your screen. why: design/2026-12-31-a-ruler-in-u
 */

/** u between two rings, and how far out they go (the view shows about 30 u top to bottom). */
export const RING_STEP = 4, RING_MOST = 24;
/** Points round a ring. */
const ROUND = 72;
/** CSS px a ring's number keeps from the screen's edges. */
const EDGE = 30;

const CSS = `
.ruler { position: absolute; left: 0; top: 0; width: 100%; height: 100%; overflow: hidden; pointer-events: none; user-select: none; }
.ruler path { fill: none; }
.ruler .under { stroke: #0a0810; stroke-width: 3.5; opacity: .5; }
.ruler .over { stroke: #fff3c4; stroke-width: 1.4; opacity: .8; }
.ruler text { fill: #fff3c4; font: 600 14px system-ui, sans-serif; text-anchor: middle; paint-order: stroke; stroke: #0a0810; stroke-width: 3.5px; stroke-linejoin: round; }
.ruler text.far { font-size: 17px; }
`;

type Point = { x: number; y: number };
/** A point of the map (sim u), on the ground there -> CSS px (NaN behind the camera). */
export type ToScreen = (x: number, y: number) => Point;

export class Ruler {
  private svg: SVGSVGElement | null = null;
  private paths: SVGPathElement[] = [];
  private labels: SVGTextElement[] = [];
  private shown = false;
  private readonly box = document.createElement('div');

  constructor(host: HTMLElement) {
    // (kept in its place from the start, under the panels made after it)
    this.box.className = 'ruler';
    host.append(this.box);
  }

  /** `me` and `aim` in sim u; null hides it. */
  update(at: { me: readonly [number, number]; aim: readonly [number, number] } | null, toScreen: ToScreen): void {
    if (!at) { if (this.shown) { this.shown = false; this.box.style.display = 'none'; } return; }
    if (!this.svg) this.build();
    if (!this.shown) { this.shown = true; this.box.style.display = ''; }
    const [mx, my] = at.me, [ax, ay] = at.aim;
    const run = (pts: Point[]): string => {
      let d = '', down = false;
      for (const p of pts) {
        if (Number.isNaN(p.x)) { down = false; continue; }
        d += `${down ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`; down = true;
      }
      return d;
    };
    let rings = '';
    for (let k = 0; k < RING_MOST / RING_STEP; k++) {
      const r = (k + 1) * RING_STEP;
      const pts = Array.from({ length: ROUND + 1 }, (_, i) => { const a = (i / ROUND) * Math.PI * 2; return toScreen(mx + Math.cos(a) * r, my + Math.sin(a) * r); });
      rings += run(pts);
      // its number where the ring stands furthest to the right of what is on screen: the view is widest that way
      let best: Point | null = null;
      for (const p of pts) if (p.x > (best?.x ?? -Infinity) && p.x < innerWidth - EDGE && p.y > EDGE && p.y < innerHeight - EDGE) best = p;
      this.label(k, best, `${r} u`);
    }
    const len = Math.hypot(ax - mx, ay - my), ux = len ? (ax - mx) / len : 0, uy = len ? (ay - my) / len : 0;
    const from = toScreen(mx, my), to = toScreen(ax, ay);
    let line = run([from, ...Array.from({ length: Math.floor(len) }, (_, i) => toScreen(mx + ux * (i + 1), my + uy * (i + 1))), to]);
    // a tick across the line at every u
    for (let s = 1; s <= Math.floor(len); s++) {
      const x = mx + ux * s, y = my + uy * s, w = s % RING_STEP ? 0.18 : 0.4;
      line += run([toScreen(x - uy * w, y + ux * w), toScreen(x + uy * w, y - ux * w)]);
    }
    this.paths[0].setAttribute('d', rings); this.paths[1].setAttribute('d', rings);
    this.paths[2].setAttribute('d', line); this.paths[3].setAttribute('d', line);
    this.label(RING_MOST / RING_STEP, { x: to.x, y: to.y - 22 }, `${len.toFixed(1)} u`);
  }

  private label(k: number, p: Point | null, text: string): void {
    const t = this.labels[k], ok = !!p && !Number.isNaN(p.x);
    t.style.display = ok ? '' : 'none';
    if (!ok) return;
    t.setAttribute('x', p!.x.toFixed(1)); t.setAttribute('y', (p!.y + 5).toFixed(1));
    if (t.textContent !== text) t.textContent = text;
  }

  private build(): void {
    if (!document.getElementById('ruler-css')) { const s = document.createElement('style'); s.id = 'ruler-css'; s.textContent = CSS; document.head.append(s); }
    const make = <K extends keyof SVGElementTagNameMap>(tag: K, cls: string): SVGElementTagNameMap[K] => {
      const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
      if (cls) e.setAttribute('class', cls);
      return e;
    };
    this.svg = make('svg', '');
    this.svg.setAttribute('width', '100%'); this.svg.setAttribute('height', '100%');
    this.paths = ['under', 'over', 'under', 'over'].map((c) => make('path', c));
    this.labels = Array.from({ length: RING_MOST / RING_STEP + 1 }, (_, k) => make('text', k === RING_MOST / RING_STEP ? 'far' : ''));
    this.svg.append(...this.paths, ...this.labels);
    this.box.append(this.svg);
  }
}

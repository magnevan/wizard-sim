/**
 * The ring round the cursor while your queued spell waits for runes, or for a Sigil's Binding: it fills over exactly the
 * wait and pops when the spell can go. A spell that can go already, only weaker than it was queued, has a thin faint ring
 * until its last rune is in. why: design/2026-12-27-a-ring-shows-the-wait
 */
import { PHASE, elementName, waitLeft, type World } from '@wizard-sim/sim';
import { FILL_COLOR } from './hud-style';

/** Its size across (CSS px on a 1080p screen), and the least it shrinks to on a small one. */
const SIZE = 58, LEAST = 0.8;
/** A Sigil's Binding; a rune has its key's fill. */
const BINDING = '#dc5cff';
/** A wait shorter than this (s) when it starts shows no ring: it would only flicker. */
const BLINK = 0.15;

const CSS = `
.wait-ring { position: absolute; left: 0; top: 0; width: ${SIZE}px; height: ${SIZE}px; margin: ${-SIZE / 2}px 0 0 ${-SIZE / 2}px; z-index: 6; pointer-events: none; }
.wait-ring svg { display: block; width: 100%; height: 100%; overflow: visible; transform: rotate(-90deg); }
.wait-ring circle { fill: none; }
.wait-ring .back { stroke: #160a16; stroke-width: 8; opacity: .72; }
.wait-ring .arc { stroke-width: 4.5; stroke-dasharray: 1 2; filter: drop-shadow(0 0 1.5px currentColor); }
.wait-ring.more .back { stroke-width: 4; opacity: .45; }
.wait-ring.more .arc { stroke-width: 2; opacity: .75; }
`;

/** How a wait shows over time: the share of it that has passed, whatever the regen or the queue does meanwhile. */
export class WaitMeter {
  /** 2 while the spell can't go, 1 while it only grows, 0 with nothing awaited. */
  stage = 0;
  private from = 0;
  private hush = false;
  /** `left`: seconds until this stage is over; `t`: the clock (s). Returns the share passed, or -1 for no ring. */
  update(stage: number, left: number, t: number): number {
    if (stage !== this.stage || t < this.from) { this.stage = stage; this.from = t; this.hush = left < BLINK; }
    if (this.hush && left >= BLINK) { this.hush = false; this.from = t; } // (another rune was queued)
    if (!stage || this.hush) return -1;
    const been = t - this.from;
    return been + left > 0 ? been / (been + left) : 1;
  }
}

export class WaitRing {
  /** The view's canvas (over a panel the ring hides), and whether something covers the view. */
  field: HTMLElement | null = null;
  blocked: (() => boolean) | null = null;
  private readonly root = document.createElement('div');
  private readonly arc: SVGCircleElement;
  private readonly meter = new WaitMeter();
  private inside = false;
  private x = 0;
  private y = 0;
  private scale = 1;
  private drawn = '';

  constructor(private readonly host: HTMLElement) {
    if (!document.getElementById('wait-ring-css')) { const s = document.createElement('style'); s.id = 'wait-ring-css'; s.textContent = CSS; document.head.append(s); }
    this.root.className = 'wait-ring'; this.root.style.display = 'none';
    this.root.innerHTML = '<svg viewBox="0 0 64 64"><circle class="back" cx="32" cy="32" r="27"/><circle class="arc" cx="32" cy="32" r="27" pathLength="1"/></svg>';
    this.arc = this.root.querySelector<SVGCircleElement>('.arc')!;
    host.append(this.root);
    const point = (e: PointerEvent): void => {
      const box = this.host.getBoundingClientRect();
      this.x = e.clientX - box.x; this.y = e.clientY - box.y; this.inside = e.pointerType === 'mouse' && e.target === this.field;
      this.place();
    };
    addEventListener('pointermove', point, { passive: true });
    addEventListener('pointerdown', point, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { this.inside = false; });
  }

  resize(screenH: number): void { this.scale = Math.max(LEAST, screenH / 1080); this.place(); }

  private place(): void { this.root.style.transform = `translate(${this.x}px, ${this.y}px) scale(${this.scale})`; }

  /** Each frame: seat i's queue at `t` (sim seconds, `alpha` of a tick past the world's), while the HUD is `shown`. */
  update(w: World, i: number, t: number, alpha: number, shown: boolean): void {
    const wait = shown ? waitLeft(w, i) : null, was = this.meter.stage;
    const stage = !wait ? 0 : wait.cast > 0 ? 2 : 1;
    const share = this.meter.update(stage, wait ? Math.max(0, (stage === 2 ? wait.cast : wait.full) - alpha / 60) : 0, t);
    const show = this.inside && !this.blocked?.();
    // (a held spell goes off by itself on the tick it can; a queue put away just ends the ring)
    if (was === 2 && stage < 2 && this.drawn && show && (w.seats.queueLen[i] > 0 || w.seats.phase[i] !== PHASE.idle)) this.flash();
    const key = share < 0 || !show ? '' : `${stage}:${wait!.el}:${Math.round(share * 250)}`;
    if (key === this.drawn) return;
    this.drawn = key;
    this.root.style.display = key ? '' : 'none';
    if (!key) return;
    this.root.classList.toggle('more', stage === 1);
    this.arc.style.stroke = this.arc.style.color = FILL_COLOR[elementName(wait!.el)] ?? BINDING;
    this.arc.style.strokeDashoffset = String(1 - share);
  }

  /** The spell can go: the full ring swells and is gone. */
  private flash(): void {
    const e = this.root.cloneNode(true) as HTMLElement, arc = e.querySelector<SVGCircleElement>('.arc')!;
    e.classList.remove('more'); e.style.display = ''; arc.style.strokeDashoffset = '0';
    this.host.append(e);
    const at = `translate(${this.x}px, ${this.y}px)`;
    e.animate([{ transform: `${at} scale(${this.scale})`, opacity: 1, filter: 'brightness(1.9)' }, { transform: `${at} scale(${this.scale * 1.35})`, opacity: 0, filter: 'brightness(1.2)' }], { duration: 320, easing: 'ease-out' }).onfinish = () => e.remove();
  }
}

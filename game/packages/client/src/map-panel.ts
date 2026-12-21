/**
 * M: the map. A prepared top-down picture of the room (public/maps/<room id>.webp, made by tools/kit/map_image.py)
 * laid over the game, fully open, with the party's wizards as dots. Clicking the picture sends the party there
 * (the same restart-at-a-point as the F9 pins' Go, a testing aid), offline only: online the map is to look at,
 * since one click would move everyone; the match keeps running under it, as it does under the Esc menu. M or Esc closes it. The picture covers the room exactly, centred on the sim
 * origin, so a click maps to sim u from the room's size alone. Offline the world stands still while it is open.
 * Fog of war is a later step (#338).
 */

/** What the map needs from the game. */
export interface MapHost {
  /** The room: its id (names the picture) and size (u). */
  room(): { id: string; w: number; h: number };
  /** Every local wizard (sim u). */
  wizards(): [number, number][];
  /** True when a click may move the party (offline). */
  canGo(): boolean;
  /** Start the room again with the party standing at (x, y) (sim u). */
  go(x: number, y: number): void;
}

const mapUrl = (id: string): string => `${import.meta.env.BASE_URL}maps/${id}.webp`;

export class MapPanel {
  open = false;
  private root: HTMLDivElement;
  private img: HTMLImageElement;
  private dots: HTMLDivElement[] = [];
  private tip: HTMLDivElement;
  private loadedFor = '';
  private failed = false;

  constructor(private host: MapHost) {
    const root = document.createElement('div');
    root.style.cssText = 'position:fixed;inset:0;z-index:40;display:none;align-items:center;justify-content:center;background:rgba(8,6,14,.82);';
    const frame = document.createElement('div');
    frame.style.cssText = 'position:relative;line-height:0;border:2px solid #3c3552;box-shadow:0 0 0 2px #0a0810;';
    const img = document.createElement('img');
    img.draggable = false;
    img.style.cssText = 'display:block;max-width:92vw;max-height:84vh;image-rendering:auto;';
    const tip = document.createElement('div');
    tip.style.cssText = 'position:fixed;left:0;right:0;bottom:12px;text-align:center;font:13px system-ui,sans-serif;color:#cfc9e6;';
    frame.append(img);
    root.append(frame, tip);
    document.body.append(root);
    this.root = root; this.img = img; this.tip = tip;
    img.addEventListener('error', () => { this.failed = true; this.loadedFor = ''; this.sync(); });
    img.addEventListener('load', () => { this.failed = false; this.sync(); });
    img.addEventListener('click', (e) => {
      if (!this.host.canGo()) return;
      const p = this.simAt(e.clientX, e.clientY);
      if (p) { this.hide(); this.host.go(p[0], p[1]); }
    });
    img.addEventListener('mousemove', (e) => {
      const p = this.simAt(e.clientX, e.clientY);
      this.sync(p ? ` (${Math.round(p[0])}, ${Math.round(p[1])})` : '');
    });
    this.frameEl = frame;
  }
  private frameEl: HTMLDivElement;

  /** A point on the picture (CSS px) -> sim u. */
  private simAt(cx: number, cy: number): [number, number] | null {
    const r = this.img.getBoundingClientRect(), { w, h } = this.host.room();
    if (!r.width || !r.height) return null;
    return [((cx - r.left) / r.width - 0.5) * w, ((cy - r.top) / r.height - 0.5) * h];
  }

  private sync(at = ''): void {
    const { id } = this.host.room();
    this.tip.textContent = this.failed
      ? `No map picture for ${id} yet. M or Esc to close.`
      : `${this.host.canGo() ? 'Click to go there' : 'Online: look only'}${at} · M or Esc to close`;
  }

  show(): void {
    const { id } = this.host.room();
    if (this.loadedFor !== id) { this.loadedFor = id; this.failed = false; this.img.src = mapUrl(id); }
    this.open = true;
    this.root.style.display = 'flex';
    this.sync();
    this.frame();
  }
  hide(): void { this.open = false; this.root.style.display = 'none'; }

  /** Moves the wizards' dots (the picture's frame is a positioned box, so a dot is a percentage of it). */
  frame(): void {
    if (!this.open) return;
    const { w, h } = this.host.room(), ws = this.host.wizards();
    while (this.dots.length < ws.length) {
      const d = document.createElement('div');
      d.style.cssText = 'position:absolute;width:11px;height:11px;margin:-6px 0 0 -6px;border-radius:50%;background:#ffd860;border:2px solid #1a1726;box-sizing:content-box;pointer-events:none;';
      this.frameEl.append(d);
      this.dots.push(d);
    }
    this.dots.forEach((d, i) => {
      const p = ws[i];
      d.style.display = p ? 'block' : 'none';
      if (p) { d.style.left = `${((p[0] / w) + 0.5) * 100}%`; d.style.top = `${((p[1] / h) + 0.5) * 100}%`; }
    });
  }
}

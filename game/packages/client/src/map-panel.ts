/**
 * M: the map, laid over the game, fully open, with the party's wizards on it. M or Esc closes it. The game goes on under it, and a
 * held left button walks as without it (KeyboardMouse.walkOver); while you move, the map fades so the ground shows through.
 * Online each player opens their own. why: design/2026-12-29-walk-with-the-map-open
 *
 * Two kinds of picture, both covering the room exactly, centred on the sim's origin, so a click maps to sim u from the room's size:
 * a prepared one (public/maps/<room id>.webp, tools/kit/map_image.py), or, on the roads through generated land, one drawn here from
 * the land itself (land-map.ts), with the stops marked and named. Offline Shift + click sends the party there (a restart at a point,
 * sim arrive.ts hereCheckpoint, a testing aid).
 * Fog of war is a later step (#338).
 */
import type { World } from '@wizard-sim/sim';
import { TEAMS } from './art/px';
import { crossingsOf, drawLand, hasRoad, housesOf, layNames, placesOn, type LandScene, type PlaceOn } from './land-map';

/** One wizard on the map (sim u); `face` in turns, 0 along x. */
export interface MapWizard { seat: number; x: number; y: number; face: number; down: boolean; you: boolean; /** Played on this page. */ here: boolean }
/** What the map needs from the game. */
export interface MapHost {
  world(): World;
  /** The compiled scene of the room that is up, or null while there is none. */
  scene(): LandScene | null;
  /** Every wizard in the match. */
  wizards(): MapWizard[];
  /** True when a click may move the party (offline). */
  canGo(): boolean;
  /** Start the room again with the party standing at (x, y) (sim u). */
  go(x: number, y: number): void;
}

/** A wizard of this page that gets this far (u) from where it last was is on the move, and still is for this long (ms) after. */
const STIR = 0.15, STIR_MS = 350;
/** Between two frames this far apart (u) it was set down elsewhere, not walking. */
const LEAP = 12;

const mapUrl = (id: string): string => `${import.meta.env.BASE_URL}maps/${id}.webp`;
const MARK: Record<PlaceOn['is'], string> = { ahead: '⚔', fight: '⚔', won: '✓', left: '', start: '⚑', merchant: '⚖', camp: '▲', find: '', home: '⌂', ox: '♉\uFE0E', bell: '♪' };
const CSS = `
.mp { position: fixed; inset: 0; z-index: 40; display: none; align-items: center; justify-content: center; background: rgba(8,6,14,.82); font-family: 'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif; user-select: none; -webkit-user-select: none; }
.mp { transition: background-color .4s; }
.mp .pic, .mp .mark, .mp .nm, .mp .tip { transition: opacity .4s; }
.mp .frame { transition: border-color .4s, box-shadow .4s; }
.mp .frame { position: relative; line-height: 0; border: 2px solid #3c3552; box-shadow: 0 0 0 2px #0a0810; }
.mp.land .frame { border: 3px solid #a8743a; box-shadow: 0 0 0 3px #1c0f12, 0 10px 50px #000; }
.mp .pic { display: block; max-width: 92vw; max-height: 84vh; }
.mp .tip { position: fixed; left: 0; right: 0; bottom: 12px; text-align: center; font: 14px system-ui, sans-serif; color: #cfc9e6; }
.mp .wiz { position: absolute; width: 0; height: 0; pointer-events: none; z-index: 3; }
.mp .wiz i { position: absolute; left: -10px; top: -10px; width: 20px; height: 20px; box-sizing: border-box; border-radius: 50%; border: 2px solid #1a1020; font: 700 12px/16px system-ui, sans-serif; text-align: center; color: #1a1020; }
.mp .wiz.you i { box-shadow: 0 0 0 2.5px #fff; }
.mp .wiz.down i { filter: grayscale(.75) brightness(.7); }
.mp .wiz b { position: absolute; left: 0; top: -6px; height: 12px; width: 22px; transform-origin: 0 50%; }
.mp .wiz b::after { content: ''; position: absolute; left: 9px; top: 0; border: 6px solid transparent; border-left: 9px solid var(--c); border-right: 0; filter: drop-shadow(0 0 1px #1a1020) drop-shadow(0 0 1px #1a1020); }
.mp .wiz.you b::after { left: 12px; border-left-color: #fff; }
.mp .mark { position: absolute; width: 22px; height: 22px; margin: -11px 0 0 -11px; box-sizing: border-box; border-radius: 50%; border: 2px solid #3a1a12; background: #b8392c; color: #fff1d6; font: 13px/18px system-ui, 'Segoe UI Symbol', sans-serif; text-align: center; pointer-events: none; }
.mp .mark.fight { box-shadow: 0 0 0 4px #ff8a3c; }
.mp .mark.told { width: 28px; height: 28px; margin: -14px 0 0 -14px; font-size: 16px; line-height: 24px; box-shadow: 0 0 0 4px #ffd860, 0 0 14px 6px #ffb84a; }
.mp .mark.won { background: #71805a; border-color: #333c22; }
.mp .mark.left { width: 13px; height: 13px; margin: -7px 0 0 -7px; background: #857a63; border-color: #4f4633; opacity: .85; }
.mp .mark.start { background: #3c5f8a; border-color: #14243a; }
.mp .mark.home { background: #6d5a3c; border-color: #2e2412; }
.mp .mark.merchant { background: #d09a2c; border-color: #4f3408; color: #2c1a04; }
.mp .mark.camp { background: #e07a28; border-color: #4c2004; }
.mp .mark.ox { width: 26px; height: 26px; margin: -13px 0 0 -13px; line-height: 22px; background: #6b3a26; border-color: #f0dfb8; z-index: 2; }
.mp .mark.bell { background: #e2b33c; border-color: #4f3408; color: #2c1a04; z-index: 2; }
.mp .mark.find { width: 13px; height: 13px; margin: -7px 0 0 -7px; background: #f6e7bd; border-color: #6d5030; }
.mp .nm { position: absolute; font-size: 15px; font-weight: 700; line-height: 18px; white-space: nowrap; padding: 0 4px; color: #2e1a0c; pointer-events: none; z-index: 2; text-shadow: 0 0 3px #f6e7bd, 0 0 3px #f6e7bd, 0 0 5px #f6e7bd, 0 0 8px #f6e7bd; }
.mp .nm.won, .mp .nm.left { opacity: .7; }
.mp.going { background-color: transparent; transition-duration: .15s; }
.mp.going .pic { opacity: .4; transition-duration: .15s; }
.mp.going .mark, .mp.going .nm { opacity: .6; transition-duration: .15s; }
.mp.going .tip { opacity: 0; transition-duration: .15s; }
.mp.land.going .frame, .mp.going .frame { border-color: transparent; box-shadow: none; transition-duration: .15s; }
`;
const mk = (cls: string, tag = 'div'): HTMLElement => { const e = document.createElement(tag); e.className = cls; return e; };

export class MapPanel {
  open = false;
  private root = mk('mp');
  private frameEl = mk('frame');
  private tip = mk('tip');
  private img: HTMLImageElement;
  /** What the clicks and the marks lie on: the prepared picture, or the drawn land. */
  private pic: HTMLElement;
  private wiz: HTMLElement[] = [];
  private marks: { el: HTMLElement; name: HTMLElement | null; at: PlaceOn }[] = [];
  /** What the marks were last laid for: the places, how they stood, and the picture's size. */
  private laid = '';
  private drawnFor: LandScene | null = null;
  /** In place of a land's picture while its scene loads. */
  private blank = mk('pic', 'canvas');
  private shownFor = '';
  private loadedFor = '';
  private failed = false;
  /** Where each of this page's wizards last was when it moved, by seat, and when one last did (ms). */
  private was: ({ x: number; y: number } | undefined)[] = [];
  private stirred = -Infinity;
  /** The press now down began with Shift held: only that one is a click on the map, the others walk. */
  private shifted = false;

  constructor(private host: MapHost, walkOver: (el: HTMLElement) => void) {
    const style = document.createElement('style'), img = document.createElement('img');
    style.textContent = CSS;
    img.draggable = false; img.className = 'pic';
    this.img = this.pic = img;
    this.frameEl.append(img);
    this.root.append(this.frameEl, this.tip);
    document.head.append(style);
    document.body.append(this.root);
    img.addEventListener('error', () => { this.failed = true; this.loadedFor = ''; this.sync(); });
    img.addEventListener('load', () => { this.failed = false; this.sync(); });
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    walkOver(this.root);
    this.root.addEventListener('pointerdown', (e) => { this.shifted = e.shiftKey; });
    this.frameEl.addEventListener('click', (e) => {
      if (!this.host.canGo() || !this.shifted) return;
      const p = this.simAt(e.clientX, e.clientY);
      if (p) { this.hide(); this.host.go(p[0], p[1]); }
    });
    this.frameEl.addEventListener('mousemove', (e) => {
      const p = this.simAt(e.clientX, e.clientY);
      this.sync(p ? ` (${Math.round(p[0])}, ${Math.round(p[1])})` : '');
    });
  }
  private get def() { return this.host.world().def; }
  private get land(): boolean { return hasRoad(this.def); }

  /** A point on the picture (CSS px) -> sim u. */
  private simAt(cx: number, cy: number): [number, number] | null {
    const r = this.pic.getBoundingClientRect(), { w, h } = this.def;
    if (!r.width || !r.height) return null;
    return [((cx - r.left) / r.width - 0.5) * w, ((cy - r.top) / r.height - 0.5) * h];
  }

  private sync(at = ''): void {
    const go = this.host.canGo(), land = this.land;
    this.tip.textContent = this.failed && !land ? `No map picture for ${this.def.id} yet. M or Esc to close.`
      : `${land ? 'Pale dots: something to find · ' : ''}Hold the left button to walk · ${go ? `Shift + click ${land ? 'starts the road again from there' : 'to start there'}${at} · ` : ''}M or Esc to close`;
  }

  /** Put up the picture of the room that is on now. */
  private picture(): void {
    const { id } = this.def, land = this.land, scene = land ? this.host.scene() : null;
    this.root.classList.toggle('land', land);
    if (!land) {
      this.use(this.img); this.drawnFor = null;
      if (this.loadedFor !== id) { this.loadedFor = id; this.failed = false; this.img.src = mapUrl(id); }
    } else if (!scene) { this.drawnFor = null; this.use(this.blank); } // (not up yet: drawn once it is)
    else if (scene !== this.drawnFor) {
      const c = drawLand(this.def, scene);
      c.className = 'pic';
      this.drawnFor = scene;
      this.use(c);
    }
    this.shownFor = id;
  }
  private use(pic: HTMLElement): void {
    if (pic === this.pic) return;
    this.pic.replaceWith(pic);
    this.pic = pic; this.laid = '';
  }

  show(): void {
    this.open = true;
    this.root.style.display = 'flex';
    this.picture();
    this.sync();
    this.frame(performance.now());
  }
  hide(): void { this.open = false; this.root.style.display = 'none'; }

  /** Keeps what moves or changes in its place, once a frame. */
  frame(now: number): void {
    const all = this.host.wizards();
    this.stir(all, now);
    if (!this.open) return;
    const { w, h } = this.def, land = this.land;
    if (this.shownFor !== this.def.id || (land && this.drawnFor !== this.host.scene())) { this.picture(); this.sync(); } // (a friend's game can go to another room under an open map)
    const put = (e: HTMLElement, x: number, y: number): void => { e.style.left = `${(x / w + 0.5) * 100}%`; e.style.top = `${(y / h + 0.5) * 100}%`; };
    this.places(land && this.drawnFor ? placesOn(this.host.world(), this.drawnFor) : [], put);
    // the party begins at the start: its flag makes way for whoever stands on it
    for (const m of this.marks) if (m.at.is === 'start') { const hid = all.some((p) => Math.hypot((p.x - m.at.x) / w * this.pic.clientWidth, (p.y - m.at.y) / h * this.pic.clientHeight) < 45); m.el.style.display = hid ? 'none' : ''; m.name!.style.display = hid ? 'none' : ''; }
    while (this.wiz.length < all.length) { const e = mk('wiz'); e.append(mk('', 'b'), mk('', 'i')); this.frameEl.append(e); this.wiz.push(e); }
    this.wiz.forEach((e, i) => {
      const p = all[i];
      e.style.display = p ? 'block' : 'none';
      if (!p) return;
      const [way, dot] = e.children as unknown as [HTMLElement, HTMLElement], name = `${p.seat + 1}`;
      e.className = `wiz${p.you ? ' you' : ''}${p.down ? ' down' : ''}`;
      if (dot.textContent !== name) { dot.textContent = name; dot.style.background = TEAMS[p.seat % TEAMS.length].light; e.style.setProperty('--c', TEAMS[p.seat % TEAMS.length].light); }
      way.style.transform = `rotate(${p.face}turn)`;
      put(e, p.x, p.y);
    });
  }

  /** Fades the map while a wizard played here is on the move. Kept up with the map shut too, so that one opened on the walk is faint at once. */
  private stir(all: MapWizard[], now: number): void {
    for (const p of all) {
      if (!p.here) continue;
      const at = this.was[p.seat], d = at ? Math.hypot(p.x - at.x, p.y - at.y) : Infinity;
      if (d < STIR) continue;
      if (d < LEAP) this.stirred = now;
      this.was[p.seat] = { x: p.x, y: p.y };
    }
    this.root.classList.toggle('going', now - this.stirred < STIR_MS);
  }

  /** The marks and their names, laid again only when one changed or the picture has another size. */
  private places(all: PlaceOn[], put: (e: HTMLElement, x: number, y: number) => void): void {
    const W = this.pic.clientWidth, H = this.pic.clientHeight, key = `${this.def.id} ${W}x${H} ${all.map((p) => `${p.key}${p.is}${p.told ? 1 : 0}${Math.round(p.x)},${Math.round(p.y)}`).join()}`;
    if (key === this.laid) return;
    this.laid = key;
    for (const m of this.marks) { m.el.remove(); m.name?.remove(); }
    this.marks = all.map((at) => {
      const el = mk(`mark ${at.is}${at.told ? ' told' : ''}`), name = at.name ? mk(`nm ${at.is}`) : null;
      el.textContent = MARK[at.is];
      put(el, at.x, at.y);
      this.frameEl.append(el);
      if (name) { name.textContent = at.name; this.frameEl.append(name); }
      return { el, name, at };
    });
    const { w, h } = this.def, px = (p: { x: number; y: number }): [number, number] => [(p.x / w + 0.5) * W, (p.y / h + 0.5) * H], named = this.marks.filter((m) => m.name);
    const boxes = layNames(named.map((m) => { const [x, y] = px(m.at); return { x, y, w: m.name!.offsetWidth, h: m.name!.offsetHeight }; }), all.map(px), W, H, this.drawnFor ? housesOf(this.drawnFor).map(([x, y]) => px({ x, y })) : [], this.drawnFor ? crossingsOf(this.def, this.drawnFor).map(([x, y]) => px({ x, y })) : []);
    named.forEach((m, i) => { m.name!.style.left = `${boxes[i].x}px`; m.name!.style.top = `${boxes[i].y}px`; });
  }
}

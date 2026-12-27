/**
 * F9: review pins in the game. The panel pins a note where the party stands, with a picture of the view, and lists the
 * room's pins (yours, Claude's and review agents'), the nearest at the top, with their threads, a reply box, Go and
 * Resolve; while it's open each pin stands in the view as a flag. Keys go to the panel only while one of its boxes has
 * the focus; in single player the game then stands still, and a pin's picture is of the moment the box took it. With
 * the focus off the boxes the game runs, so you can walk with the panel open.
 *
 * The pins are the map editor's (tools/kit/scenes/<scene>.pins.json, through its server's /__map/pins), so they show
 * in the editor too, and your pins and replies go to Claude with its next prompt (tools/map-editor/hook.mjs). That
 * server is the dev server's: on a build with none (the public game) the panel says so. A room's pins are its kit
 * scene's, so a room with no scene (the LDtk rooms) has none.
 * why: code/2026-12-14-pins-in-the-game
 */

/** What the panel needs from the game. */
export interface PinsHost {
  /** The room: its id (its kit scene's name) and size (u), whose halves are its scene offset (view3d/scene-map.ts). */
  room(): { id: string; w: number; h: number };
  /** The middle of the local party (sim u). */
  party(): [number, number];
  /** A sim ground point -> CSS px on the canvas. */
  toScreen(x: number, y: number): { x: number; y: number };
  /** The 3D view as a JPEG data URL, or null. */
  shot(): Promise<string | null>;
  /** Start the room again with the party standing at (x, y) (sim u). */
  go(x: number, y: number): void;
  /** May the game stand still while a note is written? Not online: the others play on. */
  canPause(): boolean;
}

interface Thread { author: string; text: string; time: string }
interface Pin {
  id: string; note: string; author: string; status: 'open' | 'resolved'; time: string; shot?: string;
  anchor: { x?: number; y?: number; sim?: [number, number]; ref?: unknown };
  thread: Thread[];
}

const API = '/__map/';
const AUTHOR = 'user';
const css = {
  panel: 'position:fixed;right:12px;top:56px;z-index:41;width:min(400px,92vw);max-height:calc(100vh - 140px);display:none;flex-direction:column;'
    + 'background:#1a1726;border:2px solid #3c3552;box-shadow:0 0 0 2px #0a0810;font:13px system-ui,sans-serif;color:#cfc9e6;',
  field: 'width:100%;box-sizing:border-box;resize:vertical;background:#0f0d18;color:#fff;border:1px solid #3c3552;padding:5px;font:inherit;',
  button: 'background:#2b2540;color:#e6e0ff;border:1px solid #4a4266;padding:2px 8px;font:inherit;cursor:pointer;margin-right:6px;',
};
/** Each author's colour, on the flags and the cards. */
const colour = (a: string) => (a === 'user' ? '#ffd860' : a === 'claude' ? '#8fd3ff' : '#ff9ad5');

async function api<T>(method: 'GET' | 'POST', route: string, body?: unknown): Promise<T> {
  const res = await fetch(API + route, method === 'POST' ? { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  const data = await res.json().catch(() => ({ error: `${res.status}` }));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? String(res.status));
  return data as T;
}

export class PinsPanel {
  open = false;
  private root: HTMLDivElement;
  private head: HTMLDivElement;
  private field: HTMLTextAreaElement;
  private status: HTMLDivElement;
  private list: HTMLDivElement;
  private flags: HTMLDivElement;
  private showResolved = false;
  private pins: Pin[] = [];
  /** The scene the list is of, its lattice (u per corner) and offset, once loaded; null when the room has no scene. */
  private scene: { name: string; G: number; ox: number; oy: number } | null = null;
  private loadedFor = '';
  /** With no scene: why a note can't be pinned. */
  private why = '';
  private flagEls = new Map<string, HTMLDivElement>();
  /** While the game is held for writing: the picture as it stood then, before effects and the camera settle. */
  private held: Promise<string | null> | null = null;

  constructor(private host: PinsHost) {
    const root = document.createElement('div');
    root.style.cssText = css.panel;
    const top = document.createElement('div');
    top.style.cssText = 'padding:8px 10px;border-bottom:1px solid #3c3552;';
    const head = document.createElement('div');
    head.style.cssText = 'color:#ffd860;font-weight:600;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;';
    const field = document.createElement('textarea');
    field.rows = 2;
    field.style.cssText = css.field;
    const status = document.createElement('div');
    status.style.cssText = 'margin-top:4px;color:#8a8498;font-size:12px;min-height:14px;';
    top.append(head, field, status);
    const list = document.createElement('div');
    list.style.cssText = 'overflow-y:auto;padding:6px 10px;';
    root.append(top, list);
    document.body.appendChild(root);
    const flags = document.createElement('div');
    flags.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:39;display:none;';
    document.body.appendChild(flags);
    this.root = root; this.head = head; this.field = field; this.status = status; this.list = list; this.flags = flags;
    root.addEventListener('pointerdown', (e) => e.stopPropagation());
  }

  /** Does one of the panel's boxes have the focus (so keys are the panel's, not the game's)? */
  typing(): boolean {
    const a = document.activeElement;
    return this.open && !!a && this.root.contains(a) && (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT');
  }

  /** Is the game standing still for a note being written? */
  get holding(): boolean { return this.typing() && this.host.canPause(); }

  /**
   * A key while a box has the focus (lazy-panels.ts PinsSlot catches it before the box and the game see it): Esc leaves
   * the box, back to walking; Enter pins the note, or sends a card's reply.
   */
  key(e: KeyboardEvent): void {
    const a = document.activeElement as HTMLInputElement | HTMLTextAreaElement | null;
    if (e.key === 'Escape') { e.preventDefault(); a?.blur(); return; }
    if (e.key !== 'Enter' || e.shiftKey || !a) return;
    e.preventDefault();
    if (a === this.field) void this.add();
    // the list is drawn afresh after a reply, which drops the reply box: the note box keeps the focus, so Esc still walks
    else if (a.dataset.pin && a.value.trim()) void this.op({ op: 'reply', id: a.dataset.pin, text: a.value.trim(), author: AUTHOR }).then(() => this.field.focus());
  }

  show(): void {
    this.open = true;
    this.root.style.display = 'flex';
    this.flags.style.display = '';
    this.field.placeholder = 'Pin a note here, with a picture of this view (Enter). '
      + (this.host.canPause() ? 'The game waits while you write. ' : '') + 'Esc to walk, F9 to close.';
    this.field.focus();
    void this.refresh();
  }

  hide(): void {
    this.open = false;
    this.held = null;
    this.root.style.display = 'none';
    this.flags.style.display = 'none';
    (document.activeElement as HTMLElement | null)?.blur();
  }

  /** Each frame while open: the flags follow the view, and a new room loads its pins. */
  frame(): void {
    if (!this.open) return;
    if (this.host.room().id !== this.loadedFor) { this.held = null; void this.refresh(); }
    else if (this.holding) this.held ??= this.host.shot(); else this.held = null;
    const [px, py] = this.host.party();
    for (const p of this.pins) {
      const el = this.flagEls.get(p.id), at = this.simOf(p);
      if (!el || !at) continue;
      const s = this.host.toScreen(at[0], at[1]);
      const off = s.x < -50 || s.y < -50 || s.x > innerWidth + 50 || s.y > innerHeight + 50;
      el.style.display = off ? 'none' : '';
      el.style.transform = `translate(${s.x}px, ${s.y}px)`;
      el.style.opacity = Math.hypot(at[0] - px, at[1] - py) < 40 ? '1' : '0.6';
    }
  }

  /** A pin's place in sim u: where it was dropped in the game, else its corners through the scene's lattice. */
  private simOf(p: Pin): [number, number] | null {
    if (p.anchor.sim) return p.anchor.sim;
    if (!this.scene || p.anchor.x === undefined || p.anchor.y === undefined) return null;
    return [p.anchor.x * this.scene.G - this.scene.ox, p.anchor.y * this.scene.G - this.scene.oy];
  }

  private async refresh(): Promise<void> {
    const room = this.host.room();
    this.loadedFor = room.id;
    this.why = 'This room\'s pins are still loading.';
    try {
      if (this.scene?.name !== room.id) {
        const s = await api<{ scene: { G: number } }>('GET', `scene?name=${encodeURIComponent(room.id)}`);
        this.scene = { name: room.id, G: s.scene.G, ox: room.w / 2, oy: room.h / 2 };
      }
      const d = await api<{ pins: Pin[] }>('GET', `pins?name=${encodeURIComponent(room.id)}&status=${this.showResolved ? 'all' : 'open'}`);
      this.pins = d.pins.filter((p) => !p.anchor.ref);
      this.setStatus('');
    } catch (err) {
      this.scene = null; this.pins = [];
      const msg = String((err as Error).message);
      this.why = /no scene/.test(msg) ? 'Pins can\'t be kept in this room. Press F8 to send a report instead.'
        : 'Pins need the dev server (npm run dev in game/): the map editor\'s server keeps them.';
      this.setStatus(this.why);
    }
    this.draw();
  }

  private setStatus(text: string): void { this.status.textContent = text; }

  private async add(): Promise<void> {
    const note = this.field.value.trim();
    if (!note) return;
    if (this.scene?.name !== this.host.room().id) { this.setStatus(`Not pinned. ${this.why}`); return; }
    const [x, y] = this.host.party(), s = this.scene;
    this.setStatus('Pinning...');
    try {
      const shot = await (this.held ?? this.host.shot());
      const anchor = { x: Math.round(((x + s.ox) / s.G) * 10) / 10, y: Math.round(((y + s.oy) / s.G) * 10) / 10, sim: [Math.round(x * 10) / 10, Math.round(y * 10) / 10] };
      const { pin } = await api<{ pin: Pin }>('POST', 'pins', { name: s.name, op: 'add', note, author: AUTHOR, anchor, ...(shot ? { shot } : {}) });
      this.field.value = '';
      this.setStatus(`Pinned ${pin.id}.`);
      await this.refresh();
    } catch (err) { this.setStatus(`Not pinned: ${(err as Error).message}`); }
  }

  private async op(body: Record<string, unknown>): Promise<void> {
    if (!this.scene) return;
    try { await api('POST', 'pins', { name: this.scene.name, ...body }); await this.refresh(); } catch (err) { this.setStatus(String((err as Error).message)); }
  }

  /** The header, the cards nearest first, and one flag per pin. */
  private draw(): void {
    const room = this.host.room();
    this.head.replaceChildren();
    const title = document.createElement('span');
    title.textContent = `Pins · ${room.id} · ${this.pins.filter((p) => p.status === 'open').length} open`;
    const box = document.createElement('label');
    box.style.cssText = 'color:#8a8498;font-weight:400;font-size:12px;cursor:pointer;';
    const tick = document.createElement('input');
    tick.type = 'checkbox'; tick.checked = this.showResolved;
    tick.addEventListener('change', () => { this.showResolved = tick.checked; void this.refresh(); });
    box.append(tick, ' resolved');
    this.head.append(title, box);

    const [px, py] = this.host.party();
    const dist = (p: Pin) => { const a = this.simOf(p); return a ? Math.hypot(a[0] - px, a[1] - py) : Infinity; };
    const sorted = [...this.pins].sort((a, b) => dist(a) - dist(b));
    this.list.replaceChildren(...sorted.map((p) => this.card(p, dist(p))));
    if (!sorted.length && this.scene) {
      const none = document.createElement('div');
      none.style.color = '#8a8498'; none.textContent = 'No pins in this room yet.';
      this.list.append(none);
    }

    this.flags.replaceChildren(); this.flagEls.clear();
    for (const p of this.pins) {
      const el = document.createElement('div');
      const c = colour(p.author);
      el.style.cssText = `position:absolute;left:0;top:0;font:600 12px system-ui,sans-serif;color:#111;background:${c};padding:1px 6px;border-radius:3px;`
        + 'white-space:nowrap;max-width:220px;overflow:hidden;text-overflow:ellipsis;margin:-28px 0 0 -4px;box-shadow:0 1px 3px #0008;';
      el.style.opacity = p.status === 'resolved' ? '0.4' : '1';
      el.textContent = `${p.id} ${p.note}`;
      const stem = document.createElement('div');
      stem.style.cssText = `position:absolute;left:3px;top:100%;width:2px;height:10px;background:${c};`;
      el.append(stem);
      this.flags.append(el); this.flagEls.set(p.id, el);
    }
  }

  private card(p: Pin, dist: number): HTMLDivElement {
    const el = document.createElement('div');
    el.style.cssText = `border-left:3px solid ${colour(p.author)};padding:4px 8px;margin:6px 0;background:#14111e;${p.status === 'resolved' ? 'opacity:0.55;' : ''}`;
    const meta = document.createElement('div');
    meta.style.cssText = 'color:#8a8498;font-size:11px;';
    meta.textContent = `${p.id} · ${p.author}${Number.isFinite(dist) ? ` · ${Math.round(dist)} u away` : ''}${p.status === 'resolved' ? ' · resolved' : ''}`;
    const note = document.createElement('div');
    note.style.cssText = 'white-space:pre-wrap;margin:2px 0;';
    note.textContent = p.note;
    el.append(meta, note);
    if (p.shot && this.scene) {
      const img = document.createElement('img');
      img.src = `${API}pin-shot?name=${encodeURIComponent(this.scene.name)}&id=${encodeURIComponent(p.id)}`;
      img.style.cssText = 'width:100%;margin:2px 0;cursor:zoom-in;border:1px solid #3c3552;';
      img.addEventListener('click', () => window.open(img.src, '_blank'));
      el.append(img);
    }
    for (const t of p.thread) {
      const line = document.createElement('div');
      line.style.cssText = 'white-space:pre-wrap;margin:3px 0 0 8px;';
      const who = document.createElement('b');
      who.style.color = colour(t.author); who.textContent = `${t.author}: `;
      line.append(who, t.text);
      el.append(line);
    }
    const reply = document.createElement('input');
    reply.placeholder = 'Reply (Enter)';
    reply.style.cssText = `${css.field}margin-top:4px;`;
    reply.dataset.pin = p.id;
    const row = document.createElement('div');
    row.style.marginTop = '4px';
    const at = this.simOf(p);
    if (at) row.append(this.button('Go', () => this.host.go(at[0], at[1])));
    if (p.status === 'open') row.append(this.button('Resolve', () => void this.op({ op: 'resolve', id: p.id, outcome: 'scene', author: AUTHOR, text: 'resolved in the game' })));
    else row.append(this.button('Reopen', () => void this.op({ op: 'reopen', id: p.id })));
    el.append(reply, row);
    return el;
  }

  private button(text: string, act: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.textContent = text; b.style.cssText = css.button;
    b.addEventListener('click', act);
    return b;
  }
}

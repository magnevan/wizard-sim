/**
 * The runes each friend has queued, in a row over their health bar: the icons of your own keys, grey while they wait for
 * the rune, bright while the spell winds up or charges and as it goes. Yours are under your feet (self-marks.ts).
 * DOM over the view, written only when something changed.
 * why: design/2026-12-29-friends-queued-runes
 */
import { EL, isRival, KIND, MAX_SEATS, PHASE, QUEUE_MAX, elementName, sigilWaits, type World } from '@wizard-sim/sim';
import { ensureHudStyle, hudUrl } from './hud-style';

/** s the row takes to go once the spell is off. */
export const GO_S = 0.45;
/** Base px (a 1080p screen's): an icon, and the whole row's height. The row never gets smaller than LEAST of it. */
const ICON = 24, ROW_H = 26, LEAST = 0.7;

/** What a row shows: element ids, which are still waited for, and how far it is gone (0 there, 1 gone). */
export interface Row { els: number[]; ghosts: boolean[]; lit: boolean; gone: number }

/** A friend on their feet, or an enemy wizard, whose queue is how you see his spell coming. */
const shows = (w: World, i: number): boolean => (w.bodies.kind[i] === KIND.wizard && !w.bodies.downed[i]) || (isRival(w, i) && w.bodies.hp[i] > 0);
/** Seat i's runes to show: the queue, else the spell being wound up or charged; `lit` for the spell, an Arcane burst or nova too, which charges with its runes still queued. */
export function runesOf(w: World, i: number): Omit<Row, 'gone'> {
  const s = w.seats, at = i * QUEUE_MAX, n = s.queueLen[i];
  if (!shows(w, i)) return { els: [], ghosts: [], lit: false };
  if (n) {
    const els = Array.from(s.queue.subarray(at, at + n));
    return { els, ghosts: els.map((id, k) => s.owe[at + k] > 0 || (id === EL.sigil && sigilWaits(w, i))), lit: s.weaponArm[i] > 0 && s.chargeT[i] > 0 };
  }
  const busy = s.phase[i] === PHASE.windup || s.phase[i] === PHASE.charge, els = busy ? Array.from(s.castQueue.subarray(at, at + s.castLen[i])) : [];
  return { els, ghosts: els.map(() => false), lit: true };
}

/** One seat's row over time: a cast's runes stay a moment, bright, as they go; a queue put away is just gone. */
export class RuneRow {
  private last: Omit<Row, 'gone'> = { els: [], ghosts: [], lit: false };
  /** `last` was still in the queue, not yet a spell on its way. */
  private queued = false;
  private from = -1;
  private phase = 0;
  private timer = 0;

  update(w: World, i: number, t: number): Row {
    const s = w.seats, now = runesOf(w, i), began = this.began(w, i), stands = shows(w, i);
    this.phase = s.phase[i]; this.timer = s.timer[i];
    if (now.els.length) { this.last = now; this.queued = s.queueLen[i] > 0; this.from = -1; return { ...now, gone: 0 }; }
    if (this.last.els.length && this.from < 0) {
      if (stands && (!this.queued || began)) { this.from = t; this.last = { els: this.last.els, ghosts: this.last.els.map(() => false), lit: true }; }
      else this.last = now;
    }
    const gone = this.from < 0 || !stands ? 1 : (t - this.from) / GO_S;
    if (gone >= 1 || gone < 0) { this.last = now; this.from = -1; return { ...now, gone: 1 }; }
    return { ...this.last, gone };
  }

  /** Has a cast of the queue last shown begun since the last frame? (A blink winds up for no time at all: it is recovering already.) */
  private began(w: World, i: number): boolean {
    const s = w.seats, p = s.phase[i], els = this.last.els;
    const fresh = p !== PHASE.idle && (this.phase === PHASE.idle || (this.phase === PHASE.recover && (p !== PHASE.recover || s.timer[i] > this.timer)));
    return fresh && s.castLen[i] === els.length && els.every((id, k) => s.castQueue[i * QUEUE_MAX + k] === id);
  }
}

const CSS = `
.friend-runes { position: absolute; left: 0; top: 0; height: ${ROW_H}px; display: flex; align-items: center; transform-origin: 0 0; pointer-events: none; will-change: transform; }
.friend-runes img { display: block; width: ${ICON}px; height: ${ICON}px; filter: drop-shadow(0 1px 2px #000c); }
.friend-runes img.ghost { filter: grayscale(.7) brightness(.85) drop-shadow(0 1px 2px #000c); }
/* (larger as well: a glow alone is lost on sunlit ground) */
.friend-runes.lit img { transform: translateY(-3px) scale(1.2); filter: brightness(1.25) drop-shadow(0 0 1px #3a1c08) drop-shadow(0 0 3px #fff3c4); }
`;

/** The rows on the page, one per seat. */
export class FriendRunes {
  /** How much room each seat's row takes over its health bar (CSS px), for the numbers that rise there. */
  readonly room = new Float32Array(MAX_SEATS);
  private readonly rows: { root: HTMLElement; row: RuneRow; key: string; at: string; fade: string }[] = [];
  private scale = 1;

  constructor(host: HTMLElement) {
    ensureHudStyle();
    if (!document.getElementById('friend-runes-css')) { const s = document.createElement('style'); s.id = 'friend-runes-css'; s.textContent = CSS; document.head.append(s); }
    for (let i = 0; i < MAX_SEATS; i++) {
      const root = document.createElement('div');
      root.className = 'friend-runes'; root.style.display = 'none';
      host.append(root);
      this.rows.push({ root, row: new RuneRow(), key: '', at: '', fade: '' });
    }
  }

  resize(screenH: number): void { this.scale = Math.max(LEAST, screenH / 1080); }

  /** Each frame, at `t` (sim s): everyone's but seat `me`'s. `over` gives the spot (CSS px) a seat's row stands on, or null when they are off the view. */
  update(w: World, me: number, t: number, over: (seat: number) => { x: number; y: number } | null): void {
    for (let i = 0; i < MAX_SEATS; i++) {
      const r = this.rows[i];
      if (i === me || !w.bodies.kind[i]) { this.hide(i); continue; }
      const now = r.row.update(w, i, t), p = now.els.length ? over(i) : null;
      if (!p) { this.hide(i); continue; }
      const key = `${now.els.join()}|${now.ghosts.join()}|${now.lit}`;
      if (key !== r.key) {
        if (!r.key) r.root.style.display = '';
        r.key = key;
        r.root.classList.toggle('lit', now.lit);
        r.root.replaceChildren(...now.els.map((id, k) => { const e = document.createElement('img'); e.src = hudUrl(elementName(id)); if (now.ghosts[k]) e.className = 'ghost'; return e; }));
      }
      const h = ROW_H * this.scale, wide = now.els.length * ICON * this.scale;
      const at = `translate(${Math.round(p.x - wide / 2)}px, ${Math.round(Math.max(2, p.y - h))}px) scale(${this.scale})`, fade = String(Math.round((1 - now.gone * now.gone) * 20) / 20);
      if (at !== r.at) r.root.style.transform = r.at = at;
      if (fade !== r.fade) r.root.style.opacity = r.fade = fade;
      this.room[i] = h;
    }
  }

  private hide(i: number): void {
    this.room[i] = 0;
    if (this.rows[i].key) { this.rows[i].key = ''; this.rows[i].root.style.display = 'none'; }
  }
}

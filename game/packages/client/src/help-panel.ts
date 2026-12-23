/**
 * The help panel (F1, the "?" button, or D-pad up on a gamepad): it slides out on the right edge and says what your
 * queued runes will do, one row per cast gesture (RMB, Shift+RMB burst or on you, Shift+LMB, Space), each with its
 * key, the spell's name, its description and the traits its other elements add. With nothing queued it shows your
 * hands' moves for the weapon and guard you hold. Numbers (cost, damage, reach, duration, hold) are behind a switch,
 * off by default (Shift+F1).
 *
 * At the top, one live preview (help-preview3d.ts) casts the chosen row at a dummy, with the row's whole description (and
 * numbers) under it: the row under the mouse, else the one you're casting, else the last one clicked (the first to start
 * with). D-pad left and right pick it on a pad. The rows below have as much of theirs as fits.
 *
 * New-player touches: every element key with its letter, an "opposites cancel" note when a cancel happens (in the
 * panel, and as a toast over the rune bar the first few times), and a "F1: what will my runes do?" hint the first
 * time a browser plays.
 *
 * Client only: it reads the game's world and never writes it. Drawn like the HUD, in 3x5 pixel text on a small canvas
 * shown at a whole-number scale (one step under the HUD's on big screens, so a long line fits), clear of the rune bar.
 * The preview is drawn on the game's canvas, under a hole left in this one.
 *
 * URL options (dev-options.ts): ?help=1 opens it at boot; ?helpq=water,cold shows that queue (?helpq=hands:water the
 * hands with a Tide trident, hands:water:tide with a Tide shield too); ?helprow=2 picks the previewed row; ?helphint=1
 * shows the first-session hint even in a scripted run; ?helpstats=1 turns the numbers on.
 */
import { rules, type Element } from '@wizard-sim/rules';
import { CAST_ID, GUARD_NAME, N_EL, PHASE, STRUCT, elementId, queueOf, type World } from '@wizard-sim/sim';
import * as X from './art/px';
import { clip, helpModel, wrap, type HandsState, type HelpModel, type HelpRow, type KeyGlyph } from './help-model';
import { Preview3D, type Setup } from './help-preview3d';
import { topBarAdd } from './panel-bar';
import { PAD, type PadSeats } from './gamepad';
import { runeKeys } from './rune-keys';
import type { View3D } from './view3d/view3d';

const clean = X.fontText;

/** Panel width in its art px. */
const PW = 184;
/** The header's height, the preview's at most and at least, the footer's (art px). */
const HEAD = 40, PREV_H = 84, PREV_MIN = 54, FOOT = 13;
/** The smallest a row gets before the panel stops shrinking, and what it is given before the preview grows (art px): the name and a line, and two lines more. */
const ROW_MIN = 20, ROW_ROOM = 32;
/** A line of text, and the lines under the preview for the chosen row's description, and for its numbers. */
const LINE = 6, SAY_LINES = 7, NUM_LINES = 4;
/** Below the top bar's buttons (CSS px). */
const TOP = 34;
const COL = { edge: '#0a0810', fill: '#141220', rowA: '#1a1726', rowOn: '#262038', hi: '#3a3450', text: '#cfc9e6', dim: '#8a8498', faint: '#4a4560', gold: '#ffd860', scale: '#8fd0f0', warn: '#ff9a50', white: '#e8e4f0' };
/** The element keys in the rune bar's order (Q W E R over A S D F G). */
const LEGEND: Element[] = ['water', 'life', 'shield', 'cold', 'lightning', 'arcane', 'sigil', 'fire', 'earth'];
const SLIDE_S = 0.18;
/** The preview is freed this long after the panel has shut (s): a quick close and reopen keeps it. */
const FREE_S = 1;
const HINT_KEY = 'wizardSim.helpHint', STATS_KEY = 'wizardSim.helpStats', TOASTS_KEY = 'wizardSim.cancelToasts';
/** The cancel toast shows this many times per browser; the panel's note always shows. */
const TOASTS = 5;
/** D-pad left and right (standard mapping): pick the previewed row on a pad. */
const PAD_LEFT = 14, PAD_RIGHT = 15;

const store = {
  get(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string): void { try { localStorage.setItem(k, v); } catch { /* private mode: fine */ } },
};

export interface HelpOptions {
  /** A scripted or demo run: no first-session hint (unless `hint`). */
  headless: boolean;
  /** Open at boot (?help=1). */
  open?: boolean;
  /** ?helpq=...: show this queue or these hands instead of the seat's own (screenshots). */
  force?: string | null;
  /** ?helprow=n: the row previewed to start with. */
  row?: number;
  /** ?helphint=1. */
  hint?: boolean;
  /** ?helpstats=1: numbers on, without touching the stored switch. */
  stats?: boolean;
}

interface Forced { queue: Element[]; hands: HandsState | null }

/** ?helpq=: a queue (added as the game adds runes, so water,cold makes Ice), or hands[:weapon[:guard]]. */
export function parseForce(s: string | null | undefined): Forced | null {
  if (s == null) return null;
  const t = s.trim();
  if (t.startsWith('hands')) {
    const [, w = '', g = ''] = t.split(':');
    const weapon = w === 'wand' ? elementId('sigil') : (rules.ALL as readonly string[]).includes(w) ? elementId(w as Element) : 0;
    const guard = Math.max(0, GUARD_NAME.indexOf(g));
    return { queue: [], hands: { weapon, uses: STRUCT.weaponUses, guard, wand: w === 'wand' } };
  }
  const queue = (t.split(/[+ ,]/).filter((e) => (rules.ALL as readonly string[]).includes(e)) as Element[])
    .reduce<Element[]>((q, e) => (e === 'ice' ? [...q, e] : rules.addElement(q, e).queue), []);
  return { queue, hands: null };
}

type Box = { x: number; y: number; w: number; h: number };

export class HelpPanel {
  private cv = X.canvas(PW, 200);
  private hintCv = X.canvas(124, 13);
  private toastCv = X.canvas(200, 13);
  private preview: Preview3D | null = null;
  private btn: HTMLButtonElement;
  private isOpen = false;
  private openK = 0;
  private lastNow = 0;
  private acc = 0;
  private drawnKey = '';
  private playingKey = '';
  /** The last time the panel showed (s): the preview is freed FREE_S after. */
  private shownAt = 0;
  /** The seat the panel follows (the one whose pad opened it); -1: the view's local seat. */
  private seat = -1;
  private padGlyphs = false;
  private padPrev: boolean[][] = [[], [], [], []];
  private stats = store.get(STATS_KEY) === '1';
  private forced: Forced | null;
  private cancelText = '';
  private cancelAt = -99;
  private toastUntil = -99;
  private hintUntil = -99;
  /** The rows' rectangles (art px), for the mouse. */
  private rowRects: Box[] = [];
  /** The preview's box (art px), and the stats switch's. */
  private prevBox: Box = { x: 3, y: HEAD, w: PW - 6, h: PREV_H };
  private statsBox: Box = { x: 4, y: 0, w: 58, h: 9 };
  /** The row under the mouse (-1: none), the row last clicked or picked with a pad. */
  private hover = -1;
  private pinned = 0;
  private ps = 2;
  private ph = 0;

  constructor(private world: World, private view: View3D, private pads: PadSeats | null, o: HelpOptions) {
    this.forced = parseForce(o.force);
    if (o.stats) this.stats = true;
    if (o.row !== undefined && o.row >= 0) this.pinned = Math.min(4, Math.floor(o.row));
    injectStyle();
    const panel = this.cv.c;
    panel.className = 'help-panel';
    panel.addEventListener('mousemove', (e) => { const p = this.artAt(e); this.setHover(this.rowAt(p.x, p.y)); });
    panel.addEventListener('mouseleave', () => this.setHover(-1));
    panel.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const p = this.artAt(e), s = this.statsBox;
      if (p.x >= s.x && p.x < s.x + s.w && p.y >= s.y && p.y < s.y + s.h) { this.toggleStats(); return; }
      const r = this.rowAt(p.x, p.y);
      if (r >= 0) { this.pinned = r; this.drawnKey = ''; }
    });
    panel.addEventListener('contextmenu', (e) => e.preventDefault());
    this.hintCv.c.className = 'help-note';
    this.toastCv.c.className = 'help-note';
    document.body.append(panel, this.hintCv.c, this.toastCv.c);

    this.btn = document.createElement('button');
    this.btn.className = 'tune-btn help-btn';
    this.btn.textContent = '?';
    this.btn.title = 'What will my runes do? (F1)';
    this.btn.addEventListener('click', () => { this.btn.blur(); this.padGlyphs = false; this.seat = -1; this.toggle(); });
    topBarAdd(this.btn, 0);
    // capture, so it works while a field of a dev panel has focus
    addEventListener('keydown', (e) => {
      if (e.code !== 'F1') return;
      e.preventDefault();
      if (e.repeat) return;
      if (e.shiftKey) { if (!this.isOpen) this.toggle(); this.toggleStats(); return; }
      this.padGlyphs = false; this.seat = -1;
      this.toggle();
    }, true);

    if (o.open) this.toggle();
    if ((!o.headless && store.get(HINT_KEY) !== '1') || o.hint) {
      store.set(HINT_KEY, '1');
      this.hintUntil = Infinity; // set on the first frame (real time)
    }
  }

  get open(): boolean { return this.isOpen; }

  /** While this is true (the Esc menu is open) the pad's D-pad moves the menu and leaves the panel alone. */
  padsBlocked: () => boolean = () => false;

  toggle(): void {
    this.isOpen = !this.isOpen;
    this.hintUntil = -99; // they found it
    this.btn.classList.toggle('on', this.isOpen);
  }

  private toggleStats(): void {
    this.stats = !this.stats;
    store.set(STATS_KEY, this.stats ? '1' : '0');
    this.drawnKey = '';
  }

  private setHover(r: number): void { if (r !== this.hover) { this.hover = r; this.drawnKey = ''; } }

  /** A mouse event's point in the panel's art px. */
  private artAt(e: MouseEvent): { x: number; y: number } {
    const r = this.cv.c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * PW, y: ((e.clientY - r.top) / r.height) * this.ph };
  }

  private rowAt(x: number, y: number): number {
    return this.rowRects.findIndex((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);
  }

  /** After each sim step of the game's world: a cancel in the shown seat's queue. */
  afterStep(w: World): void {
    const seat = this.shownSeat();
    for (const e of w.events) {
      if (e.kind !== 'cancel' || e.who !== seat || !e.text) continue;
      this.cancelText = e.text;
      this.cancelAt = this.lastNow / 1000;
      const n = Number(store.get(TOASTS_KEY) ?? 0) || 0;
      if (n < TOASTS && !this.isOpen) { store.set(TOASTS_KEY, String(n + 1)); this.toastUntil = this.cancelAt + 2.4; }
      this.drawnKey = '';
    }
  }

  private shownSeat(): number { return this.seat >= 0 ? this.seat : this.view.hud.seat; }

  /** What the panel shows now: the forced queue, or the seat's queue (the cast's while casting), or its hands. */
  private currentModel(): { model: HelpModel; active: number } {
    const w = this.world, s = w.seats, i = this.shownSeat();
    if (this.forced) return { model: helpModel(this.forced.queue, this.forced.hands ?? { weapon: 0, uses: 0, guard: 0, wand: false }), active: -1 };
    let q = queueOf(w, i), active = -1;
    if (!q.length && s.phase[i] !== PHASE.idle && s.castLen[i] > 0) {
      q = queueOf(w, i, true);
      active = s.castId[i] - CAST_ID.force; // force 1 .. conjure 5 -> row 0..4
    }
    const hands: HandsState = { weapon: s.weaponUses[i] > 0 ? s.weapon[i] : 0, uses: s.weaponUses[i], guard: s.guard[i], wand: !!s.wand[i] };
    return { model: helpModel(q, hands), active };
  }

  /** The preview setup for the hands: the player's weapon and guard, copied into the preview's wizard. */
  private handsSetup(): Setup {
    const src = this.world, i = this.shownSeat(), f = this.forced?.hands;
    return (w) => {
      const s = w.seats, from = src.seats;
      if (f) {
        s.weapon[0] = f.weapon; s.weaponEls.fill(0, 0, N_EL); if (f.weapon) s.weaponEls[f.weapon - 1] = 1;
        s.wand[0] = f.wand ? 1 : 0; s.guard[0] = f.guard; s.guardEls.fill(0, 0, N_EL);
        if (f.guard) { s.guardEls[elementId('shield') - 1] = 1; s.guardHp[0] = 200; }
      } else {
        s.weapon[0] = from.weaponUses[i] > 0 ? from.weapon[i] : 0; s.wand[0] = from.wand[i];
        s.weaponEls.set(from.weaponEls.subarray(i * N_EL, i * N_EL + N_EL), 0);
        s.guard[0] = from.guard[i]; s.guardHp[0] = Math.max(from.guardHp[i], 1); s.guardCharge[0] = from.guardCharge[i];
        s.guardEls.set(from.guardEls.subarray(i * N_EL, i * N_EL + N_EL), 0);
      }
      s.weaponUses[0] = STRUCT.weaponUses;
    };
  }

  /** Once a frame, after the game's view has drawn: the panel, and the preview into the game's canvas under its hole. */
  frame(now: number): void {
    const t = now / 1000, dt = this.lastNow ? Math.min(0.1, (now - this.lastNow) / 1000) : 0;
    this.lastNow = now;
    if (this.hintUntil === Infinity) this.hintUntil = t + 14;
    this.pollPads();
    const target = this.isOpen ? 1 : 0;
    if (target > this.openK) this.openK = Math.min(1, this.openK + dt / SLIDE_S);
    else if (target < this.openK) this.openK = Math.max(0, this.openK - dt / SLIDE_S);
    if (dt === 0) this.openK = target;
    this.layout();
    this.drawHint(t);
    this.drawToast(t);
    const shown = this.openK > 0, style = this.cv.c.style;
    style.display = shown ? '' : 'none';
    if (shown) this.shownAt = t;
    else if (this.preview && t - this.shownAt >= FREE_S) { this.preview.dispose(); this.preview = null; this.playingKey = ''; this.drawnKey = ''; }
    if (!shown) return;
    const ease = 1 - (1 - this.openK) * (1 - this.openK);
    style.transform = `translateX(${Math.round((1 - ease) * (PW * this.ps + 8))}px)`;

    const { model, active } = this.currentModel();
    const row = this.hover >= 0 ? this.hover : active >= 0 ? active : this.pinned;
    const live = this.openK === 1;
    if (live && !this.preview) this.preview = new Preview3D(this.view.renderer);
    const hole = live && !!this.preview?.ready;
    const key = `${model.key}|${model.header}|${this.stats ? 1 : 0}|${active}|${row}|${this.hover}|${this.pinned}|${this.ph}|${this.ps}|${this.padGlyphs ? 1 : 0}|${hole ? 1 : 0}|${this.cancelNote(t)}`;
    if (key !== this.drawnKey) { this.drawnKey = key; this.drawPanel(model, active, row, t, hole); }

    // the preview: the chosen row, restarted when it or the rows change
    const p = this.preview;
    if (!p || !live) return;
    const r = model.rows[row];
    const playKey = `${model.key}|${row}`;
    if (r && p.ready && this.playingKey !== playKey) {
      this.playingKey = playKey;
      p.play(r.demo, model.mode === 'hands' ? this.handsSetup() : null, r.slot === 'retreat' ? 'retreat' : null);
    }
    this.acc += dt;
    const n = Math.min(4, Math.floor(this.acc * 60));
    this.acc -= n / 60;
    if (this.acc > 0.1) this.acc = 0;
    p.steps(n, this.acc * 60);
    // the box in the game canvas's CSS px, from its bottom left (as the renderer's viewport takes it)
    const pr = this.cv.c.getBoundingClientRect(), cr = this.view.canvas.getBoundingClientRect(), b = this.prevBox, k = pr.width / PW;
    p.draw(this.view.renderer, { x: Math.round(pr.left + b.x * k - cr.left), y: Math.round(cr.bottom - (pr.top + (b.y + b.h) * k)), w: Math.round(b.w * k), h: Math.round(b.h * k) }, now, this.ps);
  }

  /** Scale and height: under the top bar, down to the screen's bottom, or to the rune bar's top where they'd overlap. */
  private layout(): void {
    const base = this.view.hud.base, ps = base >= 3 ? base - 1 : base, sh = innerHeight, sw = innerWidth;
    let bottom = sh - 4;
    const bar = this.view.hud.core.barRect(), barX1 = (bar.x + bar.w) * base, barY0 = bar.y * base;
    if (sw - (PW * ps + 4) < barX1 + 2) bottom = Math.min(bottom, barY0 - 4);
    const say = this.sayH(), ph = Math.max(HEAD + PREV_MIN + say + 4 + FOOT + 5 * ROW_MIN, Math.floor((bottom - TOP) / ps));
    // the chosen row's words always fit; what is left goes to the preview once every row has its name and a line
    this.prevBox.h = Math.max(PREV_MIN, Math.min(PREV_H, ph - HEAD - say - 4 - FOOT - 5 * ROW_ROOM));
    if (ps !== this.ps || ph !== this.ph) {
      this.ps = ps; this.ph = ph;
      this.cv.c.height = ph; this.cv.x.imageSmoothingEnabled = false; this.cv.x._fs = null;
      this.drawnKey = '';
    }
    const st = this.cv.c.style;
    st.width = `${PW * ps}px`; st.height = `${ph * ps}px`; st.top = `${TOP}px`;
  }

  /** The height of the chosen row's description under the preview, its numbers included when they're on. */
  private sayH(): number { return (SAY_LINES + (this.stats ? NUM_LINES : 0)) * LINE + (this.stats ? 7 : 4); }

  /** The panel's note on a cancel, for a few seconds after it. */
  private cancelNote(t: number): string {
    if (t - this.cancelAt > 4 || !this.cancelText) return '';
    const txt = this.cancelText, [a, , b] = txt.split(' ');
    return a && a === b ? `${txt}: a double tap dismisses` : `${txt}: opposites cancel, runes back`;
  }

  private drawPanel(m: HelpModel, active: number, row: number, t: number, hole: boolean): void {
    const c = this.cv.x, H = this.ph;
    c.clearRect(0, 0, PW, H); c._fs = null;
    X.rect(c, 0, 0, PW, H, COL.edge); X.rect(c, 1, 1, PW - 2, H - 2, COL.fill); X.rect(c, 1, 1, PW - 2, 1, COL.hi);
    // the title and the key that closes it
    X.text(c, 'WHAT YOUR RUNES DO', 4, 4, COL.gold);
    this.cap(c, PW - 16, 3, 'F1');
    // the queue (with its keys), or what your hands hold
    const y = 12;
    if (m.mode === 'spell') {
      let x = 4;
      x += X.text(c, 'QUEUED', x, y + 1, COL.dim) + 4;
      m.queue.forEach((el, k) => {
        if (k) { X.text(c, '+', x, y + 1, COL.faint); x += 5; }
        X.icon(c, el, x, y, X.EL[el][2]); x += 8;
        x += X.keyLetter(c, runeKeys.keyOf(el), x, y + 1, COL.white) + 3;
      });
    } else {
      X.text(c, 'NOTHING QUEUED: YOUR HANDS', 4, y + 1, COL.dim);
      X.text(c, clean(m.header).slice(0, 44), 4, y + 8, COL.white);
    }
    // every element key, with its letter (the rune bar's order)
    LEGEND.forEach((el, k) => {
      const lx = 4 + k * 20;
      X.icon(c, el, lx, 29, X.EL[el][2]);
      X.keyLetter(c, runeKeys.keyOf(el), lx + 9, 30, COL.dim);
    });
    X.rect(c, 3, HEAD - 3, PW - 6, 1, COL.hi);

    // the preview's frame; its inside is a hole the game's canvas shows through once the preview draws
    const pb = this.prevBox, sel = m.rows[row];
    X.rect(c, pb.x - 1, pb.y - 1, pb.w + 2, pb.h + 2, COL.hi);
    X.rect(c, pb.x, pb.y, pb.w, pb.h, '#0e0c16');
    if (hole) c.clearRect(pb.x, pb.y, pb.w, pb.h);
    else X.text(c, 'PREPARING THE PREVIEW...', pb.x + 4, pb.y + pb.h / 2 - 2, COL.faint);
    if (sel) {
      // the previewed row's name, on a strip over the picture
      const s = clean(sel.title).slice(0, 40), ramp = sel.look ? X.EL[sel.look] : null;
      X.rect(c, pb.x, pb.y, s.length * 4 + 5, 9, 'rgba(10, 8, 16, 0.8)');
      X.text(c, s, pb.x + 3, pb.y + 2, ramp ? ramp[1] : COL.white);
    }

    if (sel) this.drawSay(c, sel, pb.y + pb.h + 3);

    // the rows
    const top = HEAD + pb.h + 4 + this.sayH(), rowH = Math.floor((H - top - FOOT) / m.rows.length);
    this.rowRects = [];
    m.rows.forEach((r, k) => this.drawRow(c, r, 3, top + k * rowH, PW - 6, rowH - 2, k === active, k === row));

    // the footer: the numbers switch, then the cancel note or the key
    const fy = H - FOOT + 2, note = this.cancelNote(t);
    X.rect(c, 3, fy - 2, PW - 6, 1, COL.hi);
    this.statsBox = { x: 4, y: fy, w: 58, h: 9 };
    X.rect(c, 4, fy, 58, 9, this.stats ? '#2c2614' : '#1f1c2e');
    X.text(c, `NUMBERS: ${this.stats ? 'ON' : 'OFF'}`, 7, fy + 2, this.stats ? COL.gold : COL.dim);
    if (note) X.text(c, clean(note).slice(0, 29), 66, fy + 2, COL.warn);
    else X.text(c, 'SHIFT+F1', 66, fy + 2, COL.faint);
  }

  private drawRow(c: X.Ctx, r: HelpRow, x: number, y: number, w: number, h: number, casting: boolean, picked: boolean): void {
    this.rowRects.push({ x, y, w, h });
    X.rect(c, x, y, w, h, casting || picked ? COL.rowOn : COL.rowA);
    if (picked) X.rect(c, x, y, 1, h, COL.gold);
    const ramp = r.look ? X.EL[r.look] : null;
    // the key glyph, then the name
    const gx = this.glyph(c, r.keys, x + 3, y + 2);
    X.text(c, clean(r.title).slice(0, Math.floor((w - gx + x - 4) / 4)), gx + 3, y + 4, ramp ? ramp[1] : COL.white);
    // as much of the description as fits, and a line of the numbers if there is room for two lines
    const cols = Math.floor((w - 6) / 4), max = Math.max(1, Math.floor((h - 13) / LINE)), nums = this.stats && max > 1 ? clip(wrap(r.stats.join(' - '), cols), 1, cols) : [];
    const lines = clip(wrap(clean(r.text), cols), max - nums.length, cols);
    lines.forEach((ln, k) => X.text(c, ln, x + 3, y + 13 + k * LINE, r.idle ? COL.dim : COL.text));
    nums.forEach((ln) => X.text(c, ln, x + 3, y + 13 + lines.length * LINE, COL.gold));
  }

  /** The chosen row's whole description and the traits its other elements add, then (with numbers on) its numbers and what one more rune would change. */
  private drawSay(c: X.Ctx, r: HelpRow, y: number): void {
    const cols = Math.floor((PW - 10) / 4), x = 5;
    const more = this.stats && r.scale ? clip(wrap(r.scale, cols), 2, cols) : [], nums = this.stats ? clip(wrap(r.stats.join(' - '), cols), NUM_LINES + 1 - more.length, cols) : [];
    const max = SAY_LINES + (this.stats ? NUM_LINES : 0) - nums.length - more.length, tagged = r.tags.length ? 1 : 0;
    let k = 0;
    for (const ln of clip(wrap(clean(r.text), cols), max - tagged, cols)) X.text(c, ln, x, y + k++ * LINE, r.idle ? COL.dim : COL.text);
    let tx = x;
    for (const tg of r.tags) {
      const s = '+' + clean(tg.text);
      if (tx + s.length * 4 > PW - 4) break;
      tx += X.text(c, s, tx, y + k * LINE, tg.el ? X.EL[tg.el][1] : COL.dim) + 4;
    }
    k += tagged;
    if (nums.length + more.length) y += 3;
    for (const ln of nums) X.text(c, ln, x, y + k++ * LINE, COL.gold);
    if (more.length) y += 2;
    for (const ln of more) X.text(c, ln, x, y + k++ * LINE, COL.scale);
  }

  /** A key cap with a label. */
  private cap(c: X.Ctx, x: number, y: number, label: string): number {
    const w = label.length * 4 + 3;
    X.rect(c, x, y, w, 8, COL.edge); X.rect(c, x, y, w, 7, '#2a2638'); X.rect(c, x, y, w, 1, '#4a4560');
    X.text(c, label, x + 2, y + 1, COL.white);
    return w;
  }

  /** The gesture's glyph: Shift, the mouse with the button lit, TAP / HOLD / ON YOU; Space; or the pad's buttons. Returns the x after it. */
  private glyph(c: X.Ctx, k: KeyGlyph, x: number, y: number): number {
    if (this.padGlyphs) return x + this.cap(c, x, y, k.pad);
    if (k.space) return x + this.cap(c, x, y, 'SPACE') + (k.note ? 2 + X.text(c, k.note, x + 25, y + 1, COL.dim) + 1 : 0);
    let cx = x;
    if (k.shift) {
      // a small up arrow: Shift
      const A = ['..#..', '.###.', '#####', '.###.', '.###.'];
      A.forEach((line, j) => { for (let i = 0; i < 5; i++) if (line[i] === '#') X.px(c, cx + i, y + 1 + j, COL.white); });
      cx += 7;
    }
    // the mouse: two buttons over a body, the one used lit
    X.rect(c, cx, y, 7, 9, COL.dim); X.rect(c, cx + 1, y + 1, 5, 7, '#1f1c2e');
    X.rect(c, cx + 3, y + 1, 1, 3, COL.dim); X.rect(c, cx + 1, y + 4, 5, 1, COL.dim);
    if (k.mouse === 'L') X.rect(c, cx + 1, y + 1, 2, 3, COL.gold);
    if (k.mouse === 'R') X.rect(c, cx + 4, y + 1, 2, 3, COL.gold);
    cx += 9;
    if (k.note) cx += X.text(c, k.note, cx, y + 2, COL.dim) + 1;
    return cx;
  }

  /** The first-session hint: under the "?" button, for a few seconds. */
  private drawHint(t: number): void {
    const on = t < this.hintUntil && !this.isOpen, st = this.hintCv.c.style;
    st.display = on ? '' : 'none';
    if (!on) return;
    const c = this.hintCv.x, s = 'F1: WHAT WILL MY RUNES DO?', w = s.length * 4 + 5;
    c.clearRect(0, 0, 124, 13); c._fs = null;
    X.rect(c, 0, 0, w, 11, COL.edge); X.rect(c, 1, 1, w - 2, 9, COL.fill); X.rect(c, 1, 1, w - 2, 1, COL.hi);
    X.text(c, s, 3, 3, Math.floor(t * 2) % 2 ? COL.gold : COL.white);
    st.width = `${124 * this.ps}px`; st.height = `${13 * this.ps}px`;
    st.left = `${Math.round(innerWidth - 8 - w * this.ps)}px`; st.top = `${TOP}px`;
  }

  /** The cancel toast, centred over the rune bar (the first few cancels a browser sees). */
  private drawToast(t: number): void {
    const note = this.cancelNote(t), on = t < this.toastUntil && !!note, st = this.toastCv.c.style;
    st.display = on ? '' : 'none';
    if (!on) return;
    const c = this.toastCv.x, s = clean(note).slice(0, 48), w = s.length * 4 + 5;
    c.clearRect(0, 0, 200, 13); c._fs = null;
    X.rect(c, 0, 0, w, 11, COL.edge); X.rect(c, 1, 1, w - 2, 9, '#2a1a14');
    X.text(c, s, 3, 3, COL.warn);
    const base = this.view.hud.base, bar = this.view.hud.core.barRect();
    st.width = `${200 * base}px`; st.height = `${13 * base}px`;
    st.left = `${Math.round((bar.x + bar.w / 2) * base - (w * base) / 2)}px`; st.top = `${Math.round((bar.y - 13) * base)}px`;
  }

  /**
   * D-pad up on a seated pad opens the panel for that pad's seat, with the pad's buttons; D-pad left and right pick the
   * previewed row while it's open.
   */
  private pollPads(): void {
    if (!this.pads) return;
    const list = navigator.getGamepads?.() ?? [];
    for (let p = 0; p < 4; p++) {
      const g = list[p], prev = this.padPrev[p];
      const down = [PAD.UP, PAD_LEFT, PAD_RIGHT].map((b) => !!g && g.connected && !!g.buttons[b]?.pressed);
      this.padPrev[p] = down;
      if (this.padsBlocked()) continue;
      const seat = this.pads.seatOfPad(p);
      if (seat < 0) continue;
      if (down[0] && !prev[0]) {
        if (this.isOpen && this.seat !== seat) { this.seat = seat; this.padGlyphs = true; this.drawnKey = ''; }
        else { this.seat = seat; this.padGlyphs = true; this.toggle(); }
      }
      if (this.isOpen && ((down[1] && !prev[1]) || (down[2] && !prev[2]))) {
        this.pinned = (this.pinned + (down[2] ? 1 : 4)) % 5; this.drawnKey = '';
      }
    }
  }

  dispose(): void {
    this.preview?.dispose();
    this.cv.c.remove(); this.hintCv.c.remove(); this.toastCv.c.remove(); this.btn.remove();
  }
}

let styled = false;
function injectStyle(): void {
  if (styled) return;
  styled = true;
  const st = document.createElement('style');
  st.textContent = `
.help-panel { position: fixed; right: 4px; z-index: 18; image-rendering: pixelated; cursor: pointer; }
.help-note { position: fixed; z-index: 19; image-rendering: pixelated; pointer-events: none; }
.help-btn { color: #ffd860; font-weight: 700; }
`;
  document.head.appendChild(st);
}


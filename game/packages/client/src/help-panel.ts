/**
 * The help panel (F1, the "?" button, or D-pad up on a gamepad): it slides out on the right edge and says what your
 * queued runes will do, one row per cast gesture (RMB, Shift+RMB burst or on you, Shift+LMB, Space), each with its keys,
 * the spell's name and one sentence. With nothing queued it shows your hands' moves for the weapon and guard you hold.
 *
 * One row is chosen: the one under the mouse, else the one you're casting, else the last one clicked (the first to start
 * with; D-pad left and right on a pad). A live preview at the top (help-preview3d.ts) casts it at a dummy, and under the
 * rows stands the rest about it: what else to know, what each added element does, what it costs besides runes. Its
 * numbers (damage, reach, how long, one more rune) are behind a switch, off by default (Shift+F1).
 *
 * New-player touches: an "opposites cancel" note when a cancel happens (in the panel, and as a toast over the rune bar
 * the first few times), and a "What will my runes do?" hint the first time a browser plays.
 *
 * Client only: it reads the game's world and never writes it. DOM in the painted HUD's dress (hud-style.ts), clear of the
 * HUD; the page is written only when what it says changed. The preview is drawn on the game's canvas, under a hole left
 * in the panel. The words: help-text.ts and help-model.ts. why: design/2026-12-24-help-panel-in-plain-words
 *
 * URL options (dev-options.ts): ?help=1 opens it at boot; ?helpq=water,cold shows that queue (?helpq=hands:water the
 * hands with a Tide trident, hands:water:tide with a Tide shield too); ?helprow=2 picks the previewed row; ?helphint=1
 * shows the first-session hint even in a scripted run; ?helpstats=1 turns the numbers on.
 */
import { rules, type Element } from '@wizard-sim/rules';
import { CAST_ID, GUARD_NAME, N_EL, PHASE, STRUCT, elementId, queueOf, type World } from '@wizard-sim/sim';
import * as X from './art/px';
import { helpModel, type HandsState, type HelpModel, type HelpRow, type KeyGlyph } from './help-model';
import { el as mk, ensureHudStyle, img } from './hud-style';
import { Preview3D, type Setup } from './help-preview3d';
import { topBarAdd } from './panel-bar';
import { PAD, type PadSeats } from './gamepad';
import { YOU, mouse } from './prompt-panel';
import { runeKeys } from './rune-keys';
import type { View3D } from './view3d/view3d';

/** px of text at a view 1080 high, and the least and most it may be; a long page takes down to SQUEEZE of it before the preview gives way. */
const TEXT = 16.5, TEXT_MIN = 11, TEXT_MAX = 36, SQUEEZE = 0.86;
/** The panel's width, and its preview's height at most and at least (ems of its text). */
const WIDE = 29, PREV_MAX = 12.5, PREV_MIN = 6;
/** Below the top bar's buttons (CSS px). */
const TOP = 38;
const SLIDE_S = 0.18;
/** The preview is freed this long after the panel has shut (s): a quick close and reopen keeps it. */
const FREE_S = 1;
const HINT_KEY = 'wizardSim.helpHint', STATS_KEY = 'wizardSim.helpStats', TOASTS_KEY = 'wizardSim.cancelToasts';
/** The cancel toast shows this many times per browser; the panel's note always shows. */
const TOASTS = 5;
/** D-pad left and right (standard mapping): pick the previewed row on a pad. */
const PAD_LEFT = 14, PAD_RIGHT = 15;

const CSS = `
.hp { position: fixed; right: 4px; top: ${TOP}px; z-index: 18; width: ${WIDE}em; box-sizing: border-box; display: flex; flex-direction: column; border: .12em solid #c98b3c; border-radius: .7em; overflow: hidden; box-shadow: 0 .15em .6em #000a; line-height: 1.28; cursor: default; user-select: none; }
.hp .top { flex: none; padding: .5em .8em .5em; background: linear-gradient(#2c1a2a, #1f121d); }
.hp .top h2 { margin: 0; font-size: 1.12em; line-height: 1.25; color: #ffdf9a; display: flex; align-items: baseline; justify-content: space-between; }
.hp .q { display: flex; align-items: center; gap: .35em; min-height: 1.75em; color: #d8c6b4; }
.hp .rune { display: inline-flex; align-items: center; gap: .2em; color: #f3e6cc; font-weight: 700; }
.hp img { position: static; width: 1.45em; height: 1.45em; flex: none; }
.hp .kb { display: inline-block; padding: 0 .42em; border-radius: .3em; border: 1px solid #c98b3c; background: linear-gradient(#3a2418, #1c0f12); color: #ffe2a0; font-size: .82em; line-height: 1.45; font-weight: 700; white-space: nowrap; }
.hp .prev { flex: 0 1 auto; position: relative; border: solid #c98b3c; border-width: 1px 0; background: #120a12; color: #a8968a; display: flex; align-items: center; justify-content: center; }
.hp .prev.hole { background: none; }
.hp .prev.hole i { display: none; }
.hp .prev b { position: absolute; left: 0; top: 0; padding: .1em .7em .15em; background: #1a0d18d9; border-radius: 0 0 .5em 0; font-size: 1.12em; }
.hp .rows { flex: none; background: #180c17; padding: .3em .35em 0; }
.hp .row { padding: .28em .5em .34em .55em; border-left: .2em solid transparent; border-radius: .35em; cursor: pointer; }
.hp .row + .row { margin-top: .12em; }
.hp .row.on { background: #3a2432; border-left-color: #ffc04a; }
.hp .row.cast { box-shadow: inset 0 0 0 1px #ffc04a; }
.hp .hd { display: flex; align-items: center; gap: .32em; }
.hp .hd svg { height: 1.4em; width: auto; flex: none; }
.hp .hd .n { font-weight: 700; font-size: 1.06em; margin-left: .25em; }
.hp .hd small { font-size: .84em; color: #cdbba9; }
.hp .hd .tag { margin-left: auto; font-size: .82em; color: #d9b8ff; white-space: nowrap; }
.hp .hd .tag.conc { color: #ffdf7a; }
.hp .hd .tag.hurts { color: #ff9b85; }
.hp .row p { margin: .06em 0 0; color: #f3e6cc; }
.hp .row.idle p { color: #b5a496; }
.hp .say { flex: none; background: #180c17; padding: .45em .9em .5em; }
.hp .say > div { border-top: 1px solid #5a3a2a; padding-top: .45em; }
.hp .say p { margin: 0 0 .28em; color: #dccbb8; }
.hp .say .add { display: flex; gap: .4em; }
.hp .say .add img { width: 1.25em; height: 1.25em; margin-top: .02em; }
.hp .say .cost { color: #d9b8ff; }
.hp .say .cost.conc { color: #ffdf7a; }
.hp dl { margin: .1em 0 .28em; display: grid; grid-template-columns: max-content 1fr; gap: 0 .9em; font-variant-numeric: tabular-nums; }
.hp dt { color: #b5a496; }
.hp dd { margin: 0; color: #ffdf9a; }
.hp .say .more1 { color: #a5d8f0; }
.hp .foot { flex: none; display: flex; align-items: center; gap: .7em; padding: .35em .8em .42em; background: #1f121d; border-top: 1px solid #5a3a2a; color: #cdbba9; font-size: .92em; }
.hp .foot button { font: inherit; font-weight: 700; color: #f3e6cc; padding: .1em .7em; border-radius: .4em; border: 1px solid #c98b3c; background: linear-gradient(#4a2c2a, #2a1520); cursor: pointer; white-space: nowrap; }
.hp .foot .warn { color: #ffb27a; }
.hp-note { position: fixed; z-index: 19; pointer-events: none; padding: .3em .8em .35em; border-radius: .5em; background: #1a0d18ee; border: 1px solid #c98b3c; white-space: nowrap; }
.hp-note.hot { color: #ffb27a; }
.help-btn { color: #ffd860; font-weight: 700; }
`;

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

/** An element's colour for its words on the panel's dark plum: the brighter of its ramp. */
const tint = (e: Element | null): string => (e ? X.EL[e][1] : '#ffffff');

export class HelpPanel {
  private readonly head = mk('div', 'top'); private readonly rowsBox = mk('div', 'rows'); private readonly say = mk('div', 'say'); private readonly foot = mk('div', 'foot');
  private readonly prevName = mk('b'); private readonly prev = mk('div', 'prev', this.prevName, mk('i', '', 'Preparing the preview…'));
  private readonly root = mk('div', 'ph hp', this.head, this.prev, this.rowsBox, this.say, this.foot);
  private readonly hint = mk('div', 'ph hp-note'); private readonly toast = mk('div', 'ph hp-note hot');
  private rowEls: HTMLElement[] = [];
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
  /** The row under the mouse (-1: none), the row last clicked or picked with a pad. */
  private hover = -1;
  private pinned = 0;
  /** What the page was last laid out for (fit), and the text's size and room then (CSS px). */
  private fitKey = '';
  private room = '';

  constructor(private world: World, private view: View3D, private pads: PadSeats | null, o: HelpOptions) {
    this.forced = parseForce(o.force);
    if (o.stats) this.stats = true;
    if (o.row !== undefined && o.row >= 0) this.pinned = Math.min(4, Math.floor(o.row));
    ensureHudStyle();
    injectStyle();
    this.root.addEventListener('mouseleave', () => this.setHover(-1));
    this.root.addEventListener('mousedown', (e) => e.preventDefault());
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    this.hint.append(mk('span', 'kb', 'F1'), ' What will my runes do?');
    this.hint.style.display = this.toast.style.display = this.root.style.display = 'none';
    document.body.append(this.root, this.hint, this.toast);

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
    const hands: HandsState = { weapon: s.weaponUses[i] > 0 ? s.weapon[i] : 0, uses: s.weaponUses[i], guard: s.guard[i], wand: !!s.wand[i], els: s.weaponUses[i] > 0 ? s.weaponEls.slice(i * N_EL, i * N_EL + N_EL) : undefined };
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
    this.notes(t);
    const shown = this.openK > 0, style = this.root.style;
    style.display = shown ? '' : 'none';
    if (shown) this.shownAt = t;
    else if (this.preview && t - this.shownAt >= FREE_S) { this.preview.dispose(); this.preview = null; this.playingKey = ''; this.drawnKey = ''; }
    if (!shown) return;
    const ease = 1 - (1 - this.openK) * (1 - this.openK);
    style.transform = ease < 1 ? `translateX(${((1 - ease) * 102).toFixed(1)}%)` : '';

    const { model, active } = this.currentModel();
    const row = this.hover >= 0 ? this.hover : active >= 0 ? active : this.pinned;
    const live = this.openK === 1;
    if (live && !this.preview) this.preview = new Preview3D(this.view.renderer);
    const hole = live && !!this.preview?.ready;
    const what = `${model.key}|${model.header}|${this.stats ? 1 : 0}|${this.padGlyphs ? 1 : 0}|${runeKeys.version}`;
    const key = `${what}|${active}|${row}|${hole ? 1 : 0}|${this.cancelNote(t)}`;
    if (key !== this.drawnKey) { this.drawnKey = key; this.fill(model, what, active, row, t, hole); }
    this.fit(model, what, row);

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
    // the box in the game canvas's CSS px, from its bottom left (as the renderer's viewport takes it), inside the panel's rims
    const pr = this.prev.getBoundingClientRect(), cr = this.view.canvas.getBoundingClientRect();
    p.draw(this.view.renderer, { x: Math.round(pr.left - cr.left), y: Math.round(cr.bottom - pr.bottom + 1), w: Math.round(pr.width), h: Math.round(pr.height - 2) }, now);
  }

  /**
   * Sizes the page to its room: under the top bar, down to the window's end, or to the HUD's top where they'd overlap. The
   * chosen row's words lie under the rows and take the room the longest of them needs, so nothing moves as the mouse goes
   * from row to row; what is left over is the preview's. Measured only when the words or the window change.
   */
  private fit(m: HelpModel, what: string, row: number): void {
    const sh = innerHeight, sw = innerWidth, bar = this.view.hud.barRect(), room = `${sw},${sh},${bar.x},${bar.y},${bar.w}`;
    if (what === this.fitKey && room === this.room) return;
    this.fitKey = what; this.room = room;
    const base = Math.max(TEXT_MIN, Math.min(TEXT_MAX, (sh / 1080) * TEXT)), st = this.root.style;
    let em = base;
    for (let left = 0; ; em *= 0.96) {
      st.fontSize = `${em.toFixed(2)}px`;
      const over = sw - (WIDE * em + 4) < bar.x + bar.w + 2, bottom = over ? Math.min(sh - 4, bar.y - 4) : sh - 4;
      this.say.style.minHeight = '';
      let most = 0;
      for (const r of m.rows) { this.fillSay(r); most = Math.max(most, this.say.offsetHeight); }
      left = bottom - TOP - most - this.head.offsetHeight - this.rowsBox.offsetHeight - this.foot.offsetHeight - 4;
      this.prev.style.height = `${Math.round(Math.max(PREV_MIN * em, Math.min(PREV_MAX * em, left)))}px`;
      this.say.style.minHeight = `${most}px`;
      if (left >= PREV_MIN * em || em * 0.96 < Math.max(TEXT_MIN, base * SQUEEZE)) break;
    }
    if (m.rows[row]) this.fillSay(m.rows[row]);
  }

  /** The panel's note on a cancel, for a few seconds after it. */
  private cancelNote(t: number): string {
    if (t - this.cancelAt > 4 || !this.cancelText) return '';
    const txt = this.cancelText, [a, , b] = txt.split(' ');
    return a && a === b ? `A second ${a} cancels the first. A quick double tap ends what you made with it.` : `${txt}. You get both runes back.`;
  }

  /** Writes the page: all of it for new words (`what`), else only what the chosen row and the notes change. */
  private fill(m: HelpModel, what: string, active: number, row: number, t: number, hole: boolean): void {
    if (this.root.dataset.what !== what) {
      this.root.dataset.what = what;
      this.fillHead(m);
      this.rowEls = m.rows.map((r, k) => this.row(r, k));
      this.rowsBox.replaceChildren(...this.rowEls);
    }
    this.rowEls.forEach((e, k) => { e.classList.toggle('on', k === row); e.classList.toggle('cast', k === active); });
    const sel = m.rows[row];
    this.prev.classList.toggle('hole', hole);
    if (sel) { this.prevName.textContent = sel.title; this.prevName.style.color = tint(sel.look); this.fillSay(sel); }
    // the numbers' switch, then a cancel's note or what every caster should know
    const note = this.cancelNote(t), b = mk('button', '', `${this.stats ? 'Hide' : 'Show'} numbers`);
    b.title = 'Shift + F1';
    b.addEventListener('click', () => this.toggleStats());
    this.foot.replaceChildren(b, mk('span', note ? 'warn' : '', note || (m.mode === 'spell' ? 'Your spells can hurt friends too.' : 'Queue runes to see what they do.')));
  }

  /** The title, and the queue with its keys, or what your hands hold. */
  private fillHead(m: HelpModel): void {
    const q = mk('div', 'q');
    if (m.mode === 'spell') m.queue.forEach((e, k) => { if (k) q.append('+'); q.append(mk('span', 'rune', img(e), rules.ELEMENTS[e].name)); });
    else q.append('You hold: ', mk('b', '', m.header));
    this.head.replaceChildren(mk('h2', '', m.mode === 'spell' ? 'What your runes do' : 'What your hands do', this.key('F1')), q);
  }

  /** One cast: how, its name, what it is paid with besides runes, and its sentence. */
  private row(r: HelpRow, k: number): HTMLElement {
    const hd = mk('div', 'hd', ...this.gesture(r.keys)), n = mk('span', 'n', r.title);
    n.style.color = tint(r.look);
    hd.append(n);
    if (r.hurts) hd.append(mk('span', 'tag hurts', 'Hurts you'));
    else if (r.costTag) hd.append(mk('span', r.costTag === 'Concentration' ? 'tag conc' : 'tag', r.costTag));
    const e = mk('div', r.idle ? 'row idle' : 'row', hd, mk('p', '', r.text));
    e.addEventListener('mouseenter', () => this.setHover(k));
    e.addEventListener('mousedown', () => { this.pinned = k; this.drawnKey = ''; });
    return e;
  }

  /** The rest about one row: what else to know, what each added element does, its cost, and with numbers on those and what one more rune would change. */
  private fillSay(r: HelpRow): void {
    const box = mk('div');
    if (r.more) box.append(mk('p', '', r.more));
    for (const a of r.adds) box.append(mk('p', 'add', img(a.el), mk('span', '', a.text)));
    if (r.cost) box.append(mk('p', r.costTag === 'Concentration' ? 'cost conc' : 'cost', r.cost));
    if (this.stats) {
      if (r.stats.length) box.append(mk('dl', '', ...r.stats.flatMap(([l, v]) => [mk('dt', '', l), mk('dd', '', v)])));
      if (r.scale) box.append(mk('p', 'more1', r.scale));
    }
    if (box.childNodes.length) this.say.replaceChildren(box); else this.say.replaceChildren();
  }

  private key(label: string): HTMLElement { return mk('span', 'kb', label); }

  /** The gesture as pictures: Shift, the mouse with its button lit, on yourself; Space; or the pad's buttons. */
  private gesture(k: KeyGlyph): HTMLElement[] {
    const pic = (html: string, says: string): HTMLElement => { const s = mk('span'); s.style.display = 'inline-flex'; s.innerHTML = html; s.title = says; return s; };
    const note = k.note === 'TAP' ? 'tap' : k.note === 'HOLD' ? 'hold' : '';
    if (this.padGlyphs) return [this.key(k.pad)];
    const out: HTMLElement[] = [];
    if (k.space) out.push(this.key('Space'));
    if (k.shift) out.push(this.key('Shift'));
    if (k.mouse) out.push(pic(mouse(k.mouse === 'L'), k.mouse === 'L' ? 'Left click' : 'Right click'));
    if (note) out.push(mk('small', '', note));
    if (k.note === 'ON YOU') out.push(mk('small', '', 'on'), pic(YOU, 'With the cursor on yourself'));
    return out;
  }

  /** The first-session hint under the "?" button, and the cancel toast over the rune bar (the first few a browser sees). */
  private notes(t: number): void {
    const hint = t < this.hintUntil && !this.isOpen, note = this.cancelNote(t), toast = t < this.toastUntil && !!note;
    const size = `${Math.max(TEXT_MIN, Math.min(TEXT_MAX, (innerHeight / 1080) * TEXT)).toFixed(1)}px`;
    const show = (e: HTMLElement, on: boolean): void => { const d = on ? '' : 'none'; if (e.style.display !== d) e.style.display = d; };
    show(this.hint, hint); show(this.toast, toast);
    if (hint) Object.assign(this.hint.style, { fontSize: size, right: '8px', top: `${TOP}px`, color: Math.floor(t * 2) % 2 ? '#ffdf9a' : '#ffffff' });
    if (toast) {
      const bar = this.view.hud.barRect();
      if (this.toast.textContent !== note) this.toast.textContent = note;
      Object.assign(this.toast.style, { fontSize: size, left: `${Math.round(bar.x + bar.w / 2)}px`, top: `${Math.round(bar.y - 6)}px`, transform: 'translate(-50%, -100%)' });
    }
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
    this.root.remove(); this.hint.remove(); this.toast.remove(); this.btn.remove();
  }
}

let styled = false;
function injectStyle(): void {
  if (styled) return;
  styled = true;
  document.head.append(mk('style', '', CSS));
}

/**
 * The Esc menu: Resume, Scenarios, Multiplayer, Controls and Settings, drawn like the rune HUD
 * (art pixels in a small canvas, the 3x5 font, shown at the HUD's integer scale).
 *
 * Esc clears the queue if it holds runes, and otherwise opens the menu; Esc in the menu closes it
 * (menu-nav.ts escAction). Start (Options) on any gamepad opens and closes it too. In the menu:
 * arrows or WASD, Enter or Space, Backspace back; the mouse hovers and clicks; a pad moves with the
 * D-pad or left stick, A selects, B goes back. A scenario's checkpoints are folded away: right, or its + button, lists them. A section too tall for the panel scrolls: the wheel, or
 * moving the selection (up and down past the first or last item scrolls on).
 *
 * Offline the menu pauses the sim (main3d.ts asks `pausing`). Online the match keeps running and the
 * menu says so; your wizard stands still while it's open (the keyboard is let go on open).
 *
 * The Multiplayer section drives the same lobby as the Co-op panel (net/netplay.ts), through its
 * lobbyView() and its host / join / start / leave calls; nothing about the netcode lives here.
 */
import { GROUPS, checkpointsOf, isPlayable, scenarioById, type Scenario } from './scenarios';
import { loadSave } from './saves';
import { journeyWords, journeys, type Journey } from './journeys';
import type { PartyState } from '@wizard-sim/sim';
import { escAction, goesAhead, keyToNav, menuScenarioKey, navigate, padMenuKeys, type NavItem, type NavKey, type NavState } from './menu-nav';
import { readPad, type PadState } from './gamepad';
import type { LobbyView, NetPlay } from './net/netplay';
import * as X from './art/px';
import { inviteLink } from './invite';
import { RebindScreen } from './rebind-screen';
import { rules, type Element } from '@wizard-sim/rules';
import { KEY_ROWS, runeKeys } from './rune-keys';

/** What the menu needs from the game (main3d.ts fills it in). */
export interface MenuHost {
  /** Runes in the local player's queue (Esc clears those first). */
  queued(): number;
  /** Whether the local player's wizard has this rune (the rebind screen dims the rest). */
  hasRune(el: Element): boolean;
  net: NetPlay | null;
  scenario(): Scenario;
  /** Whether leaving now throws away a journey that nothing has saved. */
  losing(): boolean;
  /** Go to scenario `s`, from its checkpoint `checkpoint` when named. */
  switchScenario(s: Scenario, checkpoint?: string, party?: PartyState): void;
  /** Go on with a journey that was kept. */
  resume(j: Journey): void;
  /** Everything that is kept in this browser, to a file and from one (save-file.ts), and what came of it. */
  saveFile?: { save(): void; load(): void; said(of: 'save' | 'load'): string };
  settings: Setting[];
  /** The menu opened or closed (let go of the keyboard; pads forget the presses made in it). */
  onToggle(open: boolean): void;
  /** A click for moving, choosing or changing something in the menu. */
  uiSound?(kind: 'move' | 'select' | 'adjust' | 'rebind-pick' | 'rebind-hover' | 'rebind-swap' | 'rebind-reset'): void;
  /** Open the F9 report box (report.ts); absent headless. */
  report?(): void;
}

export interface Setting { label: string; blurb: string; value(): string; adjust(by: -1 | 1): void }

const SECTIONS = ['Resume', 'Scenarios', 'Multiplayer', 'Controls', 'Settings'] as const;
type Section = typeof SECTIONS[number];

const clean = X.fontText;
/** On a scenario's row after the first press, when a journey would be lost. */
const SURE = 'ENDS THIS JOURNEY - AGAIN TO GO';

const COL = {
  edge: '#0a0810', fill: '#1a1726', line: '#3c3552', sel: '#2a2440', text: '#cfc9e6', bright: '#ffffff', sub: '#8a8498',
  dim: '#6a6484', off: '#4a4560', gold: '#ffd860', warn: '#e6c36a', bad: '#ff6a6a', good: '#8ee070',
} as const;

/** The key reference (docs/current-state/controls.md; gamepad.ts). Header rows have no key. */
const CONTROLS: [string, string][] = [
  ['', 'Runes'],
  ['', ''], ['', ''], // the two rune rows, from the key map (runeRows)
  ['Esc', 'Clear the queue (empty: this menu)'],
  ['', 'Casting (runes queued)'],
  ['Hold LMB', 'Walk toward the cursor'],
  ['RMB', 'Force (hold to channel or charge)'],
  ['Shift+LMB', 'Place (drag to draw; on you: Shield ring, orbitals)'],
  ['Space', 'Self'],
  ['Shift+Space', 'With a Sigil, hold 2 s: weather over the fight'],
  ['Shift+RMB', 'Burst (hold to see it; on you: the ring), Weapon'],
  ['', 'Your hands (nothing queued)'],
  ['RMB', 'Strike; hold for the Heavy'],
  ['Shift+LMB', 'Special (some are held)'],
  ['Shift+RMB', 'Retreat (or a hop)'],
  ['Space', 'Defend: hold to block, tap to parry'],
  ['', 'Gamepad'],
  ['Sticks', 'Left walk, right aim'],
  ['A B X Y', 'Water Life Shield Cold'],
  ['LB + A B X Y', 'Lightning Arcane Sigil Fire'],
  ['LB+RB, D-down', 'Earth'],
  ['RT / LT / RB', 'Force / Place / Self'],
  ['LB + RT', 'Weapon'],
  ['LB + LT', 'With a Sigil, hold 2 s: weather'],
  ['Back / Start', 'Clear / this menu'],
  ['D-up, D-left/right', 'What your runes do; pick the preview'],
  ['', 'Other'],
  ['1', 'Practice ground (on the roads: only from this menu)'],
  ['M', 'Map (click to go there, offline)'],
  ['F1', 'What your runes do (Shift+F1: numbers)'],
  ['F2 F3 F4', 'Tuning, tools, stats panels'],
  ['F6', 'Ruler: distances in u'],
  ['F7', 'Frame profiler (where the time goes)'],
  ['F8', 'Heat map (what on the screen is slow to draw)'],
  ['1 to 5', 'On the roads: use a flask, salts, chalk or bottle (point and press to change its key)'],
  ['F9', 'Report a problem'],
  ...(import.meta.env.DEV ? [['F10', 'Game master, on a trip (dev server)']] satisfies [string, string][] : []),
  ['F10', 'Grey walk: next walk on the route line (Shift: hide)'],
  ['Hold Alt', 'Inspect what is under the cursor'],
];

/** The Controls rows for the runes, from the key map: each row's keys, and the runes on them in that order. */
function runeRows(): [string, string][] {
  const nm = (k: string): string => { const e = runeKeys.elementAt(k); const n = e ? rules.ELEMENTS[e].name : ''; return n.charAt(0).toUpperCase() + n.slice(1); };
  return KEY_ROWS.map((row, i) => {
    const used = row.filter((k) => runeKeys.elementAt(k));
    return [used.join(' '), used.map(nm).join(' ') + (i === 0 ? ' (change them: Rebind runes)' : '')];
  });
}

interface Item extends NavItem {
  label: string;
  /** Right-aligned tag (HERE, COMING SOON, a setting's value). */
  tag?: string;
  tagCol?: string;
  blurb?: string;
  act?: () => void;
  adjust?: (by: -1 | 1) => void;
  /** Its button for the parts under it (right, left, or a click), drawn at the right edge. */
  fold?: { label: string; act: () => void };
  /** The room-code field: letters typed go into it. */
  field?: boolean;
}
/** A section's content: lines of text and items, top to bottom. */
type Block = { text: string; col: string; k?: number } | { item: Item };

const LETTERS = /^[A-Z2-9]$/;

export class EscMenu {
  open = false;
  private nav: NavState = { section: 0, focus: 'tabs', item: 0 };
  private cvs: HTMLCanvasElement;
  private cx: X.Ctx;
  private k = 2;
  private W = 0;
  private H = 0;
  private dirty = true;
  /** When there was last a rune in the queue (ms), and the row that has been pressed once and would end a journey. */
  private queuedAt = -Infinity;
  /** Esc has let go of the queue that is there: the next one opens the menu at once. */
  private cleared = false;
  private asked: string | undefined;
  private lastDraw = 0;
  /** How far the open section is scrolled, in art pixels, and the section it belongs to. */
  private scroll = 0;
  private scrolled = -1;
  /** The selection moved by key or pad: the next draw brings it into view (the mouse never moves the list). */
  private follow = false;
  private code = '';
  private copiedAt = -Infinity;
  private pads: (PadState | null)[] = [null, null, null, null];
  /** Hit boxes from the last draw, in art pixels. */
  private hits: { x: number; y: number; w: number; h: number; tab?: number; item?: number; fold?: boolean }[] = [];
  private panel = { x: 0, y: 0, w: 0, h: 0 };
  private items: Item[] = [];
  /** The scenarios whose checkpoints are listed (they start folded away). */
  private unfolded = new Set<string>();
  /** The paused screen for swapping runes between keys (rebind-screen.ts), opened from Controls. */
  private rebind: RebindScreen;

  constructor(private host: MenuHost, private readPads: (i: number) => PadState | null = readPad) {
    this.rebind = new RebindScreen((k) => host.uiSound?.(k));
    const c = document.createElement('canvas');
    c.id = 'esc-menu';
    c.style.cssText = 'position:fixed;left:0;top:0;z-index:30;display:none;image-rendering:pixelated;cursor:default;';
    document.body.appendChild(c);
    this.cvs = c;
    this.cx = c.getContext('2d') as X.Ctx;
    // Capture phase on window: the menu sees keys before the game (input.ts) and the panels do.
    addEventListener('keydown', (e) => this.onKey(e), true);
    c.addEventListener('pointermove', (e) => this.onPointer(e, false));
    c.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.onPointer(e, true); });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    addEventListener('resize', () => { this.dirty = true; });
  }

  /** Offline the sim stands still while the menu is open; online it can't. */
  get pausing(): boolean { return this.open && !this.online; }
  private get online(): boolean { return this.host.net?.state === 'playing' || !!this.host.net?.waiting; }

  show(section?: Section): void {
    if (section) { this.nav.section = SECTIONS.indexOf(section); this.nav.focus = 'tabs'; }
    if (this.open) { this.dirty = true; return; }
    this.open = true;
    this.scroll = 0;
    if (!section) { this.nav = { section: 0, focus: 'tabs', item: 0 }; }
    this.cvs.style.display = 'block';
    this.dirty = true;
    this.host.onToggle(true);
  }

  hide(): void {
    if (!this.open) return;
    this.open = false; this.asked = undefined;
    this.rebind.dismiss();
    this.cvs.style.display = 'none';
    this.host.onToggle(false);
  }

  /** What stands at the right of a row that leads away: `tag`, or that it ends the journey once it was pressed. */
  private asks(pick: string, tag = ''): { tag: string; tagCol: string } { return this.asked === pick ? { tag: SURE, tagCol: COL.bad } : { tag, tagCol: COL.dim }; }
  /** Off to another scenario; where that throws a journey away, the first press only says so on the row. */
  private leave(pick: string, go: () => void, shut = true): void {
    if (goesAhead(this.host.losing(), pick, this.asked)) { this.asked = undefined; go(); if (shut) this.hide(); return; }
    this.asked = pick; this.dirty = true;
  }

  toggle(): void { if (this.open) this.hide(); else this.show(); }

  /** Every frame: gamepads, and a redraw when something changed (and a few times a second for the lobby). */
  frame(now: number): void {
    if (!this.host.queued()) this.cleared = false; else if (!this.cleared) this.queuedAt = performance.now();
    for (let i = 0; i < 4; i++) {
      const cur = this.readPads(i);
      if (!cur) { this.pads[i] = null; continue; }
      const keys = padMenuKeys(this.pads[i], cur);
      this.pads[i] = cur;
      for (const key of keys) {
        if (key === 'menu') this.toggle();
        else if (this.open && !this.rebind.isOpen) this.press(key); // the rebind screen is mouse-driven: a pad press mustn't reach the menu behind it
      }
    }
    if (!this.open || this.rebind.isOpen) return;
    if (this.dirty || now - this.lastDraw > 250) { this.draw(now); this.lastDraw = now; this.dirty = false; }
  }

  // ---- input ----

  private onKey(e: KeyboardEvent): void {
    const stop = () => { e.stopImmediatePropagation(); e.preventDefault(); };
    if (this.open && this.rebind.isOpen) { // the rebind screen keeps every key but the browser's; Esc lets go of a held rune, then goes back
      if (/^F(5|11|12)$/.test(e.code) || e.ctrlKey || e.metaKey) { e.stopImmediatePropagation(); return; }
      stop();
      if (e.code === 'Escape' && !e.repeat && !this.rebind.cancel()) this.rebind.close();
      return;
    }
    if (!this.open && e.target instanceof HTMLTextAreaElement) return; // somebody is writing: its panel knows what Esc does
    if (e.code === 'Escape') {
      if (e.repeat) { if (this.open) stop(); return; }
      const a = escAction(this.open, this.host.queued(), performance.now() - this.queuedAt);
      if (a === 'clear') { this.cleared = true; this.queuedAt = -Infinity; return; } // the game's own Esc (input.ts): refund the queue
      stop();
      if (a === 'open') this.show(); else this.hide();
      return;
    }
    if (!this.open) return;
    // The browser keeps its own keys (reload, full screen, dev tools); the game gets none while the menu is open.
    if (/^F(5|11|12)$/.test(e.code) || e.ctrlKey || e.metaKey) { e.stopImmediatePropagation(); return; }
    stop();
    const it = this.focused();
    if (it?.field) {
      const ch = e.key.length === 1 ? e.key.toUpperCase() : '';
      if (LETTERS.test(ch) && this.code.length < 4) { this.code += ch; this.dirty = true; return; }
      if (e.code === 'Backspace' && this.code) { this.code = this.code.slice(0, -1); this.dirty = true; return; }
      if (e.code === 'Enter' || e.code === 'NumpadEnter') { it.act?.(); this.dirty = true; return; }
      if (/^Key[A-Z]$/.test(e.code) || /^Digit/.test(e.code) || e.code === 'Space') return; // typing, not moving
    }
    // the number keys go where they say in the Scenarios list, as they do in the game
    const sc = menuScenarioKey(e.code, !!it?.field, this.online);
    if (sc && !e.repeat) { this.leave(sc.id, () => this.host.switchScenario(sc)); return; }
    const key = keyToNav(e.code);
    if (key && !(e.repeat && key === 'select')) this.press(key); // (held down, it would answer its own question)
  }

  private focused(): Item | undefined { return this.nav.focus === 'items' ? this.items[this.nav.item] : undefined; }

  private press(key: NavKey): void {
    this.items = this.itemsOf(SECTIONS[this.nav.section]);
    const at = this.nav.focus === 'items' ? this.nav.item : -1;
    const r = navigate(this.nav, key, SECTIONS.length, this.items);
    // nothing further to select that way: scroll on, to the text past the first or last item
    if (at >= 0 && this.nav.item === at && (key === 'up' || key === 'down')) this.scroll += key === 'up' ? -24 : 24;
    else if (at !== (this.nav.focus === 'items' ? this.nav.item : -1)) this.follow = true;
    if (r.kind === 'close') this.hide();
    else if (r.kind === 'tab') { if (SECTIONS[this.nav.section] === 'Resume') this.hide(); }
    else if (r.kind === 'activate') this.items[r.item]?.act?.();
    else if (r.kind === 'adjust') this.items[r.item]?.adjust?.(r.by);
    else if (r.kind === 'fold') this.items[r.item]?.fold?.act();
    if (r.kind !== 'close') this.host.uiSound?.(r.kind === 'activate' ? 'select' : r.kind === 'adjust' || r.kind === 'fold' ? 'adjust' : 'move');
    this.dirty = true;
  }

  private onPointer(e: PointerEvent, click: boolean): void {
    const x = e.clientX / this.k, y = e.clientY / this.k;
    const hit = this.hits.find((h) => x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h);
    const p = this.panel;
    if (click && !hit && (x < p.x || x >= p.x + p.w || y < p.y || y >= p.y + p.h)) { this.hide(); return; } // a click beside the panel
    if (!hit) return;
    if (hit.tab !== undefined) {
      if (click) {
        this.nav.section = hit.tab; this.nav.focus = 'tabs'; this.dirty = true;
        if (SECTIONS[hit.tab] === 'Resume') this.hide();
      }
      return;
    }
    if (hit.item !== undefined) {
      const it = this.items[hit.item];
      if (!it?.enabled) return;
      if (this.nav.focus !== 'items' || this.nav.item !== hit.item) { this.nav.focus = 'items'; this.nav.item = hit.item; this.dirty = true; }
      if (click) { if (hit.fold) it.fold?.act(); else if (it.adjust) it.adjust(e.button === 2 ? -1 : 1); else it.act?.(); this.dirty = true; }
    }
  }

  private onWheel(e: WheelEvent): void {
    if (e.ctrlKey || e.metaKey) return; // zoom stays the browser's, as Ctrl keys do
    e.preventDefault();
    e.stopPropagation();
    // deltaMode 0 is screen pixels, 1 lines, 2 pages
    this.scroll += e.deltaMode === 0 ? e.deltaY / this.k : e.deltaY * (e.deltaMode === 1 ? 12 : 150);
    this.dirty = true;
  }

  // ---- content ----

  private itemsOf(section: Section): Item[] {
    return this.blocks(section).flatMap((b) => ('item' in b ? [b.item] : []));
  }

  private blocks(section: Section): Block[] {
    const net = this.host.net;
    if (section === 'Resume') {
      return [
        { text: this.online ? 'The game keeps running online.' : 'Paused.', col: this.online ? COL.warn : COL.gold, k: 2 },
        { text: this.online ? 'Your wizard stands still while this menu is open.' : 'Nothing moves until you come back.', col: COL.sub },
        { text: '', col: COL.sub },
        { text: 'Esc, Start or Enter on Resume to go back.', col: COL.dim },
        ...(this.host.report ? [
          { text: '', col: COL.sub },
          { item: { label: 'Report a problem  (F9)', blurb: 'Write a line about what you saw. It goes with a recording of the match, so we can play it again.', enabled: true, act: () => this.host.report!() } },
        ] : []),
      ];
    }
    if (section === 'Scenarios') {
      const v = net?.lobbyView();
      const here = this.host.scenario();
      const out: Block[] = [];
      if (v?.state === 'playing') out.push({ text: v.isHost ? 'Online: everyone follows you to the scenario you pick.' : 'Online: only the host picks the scenario.', col: COL.warn });
      if (v?.state === 'joining') out.push({ text: 'The host picks the scenario.', col: COL.warn });
      const blocked = v?.state === 'joining' || (v?.state === 'playing' && !v.isHost);
      // Continue: the campaign save, where you last were (saves.ts)
      const save = loadSave(), saved = save ? scenarioById(save.scenario) : undefined;
      if (save && saved && isPlayable(saved)) {
        const cp = checkpointsOf(saved).find((c) => c.id === save.checkpoint);
        out.push({
          item: {
            label: 'Continue', blurb: `${saved.name}: ${cp?.name ?? 'from the start'}.`, enabled: !blocked, tag: this.asked === 'continue' ? SURE : blocked ? 'HOST ONLY' : '', tagCol: this.asked === 'continue' ? COL.bad : COL.dim,
            act: () => this.leave('continue', () => this.host.switchScenario(saved, save.checkpoint, save.party ?? undefined)),
          },
        });
      }
      // the journeys through the wilds, the newest first; a friend who can't get the land any more gets it from the host (land-share.ts)
      for (const j of journeys()) {
        const { name, blurb } = journeyWords(j), id = `journey-${j.id}`, off = blocked;
        out.push({
          item: {
            label: `Continue: ${name}`, blurb, enabled: !off, tag: this.asked === id ? SURE : off ? 'HOST ONLY' : '', tagCol: this.asked === id ? COL.bad : COL.dim,
            act: () => this.leave(id, () => this.host.resume(j)),
          },
        });
      }
      for (const { title, scenarios } of GROUPS) {
        out.push({ text: title.toUpperCase(), col: COL.gold });
        for (const s of scenarios) {
          const ready = isPlayable(s), current = ready && s.id === here.id;
          // the chapter jump: start a chapter part-way (its first checkpoint is its beginning, the scenario's own row)
          const parts = checkpointsOf(s).slice(1), open = this.unfolded.has(s.id);
          out.push({
            item: {
              label: s.name + (s.key && ready ? `  (${s.key})` : ''), blurb: s.blurb, enabled: ready && !blocked,
              tag: !ready ? 'COMING SOON' : this.asked === s.id ? SURE : current ? 'HERE - RESTART' : blocked ? 'HOST ONLY' : '',
              tagCol: !ready ? COL.off : this.asked === s.id ? COL.bad : current ? COL.good : COL.dim,
              act: () => this.leave(s.id, () => this.host.switchScenario(s)),
              ...(parts.length ? { unfolded: open, fold: { label: `${open ? '-' : '+'} ${parts.length} starts`, act: () => { if (open) this.unfolded.delete(s.id); else this.unfolded.add(s.id); } } } : {}),
            },
          });
          for (const c of open ? parts : []) {
            out.push({
              item: {
                label: `   > ${c.name}`, enabled: ready && !blocked, tag: this.asked === `${s.id}/${c.id}` ? SURE : blocked ? 'HOST ONLY' : '', tagCol: this.asked === `${s.id}/${c.id}` ? COL.bad : COL.dim,
                act: () => this.leave(`${s.id}/${c.id}`, () => this.host.switchScenario(s, c.id)),
              },
            });
          }
        }
      }
      return out;
    }
    if (section === 'Multiplayer') return net ? this.lobbyBlocks(net, net.lobbyView()) : [{ text: 'Online play is not available on this page.', col: COL.sub }];
    if (section === 'Controls') {
      return [{ item: { label: 'Rebind runes', blurb: 'Drag a rune onto another key to swap them, or onto the empty key. Kept in this browser.', tag: runeKeys.isDefault() ? 'DEFAULT' : 'CHANGED', tagCol: runeKeys.isDefault() ? COL.dim : COL.gold, enabled: true, act: () => this.openRebind() } }];
    }
    // Settings
    const file = this.host.saveFile;
    return [...this.settingRows(), ...(file ? [
      { item: { label: 'Save to a file', blurb: file.said('save') || 'Your items, your journeys and your place in the opening, to keep or to take to another computer.', enabled: true, act: () => file.save() } },
      { item: { label: 'Load from a file', blurb: file.said('load') || 'Adds what is in it to what you have. Nothing is taken away.', enabled: true, act: () => file.load() } },
    ] : [])];
  }
  private settingRows(): Block[] {
    return this.host.settings.map((s) => ({ item: { label: s.label, blurb: s.blurb, tag: `< ${s.value()} >`, tagCol: COL.gold, enabled: true, adjustable: true, adjust: (by) => s.adjust(by), act: () => s.adjust(1) } }));
  }

  /** Opens the rebind screen straight from play (the HUD's rune keyboard); closing it goes back to the game, not the menu. */
  rebindRunes(): void {
    if (this.open) return;
    this.show('Controls');
    this.rebind.open(() => this.hide(), this.host.hasRune);
    this.cvs.style.display = 'none';
  }

  /** Swaps the menu for the rebind screen; closing it brings the menu back on Controls. */
  private openRebind(): void {
    this.cvs.style.display = 'none';
    this.rebind.open(() => { this.cvs.style.display = 'block'; this.dirty = true; }, this.host.hasRune);
  }

  private lobbyBlocks(net: NetPlay, v: LobbyView): Block[] {
    const out: Block[] = [];
    const say = (text: string, col: string = COL.sub, k?: number) => out.push({ text, col, k });
    const item = (it: Omit<Item, 'enabled'> & { enabled?: boolean }) => out.push({ item: { enabled: true, ...it } });
    const seats = () => { if (v.seats.length) say(v.seats.map((s) => `${s.name || `P${s.seat + 1}`}: ${s.status === 'you' ? 'YOU' : s.status === 'here' ? 'HERE' : s.status === 'quiet' ? 'NOT RESPONDING' : 'GONE'}`).join('   '), COL.text); };
    const code = () => {
      if (!v.code) return;
      say('Room code', COL.dim); say(v.code, COL.gold, 3);
      item({ label: 'Copy invite link', tag: performance.now() - this.copiedAt < 1500 ? 'COPIED' : '', tagCol: COL.good, act: () => { void navigator.clipboard?.writeText(inviteLink(v.code)).then(() => { this.copiedAt = performance.now(); }, () => {}); } });
      if (v.waiting.length) say(`${v.waiting.join(', ')} ${v.waiting.length > 1 ? 'are' : 'is'} waiting to come in. ${v.isHost ? 'Pick a scenario (or restart this one) to bring them.' : 'The host brings them in by picking a scenario.'}`, COL.warn);
    };
    const matches = () => {
      for (const m of v.matches) item({ label: `${m.rejoin ? 'Rejoin' : 'Join'} ${m.name}`, ...this.asks(`match/${m.match}`, `${m.players}/4 ${m.room}`), act: () => this.leave(`match/${m.match}`, () => net.join(m.match), false) });
    };
    if (v.state === 'off' && v.kind === 'webrtc') {
      say('Up to four wizards, each in their own browser.');
      item({ label: 'Open a room', blurb: 'Goes to the lobby, with a link to send your friends.', ...this.asks('room'), act: () => this.leave('room', () => location.assign('./?join=new'), false) });
      item({ label: `Join by code: ${(this.code + '____').slice(0, 4)}`, blurb: 'Type the code, then Enter.', field: true, ...this.asks('code'), act: () => { if (this.code.length === 4) this.leave('code', () => location.assign(`./?join=${this.code}`), false); } });
    } else if (v.state === 'off') {
      say(v.kind === 'room' ? 'Play with everyone who has this page open.' : 'Play with other tabs on this machine.');
      item({ label: 'Host a match', blurb: 'Others see it in their list and join.', act: () => net.host() });
      matches();
      if (!v.matches.length) say('No open matches yet.', COL.dim);
    } else if (v.state === 'hosting') {
      code();
      say(`Hosting - ${v.seats.length}/4 joined`, COL.text);
      seats();
      item({ label: 'Start the match', blurb: 'Everyone who joined starts in the scenario you picked.', act: () => net.start() });
      item({ label: 'Cancel', act: () => net.leave() });
    } else if (v.state === 'joining') {
      say(v.rejoining ? 'Rejoining - waiting for the match.' : `Joined - waiting for the host to start (${v.seats.length} in).`, COL.text);
      item({ label: v.rejoining ? 'Cancel' : 'Leave', act: () => net.leave() });
    } else {
      code();
      say(`Online - seat ${v.seat + 1}${v.isHost ? ' (host)' : ''} - round trip ${v.rtt ? v.rtt + ' ms' : '...'}`, COL.text);
      seats();
      item({ label: 'Leave the match', blurb: v.code ? 'Back to the start page. The link brings you back to your seat.' : 'Back to playing alone. You can rejoin your seat from the lobby.', act: () => net.leave() });
    }
    if (v.message) say(v.message, COL.warn);
    return out;
  }

  // ---- drawing ----

  private draw(now: number): void {
    // The HUD's automatic scale (about 270 art px of height), whatever the scene is forced to, and narrow enough to fit.
    const sw = innerWidth, sh = innerHeight;
    let k = Math.max(1, Math.floor(sh / 270));
    while (k > 1 && sw / k < 330) k--;
    const W = Math.ceil(sw / k), H = Math.ceil(sh / k);
    if (W !== this.W || H !== this.H || k !== this.k) {
      this.W = W; this.H = H; this.k = k;
      this.cvs.width = W; this.cvs.height = H;
      this.cvs.style.width = `${W * k}px`; this.cvs.style.height = `${H * k}px`;
      this.cx.imageSmoothingEnabled = false;
    }
    const c = this.cx;
    c._fs = null;
    c.clearRect(0, 0, W, H);
    X.rect(c, 0, 0, W, H, 'rgba(8,6,14,0.62)');
    this.hits = [];
    const section = SECTIONS[this.nav.section];
    const blocks = this.blocks(section);
    this.items = blocks.flatMap((b) => ('item' in b ? [b.item] : []));
    if (this.nav.focus === 'items' && !this.items[this.nav.item]?.enabled) this.nav.focus = 'tabs';

    const pw = Math.min(W - 8, 420), ph = Math.min(H - 8, 268);
    const px0 = Math.floor((W - pw) / 2), py0 = Math.floor((H - ph) / 2);
    this.panel = { x: px0, y: py0, w: pw, h: ph };
    X.rect(c, px0 - 1, py0 - 1, pw + 2, ph + 2, COL.edge);
    X.rect(c, px0, py0, pw, ph, COL.fill);
    X.rect(c, px0, py0 + 19, pw, 1, COL.line);
    // header: the name, and whether the world stands still
    X.text(c, 'WIZARD SIM', px0 + 6, py0 + 5, COL.gold, COL.edge, 2);
    const status = this.online ? 'ONLINE - THE GAME KEEPS RUNNING' : 'PAUSED';
    const sw2 = clean(status).length * 4 - 1;
    X.text(c, clean(status), px0 + pw - 6 - sw2, py0 + 8, this.online ? COL.warn : COL.sub);

    // the tabs
    const tw = 76, tx = px0 + 4, ty0 = py0 + 25;
    SECTIONS.forEach((name, i) => {
      const y = ty0 + i * 15, on = i === this.nav.section;
      if (on) X.rect(c, tx, y, tw, 13, this.nav.focus === 'tabs' ? COL.sel : '#221d33');
      if (on && this.nav.focus === 'tabs') X.rect(c, tx, y, 2, 13, COL.gold);
      X.text(c, clean(name), tx + 6, y + 4, on ? COL.bright : COL.text);
      this.hits.push({ x: tx, y, w: tw, h: 13, tab: i });
    });
    X.rect(c, tx + tw + 4, py0 + 23, 1, ph - 23 - 14, COL.line);

    // the open section, shifted up by the scroll
    const cx0 = tx + tw + 10, cw = px0 + pw - 6 - cx0, cy0 = py0 + 25, cyMax = py0 + ph - 15;
    if (this.scrolled !== this.nav.section) { this.scrolled = this.nav.section; this.scroll = 0; }
    const shift = Math.round(this.scroll), top = cy0 - shift;
    let end = top, focused: { y0: number; y1: number } | null = null;
    c.save();
    c.beginPath(); c.rect(cx0 - 2, cy0 - 2, cw + 4, cyMax - cy0 + 2); c.clip();
    {
      let y = top, n = 0, heading: number | null = null;
      const chars = Math.max(8, Math.floor(cw / 4));
      for (const b of blocks) {
        if ('text' in b) {
          heading ??= y;
          const kk = b.k ?? 1;
          for (const line of wrap(b.text, Math.floor(chars / kk))) { X.text(c, line, cx0, y, b.col, kk > 1 ? COL.edge : undefined, kk); y += 6 * kk + 2; }
          if (!b.text) y += 6;
          end = y;
          continue;
        }
        const it = b.item, idx = n++;
        const focus = this.nav.focus === 'items' && this.nav.item === idx;
        const blurb = it.blurb ? wrap(it.blurb, chars - 2) : [];
        const h = 11 + blurb.length * 7 + (blurb.length ? 2 : 0);
        // a selected item brings the heading over it into view with it
        if (focus) focused = { y0: (idx === 0 ? top : heading ?? y) - cy0 + shift, y1: y + h - cy0 + shift };
        heading = null;
        if (focus) { X.rect(c, cx0 - 2, y, cw + 4, h, COL.sel); X.rect(c, cx0 - 2, y, 2, h, COL.gold); }
        const caret = it.field && focus && Math.floor(now / 400) % 2 === 0;
        let label = clean(it.label);
        if (it.field && caret) label = label.replace(/_/, '#');
        X.text(c, label, cx0 + 3, y + 3, !it.enabled ? COL.off : focus ? COL.bright : COL.text);
        const foldW = it.fold ? clean(it.fold.label).length * 4 + 5 : 0, foldX = cx0 + cw + 1 - foldW;
        if (it.fold) { X.rect(c, foldX, y + 1, foldW, 9, COL.line); X.text(c, clean(it.fold.label), foldX + 3, y + 3, it.enabled ? COL.gold : COL.off); }
        if (it.tag) { const tg = clean(it.tag); X.text(c, tg, cx0 + cw - (tg.length * 4 - 1) - 1 - (foldW && foldW + 4), y + 3, it.tagCol ?? COL.dim); }
        blurb.forEach((line, j) => X.text(c, line, cx0 + 7, y + 11 + j * 7, it.enabled ? COL.sub : COL.off));
        // only the part in view can be pointed at
        const hy = Math.max(y, cy0 - 2), hh = Math.min(y + h, cyMax) - hy;
        if (it.fold && hh >= 4) this.hits.push({ x: foldX - 2, y: hy, w: foldW + 4, h: Math.min(hh, y + 12 - hy), item: idx, fold: true }); // (before its row: the first hit counts)
        if (hh >= 4) this.hits.push({ x: cx0 - 2, y: hy, w: cw + 4, h: hh, item: idx });
        end = y + h;
        y += h + 3;
      }
      if (section === 'Controls') end = this.drawControls(c, cx0, y + 3, cw);
    }
    c.restore();

    // keep the scroll inside the content; if that or the selection moves it, draw again from there
    const view = cyMax - cy0, total = end - top, max = Math.max(0, total - view);
    let want = this.scroll;
    if (this.follow && focused) want = Math.max(focused.y1 - view, Math.min(want, focused.y0));
    this.follow = false;
    this.scroll = Math.max(0, Math.min(max, want));
    if (Math.round(this.scroll) !== shift) { this.draw(now); return; }
    if (max > 0) {
      const thumb = Math.max(8, Math.round(view * view / total));
      X.rect(c, px0 + pw - 3, cy0, 2, view, '#221d33');
      X.rect(c, px0 + pw - 3, cy0 + Math.round((view - thumb) * shift / max), 2, thumb, COL.sub);
    }

    // the footer: how to move
    X.rect(c, px0, py0 + ph - 12, pw, 1, COL.line);
    const hint = W < 330 ? 'ARROWS MOVE - ENTER SELECT - ESC CLOSE' : section === 'Scenarios' ? 'ARROWS / WASD MOVE - ENTER SELECT - RIGHT / LEFT: SHOW / HIDE STARTS - ESC CLOSE - PAD: D-PAD, A, B' : 'ARROWS / WASD MOVE - ENTER SELECT - BACKSPACE BACK - ESC CLOSE - PAD: D-PAD, A, B, START';
    X.text(c, clean(hint), px0 + 6, py0 + ph - 8, COL.dim);
  }

  /** Draws the key reference from `y0` down; returns where it ends. */
  private drawControls(c: X.Ctx, x0: number, y0: number, cw: number): number {
    // two columns of groups when there's room, else one
    const twoCols = cw >= 300;
    const colW = twoCols ? Math.floor((cw - 8) / 2) : cw;
    const keyW = 56;
    let x = x0, y = y0, end = y0;
    const groups: [string, string][][] = [];
    const rr = runeRows(); let ri = 0;
    for (const row0 of CONTROLS) {
      const row = row0[0] === '' && row0[1] === '' ? rr[ri++] : row0;
      if (!row[0]) groups.push([row]); else groups[groups.length - 1].push(row);
    }
    const half = twoCols ? 3 : groups.length;
    groups.forEach((g, gi) => {
      if (twoCols && gi === half) { x = x0 + colW + 8; y = y0; }
      for (const [key, what] of g) {
        if (!key) { X.text(c, clean(what), x, y, COL.gold); y += 9; continue; }
        X.text(c, clean(key), x, y, COL.text);
        const lines = wrap(what, Math.floor((colW - keyW) / 4));
        lines.forEach((l, j) => X.text(c, l, x + keyW, y + j * 7, COL.sub));
        y += 7 * lines.length + 1;
      }
      end = Math.max(end, y);
      y += 4;
    });
    return end;
  }
}

/** Word-wraps upper-cased text to lines of at most `n` characters. */
export function wrap(text: string, n: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of clean(text).split(' ')) {
    if (!word) continue;
    if (line && line.length + 1 + word.length > n) { out.push(line); line = ''; }
    line = line ? line + ' ' + word : word.length > n ? word.slice(0, n) : word;
  }
  if (line) out.push(line);
  return out.length || !text ? out : [''];
}

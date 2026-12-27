/**
 * Stand-ins for the dev panels, so the panels' code stays out of the entry chunk and loads on first use: Tune (F2),
 * Tools (F3), Stats (F4), Profile (F7), the report box (F8) and Inspect (hold Alt). Each stand-in owns what has to
 * work from boot (the button and key, the Stats meters' count, the report box's key capture, Alt and the pointer)
 * and answers the loop with the defaults (not paused, time 1x, no cheats) until its panel has loaded; after that it
 * passes everything to the panel.
 * why: code/2026-12-10-lazy-dev-panels
 */
import { KIND, applyCheat, cheatInput, tuningHash, type Cheat, type PlayerInput, type World } from '@wizard-sim/sim';
import type { ViewCamera } from './game-view';
import type { Inspect } from './inspect';
import { Meters } from './meters';
import { PanelButton } from './panel-bar';
import type { ProfileHost, ProfilePanel } from './profile-panel';
import { prof } from './profiler';
import type { PinsHost, PinsPanel } from './pins';
import type { ReportBox, ReportHost } from './report';
import type { SpikeLog } from './spike-log';
import type { StatsPanel } from './stats-panel';
import type { ToolsPanel } from './tools-panel';
import { TuneContext } from './tune-context';
import type { TunePanel } from './tune-panel';

/** What main3d.ts knows about the running game: label / value rows, the last load's full timing as text (Copy last load), and the flags ("tuned", "paused", "net ..."). */
export interface StatsInfo { rows: [string, string][]; flags: string; load?: () => string; spikes?: SpikeLog; spikeText?: () => string }

/** A module loaded once, on first use; a failed load (the network) is tried again on the next use. */
class Lazy<T> {
  real: T | null = null;
  private loading: Promise<T> | null = null;
  constructor(private make: () => Promise<T>) {}
  load(): Promise<T> {
    this.loading ??= this.make().then(
      (r) => { this.real = r; return r; },
      (err: unknown) => { this.loading = null; console.error('a dev panel failed to load', err); throw err; },
    );
    return this.loading;
  }
}

/** A debug panel's stand-in: its button and key, which load the panel on the first press and then are the panel's. */
abstract class PanelSlot<T extends { toggle(): void }> {
  protected readonly button: PanelButton;
  private lazy = new Lazy(() => this.make());

  constructor(side: 'left' | 'right', key: string, label: string, title: string, order: number) {
    this.button = new PanelButton(side, key, label, title, order);
    this.button.onToggle = () => this.toggle();
  }

  protected get real(): T | null { return this.lazy.real; }
  protected abstract make(): Promise<T>;

  /** Opens or closes the panel, loading it first if it hasn't been. */
  toggle(): void { this.lazy.load().then((p) => p.toggle(), () => { /* logged */ }); }
}

export class TuneSlot extends PanelSlot<TunePanel> {
  private gateNow: TunePanel['gate'] = null;
  /** What the player did lately, noted every step from boot, open or not. */
  private readonly context = new TuneContext();
  /** `onToggle`: it opened, shut or changed size (let go of the keys). */
  /** Is another screen (the Esc menu, the report, the map, the pins) open over the panel? Then keys and clicks are its. */
  above: () => boolean = () => false;
  constructor(private world: World, private seat: () => number, private onToggle: () => void, openNow: boolean) {
    super('right', 'F2', 'Tune', 'Tuning panel', 3);
    // While it covers the game, the game and the menu get no keys or clicks (typing in its fields still works); Esc or a
    // click beside it shuts it. The panels' own keys (F2 to F9) and the browser's go through.
    addEventListener('keydown', (e) => {
      if (!this.covering || this.above() || /^F\d+$/.test(e.code)) return;
      if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) this.real!.escape(); return; }
      const field = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
      if (e.key === '/' && !field) { e.preventDefault(); this.real!.focusSearch(); }
      if (!field) e.stopImmediatePropagation();
    }, true);
    addEventListener('pointerdown', (e) => {
      if (!this.covering || this.above() || !(e.target instanceof Element) || this.real!.rootEl!.contains(e.target)) return;
      if (e.target.closest('.dbg-bar, .report-notice')) return; // the panels' own buttons (Tune's shuts it on the click), and a report's notice
      e.preventDefault(); e.stopImmediatePropagation();
      this.toggle();
    }, true);
    if (openNow) this.toggle();
  }
  protected async make(): Promise<TunePanel> {
    const p = new (await import('./tune-panel')).TunePanel(this.button, { world: this.world, seat: this.seat, context: this.context, onToggle: this.onToggle });
    p.gate = this.gateNow;
    return p;
  }
  /** Open at full size, over the game: offline the sim stands still (main3d.ts). */
  get covering(): boolean { return !!this.real?.covering; }
  afterStep(): void { this.context.step(this.world, this.seat()); }
  frame(now: number): void { this.real?.frame(now); }
  /** Online play (netplay.ts): the tuning goes through the match (TunePanel.gate). */
  set gate(g: TunePanel['gate']) { this.gateNow = g; if (this.real) this.real.gate = g; }
  /** The match changed the tuning: show it. */
  refresh(): void { this.real?.refresh(); }
  /** For the Stats panel's flags. */
  flags(): string { return this.real ? this.real.flags() : tuningHash() !== 0 ? '  tuned' : ''; }
}

const LOG_LOOKS = 240;

export class ToolsSlot extends PanelSlot<ToolsPanel> {
  private cursor: { x: number; y: number } | null = null;
  private sections: [string, (body: HTMLElement) => void][] = [];
  private onlineNow: () => boolean = () => false;
  private names: (seat: number) => string = (seat) => `Player ${seat + 1}`;
  /** Steps for which the log still looks for a cheat from outside the panel: long enough for it to take its keyframe, and no longer, for each look is a hash of the world. */
  private byHand = 0;
  /** Online: the cheats waiting to go out, one to a tick's input. */
  private waiting: Cheat[] = [];
  constructor(private world: World, private camera: ViewCamera, canvas: HTMLElement, openNow: boolean) {
    super('right', 'F3', 'Tools', 'Debug tools', 2);
    canvas.addEventListener('pointermove', (e) => { this.cursor = { x: e.clientX, y: e.clientY }; });
    if (openNow) this.toggle();
  }
  protected async make(): Promise<ToolsPanel> {
    const p = new (await import('./tools-panel')).ToolsPanel(this.button, this.world, this.camera, () => this.cursor);
    p.online = this.onlineNow;
    p.send = (c) => { this.waiting.push(c); };
    p.nameOf = this.names;
    for (const [label, fill] of this.sections) p.addSection(label, fill);
    return p;
  }
  get paused(): boolean { return this.real?.paused ?? false; }
  get timeScale(): number { return this.real?.timeScale ?? 1; }
  /** A cheat has changed the world by hand since the page loaded. */
  get edited(): boolean { return this.byHand > 0 || (this.real?.devEdited ?? false); }
  /** A cheat from outside the panel (the game master's, gm/link.ts): in a match with this player's next input, else at once. */
  cheat(c: Cheat): void { if (this.onlineNow()) this.waiting.push(c); else { applyCheat(this.world, c); this.byHand = LOG_LOOKS; } }
  takeSteps(): number { return this.real?.takeSteps() ?? 0; }
  afterStep(): void {
    if (this.byHand) this.byHand--;
    if (!this.onlineNow()) this.dropWaiting();
    this.real?.afterStep();
  }
  flags(): string { return this.real?.flags() ?? ''; }
  /** Online play (netplay.ts): while this says so, a cheat goes out in this player's input (withCheat) and time can't be changed. */
  set online(f: () => boolean) { this.onlineNow = f; if (this.real) this.real.online = f; }
  /** What to call the player in a seat. */
  set nameOf(f: (seat: number) => string) { this.names = f; if (this.real) this.real.nameOf = f; }
  /** The match the waiting cheats were for is over, or has moved to another room. */
  dropWaiting(): void { this.waiting.length = 0; }
  /** Online: this player's next input, with the next waiting cheat in it. An input with an element press keeps it, and the cheat waits a tick. */
  withCheat(input: PlayerInput, seat: number): PlayerInput {
    if (!this.waiting.length || input.press0 || input.press1) return input;
    return cheatInput(this.world, seat, input, this.waiting.shift()!);
  }
  /** A section another part of the client fills (the Network test), placed after the tools. */
  addSection(label: string, fill: (body: HTMLElement) => void): void {
    if (this.real) this.real.addSection(label, fill);
    else this.sections.push([label, fill]);
  }
}

export class StatsSlot extends PanelSlot<StatsPanel> {
  /** Counted every step from boot, open or not (it's only an event tally). */
  readonly meters = new Meters(0);
  info: () => StatsInfo = () => ({ rows: [], flags: '' });
  constructor(private world: World, openNow: boolean) {
    super('left', 'F4', 'Stats', 'Stats and meters', 1);
    if (openNow) this.toggle();
  }
  protected async make(): Promise<StatsPanel> {
    return new (await import('./stats-panel')).StatsPanel(this.button, this.meters, () => this.info());
  }
  /** After every sim step: count the meters. */
  afterStep(): void {
    const w = this.world;
    this.meters.step(w.clock[0], w.events, {
      castRunes: (seat) => w.seats.castLen[seat],
      isEnemy: (i) => w.bodies.kind[i] === KIND.enemy,
      encPhase: () => w.enc.state[0],
      waveNo: () => w.enc.state[1],
    });
  }
  frame(now: number): void { this.real?.frame(now); }
}

export class ProfileSlot extends PanelSlot<ProfilePanel> {
  /** `always` (?prof=1): open at boot, and the profiler kept on while the panel is shut. */
  constructor(private host: ProfileHost, private always: boolean) {
    super('left', 'F7', 'Profile', 'Frame profiler', 4);
    if (always) { prof.on = true; this.toggle(); }
  }
  protected async make(): Promise<ProfilePanel> {
    const p = new (await import('./profile-panel')).ProfilePanel(this.button, this.host);
    p.always = this.always;
    return p;
  }
  frame(now: number): void { this.real?.frame(now); }
}

/** Hold Alt: the Inspect card (inspect.ts), loaded the first time Alt goes down. */
export class InspectSlot {
  private held = { on: false, sx: 0, sy: 0 };
  private lazy: Lazy<Inspect>;
  constructor(world: World, camera: ViewCamera) {
    this.lazy = new Lazy(async () => new (await import('./inspect')).Inspect(world, camera, this.held));
    // Alt alone would move focus to the browser's menu on key-up: keep it for the game.
    addEventListener('keydown', (e) => { if (e.key === 'Alt') { e.preventDefault(); this.held.on = true; this.lazy.load().catch(() => { /* logged */ }); } });
    addEventListener('keyup', (e) => { if (e.key === 'Alt') { e.preventDefault(); this.held.on = false; } });
    addEventListener('blur', () => { this.held.on = false; });
    addEventListener('pointermove', (e) => { this.held.sx = e.clientX; this.held.sy = e.clientY; });
  }
  frame(): void { this.lazy.real?.frame(); }
}

/**
 * F8 (and F9 where there are no pins: `opens`; or the Esc menu's "Report a problem"): the report box (report.ts), loaded the first time it opens. Its keys are
 * caught here, in the capture phase on window and registered before the menu's: while the box is open (or loading)
 * no game key or menu key sees a press (typing still reaches the field, which is the press's default action).
 * While it loads there is no field yet, so the slot keeps what is typed and the box opens holding it.
 * why: code/2026-12-12-report-type-ahead
 */
export class ReportSlot {
  private lazy: Lazy<ReportBox>;
  /** Asked to open while the box still loads. */
  private pending = false;
  /** What was typed since then. */
  private typed = '';
  /** `opens`: is this key (its code) the box's just now? */
  constructor(host: ReportHost, opens: (code: string) => boolean) {
    this.lazy = new Lazy(async () => new (await import('./report')).ReportBox(host));
    addEventListener('keydown', (e) => {
      if (opens(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) this.toggle(); return; }
      if (!this.open) return;
      e.stopImmediatePropagation();
      if (this.lazy.real) { this.lazy.real.key(e); return; }
      if (e.key === 'Escape') { e.preventDefault(); this.hide(); return; }
      const next = typeAhead(this.typed, e);
      if (next !== null) { e.preventDefault(); this.typed = next; }
    }, true);
    addEventListener('keyup', (e) => { if (this.open) e.stopImmediatePropagation(); }, true);
  }
  get open(): boolean { return this.pending || !!this.lazy.real?.open; }
  toggle(): void { if (this.open) this.hide(); else this.show(); }
  show(): void {
    if (this.lazy.real) { this.lazy.real.show(); return; }
    this.pending = true;
    this.typed = '';
    this.lazy.load().then((box) => { if (this.pending) { this.pending = false; box.show(this.typed); } }, () => { this.pending = false; });
  }
  hide(): void { this.pending = false; this.lazy.real?.hide(); }
}

/**
 * F9: the review pins (pins.ts), loaded the first time it opens. The game keeps running with it open; its keys are
 * caught here, before the game's and the menu's, only while one of its boxes has the focus.
 */
export class PinsSlot {
  private lazy: Lazy<PinsPanel>;
  constructor(host: PinsHost, onToggle: () => void) {
    this.lazy = new Lazy(async () => new (await import('./pins')).PinsPanel(host));
    addEventListener('keydown', (e) => {
      if (e.code === 'F9') {
        e.preventDefault(); e.stopImmediatePropagation();
        if (!e.repeat) { this.toggle(); onToggle(); }
        return;
      }
      if (this.lazy.real?.typing()) { e.stopImmediatePropagation(); this.lazy.real.key(e); }
    }, true);
    addEventListener('keyup', (e) => { if (this.lazy.real?.typing()) e.stopImmediatePropagation(); }, true);
  }
  get open(): boolean { return !!this.lazy.real?.open; }
  /** A note is being written in single player: the sim stands still (main3d.ts). */
  get holding(): boolean { return !!this.lazy.real?.holding; }
  toggle(): void { if (this.open) this.lazy.real!.hide(); else void this.lazy.load().then((p) => p.show()); }
  frame(): void { this.lazy.real?.frame(); }
}

/**
 * The report box's text after a key pressed while the box still loads, or null if the key isn't one the field would
 * take: a character is added (AltGr's too, which arrive with Ctrl held), Backspace removes one, Shift+Enter starts a
 * line. A plain Enter is taken and does nothing, so no issue is filed from a box nobody has seen.
 */
export function typeAhead(text: string, e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'isComposing' | 'getModifierState'>): string | null {
  if (e.isComposing) return null;
  if ((e.ctrlKey || e.metaKey) && !e.getModifierState('AltGraph')) return null;
  if (e.key === 'Enter') return e.shiftKey ? `${text}\n` : text;
  if (e.key === 'Backspace') return [...text].slice(0, -1).join('');
  return [...e.key].length === 1 ? text + e.key : null;
}

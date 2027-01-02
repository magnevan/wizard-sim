/**
 * The tuning panel (F2, or the Tune button): play, nudge a number, feel it, keep it.
 *
 * Two sizes. Full covers the screen like the Esc menu and, offline, pauses the game: it is for finding and understanding
 * a knob. Side is a strip on the right with the game running beside it: it is for turning one while you play.
 * It opens on Now: a list of the spells you cast lately, what you hold and the enemies around you (tune/now.ts), and the
 * knobs of the one you pick, the newest until then. Pages, knobs and enemies that play no part in this room fold away, by
 * what the notes say of them, so a new mode's knobs stay out of the way without being listed here.
 * A section opens with how its spell, weapon or enemy works, in its knobs (tune/guide.ts).
 * Every knob says what it does (tune/notes.ts) and what else changes with it, its reach (tune/reach.ts).
 *
 * Writes go straight into the sim's config tables through tunables() and take effect on the next tick; they persist in
 * localStorage. The cheats live in the Tools panel (tools-panel.ts, F3) and the meters in the Stats panel
 * (stats-panel.ts, F4); the shell they share is debug-panel.ts.
 *
 * "URL options" lists every ?key=value the page reads (dev-options.ts), as controls that rewrite the
 * address in place: the panel and the URL are two ways to set the same thing.
 * why: code/2026-12-22-tune-panel-reach
 */
import { ARCHETYPES, findTunable, overrides, tunables, tuningHash, hex, type Tunable, type World } from '@wizard-sim/sim';
import { DebugPanel, h } from './debug-panel';
import type { PanelButton } from './panel-bar';
import type { TuneContext } from './tune-context';
import { exportText, parseOverrides, replaceTuning, saveTuning, storage } from './tune-io';
import { OPTIONS, changedSinceBoot, onOption, opt, optOn, setOpt, type DevOption, type OptionGroup, type OptionKey } from './dev-options';
import { GROUP_HOW, howOf, piecesOf, type HowLine } from './tune/guide';
import { noteOf, type Note } from './tune/notes';
import { CATALOGUE, GUARD_NAMES, NOT_IN_USE, WEAPON_NAMES, blast, countOf, idle, reaches, type Blast, type Subject, type Uses } from './tune/reach';
import { liveSubjects, usesOf, type Live } from './tune/now';
import { SETS, inSet, othersOn, withSet } from './tune/sets';
import { dropTrial } from './trial-rules';

/** One thing to pick from a list: its knobs come up below. */
interface Pick { name: string; why: string; ks: readonly Knob[]; draw(main: HTMLElement): void }
interface PickLine { label: string; items: readonly Pick[]; fold?: boolean }

/** What the panel needs from the running game. */
export interface TuneHost { world: World; seat(): number; context: TuneContext; onToggle(): void }

/** Starred until the player changes the stars: the knobs that change how the game feels most. */
const STARRED = ['runes.regen', 'rhythm.windup', 'rhythm.windupPerRune', 'rhythm.recovery', 'combat.channelRate', 'body.pace', 'body.walkSpeed', 'body.castWalk'];
const STARS_KEY = 'wizardSim.tuneStars', SIZE_KEY = 'wizardSim.tuneSide';

/** One knob, with everything the panel says about it. */
interface Knob { t: Tunable; note: Note; blast: Blast; owner: string; name: string }
interface Row { k: Knob; el: HTMLElement; range: HTMLInputElement; num: HTMLInputElement; was: HTMLButtonElement }
/** One URL option's row. */
interface OptRow { o: DevOption; el: HTMLElement; render(): void }

/** The pages that aren't a group of knobs. */
const NOW = 'Now', STARS = 'Starred', CHANGED = 'Changed', TOGETHER = 'Try together', URLS = 'URL options', SHARE = 'Save & share';
/** A knob beside the ones it works with: this and its id. */
const WITH = 'with:';
/** Rows a Now section shows before "Show all", and matches a search shows. */
const FIRST = 6, FOUND = 80;
const WHEN = { now: '', spawn: 'From the next one to spawn', room: 'From the next room load' } as const;
const SIZE_WORD = { one: 'Affects little: ', some: 'Affects some: ', wide: 'Affects a lot: ' } as const;

const decimals = (step: number): number => (step >= 1 ? 0 : Math.max(0, Math.ceil(-Math.log10(step) - 1e-9)));
const fmt = (v: number): string => String(Number(v.toFixed(6)));
/** 'streamArcSpread' -> 'Stream arc spread'. */
const words = (id: string): string => {
  const s = id.replace(/([a-z])([A-Z0-9])/g, '$1 $2').toLowerCase().replace(/\bhp\b/g, 'HP').replace(/\bdmg\b/g, 'damage').replace(/\bexp\b/g, 'exponent');
  return s[0].toUpperCase() + s.slice(1);
};
/** Tables whose keys need the table's name to read alone: 'dispel.perRune' -> 'Dispel per rune'. */
const NAMED = new Set(['campaign', 'dispel', 'opening', 'siphon', 'charge']);

/** A knob's name and, where it is one thing's own (an enemy, a weapon, a guard), whose: 'Flame sword', 'Blow reach'. */
function nameOf(t: Tunable): { owner: string; name: string } {
  const [table, ...rest] = t.id.split('.'), last = rest[rest.length - 1];
  if (table === 'enemy') return { owner: t.group.replace('Enemy: ', ''), name: words(rest.slice(1).join(' ')) };
  if (table === 'arms' && rest.length === 2) return { owner: (rest[0] === 'hp' ? GUARD_NAMES : WEAPON_NAMES)[last] ?? '', name: words(rest[0]) };
  // two names that another table has as well
  if (t.id === 'arms.chargeMax' || t.id === 'arms.dischargePower') return { owner: last === 'chargeMax' ? 'Prism' : 'Spark ring', name: words(last) };
  if (table === 'damage') return { owner: '', name: words(`${last} damage`) };
  if (table === 'runes' && rest[0] === 'max') return { owner: '', name: words(`${last} runes`) };
  if (t.id === 'runes.regen') return { owner: '', name: 'Rune regen' };
  if (table === 'disrupt') return { owner: '', name: words(`disruption ${last}`) };
  if (table === 'structures' && rest[0] === 'reach') return { owner: WEAPON_NAMES[last] ?? '', name: 'Reach' };
  if (t.id === 'surface.iceChill') return { owner: '', name: 'Ice floor chill' };
  if (table === 'surface' && /^(water|ice|fire)$/.test(last)) return { owner: '', name: words(`${last} floor life`) };
  return { owner: '', name: words((NAMED.has(table) ? `${table} ` : '') + rest.join(' ')) };
}

/** The name with its owner, where it has one: 'Flame sword: blow reach'. */
const fullName = (k: Knob): string => (k.owner ? `${k.owner}: ${k.name.startsWith('HP') ? k.name : k.name[0].toLowerCase() + k.name.slice(1)}` : k.name);
/** The page a knob is on: its group, or the one for every enemy. */
const pageOf = (k: Knob): string => (k.t.group.startsWith('Enemy: ') ? 'Enemies' : k.t.group);

function knobs(): Knob[] {
  return tunables().map((t) => {
    const note = noteOf(t.id) ?? { text: '', reach: '', when: 'now' as const, works: [] };
    return { t, note, blast: blast(note.reach), ...nameOf(t) };
  });
}

export class TunePanel extends DebugPanel {
  private tuned = tuningHash() !== 0;
  private all: Knob[] = [];
  private rows: Row[] = [];
  /** The knobs' values in the "how it works" lines on show. */
  private refs: { k: Knob; el: HTMLElement }[] = [];
  private view: string = NOW;
  private query = '';
  private stars = loadStars();
  private live: Live[] = [];
  private shown = '';
  private nextLook = 0;
  /** Now sections opened with "Show all", by name. */
  private expanded = new Set<string>();
  /** Where Back goes from a knob's own page, the last one first out. */
  private from: { view: string; query: string; pick: string; top: number; wide: boolean }[] = [];
  private uses: Uses | null = null;
  /** What you picked from a page's list, by page; the first in it until you pick, and when it is gone. */
  private picked = new Map<string, string>();
  /** The one whose knobs are on show, '' on a page without a list. */
  private shownPick = '';
  /** The folds you opened, by name. */
  private unfolded = new Set<string>();
  private chips: { ks: readonly Knob[]; el: HTMLElement }[] = [];
  /** The rail pages folded away, to move them only when that changes. */
  private offPages = '';
  private away: HTMLButtonElement | null = null;
  private el: Record<'hash' | 'size' | 'rail' | 'main' | 'msg' | 'state', HTMLElement> & { search: HTMLInputElement } | null = null;
  private tabs: { name: string; b: HTMLButtonElement; n: HTMLElement }[] = [];
  private pick: HTMLSelectElement | null = null;
  private exp: HTMLTextAreaElement | null = null;
  /** Shows on the "Try together" page which sets are on. */
  private drawSets: (() => void) | null = null;
  private opts: { reload: HTMLElement; rows: OptRow[] } | null = null;

  constructor(button: PanelButton, private host: TuneHost) {
    super(button);
    this.wide = !sideSaved();
    for (const o of OPTIONS as readonly DevOption[]) onOption(o.key as OptionKey, () => this.renderOptions()); // set from elsewhere too (the Esc menu, F6): show it
  }

  /** For the Stats panel's flags. */
  flags(): string { return this.tuned ? '  tuned' : ''; }

  /** Is it open over the whole screen? Offline the game stands still meanwhile, and gets no keys or clicks. */
  get covering(): boolean { return this.isOpen && this.wide; }

  /**
   * Online play (netplay.ts): tuning goes through the match, so every peer changes it on the same
   * tick. The host proposes, everyone else reads.
   */
  gate: { online(): boolean; canTune(): boolean; propose(map: Record<string, number>): void; /** All that is tuned, what is on its way too. */ now(): Record<string, number> } | null = null;
  private get online(): boolean { return !!this.gate?.online(); }

  /** Replace the whole tuning with `map`: here at once, or through the match when online. */
  private write(map: Record<string, number>): boolean {
    if (!this.online) { replaceTuning(map); this.changed(); return true; }
    if (!this.gate!.canTune()) { this.say('In a match only the host changes the tuning.'); this.changed(); return false; }
    this.gate!.propose(map);
    this.say('Sent to everyone: it applies in half a second.');
    return true;
  }

  /** Everything back to the game's own, also what the fights room's switch holds to put back later. True: it is done here, not sent to a match. */
  private resetAll(): boolean {
    if (!this.online) dropTrial();
    return this.write({}) && !this.online;
  }

  private say(text: string): void { if (this.el) this.el.msg.textContent = text; }

  /** The match changed the tuning (the host's): show it, without saving it as this page's own. */
  refresh(): void { this.changed(false); }

  private setValue(t: Tunable, v: number): void {
    if (!Number.isFinite(v)) return;
    if (this.online) {
      const map = { ...this.gate!.now() };
      if (v === t.def) delete map[t.id]; else map[t.id] = v;
      this.write(map);
      return;
    }
    t.set(v);
    this.changed();
  }

  /** After any tuning write: refresh the rows on show, save, and update the hash, the counts and the export. */
  private changed(save = true): void {
    for (const r of this.rows) this.renderRow(r);
    for (const r of this.refs) renderRef(r.k, r.el);
    for (const c of this.chips) renderCount(c.ks, c.el);
    this.drawSets?.();
    if (save && !this.online) saveTuning();
    this.tuned = tuningHash() !== 0;
    if (!this.el) return;
    this.el.hash.classList.toggle('on', this.tuned);
    if (this.exp) this.exp.value = exportText();
    this.renderRail();
  }

  protected override onOpen(): void {
    this.sizeUp();
    if (this.view === NOW && !this.query) this.look();
    this.show();
    this.changed();
  }
  protected override onToggled(): void { this.host.onToggle(); }

  /** Once a drawn frame: in the side view the page follows the fight and the room, unless you are using it. */
  frame(now: number): void {
    if (!this.isOpen || now < this.nextLook) return;
    this.nextLook = now + 1500;
    this.drawState();
    if (this.wide || !this.root || this.root.matches(':hover') || this.root.contains(document.activeElement)) return;
    const following = (this.view === NOW || this.view === 'Enemies') && !this.query;
    if (following) this.look();
    // another room can use other knobs
    const room = JSON.stringify(usesOf(this.host.world, this.host.seat())) !== JSON.stringify(this.uses);
    if (room || (following && this.signature() !== this.shown)) this.show();
  }

  /** Esc and clicks beside the panel, while it covers the game (lazy-panels.ts catches them). */
  escape(): void {
    const field = document.activeElement;
    if (field instanceof HTMLInputElement && this.root?.contains(field) && field === this.el?.search && field.value) { field.value = ''; this.search(''); return; }
    this.toggle();
  }

  // ---- building ----

  protected fill(root: HTMLDivElement): void {
    root.classList.add('tune-panel');
    injectTuneStyle();
    this.all = knobs();
    const hash = h('span', 'tune-hash'), state = h('span', 'tune-state');
    this.titleEl!.append(hash, state);
    const search = h('input', 'tune-find'); search.type = 'search'; search.placeholder = 'Search: a spell, an enemy, a word (press /)';
    search.addEventListener('input', () => this.search(search.value));
    const size = h('button', 'tune-size');
    size.addEventListener('click', () => { this.wide = !this.wide; saveSide(!this.wide); this.sizeUp(); this.relayout(); this.host.onToggle(); });
    this.titleEl!.after(search, size);
    const rail = h('div', 'tune-rail'), main = h('div', 'tune-main'), msg = h('div', 'tune-msg');
    const right = h('div', 'tune-right'); right.append(msg, main);
    const cols = h('div', 'tune-cols'); cols.append(rail, right);
    root.appendChild(cols);
    this.el = { hash, size, rail, main, msg, state, search };
    this.buildRail();
  }

  focusSearch(): void { this.el?.search.focus(); }

  private sizeUp(): void {
    if (!this.el || !this.root) return;
    this.root.classList.toggle('wide', this.wide);
    this.el.size.textContent = this.wide ? 'Play beside it ⇥' : 'Full size ⤢';
    this.el.size.title = this.wide ? 'Shrink to the right edge and let the game run' : 'Cover the screen, with room for everything; the game pauses';
    this.drawState();
  }

  private drawState(): void { this.el!.state.textContent = !this.wide ? '' : this.online ? 'the game keeps running online' : 'paused'; }

  private search(q: string): void { this.query = q.trim().toLowerCase(); this.show(); }

  private go(view: string): void {
    if (view.startsWith(WITH)) this.from.push({ view: this.view, query: this.query, pick: this.shownPick, top: this.scroller().scrollTop, wide: this.wide });
    else this.from = [];
    this.open(view);
  }

  private open(view: string): void {
    this.view = view; this.query = ''; this.el!.search.value = '';
    if (view === NOW) this.look();
    this.show();
    this.scroller().scrollTop = 0;
  }

  /** What scrolls: the page at full size, the whole strip beside the game. */
  private scroller(): HTMLElement { return this.wide ? this.el!.main : this.root!; }

  /** From a knob's own page to where you were. */
  private back(): void {
    const { view, query, pick, top, wide } = this.from.pop() ?? { view: NOW, query: '', pick: '', top: 0, wide: this.wide };
    if (pick) this.picked.set(view, pick);
    this.open(view);
    if (query) { this.el!.search.value = query; this.search(query); }
    if (wide === this.wide) this.scroller().scrollTop = top; // the other size scrolls by other lengths
  }

  private others(k: Knob): Knob[] { return k.note.works.map((id) => this.all.find((o) => o.t.id === id)).filter((o) => o !== undefined); }

  /** A knob, the ones that combine with it into one result, and the ones that name it. */
  private showWith(main: HTMLElement, id: string): void {
    const k = this.all.find((o) => o.t.id === id)!, others = this.others(k), back = h('button', '', '← Back');
    back.addEventListener('click', () => this.back());
    const bar = h('div', 'tune-line'); bar.appendChild(back); main.appendChild(bar);
    this.section(main, fullName(k), '', [k]);
    this.section(main, 'Works with', 'These change the same result, so look at them together.', others);
    this.section(main, 'Also changed by turning it', 'Knobs whose own result this one feeds into.', this.all.filter((o) => !others.includes(o) && o.note.works.includes(id)), FIRST);
  }

  private look(): void { this.live = liveSubjects(this.host.context, this.host.world, this.host.seat()); }
  /** What Now is showing, but for the "12 s ago"s. */
  private signature(): string { return this.view === NOW ? this.live.map((l) => l.subject.name).join('|') : [...this.host.context.seen].sort().join('|'); }

  /** The list of pages, built once: a click that lands while a field is being left must still find its button. */
  private buildRail(): void {
    const rail = this.el!.rail, pick = this.pick = h('select', 'tune-pick');
    const tab = (name: string, group: boolean): void => {
      const b = h('button', `tune-tabb${group ? ' grp' : ''}`, name), n = h('span', 'tune-count');
      b.appendChild(n);
      b.addEventListener('click', () => this.go(name));
      this.tabs.push({ name, b, n });
      rail.appendChild(b);
      if (group) { const o = h('option', '', name); o.value = name; pick.appendChild(o); }
    };
    // the side view has no room for the groups: a menu there
    const first = h('option', '', 'All knobs…'); first.value = ''; pick.appendChild(first);
    pick.setAttribute('aria-label', 'All knobs');
    pick.addEventListener('change', () => { if (pick.value) this.go(pick.value); });
    tab(NOW, false); tab(STARS, false); tab(CHANGED, false); tab(TOGETHER, false);
    rail.appendChild(h('div', 'tune-k grp', 'Every knob'));
    for (const g of new Set(this.all.map(pageOf))) tab(g, true);
    const away = this.away = h('button', 'tune-tabb tune-away grp');
    away.addEventListener('click', () => { this.flip('rail'); this.renderRail(); });
    rail.appendChild(away);
    rail.appendChild(h('div', 'tune-k grp last', 'This page'));
    tab(URLS, true); tab(SHARE, true);
    for (const t of this.tabs.slice(-2)) t.b.classList.add('last');
    rail.appendChild(pick);
  }

  private flip(fold: string): void { if (!this.unfolded.delete(fold)) this.unfolded.add(fold); }
  private idle(k: Knob): boolean { return !!this.uses && idle(k.note.reach, this.uses) !== null; }

  private renderRail(): void {
    const count = new Map<string, number>();
    let changed = 0;
    for (const k of this.all) if (k.t.get() !== k.t.def) { changed++; count.set(pageOf(k), (count.get(pageOf(k)) ?? 0) + 1); }
    const open = this.unfolded.has('rail');
    let folded = 0, inFold = 0;
    for (const { name, b, n } of this.tabs) {
      // a page whose every knob is for another mode or room folds away
      const ks = this.all.filter((k) => pageOf(k) === name), off = ks.length > 0 && ks.every((k) => this.idle(k));
      if (off) { folded++; inFold += count.get(name) ?? 0; }
      b.classList.toggle('off', off);
      b.classList.toggle('shut', off && !open && (this.view !== name || !!this.query));
      const c = name === CHANGED ? changed : count.get(name) ?? 0;
      n.textContent = !c ? '' : name === CHANGED ? String(c) : `${c} changed`;
      b.classList.toggle('on', !this.query && this.view === name);
    }
    // after the fold's button in the page as on the screen, so Tab goes through them in order; moved only when they change
    const offs = this.tabs.filter((t) => t.b.classList.contains('off')).map((t) => t.name).join('|');
    if (offs !== this.offPages) {
      this.offPages = offs;
      const end = this.away!.parentElement!.querySelector('.last');
      for (const { b } of this.tabs) if (b.classList.contains('grp') && !b.classList.contains('last')) this.away!.parentElement!.insertBefore(b, b.classList.contains('off') ? end : this.away);
    }
    this.away!.textContent = `Not used here (${folded}) ${open ? '▴' : '▾'}${inFold ? ` · ${inFold} changed` : ''}`;
    this.away!.setAttribute('aria-expanded', String(open));
    this.away!.classList.toggle('shut', !folded);
    this.pick!.value = this.query ? '' : this.view;
    if (this.pick!.selectedIndex < 0) this.pick!.value = '';
    this.el!.hash.textContent = changed ? `${changed} changed` : 'defaults';
    this.el!.hash.title = changed ? `Tuning ${hex(tuningHash())}: the same number on every machine with the same tuning` : '';
  }

  /** Draws the page (or the search) from nothing. */
  private show(): void {
    if (!this.el) return;
    const main = this.el.main;
    main.textContent = '';
    this.rows = []; this.refs = []; this.chips = []; this.shownPick = ''; this.opts = null; this.exp = null; this.drawSets = null;
    this.uses = usesOf(this.host.world, this.host.seat());
    this.say('');
    if (this.query) this.showSearch(main);
    else if (this.view === NOW) this.showNow(main);
    else if (this.view === STARS) this.section(main, 'Starred', 'The knobs you come back to. Star or unstar any knob with ☆.', this.all.filter((k) => this.stars.has(k.t.id)));
    else if (this.view === CHANGED) this.showChanged(main);
    else if (this.view === TOGETHER) this.showSets(main);
    else if (this.view.startsWith(WITH)) this.showWith(main, this.view.slice(WITH.length));
    else if (this.view === URLS) this.optionsPage(main, '');
    else if (this.view === SHARE) this.sharePage(main);
    else if (this.view === 'Enemies') this.showEnemies(main);
    else this.showGroup(main, this.view);
    this.renderRail();
  }

  private showNow(main: HTMLElement): void {
    this.shown = this.signature();
    if (!this.live.length) {
      main.appendChild(h('div', 'tune-lead', 'Nothing yet. Cast a spell, pick up a weapon or meet an enemy, and the knobs that change it come up here.'));
      this.section(main, 'Starred', '', this.all.filter((k) => this.stars.has(k.t.id)));
      return;
    }
    const here = this.all.filter((k) => !this.idle(k));
    const items = this.live.map(({ subject, why }): Pick & { kind: Subject['kind'] } => {
      const mine = here.filter((k) => reaches(k.note.reach, subject));
      // its own knobs first, then what it deals, then the ones it shares with the fewest
      const own = mine.filter((k) => k.blast.size !== 'wide').sort((a, b) => order(a) - order(b) || a.blast.things.length - b.blast.things.length);
      return { kind: subject.kind, name: subject.name, why, ks: mine, draw: (to) => {
        this.section(to, subject.name, why, own, FIRST * 2, howOf(subject));
        this.section(to, 'Shared by much of the game', `These change ${subject.name}, and a lot besides.`, mine.filter((k) => k.blast.size === 'wide'), FIRST);
      } };
    });
    const you = here.filter((k) => k.note.reach.split(' ').includes('you'));
    this.pickList(main, [
      { label: 'Spells', items: items.filter((i) => i.kind === 'spell') },
      { label: 'In hand', items: items.filter((i) => i.kind === 'weapon' || i.kind === 'guard') },
      { label: 'Enemies', items: items.filter((i) => i.kind === 'enemy') },
      { label: 'You', items: [{ name: 'Every wizard', why: 'whatever you cast', ks: you, draw: (to) => this.section(to, 'Every wizard', 'Health, walking, runes: whatever you cast.', you) }] },
    ]);
  }

  /** The enemies, those that have been in this room first and the rest folded away. */
  private showEnemies(main: HTMLElement): void {
    this.shown = this.signature();
    const seen = new Set([...this.host.context.seen].map((a) => ARCHETYPES[a]?.name));
    const items = [...new Set(this.all.map((k) => k.t.group))].filter((g) => g.startsWith('Enemy: ')).map((g): Pick => {
      const name = g.slice(7), ks = this.all.filter((k) => k.t.group === g);
      return { name, why: '', ks, draw: (to) => this.section(to, name, '', ks, Infinity, howNamed(name)) };
    });
    this.pickList(main, [{ label: 'Seen here', items: items.filter((i) => seen.has(i.name)) }, { label: 'Not seen here', items: items.filter((i) => !seen.has(i.name)), fold: true }]);
  }

  /** A line of names for each kind, and what the picked one says below them. */
  private pickList(main: HTMLElement, lines: readonly PickLine[]): void {
    const all = lines.flatMap((l) => l.items), first = lines.find((l) => l.items.length && !l.fold)?.items[0];
    const mine = all.find((i) => i.name === this.picked.get(this.view)) ?? first;
    this.shownPick = mine?.name ?? '';
    const box = h('div', 'tune-picks');
    for (const l of lines) {
      if (!l.items.length) continue;
      const fold = `${this.view}/${l.label}`, open = !l.fold || this.unfolded.has(fold);
      const head = h('div', 'tune-k', l.fold ? '' : l.label), row = h('div', 'tune-pickrow');
      if (l.fold) {
        const b = h('button', 'tune-fold', `${l.label} (${l.items.length}) ${open ? '▴' : '▾'}${changedIn(l.items.flatMap((i) => i.ks))}`);
        b.setAttribute('aria-expanded', String(open));
        b.addEventListener('click', () => { this.flip(fold); this.show(); });
        head.appendChild(b);
      }
      for (const i of l.items) {
        if (!open && i !== mine) continue;
        const b = h('button', `tune-chip${i === mine ? ' on' : ''}`);
        b.append(h('b', '', i.name), i.why ? ` ${i.why}` : '');
        b.setAttribute('aria-pressed', String(i === mine));
        // a second click lets go of it: the page follows the newest again
        b.addEventListener('click', () => { if (this.picked.get(this.view) === i.name) this.picked.delete(this.view); else this.picked.set(this.view, i.name); this.show(); });
        renderCount(i.ks, b);
        this.chips.push({ ks: i.ks, el: b });
        row.appendChild(b);
      }
      box.append(head, row);
    }
    main.appendChild(box);
    if (mine) mine.draw(main);
    else main.appendChild(h('div', 'tune-lead', 'No enemy has been in this room yet. Open the list above for the others.'));
  }

  private showChanged(main: HTMLElement): void {
    const mine = this.all.filter((k) => k.t.get() !== k.t.def);
    if (!mine.length) { main.appendChild(h('div', 'tune-lead', 'Everything is at its default.')); return; }
    const bar = h('div', 'tune-line'), reset = h('button', 'warn', 'Reset all'), copy = this.copyButton();
    reset.addEventListener('click', () => { if (this.resetAll()) this.show(); });
    bar.append(copy, reset);
    main.appendChild(bar);
    this.section(main, 'Changed', 'Kept in this browser until you reset them.', mine);
  }

  /** The sets of changes to try together (tune/sets.ts): on and off as one, their knobs below. */
  private showSets(main: HTMLElement): void {
    main.appendChild(h('div', 'tune-lead', 'Changes to try together. In a match the host turns them on for everybody.'));
    const draws = SETS.map((s) => {
      const n = Object.keys(s.set).length, lines = h('div', 'tune-body'), bar = h('div', 'tune-line'), on = h('button', '', 'Turn on'), off = h('button', '', 'Turn off'), state = h('span', 'tune-k');
      const turn = (to: boolean): void => {
        if (!this.online) dropTrial(); // (else the fights room's switch would take its knobs back later)
        this.write(withSet(this.online ? this.gate!.now() : overrides(), s, to));
      };
      on.addEventListener('click', () => turn(true)); off.addEventListener('click', () => turn(false));
      off.title = 'Its knobs go back to the game\'s own values, but for those another set that is on has turned too';
      bar.append(on, off, state);
      lines.append(...s.says.map((t) => h('div', '', t)), bar);
      main.append(h('h3', '', s.name), lines);
      this.section(main, `${s.name}: its knobs`, 'Turn any of them further.', this.all.filter((k) => k.t.id in s.set));
      return (): void => {
        const map = overrides(), now = inSet(map, s), others = othersOn(map, s), left = inSet(withSet(map, s, false), s);
        on.disabled = now === n; off.disabled = now === left;
        state.textContent = now === n ? 'On' : !now ? 'Off' : now === left && others.length ? `Off (${others.map((o) => o.name).join(' and ')} makes ${now} of its ${n} changes)` : `${now} of ${n} changes are on`;
      };
    });
    this.drawSets = () => { for (const d of draws) d(); };
    this.drawSets();
  }

  /** One group, under a heading for each different reach: the widest first, so the ones to be careful with lead. */
  private showGroup(main: HTMLElement, group: string): void {
    this.how(main, GROUP_HOW[group] ?? []);
    const by = new Map<string, Knob[]>();
    const every = this.all.filter((k) => k.t.group === group), off = every.filter((k) => this.idle(k)), use = off.length < every.length ? every.filter((k) => !off.includes(k)) : every;
    for (const k of use) { const key = k.blast.label || countOf(k.blast.things); by.set(key, [...(by.get(key) ?? []), k]); }
    const parts = [...by].sort((a, b) => width(b[1][0].blast) - width(a[1][0].blast));
    // a reach with one knob of its own doesn't earn a heading: those go together, by size
    const loose = parts.filter(([, ks]) => ks.length === 1).flatMap(([, ks]) => ks), many = parts.filter(([, ks]) => ks.length > 1);
    if (loose.length) this.section(main, group, '', loose);
    for (const [label, ks] of many) {
      const t = ks[0].blast.things, n = countOf(t);
      this.section(main, label === n ? `${t[0].name} and others` : label, t.length > 1 ? n : '', ks, Infinity, howNamed(label));
    }
    if (use === every || !off.length) return;
    const fold = `${group}/off`, open = this.unfolded.has(fold), b = h('button', 'tune-more', `Not used here (${off.length}) ${open ? '▴' : '▾'}${changedIn(off)}`);
    b.setAttribute('aria-expanded', String(open));
    b.addEventListener('click', () => { this.flip(fold); this.show(); });
    main.appendChild(b);
    if (open) this.section(main, 'Not used here', 'For other rooms and modes.', off);
  }

  private showSearch(main: HTMLElement): void {
    const terms = this.query.split(/\s+/);
    const score = (k: Knob): number => {
      const name = `${k.t.id} ${k.owner} ${k.name} ${k.t.group}`.toLowerCase(), text = k.note.text.toLowerCase(), things = `${k.blast.label} ${k.blast.things.map((s) => s.name).join(' ')}`.toLowerCase();
      let n = 0;
      for (const t of terms) { if (name.includes(t)) n += 0; else if (text.includes(t)) n += 1; else if (things.includes(t)) n += 2 + k.blast.things.length / 100; else return -1; }
      return n + (this.idle(k) ? 100 : 0); // what does nothing here comes last
    };
    const found = this.all.map((k) => ({ k, n: score(k) })).filter((x) => x.n >= 0).sort((a, b) => a.n - b.n).map((x) => x.k);
    if (found.length) this.section(main, `${found.length} knob${found.length === 1 ? '' : 's'}`, found.length > FOUND ? `The first ${FOUND} are here: add a word to narrow it.` : '', found.slice(0, FOUND));
    const any = this.optionsPage(main, this.query);
    if (!found.length && !any) main.appendChild(h('div', 'tune-lead', 'Nothing matches.'));
  }

  private section(parent: HTMLElement, title: string, sub: string, ks: readonly Knob[], first = Infinity, how: readonly HowLine[] = []): void {
    if (!ks.length) return;
    const sec = h('section', 'tune-block'), head = h('div', 'tune-block-head'), grid = h('div', 'tune-grid');
    head.append(h('h3', '', title), h('span', 'tune-k', sub));
    sec.append(head);
    this.how(sec, how);
    sec.append(grid);
    const open = this.expanded.has(title);
    // one more than the limit isn't worth a button
    const cut = open || ks.length <= first + 1 ? ks.length : first;
    for (const k of ks.slice(0, cut)) this.row(k, grid, title);
    if (cut < ks.length) {
      const more = h('button', 'tune-more', `Show all ${ks.length}`);
      more.addEventListener('click', () => { this.expanded.add(title); more.remove(); for (const k of ks.slice(cut)) this.row(k, grid, title); });
      sec.appendChild(more);
    }
    parent.appendChild(sec);
  }

  /** How the thing a section is about works, a line each, its knobs showing their values and opening on a click. */
  private how(parent: HTMLElement, lines: readonly HowLine[]): void {
    if (!lines.length) return;
    const box = h('dl', 'tune-how');
    for (const [label, text] of lines) {
      const line = h('dd');
      for (const p of piecesOf(text)) {
        if (typeof p === 'string') { line.append(p); continue; }
        const k = this.all.find((o) => o.t.id === p.id);
        if (!k) continue; // the tests hold every one to a knob
        const ref = h('button', 'tune-ref', p.named ? `${k.name} ` : ''), value = h('b');
        ref.append(value);
        ref.title = `${fullName(k)}: ${k.note.text}`;
        ref.addEventListener('click', () => this.go(WITH + k.t.id));
        renderRef(k, value);
        this.refs.push({ k, el: value });
        line.append(ref);
      }
      box.append(h('dt', '', label), line);
    }
    parent.appendChild(box);
  }

  /** One knob: its name, slider and number, what it does, and how far it reaches. */
  private row(k: Knob, parent: HTMLElement, title: string): void {
    const { t, note } = k, el = h('div', 'tune-knob');
    const star = h('button', 'tune-star');
    const drawStar = (): void => { const on = this.stars.has(t.id); star.textContent = on ? '★' : '☆'; star.classList.toggle('on', on); star.title = on ? 'Unstar' : 'Star: keep it on the Starred page'; };
    star.addEventListener('click', () => { if (!this.stars.delete(t.id)) this.stars.add(t.id); saveStars(this.stars); drawStar(); });
    drawStar();
    const name = k.owner === title ? k.name : fullName(k);
    const label = h('span', 'tune-name', name); label.title = t.id;
    const num = h('input', 'tune-num'); num.type = 'number'; num.step = String(t.step); num.setAttribute('aria-label', name);
    const range = h('input', 'tune-range'); range.type = 'range'; range.setAttribute('aria-label', name);
    range.min = String(t.min); range.max = String(t.max); range.step = String(t.step);
    const was = h('button', 'tune-was');
    const top = h('div', 'tune-top'); top.append(star, label, was, num);
    el.append(top, range, h('div', 'tune-what', note.text));
    const others = this.others(k);
    if (others.length) {
      const link = h('button', 'tune-with');
      link.append(h('b', '', 'Works with: '), others.map((o) => fullName(o)).join(', '), ' ▸');
      link.title = 'See this knob beside the ones that change the same result';
      link.addEventListener('click', () => this.go(WITH + t.id));
      if (this.view !== WITH + t.id || this.query) el.appendChild(link);
    }

    const foot = h('div', 'tune-foot'), reach = h('button', `tune-reach ${k.blast.size}`);
    const things = k.blast.things, n = countOf(things);
    const many = things.length > 1;
    // no phrase for the lot: count it and name one, the section's own if it is there
    const what = !k.blast.label ? `${n}, incl. ${(things.find((s) => s.name === title) ?? things[0]).name}` : many ? `${k.blast.label} (${n})` : k.blast.label;
    const arrow = h('span', '', many ? ' ▾' : '');
    reach.append(h('b', '', SIZE_WORD[k.blast.size]), what, arrow);
    reach.title = many ? 'What changes when you turn this: click for the list' : 'All that changes when you turn this';
    reach.disabled = !many;
    let list: HTMLElement | null = null;
    reach.addEventListener('click', () => {
      if (list) { list.remove(); list = null; arrow.textContent = ' ▾'; return; }
      el.appendChild(list = this.reachList(things)); arrow.textContent = ' ▴';
    });
    foot.appendChild(reach);
    if (WHEN[note.when]) foot.appendChild(h('span', 'tune-when', WHEN[note.when]));
    const off = this.uses ? idle(note.reach, this.uses) : null;
    if (off) { foot.appendChild(h('span', 'tune-off', `Does nothing here: ${NOT_IN_USE[off][0].toLowerCase()}${NOT_IN_USE[off].slice(1)}`)); el.classList.add('off'); }
    el.appendChild(foot);

    const dec = decimals(t.step);
    range.addEventListener('input', () => this.setValue(t, Number(Number(range.value).toFixed(dec))));
    num.addEventListener('change', () => { if (num.value.trim() !== '') this.setValue(t, Number(num.value)); else this.renderRow(r); });
    was.addEventListener('click', () => this.setValue(t, t.def));
    parent.appendChild(el);
    const r: Row = { k, el, range, num, was };
    this.rows.push(r);
    this.renderRow(r);
  }

  /** Everything a knob changes, by kind, with what you are using now picked out. */
  private reachList(things: readonly Subject[]): HTMLElement {
    const box = h('div', 'tune-things'), mine = new Set(this.live.map((l) => l.subject.name));
    for (const kind of ['spell', 'weapon', 'guard', 'enemy'] as const) {
      const of = things.filter((s) => s.kind === kind);
      if (!of.length) continue;
      const line = h('div');
      line.appendChild(h('b', '', `${countOf(of)}: `));
      of.forEach((s, i) => { line.appendChild(h('span', mine.has(s.name) ? 'mine' : '', s.name)); if (i < of.length - 1) line.append(', '); });
      box.appendChild(line);
    }
    return box;
  }

  private renderRow(r: Row): void {
    const { t } = r.k, v = t.get(), changed = v !== t.def;
    r.range.value = String(v);
    if (document.activeElement !== r.num) r.num.value = fmt(v);
    r.el.classList.toggle('chg', changed);
    r.was.textContent = changed ? `was ${fmt(t.def)}${t.def ? ` (×${Number((v / t.def).toFixed(2))})` : ''} ↺` : '';
    r.was.title = `Back to ${fmt(t.def)}`;
  }

  // ---- saving and sharing ----

  private copyButton(): HTMLButtonElement {
    const copy = h('button', '', 'Copy as JSON');
    copy.addEventListener('click', () => {
      const done = () => this.say('Copied.'), fallback = () => {
        if (!this.exp) { this.go(SHARE); }
        this.exp!.focus(); this.exp!.select(); this.say('Selected: press Ctrl+C.');
      };
      try { void navigator.clipboard.writeText(exportText()).then(done, fallback); } catch { fallback(); }
    });
    return copy;
  }

  private sharePage(main: HTMLElement): void {
    const exp = this.exp = h('textarea', 'tune-io'); exp.readOnly = true; exp.rows = 10; exp.value = exportText();
    const imp = h('textarea', 'tune-io'); imp.rows = 6; imp.placeholder = 'Paste a tuning: {"runes.regen": 0.5}';
    const apply = h('button', '', 'Apply');
    apply.addEventListener('click', () => {
      const p = parseOverrides(imp.value);
      if (!p.ok) { this.say(p.error); return; }
      const unknown = Object.keys(p.map).filter((id) => !findTunable(id));
      if (!this.write(p.map)) return;
      if (!this.online) this.say(`Applied ${Object.keys(p.map).length - unknown.length} values.` + (unknown.length ? ` Unknown: ${unknown.join(', ')}` : ''));
    });
    const resetAll = h('button', 'warn', 'Reset all');
    resetAll.addEventListener('click', () => { if (this.resetAll()) this.say('Back to the defaults.'); });
    const line = h('div', 'tune-line'); line.append(apply, resetAll);
    const body = h('div', 'tune-body');
    body.append(h('div', 'tune-k', 'Export (what differs from the defaults)'), exp, this.copyButton(), h('div', 'tune-k', 'Import (replaces the current tuning)'), imp, line);
    main.appendChild(body);
  }

  // ---- URL options (dev-options.ts) ----

  /** The URL options that match `q` (all with none), by group: a control each, its ?key, and its help. False when none do. */
  private optionsPage(root: HTMLElement, q: string): boolean {
    const list = (OPTIONS as readonly DevOption[]).filter((o) => !q || `${o.key} ${o.label} ${o.help}`.toLowerCase().includes(q));
    if (!list.length) return false;
    const body = h('div', 'tune-body'), head = h('div', 'tune-block-head');
    head.append(h('h3', '', 'URL options'));
    body.append(head, h('div', 'tune-hint', 'The same as ?key=value in the address: a change here rewrites it, so a reload keeps it and the address is a link to it. Keys marked ↻ apply on a reload.'));
    const line = h('div', 'tune-line');
    const copy = h('button', '', 'Copy link');
    copy.addEventListener('click', () => {
      try { void navigator.clipboard.writeText(location.href); copy.textContent = 'Copied'; } catch { /* no clipboard */ }
      setTimeout(() => { copy.textContent = 'Copy link'; }, 1200);
    });
    const reload = h('button', 'warn', 'Reload to apply');
    reload.addEventListener('click', () => location.reload());
    line.append(copy, reload);
    body.appendChild(line);
    const heads = new Set<OptionGroup>(), rows: OptRow[] = [];
    for (const o of list) {
      if (!heads.has(o.group)) { heads.add(o.group); body.appendChild(h('div', 'tune-k tune-opt-head', o.group)); }
      rows.push(this.optRow(o, body));
    }
    const block = h('section', 'tune-block'); block.appendChild(body); root.appendChild(block);
    this.opts = { reload, rows };
    this.renderOptions();
    return true;
  }

  /** One option: label, control (checkbox, list or text), its key, and its help underneath. */
  private optRow(o: DevOption, parent: HTMLElement): OptRow {
    const key = o.key as OptionKey;
    const el = h('div', 'tune-opt');
    const label = h('span', 'tune-label', o.label);
    label.title = `?${key}=\n${o.help}`;
    const code = h('code', 'tune-opt-key', `${key}${o.live ? '' : ' ↻'}`);
    code.title = o.live ? 'Applies at once' : 'Applies on a reload';
    let control: HTMLElement;
    let render: () => void;
    if (o.kind === 'flag') {
      const box = h('input'); box.type = 'checkbox';
      box.addEventListener('change', () => setOpt(key, o.defaultOn ? (box.checked ? null : '0') : (box.checked ? '1' : null)));
      control = box;
      render = () => { box.checked = optOn(key); };
    } else if (o.kind === 'choice') {
      const sel = h('select');
      sel.appendChild(new Option('(default)', ''));
      for (const c of o.choices?.() ?? []) sel.appendChild(new Option(c, c));
      sel.addEventListener('change', () => setOpt(key, sel.value || null));
      control = sel;
      render = () => {
        const v = opt(key) ?? '';
        // a value the list doesn't know (typed into the address): show it anyway
        if (v && ![...sel.options].some((x) => x.value === v)) sel.appendChild(new Option(v, v));
        sel.value = v;
      };
    } else if (o.slider) {
      const [min, max, step, dflt] = o.slider, inp = h('input'), out = h('output'), box = h('span');
      inp.type = 'range'; inp.min = String(min); inp.max = String(max); inp.step = String(step); inp.setAttribute('aria-label', o.label);
      inp.addEventListener('input', () => setOpt(key, Number(inp.value) === dflt ? null : inp.value));
      box.append(inp, ' ', out);
      control = box;
      render = () => { out.textContent = opt(key) ?? String(dflt); if (document.activeElement !== inp) inp.value = out.textContent; };
    } else {
      const inp = h('input', 'tune-num tune-opt-text'); inp.type = 'text';
      inp.addEventListener('change', () => setOpt(key, inp.value.trim() || null));
      control = inp;
      render = () => { if (document.activeElement !== inp) inp.value = opt(key) ?? ''; };
    }
    el.append(label, control, code, h('div', 'tune-help', o.help + (o.devOnly ? ' (dev server only)' : '')));
    parent.appendChild(el);
    return { o, el, render: () => { render(); el.classList.toggle('chg', opt(key) !== null); } };
  }

  private renderOptions(): void {
    if (!this.opts) return;
    for (const r of this.opts.rows) r.render();
    const stale = (OPTIONS as readonly DevOption[]).filter((o) => !o.live && changedSinceBoot(o.key as OptionKey));
    this.opts.reload.style.display = stale.length ? '' : 'none';
    this.opts.reload.title = 'Changed: ' + stale.map((o) => o.key).join(', ');
  }
}

/** A knob's value in a "how it works" line. */
function renderRef(k: Knob, el: HTMLElement): void { const v = k.t.get(); el.textContent = fmt(v); el.classList.toggle('chg', v !== k.t.def); }
/** How many of these knobs are changed, after a fold's name. */
const changedIn = (ks: readonly Knob[]): string => { const n = ks.filter((k) => k.t.get() !== k.t.def).length; return n ? ` · ${n} changed` : ''; };
/** Marks a name in a list whose knobs are changed, without moving the names beside it: a click on one may be under way. */
function renderCount(ks: readonly Knob[], el: HTMLElement): void { const n = ks.filter((k) => k.t.get() !== k.t.def).length; el.classList.toggle('chg', n > 0); el.title = n ? `${n} changed` : ''; }
/** How the catalogue's thing of this name works. */
const howNamed = (name: string): readonly HowLine[] => { const s = CATALOGUE.find((x) => x.name === name); return s ? howOf(s) : []; };
const order = (k: Knob): number => (k.blast.size === 'one' ? 0 : k.t.id.startsWith('damage.') || k.t.id === 'combat.healPerLife' || k.t.id === 'combat.channelRate' ? 1 : 2);
const width = (b: Blast): number => (b.size === 'wide' ? 1000 : 0) + b.things.length;

function loadStars(): Set<string> {
  try { const v: unknown = JSON.parse(storage()?.getItem(STARS_KEY) ?? 'null'); if (Array.isArray(v)) return new Set(v.filter((x): x is string => typeof x === 'string')); } catch { /* not ours */ }
  return new Set(STARRED);
}
function saveStars(s: ReadonlySet<string>): void { try { storage()?.setItem(STARS_KEY, JSON.stringify([...s])); } catch { /* the panel works without storage */ } }
function sideSaved(): boolean { try { return storage()?.getItem(SIZE_KEY) === '1'; } catch { return false; } }
function saveSide(on: boolean): void { try { storage()?.setItem(SIZE_KEY, on ? '1' : '0'); } catch { /* the panel works without storage */ } }

function injectTuneStyle(): void {
  if (document.getElementById('tune-panel-css')) return;
  const st = document.createElement('style');
  st.id = 'tune-panel-css';
  st.textContent = `
.tune.tune-panel { width: 400px; }
.tune.tune-panel.wide { inset: 3vh 3vw; width: auto; max-width: 1640px; margin: 0 auto; z-index: 29; border: 1px solid #3a3450; border-radius: 6px; font-size: 14px; padding: 0;
  background: #0e0c16; box-shadow: 0 0 0 100vmax rgba(8, 6, 14, 0.62); display: flex; flex-direction: column; overflow: hidden; }
.tune-panel .tune-head { gap: 10px; flex: none; }
.tune-panel.wide .tune-head { margin: 0; padding: 10px 16px; position: static; }
.tune-panel .tune-title { flex: none; }
.tune-panel.wide .tune-title { font-size: 14px; }
.tune-panel:not(.wide) .tune-head { flex-wrap: wrap; }
.tune-panel:not(.wide) .tune-find { order: 5; flex-basis: 100%; }
.tune-panel:not(.wide) .tune-size { margin-left: auto; }
.tune-state { margin-left: 10px; color: #ffd860; text-transform: none; letter-spacing: 0; font-weight: 400; font-size: 12px; }
.tune .tune-find { flex: 1; min-width: 0; max-width: 560px; margin: 0 auto; background: #0a0810; border: 1px solid #3e3854; border-radius: 4px; padding: 6px 10px; }
.tune .tune-size { flex: none; }
.tune-panel.wide .tune-cols { flex: 1; min-height: 0; display: grid; grid-template-columns: 210px minmax(0, 1fr); }
.tune-rail { display: flex; flex-direction: column; gap: 1px; }
.tune-panel.wide .tune-pick { display: none; }
.tune-panel:not(.wide) .tune-rail .grp { display: none; }
.tune-pick { min-width: 0; flex: 1; }
.tune .tune-tabb:hover { background: #1c1830; border-color: transparent; }
.tune-panel.wide .tune-rail { overflow-y: auto; padding: 10px 8px 20px; border-right: 1px solid #241f34; background: #12101c; }
.tune-panel:not(.wide) .tune-rail { flex-direction: row; gap: 4px; padding: 8px 0 0; }
.tune .tune-tabb { display: flex; align-items: baseline; text-align: left; background: none; border-color: transparent; border-left: 2px solid transparent; padding: 6px 8px; color: #cfc9dc; }
.tune .tune-tabb.on, .tune .tune-tabb.on:hover { background: #2a2440; border-color: transparent; border-left-color: #ffd860; color: #fff; }
.tune-panel .tune-tabb .tune-count { padding-left: 6px; }
.tune-rail .tune-k { padding: 12px 8px 4px; }
.tune-rail .shut { display: none; }
.tune-panel.wide .tune-away { color: #a39cb8; font-size: 12px; margin-top: 6px; }
.tune-panel.wide .tune-rail .off { color: #a39cb8; }
.tune-picks { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 7px 14px; align-items: baseline; padding: 12px 0; border-bottom: 1px solid #241f34; }
.tune-panel:not(.wide) .tune-picks { grid-template-columns: 1fr; gap: 3px; }
.tune-pickrow { display: flex; flex-wrap: wrap; gap: 5px; }
.tune .tune-chip { padding: 3px 9px; border-radius: 12px; background: #1a1726; border-color: #2a2540; color: #a39cb8; font-size: 12px; }
.tune .tune-chip b { font-weight: 600; font-size: 13px; color: #e8e2f4; }
.tune .tune-chip:hover { border-color: #6a5a90; } .tune .tune-chip.on { background: #2a2440; border-color: #ffd860; } .tune .tune-chip.on b { color: #ffd860; }
.tune .tune-chip { position: relative; }
.tune .tune-chip.chg::after { content: ''; position: absolute; top: -2px; right: 2px; width: 8px; height: 8px; border-radius: 50%; background: #ffd860; }
.tune .tune-fold { border: 0; background: none; padding: 0; font: inherit; color: #a39cb8; } .tune .tune-fold:hover { color: #fff; }
.tune-right { min-width: 0; display: flex; flex-direction: column; }
.tune-panel.wide .tune-right { min-height: 0; }
.tune-right .tune-msg { padding: 8px 0 0; color: #ffd860; font-size: 13px; }
.tune-panel.wide .tune-right .tune-msg { padding: 10px 20px 0; }
.tune-panel.wide .tune-main { flex: 1; overflow-y: auto; overscroll-behavior: contain; padding: 6px 20px 40px; scrollbar-color: #3a3450 transparent; }
.tune-lead { padding: 18px 0 6px; color: #cfc9dc; max-width: 60ch; }
.tune-block { padding: 14px 0 4px; }
.tune-block-head { display: flex; align-items: baseline; gap: 10px; padding-bottom: 6px; }
.tune-block h3 { margin: 0; font-size: 15px; font-weight: 650; color: #ffd860; }
.tune-panel .tune-block .tune-k { font-size: 12px; }
.tune-how { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 3px 14px; margin: 0 0 10px; padding: 8px 12px; border-left: 2px solid #6a5a90; background: #15121f; color: #cfc9dc; line-height: 1.5; }
.tune-panel.wide .tune-how { max-width: 100ch; }
.tune-main > .tune-how { margin: 14px 0 2px; }
.tune-how dt { color: #a39cb8; } .tune-how dd { margin: 0; }
.tune .tune-ref { display: inline; border: 0; background: none; padding: 0; font: inherit; color: #e8e2f4; text-align: left; border-bottom: 1px dotted #6a5a90; border-radius: 0; }
.tune .tune-ref:hover { color: #fff; border-bottom-color: #ffd860; }
.tune-ref b { font-weight: 650; color: #8ec8f0; } .tune-ref b.chg { color: #ffd860; }
.tune-grid { display: grid; grid-template-columns: 1fr; gap: 8px; }
.tune-panel.wide .tune-grid { grid-template-columns: repeat(auto-fill, minmax(370px, 1fr)); gap: 10px; }
.tune-knob { background: #1a1726; border: 1px solid #2a2540; border-radius: 5px; padding: 8px 12px 9px; min-width: 0; display: flex; flex-direction: column; }
.tune-knob.chg { border-color: #8a7230; background: #211c26; }
.tune-knob.off > :not(.tune-foot) { opacity: 0.55; }
.tune-top { display: flex; align-items: center; gap: 6px; }
.tune .tune-star { border: 0; background: none; padding: 0; width: 16px; color: #9a94b0; font-size: 14px; line-height: 1; }
.tune .tune-star.on, .tune .tune-star:hover { color: #ffd860; background: none; }
.tune-name { flex: 1; min-width: 0; font-weight: 600; overflow-wrap: anywhere; }
.tune .tune-was { border: 0; background: none; padding: 0 2px; color: #ffd860; font-size: 12px; white-space: nowrap; }
.tune .tune-was:empty { display: none; }
.tune-panel .tune-num { width: 76px; font-size: 13px; padding: 3px 6px; }
.tune-knob.chg .tune-num { color: #ffd860; border-color: #8a7230; }
.tune-knob .tune-range { display: block; height: 18px; margin: 4px 0 3px; }
.tune-what { color: #cfc9dc; line-height: 1.4; }
.tune .tune-with { align-self: flex-start; text-align: left; border: 0; background: none; padding: 5px 0 0; font-size: 12px; color: #a39cb8; }
.tune .tune-with:hover { color: #fff; }
.tune-with b { font-weight: 600; color: #cfc9dc; }
.tune-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin-top: auto; padding-top: 7px; font-size: 12px; color: #a39cb8; }
.tune .tune-reach { text-align: left; background: none; padding: 1px 7px; border-radius: 10px; border-color: #3e3854; color: #cfc9dc; }
.tune .tune-reach:disabled { cursor: default; border-color: transparent; padding-left: 0; }
.tune-reach b { font-weight: 700; }
.tune-reach span { color: #a39cb8; }
.tune-reach.one b { color: #8ee070; } .tune-reach.some b { color: #8ec8f0; } .tune-reach.wide b { color: #ff9a6a; }
.tune .tune-reach.wide { border-color: #6a4430; }
.tune-off { color: #ff9a6a; }
.tune-things { margin-top: 8px; padding-top: 7px; border-top: 1px solid #2a2540; font-size: 12px; line-height: 1.5; color: #a39cb8; }
.tune-things b { color: #cfc9dc; font-weight: 600; }
.tune-things .mine { color: #ffd860; }
.tune .tune-more { margin-top: 8px; }
.tune-panel.wide .tune-opt { max-width: 760px; grid-template-columns: minmax(0, 1fr) 200px 120px; row-gap: 3px; padding: 6px; }
.tune-panel .tune-hint { color: #a39cb8; }
.tune-panel.wide .tune-hint { font-size: 12.5px; }
.tune-panel.wide .tune-help { font-size: 12.5px; color: #a39cb8; }
.tune-panel.wide .tune-io, .tune-panel.wide .tune-body { max-width: 760px; }
`;
  document.head.appendChild(st);
}

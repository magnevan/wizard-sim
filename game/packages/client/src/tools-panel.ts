/**
 * The tools panel (F3, or the Tools button): cheats, time, spawning, waves, and sections other parts
 * of the client add (the Network test). The shell is debug-panel.ts.
 *
 * A cheat (sim cheats.ts) is for one player or everyone. Offline it edits the world at once, from outside step(), so a run
 * that used one no longer replays from its inputs: the Stats panel then says "dev-edited". Online, anyone in the match may
 * use them: it goes out in this player's input, so every page runs it on the same tick. Time (pause, step, speed) is
 * offline only, and so is the director drill (it puts rules of its own on the world, which no other page would have).
 * While the panel is open: N spawns the chosen enemy at the cursor, P pauses, `.` steps one tick.
 */
import { onOption, optOn, setOpt } from './dev-options';
import { perkOf } from './art/perks';
import {
  ARCH, ARCHETYPES, CHEAT, KEYED_EL, MAX_SEATS, applyCheat, devDirectorDrill, elementName, runeCap, runesOf, EL, ONCE_LENT, OWNS, POCKET, pocketBit, POCKETS, WEARS, WEAR_POCKET, seatHas, WEAR_SLOTS, N_PU, PU, wears, type Cheat, type World, TIRED,
} from '@wizard-sim/sim';
import { EL as RAMP } from './art/px';
import type { ViewCamera } from './game-view';
import { DebugPanel, h, panelSection, renderFlags } from './debug-panel';
import type { PanelButton } from './panel-bar';

const SCALES = [0.25, 0.5, 1, 2];
/** The cheats that stay on, with their CHEAT bit and what turns each on and off. */
const HELD = [
  { label: 'Infinite runes', bit: CHEAT.infinite, on: 'infinite', off: 'finite' },
  { label: 'God mode', bit: CHEAT.god, on: 'god', off: 'mortal' },
] as const;
/** Steps between two looks at the world, for what the panel shows of it (another player may have changed it). */
const SYNC_STEPS = 10;

export class ToolsPanel extends DebugPanel {
  timeScale = 1;
  paused = false;
  /** A cheat changed the world outside step(): the replay no longer reproduces this run. */
  devEdited = false;
  /** Online play (netplay.ts): cheats go out through `send` while this says so. */
  online: () => boolean = () => false;
  /** Online: puts a cheat in this player's next input. */
  send: (c: Cheat) => void = () => {};
  /** What to call the player in a seat. */
  nameOf: (seat: number) => string = (seat) => `Player ${seat + 1}`;
  /** Who the cheats are for: a seat, or undefined for everyone. */
  private who: number | undefined = undefined;
  /** Refreshes what the panel shows of the world. */
  private syncs: (() => void)[] = [];
  private sinceSync = 0;
  private steps = 0;
  private arch = 1;
  /** Where added sections go (null until built). */
  private toolsEnd: Element | null = null;
  private extra: { label: string; fill: (body: HTMLElement) => void }[] = [];
  private el: Record<'msg' | 'pause' | 'flags', HTMLElement> | null = null;
  private scaleBtns: HTMLButtonElement[] = [];
  /** `cursor`: the pointer's last place over the canvas (screen px), for N's spawn. */
  constructor(button: PanelButton, private world: World, private camera: ViewCamera, private cursor: () => { x: number; y: number } | null) {
    super(button);
    addEventListener('keydown', (e) => {
      if (!this.isOpen || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyN') this.spawn();
      else if (this.online()) return;
      else if (e.code === 'KeyP') this.setPaused(!this.paused);
      else if (e.code === 'Period') this.stepOnce();
    });
  }

  /** Steps queued by single-step while paused; the loop runs them and they reset. */
  takeSteps(): number { const n = this.steps; this.steps = 0; return n; }

  /** After every sim step: show what it changed. */
  afterStep(): void { if (this.isOpen && ++this.sinceSync >= SYNC_STEPS) this.sync(); }

  /** For the Stats panel's flags. */
  flags(): string {
    return (this.devEdited ? '  dev-edited' : '') +
      (this.paused ? '  paused' : this.timeScale !== 1 ? `  ${this.timeScale}×` : '');
  }

  /** A section another part of the client fills (the Network test), placed after the tools. */
  addSection(label: string, fill: (body: HTMLElement) => void): void {
    this.extra.push({ label, fill });
    if (this.toolsEnd) this.placeSection(this.extra[this.extra.length - 1]);
  }

  // ---- actions ----

  private say(text: string): void { if (this.el) this.el.msg.textContent = text; }
  private sync(): void { this.sinceSync = 0; for (const f of this.syncs) f(); }
  private cheat(c: Cheat): void {
    if (this.online()) { this.send(c); return; }
    applyCheat(this.world, c);
    this.edited();
  }
  private edited(): void { this.devEdited = true; this.renderFlags(); this.sync(); }
  /** The seats the cheats are for, of those playing. */
  private seats(): number[] {
    return Array.from({ length: MAX_SEATS }, (_, s) => s).filter((s) => this.world.seats.active[s] && (this.who ?? s) === s);
  }
  private setPaused(p: boolean): void { this.paused = p; this.renderTime(); }
  private stepOnce(): void { this.setPaused(true); this.steps++; }

  private spawn(what: 'spawn' | 'ally' | 'drill' = 'spawn'): void {
    const w = this.world;
    let x = w.bodies.x[0] + 3, y = w.bodies.y[0];
    const c = this.cursor();
    if (c) ({ x, y } = this.camera.screenToWorld(c.x, c.y));
    // the list's 0 is the training dummy, which is no archetype
    if (what !== 'drill') { this.cheat({ do: what === 'spawn' && !this.arch ? 'dummy' : what, arg: this.arch, x, y }); return; }
    if (this.online()) { this.say('The director drill works offline only.'); return; }
    const hx = w.dims.w / 2 - 0.6, hy = w.dims.h / 2 - 0.6;
    devDirectorDrill(w, Math.max(-hx, Math.min(hx, x)), Math.max(-hy, Math.min(hy, y)));
    this.edited();
  }

  protected override onOpen(): void { this.say(''); this.renderTime(); this.sync(); }

  // ---- building ----

  protected fill(root: HTMLDivElement): void {
    const flags = h('div', 'tune-flags');
    const msg = h('div', 'tune-msg');
    const pause = h('button', '', 'Pause');
    root.append(flags, msg);
    this.el = { msg, pause, flags };

    const act = (label: string, fn: () => Cheat, tip = '') => { const b = h('button', '', label); if (tip) b.title = tip; b.addEventListener('click', () => this.cheat(fn())); return b; };
    /** A cheat for whoever is picked. */
    const forWho = (label: string, what: Cheat['do'], tip = '') => act(label, () => ({ do: what, who: this.who }), tip);
    const measure = h('label', 'tune-check'), ruler = h('input');
    ruler.type = 'checkbox';
    ruler.addEventListener('change', () => setOpt('ruler', ruler.checked ? '1' : null));
    measure.title = 'Rings round your wizard every 4 u, and a line to the cursor with its length. Only on your screen';
    measure.append(ruler, document.createTextNode('Ruler (distances in u)'));
    panelSection('View', true, root).appendChild(measure);
    const rulerSync = () => { ruler.checked = optOn('ruler'); };
    this.syncs.push(rulerSync); onOption('ruler', rulerSync);
    this.fillCheats(panelSection('Cheats', true, root), forWho);
    this.fillRunes(panelSection('Runes', true, root), forWho);

    this.fillItems(panelSection('Items', true, root));

    const timeB = panelSection('Time', true, root);
    const time = h('div', 'tune-line');
    for (const s of SCALES) {
      const b = h('button', 'seg', `${s}×`);
      b.addEventListener('click', () => { this.timeScale = s; this.renderTime(); });
      this.scaleBtns.push(b); time.appendChild(b);
    }
    pause.title = 'P while the panel is open';
    pause.addEventListener('click', () => this.setPaused(!this.paused));
    const stepB = h('button', '', 'Step'); stepB.title = 'One tick (. while the panel is open)';
    stepB.addEventListener('click', () => this.stepOnce());
    time.append(pause, stepB);
    timeB.appendChild(time);
    const timeHint = h('div', 'tune-hint', 'Time runs for everyone in a match: these work offline only.');
    timeB.appendChild(timeHint);
    this.syncs.push(() => {
      const on = this.online();
      timeHint.style.display = on ? '' : 'none'; drillB.disabled = on;
      for (const b of [...this.scaleBtns, pause, stepB]) b.disabled = on;
    });

    const enemies = panelSection('Enemies and waves', true, root);
    const sp = h('div', 'tune-line');
    const sel = h('select');
    ARCHETYPES.forEach((a, i) => { if (i === 0 || a.sight || i === ARCH.iceWall || i === ARCH.warlord || i === ARCH.vidar || i === ARCH.pupil || i === ARCH.sunpriest || i === ARCH.mirror || a.staged) return; const o = h('option', '', a.name); o.value = String(i); sel.appendChild(o); });
    const dummy = h('option', '', 'Training dummy (never dies)'); dummy.value = '0'; sel.appendChild(dummy);
    sel.value = String(this.arch);
    sel.addEventListener('change', () => { this.arch = Number(sel.value); });
    const spawnB = h('button', '', 'Spawn at cursor'); spawnB.title = 'N while the panel is open'; spawnB.dataset.cheat = 'spawn';
    spawnB.addEventListener('click', () => this.spawn());
    sp.append(h('span', 'tune-k', 'Enemy'), sel, spawnB);
    const allyB = h('button', '', 'Spawn ally soldier'); allyB.title = 'A soldier on your side at the cursor: goblins go for him, he fights them, your heals and blows reach him';
    allyB.addEventListener('click', () => this.spawn('ally'));
    const drillB = h('button', '', 'Director drill'); drillB.title = 'Walk B in miniature at the cursor: a soldier set on by a scrum, more goblins busy nearby; come near and one goblin per wizard peels off, the busy ones turn on you after 3 s in view or a hit (sim director-drill.ts). View › Enemy orders (?orders=1) shows each one\'s group and order';
    drillB.addEventListener('click', () => this.spawn('drill'));
    const al = h('div', 'tune-line'); al.append(h('span', 'tune-k', 'Ally'), allyB, drillB);
    enemies.append(sp, al);

    const wv = h('div', 'tune-line');
    const wn = h('input', 'tune-num'); wn.type = 'number'; wn.min = '1'; wn.step = '1'; wn.value = '1';
    wv.append(h('span', 'tune-k', 'Wave'), wn,
      act('Start', () => ({ do: 'wave', arg: Math.max(1, Math.min(255, Math.floor(Number(wn.value)) || 1)) }), 'Clears the field, then wave N after a 2 s lull'),
      act('Skip lull', () => ({ do: 'skipLull' })),
      act('Stop', () => ({ do: 'stopWaves' }), 'Stops the wave director; enemies stay'));
    enemies.appendChild(wv);
    if (this.world.run) {
      // Survive: a new run, or a power-up without walking to an altar.
      const sv = h('div', 'tune-line');
      const pu = h('select');
      for (let k = 1; k < N_PU; k++) { const o = h('option', '', perkOf(k, k === PU.deepEl ? EL.fire : 0).name); o.value = String(k); pu.appendChild(o); }
      sv.append(h('span', 'tune-k', 'Survive'), act('New run', () => ({ do: 'newRun' }), 'Starts a new run now (Space does it on the run-over screen)'),
        pu, act('Give', () => ({ do: 'powerUp', who: this.who, arg: Number(pu.value) }), 'Whoever is picked under Cheats takes this power-up now'));
      enemies.appendChild(sv);
    }
    this.toolsEnd = root.lastElementChild!;
    for (const x of this.extra) this.placeSection(x);
  }

  /** Who the cheats are for (when more than one plays), and the ones about their life and runes. */
  private fillCheats(body: HTMLElement, forWho: (label: string, what: Cheat['do'], tip?: string) => HTMLButtonElement): void {
    const pick = h('div', 'tune-line');
    const seats = [undefined, ...Array.from({ length: MAX_SEATS }, (_, s) => s)].map((seat) => {
      const b = h('button', 'seg'); b.dataset.who = seat === undefined ? 'all' : String(seat);
      b.addEventListener('click', () => { this.who = seat; this.sync(); });
      return { seat, b };
    });
    pick.append(h('span', 'tune-k', 'For'), ...seats.map((x) => x.b));
    const toggles = h('div', 'tune-line');
    const boxes = HELD.map((c) => {
      const lab = h('label', 'tune-check'), box = h('input');
      box.type = 'checkbox'; box.dataset.cheat = c.on;
      box.addEventListener('change', () => this.cheat({ do: box.checked ? c.on : c.off, who: this.who }));
      lab.append(box, document.createTextNode(c.label));
      toggles.appendChild(lab);
      return { ...c, box };
    });
    const once = h('div', 'tune-line');
    once.append(forWho('Refill runes', 'refill'), forWho('Heal', 'heal', 'Full health, on their feet, no burn, chill or stun'), forWho('Clear enemies', 'clear', 'Every enemy, ally and spawned dummy, whoever is picked'));
    // (only where wizards tire: the roads through the wilds)
    const tired = h('div', 'tune-line');
    tired.append(h('span', 'tune-k', 'Tiredness'), ...(['Rested', 'Tired', 'Exhausted'] as const).map((label, k) => {
      const b = h('button', '', label); b.dataset.cheat = `tire-${label.toLowerCase()}`;
      b.addEventListener('click', () => this.cheat({ do: 'tire', who: this.who, arg: [0, Math.ceil(TIRED.from * 100), Math.ceil(TIRED.exhausted * 100)][k] }));
      return b;
    }));
    body.append(pick, toggles, once, tired);
    this.syncs.push(() => { tired.style.display = this.world.tired ? '' : 'none'; });
    this.syncs.push(() => {
      const w = this.world;
      if (this.who !== undefined && !w.seats.active[this.who]) this.who = undefined;
      pick.style.display = w.seats.active.reduce((n, v) => n + v, 0) > 1 ? '' : 'none';
      for (const { seat, b } of seats) {
        b.textContent = seat === undefined ? 'Everyone' : this.nameOf(seat);
        b.style.display = seat === undefined || w.seats.active[seat] ? '' : 'none';
        b.classList.toggle('on', seat === this.who);
      }
      const on = this.seats();
      for (const { bit, box } of boxes) {
        const n = on.filter((s) => w.cheats.flags[s] & bit).length;
        box.checked = n > 0 && n === on.length; box.indeterminate = n > 0 && n < on.length;
      }
    });
  }

  /** What whoever is picked has of each element, with - and + for each. */
  private fillRunes(body: HTMLElement, forWho: (label: string, what: Cheat['do'], tip?: string) => HTMLButtonElement): void {
    const grid = h('div', 'tune-runes');
    for (let id = 1; id <= KEYED_EL; id++) {
      const el = elementName(id), name = h('span', '', el[0].toUpperCase() + el.slice(1)), count = h('b');
      const step = (label: string, what: 'give' | 'take', verb: string) => {
        const b = h('button', '', label); b.title = `${verb} one ${el} rune`; b.dataset.rune = `${what}-${el}`;
        b.addEventListener('click', () => this.cheat({ do: what, who: this.who, arg: id }));
        return b;
      };
      const less = step('−', 'take', 'Take away'), more = step('+', 'give', 'Give');
      name.style.color = RAMP[el][1];
      if (id === EL.shield) name.title = 'Shield is Concentration: each rune here is a quarter of the full bar';
      if (id === EL.sigil) name.title = 'Sigil is Bindings: how many things you can hold at once';
      grid.append(name, less, count, more);
      this.syncs.push(() => {
        const w = this.world, on = this.seats(), has = on.map((s) => Math.floor(runesOf(w, s, id)));
        const lo = Math.min(...has), hi = Math.max(...has);
        count.textContent = lo === hi ? String(lo) : `${lo}–${hi}`;
        count.classList.toggle('chg', on.some((s) => runesOf(w, s, id) !== runesOf(w, s, id, true)));
        less.disabled = hi <= 0; more.disabled = on.every((s) => runesOf(w, s, id) >= runeCap(w, s, id));
      });
    }
    const line = h('div', 'tune-line');
    line.append(forWho('All runes', 'allRunes', 'Every element at its full size'), forWho('No runes', 'noRunes'),
      forWho('Reset', 'usualRunes', 'What the level itself has given so far'));
    body.append(grid, line);
  }

  /** The items whoever is picked has, on loan from here: ordinary or perfect. */
  private fillItems(body: HTMLElement): void {
    const hint = h('div', 'tune-hint');
    body.appendChild(hint);
    this.syncs.push(() => { hint.textContent = this.world.items ? `Yours for this game only. You wear the first ${WEAR_SLOTS} at once, the rest you can put on by a camp’s fire. A crown from here has all its jewels.` : 'Only on the roads through the wilds.'; });
    WEARS.forEach((item, k) => {
      const line = h('div', 'tune-line'), name = h('span', '', item.name);
      name.style.flex = '1'; name.title = item.says[0];
      const buttons = ([['Off', OWNS.none, 'Only what they really own'], ['Ordinary', OWNS.plain, item.says[0]], ['Perfect', OWNS.perfect, item.says[1]]] as const).map(([label, level, tip]) => {
        const b = h('button', '', label); b.title = tip; b.dataset.cheat = `item-${item.id}-${level}`;
        b.addEventListener('click', () => { this.cheat({ do: 'wear', who: this.who, arg: k * 4 + level }); this.sync(); });
        return { b, level };
      });
      line.append(name, ...buttons.map((x) => x.b)); body.appendChild(line);
      this.syncs.push(() => {
        const w = this.world, on = this.seats(), has = (s: number): number => seatHas(w, s, k);
        for (const { b, level } of buttons) { b.disabled = !w.items; b.classList.toggle('on', on.length > 0 && on.every((s) => has(s) === level)); }
        name.style.color = on.some((s) => wears(w, s, item.id)) ? '#ffd860' : '';
      });
    });
    const line = h('div', 'tune-line'), name = h('span', '', 'To use once'); name.style.flex = '1';
    const lent = (k: number): boolean => this.seats().some((s) => ((this.world.items?.once[s] ?? 0) >> ONCE_LENT) & pocketBit(k));
    const things = Object.values(POCKET), buttons = things.map((k) => {
      const b = h('button', '', POCKETS[k]!.name.replace(/^A /, '')); b.title = `${POCKETS[k]!.says}. One to try, besides what they really carry`; b.dataset.cheat = `once-${k}`;
      b.addEventListener('click', () => { this.cheat({ do: 'wear', who: this.who, arg: WEAR_POCKET * 4 + things.reduce((bits, q) => bits | (lent(q) !== (q === k) ? pocketBit(q) : 0), 0) }); this.sync(); });
      return b;
    });
    line.append(name, ...buttons); body.appendChild(line);
    this.syncs.push(() => buttons.forEach((b, n) => { b.disabled = !this.world.items; b.classList.toggle('on', lent(things[n])); }));
  }

  private placeSection(x: { label: string; fill: (body: HTMLElement) => void }): void {
    const holder = document.createElement('div');
    const body = panelSection(x.label, false, holder);
    const det = holder.firstElementChild!;
    this.toolsEnd!.after(det);
    this.toolsEnd = det;
    x.fill(body);
  }

  // ---- rendering ----

  private renderTime(): void {
    if (!this.el) return;
    this.scaleBtns.forEach((b, k) => b.classList.toggle('on', SCALES[k] === this.timeScale));
    this.el.pause.textContent = this.paused ? 'Resume' : 'Pause';
    this.el.pause.classList.toggle('on', this.paused);
    this.renderFlags();
  }

  private renderFlags(): void { if (this.el) renderFlags(this.el.flags, this.flags()); }
}

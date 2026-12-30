/**
 * The page after a land: over the dark and the loading screen while the next land loads (and as long as they like after),
 * it says how the last one went: what stood out, awards among friends, the numbers in short, and panels to look closer.
 * The next land waits until "Go on". Loaded on first use (main3d.ts). What it says is after-land-model.ts's.
 * why: design/2026-12-30-the-page-after-a-land
 */
import { SIM_HZ } from '@wizard-sim/sim';
import { TEAMS } from './art/px';
import { PAINTS, badge, face, shapeIcon } from './after-land-art';
import { EL_NAMES, N, awards, cap, clock, core, esc, findings, guard, type Run, type Seat, type Spell } from './after-land-model';
import type { PastRun } from './run-history';

const HUD = `${import.meta.env.BASE_URL}hud/`;
const CSS = `
.al { --bg: #160d1d; --pan: #22112a; --ink: #f3e6cc; --dim: #c3b193; --dealt: #c08420; --taken: #8f6bd6; position: fixed; inset: 0; z-index: 42; overflow: hidden auto; background: var(--bg); color: var(--ink); color-scheme: dark; padding-bottom: 104px; cursor: default; user-select: none; outline: none;
  font: 17px/1.45 'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif; animation: al-in 0.6s ease-out; }
@keyframes al-in { from { opacity: 0; } }
.al.gone { opacity: 0; transition: opacity 0.35s; pointer-events: none; }
.al * { box-sizing: border-box; min-width: 0; }
.al h1, .al h2, .al h3, .al p { margin: 0; }
.al h3 { font-size: 18px; } .al h1 { font-size: clamp(32px, 4.4vw, 50px); line-height: 1.05; text-shadow: 0 3px 6px #000, 0 0 30px #000; }
.al h2 { font-size: 24px; line-height: 1.15; color: #ffe2a0; margin-bottom: 12px; }
.al button { font: inherit; color: inherit; cursor: pointer; min-height: 42px; }
.al :focus-visible { outline: 3px solid #ffe08a; outline-offset: 2px; }
.al .wrap { max-width: 1240px; margin: auto; padding-inline: 16px; }
.al .hero { position: relative; isolation: isolate; padding: clamp(16px, 2.2vw, 26px) 0 20px; overflow: hidden; }
.al .bg { position: absolute; inset: 0; z-index: -1; background: linear-gradient(#3a2145, transparent) center / cover; -webkit-mask-image: linear-gradient(#000 45%, transparent); mask-image: linear-gradient(#000 45%, transparent); }
.al .bg::after { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, #160d1dcc, #160d1d55 60%, #160d1d22); }
.al .time { font-size: 19px; text-shadow: 0 1px 4px #000, 0 0 14px #000; margin-top: 6px; }
.al .who { display: flex; flex-wrap: wrap; gap: 10px 18px; margin-top: 14px; }
.al .who div, .al .tag { display: flex; align-items: center; gap: 9px; font-weight: 700; text-shadow: 0 1px 4px #000; overflow-wrap: anywhere; }
.al .face { width: 52px; height: 52px; border-radius: 50%; border: 3px solid var(--c); flex: none; display: block; } .al .face.s { width: 28px; height: 28px; border-width: 2px; }
.al .high { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; margin-top: 20px; }
.al .card { position: relative; border: 20px solid transparent; border-image: url(${HUD}frame.webp) 60 100 fill / 20px 33px; padding: 2px 14px 6px; text-align: center; display: flex; flex-direction: column; align-items: center; }
.al .bdg { width: 58px; height: 58px; margin-bottom: 4px; flex: none; filter: drop-shadow(0 3px 3px #0009); }
.al .card b { font-size: 38px; line-height: 1; color: #ffe2a0; text-shadow: 0 2px 3px #000; }
.al .card h3 { font-size: 19px; line-height: 1.15; margin: 5px 0; } .al .card p { font-size: 15.5px; line-height: 1.35; color: var(--dim); }
.al .by { position: absolute; top: 0; right: 6px; }
.al .shp { width: 30px; height: 30px; flex: none; } .al .shp path { fill: none; stroke: #ffd98a; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
.al .box { background: var(--pan); border: 2px solid #a8652f; border-radius: 14px; box-shadow: inset 0 0 0 1px #2c1206, inset 0 0 0 3px #4b2614; padding: 18px clamp(12px, 2.2vw, 24px) 20px; margin-top: 20px; }
.al .core { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 14px 18px; margin: 0; }
.al .core dt { font-size: 15px; color: var(--dim); } .al .core dd { flex-wrap: wrap; margin: 0; font-size: 25px; line-height: 1.15; font-weight: 700; display: flex; gap: 7px; align-items: center; }
.al .core small { display: block; font-size: 14.5px; color: var(--dim); line-height: 1.3; } .al .core img { width: 30px; height: 30px; }
.al .tag { margin-bottom: 10px; }
.al .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 26px 40px; } .al .pair .core { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.al .aw { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px 22px; }
.al .aw > div { display: grid; grid-template-columns: 52px 1fr; gap: 0 12px; align-items: start; }
.al .aw h3 { font-size: 19px; line-height: 1.15; color: #ffe2a0; } .al .aw p { font-size: 15px; line-height: 1.3; overflow-wrap: anywhere; }
.al .bar { display: grid; grid-template-columns: 1fr 62px; gap: 8px; align-items: center; font-size: 15px; line-height: 1.2; }
.al .bar i { display: block; height: 9px; border-radius: 0 4px 4px 0; background: var(--c, var(--dealt)); min-width: 2px; } .al .bar i.none { visibility: hidden; } .al .bar span { text-align: right; font-variant-numeric: tabular-nums; }
.al .lead { font-size: 18px; } .al .lead b { font-size: 34px; line-height: 1; color: #ffe2a0; margin-right: 4px; }
.al .stack { display: flex; gap: 2px; height: 20px; margin: 8px 0; } .al .stack i { min-width: 3px; border-radius: 3px; } .al .thr { background: #5a3b55; }
.al .key { display: flex; flex-wrap: wrap; gap: 2px 18px; font-size: 15px; color: var(--dim); } .al .key span { display: flex; align-items: center; gap: 7px; } .al .key i { width: 11px; height: 11px; border-radius: 3px; }
.al .tale { list-style: none; margin: 14px 0 18px; padding: 0; display: grid; gap: 10px; } .al .tale li { display: grid; grid-template-columns: 34px 1fr; gap: 12px; font-size: 16px; line-height: 1.35; color: var(--dim); } .al .tale b { color: var(--ink); } .al .tale .bdg { width: 34px; height: 34px; margin: 0; }
.al .tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 16px; border-bottom: 1px solid #5b3a2a; padding-bottom: 10px; }
.al .tabs button, .al .chips button { flex: none; background: none; border: 1px solid transparent; border-radius: 9px; padding: 4px 13px; color: var(--dim); }
.al .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; } .al .chips:empty { display: none; } .al .chips button { border-color: #5b3a2a; font-size: 15px; display: flex; align-items: center; gap: 7px; }
.al [aria-pressed=true], .al [aria-selected=true] { background: #4a2a1c !important; border-color: #c98a3c !important; color: #ffe9b8 !important; }
.al table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.al th { font-size: 14.5px; font-weight: 400; color: var(--dim); text-align: right; padding: 0; } .al th button { background: none; border: 0; padding: 4px 6px; font-size: 14.5px; color: inherit; width: 100%; text-align: inherit; }
.al th[aria-sort] button { color: #ffe2a0; text-decoration: underline; text-underline-offset: 4px; }
.al th:first-child, .al td:first-child { text-align: left; } .al td { border-top: 1px solid #42283a; padding: 7px 6px; text-align: right; }
.al .sp { display: flex; flex-wrap: wrap; align-items: center; gap: 3px 8px; line-height: 1.15; }
.al td .u { display: grid; grid-template-columns: 1fr auto; gap: 8px; align-items: center; } .al td .u i { height: 9px; border-radius: 0 4px 4px 0; background: var(--dealt); justify-self: start; }
.al td .u.help i { background: #4d9a4a; } .al td .u.held i { background: #a58a1c; } .al .u small { color: var(--dim); }
.al .runes { display: inline-flex; flex: none; } .al .runes img { width: 26px; height: 26px; } .al .runes img + img { margin-left: -5px; }
.al .mx { background: none; border: 0; padding: 0 4px; color: #d9a86a; font-size: 14px; text-decoration: underline; text-underline-offset: 3px; min-height: 32px; }
.al .mixes { display: flex; flex-wrap: wrap; gap: 4px 16px; padding: 4px 0 2px; color: var(--dim); } .al .mixes > span { display: flex; align-items: center; gap: 5px; }
.al .note { font-size: 15px; color: var(--dim); margin-top: 12px; max-width: 70ch; }
.al .two { display: grid; grid-template-columns: 1fr 1fr; gap: 26px 36px; } .al .two h3 { margin-bottom: 8px; } .al .two.one { grid-template-columns: minmax(0, 760px); }
.al .row { display: grid; grid-template-columns: 148px 1fr; gap: 10px; align-items: center; padding: 4px 0; font-size: 16px; line-height: 1.15; overflow-wrap: anywhere; }
.al .row .n { display: flex; gap: 8px; align-items: center; } .al .row .n img { width: 26px; height: 26px; }
.al .tl { display: block; width: 100%; height: 270px; touch-action: pan-y; } .al .tl text { fill: var(--dim); font-size: 14px; font-family: inherit; }
.al .read { min-height: 24px; font-size: 16px; }
.al .more { background: #331a35; border: 1px solid #7b4d3a; border-radius: 9px; padding: 4px 16px; margin-top: 12px; }
.al .load { position: fixed; inset: auto 0 0; background: #0b0710; border-top: 2px solid #a8652f; padding: 10px 0 max(12px, env(safe-area-inset-bottom, 0px)); z-index: 5; }
.al .load .wrap { display: grid; grid-template-columns: 1fr auto; gap: 4px 18px; align-items: center; } .al .load p { font-size: 16px; line-height: 1.25; }
.al .track { height: 12px; border-radius: 7px; background: #2b1830; border: 1px solid #7b4d2c; overflow: hidden; } .al .track i { display: block; height: 100%; background: linear-gradient(#ffd86a, #d98a1f); transform: scaleX(0); transform-origin: 0 0; transition: transform 0.8s ease-out; }
.al .go { grid-row: 1 / 3; grid-column: 2; background: linear-gradient(#ffd766, #d98d23); color: #2b1206; font-weight: 700; border: 2px solid #6d3317; border-radius: 10px; padding: 8px 24px; min-height: 50px; font-size: 18px; } .al .go:disabled { background: #3a2536; color: #b8a48c; cursor: default; }
@media (max-width: 900px) { .al .high, .al .aw { grid-template-columns: 1fr 1fr; } .al .pair { grid-template-columns: 1fr; } .al .core { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 600px) { .al { font-size: 16px; } .al .high { gap: 8px; } .al .bdg { width: 48px; height: 48px; } .al .by { top: 0; right: 0; } .al .by .face { width: 24px; height: 24px; } .al .card { border-width: 14px; border-image-width: 14px 23px; padding: 0 9px 4px; } .al .card b { font-size: 33px; } .al .card h3 { font-size: 17.5px; } .al .card p { font-size: 14.5px; }
  .al .core { grid-template-columns: 1fr 1fr; } .al .core dd { font-size: 21px; } .al .aw, .al .two { grid-template-columns: 1fr; } .al .row { grid-template-columns: 116px 1fr; } .al td { padding: 7px 3px; font-size: 15px; } .al th button { padding: 4px 3px; font-size: 14px; } .al .wide { display: none; } .al td .u { grid-template-columns: 1fr; } .al td .u i { display: none; } .al td .u small { display: block; } .al .go { padding: 8px 14px; } }
`;

const TABS = ['Spells', 'Protection', 'Elements', 'Enemies', 'Time', 'Together'] as const;
type Tab = typeof TABS[number];
type Kind = 'hurt' | 'help' | 'all';
type Sort = 'fought' | 'casts' | 'each' | 'per' | 'kills' | 'best';
/** Rows of spells before "Show all". */
const FEW = 10;
/** Seconds a bar of the Time panel holds (two of the count's). */
const BAR_S = 30;

const color = (s: Seat): string => TEAMS[s.seat % TEAMS.length].light;
const head = (s: Seat, small = false): string => face(TEAMS[s.seat % TEAMS.length], s.who, small);
const icon = (e: number): string => (EL_NAMES[e] ? `<img src="${HUD}${EL_NAMES[e]}.webp" alt="">` : '');
const runes = (m: readonly number[]): string => (m.length ? `<span class="runes" role="img" aria-label="${m.map((e) => cap(EL_NAMES[e] ?? '')).join(', ')}">${m.map(icon).join('')}</span>` : '');
const bar = (part: number, text: string, c = 'var(--dealt)', title = ''): string => `<div class="bar" style="--c:${c}"${title ? ` title="${title}"` : ''}><i class="${part > 0 ? '' : 'none'}" style="width:${Math.min(100, part * 100)}%"></i><span>${text}</span></div>`;
/** What a spell did most of: how much, the word for it, and its colour. */
const worth = (x: Spell): [number, string, string] => (x.hurts || (x.damage >= x.heal && x.damage >= x.held) ? [x.damage, 'damage', ''] : x.heal >= x.held ? [x.heal, 'healed', 'help'] : [x.held, 'held off', 'held']);

export interface AfterLandHost { /** The land they leave. */ title: string; run: Run; past: readonly PastRun[]; /** A picture of it (a URL), if there is one. */ picture?: string; /** They want to go on. */ onGo: () => void }

export class AfterLand {
  private el = document.createElement('div');
  private tab: Tab = 'Spells';
  private kind: Kind = 'hurt';
  private sort: Sort = 'fought';
  private all = false;
  private seat = 0;
  private mixes = new Set<string>();
  private saidLoad = '';
  private watch: ResizeObserver;
  private padWas = true;

  constructor(private readonly host: AfterLandHost) {
    const { run, past, title, picture } = host, co = run.seats.length > 1;
    this.seat = Math.max(0, run.seats.findIndex((s) => s.me));
    this.el.className = 'al';
    this.el.setAttribute('role', 'dialog'); this.el.setAttribute('aria-modal', 'true'); this.el.setAttribute('aria-label', 'How the land went'); this.el.tabIndex = -1;
    const won = awards(run), found = findings(run, past);
    this.el.innerHTML = `<style>${CSS}</style>${PAINTS}
<header class="hero"><div class="bg"></div><div class="wrap"><h1>${esc(title)}</h1><p class="time">${clock(run.ticks)} played, ${clock(run.fightTicks)} of it fighting</p>
${co ? `<div class="who">${run.seats.map((s) => `<div>${head(s)}${s.who}</div>`).join('')}</div>` : ''}
${found.length ? `<div class="high">${found.map((f) => `<div class="card">${badge(f.kind)}<b>${f.big}</b><h3>${f.head}</h3><p>${f.text}</p>${co && f.i >= 0 ? `<span class="by">${head(run.seats[f.i], true)}</span>` : ''}</div>`).join('')}</div>` : ''}</div></header>
<main class="wrap">${won.length ? `<section class="box"><h2>Awards</h2><div class="aw">${won.map((a) => `<div>${head(run.seats[a.i])}<div><h3>${a.name}</h3><p>${a.text}</p></div></div>`).join('')}</div></section>` : ''}
<section class="box"><h2>In short</h2><div class="${co ? 'pair' : ''}">${run.seats.map((s) => `<div>${co ? `<div class="tag">${head(s, true)}${s.who}</div>` : ''}<dl class="core">${core(run, s, past).map((c) => `<div><dt>${c.name}</dt><dd>${c.shape ? shapeIcon(c.shape) : ''}${c.runes ? runes(c.runes) : ''}${c.value}</dd><small>${c.small}</small></div>`).join('')}</dl></div>`).join('')}</div></section>
<section class="box"><h2>Look closer</h2><div class="tabs" role="tablist"></div><div class="chips seats"></div><div class="panel" role="tabpanel"></div></section></main>
<div class="load"><div class="wrap"><p role="status"></p><button class="go" type="button" disabled>Go on</button><div class="track"><i></i></div></div></div>`;
    if (picture) this.find('.bg').style.backgroundImage = `url("${picture}")`;
    // (nothing under the page hears it)
    for (const kind of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'wheel', 'contextmenu'] as const) this.el.addEventListener(kind, (e) => e.stopPropagation(), { passive: true });
    this.el.addEventListener('click', this.click);
    document.body.append(this.el);
    this.watch = new ResizeObserver(() => this.chart());
    this.watch.observe(this.find('.panel'));
    this.panel();
    this.el.focus({ preventScroll: true });
  }

  private find<T extends HTMLElement>(q: string): T { return this.el.querySelector<T>(q)!; }

  /** Once a frame. `at`: how far the next land has loaded (0..1); `ready`: it stands; `left`: seconds until they go on by themselves, when others wait; `late`: no next land has come, and they may leave the page. */
  frame(at: number, ready: boolean, left?: number, late = false): void {
    const go = this.find<HTMLButtonElement>('.go');
    const text = late ? 'The next land is slow to come. You can go back and wait there.' : ready ? (left === undefined ? 'The next land is ready. Stay as long as you like.' : `The next land is ready. You go on in ${left} s.`) : `The next land is loading, ${Math.floor(Math.min(0.99, at) * 100)}%`;
    if (text !== this.saidLoad) {
      this.saidLoad = text;
      this.find('.load p').textContent = text;
      this.find('.track i').style.transform = `scaleX(${ready && !late ? 1 : Math.min(0.99, at).toFixed(3)})`;
    }
    ready ||= late;
    if (go.disabled === ready) { go.disabled = !ready; if (ready && this.el.contains(document.activeElement) && document.activeElement === this.el) go.focus({ preventScroll: true }); }
    // (a gamepad's first button, let go and pressed again since the page came up)
    const pressed = [...navigator.getGamepads?.() ?? []].some((p) => p?.buttons[0]?.pressed);
    if (ready && pressed && !this.padWas) this.host.onGo();
    this.padWas = pressed;
  }

  close(): void {
    this.watch.disconnect();
    this.el.classList.add('gone');
    setTimeout(() => this.el.remove(), 400);
  }

  private click = (e: Event): void => {
    const b = (e.target as Element).closest('button'), d = b?.dataset;
    if (!b || !d) return;
    if (b.classList.contains('go')) { this.host.onGo(); return; }
    if (d.mix) { if (!this.mixes.delete(d.mix)) this.mixes.add(d.mix); }
    else if (d.tab) this.tab = d.tab as Tab;
    else if (d.seat) this.seat = Number(d.seat);
    else if (d.kind) this.kind = d.kind as Kind;
    else if (d.sort) this.sort = d.sort as Sort;
    else if (d.more) this.all = !this.all;
    else return;
    const again = ['tab', 'seat', 'kind', 'sort', 'mix', 'more'].find((k) => d[k])!, was = d[again];
    this.panel();
    // (picked with the mouse, Enter still goes on; picked with the keys, they stand where they were)
    const go = this.find<HTMLButtonElement>('.go'), to = (e as MouseEvent).detail ? (go.disabled ? this.el : go) : [...this.el.querySelectorAll<HTMLElement>(`[data-${again}]`)].find((x) => x.dataset[again] === was);
    to?.focus({ preventScroll: true });
  };

  private panel(): void {
    const { run } = this.host, co = run.seats.length > 1;
    this.find('.tabs').innerHTML = TABS.filter((t) => co || t !== 'Together').map((t) => `<button type="button" role="tab" data-tab="${t}" aria-selected="${t === this.tab}">${t}</button>`).join('');
    this.find('.seats').innerHTML = co && this.tab === 'Spells' ? run.seats.map((s, i) => `<button type="button" data-seat="${i}" aria-pressed="${i === this.seat}">${head(s, true)}${s.who}</button>`).join('') : '';
    const draw: Record<Tab, () => string> = { Spells: () => this.spells(run.seats[this.seat]), Protection: () => this.protection(), Elements: () => this.elements(), Enemies: () => this.enemies(), Time: () => this.time(), Together: () => this.together() };
    this.find('.panel').innerHTML = draw[this.tab]();
    this.chart();
  }

  /** Whose column it is, among friends. */
  private name(s: Seat): string { return this.host.run.seats.length > 1 ? `<div class="tag">${head(s, true)}${s.who}</div>` : ''; }
  private bars(s: Seat): string { return this.host.run.seats.length > 1 ? color(s) : 'var(--dealt)'; }

  private spells(s: Seat): string {
    const { kind, sort } = this, fights = kind === 'hurt';
    const each = (x: Spell): number => (x.fought ? x.foughtRunes / x.fought : x.casts ? x.runes / x.casts : 0);
    const per = (x: Spell): number => (x.hurts ? (x.foughtRunes ? x.damage / x.foughtRunes : 0) : x.runes ? worth(x)[0] / x.runes : 0);
    const by: Record<Sort, (x: Spell) => number> = { fought: (x) => x.fought, casts: (x) => x.casts, each, per, kills: (x) => x.kills, best: (x) => x.best };
    const list = s.spells.filter((x) => (fights ? x.hurts && x.fought : kind === 'all' ? x.casts : !x.hurts && x.casts && (x.heal > 0 || x.held > 0))).sort((a, b) => by[sort](b) - by[sort](a));
    const most = Math.max(1, ...list.map(per)), show = this.all ? list : list.slice(0, FEW);
    const h = (k: Sort, t: string, c = ''): string => `<th class="${c}"${sort === k ? ' aria-sort="descending"' : ''}><button type="button" data-sort="${k}">${t}</button></th>`;
    const row = (x: Spell): string => {
      const w = worth(x), p = per(x), open = this.mixes.has(x.title);
      return `<tr><td><span class="sp">${runes(x.mixes[0]?.[1] ?? [])}<span>${x.title}</span>${x.mixes.length > 1 ? `<button type="button" class="mx" data-mix="${x.title}" aria-expanded="${open}">${x.mixes.length} mixes</button>` : ''}</span>${open ? `<span class="mixes">${x.mixes.map(([n, m]) => `<span>${runes(m)}${n}×</span>`).join('')}</span>` : ''}</td>
<td>${x.fought || '–'}</td><td class="wide">${x.casts}</td><td>${each(x).toFixed(1)}</td><td>${p >= 0.5 ? `<span class="u ${w[2]}"><i style="width:${(p / most) * 100}%"></i><span>${N(p)} <small>${w[1]}</small></span></span>` : '–'}</td><td>${x.kills || '–'}</td><td class="wide">${x.best ? `${x.best} ${x.best > 1 ? 'kills' : 'kill'}` : '–'}</td></tr>`;
    };
    return `<div class="chips">${([['hurt', 'Attacks'], ['help', 'Healed or warded'], ['all', 'All spells']] as [Kind, string][]).map(([k, t]) => `<button type="button" data-kind="${k}" aria-pressed="${kind === k}">${t}</button>`).join('')}</div>
${list.length ? `<table><thead><tr><th>Spell</th>${h('fought', 'In fights')}${h('casts', 'All casts', 'wide')}${h('each', 'Runes each')}${h('per', 'Worth a rune')}${h('kills', 'Kills')}${h('best', 'Best cast', 'wide')}</tr></thead><tbody>${show.map(row).join('')}</tbody></table>` : '<p>None.</p>'}
${list.length > FEW ? `<button type="button" class="more" data-more="1">${this.all ? `Show the first ${FEW}` : `Show all ${list.length}`}</button>` : ''}`;
  }

  private protection(): string {
    const { run } = this.host;
    return `<div class="two${run.seats.length > 1 ? '' : ' one'}">${run.seats.map((s) => {
      const g = guard(run, s);
      return `<div>${this.name(s)}<p class="lead"><b>${g.share}</b> of the damage that came at ${g.who} was stopped</p>
<div class="stack">${g.parts.map((p) => `<i style="flex:${p.amount};background:${p.color}" title="${p.name}: ${N(p.amount)}"></i>`).join('')}<i class="thr" style="flex:${Math.max(0.01, g.through)}" title="Got through: ${N(g.through)}"></i></div>
<p class="key">${g.parts.map((p) => `<span><i style="background:${p.color}"></i>${p.name} ${N(p.amount)}</span>`).join('')}<span><i class="thr"></i>Got through ${N(g.through)}</span></p>
<ul class="tale">${g.tale.map(([b, x]) => `<li>${badge(b)}<span>${x}</span></li>`).join('')}</ul>
${g.worn.length ? `<h3>Up during the fights</h3>${g.worn.map(([n, x]) => `<div class="row"><span>${n}</span>${bar(x, `${Math.round(x * 100)}%`, this.bars(s))}</div>`).join('')}` : ''}${g.idle ? `<p class="note">${g.idle}</p>` : ''}</div>`;
    }).join('')}</div>`;
  }

  private elements(): string {
    const { run } = this.host;
    return `<h3>Runes put into spells in fights</h3><div class="two">${run.seats.map((s) => {
      const list = s.foughtWith.map((n, e): [number, number] => [n, e]).filter(([n, e]) => n > 0 && EL_NAMES[e]).sort((a, b) => b[0] - a[0]);
      return `<div>${this.name(s)}${list.map(([n, e]) => `<div class="row"><span class="n">${icon(e)}${cap(EL_NAMES[e])}</span>${bar(n / list[0][0], N(n), this.bars(s))}</div>`).join('') || '<p>None.</p>'}</div>`;
    }).join('')}</div>`;
  }

  private enemies(): string {
    const { run } = this.host, co = run.seats.length > 1;
    const list = (of: 'takenBy' | 'killsBy'): string => {
      const names = [...new Set(run.seats.flatMap((s) => Object.keys(s[of])))], total = (n: string): number => run.seats.reduce((t, s) => t + (s[of][n] ?? 0), 0);
      const top = names.sort((a, b) => total(b) - total(a)).slice(0, 8), most = Math.max(1, ...top.flatMap((n) => run.seats.map((s) => s[of][n] ?? 0)));
      return top.map((n) => `<div class="row"><span>${n}</span><div>${run.seats.map((s) => bar((s[of][n] ?? 0) / most, N(s[of][n] ?? 0), this.bars(s), co ? s.who : '')).join('')}</div></div>`).join('') || '<p>None.</p>';
    };
    return `${co ? `<div class="who" style="margin:0 0 14px">${run.seats.map((s) => `<div>${head(s, true)}${s.who}</div>`).join('')}</div>` : ''}<div class="two"><div><h3>Who hurt you most, in damage</h3>${list('takenBy')}</div><div><h3>Whom you beat</h3>${list('killsBy')}</div></div>`;
  }

  private together(): string {
    const { seats } = this.host.run, most = Math.max(1, ...seats.flatMap((s, i) => [...s.healed, ...s.heldFor.filter((_, j) => j !== i), ...seats.map((o, j) => (j === i ? 0 : o.fromFriends[i]))]));
    return `<div class="two">${seats.map((s, i) => `<div>${this.name(s)}<div class="row"><span>Healed themself</span>${bar(s.healed[i] / most, N(s.healed[i]), color(s))}</div>${seats.map((o, j) => (j === i ? '' : ([[`Healed ${o.who}`, s.healed[j]], [`Blocked for ${o.who}`, s.heldFor[j]], [`Hurt ${o.who}`, o.fromFriends[i]]] as [string, number][]).filter(([, v]) => v >= 0.5 || seats.length < 3).map(([t, v]) => `<div class="row"><span>${t}</span>${bar(v / most, N(v), color(s))}</div>`).join(''))).join('')}
<p class="note">${s.revives ? `Got a friend back up ${s.revives === 1 ? 'once' : s.revives === 2 ? 'twice' : `${s.revives} times`}.` : 'Got nobody back up.'}</p></div>`).join('')}</div><p class="note">Haste and other Sigil buffs on a friend aren’t counted yet.</p>`;
  }

  private time(): string {
    return `<p class="read">Damage dealt above, taken below. Point at a bar, or tap it, to read it.</p><svg class="tl" role="img" aria-label="Damage dealt and taken over the land, with falls marked"></svg><p class="note">Each bar is ${BAR_S} seconds${this.host.run.seats.length > 1 ? ', everybody together' : ''}. A red mark is a fall, or as many as the number beside it.</p>`;
  }

  /** The Time panel's bars, as wide as the page. */
  private chart(): void {
    const v = this.el.querySelector<SVGSVGElement>('.tl'), { run } = this.host;
    if (!v) return;
    const w = v.clientWidth, h = 270, b: number[][] = [];
    for (let i = 0; i < run.line.length; i += 2) b.push([0, 1].map((k) => run.line[i][k] + (run.line[i + 1]?.[k] ?? 0)));
    if (!w || !b.length) return;
    const up = Math.max(1, ...b.map((x) => x[0])), down = Math.max(1, ...b.map((x) => x[1])), k = (h - 62) / (up + down), y0 = 30 + up * k, each = w / b.length, gap = each > 5 ? 2 : 0.8, across = b.length * BAR_S * SIM_HZ;
    const mins = across / SIM_HZ / 60, every = [1, 2, 5, 10, 20, 60].find((m) => mins / m <= w / 80) ?? 120;
    let o = '';
    for (let m = every; m < mins - every * 0.1; m += every) o += `<text x="${(m / mins) * w}" y="${h - 4}" text-anchor="middle">${m} min</text>`;
    b.forEach(([dealt, took], i) => {
      if (dealt) o += `<rect x="${i * each}" y="${y0 - dealt * k}" width="${each - gap}" height="${dealt * k}" fill="var(--dealt)" rx="1"/>`;
      if (took) o += `<rect x="${i * each}" y="${y0 + 2}" width="${each - gap}" height="${took * k}" fill="var(--taken)" rx="1"/>`;
    });
    // (falls so near each other that their marks would touch share one, with their number)
    const falls = run.seats.flatMap((s) => s.falls).map((f) => (this.along(f.tick) / across) * w).sort((p, q) => p - q), marks: number[][] = [];
    for (const x of falls) { const m = marks.at(-1); if (m && x - m[0] < 16) m.push(x); else marks.push([x]); }
    for (const m of marks) { const x = (m[0] + m[m.length - 1]) / 2; o += `<path d="M${x - 7} 9h14l-7 13z" fill="#e2505a"/>${m.length > 1 ? `<text x="${x + 10}" y="19" style="fill:#ff9aa0">${m.length}</text>` : ''}<line x1="${x}" x2="${x}" y1="23" y2="${y0}" stroke="#e2505a" stroke-opacity=".5"/>`; }
    v.setAttribute('viewBox', `0 0 ${w} ${h}`);
    v.innerHTML = `${o}<rect class="cur" y="24" height="${h - 48}" width="${each}" fill="#fff" opacity="0"/>`;
    const read = this.find('.read'), cur = v.querySelector('.cur')!;
    v.onpointermove = v.onpointerdown = (e) => {
      const i = Math.max(0, Math.min(b.length - 1, Math.floor((e.clientX - v.getBoundingClientRect().left) / each)));
      const falls = run.seats.flatMap((s) => s.falls.filter((f) => Math.floor(this.along(f.tick) / (BAR_S * SIM_HZ)) === i).map((f) => `${run.seats.length > 1 ? `${s.who} fell` : 'fell'} to ${f.foe}`));
      cur.setAttribute('x', String(i * each)); cur.setAttribute('opacity', '.16');
      read.innerHTML = `${clock(i * BAR_S * SIM_HZ)}: ${N(b[i][0])} dealt, ${N(b[i][1])} taken${falls.length ? `; ${falls.join(', ')}` : ''}`;
    };
  }
  /** Ticks into the count at a tick of the world (they are the same but for who came in midway). */
  private along(tick: number): number { return Math.max(0, Math.min(tick - this.host.run.from, this.host.run.ticks - 1)); }
}

/**
 * The 3D VFX Studio (cast3d.html?studio=1, dev server only; docs/threads/vfx-tooling.md step 2): a side panel over the
 * live cast lab for tuning an effect by hand.
 *
 * - Cast: the spell picked from rune and cast buttons or the presets (the recipe text shown, editable), the scene, the
 *   view, sweep, move, hit shapes, undying: all live (the cast run again to the moment shown; the URL kept in step).
 * - Time: play / pause (Space), speed, step a frame (← →), a scrubber over the cast's life, loop on or off; the cast
 *   happens once, and a held cast's button stays down as long as asked (forever: a channel's steady state).
 * - Layers: the named parts of the effects (view3d/fx-off.ts names) that have actually drawn since the spell was
 *   picked, each with a box to show or hide it and S to solo it; "all" lists every part there is. The state rides in
 *   ?fxoff=, so a reload or a script sees the same.
 * - Knobs: the knob panel (lab/vfx-lab/knob-panel.ts) filtered to the 3D knobs of the parts this spell has drawn
 *   (all of them with "list all"): sliders, reset, Save to fx-knobs.json.
 * - A/B: Pin A keeps the knob values as they are; then side by side (A left, B = live right) or flip (X switches).
 * - Context: runes, scene, view distance, sweep, move, hit shapes (these reload the page; knob edits survive in
 *   localStorage, layers in the URL).
 * - Floor: the game's grounds (paving, cobble, lawn, sand...) or a flat grey, dark or light, switched live (?floor=).
 * - Mood: the light, day (the kit's), dusk or night, switched live (?mood=; the lab only: the 3D game has no time of day).
 * - Check: grayscale (value), blur (the squint test).
 * - Send to Claude: a note, the knob values, the layers, the moment and the frame, written to shots/studio/ by the dev
 *   server (vite.config.ts fxNote) for Claude to read.
 */
import type * as THREE from 'three';
import { allKnobs, knobOverrides, knobValues, unsavedKnobs, withKnobs } from '../../art/fx-knobs';
import { setOpt } from '../../dev-options';
import { fxOffList } from '../../view3d/fx-off';
import { mountKnobPanel } from '../vfx-lab/knob-panel';

type Box = { x: number; y: number; w: number; h: number };

export interface StudioHost {
  /** Seconds since the cast went off (negative: the wind-up). */
  t(): number;
  tMin(): number;
  tMax(): number;
  /** Step (or run again) to t; the Studio draws after. */
  seek(t: number): void;
  /** Draw the moment shown, in a box of the canvas (CSS px from the bottom left) or the whole of it. */
  draw(box?: Box): void;
  readonly size: () => { w: number; h: number };
  readonly canvas: HTMLCanvasElement;
  /** Where the effects' named parts live (Spells3D.stage.scene). */
  readonly layers: THREE.Object3D;
  /** The floors to choose from, the one laid, and laying one (resolves when it's drawn with). */
  readonly floors: readonly string[];
  floor(): string;
  setFloor(name: string): Promise<void>;
  /** The lighting moods (day, dusk, night), the one set, and setting one (the lab only: ?mood=). */
  readonly moods: readonly string[];
  mood(): string;
  setMood(name: string): void;
  /** How long a held cast's button stays down (s; null: as the demo holds it; Infinity: never let go). */
  hold(): number | null;
  setHold(s: number | null): void;
  /** Recipes by group (cast3d's contact-sheet groups), the runes there are, a URL option's value. */
  readonly presets: Record<string, string[]>;
  readonly elements: readonly string[];
  context(key: string): string | null;
  /** Changes URL options live (null drops one) and casts again; false if the spell didn't parse. */
  setContext(c: Record<string, string | null>): boolean;
  stats(): string;
}

export const PANEL_W = 330;
const LS_A = 'fxStudio.knobA';
const automated = typeof navigator !== 'undefined' && navigator.webdriver;

const CSS = `
#studio { position: fixed; top: 0; right: 0; width: ${PANEL_W}px; height: 100vh; overflow-y: auto; background: #12141a; border-left: 1px solid #2c3039;
  font: 11px/1.35 system-ui, sans-serif; color: #c8ccd6; padding: 8px; box-sizing: border-box; z-index: 10; }
#studio * { box-sizing: border-box; }
#studio h3 { font-size: 11px; margin: 10px 0 4px; color: #e0e4ec; text-transform: uppercase; letter-spacing: .06em; }
#studio button, #studio select, #studio input[type=text], #studio input[type=number], #studio textarea { background: #262a33; color: inherit;
  border: 1px solid #353a45; border-radius: 3px; padding: 2px 6px; font: inherit; }
#studio button { cursor: pointer; } #studio button:disabled { opacity: .4; cursor: default; } #studio button:hover { background: #313643; } #studio button.on { background: #2d4a35; border-color: #3e6a4a; }
#studio .row { display: flex; gap: 4px; align-items: center; flex-wrap: wrap; margin: 3px 0; }
#studio .grow { flex: 1 1 auto; }
#studio input[type=range] { width: 100%; accent-color: #8ab0e0; }
#studio .t { font-variant-numeric: tabular-nums; min-width: 64px; }
#studio .layer { display: flex; align-items: center; gap: 4px; padding: 1px 0; }
#studio .layer label { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; cursor: pointer; }
#studio .layer button { padding: 0 4px; line-height: 14px; }
#studio .muted { color: #7d8494; } #studio .warn { color: #f0c060; }
#studio textarea { width: 100%; height: 54px; resize: vertical; }
#studio .fxk { border: 0; padding: 0; background: none; min-width: 0; }
.ab-tag { position: fixed; top: 6px; padding: 1px 6px; background: #0009; color: #fff; font: 12px system-ui; border-radius: 3px; pointer-events: none; z-index: 5; }
`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & { cls?: string } = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const { cls, ...rest } = props;
  const e = Object.assign(document.createElement(tag), rest);
  if (cls) e.className = cls;
  e.append(...kids);
  return e;
}
const btn = (text: string, onclick: () => void, title = ''): HTMLButtonElement => el('button', { textContent: text, onclick, title });

export interface Studio {
  paused: boolean;
  speed: number;
  loop: boolean;
  /** Draw the moment shown (A/B applied). */
  render(): void;
  /** Once a frame: the scrubber and the counts follow the clock. */
  tick(): void;
}

export function mountStudio(host: StudioHost): Studio {
  document.head.append(el('style', { textContent: CSS }));
  const root = el('div', { id: 'studio' });
  document.body.append(root);

  const ab = {
    a: ((): Record<string, number> | null => { if (automated) return null; try { return JSON.parse(localStorage.getItem(LS_A) ?? 'null'); } catch { return null; } })(),
    mode: 'off' as 'off' | 'side' | 'flip', showA: false,
  };
  const tags = [el('div', { cls: 'ab-tag', textContent: 'A (pinned)' }), el('div', { cls: 'ab-tag', textContent: 'B (live)' })];
  for (const t of tags) { t.style.display = 'none'; document.body.append(t); }

  const s: Studio = {
    paused: false, speed: 1, loop: true,
    render() {
      const { w, h } = host.size();
      const side = ab.mode === 'side' && ab.a;
      tags[0].style.display = tags[1].style.display = side || (ab.mode === 'flip' && ab.a) ? '' : 'none';
      if (side) {
        const hw = Math.floor(w / 2);
        withKnobs(ab.a, () => host.draw({ x: 0, y: 0, w: hw, h }));
        host.draw({ x: hw, y: 0, w: w - hw, h });
        tags[0].style.left = '8px'; tags[1].style.left = `${hw + 8}px`;
        tags[0].textContent = 'A (pinned)'; tags[1].style.display = '';
      } else {
        const showA = ab.mode === 'flip' && !!ab.a && ab.showA;
        withKnobs(showA ? ab.a : null, () => host.draw());
        tags[0].style.left = '8px'; tags[0].textContent = showA ? 'A (pinned) · X' : 'B (live) · X'; tags[1].style.display = 'none';
      }
    },
    tick() {
      scrub.min = String(host.tMin()); scrub.max = String(host.tMax());
      if (!dragging) { scrub.value = String(host.t()); }
      tOut.textContent = `t = ${host.t().toFixed(2)} s`;
      playB.textContent = s.paused ? '▶' : '❚❚';
      if (++frames % 15 === 0) statsOut.textContent = host.stats();
    },
  };
  let frames = 0, dragging = false;
  const redrawIfPaused = (): void => { if (s.paused) s.render(); };

  // ---- cast (live: the cast runs again to the moment shown) ----------------------------------------------------------
  const castBox = el('div');
  const CASTS: [string, string][] = [['force', 'Force (spray, beam, missile)'], ['tap', 'Force, tapped'], ['area', 'Area (ring)'], ['place', 'Place'], ['self', 'Self'], ['weapon', 'Weapon / burst'], ['drag', 'Place, dragged']];
  // a recipe: runes, /cast, and optionally @x,y, where the cast aims (the user: "can we make it so that I can pick a
  // targeting position? Default aim is a bit close"); the rune and cast buttons keep the aim
  const parse = (src: string): { runes: string[]; cast: string; aim: string } | null => {
    const m = /^([a-z+, ]*)\/([a-z]+)(?:@(-?[\d.]+,-?[\d.]+))?$/.exec(src);
    return m ? { runes: m[1].split(/[+, ]/).filter(Boolean), cast: m[2], aim: m[3] ?? '' } : null;
  };
  let pick = parse(host.context('spell') ?? 'water,water,water/force') ?? { runes: ['water', 'water', 'water'], cast: 'force', aim: '' };
  const recipe = (cast = pick.cast): string => `${pick.runes.join(',')}/${cast}${pick.aim ? '@' + pick.aim : ''}`;
  const recipeIn = el('input', { type: 'text', title: 'the recipe: runes, then /cast; Enter casts it (also takes the lab\'s longer forms: @x,y aims, ; a sequence)' });
  recipeIn.classList.add('grow');
  const castMsg = el('span', { cls: 'muted' });
  /** Casts a recipe live; the layers start over (what this spell draws). */
  const castIt = (src: string): void => {
    if (/^\//.test(src)) { castMsg.textContent = 'add a rune first'; castMsg.className = 'warn'; buildCast(); return; }
    const ok = host.setContext({ spell: src, n: null });
    castMsg.textContent = ok ? '' : `can't read "${src}"`; castMsg.className = ok ? 'muted' : 'warn';
    if (ok) { rendered.clear(); recipeIn.value = src; pick = parse(src) ?? pick; buildCast(); setTimeout(buildLayers, 400); redrawIfPaused(); }
  };
  recipeIn.onkeydown = (e) => { if (e.key === 'Enter') castIt(recipeIn.value.trim()); };
  const live = (key: string, value: string | null): void => { host.setContext({ [key]: value }); buildCast(); redrawIfPaused(); };
  const presetSel = el('select', { title: 'a ready recipe, by kind' },
    el('option', { value: '', textContent: 'presets…' }),
    ...Object.entries(host.presets).filter(([g]) => g !== 'all').map(([g, list]) => {
      const og = document.createElement('optgroup'); og.label = g;
      og.append(...list.map((r) => el('option', { value: r.split('|')[0], textContent: r.split('|')[0] })));
      return og;
    }));
  presetSel.onchange = () => { if (presetSel.value) castIt(presetSel.value); presetSel.value = ''; };
  function buildCast(): void {
    const src = recipe();
    recipeIn.value = host.context('spell') ?? src;
    const runes = el('div', { cls: 'row' }, el('span', { cls: 'muted', textContent: 'runes' }),
      ...(pick.runes.length ? pick.runes.map((r, i) => btn(`${r} ×`, () => { pick.runes.splice(i, 1); castIt(recipe()); }, 'remove this rune')) : [el('span', { cls: 'warn', textContent: 'none' })]),
      btn('clear', () => { pick.runes = []; buildCast(); castMsg.textContent = 'now add runes'; castMsg.className = 'muted'; }, 'start a new set of runes'));
    const add = el('div', { cls: 'row' }, el('span', { cls: 'muted', textContent: 'add' }),
      ...host.elements.map((e) => btn(e, () => { if (pick.runes.length >= 5) pick.runes.shift(); pick.runes.push(e); castIt(recipe()); }, `add ${e} (five at most: the oldest goes)`)));
    const casts = el('div', { cls: 'row' }, ...CASTS.map(([c, label]) => {
      const b = btn(c, () => { pick.cast = c; castIt(recipe(c)); }, label);
      b.classList.toggle('on', c === pick.cast);
      return b;
    }));
    const sel = (key: string, opts: string[], dflt: string) => {
      const x = el('select', {}, ...opts.map((o) => el('option', { value: o, textContent: `${key} ${o}`, selected: (host.context(key) ?? dflt) === o })));
      x.onchange = () => live(key, x.value === dflt ? null : x.value);
      return x;
    };
    // where the cast aims, as units straight out east from the caster (the recipe's @x,y is a world point: the caster
    // stands at x -4, main.ts AT; the default aim, TARGET, is 5.5 out; the far scene's goblins stand 12 to 14 out)
    const CASTER_X = -4;
    const aimSel = () => {
      const cur = pick.aim ? String(Math.round((Number(pick.aim.split(',')[0]) - CASTER_X) * 10) / 10) : '';
      const opts = ['', '3', '5.5', '8', '10', '12', '14'];
      if (cur && !opts.includes(cur)) opts.push(cur);
      const x = el('select', { title: 'where the cast aims: units straight out from the caster (default 5.5; the far scene\'s goblins are 12 to 14 out). Any point: type @x,y in the recipe (world units; the caster stands at -4,0)' },
        ...opts.map((o) => el('option', { value: o, textContent: o ? `aim ${o} u` : 'aim default', selected: o === cur })));
      x.onchange = () => { pick.aim = x.value ? `${Number(x.value) + CASTER_X},0` : ''; castIt(recipe()); };
      return x;
    };
    const flag = (key: string, label: string, title: string) => {
      const on = host.context(key) === '1', b = btn(label, () => live(key, on ? null : '1'), title);
      b.classList.toggle('on', on);
      return b;
    };
    castBox.replaceChildren(
      runes, add, casts,
      el('div', { cls: 'row' }, presetSel, recipeIn, btn('cast', () => castIt(recipeIn.value.trim()))), castMsg,
      el('div', { cls: 'row' }, sel('scene', ['crowd', 'sparse', 'far', 'empty', 'attack'], 'crowd'), sel('view', ['8', '12', '14', '16', '22', '26', '30'], '16'), aimSel()),
      el('div', { cls: 'row' }, flag('sweep', 'sweep', 'the aim swings either way after the cast'), flag('move', 'move', 'the caster walks east'), flag('hit', 'hit shapes', 'the sim\'s hit shapes as white dots'), flag('undying', 'undying', 'the goblins never die')),
    );
  }
  buildCast();
  root.append(el('h3', { textContent: 'Cast' }), castBox);

  // ---- time ----------------------------------------------------------------------------------------------------------
  const playB = btn('❚❚', () => { s.paused = !s.paused; }, 'play / pause (Space)');
  const stepB = (d: number) => btn(d < 0 ? '◀' : '▶|', () => { s.paused = true; host.seek(host.t() + d / 60); s.render(); }, 'one frame (← →)');
  const speed = el('select', {}, ...[0.1, 0.25, 0.5, 1, 2].map((v) => el('option', { value: String(v), textContent: `${v}×`, selected: v === 1 })));
  speed.onchange = () => { s.speed = Number(speed.value); };
  const loopB = btn('loop', () => { s.loop = !s.loop; loopB.classList.toggle('on', s.loop); }, 'start over at the end');
  loopB.classList.add('on');
  const tOut = el('span', { cls: 't' });
  const scrub = el('input', { type: 'range', min: String(host.tMin()), max: String(host.tMax()), step: String(1 / 60) });
  scrub.oninput = () => { dragging = true; s.paused = true; host.seek(Number(scrub.value)); s.render(); };
  scrub.onchange = () => { dragging = false; };
  const jump = (t: number) => btn(`${t}`, () => { s.paused = true; host.seek(t); s.render(); });
  // a held cast (a spray, a beam, a Place being drawn): how long the button stays down
  const HOLDS: [string, number | null][] = [['as the demo', null], ['0.5 s', 0.5], ['1 s', 1], ['2 s', 2], ['3 s', 3], ['5 s', 5], ['forever', Infinity]];
  const holdSel = el('select', { title: 'a held cast (spray, beam, Place): how long the button stays down; forever shows the steady state' },
    ...HOLDS.map(([label], i) => el('option', { value: String(i), textContent: `hold ${label}`, selected: HOLDS[i][1] === host.hold() })));
  // held forever there's no end to loop to: the clock runs on (the scrubber grows with it)
  const syncLoop = (): void => { const never = host.hold() === Infinity; loopB.disabled = never; loopB.title = never ? 'held forever: the cast runs on with no end' : 'start over at the end'; };
  holdSel.onchange = () => { host.setHold(HOLDS[Number(holdSel.value)][1]); syncLoop(); redrawIfPaused(); };
  syncLoop();
  root.append(
    el('h3', { textContent: 'Time' }),
    el('div', { cls: 'row' }, playB, stepB(-1), stepB(1), speed, loopB, tOut),
    scrub,
    el('div', { cls: 'row' }, holdSel, el('span', { cls: 'muted', textContent: 'jump to' }), ...[0, 0.3, 0.6, 1, 1.5, 2.5].map(jump)),
  );

  // ---- floor (live; kept in the URL as ?floor=) ----------------------------------------------------------------------
  const floorRow = el('div', { cls: 'row' });
  const floorBtns = host.floors.map((f) => {
    const b = btn(f, async () => {
      await host.setFloor(f);
      for (const x of floorBtns) x.classList.toggle('on', x.textContent === host.floor());
      const p = new URLSearchParams(location.search);
      if (f === 'paving') p.delete('floor'); else p.set('floor', f);
      history.replaceState(null, '', `${location.pathname}?${p}`);
      redrawIfPaused();
    }, `the floor: ${f}`);
    b.classList.toggle('on', f === host.floor());
    return b;
  });
  floorRow.append(...floorBtns);
  root.append(el('h3', { textContent: 'Floor' }), floorRow);

  // ---- mood (live; kept in the URL as ?mood=) ------------------------------------------------------------------------
  const moodRow = el('div', { cls: 'row' });
  const moodBtns = host.moods.map((m) => {
    const b = btn(m, () => {
      host.setMood(m);
      for (const x of moodBtns) x.classList.toggle('on', x.textContent === host.mood());
      const p = new URLSearchParams(location.search);
      if (m === 'day') p.delete('mood'); else p.set('mood', m);
      history.replaceState(null, '', `${location.pathname}?${p}`);
      redrawIfPaused();
    }, `the light: ${m} (the lab only; the 3D game has no time of day yet)`);
    b.classList.toggle('on', m === host.mood());
    return b;
  });
  moodRow.append(...moodBtns);
  root.append(el('h3', { textContent: 'Mood' }), moodRow);

  // ---- layers --------------------------------------------------------------------------------------------------------
  const layerBox = el('div');
  const related = (a: string, b: string): boolean => a === b || a.startsWith(b + '.') || b.startsWith(a + '.');
  let everything = false;
  const NAME = /^[a-z][\w]*(\.[\w]+)*$/;
  /**
   * The parts that have drawn since the spell was picked: every mesh under the effects reports its named ancestors as it
   * renders (onBeforeRender), so an effect that exists but draws nothing for this spell isn't listed. Sticky, so the
   * list doesn't change under the pointer as the cast loops.
   */
  const rendered = new Set<string>();
  const hooked = new WeakSet<THREE.Object3D>();
  const hookAll = (): void => host.layers.traverse((o) => {
    const m = o as THREE.Mesh;
    if (hooked.has(o) || !(m.isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite)) return;
    hooked.add(o);
    const prev = o.onBeforeRender;
    o.onBeforeRender = function (...a) {
      for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p.name && NAME.test(p.name)) rendered.add(p.name);
      return prev.apply(this, a);
    };
  });
  hookAll();
  /** The named parts to list: those that drew (and any switched off), or every one with "all". */
  const names = (): string[] => {
    const out = new Set<string>(everything ? ['lights'] : [...rendered, 'lights']), off = fxOffList();
    host.layers.traverse((o) => {
      if (!o.name || !NAME.test(o.name)) return;
      if (everything || off.some((x) => o.name === x || o.name.startsWith(x + '.'))) out.add(o.name);
    });
    // a part's group stays listed above it
    for (const n of [...out]) { const p = n.split('.'); for (let k = 1; k < p.length; k++) out.add(p.slice(0, k).join('.')); }
    return [...out].sort();
  };
  /** The fewest names that hide the same: a name under another one in the list is already hidden by it. */
  const minimal = (list: string[]): string[] => [...new Set(list)].filter((n, _i, all) => !all.some((m) => m !== n && n.startsWith(m + '.')));
  const setOff = (list: string[]): void => { setOpt('fxoff', minimal(list).join(',') || null); buildLayers(); redrawIfPaused(); };
  let shown = '';
  /** Runs after the list is rebuilt (the knobs follow it: set in the knobs section below). */
  let afterLayers = (): void => {};
  const allB = btn('list all', () => { everything = !everything; allB.classList.toggle('on', everything); buildLayers(); }, 'list every effect\'s parts, not only those this spell draws');
  function buildLayers(): void {
    const all = names(), off = fxOffList();
    shown = all.join(',');
    layerBox.replaceChildren(
      el('div', { cls: 'row' }, btn('all on', () => setOff([])), allB, el('span', { cls: 'muted', textContent: off.length ? `off: ${off.join(', ')}` : 'nothing hidden' })),
      ...all.map((n) => {
        const depth = n.split('.').length - 1, hidden = off.some((o) => n === o || n.startsWith(o + '.'));
        const cb = el('input', { type: 'checkbox', checked: !hidden, id: `ly-${n}` });
        cb.onchange = () => setOff(cb.checked ? off.filter((o) => o !== n && !n.startsWith(o + '.')) : [...off, n]);
        // solo hides every other part, listed or not (what isn't drawing now could start)
        const solo = btn('S', () => { const every = new Set<string>(['lights']); host.layers.traverse((o) => { if (o.name) every.add(o.name); }); setOff([...every].filter((m) => /^[a-z][\w]*(\.[\w]+)*$/.test(m) && !related(m, n))); }, `solo ${n}: hide everything else`);
        const row = el('div', { cls: 'layer' }, cb, el('label', { htmlFor: `ly-${n}`, textContent: n, title: n }), solo);
        row.style.paddingLeft = `${depth * 12}px`;
        if (hidden) row.classList.add('muted');
        return row;
      }),
    );
    afterLayers();
  }
  root.append(el('h3', { textContent: 'Layers' }), layerBox);
  buildLayers();
  // new meshes (pools fill as seats first cast) get hooked; parts that start drawing get listed
  setInterval(() => { hookAll(); if (names().join(',') !== shown) buildLayers(); }, 1000);

  // ---- knobs and A/B -------------------------------------------------------------------------------------------------
  const abState = el('span', { cls: 'muted' });
  const abButtons = { off: btn('off', () => setAb('off')), side: btn('side by side', () => setAb('side')), flip: btn('flip (X)', () => setAb('flip')) };
  function setAb(m: typeof ab.mode): void {
    if (m !== 'off' && !ab.a) { abState.textContent = 'pin A first'; abState.className = 'warn'; return; }
    ab.mode = m;
    for (const [k, b] of Object.entries(abButtons)) b.classList.toggle('on', k === m);
    redrawIfPaused();
  }
  const describeA = (): void => {
    if (!ab.a) { abState.textContent = 'no A pinned'; abState.className = 'muted'; return; }
    const diff = allKnobs().filter((k) => ab.a![k.id] !== undefined && ab.a![k.id] !== k.v).map((k) => `${k.id.split('.').pop()} ${ab.a![k.id]}→${k.v}`);
    abState.textContent = diff.length ? `B differs: ${diff.join(', ')}` : 'A = B so far';
    abState.className = 'muted';
  };
  const pinA = btn('Pin A', () => {
    ab.a = knobValues();
    try { localStorage.setItem(LS_A, JSON.stringify(ab.a)); } catch { /* storage blocked: A lasts until a reload */ }
    describeA();
  }, 'keep the knob values as they are now as A');
  abButtons.off.classList.add('on');
  const knobHost = el('div');
  root.append(el('h3', { textContent: 'Knobs' }), el('div', { cls: 'row' }, pinA, abButtons.off, abButtons.side, abButtons.flip), abState, knobHost);
  const knobPanel = mountKnobPanel(knobHost, () => { describeA(); redrawIfPaused(); });
  // the 3D knobs only (the pixel game's share the registry)
  const filter = knobHost.querySelector<HTMLInputElement>('input[type=search]');
  if (filter) { filter.value = '3d.'; filter.dispatchEvent(new Event('input')); }
  /**
   * Only the knobs of what this spell draws (the user: "I tried changing from a force cast of water to area cast and I
   * see the same knobs"): a knob group `3d.<part>` shows when that part, or one inside it, is in the Layers list (a knob
   * group is named after the mesh or group it tunes: 3d.spray.water.sheet -> spray.water.sheet). "list all" lifts it.
   */
  let knobScope = '';
  const scopeKnobs = (): void => {
    const drawn = names(), key = everything ? '*' : drawn.join(',');
    if (key === knobScope) return;
    knobScope = key;
    const partOf = (k: { id: string }): string => k.id.slice(3, k.id.lastIndexOf('.'));
    knobPanel.setScope(everything ? null : (k) => drawn.some((n) => n === partOf(k) || n.startsWith(partOf(k) + '.')),
      'No knobs for this effect yet ("list all" under Layers shows every knob).');
  };
  afterLayers = scopeKnobs;
  scopeKnobs();
  describeA();


  // ---- check views ---------------------------------------------------------------------------------------------------
  const filters = { gray: false, blur: false };
  const applyFilter = (): void => { host.canvas.style.filter = [filters.gray ? 'grayscale(1)' : '', filters.blur ? 'blur(4px)' : ''].join(' ').trim(); };
  const fBtn = (k: keyof typeof filters, label: string, title: string) => {
    const b = btn(label, () => { filters[k] = !filters[k]; b.classList.toggle('on', filters[k]); applyFilter(); }, title);
    return b;
  };
  const statsOut = el('div', { cls: 'muted' });
  root.append(
    el('h3', { textContent: 'Check' }),
    el('div', { cls: 'row' }, fBtn('gray', 'grayscale', 'value: does it still read without colour?'), fBtn('blur', 'squint', 'blurred: does the shape still read?')),
    statsOut,
  );

  // ---- send to Claude ------------------------------------------------------------------------------------------------
  const note = el('textarea', { placeholder: 'A note for Claude about what you see (the frame, knobs, layers and moment go with it)' });
  const sent = el('div', { cls: 'muted' });
  const send = btn('Send to Claude', async () => {
    s.render();
    const body = {
      note: note.value, url: location.href, t: Number(host.t().toFixed(3)), paused: s.paused,
      knobs: knobOverrides(), unsaved: unsavedKnobs(), pinnedA: ab.a, abMode: ab.mode, fxoff: fxOffList(),
      png: host.canvas.toDataURL('image/png'),
    };
    sent.textContent = 'sending…';
    try {
      const r = await fetch('/__fx/note', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json() as { ok: boolean; file?: string };
      sent.textContent = j.ok ? `saved ${j.file}: tell Claude "read my studio note"` : 'the server refused it';
      if (j.ok) note.value = '';
    } catch { sent.textContent = 'no dev server answered (/__fx/note)'; }
  });
  root.append(el('h3', { textContent: 'Send to Claude' }), note, el('div', { cls: 'row' }, send), sent);

  // ---- keys ----------------------------------------------------------------------------------------------------------
  addEventListener('keydown', (e) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === ' ') { s.paused = !s.paused; e.preventDefault(); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { s.paused = true; host.seek(host.t() + (e.key === 'ArrowLeft' ? -1 : 1) / 60); s.render(); e.preventDefault(); }
    else if (e.key === 'x' || e.key === 'X') { if (ab.mode !== 'flip') setAb('flip'); ab.showA = !ab.showA; redrawIfPaused(); }
  });
  return s;
}

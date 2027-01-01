/**
 * What you need to see of yourself in a fight, at your own wizard: over their head your health and under it your Concentration
 * (with the guard in your hands, a burn and your chill while there are any), and under their feet the runes you have queued, then the
 * spell as it goes, with its name. The bars are away while all is full and nothing is on; while your wizard is down the bar over the downed
 * (view3d/hud-marks.ts) says it. DOM in the painted HUD's pieces (public/hud), written only when something changed; hud3d.ts says where.
 * why: design/2026-12-29-the-screen-round-your-wizard
 */
import { STATUS, STRUCT, concMax, elementName, normalHp, type World } from '@wizard-sim/sim';
import * as X from './art/px';
import { BarDelta } from './bar-delta';
import type { PaintInfo } from './hud-core';
import type { Cover } from './edge-marks-core';
import { pop } from './hud-cap';
import { ensureHudStyle, el as mk, img } from './hud-style';
import { THEN, word } from './prompt-panel';

/** A bar's trough in its own px and how large it is drawn on a 1080p screen: 124 px wide, so two wizards side by side keep theirs apart. */
const BAR_W = 206, BAR_H = 26, SIZE = 0.6;
/** Where the bars stand in their box (its own px), and the box's height. */
const HEALTH_Y = 22, CONC_Y = 46, BOX_H = 66;
/** Px of a 1080p screen: between the head and the bars, the feet and the runes; the runes' height with the name under them; the least any of it is drawn at. */
const OVER = 10, UNDER = 22, ROW_H = 62, LEAST = 0.7;
/** s the bars stay once all is full and nothing is on. */
const LINGER = 1.2;

const CSS = `
.self, .selfq { position: absolute; left: 0; top: 0; pointer-events: none; user-select: none; will-change: transform; }
.self { width: ${BAR_W}px; height: ${BOX_H}px; transform-origin: 0 0; opacity: 0; transition: opacity .25s; filter: drop-shadow(0 2px 4px #000a); }
.self.on { opacity: 1; }
.self .bar { position: absolute; left: 0; width: ${BAR_W}px; height: ${BAR_H}px; }
.self .bar .fill { left: 4px; top: 4px; width: 198px; height: 18px; object-fit: fill; }
.self .bar .chunk { filter: brightness(1.9) saturate(.45); opacity: .9; }
.self .bar .glow { position: absolute; left: 4px; top: 4px; width: 198px; height: 18px; opacity: 0; mix-blend-mode: screen; }
.self .bar .want { position: absolute; top: 4px; height: 18px; background: #ff3040; opacity: 0; }
.self .bar .want.on { animation: self-want .5s ease-out; } @keyframes self-want { 0%, 55% { opacity: .85; } }
.self .bar .tick { position: absolute; top: 3px; width: 3px; height: 20px; background: #fff3c4; box-shadow: 0 0 3px #000; }
/* (green over amber to red, as over your friends' heads: one painted piece, its hue turned) */
.self .vital .now { filter: hue-rotate(128deg) saturate(.75) brightness(1.55); }
.self .vital.half .now { filter: hue-rotate(48deg) saturate(1.1) brightness(1.5); } .self .vital.low .now { filter: brightness(1.1); }
.self .conc { transform: scaleY(.77); transform-origin: 0 0; } .self .conc.low .now { filter: saturate(.55) brightness(.8); }
/* (paler than Concentration's gold right under it) */
.self .more .now { filter: saturate(.5) brightness(1.45); }
.self .burn { position: absolute; top: 5px; height: 16px; background: linear-gradient(#ffc46a, #ff7a1a); border-radius: 0 6px 6px 0; }
.self .chill { position: absolute; left: 8px; right: 8px; top: 18px; height: 4px; border-radius: 2px; background: #1c2c44; } .self .chill s { display: block; height: 100%; border-radius: 2px; background: #6fb8dc; } .self .chill.deep s { background: #d8fbff; }
.self .rim { left: -10px; top: ${HEALTH_Y - 4}px; width: 228px; height: 34px; filter: drop-shadow(0 0 4px #ffb52a88); transition: opacity .5s, filter .5s; }
.self .rim.spent { opacity: .4; filter: saturate(.45) brightness(.75); }
.self .rim.new { animation: self-rim .6s ease-out; } @keyframes self-rim { from { filter: drop-shadow(0 0 14px #ffe9a0) brightness(2.2); } }
.self .rimmed { transform: translateX(1.6px) scaleX(.94); }
.self .guard { position: absolute; left: 0; right: 0; top: 2px; height: 16px; }
.self .guard img { left: 0; top: -4px; width: 24px; height: 24px; filter: drop-shadow(0 0 1.5px #000); }
.self .guard div { position: absolute; left: 28px; right: 6px; top: 3px; height: 11px; padding: 2px; border-radius: 6px; background: #1a0d18; box-shadow: 0 0 0 1.5px #c98b3c; } .self .guard s { display: block; height: 100%; border-radius: 4px; }
.selfq { transform-origin: 50% 0; display: flex; flex-direction: column; align-items: center; opacity: 0; transition: opacity .15s; }
.selfq.on { opacity: 1; }
.selfq .runes { display: flex; align-items: center; gap: 3px; height: 38px; }
.selfq .runes i { position: relative; flex: none; width: 34px; height: 34px; }
.selfq .runes img { left: 0; top: 0; width: 100%; height: 100%; }
.selfq .runes i > img { filter: drop-shadow(0 0 1px #120a12) drop-shadow(0 1px 2px #000d); }
.selfq .runes i.ghost > img { filter: grayscale(.85) brightness(.8) drop-shadow(0 0 1px #120a12) drop-shadow(0 1px 2px #000d); }
.selfq.lit .runes i > img { filter: brightness(1.2) drop-shadow(0 0 1px #3a1c08) drop-shadow(0 0 4px #fff3c4); }
.selfq b { font-size: 16px; line-height: 20px; letter-spacing: .8px; white-space: nowrap; text-shadow: 0 1px 2px #000, 0 0 3px #000, 0 0 6px #000; }
.selfq.fade b { opacity: .7; }
.selfq .chan { width: 84px; height: 7px; margin-bottom: 2px; padding: 1.5px; border-radius: 4px; background: #1a0e18; box-shadow: 0 0 0 1px #c98b3c; }
.selfq .chan s { display: block; height: 100%; border-radius: 3px; background: linear-gradient(#e4b5ff, #9a4ce0); }
/* a cast that did nothing: the runes shake once, dull */
.selfq .runes.no > i { animation: self-no .55s ease-out; }
@keyframes self-no { 0%, 100% { transform: none; filter: none; } 8%, 40%, 72% { transform: translateX(-6px); } 24%, 56% { transform: translateX(6px); } 8%, 75% { filter: grayscale(.9) brightness(.55); } }
/* and Space's cap beside them, where that would have worked */
.selfq em { flex: none; height: 26px; margin: 0 1px 0 4px; } .selfq em svg { display: block; height: 26px; width: 14px; }
.selfq .word { position: relative; flex: none; animation: self-cap .16s ease-out; } @keyframes self-cap { 0% { transform: scale(.7); opacity: 0; } }
.selfq .word .f { position: relative; height: 38px; min-width: 40px; padding: 0 14px; font-size: 16px; line-height: 36px; font-weight: 700; letter-spacing: .6px; color: #fff3d0; text-shadow: 0 1px 2px #000; }
.selfq .word .up { position: absolute; inset: 0; width: auto; height: auto; border: 12px solid transparent; border-image: url(CAP) 34 fill; }
/* no Blink for so long: a red plate, no key */
.selfq .word.barred { margin-left: 6px; } .selfq .word.barred .up { display: none; }
.selfq .word.barred .f { height: 30px; line-height: 28px; padding: 0 10px; color: #ffd9c8; background: #7d1c14e8; border: 1px solid #ff8a66; border-radius: 7px; box-shadow: 0 1px 4px #000a; }
.selfq .word .dn { display: none; } .selfq .word span { position: relative; }
`;
let styled = false;

/** One bar: its trough, the damage chunk behind its fill, a flash, an optional tick. */
class Bar {
  readonly root: HTMLElement;
  private readonly fill: HTMLImageElement; private readonly chunk: HTMLImageElement;
  private readonly glow = mk('div', 'glow');
  private readonly d = new BarDelta();
  private q = [-1, -1]; private fq = 0; private fs = 0;
  private tick: HTMLElement | null = null; private want: HTMLElement | null = null;
  /** `over`: laid over another bar, with no trough of its own. */
  constructor(name: string, cls: string, over = false) {
    this.fill = img(name, 'fill now'); this.chunk = img(name, 'fill chunk');
    this.root = mk('div', `bar ${cls}`, ...(over ? [] : [img('trough')]), this.chunk, this.fill, this.glow);
    if (!over) (this.root.firstChild as HTMLElement).style.cssText = `left:0;top:0;width:${BAR_W}px;height:${BAR_H}px`;
  }
  /** Back to no animation: the next `set` snaps. */
  reset(): void { this.d.forget(); this.q = [-1, -1]; this.want?.classList.remove('on'); }
  /** `k` 0..1 now, `dt` seconds since the last call. */
  set(k: number, dt: number): void {
    const d = this.d;
    d.step(Math.max(0, Math.min(1, k)), dt);
    // Every frame: each write is skipped when what it draws hasn't changed. A slow gain lands on its target inside the step,
    // so "still moving?" can't say whether the bar on screen is out of date.
    this.clip(0, this.fill, d.fill); this.clip(1, this.chunk, d.chunk);
    const f = Math.round(d.flash * 10);
    if (f !== this.fq || (f > 0 && d.flashSign !== this.fs)) {
      this.fq = f; this.fs = d.flashSign;
      this.glow.style.opacity = String(f * 0.05);
      this.glow.style.background = d.flashSign < 0 ? '#ff6a5a' : '#ffffff';
      this.glow.style.clipPath = `inset(0 ${100 - Math.round(Math.max(d.chunk, d.fill) * 200) / 2}% 0 0)`;
    }
  }
  private clip(n: number, e: HTMLElement, k: number): void {
    const q = Math.round(k * 200);
    if (q !== this.q[n]) { this.q[n] = q; e.style.clipPath = q >= 200 ? '' : `inset(0 ${100 - q / 2}% 0 0)`; }
  }
  /** One flash over the stretch from share `from` to share `to`: what a refused cast was short of. */
  lack(from: number, to: number): void {
    if (!this.want) {
      const made = this.want = mk('div', 'want');
      made.addEventListener('animationend', () => made.classList.remove('on')); // or bars shown again would replay it
      this.root.append(made);
    }
    const e = this.want;
    e.style.left = `${4 + from * 198}px`; e.style.width = `${Math.max(2, (to - from) * 198)}px`;
    e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); // restarts the animation on a second refusal
  }
  /** The reserve tick at share k of the bar. */
  addTick(k: number): void { if (!this.tick) { this.tick = mk('div', 'tick'); this.root.append(this.tick); } this.tick.style.left = `${4 + k * 198 - 1}px`; }
}

/** Sets a class only when it changed. */
class Flag {
  private was = false;
  constructor(private readonly e: HTMLElement, private readonly cls: string) {}
  set(on: boolean): boolean { if (on === this.was) return false; this.was = on; this.e.classList.toggle(this.cls, on); return true; }
}

/** Which colour a health bar takes, as a class: with more than half of it green, then amber, then red (edge-marks-core.ts healthCol). */
export const healthClass = (has: number): '' | 'half' | 'low' => (has > 0.5 ? '' : has > 0.25 ? 'half' : 'low');

/** Is there anything for the bars over your wizard to say now? Never while they are down. */
export function barsOn(w: World, i: number, info: Pick<PaintInfo, 'mode' | 'guard'> & { slowed?: boolean }): boolean {
  const b = w.bodies;
  if (b.downed[i]) return false;
  return b.hp[i] < b.maxHp[i] || b.maxHp[i] > normalHp(w, i) || w.seats.conc[i] < concMax(w, i) - 0.5 || info.mode === 'queue' || info.mode === 'cast' || info.slowed || !!info.guard || b.chill[i] > 0.02 || b.burn[i] > 0;
}

/** Where the marks go this frame (CSS px on the view): just over the wizard's head and what is there already, and at their feet; null while they are off the view. */
export interface SelfSpot { head: { x: number; y: number }; feet: { x: number; y: number } }

export class SelfMarks {
  private readonly bars = mk('div', 'ph self');
  private readonly health = new Bar('fill-red', 'vital');
  /** The health a Life ward adds: pale gold laid over the green as it fills, in a thick gold rim while the ward is worn (faded once the extra is spent). */
  private readonly more = new Bar('fill-life', 'more', true);
  private readonly rim = img('rim-life', 'rim');
  private readonly conc = new Bar('fill-gold', 'conc');
  private readonly burn = mk('div', 'burn'); private readonly chillFill = mk('s'); private readonly chill = mk('div', 'chill', this.chillFill);
  private readonly guardFill = mk('s'); private readonly guard = mk('div', 'guard', img('shield'), mk('div', '', this.guardFill));
  private readonly queue = mk('div', 'ph selfq');
  private readonly runes = mk('div', 'runes'); private readonly name = mk('b'); private readonly chanFill = mk('s'); private readonly chan = mk('div', 'chan', this.chanFill);
  private readonly half = new Flag(this.health.root, 'half'); private readonly low = new Flag(this.health.root, 'low'); private readonly short = new Flag(this.conc.root, 'low');
  private readonly rimSpent = new Flag(this.rim, 'spent'); private readonly deep = new Flag(this.chill, 'deep');
  private readonly barsShown = new Flag(this.bars, 'on'); private readonly queueShown = new Flag(this.queue, 'on'); private readonly lit = new Flag(this.queue, 'lit'); private readonly fading = new Flag(this.queue, 'fade');
  private k = 1; private lastT = -1; private busyT = -9; private seat = -1;
  private extraOn = false; private tickMax = 0; private refused = -1; private queueKey = ''; private ghosts: number[] = [];
  /** Each quantity as last drawn. */
  private readonly drawn: Record<string, string> = {};

  /** `host`: the element the 3D view lives in (it must be positioned). */
  constructor(host: HTMLElement) {
    ensureHudStyle();
    if (!styled) { styled = true; document.head.append(mk('style', '', CSS.replace('CAP', img('cap-lit').src))); }
    this.health.root.style.top = this.more.root.style.top = `${HEALTH_Y}px`; this.conc.root.style.top = `${CONC_Y}px`;
    this.health.root.append(this.burn, this.chill);
    this.bars.append(this.guard, this.health.root, this.more.root, this.rim, this.conc.root);
    for (const e of [this.more.root, this.rim, this.burn, this.chill, this.guard, this.chan]) e.style.display = 'none';
    this.rim.onanimationend = () => this.rim.classList.remove('new');
    this.runes.addEventListener('animationend', (e) => { if (e.animationName === 'self-no') this.runes.classList.remove('no'); });
    this.queue.append(this.runes, this.chan, this.name);
    this.bars.style.display = this.queue.style.display = 'none';
    host.append(this.queue, this.bars);
  }

  /** The view's height (CSS px). */
  resize(sh: number): void { this.k = Math.max(LEAST, sh / 1080); }

  /** How far the bars reach over the wizard's head (CSS px): the numbers rise from above them. 0 while they are away. */
  room = 0;
  /** Where the bars and the runes lie while they show (CSS px): nobody's words go over them. */
  lies: Cover[] = [];

  private put(what: string, value: string, write: (v: string) => void): void { if (this.drawn[what] !== value) write(this.drawn[what] = value); }
  private show(what: string, e: HTMLElement, on: boolean): void { this.put(what, on ? '' : 'none', (v) => { e.style.display = v; }); }

  /** A Shield cast of seat i was refused for Concentration: one flash on the bar over the stretch it was short of. */
  shieldShort(w: World, i: number, need: number): void {
    const max = concMax(w, i);
    if (max > 0) this.conc.lack(Math.max(0, w.seats.conc[i]) / max, Math.min(1, need / max));
  }

  /**
   * One frame at `t` (sim s). `at`: where they go, or null while your wizard is off the view (the runes then stand at `rest`);
   * `room`: what the runes stay inside of.
   */
  update(w: World, i: number, t: number, info: PaintInfo, at: SelfSpot | null, rest: { x: number; y: number }, room: { x1: number; y1: number }): void {
    const shown = info.show;
    this.lies.length = 0;
    this.show('bars', this.bars, shown); this.show('queue', this.queue, shown);
    if (!shown || i !== this.seat) { this.seat = i; if (this.lastT >= 0) { this.lastT = -1; for (const b of [this.health, this.more, this.conc]) b.reset(); this.rim.classList.remove('new'); } if (!shown) { this.room = 0; this.busyT = -9; return; } }
    const dt = this.lastT < 0 ? 0 : t - this.lastT; this.lastT = t;
    this.vitals(w, i, info, dt);
    if (barsOn(w, i, info)) this.busyT = t;
    const on = !!at && !w.bodies.downed[i] && t - this.busyT < LINGER && t >= this.busyT, k = this.k;
    this.barsShown.set(on);
    const top = info.guard ? 0 : HEALTH_Y - 4;
    this.room = on ? OVER * k + (BOX_H - top) * SIZE * k : 0;
    const wide = (BAR_W / 2) * SIZE * k, barsY = at ? Math.max(2 - top * SIZE * k, at.head.y - OVER * k - BOX_H * SIZE * k) : 0;
    if (on) this.lies.push({ x0: at.head.x - wide, y0: barsY + top * SIZE * k, x1: at.head.x + wide, y1: barsY + BOX_H * SIZE * k });
    if (at) this.put('barsAt', `translate(${Math.round(at.head.x - wide)}px, ${Math.round(barsY)}px) scale(${SIZE * k})`, (v) => { this.bars.style.transform = v; });
    this.queued(info);
    const p = at ? { x: at.feet.x, y: at.feet.y + UNDER * k } : rest, half = 90 * k;
    const qx = Math.max(half, Math.min(room.x1 - half, p.x)), qy = Math.min(room.y1 - ROW_H * k, p.y);
    if (info.mode !== 'none' || info.slowed) this.lies.push({ x0: qx - half, y0: qy, x1: qx + half, y1: qy + ROW_H * k });
    this.put('queueAt', `translate(${Math.round(qx)}px, ${Math.round(qy)}px) translateX(-50%) scale(${k})`, (v) => { this.queue.style.transform = v; });
  }

  private vitals(w: World, i: number, info: PaintInfo, dt: number): void {
    const b = w.bodies, hp = b.hp[i], own = normalHp(w, i), extra = b.maxHp[i] - own, has = own > 0 ? Math.max(0, Math.min(1, hp / own)) : 0;
    this.health.set(has, dt);
    const cls = healthClass(has); this.half.set(cls === 'half'); this.low.set(cls === 'low');
    const worn = extra > 0;
    if (worn !== this.extraOn) {
      this.extraOn = worn; this.more.reset();
      if (worn && dt > 0) { this.more.set(0, 0); this.rim.classList.add('new'); } // (what the cast heals is seen filling in)
      this.more.root.style.display = this.rim.style.display = worn ? '' : 'none';
      for (const bar of [this.health, this.more]) bar.root.classList.toggle('rimmed', worn);
    }
    this.rimSpent.set(worn && hp <= own + 0.5);
    if (worn) this.more.set((hp - own) / extra, dt);
    // the health a burn will still take, if nothing puts it out
    const left = b.burn[i] > 0 ? Math.max(0, Math.min(1, (hp - b.burnPool[i]) / own)) : has;
    this.show('burn', this.burn, left < has);
    if (left < has) this.put('burnAt', `${Math.round(4 + left * 198)}|${Math.round((has - left) * 198)}`, (v) => { const [x, wd] = v.split('|'); this.burn.style.left = `${x}px`; this.burn.style.width = `${wd}px`; });
    // the frost pool, which brightens once there's enough for Water to freeze
    const chill = b.chill[i];
    this.show('chill', this.chill, chill > 0.02);
    if (chill > 0.02) { this.put('chillAt', `${Math.round(chill * 50) * 2}%`, (v) => { this.chillFill.style.width = v; }); this.deep.set(chill >= STATUS.freezeMin); }
    const max = concMax(w, i), c = Math.max(0, Math.min(max, w.seats.conc[i]));
    this.show('conc', this.conc.root, max > 0);
    if (max > 0) {
      if (max !== this.tickMax) { this.tickMax = max; this.conc.addTick(STRUCT.reserve / max); }
      this.conc.set(c / max, dt); this.short.set(c <= STRUCT.reserve);
    }
    const g = info.guard;
    this.show('guard', this.guard, !!g);
    if (g) this.put('guardAt', `${Math.round(g.k * 100)}|${g.down ? '#8a8a94' : X.EL[g.el][2]}`, (v) => { const [wd, col] = v.split('|'); this.guardFill.style.width = `${wd}%`; this.guardFill.style.background = col; });
  }

  /** The runes under your feet: the queue being built, or the spell being cast (its runes bright, its name, a channel's time). */
  private queued(info: PaintInfo): void {
    const on = info.mode !== 'none' || info.slowed, refused = info.refused !== this.refused;
    if (refused) {
      if (on && this.refused >= 0) { const c = this.runes.classList; c.remove('no'); void this.runes.offsetWidth; c.add('no'); } // (again on a second one)
      this.refused = info.refused;
    }
    this.queueShown.set(on);
    if (!on) { this.ghosts = []; this.queueKey = ''; return; }
    this.lit.set(info.mode === 'cast'); this.fading.set(info.mode === 'fade');
    const key = `${info.mode}|${info.title}|${info.els.join(',')}|${info.ghosts.join(',')}|${info.space}|${info.barred}|${info.slowed}`;
    if (key !== this.queueKey) {
      this.queueKey = key;
      if (!refused) this.runes.classList.remove('no'); // (what is new in it would start the shake again)
      const was = this.ghosts;
      this.ghosts = info.mode === 'queue' ? info.els.map((id, n) => (info.ghosts[n] ? id : 0)) : [];
      const kids: Node[] = info.els.map((id, n) => {
        const pic = img(elementName(id)), e = mk('i', info.ghosts[n] ? 'ghost' : '', pic);
        if (was[n] === id && !info.ghosts[n]) pop(pic, 1.5); // (the rune it waited for has come)
        return e;
      });
      if (info.space) { const then = mk('em'); then.innerHTML = THEN; kids.push(then, word('Space')); }
      if (info.barred) { const no = word(`${info.slowed ? 'Slow, no' : 'No'} Blink ${info.barred} s`); no.classList.add('barred'); kids.push(no); } // (as soon as Shield is queued: known before the click; a slow shows at once)
      this.runes.replaceChildren(...kids);
      this.name.textContent = info.mode === 'queue' ? '' : info.title; // a queue shows its runes alone; a cast names its spell
    }
    this.show('chan', this.chan, info.channel);
    if (info.channel) this.put('chanAt', `${Math.round(info.chanLeft * 20) * 5}%`, (v) => { this.chanFill.style.width = v; });
  }
}

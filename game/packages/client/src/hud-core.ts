/**
 * The HUD's pixel half. The rune keyboard, health, Concentration and Bindings are the painted HUD
 * (painted-hud.ts, DOM); this reads the world for it (`info`: what its banner says, whether it shows) and draws what
 * stays in art pixels: a lesson's prompt over the health panel, and the flame turret's bar while you drive a defence (the painted HUD hides then).
 *
 * It draws into small canvases, each with where it goes on the view (HUD px) and whether it shows, and needs no
 * renderer. The 3D view's HUD (view3d/hud3d.ts) blits them onto its 2D overlay.
 */
import type { Element } from '@wizard-sim/rules';
import { BSTEP, bindMax, concMax, glassJamAt, siteOf, RUNES, infused, ARMS, GUARD_NAME, guardSize, N_EL, PHASE, WELL, wellAway, QUEUE_MAX, RHYTHM, T, elementId, fullMask, possessed, runeRate, runeMax, specOf, type World, unasked } from '@wizard-sim/sim';
import { APPROACH, HEAL, downPrompt, HURT, lessonPrompt } from './battery-text';
import { drawKeys, rowWidth } from './key-caps';
import type { YardPrompt } from './yard-text';
import * as X from './art/px';
import { mod } from './art/util';
import { roomView, type BannerKit } from './room-views';

const SLOT = 24, RH = 21, STAG = Math.round(SLOT / 3), COLS = 5;
/** A refilling pool's colour by its share of the shared regen budget: dim when it gets a trickle, bright when most of R flows into it. */
const flowCol = (ramp: readonly string[], share: number): string => (share >= 0.35 ? ramp[1] : share >= 0.15 ? ramp[2] : ramp[3]);
/** What element `id` has to give: runes for most, Concentration for Shield (E), Bindings for Sigil (D); 0 means locked. */
export const styleCap = (w: World, i: number, id: number): number => (id === elementId('shield') ? concMax(w, i) : id === elementId('sigil') ? bindMax(w, i) : runeMax(w, i, id));
const PW = STAG + COLS * SLOT + 6, PH = RH * 2 + 7;
const CW = 240, CH = PH + 22;

const TW = 320, TH = 32;
/**
 * Where a lesson's prompt `wd` x `h` goes (HUD px, its top left): over the health panel, left of the rune keyboard, so
 * it covers neither the ground at the wizard's feet nor the queue's banner. `paint` is where the painted HUD lies, shown
 * or not; the shares are its keyboard's left edge, a line above the guard's chip and the keyboard's frame, and the
 * banner's left edge: a long prompt in a narrow window that would reach it goes above the whole painted HUD instead.
 */
export const promptAt = (paint: { x: number; y: number; w: number; h: number }, wd: number, h: number): { x: number; y: number } => {
  const x = Math.max(3, Math.round(paint.x + paint.w * 0.239 - wd)), clear = x + wd <= paint.x + paint.w * 0.327;
  return { x, y: Math.max(3, Math.floor(paint.y + (clear ? paint.h * 0.2 : 0)) - h) };
};

/** What a device's bar shows. Each new kind of defence is one more of these. */
interface DeviceBar { el: Element; name: string; plate: string; rim: string }
const FLAME_TURRET: DeviceBar = { el: 'fire', name: 'FLAME TURRET', plate: '#3a1c0a', rim: '#6a3414' };

/** What the painted HUD reads from the HUD core each frame (HudCore.info). */
export interface PaintInfo {
  /** The bar shows: a rune is given and the wizard is not driving a defence. */
  show: boolean;
  /** The banner: the spell being cast, its title fading after, the queue being built, or nothing. */
  mode: 'none' | 'cast' | 'fade' | 'queue';
  title: string;
  /** The runes on the banner (element ids), and which of the queue's are ghosts (queued before they were paid). */
  els: number[];
  ghosts: boolean[];
  /** A channelled spell and how much of its free time is left, 0..1. */
  channel: boolean;
  chanLeft: number;
  /** The queue's element ids (their caps show pressed) and the element whose upkeep is draining the pool, else 0. */
  queue: number[];
  upkeep: number;
  /** The guard in your hands, its colour element and its health left, 0..1. */
  guard: { el: string; k: number } | null;
}

/** One of the HUD's canvases, where it goes on the view (HUD px, top left) and whether it shows; `dirty` once redrawn. */
export interface HudLayer { readonly c: HTMLCanvasElement; x: number; y: number; visible: boolean; dirty: boolean }
const layer = (c: HTMLCanvasElement, visible = true): HudLayer => ({ c, x: 0, y: 0, visible, dirty: true });
const place = (l: HudLayer, x: number, y: number): void => { l.x = x; l.y = y; };

export class HudCore {
  private tc = X.canvas(TW, TH);
  private c = X.canvas(CW, CH);
  /**
   * The canvases, back to front: `top` a lesson's prompt over the health panel, `bar` the
   * rune bar and its chips at the bottom.
   */
  /** Where the prompt now showing is (HUD px), or null for none. */
  plate: { x: number; y: number; w: number; h: number } | null = null;
  readonly layers = { top: layer(this.tc.c), bar: layer(this.c.c) };
  /** Seconds (sim time) when each element last ran dry or was spent, for seat 0. */
  readonly dryAt = new Float64Array(N_EL + 1).fill(-9);
  readonly spentAt = new Float64Array(N_EL + 1).fill(-9);
  /** Which elements had a pool last frame, and when each was last given (a chapter fills its sockets one by one). */
  private unlocked = new Uint8Array(N_EL + 1);
  private unlockAt = new Float64Array(N_EL + 1).fill(-9);
  private lastTitle = '';
  private lastCastAt = -9;
  /**
   * Whether this seat's current recovery follows a spell. Weapon moves recover too, but castQueue still holds the
   * last spell, so without this the chip showed that old combo on every swing (#2). Kept per sim step (noteStep).
   */
  private spellRecovery = false;

  /** Whose runes and queue the HUD shows: the local player's seat (online it isn't always 0). */
  constructor(public seat = 0) {}

  /** What a mode's banner may draw with (room-views.ts). */
  private readonly bannerKit: BannerKit = { lesson: (w, t) => this.drawLesson(w, t), prompt: (p, t) => this.drawPrompt(p, t), seat: () => this.seat };

  /**
   * The battery's lesson (battery-text.ts): what to do now and the keys for it, in place of any wave count or timer.
   * Away from the defences it asks you to step up to one; driving, it teaches the step's cast; after the lesson it
   * shows nothing.
   */
  private drawLesson(w: World, t: number): void {
    const step = w.enc.state[1], driving = possessed(w, this.seat);
    // hurt on your own feet: heal yourself first (the Life you brought from the infirmary)
    const b = w.bodies, low = b.hp[this.seat] < HURT * b.maxHp[this.seat];
    const healing = !driving && low && runeMax(w, this.seat, elementId('life')) > 0 ? HEAL : undefined;
    const lotus = siteOf(w.def).lotus;
    const down = driving ? undefined : downPrompt(w, this.seat, step >= BSTEP.after);
    // the lesson's own words end with the repair: after it, only a while after the glass has jammed
    const since = lotus && step === BSTEP.repair ? w.battery!.wellT[2] - glassJamAt(w.def) : 0, over = since < 0 || since > T(8);
    // the crystal waits to be mended: its key shows only where it works, and from far off an arrow stands for the words (view3d/hud3d.ts)
    const away = step === BSTEP.after ? wellAway(w, this.seat) : 0;
    const lesson = away >= WELL.repairSee ? undefined : away >= WELL.repairReach ? APPROACH : lessonPrompt(step, driving, lotus);
    const p = down ?? (over ? undefined : healing ?? lesson);
    this.drawPrompt(w.enc.state[0] !== 0 ? p : undefined, t);
  }

  /**
   * A lesson's prompt, over the health panel (a mode's banner: the battery's, the yard's, the infirmary's), or nothing
   * for none. The top of the view stays clear: enemies come from there. why: design/2026-12-21-battery-prompt-and-camera
   */
  private drawPrompt(p: YardPrompt | undefined, t: number): void {
    const c = this.tc.x;
    c.clearRect(0, 0, TW, TH); c._fs = null;
    this.layers.top.visible = !!p; this.plate = null;
    if (!p) return;
    // the keys, as pictures, pressing themselves in order (key-caps.ts); the step's one line over them, if any
    const head = p.head ? X.fontText(p.head.toUpperCase()) : '', kw = rowWidth(p.keys), top = head ? 8 : 0, hh = top + (p.keys.length ? 22 : 3);
    const wd = Math.min(TW - 2, Math.max(kw, head.length * 4) + 12), x = Math.round(TW / 2 - wd / 2);
    X.rect(c, x - 1, 0, wd + 2, hh, '#0a0810'); X.rect(c, x, 1, wd, hh - 2, '#1a1726'); X.rect(c, x, 1, wd, 1, '#3a3450');
    if (head) X.text(c, head, Math.round(TW / 2 - head.length * 2), 2, '#ffd860');
    if (p.keys.length) drawKeys(c, p.keys, Math.round(TW / 2 - kw / 2), top + 2, t, p.press);
    this.layers.top.dirty = true;
    const at = promptAt(this.paintRect(), wd + 2, hh);
    place(this.layers.top, at.x - (x - 1), at.y);
    this.plate = { x: at.x, y: at.y, w: wd + 2, h: hh };
  }

  /** A mode's own banner (the battery's lesson, the yard's), where it has one; the waves' is wave-panel.ts. */
  private drawBanner(w: World, t: number): void {
    this.plate = null;
    const c = this.tc.x, room = roomView(w);
    c.clearRect(0, 0, TW, TH); c._fs = null;
    if (room.banner) room.banner(this.bannerKit, w, t); else this.layers.top.visible = false;
  }

  /** Feed it each tick's events (dry runes, casts). */
  onEvent(kind: string, who: number, look: number | undefined, text: string | undefined, t: number): void {
    if (who !== this.seat) return;
    if (kind === 'dry' && look) this.dryAt[look] = t;
    // a cast the campaign hasn't opened yet says so in the spell's banner
    if (kind === 'dry' && text === 'locked') { this.lastCastAt = t; this.lastTitle = 'Sigil - weapons only'; }
    if (kind === 'cast') { this.lastCastAt = t; this.spellRecovery = true; if (text) this.lastTitle = text; }
  }

  /** Call after each sim step, before its events: a spell phase marks the coming recovery as a spell's; idle clears it. */
  noteStep(w: World): void {
    const ph = w.seats.phase[this.seat];
    if (ph === PHASE.idle) this.spellRecovery = false;
    else if (ph !== PHASE.recover) this.spellRecovery = true;
    else if (!this.spellRecovery) this.lastCastAt = -9; // a weapon move also ends the last spell's fading title
  }

  /** Where the painted HUD says element id's cap is on the view (HUD px), set by the 3D view; the infusion's rune lands there. */
  capCentre: (id: number) => { x: number; y: number } | null = () => null;
  /** Where the painted HUD lies on the view (HUD px) and whether it shows, set by the 3D view. */
  paintRect: () => { x: number; y: number; w: number; h: number; shown: boolean } = () => ({ x: 0, y: 0, w: 0, h: 0, shown: false });

  /** The middle of element id's socket on the view (HUD px): where the infusion's rune lands. */
  slotCentre(id: number): { x: number; y: number } {
    const c = this.capCentre(id);
    if (c) return c;
    const r = this.paintRect();
    return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  }

  /** Element id's socket flashes in its colour from t (sim seconds): the infusion's rune landing in it. */
  flashSlot(id: number, t: number): void { this.unlockAt[id] = t; }

  /** Seconds since element id was given this beat (the battery's infusion), else 9. */
  unlockAge(w: World, id: number, t: number): number { return w.battery || w.inf ? t - this.unlockAt[id] : 9; }

  /** Redraws the HUD for time t (sim seconds) and places it at the bottom of a view w x h art px. */
  draw(w: World, t: number, viewW: number, viewH: number): void {
    this.drawBanner(w, t);
    const s = w.seats, i = this.seat;
    // Locked elements (a chapter's gating: max 0) show as empty sockets in the whole bar, filling in as
    // they're given; the bar shows once any rune is.
    let unlocked = 0;
    for (let e = 1; e <= N_EL; e++) {
      const open = styleCap(w, i, e) > 0;
      if (open) unlocked++;
      // an element this beat gives (the last one didn't): its socket fills with a flash
      if (open && !this.unlocked[e] && infused(w) && !possessed(w, i)) this.unlockAt[e] = t; // the battery's infusion: your own first rune
      this.unlocked[e] = open ? 1 : 0;
    }
    const driven = possessed(w, i);
    const L = this.layers.bar;
    L.visible = driven; // a defence has its own bar, in pixels; otherwise the painted HUD shows
    const channel = s.phase[i] === PHASE.channel, spec = s.phase[i] !== PHASE.idle && (s.phase[i] !== PHASE.recover || this.spellRecovery) ? specOf(w, i) : null;
    const upkeep = channel && spec && s.chanTicks[i] >= T(RHYTHM.naturalChannel) ? spec.form : 0;
    if (driven) {
      const c = this.c.x;
      c.clearRect(0, 0, CW, CH); c._fs = null;
      const x0 = Math.round(CW / 2 - PW / 2 + 7), y0 = CH - PH - 1;
      const full = fullMask(w, i);
      // a defence's share is of a full well's R, so the line shortens as the well fails (beat 5)
      this.deviceBar(c, w, i, FLAME_TURRET, x0, y0, t, runeRate(w, i, elementId(FLAME_TURRET.el), full) / RUNES.regen, upkeep === elementId(FLAME_TURRET.el), w.battery!.flow[0]);
      L.dirty = true;
      place(L, Math.round(viewW / 2 - CW / 2), Math.max(0, viewH - CH - 3));
    }
    this.info = this.paintInfo(w, i, t, !driven && unlocked > 0 && !unasked(w, i), spec, channel, upkeep);
  }

  /** What the painted HUD needs besides the world: whether it shows, its banner (the queue or the spell), the guard. */
  private paintInfo(w: World, i: number, t: number, show: boolean, spec: ReturnType<typeof specOf> | null, channel: boolean, upkeep: number): PaintInfo {
    const s = w.seats, queue: number[] = [];
    for (let k = 0; k < s.queueLen[i]; k++) queue.push(s.queue[i * QUEUE_MAX + k]);
    const out: PaintInfo = { show, mode: 'none', title: '', els: [], ghosts: [], channel: false, chanLeft: 0, queue, upkeep, guard: null };
    if (s.guard[i]) {
      const GE = ['shield', 'earth', 'shield', 'fire', 'cold', 'lightning', 'water', 'arcane', 'life'][s.guard[i]] ?? 'shield';
      const name = GUARD_NAME[s.guard[i]] ?? 'mirror';
      out.guard = { el: GE, k: Math.max(0, Math.min(1, s.guardHp[i] / (((ARMS.hp as Record<string, number>)[name] || 70) * guardSize(w, i)))) };
    }
    if (spec || t - this.lastCastAt < 1.0) {
      out.mode = spec ? 'cast' : 'fade';
      out.title = (spec ? spec.title : this.lastTitle).replace(/[^A-Za-z0-9 +\-/.!']/g, ' ').trim();
      if (spec) for (let k = 0; k < s.castLen[i]; k++) { out.els.push(s.castQueue[i * QUEUE_MAX + k]); out.ghosts.push(false); }
      if (channel && spec) { out.channel = true; out.chanLeft = Math.max(0, 1 - s.chanTicks[i] / T(RHYTHM.naturalChannel)); }
    } else if (queue.length) {
      out.mode = 'queue'; out.title = 'Queued';
      queue.forEach((id, k) => { out.els.push(id); out.ghosts.push(s.owe[i * QUEUE_MAX + k] > 0); }); // a ghost rune is regen-filled: it blinks until paid
    }
    return out;
  }

  /** What the painted HUD reads each frame (set by draw). */
  info: PaintInfo = { show: false, mode: 'none', title: '', els: [], ghosts: [], channel: false, chanLeft: 0, queue: [], upkeep: 0, guard: null };

  /** The painted HUD's footprint on the view (HUD px), else the pixel bar's (overlays such as the help panel keep clear of it). */
  barRect(): { x: number; y: number; w: number; h: number } {
    const r = this.paintRect();
    if (r.shown) return r;
    const x0 = Math.round(CW / 2 - PW / 2 + 7), y0 = CH - PH - 1;
    return { x: this.layers.bar.x + x0 - 14, y: this.layers.bar.y + y0 - 15, w: PW + 16, h: PH + 16 };
  }

  /**
   * The bar while you operate a device: the same footprint as the rune bar, all of it given to the device's one element. Each
   * rune is a large cell that fills from the bottom, with the regen flowing along underneath.
   */
  /** `flow`: how much its source still gives, 0..1 (the battery's well): the flow line's track is cut to it, the rest dark red. */
  private deviceBar(c: X.Ctx, w: World, i: number, dev: DeviceBar, x0: number, y0: number, t: number, share: number, drain: boolean, flow = 1): void {
    const id = elementId(dev.el), ramp = X.EL[dev.el], v = w.seats.runes[i * N_EL + id - 1], max = Math.round(runeMax(w, i, id));
    const dryK = t - this.dryAt[id] < 0.5, dry = dryK && Math.floor(t * 8) % 2 === 0;
    X.rect(c, x0 - 1, y0 - 1, PW + 2, PH + 2, '#0a0810'); X.rect(c, x0, y0, PW, PH, dev.plate); X.rect(c, x0, y0, PW, 1, ramp[2]); X.rect(c, x0, y0 + PH - 1, PW, 1, dev.rim);
    const pulse = t - this.spentAt[id] < 0.25 ? 1 : 0;
    X.icon(c, dev.el, x0 + 4, y0 + 3 - pulse, ramp[1]);
    X.text(c, dev.name, x0 + 16, y0 + 5, ramp[0]);
    X.text(c, 'X: STEP AWAY', x0 + PW - 50, y0 + 5, '#c09070');
    const gap = 3, cx0 = x0 + 4, cw = Math.floor((PW - 8 - gap * (max - 1)) / Math.max(1, max)), cy = y0 + 14, ch = 24;
    for (let p = 0; p < max; p++) {
      const x = cx0 + p * (cw + gap), fill = Math.max(0, Math.min(1, v - p));
      X.rect(c, x - 1, cy - 1, cw + 2, ch + 2, dry ? '#a03040' : '#0a0810'); X.rect(c, x, cy, cw, ch, '#1a0e08');
      if (fill <= 0.01) continue;
      const h = Math.max(1, Math.round(fill * ch)), top = cy + ch - h, whole = fill >= 0.999;
      X.rect(c, x, top, cw, h, whole ? ramp[2] : flowCol(ramp, share));
      X.rect(c, x, top, 2, h, ramp[1]);
      X.rect(c, x + cw - 2, top, 2, h, ramp[3]);
      X.rect(c, x, top, cw, 1, whole ? ramp[0] : Math.floor(t * (4 + 14 * share)) % 2 ? ramp[0] : ramp[1]);
    }
    // the flow line: how fast the pool is refilling, and red while a long channel eats into it
    const lw = PW - 8, fw = Math.round(lw * Math.min(1, share)), cap = Math.round(lw * Math.max(0, Math.min(1, flow)));
    X.rect(c, x0 + 4, y0 + 41, lw, 3, '#1a0e08');
    if (cap < lw) {
      // the well failing: what it no longer gives, dark red, its edge flickering
      X.rect(c, x0 + 4 + cap, y0 + 41, lw - cap, 3, '#3a1418');
      X.rect(c, x0 + 4 + cap, y0 + 40, 1, 5, Math.floor(t * 6) % 2 ? '#a03040' : '#ff6a6a');
    }
    if (fw > 0) { X.rect(c, x0 + 4, y0 + 41, fw, 3, drain ? '#ff6a6a' : ramp[2]); X.px(c, x0 + 4 + Math.floor(mod(t * (2 + 10 * share), 1) * fw), y0 + 42, ramp[0]); }
  }

  /** A rune was spent from the pool (a cast): its icon hops. */
  spent(id: number, t: number): void { this.spentAt[id] = t; }
}

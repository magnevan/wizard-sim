/**
 * The HUD over the 3D view (the port's decision 4: the pixel HUD's look, for now). Everything is drawn in HUD px into
 * one small canvas, then scaled up by a whole number onto the transparent 2D canvas View3D lays over the 3D one, so it
 * stays crisp in whole art pixels (screen height / 270, rounded down).
 *
 * Back to front: the marks attached to the world (hud-marks.ts: health bars, numbers, the rally ring), the arrows at the
 * edge to what's off screen (edge-marks-core.ts). The painted HUD (painted-hud.ts), a driven defence's bar (device-panel.ts), a
 * lesson's prompt (prompt-panel.ts) and the waves' panel (wave-panel.ts) are DOM over all of it.
 */
import { waitingSpots } from './homecoming';
import { graduateSpots } from './teaching';
import { paintRoof } from './roof-marker';
import * as THREE from 'three';
import { EL, WELL, onwardDark, selfWorks, siteOf, wellAway, type World } from '@wizard-sim/sim';
import * as X from '../art/px';
import { Captions, GoalArrow } from '../captions';
import type { LandScene } from '../land-map';
import { LetterPanel } from '../letter';
import { HudCore, queueIds } from '../hud-core';
import { gearNow } from '../gear-look';
import { PaintedHud, type HudBox } from '../painted-hud';
import { DevicePanel } from '../device-panel';
import { PromptPanel } from '../prompt-panel';
import { CampPanel } from '../camp-panel';
import { GiftCard } from '../gift-card';
import { PackPanel } from '../pack-panel';
import { REST_ROOM, RestBar } from '../rest-bar';
import { WaitRing } from '../wait-ring';
import { WavePanel } from '../wave-panel';
import { roomView } from '../room-views';
import { edgeMarks, paintMarks, type EdgeCamera, type EdgeMark } from '../edge-marks-core';
import { HudMarks, overBar, overHead } from './hud-marks';
import { Ruler } from '../ruler';
import { optOn } from '../dev-options';
import { FriendRunes } from '../friend-runes';
import { SelfMarks } from '../self-marks';
import type { Camera3D } from './camera3d';
import type { RuneFlight } from './fx/infusion';

/** How far from the view's edges speech keeps, as a share of its height. */
const SPEECH_M = 0.012;
/** The height (u) off-screen arrows aim at: a body's middle. */
const AIM_H = 1.3;
/** How far (u, along the ground) a point behind the camera is brought toward the target, so it projects the right way. */
const BEHIND_R = 20;

/** u above the ground the arrow over the dead well points: clear of the half that still stands. */
const CRYSTAL_H = 4.5;

export class Hud3D {
  /** The rune HUD; its seat is the local player's. */
  readonly core = new HudCore(0);
  readonly marks = new HudMarks();
  /** The painted rune keyboard, the Bindings, wards and buffs over it and what you wear (DOM over the view). */
  readonly paint: PaintedHud;
  /** The bar of the defence you drive (DOM). */
  private readonly device: DevicePanel;
  /** A lesson's prompt (DOM). */
  private readonly asks: PromptPanel;
  /** The party's pack and the merchant's wares (DOM). */
  readonly pack: PackPanel;
  /** How rested you are, on the roads (DOM). */
  readonly rest: RestBar;
  /** Distances in u over the fight (Tools panel). */
  private readonly ruler: Ruler;
  /** How long a queued spell still waits, round the cursor (DOM). */
  readonly wait: WaitRing;
  /** What each friend has queued, over their health bar (DOM). */
  private readonly friends: FriendRunes;
  /** Your health, Concentration and queued runes, at your wizard (DOM). */
  private readonly self: SelfMarks;
  /** What there is to do at a camp in the evening (DOM). */
  readonly camp: CampPanel;
  /** What the people of a story give you (DOM). */
  private readonly gift: GiftCard;
  /** The waves' banner, the power-ups and the run's last card (DOM). */
  private readonly waves: WavePanel;
  /** What somebody near is saying, by their head (DOM). */
  private readonly spoken: Captions;
  /** The scene of the land that is drawn, if it is one. */
  land: LandScene | undefined;
  /** What somebody out there is saying (captions.ts). */
  get said(): Captions['said'] { return this.spoken.said; }
  /** Is that seat's wizard this screen's (View3D.isLocal)? */
  isLocal: (seat: number) => boolean = () => true;
  /** The friend the view is with while this screen's wizard is out (friend-look.ts), or -1. */
  watched = -1;
  /** The letter that ends the opening (DOM). */
  private readonly letter: LetterPanel;
  /** The way to the well's crystal (DOM). */
  private readonly goal: GoalArrow;
  private paintBox: HudBox = { x: 0, y: 0, w: 0, h: 0, k: 1 };
  /** The marks at the view's edge: their own canvas, at the screen's full resolution, on the page only while there are any. */
  private readonly edge = document.createElement('canvas');
  private readonly edgeCtx: CanvasRenderingContext2D;
  private art = X.canvas(1, 1);
  private out: CanvasRenderingContext2D;
  /** Screen px per HUD px. */
  base = 1;
  hudW = 1;
  hudH = 1;
  private dpr = 1;
  private sw = 1;
  private sh = 1;
  private lastTick = 0;
  private epoch = 0;
  private readonly night = document.createElement('div');
  private nightAt = 0;
  private v = new THREE.Vector3();
  /** `canvas`: the 2D canvas over the 3D one. */
  constructor(private canvas: HTMLCanvasElement) {
    this.out = canvas.getContext('2d')!;
    canvas.style.imageRendering = 'pixelated';
    this.edge.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:none';
    this.edgeCtx = this.edge.getContext('2d')!;
    this.night.style.cssText = 'position:absolute;inset:0;pointer-events:none;display:none;background:#04040c';
    this.night.className = 'world'; // (moment-view.ts leaves it be)
    canvas.after(this.edge);
    canvas.before(this.night);
    this.friends = new FriendRunes(canvas.parentElement!); // (under the panels)
    this.ruler = new Ruler(canvas.parentElement!); // (under your own bars and the panels)
    this.self = new SelfMarks(canvas.parentElement!);
    this.marks.over = (s) => (s === this.marks.own ? Math.max(0, this.self.room / this.base - 6) : this.friends.room[s] / this.base);
    this.paint = new PaintedHud(canvas.parentElement!);
    this.device = new DevicePanel(canvas.parentElement!);
    this.asks = new PromptPanel(canvas.parentElement!);
    this.pack = new PackPanel(canvas.parentElement!);
    this.rest = new RestBar(canvas.parentElement!);
    this.wait = new WaitRing(canvas.parentElement!);
    this.camp = new CampPanel(canvas.parentElement!);
    this.gift = new GiftCard(canvas.parentElement!);
    this.waves = new WavePanel(canvas.parentElement!);
    this.spoken = new Captions(canvas.parentElement!);
    this.goal = new GoalArrow(canvas.parentElement!);
    this.letter = new LetterPanel(canvas.parentElement!, () => location.assign(location.pathname));
    this.core.capCentre = (id) => { const p = this.paint.capCentre(id); return p ? { x: p.x / this.base, y: p.y / this.base } : null; };
    this.core.paintRect = () => { const r = this.paint.rect, k = this.base; return { x: r.x / k, y: r.y / k, w: r.w / k, h: r.h / k, shown: r.shown }; };
  }

  set seat(s: number) { this.core.seat = s; }
  get seat(): number { return this.core.seat; }

  /** The view's size in CSS px (the overlay canvas has been sized to it). */
  resize(screenW: number, screenH: number): void {
    this.sw = screenW; this.sh = screenH;
    this.base = Math.max(1, Math.floor(screenH / 270));
    this.hudW = Math.ceil(screenW / this.base); this.hudH = Math.ceil(screenH / this.base);
    const d = this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.edge.width = Math.round(screenW * d); this.edge.height = Math.round(screenH * d);
    this.art.c.width = this.hudW; this.art.c.height = this.hudH;
    this.art.x.imageSmoothingEnabled = false; this.art.x._fs = null;
    this.paintBox = this.paint.resize(screenW, screenH); this.asks.resize(this.paintBox); this.device.resize(screenW, screenH, this.paintBox.k); this.self.resize(screenH);
    this.wait.resize(screenH); this.friends.resize(screenH); this.rest.place(screenW / 2, screenH, this.paintBox.k * 0.9); this.spoken.resize(); this.waves.resize(screenH); this.pack.resize(screenW, screenH); this.camp.resize(screenW, screenH); this.gift.resize(screenW, screenH);
  }

  /** What the bottom of the view is taken by, for whatever keeps clear of it (CSS px): the driven defence's bar, or the painted HUD (its place, shown or not). */
  barRect(): { x: number; y: number; w: number; h: number } { return this.device.lies ?? this.paintBox; }

  /** Has seat s's reader folded their letter (letter.ts)? */
  folded(s: number): boolean { return this.letter.isFolded(s); }

  /** After each shown sim step: its events (dry runes, casts, hits). */
  afterStep(w: World): void {
    const t = this.simTime(w), s = w.seats;
    this.core.noteStep(w);
    for (const e of w.events) {
      this.core.onEvent(e.kind, e.who, e.look, e.text, t);
      this.marks.onEvent(e.kind, e.who, e.x, e.y, e.amount, e.text, e.tick, t);
      if (e.kind === 'dry' && e.look === EL.shield && e.amount && e.who === this.core.seat) this.self.shieldShort(w, e.who, e.amount);
      if (e.kind === 'blink' && e.who === this.core.seat) this.paint.worn.blinked(t);
      // (short of Concentration, or a Blink with something in its way or too soon after the last: the aim was right, so Space isn't what is missing)
      if (e.refused && e.who === this.core.seat) this.core.refuse(t, queueIds(w, e.who).join(), e.amount === undefined && e.x2 === undefined && e.text !== 'locked' && selfWorks(w, e.who));
      if (e.kind === 'cast' && e.who === this.core.seat) for (let k = 0; k < s.castLen[e.who]; k++) this.core.spent(s.castQueue[e.who * 5 + k], t);
    }
  }

  /**
   * Draws the HUD for this frame. `at` gives where body i is drawn (sim u), `ground` the scene point of the ground under a
   * sim point.
   */
  draw(w: World, alpha: number, now: number, cam: Camera3D, at: (i: number) => [number, number], ground: (x: number, y: number) => THREE.Vector3): void {
    const t = this.simTime(w, alpha), ct = now / 1000, c = this.art.x, k = this.base;
    this.drawNight(Math.max(w.night?.dark[0] ?? 0, onwardDark(w)));
    const under = w.tired ? REST_ROOM : 0;
    const armed = !!gearNow(w, this.seat);
    if (this.paint.under !== under || this.paint.armed !== armed) { this.paint.under = under; this.paint.armed = armed; this.resize(this.sw, this.sh); }
    c.clearRect(0, 0, this.hudW, this.hudH); c._fs = null;
    const toHud = (x: number, y: number, h: number): { x: number; y: number } => {
      const g = ground(x, y), p = this.project(cam, g.x, g.y + h, g.z, false);
      return { x: p.x / k, y: p.y / k };
    };
    this.friends.update(w, this.seat, t, (s) => {
      const [sx, sy] = at(s), g = ground(sx, sy), m = this.project(cam, g.x, g.y + AIM_H, g.z, false), p = overBar(w, s, { at, toHud, lift: this.lift });
      return m.x > 0 && m.x < this.sw && m.y > 0 && m.y < this.sh ? { x: p.x * k, y: p.y * k } : null; // (NaN is off the view too)
    });
    const me = this.seat, [mx, my] = at(me), feet = toHud(mx, my, 0), seen = w.bodies.kind[me] > 0 && feet.x > 0 && feet.x < this.hudW && feet.y > 0 && feet.y < this.hudH, head = overHead(w, me, { at, toHud, lift: this.lift });
    this.marks.own = seen && this.paint.rect.shown ? me : -1;
    this.marks.draw(c, w, { at, toHud, lift: this.lift }, t, ct);
    this.ruler.update(optOn('ruler') && w.bodies.kind[me] > 0 ? { me: [mx, my], aim: this.cursor(w, me) } : null, (x, y) => { const g = ground(x, y); return this.project(cam, g.x, g.y, g.z, false); });
    const play = { x0: 0, y0: 0, x1: this.sw, y1: this.sh - this.barRect().h };
    const bar = this.device.lies, block = bar ? { x0: bar.x, y0: bar.y, x1: bar.x + bar.w, y1: bar.y + bar.h } : this.paint.rect.shown ? this.paint.covers : undefined;
    const edgeCam: EdgeCamera = {
      playRect: () => ({ x0: 0, y0: 0, x1: this.sw, y1: this.sh }),
      hidden: (x, y) => !!block && x > block.x0 && x < block.x1 && y > block.y0,
      viewToScreen: (x, y) => { const g = ground(x, y); return this.project(cam, g.x, g.y + AIM_H, g.z, true); },
    };
    const size = Math.max(0.7, this.sh / 1080), tip = this.paint.tipBox(), covers = [...this.waves.covers(), ...(block ? [block] : []), ...(this.asks.lies ? [this.asks.lies] : [])];
    this.drawEdge(edgeMarks(w, edgeCam, size, at, tip ? [...covers, tip] : covers, (s) => s === this.watched || this.isLocal(s)), size, ct);
    const away = wellAway(w, this.seat), well = away >= WELL.see && away < Infinity ? siteOf(w.def).well : undefined;
    const onWell = (h: number) => { const g = ground(well![0], well![1]); return this.project(cam, g.x, g.y + h, g.z, true); };
    this.goal.update({ x0: 0, y0: 0, x1: this.sw, y1: play.y1 }, well ? onWell(AIM_H) : undefined, well ? onWell(CRYSTAL_H) : undefined, ct);
    this.core.update(w, t); this.device.update(this.core.device);
    this.self.update(w, me, t, this.core.info, seen ? { head: { x: head.x * k, y: head.y * k }, feet: { x: feet.x * k, y: feet.y * k } } : null, { x: this.sw / 2, y: play.y1 }, { x1: this.sw, y1: play.y1 });
    this.paint.update(w, t, this.core); this.waves.update(w, this.seat, !!roomView(w).banner); this.asks.update(this.watched >= 0 ? { head: `Watching player ${this.watched + 1}`, keys: [] } : this.core.prompt, t); this.pack.update(w, this.seat, t); this.camp.update(w, this.seat, this.pack.open !== '');
    this.rest.update(w, this.seat, this.paint.rect.shown);
    this.wait.update(w, this.seat, t, alpha, this.paint.rect.shown);
    this.gift.update(w, this.seat, ct, (i, h) => { const [x, y] = at(i), g = ground(x, y); return this.project(cam, g.x, g.y + h, g.z, false); });
    this.letter.update(w, this.isLocal);
    const m = Math.round(this.sh * SPEECH_M);
    this.spoken.update(w, this.seat, {
      view: { x0: m, y0: m, x1: this.sw - m, y1: play.y1 - m }, foot: block && { x0: block.x1 + m, y0: m, x1: this.sw - m, y1: this.sh - m }, prompt: this.asks.lies, own: this.self.lies,
      others: [...graduateSpots(w), ...waitingSpots(w)], at, now: ct, land: this.land, toScreen: (x, y, h) => { const g = ground(x, y); return this.project(cam, g.x, g.y + h, g.z, true); },
    });
    this.asks.makeRoom(this.spoken.speaks);
    this.drawRune(c, t, toHud);
    if (this.caption) { const wd = this.caption.length * 4 + 6, x = Math.round(this.hudW / 2 - wd / 2); X.rect(c, x, 36, wd, 11, '#0a0810'); X.text(c, this.caption, x + 3, 39, '#ffd860'); }
    const o = this.out;
    o.clearRect(0, 0, this.canvas.width, this.canvas.height);
    o.imageSmoothingEnabled = false;
    o.drawImage(this.art.c, 0, 0, this.hudW * k, this.hudH * k);
    if (w.mine) paintRoof(o, w, this.seat, at(this.seat)[0], this.sw, play.y1, t, (x, y) => { const g = ground(x, y); return this.project(cam, g.x, g.y, g.z, true); });
  }

  /** The screen going dark as a camp falls asleep (sim night-camp.ts), under the HUD. */
  private drawNight(dark: number): void {
    const q = Math.round(dark * dark * (3 - 2 * dark) * 100) / 100;
    if (q === this.nightAt) return;
    this.nightAt = q;
    this.night.style.display = q ? '' : 'none'; this.night.style.opacity = String(q);
  }

  private drawEdge(marks: readonly EdgeMark[], size: number, ct: number): void {
    const show = marks.length ? '' : 'none', c = this.edgeCtx;
    if (this.edge.style.display !== show) this.edge.style.display = show;
    if (!marks.length) return;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.edge.width, this.edge.height);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    paintMarks(c, marks, size, ct);
  }

  /**
   * The infusion's rune (fx/infusion.ts rune): a mote of the element's light from the wizard's chest, up and over into its
   * socket, which flashes as it lands (HudCore.flashSlot).
   */
  private drawRune(c: X.Ctx, t: number, toHud: (x: number, y: number, h: number) => { x: number; y: number }): void {
    const r = this.rune;
    if (!r) return;
    const id = r.look;
    if (r.u >= 1) { if (t - this.runeLanded > 2) { this.runeLanded = t; this.core.flashSlot(id, t); } return; }
    const from = toHud(r.x, r.y, r.h), to = this.core.slotCentre(id);
    if (Number.isNaN(from.x)) return;
    const e = r.u * r.u * (3 - 2 * r.u), x = from.x + (to.x - from.x) * e, y = from.y + (to.y - from.y) * e - Math.sin(Math.PI * r.u) * this.hudH * 0.18;
    const R = r.ramp, px = Math.round(x), py = Math.round(y);
    // a pixel mote: a soft square of the ramp round a white core, and a short tail behind it
    for (let k = 1; k <= 4; k++) { const back = Math.max(0, r.u - k * 0.04), eb = back * back * (3 - 2 * back); c.fillStyle = R[3]; c.globalAlpha = 0.5 - k * 0.1; c.fillRect(Math.round(from.x + (to.x - from.x) * eb) - 1, Math.round(from.y + (to.y - from.y) * eb - Math.sin(Math.PI * back) * this.hudH * 0.18) - 1, 2, 2); }
    c.globalAlpha = 1;
    c.fillStyle = R[4] ?? R[3]; c.fillRect(px - 3, py - 2, 6, 4); c.fillRect(px - 2, py - 3, 4, 6);
    c.fillStyle = R[2]; c.fillRect(px - 2, py - 1, 4, 2); c.fillRect(px - 1, py - 2, 2, 4);
    c.fillStyle = '#ffffff'; c.fillRect(px - 1, py - 1, 2, 2);
    c._fs = null;
  }

  /** Where the mouse points on the map (sim u), for seat s's wizard (main3d sets it). */
  cursor: (w: World, s: number) => [number, number] = (w, s) => [w.bodies.x[s], w.bodies.y[s]];

  /** How far off the ground body i hangs, u (View3D sets it). */
  lift: (i: number) => number = () => 0;

  /** A line of dev text at the top (the infusion demo's takes); null when none. */
  caption: string | null = null;

  /** The infusion's rune in flight this frame (View3D sets it from fx/infusion.ts); null when none. */
  rune: RuneFlight | null = null;
  private runeLanded = -9;

  /**
   * A scene point -> CSS px. Behind the camera it's NaN, or with `pull` the point is brought along the ground toward the
   * camera's target until it's in front, so an arrow to it still points the right way.
   */
  private project(cam: Camera3D, x: number, y: number, z: number, pull: boolean): { x: number; y: number } {
    const v = this.v.set(x, y, z).applyMatrix4(cam.cam.matrixWorldInverse);
    if (v.z > -cam.cam.near) {
      if (!pull) return { x: NaN, y: NaN };
      const T = cam.target, dx = x - T.x, dz = z - T.z, l = Math.hypot(dx, dz) || 1, s = Math.min(1, BEHIND_R / l);
      return cam.project(T.x + dx * s, y, T.z + dz * s);
    }
    return cam.project(x, y, z);
  }

  /** Sim seconds, carried on across a room change so a new room's clock doesn't run the old one's effects backwards. */
  private simTime(w: World, alpha = 0): number {
    const tick = w.clock[0];
    if (tick < this.lastTick) { this.epoch += this.lastTick / 60 + 60; this.marks.reset(); }
    this.lastTick = tick;
    return (tick + alpha) / 60 + this.epoch;
  }
}

/**
 * What a moment of a big fight looks like (sim moment.ts): the camera goes in on whoever acts, dark bars close in from above and
 * below, the edges of the picture and the runes fade, and everybody but them stands as if time had stopped. A small line says how to go on.
 */
import { LANDLORD, MAX_SEATS, SIM_HZ, chairNow, classNow, cookNow, deerNow, markerOf, moment, oathNow, sunNow, trollNow, type MomentName, type World } from '@wizard-sim/sim';
import type { BodyFx } from './fx/infusion';

/** u up the screen from their feet that it looks at, s in and back out, and s before the end that it starts back, so that the view is yours again as time goes on. */
const LOOK = { up: 1.4, into: 0.9, back: 0.55, early: 0.65 };
/** The ox is as big as a cottage, and the roots tear out of the ground all round him. */
const OX_PULL = 0.85;
/** The share of the usual ground shown at the closest, and that share where a moment isn't best seen that close: his hat hides his face as he looks for his dead, and the lantern tells it. */
const PULL = 0.36, PULLS: Partial<Record<MomentName, number>> = { alone: 0.5, horn: 0.5, tears: 0.62, dismissed: 0.56, stirs: OX_PULL, uproots: OX_PULL, gift: 0.55, letterNot: 0.55, letterHome: 0.55, armTorn: 0.5, armSlips: 0.5, lordSits: 0.55, sunLit: 0.48, sunDown: 0.48, gateFalls: 0.72, larderEmpty: 0.62, sitsDown: 0.62, kitchenShut: 0.42 };
/** u further up the screen it looks at where somebody tall is in it too (the warlord beside his reader), or down it where something falls (the Landlord's arm), the high priest under his wheel. */
const HIGHER: Partial<Record<MomentName, number>> = { letterNot: 1.6, letterHome: 1.6, armTorn: 0.6, armSlips: -0.5, sunLit: 1.3, sunDown: 1.1, gateFalls: 1.5, larderEmpty: 1.5, sitsDown: 1 };
/** s into the horn's moment that the view leaves the king for Yrsa, and s it takes. */
const OVER = { from: 1.9, takes: 0.6 };
/** Moments of somebody who is no body, or that begin close and end wide: the share of the usual ground shown at first and at last, s from which it goes over and that it takes, and what it looks at (sim x, y, and u above the ground). */
const GOES: Partial<Record<MomentName, { from: number; to: number; at: number; takes: number; look: (w: World) => readonly [Spot, Spot, number] }>> = {
  calls: { from: 0.45, to: 1.12, at: 2.1, takes: 1, look: stones }, strikes: { from: 0.5, to: 0.95, at: 2.25, takes: 0.7, look: stones }, whole: { from: 0.45, to: 0.8, at: 2.5, takes: 1.1, look: (w) => { const [him, to, up] = stones(w); return [him, { x: (him.x + to.x) / 2, y: (him.y + to.y) / 2 }, up]; } },
  hangs: { from: 0.48, to: 0.48, at: 2.4, takes: 0.8, look: (w) => { const [to] = chair(w), c = chairNow(w) ?? to; return [{ x: c.x, y: c.y }, to, 1]; } }, village: { from: 0.38, to: 0.58, at: 0.9, takes: 1.2, look: chair },
  takesLadle: { from: 0.56, to: 0.44, at: 0.5, takes: 0.7, look: ladle },
  // (the lid goes on beside him, and then he is seen to notice)
  sunLid: { from: 0.85, to: 0.5, at: 5.2, takes: 0.7, look: pit },
  slides: { from: 0.95, to: PULL, at: 2.5, takes: 0.6, look: mine },
};
interface Spot { x: number; y: number }
/** The village under the mine, as the hill goes over it, and then Vidar, sawing on. (It lies far below the crystal's floor, so the view aims further south than it is.) */
function mine(w: World): readonly [Spot, Spot, number] { const c = markerOf(w.def, 'crystal-0') ?? { x: 0, y: 0 }, v = classNow(w)?.vidar ?? -1; return [{ x: c.x, y: c.y + 41 }, v < 0 ? c : { x: w.bodies.x[v], y: w.bodies.y[v] }, LOOK.up]; }
/** Half way from the pit to its high priest, and then him. */
function pit(w: World): readonly [Spot, Spot, number] { const p = markerOf(w.def, 'pit') ?? { x: 0, y: 0 }, i = sunNow(w)?.priest ?? -1, him = i < 0 ? p : { x: w.bodies.x[i], y: w.bodies.y[i] }; return [{ x: (p.x + him.x) / 2, y: (p.y + him.y) / 2 }, him, LOOK.up]; }
/** Between the troll and the Cook. */
function ladle(w: World): readonly [Spot, Spot, number] { const t = trollNow(w)?.i ?? -1, c = cookNow(w)?.i ?? t, b = w.bodies, at = t < 0 ? { x: 0, y: 0 } : { x: (b.x[t] + b.x[c]) / 2, y: (b.y[t] + b.y[c]) / 2 }; return [at, at, 2.2]; }
function stones(w: World): readonly [Spot, Spot, number] { const him = deerNow(w, 0), mid = markerOf(w.def, 'stag') ?? him; return [him, { x: (him.x + mid.x * 2) / 3, y: (him.y + mid.y * 2) / 3 }, 2.3]; }
function chair(w: World): readonly [Spot, Spot, number] { const c = chairNow(w), at = c && c.chief >= 0 ? { x: (c.x + w.bodies.x[c.chief]) / 2, y: (c.y + w.bodies.y[c.chief]) / 2 } : { x: 0, y: 0 }; return [at, at, 1.8]; }
/** Each bar's share of the height, and s after which the line shows. */
const BAR = 0.09, SAYS = 0.9;
/** s before the end that the runes and marks come back, the bars nearly gone. */
const HUD = 0.3;
/** s to turn to the camera, and back. */
const TURNS = 0.3;
/** How far past the camera he turns (radians), where his shovel would else reach into the book's stand; and the Landlord, whose seat doesn't show from the front (as far as he turns by himself: LANDLORD.aside). */
const PAST: Partial<Record<MomentName, number>> = { alone: 0.7, lordSits: LANDLORD.aside.turns * Math.PI * 2 };
const SOUTH = Math.PI / 2, TAU = Math.PI * 2;
const smooth = (k: number): number => k * k * (3 - 2 * k);
const clamp = (k: number): number => Math.max(0, Math.min(1, k));

const CSS = `.moment { position: absolute; inset: 0; pointer-events: none; overflow: hidden; opacity: 0; z-index: 3; }
.moment i { position: absolute; left: 0; right: 0; height: ${BAR * 100}%; background: #0a070e; }
.moment i:first-child { top: 0; } .moment i:last-of-type { bottom: 0; }
.moment div { position: absolute; inset: 0; background: radial-gradient(ellipse 62% 66% at 50% 48%, transparent 45%, rgba(8, 4, 16, 0.62) 100%); }
.moment p { position: absolute; right: 2.2%; bottom: 0; height: ${BAR * 100}%; margin: 0; display: flex; align-items: center; gap: 0.6em; font: 500 clamp(12px, 1.9vh, 22px) Georgia, serif; color: #d9cba8; opacity: 0; }
.moment p b { display: inline-block; position: relative; overflow: hidden; padding: 0.1em 0.6em; border: 1px solid #a8926a; border-radius: 4px; font-weight: 500; }
.moment-on > :not(.moment, .speech, .world) { transition: opacity 0.35s; }
.in-moment > :not(.moment, .speech, .world) { opacity: 0 !important; }
.moment-on > .speech-say { opacity: var(--moment); transition: none; left: 50%; top: auto; bottom: 0; height: ${BAR * 100}%; width: max-content !important; max-width: 62%; display: flex; flex-direction: column; align-items: center; justify-content: center; transform: translateX(-50%) !important; background: none; border: 0; box-shadow: none; padding: 0; font-size: clamp(15px, 2.5vh, 30px); }
.moment-on > .speech-say:not(.on), .moment-on > .speech-say svg { display: none; }
.moment p b u { position: absolute; inset: 0; background: #d9cba8; opacity: 0.45; transform-origin: left; transform: scaleX(0); }`;

export class MomentView {
  private readonly root = document.createElement('div');
  private readonly bars: HTMLElement[]; private readonly line: HTMLElement; private readonly fill: HTMLElement; private readonly friends: HTMLElement;
  private k = 0;
  private at = { x: 0, y: 0, pull: PULL };

  /** `watched`: in a recording, where nobody can hold a key to go on. */
  constructor(private readonly host: HTMLElement, watched = false) {
    const style = document.createElement('style');
    style.textContent = CSS;
    this.root.className = 'moment';
    this.root.innerHTML = '<i></i><div></div><i></i><p><b><u></u>Space</b><span>hold to go on</span><span></span></p>';
    this.bars = [...this.root.querySelectorAll('i')]; this.line = this.root.querySelector('p')!; this.fill = this.root.querySelector('u')!; this.friends = this.root.querySelectorAll('span')[1];
    if (watched) this.line.style.display = 'none';
    host.append(style, this.root);
  }

  /** The world was put to another time: in as far as it would be by now, at once. */
  jumped(w: World): void { const m = moment(w); this.k = m ? clamp(Math.min(m.t / LOOK.into, (m.s - m.t) / LOOK.early)) : 0; }

  /** Once a frame, `dt` real s: how far in it is (0 to 1), how far over to them (they are in the picture before it is close, and until it has gone back), and where the view goes then. */
  frame(w: World, dt: number, me: number): { k: number; over: number; x: number; y: number; pull: number } {
    const m = moment(w), b = w.bodies;
    if (m) this.at = { x: b.x[m.by], y: b.y[m.by] - LOOK.up - (HIGHER[m.name] ?? 0), pull: PULLS[m.name] ?? PULL };
    // (the king speaks first, and it goes over to his captain for her answer)
    const king = m?.name === 'horn' ? oathNow(w)?.king ?? -1 : -1;
    if (m && king >= 0) { const to = smooth(clamp((m.t - OVER.from) / OVER.takes)); this.at.x += (b.x[king] - b.x[m.by]) * (1 - to); this.at.y += (b.y[king] - 0.8 - b.y[m.by]) * (1 - to); }
    // (he and the door beside him, all of both)
    if (m?.name === 'tears') this.at.y -= 1.2;
    // (and her with him at her feet, crown and all)
    if (m?.name === 'dismissed') this.at.y += 2;
    const way = m && GOES[m.name];
    if (way) { const [from, to, up] = way.look(w), k = smooth(clamp((m.t - way.at) / way.takes)); this.at = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k - up, pull: way.from + (way.to - way.from) * k }; }
    const goes = !!m && m.t < m.s - LOOK.early;
    this.k = clamp(this.k + (goes ? dt / LOOK.into : -dt / LOOK.back));
    const k = smooth(this.k), shown = k > 0;
    this.root.style.opacity = shown ? '1' : '0';
    // (what it hides comes back as the bars leave, and his line comes and goes with its bar)
    this.host.classList.toggle('moment-on', !!m); this.host.classList.toggle('in-moment', !!m && m.t < m.s - HUD);
    if (m) this.host.style.setProperty('--moment', String(clamp(k * 2 - 1)));
    if (shown) {
      this.bars[0].style.transform = `translateY(${(k - 1) * 100}%)`; this.bars[1].style.transform = `translateY(${(1 - k) * 100}%)`;
      (this.root.children[1] as HTMLElement).style.opacity = String(k);
      this.line.style.opacity = m ? String(k * clamp((m.t - SAYS) / 0.4) * 0.85) : '0';
      let all = 0, ready = 0;
      for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) { all++; if (m && m.pass(s) >= 1) ready++; }
      this.fill.style.transform = `scaleX(${m && me >= 0 ? m.pass(me) : 0})`;
      const text = all > 1 ? `${ready} of ${all}` : '';
      if (this.friends.textContent !== text) this.friends.textContent = text;
    }
    return { k, over: smooth(clamp(this.k * 1.7)), ...this.at };
  }
}

/** How far body i has turned from the way it faces to the camera (radians), `t` s into something of `s` s. */
export const toCamera = (w: World, i: number, t: number, s: number, past = 0): number => (((SOUTH + past - w.bodies.face[i] * TAU) % TAU + TAU * 1.5) % TAU - TAU / 2) * smooth(Math.min(clamp(t / TURNS), clamp((s - t) / TURNS)));

/** Is who acts in it a body, or the chief in his chair, so that it can be seen without the room's own scene? */
export const momentShows = (m: { name: MomentName }): boolean => !GOES[m.name] || m.name === 'hangs' || m.name === 'village';

/** Body i as it acts, `more` steps past the last one; null for everybody else. */
export function momentBodyFx(w: World, i: number, more: number): BodyFx | null {
  const m = moment(w);
  if (m?.by !== i || GOES[m.name]) return null; // (the stag is no body, and the chief moves with his chair: stag.ts, chair.ts)
  const t = m.t + more / SIM_HZ;
  return { lift: 0, lean: 0, away: [1, 0], flash: 0, move: m.clip, t, turn: toCamera(w, i, t, m.s, PAST[m.name]) };
}

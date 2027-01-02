/**
 * What people in the opening say (sim talk.ts says which line): a box over the head of whoever says it, their name over
 * the words, with a tail to them (speech-place.ts), or at the screen's edge with an arrow to them while they are off it. A
 * far-off sound told in words has nobody to stand over, so it is a line at the top; a place's name stands there large, with no box. Their look follows the painted HUD
 * (hud-style.ts). They take no input.
 */
import { bellLandLine, ARCH, MAX_SEATS, OX, captionNow, classLine, crystalGivesOut, lineWho, siteOf, soundNow, speakerAt, speakerBody, speakingFor, folkLine, lakeLine, nearClass, nearSun, nearWar, stopLine, wardedLine, wellDry, nearOath, oathLine, oathNow, gangLine, cookLine, oxNow, sledgeLine, sunLine, yokeLine, type FolkLine, type Line, type SpeakerKey, type World } from '@wizard-sim/sim';
import { onTop } from './view3d/hud-marks';
import { PERCH } from './view3d/oath-army';
import { upTree } from './view3d/villagers';
import { signLine } from './signposts';
import { withNames } from './village-names';
import type { LandScene } from './land-map';
import { placeSpeech, type Rect, type Side } from './speech-place';

/** What somebody out there says to these seats: he who calls the dead before the people round him, and those before goblins at their packing. */
export const folkSay = (w: World, seats: readonly number[]): FolkLine | undefined => wardedLine(w, seats) ?? folkLine(w, seats) ?? stopLine(w, seats) ?? yokeLine(w) ?? (nearClass(w, seats) ? classLine(w) : undefined) ?? (nearWar(w, seats) ? sledgeLine(w) : undefined) ?? lakeLine(w, seats) ?? (nearSun(w, seats) ? sunLine(w) : undefined) 
  ?? (nearOath(w, seats) ? oathLine(w) : undefined) ?? gangLine(w) ?? (w.trip ? bellLandLine(w, seats) : cookLine(w));

const CSS = `
.speech { position: absolute; left: 0; top: 0; z-index: 4; pointer-events: none; user-select: none; opacity: 0; transition: opacity .15s;
  box-sizing: content-box; width: max-content; padding: .4em .95em .5em; text-align: center; border-radius: .5em; text-wrap: balance;
  background: #1a0d18; border: .09em solid #c98b3c; box-shadow: 0 .15em .6em #000a, inset 0 0 0 .09em #3a2418;
  font: 400 clamp(15px, 1.95vh, 28px)/1.3 'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif; color: #f3e6cc; text-shadow: 0 1px 2px #000; }
.speech.on { opacity: 1; }
.speech.shout { padding: .15em .6em .25em; font-weight: 700; }
.speech.shout b { display: none; }
.speech b { display: block; font-size: .84em; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: #ffe2a0; }
.speech-sound { left: 50%; top: 1.85vh; transform: translateX(-50%); max-width: min(34em, 90%); background: #1a0d18b3; }
.speech-sound.title { top: 9vh; max-width: none; border: 0; background: none; box-shadow: none; font-size: clamp(30px, 6vh, 84px); line-height: 1.1;
  text-shadow: 0 .04em .08em #000, 0 0 .5em #1a0d18, 0 0 .9em #1a0d18; transition: opacity 1s; }
.speech-sound.title b { font-size: .42em; margin-bottom: .35em; text-shadow: 0 .06em .12em #000, 0 0 .6em #1a0d18; }
.speech-say { max-width: min(23em, 60%); will-change: transform; }
.speech-say svg { position: absolute; left: 0; top: 0; width: 1.5em; height: 1.5em; margin: -.75em 0 0 -.75em; overflow: visible; }
.speech-say.far svg { width: 3.8em; height: 3.8em; margin: -1.9em 0 0 -1.9em; }
.speech-say:not(.far) .arrow, .speech-say.far .tail { display: none; }
.speech-goal { position: absolute; left: 0; top: 0; z-index: 4; pointer-events: none; font-size: clamp(15px, 1.95vh, 28px); width: 3.8em; height: 3.8em; margin: -1.9em 0 0 -1.9em; overflow: visible; }
`;
/** The edge's arrow, long and narrow. */
const ARROW = '<path d="M1.5 -5.5 L17 0 L1.5 5.5 L4.5 0 Z" fill="#e0a044" stroke="#1a0d18" stroke-width="2" stroke-linejoin="round" paint-order="stroke"/>';
/** How far (ems of the speech font) the goal's arrow keeps its middle inside the view, so that all of it shows. */
const GOAL_INSET = 1.6;
/** The tail: a point 10 px past the rim (in its own 24 px square, the rim through the middle), its base inside the box so that the rim is broken there. And the edge's arrow, long and narrow so its way is plain, all of it outside the box. */
const TAIL = '<svg viewBox="-12 -12 24 24"><g class="tail"><path d="M-2.4 -8 L10 0 L-2.4 8 Z" fill="#1a0d18"/><path d="M0 -7.4 L10 0 L0 7.4" fill="none" stroke="#c98b3c" stroke-width="1.5" stroke-linejoin="round"/></g>'
  + ARROW.replace('<path', '<path class="arrow"') + '</svg>';
/** How far the tail, and the edge's arrow, reach out of the box with the air past them, in ems. */
const TAIL_EM = 0.8, ARROW_EM = 2.8;
/** How high (u) over where they stand a speaker's head ends. */
export const HEAD = 2.8;
/** Those taller; and the Water well's keeper, up to the top of their ward's arc (view3d/fx/ward-arc.ts). */
const HEADS: Partial<Record<SpeakerKey, number>> = { sergeant: 3.3, gateSergeant: 3.3, wellKeeper: 3.8 };
/** The same for bodies taller than most (Yrsa's plume, the king's crown, the warlord's pot, the high priest's wheel, the Cook's hat, the necromancer's lantern held up). */
const TALL: Partial<Record<number, number>> = { [ARCH.yrsa]: 5.7, [ARCH.king]: 5.6, [ARCH.warlord]: 5.2, [ARCH.sunpriest]: 4.6, [ARCH.bellCook]: 3.8, [ARCH.necromancer]: 4.4, [ARCH.captain]: 3.3, [ARCH.fencer]: 3.1, [ARCH.doorwoman]: 3.1 };
/** A wizard's hat's tip (u). */
const HAT = 3.1;
/** Up to the bar over the yoke on the ox (u). */
const OX_HIGH = 7;
/** u: how much of the battery's crystal and its stone the words keep off, once it has burst; and how high its arms stand, where a box at the view's edge would read as the crystal's own words. */
const CRYSTAL = { high: 4.5, half: 2, arms: 7.5 };
/** Per s: how fast the box moves over when it changes side. */
const EASE = 16;

/** What the captions need of the view. */
export interface CaptionView {
  /** The part of the screen the HUD leaves free (CSS px), and a prompt on it that must stay clear. */
  view: Rect; prompt?: Rect;
  /** What it leaves free beside the rune bar, down to the screen's foot. */
  foot?: Rect;
  /** What shows at the player's own wizard (self-marks.ts). */
  own?: readonly Rect[];
  /** Sim spots of the scenery people an arrow to someone off the screen must not land on. */
  others?: readonly (readonly [number, number])[];
  /** Where body i is drawn (sim u). */
  at: (i: number) => readonly [number, number];
  /** The screen point `h` u over a sim point; one behind the camera comes out on its own side of the view. */
  toScreen: (x: number, y: number, h: number) => { x: number; y: number };
  now: number;
  /** The land's scene, which has its signposts. */
  land?: LandScene;
}

export class Captions {
  private readonly say = new Box('speech speech-say');
  private readonly sound = new Box('speech speech-sound');
  private readonly tail: SVGElement;
  private side?: Side;
  /** From the speaker's head to the box, as drawn last. */
  private off = { x: 0, y: 0 };
  private last = 0;
  private everyone: number[] = [];
  /** Whoever is speaking now, on the screen or off it (CSS px). */
  speaks: Rect | undefined;
  /** What somebody out there is saying, and where they stand (sim u): their face goes with it (art/face-look.ts). */
  said: { key: string; text: string; x: number; y: number; /** The sim body it is, or -1. */ body: number } | undefined;

  /** `host`: the element the 3D view lives in (it must be positioned). */
  constructor(host: HTMLElement) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    this.say.root.insertAdjacentHTML('beforeend', TAIL);
    this.tail = this.say.root.querySelector('svg')!;
    host.append(this.say.root, this.sound.root);
  }

  /** The view has another size: the boxes are measured anew. */
  resize(): void { this.say.stale(); this.sound.stale(); }

  /** One frame, for the player in `seat` (below 0: a watcher, who hears what any wizard does). */
  update(w: World, seat: number, v: CaptionView): void {
    this.speaks = undefined; this.said = undefined;
    if (!w.talk && !w.folk && !w.yoke && !w.sledge && !w.sun && !w.oath && !w.klass && !w.bell && !w.gang) { this.say.show(undefined); this.sound.show(undefined); return; }
    const heard = soundNow(w);
    this.sound.show(heard && words(w, heard));
    let seats = this.everyone;
    seats.length = 0;
    if (seat >= 0) seats.push(seat); else for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) seats.push(i);
    // (villagers keep their own lines: sim villagers.ts)
    const says = folkSay(w, seats), folk = says ? { ...says, text: withNames(says.text, w.def, v.land) } : signLine(w, seats, v.land), line = folk ? undefined : captionNow(w, seats), by = line?.by, fresh = this.say.show(folk ?? (line && words(w, line)));
    if (!by && !folk) return; // an ending line keeps its place as it fades
    const body = folk ? folk.body : speakerBody(w, by!), spot = body >= 0 ? v.at(body) : folk ? folk.at : speakerAt(w, by!, Math.max(0, speakingFor(w, by!)));
    if (!spot) return;
    this.said = { key: folk?.key ?? line!.key, text: folk?.text ?? line!.text, x: spot[0], y: spot[1], body };
    const head = v.toScreen(spot[0], spot[1], ((by && HEADS[by]) ?? TALL[body >= 0 ? w.bodies.arch[body] : 0] ?? HEAD) + (folk && body >= 0 ? upTree(w, body) : 0)), feet = v.toScreen(spot[0], spot[1], 0), keep: Rect[] = [...(v.prompt ? [v.prompt] : []), ...(v.own ?? [])];
    const wide = (feet.y - head.y) * 0.3;
    this.speaks = { x0: head.x - wide, y0: head.y, x1: head.x + wide, y1: feet.y };
    let me: Rect | undefined;
    if (seat >= 0 && w.seats.active[seat]) {
      const [x, y] = v.at(seat), top = v.toScreen(x, y, HAT), foot = v.toScreen(x, y, 0), half = (foot.y - top.y) * 0.3;
      me = { x0: top.x - half, y0: top.y, x1: top.x + half, y1: foot.y };
      keep.push(me);
    }
    // what the words are about
    const well = wellDry(w) || crystalGivesOut(w) ? siteOf(w.def).well : undefined;
    if (well) {
      const top = v.toScreen(well[0], well[1], CRYSTAL.high), foot = v.toScreen(well[0], well[1] + CRYSTAL.half, 0), side = v.toScreen(well[0] + CRYSTAL.half, well[1], 0).x - top.x;
      keep.push({ x0: top.x - side, y0: top.y, x1: top.x + side, y1: foot.y });
    }
    // (the ox, whose yoke she speaks of, with what health it has left over it)
    const ox = folk && w.yoke ? oxNow(w) : null;
    if (ox) {
      const at = [ox.chest, ox.middle, ox.hind], tops = at.map(([x, y]) => v.toScreen(x, y, OX_HIGH)), feet = at.map(([x, y]) => v.toScreen(x, y, 0)), half = v.toScreen(ox.middle[0] + OX.r, ox.middle[1], 0).x - feet[1].x;
      keep.push({ x0: Math.min(...feet.map((p) => p.x)) - half, y0: Math.min(...tops.map((p) => p.y)), x1: Math.max(...feet.map((p) => p.x)) + half, y1: Math.max(...feet.map((p) => p.y)) });
    }
    // (the king under the barrow, whose moves have to be seen whoever speaks)
    const king = w.oath ? oathNow(w)!.king : -1;
    if (king >= 0 && king !== body) {
      const x = w.bodies.x[king], y = w.bodies.y[king], up = onTop(w) ? PERCH : 0, top = v.toScreen(x, y, up + TALL[ARCH.king]!), foot = v.toScreen(x, y, up), half = (foot.y - top.y) * 0.3;
      keep.push({ x0: top.x - half, y0: top.y, x1: top.x + half, y1: foot.y });
    }
    const past: Rect[] = [], arms = well && keep.at(-1)!;
    if (arms) past.push({ ...arms, y0: v.toScreen(well[0], well[1], CRYSTAL.arms).y });
    const person = (x: number, y: number) => {
      const top = v.toScreen(x, y, HAT), foot = v.toScreen(x, y, 0), half = (foot.y - top.y) * 0.3;
      past.push({ x0: top.x - half, y0: top.y, x1: top.x + half, y1: foot.y });
    };
    for (let i = 0; i < MAX_SEATS; i++) if (i !== seat && w.seats.active[i] && i !== body) person(...v.at(i));
    for (const [x, y] of v.others ?? []) person(x, y);
    const { w: bw, h: bh, em } = this.say, foot = w.oath && head.y > v.view.y1 && v.foot && v.foot.x1 - v.foot.x0 > bw + 2 * em * ARROW_EM ? v.foot : undefined;
    // (the king's levy fills the hollow from side to side: words from below it stand in the corner beside the runes)
    const p = placeSpeech({ w: bw, h: bh, tail: em * TAIL_EM, arrow: em * ARROW_EM, view: foot ?? v.view, head, feet, keep, past, me, last: fresh ? undefined : this.side });
    const dt = Math.min(0.1, Math.max(0, v.now - this.last)), k = fresh || p.side === 'edge' || this.side === 'edge' ? 1 : 1 - Math.exp(-dt * EASE);
    if (fresh || p.side !== this.side) this.say.root.classList.toggle('far', p.side === 'edge');
    this.last = v.now; this.side = p.side;
    this.off.x += (p.x - head.x - this.off.x) * k; this.off.y += (p.y - head.y - this.off.y) * k;
    this.say.root.style.transform = `translate(${(head.x + this.off.x).toFixed(1)}px, ${(head.y + this.off.y).toFixed(1)}px)`;
    // (measured from inside the rim)
    this.tail.style.transform = `translate(${(p.tail.x - p.x - this.say.rim).toFixed(1)}px, ${(p.tail.y - p.y - this.say.rim).toFixed(1)}px) rotate(${p.tail.angle.toFixed(3)}rad)`;
  }
}

/**
 * The way to what the party has to reach, drawn as the arrow on a far-off speaker's box: at the view's edge towards
 * it, or, in view, bobbing down over it. Made after `Captions`, whose stylesheet it uses.
 */
export class GoalArrow {
  private readonly root: SVGElement;

  constructor(host: HTMLElement) {
    host.insertAdjacentHTML('beforeend', `<svg class="speech-goal" viewBox="-12 -12 24 24" style="display:none"><g transform="translate(-9.25 0)">${ARROW}</g></svg>`);
    this.root = host.lastElementChild as SVGElement;
  }

  /** `at`: the thing itself and `over`, just above it (CSS px); undefined hides the arrow. `now` in seconds. */
  update(view: Rect, at: { x: number; y: number } | undefined, over: { x: number; y: number } | undefined, now: number): void {
    this.root.style.display = at && over ? '' : 'none';
    if (!at || !over) return;
    const m = (parseFloat(getComputedStyle(this.root).fontSize) || 16) * GOAL_INSET;
    const x0 = view.x0 + m, y0 = view.y0 + m, x1 = view.x1 - m, y1 = view.y1 - m;
    let x = over.x, y = over.y - m * (0.3 * Math.abs(Math.sin(now * 4))), turn = Math.PI / 2;
    if (!(x >= x0 && x <= x1 && y >= y0 && y <= y1)) { // off the view (or too near its rim to sit over it): at the edge, pointing there
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, dx = at.x - mx, dy = at.y - my;
      const t = Math.min(1, dx ? ((dx > 0 ? x1 : x0) - mx) / dx : Infinity, dy ? ((dy > 0 ? y1 : y0) - my) / dy : Infinity);
      x = mx + dx * t; y = my + dy * t; turn = Math.atan2(dy, dx);
    }
    this.root.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${turn.toFixed(3)}rad)`;
  }
}

/** What a box shows. */
interface Words { key: string; who: string; text: string; title?: boolean; shout?: true }
const words = (w: World, l: Line): Words => ({ key: l.key, who: lineWho(l, w), text: l.text, title: l.title });

/** A name over some words. Writes only when the line changes, and knows its size. */
class Box {
  readonly root = document.createElement('div');
  private readonly who = document.createElement('b');
  private readonly words = document.createElement('span');
  private shown = '';
  private old = false;
  w = 0; h = 0; em = 16; rim = 1;

  constructor(cls: string) {
    this.root.className = cls;
    this.root.append(this.who, this.words);
  }

  stale(): void { this.old = true; }

  /** Shows a line, or fades the last one out with its words; true when it has just come up. */
  show(line: Words | undefined): boolean {
    const key = line?.key ?? '', fresh = key !== this.shown;
    if (!fresh && !(this.old && key)) return false;
    this.shown = key;
    this.root.classList.toggle('on', !!line);
    if (!line) return false;
    this.root.classList.toggle('title', !!line.title);
    this.root.classList.toggle('shout', !!line.shout);
    this.who.textContent = line.shout ? '' : line.who; this.words.textContent = line.text;
    this.fit();
    this.old = false;
    return fresh;
  }

  /** Shrinks the box to its words: balanced rows leave it as wide as its limit otherwise. */
  private fit(): void {
    const css = this.root.style;
    css.width = '';
    const range = document.createRange();
    range.selectNodeContents(this.words);
    const rows = [...range.getClientRects()];
    range.selectNodeContents(this.who);
    rows.push(...range.getClientRects());
    if (rows.length) css.width = `${Math.ceil(Math.max(...rows.map((r) => r.width))) + 1}px`;
    this.w = this.root.offsetWidth; this.h = this.root.offsetHeight; this.rim = this.root.clientLeft;
    this.em = parseFloat(getComputedStyle(this.root).fontSize) || 16;
  }
}

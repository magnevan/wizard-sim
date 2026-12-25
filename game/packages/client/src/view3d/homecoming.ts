/**
 * The way back to the graduation court as seen (sim homecoming.ts): the lamps along it, out since the armillary's ring came off
 * its track and lit again one after another; the people the party helped, waiting in the court; and the letter at each
 * wizard's lantern. The people are scenery and block nothing. All of it is read from the world, so a late joiner and a
 * rollback see the same. The lanterns on the bench are drawn with the morning's (teaching.ts). why: design/2026-12-24-the-way-back
 */
import * as THREE from 'three';
import { HOME, LESSON, MAX_SEATS, benchAt, byRing, goingHome, homeFor, homeLamp, homeListens, homeLook, homeLooked, homeWalker, homeWave, homeWayLeft, lanternFor, nearestSeat, soldierFallen, wayDark, type World } from '@wizard-sim/sim';
import { instance, litLook, model, pose, type Inst } from '../art/model-pose';
import { tag } from '../census';
import { CAMP_FRIEND, FRIENDS } from './bodies-track';
import { setChannelGlow } from '../world/kit-inlay';
import { LAMP_PANE, setWallGlow } from '../world/kit-lights';
import { BODY_SCALE } from './bodies';
import type { BodyFx } from './fx/infusion';
import { GroundArrow } from './ground-arrow';
import { BENCH_NORTH, GLASS_Y, LAMP_Y, halo, lanternLevel } from './teaching';

type Ground = (x: number, y: number) => THREE.Vector3;
type At = readonly [number, number];

/** The passage's lanterns hang on its walls: u over its floor of their glass, and which groups of HOME.lamps they are. */
const WALL_Y = 5.41, WALLS = [1, 8] as const;
/** u: a cover over a lamp's glass, just proud of it: a street lamp's, and a wall's. */
const STREET = [0.54, 0.74, 0.54] as const, WALL = [0.63, 0.86, 0.63] as const;
/** s a lamp takes to come up, and how much brighter than itself it catches. */
const RISE = 0.7, FLARE = 0.9;
/** u: a lit lamp's halo, and the warm light under it. How much of each shows. */
const HALO = 3.6, POOL = 9, SHINE = 0.8, SPILL = 0.3;
/** As a share of those, the halo of the passage's lanterns: whoever walks along the wall passes under it, and has to keep their colours. */
const CLOSE = 0.6, FAINT = 0.55;
/**
 * The first lamps, by the stair, catch with a burst: they have eyes on them, and the sun is still on the stone. s it lasts, u wide, and
 * how much of it shows: laid over what is there, not added to it, or it washes out to white. In the middle of it the lamp's own halo is `core` times as wide.
 */
const BURST = { lasts: 1.9, wide: 17, k: 0.95, core: 2.4, streets: 1 } as const;
/** How much brighter the armillary's channels run once the trouble is over, and s until they do. */
const BRIGHT = 1.1, BRIGHTENS = 3;
/** u from the view's middle within which any of this is drawn. */
const SEEN = 60;
/** A cover that isn't drawn. */
const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);

/** How bright a lamp is, `s` s after it lit (negative: dark): 0, then over 1 as it catches, then 1. */
export function lampLevel(s: number): number {
  const u = Math.min(1, Math.max(0, s / RISE));
  return u >= 1 ? 1 : u + FLARE * Math.sin(Math.PI * u);
}

/** How much of its burst a lamp shows, `s` s after it lit: up at once, and away more slowly. */
export const burstLevel = (s: number): number => (s <= 0 || s >= BURST.lasts ? 0 : Math.min(1, s / 0.12) * (1 - s / BURST.lasts) ** 1.3);

/**
 * Who waits in the court: a model, where from the bench's marker (u), and its clip; `joy` is one they play as a wizard's lantern
 * lights, from which second of it and for how long; `to` the ground they walk to once the first lantern has lit, round those at
 * the bench, `after` more s than the rest; `holds` what they keep in their hands: the swords are put away.
 */
const PEOPLE: readonly { slug: string; at: At; move: string; to: readonly At[]; after?: number; joy?: readonly [string, number, number]; holds?: readonly string[] }[] = [
  // west of the star, the infirmary's: the nurse, and two who can stand again
  { slug: 'nurse', at: [-19.4, 1.2], move: 'idle', to: [[-5.4, 1]] },
  { slug: 'wounded2~pair-0', at: [-21.2, -0.4], move: 'idle', to: [[-7.4, 0.6]] },
  { slug: 'wounded~dock-porter', at: [-20.1, 3.9], move: 'idle', to: [[-5.6, 3.5]] },
  // north of it, the water well's keeper and the harbor's people, who go round the statue
  { slug: 'well-keeper', at: [-17.6, -2.6], move: 'idle', to: [[-11, 0.8], [-9.6, -0.4]], holds: ['wrench'] },
  { slug: 'wounded~dock-cook', at: [-15.4, -4.3], move: 'idle', to: [[-13, 1], [-7.9, 2.9]] },
  { slug: 'young-soldier~dock-boy', at: [-13.8, -3.6], move: 'idle', to: [[-11.5, 0.8], [-3.5, 1.6]] },
  { slug: 'wounded2~dock-sister', at: [-16.6, -5.2], move: 'idle', to: [[-14, 1], [-10.1, 1.9]] },
  // east of it, two of the soldiers who came to the last fight, and the first of the morning's graduates
  { slug: 'guard', at: [-0.6, 2.7], move: 'idle', to: [[2.3, 1.4]] },
  { slug: 'young-soldier~guard', at: [1.2, 4], move: 'idle', to: [[3.8, 3.4]] },
  { slug: 'graduate-2', at: [-4.6, -1], move: 'watch', to: [], joy: ['cheer', 0.3, 2.6], holds: ['hilt-left'] },
  { slug: 'graduate-1', at: [-18.6, 7], move: 'watch', to: [[-1.4, 2.6]], after: 2.4, joy: ['cheer', 4.6, 3.6], holds: ['hilt'] },
];
/** s after the first lantern that the first of them sets off, s between them, and u/s. */
const GATHER = 1.4, APART = 0.12, STROLL = 3.1;
/** Half-life (s) of the blend from one move into the next, and how fast they turn (per s). */
const BLEND = 0.12, TURN = 5;

/** Whose model they have: where the soldier on the lawn was left lying, the one who took his place in the last fight stands here too. */
const slugOf = (w: World, p: { slug: string }): string => (p.slug === FRIENDS[0] && soldierFallen(w) ? CAMP_FRIEND : p.slug);
/** s since the first lantern lit; negative before. */
const firstLit = (w: World): number => { let s = -1; for (let i = 0; i < MAX_SEATS; i++) s = Math.max(s, lanternFor(w, i)); return s; };
/** Where the nth of PEOPLE is, u from the bench's marker, `lit` s after the first lantern, and which way they walk; no `face`: they stand. */
export function waiting(n: number, lit: number): { x: number; y: number; face?: number } {
  const p = PEOPLE[n];
  let [x, y] = p.at, d = Math.max(0, lit - GATHER - n * APART - (p.after ?? 0)) * STROLL;
  if (!d) return { x, y };
  for (const [tx, ty] of p.to) {
    const l = Math.hypot(tx - x, ty - y);
    if (d < l) return { x: x + (tx - x) * d / l, y: y + (ty - y) * d / l, face: Math.atan2(ty - y, tx - x) };
    d -= l; x = tx; y = ty;
  }
  return { x, y };
}
/** Where they are (sim u), for the words over people's heads to keep clear of; none until the way back begins. */
export function waitingSpots(w: World): [number, number][] {
  const at = goingHome(w) ? benchAt(w) : undefined, lit = firstLit(w);
  return at ? PEOPLE.map((_, n) => { const p = waiting(n, lit); return [at.x + p.x, at.y + p.y]; }) : [];
}

/** s after a wizard's lantern has lit that their letter lifts from its foot, that its seal breaks, and that it is open to read (letter.ts). */
export const LETTER = { lifts: 1.8, breaks: 3.1, opens: 3.8 } as const;
/** A letter's paper, u; how far south of the lantern's middle and over the bench it leans; where its wizard holds it, u toward the camera and up, and how much larger; u from their lantern past which it is put away. */
const PAPER = [0.62, 0.42] as const, LEANS = [0.5, -0.38] as const, HELD = [0.95, 1.35] as const, LARGER = 2, AWAY = 8;
/** s it takes to go once its reader has folded it. */
const PUT_AWAY = 0.3;
/** A lit lantern's light on the bench and the paving before it: u wide, u south of the lantern, how much of it shows. */
const THROWS = { wide: 8, south: 1.7, k: 0.5 } as const;
/** Gold off the breaking seal. */
const FLECKS = 26, FLECK_S = 0.9;

/** The back of a sealed letter; `whole`: with its seal, else open, the seal in halves. */
function paper(whole: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas'), W = 192, H = 130;
  c.width = W; c.height = H;
  const x = c.getContext('2d')!;
  x.fillStyle = '#f2e3bd'; x.fillRect(0, 0, W, H);
  x.strokeStyle = '#8a6a3a'; x.lineWidth = 5; x.strokeRect(2, 2, W - 4, H - 4);
  x.lineWidth = 4; x.beginPath(); x.moveTo(4, 4); x.lineTo(W / 2, H * 0.58); x.lineTo(W - 4, 4); x.stroke();
  for (const side of whole ? [0] : [-1, 1]) {
    x.save(); x.translate(W / 2 + side * 13, H * 0.56); x.rotate(side * 0.35);
    x.beginPath(); x.arc(0, 0, 25, side < 0 ? Math.PI / 2 : -Math.PI / 2, side < 0 ? Math.PI * 1.5 : side ? Math.PI / 2 : Math.PI * 1.5);
    x.fillStyle = '#b3241f'; x.fill(); x.lineWidth = 3; x.strokeStyle = '#6d100f'; x.stroke();
    x.restore();
  }
  if (whole) { x.fillStyle = '#ffd98a'; x.font = '700 30px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('\u2726', W / 2, H * 0.57); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const smooth = (k: number): number => { const e = Math.max(0, Math.min(1, k)); return e * e * (3 - 2 * e); };

/** The view goes once to the way out of the plaza as its first lamps light, for whoever is still by the armillary, and comes back. It is drawn only: nobody's hands are taken from them. */
export class HomeLook {
  /** 1 for a screen that takes part, settled as it begins; undefined with none under way. */
  private joins?: number;
  /** How far (sim u) to aim from the followed wizards' middle (cx, cy), who reach `half` u either way of it, and how far to pull out, so that they and the lamps share the picture. */
  frame(w: World, cx: number, cy: number, half: number, viewH: number): { x: number; y: number; pull: number } {
    const k = homeLook(w);
    if (k === undefined) { this.joins = undefined; return { x: 0, y: 0, pull: 1 }; }
    const [x, y] = byRing(w, LOOKS.at), near = Math.hypot(cx - x, cy - y);
    // (whoever is on the way already has the lamps before them)
    this.joins ??= near > LOOKS.has && near < LOOKS.near ? 1 : 0;
    const e = this.joins * smooth(k / 0.2) * (1 - smooth((k - 0.8) / 0.2));
    const pull = Math.max(1, Math.min(LOOKS.most, (cy - y + half) / (viewH * (LOOKS.over + LOOKS.under))));
    const north = Math.max(0, Math.min(cy - y, viewH * pull * LOOKS.under - half));
    return { x: Math.max(-LOOKS.aside, Math.min(LOOKS.aside, (x - cx) * 0.6)) * e, y: -north * e, pull: 1 + (pull - 1) * e };
  }
}
/** What it has to show, u from the armillary's middle; u from there within which one has it in the picture, and past which one is somewhere else; the most it pulls out; the most it goes to either side; the shares of the view's height it shows over its aim, and under it clear of the rune panel. */
const LOOKS = { at: [0, -55], has: 12, near: 95, most: 2.9, aside: 12, over: 0.5, under: 0.22 } as const;

/** Whoever walks back with them has empty hands; how they go is the body's own (bodies.ts). */
export function homeBodyFx(w: World, i: number): BodyFx | null {
  if (!goingHome(w) || w.bodies.down[i] > 0 || !HOME.walkers.some((_, k) => homeWalker(w, k) === i)) return null;
  const fx: BodyFx = { lift: 0, lean: 0, away: [1, 0], flash: 0, props: [] }, s = homeWave(w), hark = homeListens(w);
  if (i !== homeWalker(w, 0)) return fx;
  if (hark !== undefined) { const k = smooth(hark / HARKS.lifts); return { ...fx, stoop: -HARKS.back * k, glance: HARKS.turns * k * Math.sin(hark * HARKS.often) }; }
  if (s === undefined) return fx;
  const wave = beckon(s);
  return { ...fx, reach: [wave.arm, 0, wave.up, BECKONS.wide], move: 'stand', t: s % STAND_S, walk: 'whole', turn: wave.turn };
}
/** The sergeant as she listens, before she says what she hears: s she takes to straighten up, rad she leans back, her head up; and rad and how fast (rad/s) she turns it from one side to the other. */
const HARKS = { lifts: 0.6, back: 0.2, turns: 0.55, often: 1.5 } as const;
/** s her standing clip lasts. */
const STAND_S = 3.5;
/** The sergeant's wave, a whole arm of it, since the camera is high over her: rad up it goes, from and to, how often a second, how far out to her side, and rad she turns with it, toward the way they are to go. */
const BECKONS = { low: 0.5, high: 2.1, often: 1.4, wide: 1.5, turns: 0.35, takes: 0.25, lasts: HOME.lead.waved - HOME.lead.turns } as const;
/** `s` s into it: how much of the arm is hers to wave (0..1), rad it is up, and rad she is turned. */
export function beckon(s: number): { arm: number; up: number; turn: number } {
  const o = BECKONS, arm = smooth(s / o.takes) * smooth((o.lasts - s) / o.takes), k = 0.5 - 0.5 * Math.cos(2 * Math.PI * o.often * s);
  return { arm, up: o.low + (o.high - o.low) * k, turn: o.turns * k * arm };
}

interface Person { holder: THREE.Group; inst: Inst; face: number }
interface Lamp { group: number; x: number; y: number; wall: boolean }

export class HomeView {
  private readonly group = tag(new THREE.Group(), 'effects');
  private readonly court = tag(new THREE.Group(), 'effects');
  private readonly lamps: Lamp[] = HOME.lamps.flatMap((g, group) => g.map(([x, y]) => ({ group, x, y, wall: group >= WALLS[0] && group <= WALLS[1] })));
  private readonly panes: THREE.InstancedMesh;
  private readonly halos: THREE.Sprite[] = [];
  /** Where each lamp's cover goes, and whether it is there now. */
  private readonly covers: THREE.Matrix4[] = [];
  private readonly shown: boolean[] = [];
  /** The burst each of the first lamps catches with. */
  private readonly bursts: THREE.Sprite[] = [];
  private readonly pools: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly people: (Person | null)[] = PEOPLE.map(() => null);
  private readonly letters: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  /** The shine before each lit lantern on the bench: its panes are small, and the sun is on them. */
  private readonly shines: THREE.Sprite[] = [];
  /** The light each lit lantern throws on what is before it. */
  private readonly throws: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly sealed: THREE.Texture;
  private readonly opened: THREE.Texture;
  private readonly flecks: THREE.InstancedMesh;
  private readonly arrow: GroundArrow;
  /** Per seat: how much of the way was left when last they gained on it, and when (ms). */
  private readonly gained = Array.from({ length: MAX_SEATS }, () => ({ left: Infinity, at: 0 }));
  private readonly at = new THREE.Object3D();
  private readonly tint = new THREE.Color();
  /** The lamps' places in the scene, once the map they stand on is there. */
  private placed: World['def'] | null = null;
  private last = 0;
  /** When the letters were last drawn (s), and per seat how much of the paper is still out: all, but for one its reader folds. */
  private posted = 0;
  private readonly kept = Array.from({ length: MAX_SEATS }, () => 1);

  constructor(private readonly parent: THREE.Object3D) {
    const map = halo();
    this.panes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ map: LAMP_PANE }), this.lamps.length);
    this.panes.frustumCulled = false;
    this.group.add(this.panes);
    for (let k = 0; k < this.lamps.length; k++) {
      const h = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0xffb45a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      const p = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, color: 0xff9a3c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      this.halos.push(h); this.pools.push(p);
      this.group.add(h, p);
    }
    for (const l of this.lamps) if (l.group < BURST.streets) {
      const b = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0xff7d12, transparent: true, depthWrite: false }));
      b.visible = false; b.renderOrder = -1;
      this.bursts.push(b); this.group.add(b);
    }
    this.sealed = paper(true); this.opened = paper(false);
    for (let s = 0; s < MAX_SEATS; s++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(...PAPER), new THREE.MeshBasicMaterial({ map: this.sealed, side: THREE.DoubleSide }));
      // (laid over what is there, not added to it: added light washes out to white on stone in the sun)
      const g = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0xff9414, transparent: true, depthWrite: false }));
      const l = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, color: 0xffa02c, transparent: true, depthWrite: false }));
      this.letters.push(m); this.shines.push(g); this.throws.push(l); this.court.add(m, g, l);
    }
    this.flecks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.07, 0.07), new THREE.MeshBasicMaterial({ color: 0xffd070, toneMapped: false }), FLECKS * MAX_SEATS);
    this.flecks.frustumCulled = false;
    this.court.add(this.flecks);
    this.arrow = new GroundArrow(parent);
  }

  hide(): void { this.group.removeFromParent(); this.court.removeFromParent(); this.arrow.hide(); }

  /** `view` is the middle of the picture (scene), `now` the page's clock (ms); `local` says whether a seat is this screen's, `drawn` where it is, `gone` how far the passage a lantern hangs in is faded (fade.ts), and `folded` whether a seat's letter has been put away by its reader (letter.ts). */
  sync(w: World, now: number, view: THREE.Vector3, local: (seat: number) => boolean, drawn: (seat: number) => readonly [number, number], ground: Ground, gone: (p: THREE.Vector3) => number, folded: (seat: number) => boolean): void {
    const bench = benchAt(w), home = goingHome(w);
    // the passage's glow on its walls comes back with its lanterns
    const walls = this.lamps.filter((l) => l.wall);
    setWallGlow(home || wayDark(w) ? walls.reduce((a, l) => a + Math.min(1, lampLevel(homeLamp(w, l.group))), 0) / walls.length : 1);
    setChannelGlow(home ? 1 + BRIGHT * smooth(homeFor(w) / BRIGHTENS) : 1);
    if (!w.home || !bench || (!home && !wayDark(w))) { this.point(w, now, false, local, drawn, ground); this.hide(); return; }
    this.light(w, view, ground, gone);
    this.point(w, now, home, local, drawn, ground);
    if (home) for (const p of PEOPLE) model(slugOf(w, p));   // (fetched as the walk begins, so that nobody appears late)
    const there = ground(bench.x, bench.y);
    if (!home || Math.hypot(there.x - view.x, there.z - view.z) > SEEN) { this.court.removeFromParent(); return; }
    if (!this.court.parent) this.parent.add(this.court);
    this.stand(w, bench, now / 1000, ground);
    this.post(w, bench, now / 1000, drawn, ground, folded);
  }

  /** The lamps: a cover over each one's glass, smoked while it is out, and its light once it is lit. */
  private light(w: World, view: THREE.Vector3, ground: Ground, gone: (p: THREE.Vector3) => number): void {
    if (this.placed !== w.def) {
      this.placed = w.def;
      this.lamps.forEach((l, k) => {
        const at = (dx: number, dy: number): THREE.Vector3 => { const [x, y] = byRing(w, [dx, dy]); return ground(x, y); };
        const p = at(l.x, l.y), size = l.wall ? WALL : STREET;
        // (a wall's hangs over the passage's floor, whatever the ground says inside the wall)
        const floor = l.wall ? at(0, l.y).y : p.y;
        this.halos[k].position.set(p.x, floor + (l.wall ? WALL_Y : LAMP_Y), p.z + 0.2);
        this.at.position.set(p.x, floor + (l.wall ? WALL_Y : LAMP_Y), p.z); this.at.scale.set(size[0], size[1], size[2]); this.at.rotation.set(0, 0, 0); this.at.updateMatrix();
        this.covers[k] = this.at.matrix.clone(); this.shown[k] = true;
        this.panes.setMatrixAt(k, this.at.matrix);
        this.pools[k].position.copy(at(l.wall ? l.x * 0.62 : l.x, l.y + 0.4)); this.pools[k].position.y += 0.09;
      });
      this.panes.instanceMatrix.needsUpdate = true;
    }
    let any = false;
    this.lamps.forEach((l, k) => {
      const h = this.halos[k], level = lampLevel(homeLamp(w, l.group)), seen = Math.hypot(h.position.x - view.x, h.position.z - view.z) < SEEN;
      any ||= seen;
      // (a passage faded out of the way takes its lanterns with it, so their covers and light go too, or they hang in the air)
      const off = l.wall && seen ? gone(h.position) : 0, shown = off < 0.5;
      if (shown !== this.shown[k]) { this.shown[k] = shown; this.panes.setMatrixAt(k, shown ? this.covers[k] : NOWHERE); this.panes.instanceMatrix.needsUpdate = true; }
      this.panes.setColorAt(k, this.tint.setScalar(level > 0 ? 0.25 + 0.95 * level : 0.03));
      this.pools[k].visible = seen && level > 0; h.visible = this.pools[k].visible && off < 1;
      const b = this.bursts[k];
      if (b) {
        const s = homeLamp(w, l.group), e = burstLevel(s);
        b.visible = seen && e > 0; b.position.copy(h.position); b.position.z -= 0.3;
        b.scale.setScalar(BURST.wide * (0.45 + 0.55 * Math.min(1, s / 0.35))); b.material.opacity = BURST.k * e;
      }
      if (!this.pools[k].visible) return;
      h.material.opacity = Math.min(1, level * SHINE) * (1 - off) * (l.wall ? FAINT : 1); h.scale.setScalar(HALO * (0.75 + 0.25 * level) * (l.wall ? CLOSE : 1) * (b ? 1 + (BURST.core - 1) * burstLevel(homeLamp(w, l.group)) : 1));
      this.pools[k].material.opacity = Math.min(1, level * SPILL); this.pools[k].scale.setScalar(POOL);
    });
    if (this.panes.instanceColor) this.panes.instanceColor.needsUpdate = true;
    if (!any) this.group.removeFromParent(); else if (!this.group.parent) this.parent.add(this.group);
  }

  /** An arrow on the ground for whoever has got no further along the way for a while and has not lit their lantern: the lamps are the sign, and this is for whoever missed them. */
  private point(w: World, now: number, home: boolean, local: (seat: number) => boolean, drawn: (seat: number) => readonly [number, number], ground: Ground): void {
    // (nobody's time counts before the look at the way is over, nor another play's or another player's)
    this.gained.forEach((g, s) => { if (!home || !homeLooked(w) || !w.seats.active[s]) { g.left = Infinity; g.at = 0; } });
    if (!home) { this.arrow.hide(); return; }
    this.arrow.sync(now, (s) => {
      if (!local(s) || !w.seats.active[s] || lanternFor(w, s) >= 0 || !homeLooked(w)) return undefined;
      const g = this.gained[s], way = homeWayLeft(w, s);
      if (way.left < g.left - 1 || !g.at) { g.left = way.left; g.at = now; }
      return now - g.at > STUCK * 1000 ? way.next : undefined;
    }, drawn, ground, false);
  }

  private stand(w: World, bench: { x: number; y: number }, t: number, ground: Ground): void {
    const ease = 1 - Math.exp(-TURN * Math.min(0.1, Math.max(0, t - this.last)));
    this.last = t;
    const lit = firstLit(w);
    let joy = Infinity;
    for (let s = 0; s < MAX_SEATS; s++) { const l = lanternFor(w, s); if (l >= 0) joy = Math.min(joy, l); }
    PEOPLE.forEach((p, n) => {
      const slug = slugOf(w, p), m = model(slug);
      if (!m) return;   // still loading
      const on = waiting(n, lit), x = bench.x + on.x, y = bench.y + on.y;
      let e = this.people[n];
      const s = nearestSeat(w, x, y), to = on.face ?? (s >= 0 ? Math.atan2(w.bodies.y[s] - y, w.bodies.x[s] - x) : Math.PI / 2);
      if (!e) {
        const inst = instance(slug, m, litLook), holder = tag(new THREE.Group(), 'bodies');
        inst.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        holder.scale.setScalar(BODY_SCALE); holder.add(inst.root);
        this.court.add(holder);
        e = this.people[n] = { holder, inst, face: to };
      }
      e.holder.position.copy(ground(x, y));
      e.holder.updateMatrixWorld(true);
      e.face += Math.atan2(Math.sin(to - e.face), Math.cos(to - e.face)) * ease;
      const cheers = on.face === undefined && p.joy && joy < p.joy[2], move = on.face !== undefined ? 'walk' : cheers ? p.joy![0] : p.move, dur = m.meta.clips[move]?.duration ?? 1;
      pose(e.inst, m, { move, t: cheers ? p.joy![1] + joy : (t + n * 1.37) % dur, face: e.face, flash: false, hl: BLEND, now: t, props: p.holds ?? [] }, `home ${slug}`);
    });
  }

  /** Each wizard's letter: sealed at their lantern's foot, into their hands once it has lit, and there its seal breaks. It is put away while they are off elsewhere. */
  private post(w: World, bench: { x: number; y: number }, t: number, drawn: (seat: number) => readonly [number, number], ground: Ground, folded: (seat: number) => boolean): void {
    const b = ground(bench.x, bench.y - BENCH_NORTH), passed = Math.min(0.1, Math.max(0, t - this.posted));
    this.posted = t;
    let n = 0;
    this.letters.forEach((m, s) => {
      const shine = this.shines[s], thrown = this.throws[s], level = lanternLevel(lanternFor(w, s));
      m.visible = w.seats.active[s] === 1;
      shine.visible = thrown.visible = m.visible && level > 0;
      shine.position.set(b.x + LESSON.lamps[s + 1], b.y + GLASS_Y, b.z + 0.45); shine.scale.setScalar(2.6 * (0.6 + 0.4 * level)); shine.material.opacity = Math.min(1, 0.62 * level);
      thrown.position.set(b.x + LESSON.lamps[s + 1], b.y + 0.1, b.z + THROWS.south); thrown.scale.setScalar(THROWS.wide); thrown.material.opacity = Math.min(1, THROWS.k * level);
      if (!m.visible) { this.kept[s] = 1; return; }
      this.kept[s] = Math.max(0, Math.min(1, this.kept[s] + (folded(s) ? -passed : passed) / PUT_AWAY));
      const lit = lanternFor(w, s), up = smooth((lit - LETTER.lifts) / 1), x = b.x + LESSON.lamps[s + 1], broken = lit >= LETTER.breaks;
      const [hx, hy] = drawn(s), hand = ground(hx, hy), off = Math.hypot(hx - bench.x - LESSON.lamps[s + 1], hy - bench.y - LESSON.front);
      // (over the wizard's head on its way from the bench, not through them)
      m.position.set(x + (hand.x - x) * up, (b.y + GLASS_Y + LEANS[1]) * (1 - up) + (hand.y + HELD[1] + 0.05 * Math.sin(t * 2.2)) * up + 2.4 * up * (1 - up) * 2, (b.z + LEANS[0]) * (1 - up) + (hand.z + HELD[0]) * up);
      m.rotation.set(-0.35 - 0.4 * up, 0, (1 - up) * 0.12 * (s % 2 ? 1 : -1));
      m.scale.setScalar(Math.max(1e-3, (1 + (LARGER - 1) * up) * (1 - up * smooth((off - AWAY) / 1.5)) * smooth(this.kept[s])));
      m.material.map = broken ? this.opened : this.sealed;
      const f = (lit - LETTER.breaks) / FLECK_S;
      if (f < 0 || f >= 1) return;
      for (let i = 0; i < FLECKS; i++) {
        const a = i * 2.39996, v = 1.2 + 1.6 * ((i * 0.618) % 1), d = v * f * FLECK_S;
        this.at.position.set(m.position.x + Math.cos(a) * d, m.position.y + Math.sin(a) * d * 0.8 + 0.6 * f - 1.6 * f * f, m.position.z + 0.25 + 0.3 * f);
        this.at.rotation.set(a, a * 2, 0); this.at.scale.setScalar((1 - f) * (1 + ((i * 0.377) % 1))); this.at.updateMatrix();
        this.flecks.setMatrixAt(n++, this.at.matrix);
      }
    });
    this.flecks.count = n; this.flecks.visible = n > 0;
    if (n) this.flecks.instanceMatrix.needsUpdate = true;
  }
}
/** s without getting any nearer before the arrow shows. */
const STUCK = 14;

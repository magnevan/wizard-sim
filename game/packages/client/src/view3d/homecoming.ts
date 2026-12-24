/**
 * The way back to the graduation court as seen (sim homecoming.ts): the lamps along it, out since the armillary's ring came off
 * its track and lit again one after another; the people the party helped, waiting in the court; and the letter at each
 * wizard's lantern. The people are scenery and block nothing. All of it is read from the world, so a late joiner and a
 * rollback see the same. The lanterns on the bench are drawn with the morning's (teaching.ts). why: design/2026-12-24-the-way-back
 */
import * as THREE from 'three';
import { HOME, LESSON, MAX_SEATS, benchAt, byRing, goingHome, homeFor, homeLamp, homeLook, homeWalker, homeWayLeft, lanternFor, nearestSeat, wayDark, type World } from '@wizard-sim/sim';
import { instance, litLook, model, pose, type Inst } from '../art/model-pose';
import { tag } from '../census';
import { setChannelGlow } from '../world/kit-inlay';
import { LAMP_PANE, setWallGlow } from '../world/kit-lights';
import { BODY_SCALE } from './bodies';
import type { BodyFx } from './fx/infusion';
import { GroundArrow } from './ground-arrow';
import { BENCH_NORTH, GLASS_Y, LAMP_Y, halo } from './teaching';

type Ground = (x: number, y: number) => THREE.Vector3;

/** The passage's lanterns hang on its walls: u over its floor of their glass, and which groups of HOME.lamps they are. */
const WALL_Y = 5.41, WALLS = [1, 8] as const;
/** u: a cover over a lamp's glass, just proud of it: a street lamp's, and a wall's. */
const STREET = [0.54, 0.74, 0.54] as const, WALL = [0.63, 0.86, 0.63] as const;
/** s a lamp takes to come up, and how much brighter than itself it catches. */
const RISE = 0.7, FLARE = 0.9;
/** u: a lit lamp's halo, and the warm light under it. How much of each shows. */
const HALO = 3.6, POOL = 9, SHINE = 0.8, SPILL = 0.3;
/** How much brighter the armillary's channels run once the trouble is over, and s until they do. */
const BRIGHT = 1.1, BRIGHTENS = 3;
/** u from the view's middle within which any of this is drawn. */
const SEEN = 48;

/** How bright a lamp is, `s` s after it lit (negative: dark): 0, then over 1 as it catches, then 1. */
export function lampLevel(s: number): number {
  const u = Math.min(1, Math.max(0, s / RISE));
  return u >= 1 ? 1 : u + FLARE * Math.sin(Math.PI * u);
}

/** Who waits in the court: a model, where from the bench's marker (u), and its clip; `joy` is one they play as a wizard's lantern lights, from which second of it and for how long. */
const PEOPLE: readonly { slug: string; at: readonly [number, number]; move: string; joy?: readonly [string, number, number] }[] = [
  // west of the star, the infirmary's: the nurse, and two who can stand again
  { slug: 'nurse', at: [-19.4, 1.2], move: 'idle' },
  { slug: 'wounded2', at: [-21.2, -0.4], move: 'idle' },
  { slug: 'wounded~dock-porter', at: [-20.1, 3.9], move: 'idle' },
  // north of it, the water well's keeper and the harbor's people
  { slug: 'well-keeper', at: [-17.6, -2.6], move: 'idle' },
  { slug: 'wounded~dock-cook', at: [-15.4, -4.3], move: 'idle' },
  { slug: 'young-soldier~dock-boy', at: [-13.8, -3.6], move: 'idle' },
  { slug: 'wounded2~dock-sister', at: [-16.6, -5.2], move: 'idle' },
  // east of it, the guards and the first of the morning's graduates
  { slug: 'guard', at: [-0.6, 2.7], move: 'idle' },
  { slug: 'young-soldier', at: [1.2, 4], move: 'idle' },
  { slug: 'graduate-2', at: [-4.6, -1], move: 'watch', joy: ['cheer', 0.3, 2.6] },
  { slug: 'graduate-1', at: [-18.6, 7], move: 'watch', joy: ['cheer', 4.6, 3.6] },
];
/** Half-life (s) of the blend from one move into the next, and how fast they turn (per s). */
const BLEND = 0.12, TURN = 5;
/** Where they stand (sim u), for the words over people's heads to keep clear of; none until the way back begins. */
export function waitingSpots(w: World): [number, number][] {
  const at = goingHome(w) ? benchAt(w) : undefined;
  return at ? PEOPLE.map((p) => [at.x + p.at[0], at.y + p.at[1]]) : [];
}

/** s after a wizard's lantern has lit that their letter lifts from its foot, that its seal breaks, and that it is open to read (letter.ts). */
export const LETTER = { lifts: 0.7, breaks: 1.9, opens: 2.5 } as const;
/** A letter's paper, u; how far south of the lantern's middle and over the bench it leans, and how far it lifts. */
const PAPER = [0.62, 0.42] as const, LEANS = [0.5, -0.38] as const, LIFTS = 3.1;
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
  /** How far (sim u) to aim from the followed wizards' middle (cx, cy), and how far to pull out; dt in real seconds. */
  frame(w: World, cx: number, cy: number, dt: number): { x: number; y: number; pull: number } {
    const k = homeLook(w);
    if (k === undefined) { this.joins = undefined; return { x: 0, y: 0, pull: 1 }; }
    const [x, y] = byRing(w, LOOKS.at), near = Math.hypot(cx - x, cy - y);
    // (whoever is on the way already has the lamps before them)
    this.joins ??= near > LOOKS.has && near < LOOKS.near ? 1 : 0;
    const e = this.joins * smooth(k / 0.3) * (1 - smooth((k - 0.72) / 0.28));
    return { x: (x - cx) * e, y: (y - cy) * e, pull: 1 + LOOKS.pull * e };
  }
}
/** Where it aims, u from the armillary's middle; u from there within which one has it in the picture, and past which one is somewhere else; how far it pulls out. */
const LOOKS = { at: [0, -61], has: 12, near: 95, pull: 0.35 } as const;

/** Whoever walks back with them has empty hands; how they go is the body's own (bodies.ts). */
export function homeBodyFx(w: World, i: number): BodyFx | null {
  if (!goingHome(w) || !HOME.walkers.some((_, k) => homeWalker(w, k) === i)) return null;
  return { lift: 0, lean: 0, away: [1, 0], flash: 0, props: [] };
}

interface Person { holder: THREE.Group; inst: Inst; face: number }
interface Lamp { group: number; x: number; y: number; wall: boolean }

export class HomeView {
  private readonly group = tag(new THREE.Group(), 'effects');
  private readonly court = tag(new THREE.Group(), 'effects');
  private readonly lamps: Lamp[] = HOME.lamps.flatMap((g, group) => g.map(([x, y]) => ({ group, x, y, wall: group >= WALLS[0] && group <= WALLS[1] })));
  private readonly panes: THREE.InstancedMesh;
  private readonly halos: THREE.Sprite[] = [];
  private readonly pools: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly people: (Person | null)[] = PEOPLE.map(() => null);
  private readonly letters: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  /** The shine before each lit lantern on the bench: its panes are small, and the sun is on them. */
  private readonly shines: THREE.Sprite[] = [];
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
    this.sealed = paper(true); this.opened = paper(false);
    for (let s = 0; s < MAX_SEATS; s++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(...PAPER), new THREE.MeshBasicMaterial({ map: this.sealed, side: THREE.DoubleSide }));
      const g = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0xffa040, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      this.letters.push(m); this.shines.push(g); this.court.add(m, g);
    }
    this.flecks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.07, 0.07), new THREE.MeshBasicMaterial({ color: 0xffd070, toneMapped: false }), FLECKS * MAX_SEATS);
    this.flecks.frustumCulled = false;
    this.court.add(this.flecks);
    this.arrow = new GroundArrow(parent);
  }

  hide(): void { this.group.removeFromParent(); this.court.removeFromParent(); this.arrow.hide(); }

  /** `view` is the middle of the picture (scene), `now` the page's clock (ms); `local` says whether a seat is this screen's, `drawn` where it is. */
  sync(w: World, now: number, view: THREE.Vector3, local: (seat: number) => boolean, drawn: (seat: number) => readonly [number, number], ground: Ground): void {
    const bench = benchAt(w), home = goingHome(w);
    // the passage's glow on its walls comes back with its lanterns
    const walls = this.lamps.filter((l) => l.wall);
    setWallGlow(home || wayDark(w) ? walls.reduce((a, l) => a + Math.min(1, lampLevel(homeLamp(w, l.group))), 0) / walls.length : 1);
    setChannelGlow(home ? 1 + BRIGHT * smooth(homeFor(w) / BRIGHTENS) : 1);
    if (!w.home || !bench || (!home && !wayDark(w))) { this.hide(); return; }
    this.light(w, view, ground);
    this.point(w, now, home, local, drawn, ground);
    if (home) for (const p of PEOPLE) model(p.slug);   // (fetched as the walk begins, so that nobody appears late)
    const there = ground(bench.x, bench.y);
    if (!home || Math.hypot(there.x - view.x, there.z - view.z) > SEEN) { this.court.removeFromParent(); return; }
    if (!this.court.parent) this.parent.add(this.court);
    this.stand(w, bench, now / 1000, ground);
    this.post(w, bench, now / 1000, ground);
  }

  /** The lamps: a cover over each one's glass, smoked while it is out, and its light once it is lit. */
  private light(w: World, view: THREE.Vector3, ground: Ground): void {
    if (this.placed !== w.def) {
      this.placed = w.def;
      this.lamps.forEach((l, k) => {
        const at = (dx: number, dy: number): THREE.Vector3 => { const [x, y] = byRing(w, [dx, dy]); return ground(x, y); };
        const p = at(l.x, l.y), size = l.wall ? WALL : STREET;
        // (a wall's hangs over the passage's floor, whatever the ground says inside the wall)
        const floor = l.wall ? at(0, l.y).y : p.y;
        this.halos[k].position.set(p.x, floor + (l.wall ? WALL_Y : LAMP_Y), p.z + 0.2);
        this.at.position.set(p.x, floor + (l.wall ? WALL_Y : LAMP_Y), p.z); this.at.scale.set(size[0], size[1], size[2]); this.at.rotation.set(0, 0, 0); this.at.updateMatrix();
        this.panes.setMatrixAt(k, this.at.matrix);
        this.pools[k].position.copy(at(l.wall ? l.x * 0.62 : l.x, l.y + 0.4)); this.pools[k].position.y += 0.09;
      });
      this.panes.instanceMatrix.needsUpdate = true;
    }
    let any = false;
    this.lamps.forEach((l, k) => {
      const h = this.halos[k], level = lampLevel(homeLamp(w, l.group)), seen = Math.hypot(h.position.x - view.x, h.position.z - view.z) < SEEN;
      any ||= seen;
      this.panes.setColorAt(k, this.tint.setScalar(level > 0 ? 0.25 + 0.95 * level : 0.03));
      h.visible = this.pools[k].visible = seen && level > 0;
      if (!h.visible) return;
      h.material.opacity = Math.min(1, level * SHINE); h.scale.setScalar(HALO * (0.75 + 0.25 * level));
      this.pools[k].material.opacity = Math.min(1, level * SPILL); this.pools[k].scale.setScalar(POOL);
    });
    if (this.panes.instanceColor) this.panes.instanceColor.needsUpdate = true;
    if (!any) this.group.removeFromParent(); else if (!this.group.parent) this.parent.add(this.group);
  }

  /** An arrow on the ground for whoever has got no further along the way for a while and has not lit their lantern: the lamps are the sign, and this is for whoever missed them. */
  private point(w: World, now: number, home: boolean, local: (seat: number) => boolean, drawn: (seat: number) => readonly [number, number], ground: Ground): void {
    if (!home) { this.arrow.hide(); return; }
    this.arrow.sync(now, (s) => {
      if (!local(s) || !w.seats.active[s] || lanternFor(w, s) >= 0 || homeFor(w) < HOME.looked) return undefined;
      const g = this.gained[s], way = homeWayLeft(w, s);
      if (way.left < g.left - 1 || !g.at) { g.left = way.left; g.at = now; }
      return now - g.at > STUCK * 1000 ? way.next : undefined;
    }, drawn, ground, false);
  }

  private stand(w: World, bench: { x: number; y: number }, t: number, ground: Ground): void {
    const ease = 1 - Math.exp(-TURN * Math.min(0.1, Math.max(0, t - this.last)));
    this.last = t;
    let joy = Infinity;
    for (let s = 0; s < MAX_SEATS; s++) { const l = lanternFor(w, s); if (l >= 0) joy = Math.min(joy, l); }
    PEOPLE.forEach((p, n) => {
      const m = model(p.slug);
      if (!m) return;   // still loading
      const x = bench.x + p.at[0], y = bench.y + p.at[1];
      let e = this.people[n];
      const s = nearestSeat(w, x, y), to = s >= 0 ? Math.atan2(w.bodies.y[s] - y, w.bodies.x[s] - x) : Math.PI / 2;
      if (!e) {
        const inst = instance(p.slug, m, litLook), holder = tag(new THREE.Group(), 'bodies');
        inst.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        holder.scale.setScalar(BODY_SCALE); holder.add(inst.root);
        this.court.add(holder);
        e = this.people[n] = { holder, inst, face: to };
      }
      e.holder.position.copy(ground(x, y));
      e.holder.updateMatrixWorld(true);
      e.face += Math.atan2(Math.sin(to - e.face), Math.cos(to - e.face)) * ease;
      const cheers = p.joy && joy < p.joy[2], move = cheers ? p.joy![0] : p.move, dur = m.meta.clips[move]?.duration ?? 1;
      pose(e.inst, m, { move, t: cheers ? p.joy![1] + joy : (t + n * 1.37) % dur, face: e.face, flash: false, hl: BLEND, now: t }, `home ${p.slug}`);
    });
  }

  /** Each wizard's letter: sealed at their lantern's foot, up to them as it lights, and its seal breaks. */
  private post(w: World, bench: { x: number; y: number }, t: number, ground: Ground): void {
    const b = ground(bench.x, bench.y - BENCH_NORTH);
    let n = 0;
    this.letters.forEach((m, s) => {
      const shine = this.shines[s], level = lampLevel(lanternFor(w, s));
      m.visible = w.seats.active[s] === 1;
      shine.visible = m.visible && level > 0;
      shine.position.set(b.x + LESSON.lamps[s + 1], b.y + GLASS_Y, b.z + 0.45); shine.scale.setScalar(2.4 * (0.7 + 0.3 * level)); shine.material.opacity = Math.min(1, 0.6 * level);
      if (!m.visible) return;
      const lit = lanternFor(w, s), up = smooth((lit - LETTER.lifts) / 1), x = b.x + LESSON.lamps[s + 1], broken = lit >= LETTER.breaks;
      m.position.set(x, b.y + GLASS_Y + LEANS[1] + LIFTS * up + 0.06 * up * Math.sin(t * 2.2), b.z + LEANS[0] + 0.9 * up);
      m.rotation.set(-0.35 - 0.35 * up, 0, (1 - up) * 0.12 * (s % 2 ? 1 : -1));
      m.scale.setScalar(1 + 0.4 * up);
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

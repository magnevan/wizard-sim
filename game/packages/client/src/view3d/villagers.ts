/**
 * The people of the houses by the road (sim villagers.ts), as drawn: what each does as a clip of their own model, their walk in
 * and out through the doorway, and the door itself standing open. All of it is read from the world, so everybody sees the same.
 */
import * as THREE from 'three';
import { ARCH, ARVID, BRIDE, ESKIL, VIDAR_FOLK, FOLK, HUNTER, markerOf, FOLK_DOES, KIND, MAX_SEATS, RAGNA, SUN_PRIEST, TOWNSFOLK, VILLAGERS, carterPulls, crowdLooks, crowdThings, folkDoes, folkDoors, isCrowded, taleEnded, taleStage, type CrowdThing, type RoomDef, type World } from '@wizard-sim/sim';
import basketUrl from '../../../../content/generated/meshy/gifts/basket.glb?url';
import loafUrl from '../../../../content/generated/meshy/gifts/loaf.glb?url';
import pouchUrl from '../../../../content/generated/meshy/gifts/pouch.glb?url';
import bucketsUrl from '../../../../content/generated/meshy/kit/buckets.glb?url';
import postUrl from '../../../../content/generated/meshy/kit/mooring-post.glb?url';
import { tag } from '../census';
import type { BodyFx } from './fx/infusion';
import { model } from '../art/model-pose';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { modelLoader } from '../world/gltf';
import { sway } from './guide';
import { holdsFork } from './pitchforks';

const D = FOLK_DOES;
/** Who lives along the trip's road, by their place at a stop or by what a crowd calls them (sim trip.ts, bystanders.ts; townsfolk.ts for the four from the lamplighter, who wait by the dark town's last lamp; then two goblins of a story, bystanders.ts FOLK.goblins, and the man who sends them everybody's silver). */
export const TRIP_FOLK = ['farmhand', 'farmwife', 'oldwoman', 'groundskeeper', 'old-soldier', 'smith', 'miller', 'innkeeper', 'shepherd', 'reeve', 'child', 'lamplighter', 'town-nurse', 'mayor', 'gravedigger', 'raider-hooded', 'raider-goggles', 'morten', 'eskil', 'farmhand~socks', 'ragna', 'arvid', 'sun-priest-bare', 'vidar',
  'ingrid', // (oath-tale.ts BRIDE, on the innkeeper's body)
] as const;
/** Behind the doorway, where nobody sees them; in it, clear of the dark that is drawn there (part way through it, a nose and a hat would stick out); and the share of the time they are behind it. All u from where a body stands before the door. Then the step on the way: how high, and u from there that it ends. */
const BEHIND = 2.6, INSIDE = 1.2, UNSEEN = 0.2, STEP = { h: 0.22, at: 0.3 };
/** u a walk's clip covers in its s, by person. */
const WALK = [{ u: 1.75, s: 1.0333 }, { u: 1.5223, s: 1.0333 }] as const;
/** The stretches of clips that are used, and s there and back (they stand up from both kinds of work at the end). `points`: the arm goes up as far as `up`, and is held there. */
const STANDS = 5.9667, TENDS = { from: 1, to: 4.6, s: 7.2 }, WORKS = { from: 0.1, to: 4.3, s: 8.4 }, COWERS = { from: 0.3, to: 3.4, s: 5 }, POINTS = { up: 1.1, to: 2.4, s: 3 };
/** Up from crouching, the end of that same clip; from sitting tied, s of a clip of its own; and the stretch of a wave with the arm up. */
const RISES = { from: 3.65, to: 4.95, freed: 3.95 }, WAVES = { from: 0.25, to: 3.1 };
/** The lad folds up so far that from above he is a head of hair and two hands, so he keeps down sitting, and gets up by the second half of that clip, this much faster. */
const SITS = { who: 0, from: 1.6, fast: 1.8 };
/** Tormod's place in TRIP_FOLK: the lad's body, without his boots, so he moves as the lad does. */
const IN_SOCKS = TRIP_FOLK.indexOf('farmhand~socks');
/** The elder stands his ground where others crouch, and looks on where they fetch: his hands would go through the brim of his hat, or into his beard. */
const UPRIGHT = 9;
/** The head of one who looks round: how far to each side (rad) and s there and back. */
const LOOKS = { by: 0.95, s: 3.6 };
/** The hand of one who talks: how high (radians, 0 level), how far it goes, and how often. */
const TALKS = { high: -0.75, by: 0.3, s: 1.15 };
/** The old woman's own pointing arm stays low, so hers is held out straight: how high. */
const HER_ARM = { who: 2, high: 0.12, s: 0.4 };
/** How high both hands are held out with something in them, how far apart, and s till they are. */
export const GIVES = { high: -0.12, apart: -0.12, s: 0.35 };
/** rad they turn their head at most to look at a wizard who comes by while they work. */
const GLANCES = 1.1;

/**
 * The dark town's four, by their number after TOWNSFOLK.from. The lamplighter holds his lantern up (`lamp`: how high, higher as he
 * calls out, and lower once the street is lit) and points as he speaks; the nurse stands with her arms folded, then with her hands on her hips; the mayor
 * shakes and holds on to his hat, then puts his chest out; the gravedigger leans on his spade. The stretches of the clips there and back.
 */
const TOWN = { lamplighter: 0, nurse: 1, mayor: 2, lamp: 0.4, calls: 0.8, low: -0.35, folded: { from: 1.3, to: 4.2, s: 9 }, hips: { from: 0.1, to: 3.5, s: 8 }, shakes: 4.9667, spade: -0.15, together: -0.45 };

function townPose(who: number, f: { does: number; t: number }, s: number, now: number, pose: BodyFx): BodyFx {
  const speaks = f.does === D.speaks, lit = f.does === D.stands, k = Math.min(1, s / 0.3);
  const talks = speaks ? { reach: [0, k, TALKS.high + TALKS.by * Math.sin((s / TALKS.s) * Math.PI * 2)] as const } : {};
  const glances = f.does === D.looks ? { glance: LOOKS.by * 0.7 * Math.sin((now / LOOKS.s) * Math.PI * 2) } : {};
  switch (who) {
    case TOWN.lamplighter: {
      const high = (lit ? TOWN.low : TOWN.lamp) * (1 - k) + TOWN.calls * k, points = speaks ? k : 0;
      return { ...pose, props: ['hand-lantern'], move: 'idle', t: now % STANDS, reach: [1, points, (speaks ? high : lit ? TOWN.low : TOWN.lamp) + points * 0.12 * Math.sin((s / TALKS.s) * Math.PI * 2), 0.6 + points * 0.25], ...glances, ...(speaks && { glance: -0.6 * k }) };
    }
    case TOWN.nurse: return { ...pose, ...talks, ...glances, move: f.does === D.looks ? 'folded' : 'hips', t: sway(f.does === D.looks ? TOWN.folded : TOWN.hips, now) };
    case TOWN.mayor: return f.does === D.cowers ? { ...pose, move: 'tremble', t: now % TOWN.shakes } : { ...pose, ...talks, move: 'proud', t: now % STANDS };
    // (as he speaks he lifts the spade a little and sets it down again)
    default: return { ...pose, ...glances, move: 'lean', t: now % STANDS, props: ['spade'], reach: [1, 1, TOWN.spade + (speaks ? k * 0.14 * Math.abs(Math.sin((s / TALKS.s) * Math.PI)) : 0), TOWN.together] };
  }
}

/** Looking at the nearest wizard, if one is near: rad off the way they face. */
function glance(w: World, i: number): number {
  const b = w.bodies;
  let d: number = VILLAGERS.notices, by = -1;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && b.kind[s] === KIND.wizard) { const e = Math.hypot(b.x[s] - b.x[i], b.y[s] - b.y[i]); if (e < d) { d = e; by = s; } }
  if (by < 0) return 0;
  const a = Math.atan2(b.y[by] - b.y[i], b.x[by] - b.x[i]) - b.face[i] * Math.PI * 2, off = Math.atan2(Math.sin(a), Math.cos(a));
  return Math.max(-GLANCES, Math.min(GLANCES, off)) * Math.min(1, (VILLAGERS.notices - d) / 1.5);
}

/** Morten's place in TRIP_FOLK, and the lengths of his moves, s. */
const MORTEN = 17, HIS = { stand: 6, welcome: 2, talk: 4, whisper: 4, shrug: 1.5 } as const;
/** Morten of the gang's land: arms wide for whoever comes to his gate, a hand before his mouth once there is something to whisper, and a shrug for the rest. */
function mortenPose(w: World, does: number, s: number, now: number, pose: BodyFx, glances: number): BodyFx {
  const play = (move: 'welcome' | 'talk' | 'whisper' | 'shrug', from = 0): BodyFx => ({ ...pose, move, t: (s - from) % HIS[move], glance: glances });
  if (does === D.goes || does === D.out || does === D.in) return pose;
  if (does === D.waves) return s < HIS.welcome ? play('welcome') : { ...pose, move: 'idle', t: now % HIS.stand };
  if (does === D.speaks || does === D.points) return taleStage(w) === 1 && !taleEnded(w) ? play('whisper') : s < HIS.welcome ? play('welcome') : play('talk', HIS.welcome);
  if (does === D.gives) return s < HIS.shrug ? play('shrug') : { ...pose, move: 'idle', t: now % HIS.stand };
  return { ...pose, move: 'idle', t: now % HIS.stand, glance: does === D.looks ? LOOKS.by * Math.sin((s / LOOKS.s) * Math.PI * 2) : glances };
}

/** Captain Eskil in his fort's yard, and Vidar by his hut once it is over: a hand going as he talks, a wave, and an eye on the slope. */
function eskilPose(does: number, s: number, now: number, pose: BodyFx, glances: number): BodyFx {
  if (does === D.goes || does === D.out || does === D.in) return pose;
  const stands: BodyFx = { ...pose, move: 'idle', t: now % STANDS, glance: glances };
  if (does === D.speaks || does === D.points) return { ...stands, reach: [0, Math.min(1, s / 0.3), TALKS.high + TALKS.by * Math.sin((s / TALKS.s) * Math.PI * 2)] };
  if (does === D.waves) return { ...stands, reach: [0, Math.min(1, s / 0.3), 0.75 + 0.12 * Math.sin(s * 9)] };
  return does === D.looks ? { ...stands, glance: LOOKS.by * Math.sin((s / LOOKS.s) * Math.PI * 2) } : stands;
}

/** Those of a story who have the body, and so the clips, of a villager: Ragna the farm wife's, Arvid the miller's, Ingrid the innkeeper's. */
const LIKE: Readonly<Record<number, number>> = { [IN_SOCKS]: SITS.who, [RAGNA]: 1, [ARVID]: 6, [BRIDE]: 7 };
/** How high the hands of somebody who sits on the ground lie (reach). */
const LAP = -0.75;
/** Asleep where they stood: curled up on their side (rad over, and how far into the clip that folds them up), this high off the ground, breathing (s, and how much of the clip). */
const SLEEPS = { over: 1.42, curled: 2.1, up: 0.34, s: 4.4, breath: 0.14 };
/** The high priest once it is over, without his mask: he sits and looks where the sun should be, throws up his arms when it comes, and stays on his feet. */
function sunPriestPose(does: number, sits: boolean, s: number, now: number, pose: BodyFx, glances: number): BodyFx {
  if (does === D.goes) return pose;
  if (does === D.waves) return { ...pose, move: 'raise', t: Math.min(s, 2) };
  return { ...pose, move: sits ? 'sit' : 'idle', t: now % 4, glance: does === D.looks ? 0 : glances, ...(does === D.speaks && { reach: [0, Math.min(1, s / 0.3), TALKS.high + TALKS.by * Math.sin((s / TALKS.s) * Math.PI * 2)] as const }) };
}

/** Bo's hands on the shafts of his cart (carter-cart.ts): both down at his sides. */
const SHAFTS = [1, 1, -1.35, 0.3] as const;

/** The pose of one of them (bodies.ts fx); null for anybody else. */
export function villagerBodyFx(w: World, i: number, alpha = 0): BodyFx | null {
  const up = upTree(w, i), fx = fxOf(w, i, alpha, up > 0);
  return fx && up ? { ...fx, lift: fx.lift + up } : fx;
}
let treeOf: { def: RoomDef; at: ReturnType<typeof markerOf> } | undefined;
/** u up in his tree that body `i` is (sim hunter-tree.ts), if it is Egil's. */
export function upTree(w: World, i: number): number {
  if (!w.trip || w.bodies.arch[i] !== ARCH.bystander) return 0;
  if (treeOf?.def !== w.def) treeOf = { def: w.def, at: markerOf(w.def, 'egil') };
  const m = treeOf.at;
  return m && Math.hypot(w.bodies.x[i] - m.x, w.bodies.y[i] - m.y) < HUNTER.r ? HUNTER.up : 0;
}
function fxOf(w: World, i: number, alpha: number, treed: boolean): BodyFx | null {
  const does = folkDoes(w, i);
  if (!does) return null;
  const told = LIKE[does.who] !== undefined ? { ...does, who: LIKE[does.who] } : does;
  // (up there he can't do much but talk, point and look out for it)
  const f = !treed || told.does === D.speaks || told.does === D.points ? told : { ...told, does: D.looks };
  const s = (f.t + alpha) / 60, now = (w.clock[0] + alpha) / 60, pose: BodyFx = { lift: 0, lean: 0, away: [1, 0], flash: 0, props: [] };
  if (FOLK.goblins.some((q) => q === f.who)) return { ...pose, ...(f.does !== D.goes && { glance: LOOKS.by * 0.6 * Math.sin((now / LOOKS.s + i) * Math.PI * 2) }) }; // (a goblin has no clips of a villager's: it stands as goblins do)
  if (f.who === ESKIL || f.who === VIDAR_FOLK) return eskilPose(f.does, s, now, pose, glance(w, i) * 0.6);
  if (f.who === MORTEN) return mortenPose(w, f.does, s, now, pose, glance(w, i) * 0.6);
  if (f.who === SUN_PRIEST) return sunPriestPose(f.does, !!f.sits, s, now, pose, glance(w, i) * 0.5);
  // (on the ground, hands in the lap, or one of them going as they talk)
  if (f.sits && f.who < TOWNSFOLK.from && (f.does === D.looks || f.does === D.stands || f.does === D.speaks)) return { ...pose, move: 'tied', t: (now + f.who * 1.7) % STANDS, glance: f.does === D.looks ? 0 : glance(w, i), reach: f.does === D.speaks ? [1, 1, LAP + 0.3 * Math.sin((s / TALKS.s) * Math.PI * 2) ** 2, 0.2] : [1, 1, LAP, -0.1] };
  if (f.does === D.sleeps) { const a = w.bodies.face[i] * Math.PI * 2 + (i % 2 ? 1 : -1) * Math.PI / 2, k = Math.sin((now / SLEEPS.s + i * 0.37) * Math.PI * 2); return { ...pose, lift: SLEEPS.up + 0.015 * k, lean: SLEEPS.over, away: [Math.cos(a), Math.sin(a)], move: 'cower', t: SLEEPS.curled + SLEEPS.breath * k, asleep: true }; }
  if (f.who >= TOWNSFOLK.from) return townPose(f.who - TOWNSFOLK.from, f, s, now, pose);
  if (carterPulls(w, i)) return { ...pose, ...(f.does !== D.goes && { move: 'idle', t: now % STANDS }), reach: SHAFTS, glance: glance(w, i) * 0.6 };
  // (its butt on the ground beside them, and a hand on it)
  if (holdsFork(f)) return { ...pose, ...(f.does !== D.goes && { move: 'idle', t: (now + f.who * 1.7) % STANDS }), reach: [f.does === D.speaks ? Math.min(1, s / 0.3) : 0, 1, -0.55, 0.9], glance: f.does === D.looks ? LOOKS.by * Math.sin((s / LOOKS.s) * Math.PI * 2) : glance(w, i) * 0.6 };
  switch (f.does) {
    case D.out: case D.in: {
      const k = Math.min(1, s / (VILLAGERS.door * (f.hurries && f.does === D.in ? VILLAGERS.hurries : 1))), walk = WALK[f.who], left = f.does === D.out ? 1 - k : k;
      const back = left > 1 - UNSEEN ? BEHIND : (INSIDE * left) / (1 - UNSEEN);
      return { ...pose, move: 'walk', t: ((INSIDE * k) / walk.u) * walk.s % walk.s, off: [0, -back], lift: STEP.h * Math.min(1, Math.max(0, (back - STEP.at + 0.15) / 0.3)) };
    }
    case D.looks: return { ...pose, move: 'idle', t: now % STANDS, glance: LOOKS.by * Math.sin((s / LOOKS.s) * Math.PI * 2) };
    case D.stands: return { ...pose, move: 'idle', t: (now + f.who * 1.7) % STANDS };
    case D.speaks: return { ...pose, move: 'idle', t: (now + f.who * 1.7) % STANDS, reach: [0, Math.min(1, s / 0.3), TALKS.high + TALKS.by * Math.sin((s / TALKS.s) * Math.PI * 2)] };
    case D.points: return { ...pose, move: 'point', t: s < POINTS.up ? s : sway({ from: POINTS.up, to: POINTS.to, s: POINTS.s }, s - POINTS.up), glance: glance(w, i) * 0.7, ...(f.who === HER_ARM.who && { reach: [0, Math.min(1, s / HER_ARM.s), HER_ARM.high] as const }) };
    case D.gives: { const k = Math.min(1, s / GIVES.s) * (1 - Math.min(1, Math.max(0, s - VILLAGERS.hands) / GIVES.s)); return { ...pose, move: 'idle', t: (now + f.who * 1.7) % STANDS, reach: [k, k, GIVES.high, GIVES.apart], stoop: 0.12 * k }; }
    case D.cowers: if (f.who === UPRIGHT) return { ...pose, move: 'idle', t: now % STANDS, glance: LOOKS.by * Math.sin((now / LOOKS.s) * Math.PI * 2) }; return f.who === SITS.who ? { ...pose, move: 'tied', t: now % STANDS, glance: glance(w, i) * 0.4 } : { ...pose, move: 'cower', t: sway(COWERS, s) };
    case D.tied: return { ...pose, move: 'tied', t: now % STANDS, glance: glance(w, i) * 0.7 };
    case D.frees: return { ...pose, move: 'getup', t: Math.min(s, RISES.freed) };
    case D.rises: if (f.who === UPRIGHT) return { ...pose, move: 'idle', t: now % STANDS, glance: glance(w, i) }; return f.who === SITS.who ? { ...pose, move: 'getup', t: Math.min(SITS.from + s * SITS.fast, RISES.freed) } : { ...pose, move: 'cower', t: Math.min(RISES.from + s, RISES.to) };
    case D.waves: return { ...pose, move: 'wave', t: Math.min(WAVES.from + s, WAVES.to) };
    case D.tends: return { ...pose, move: 'weed', t: sway(TENDS, s), glance: glance(w, i) };
    case D.fetches: if (f.who === UPRIGHT) return { ...pose, move: 'idle', t: now % STANDS, glance: glance(w, i) }; return { ...pose, move: 'bench', t: sway(WORKS, s), glance: glance(w, i) };
    default: return { ...pose, glance: f.does === D.goes ? glance(w, i) * 0.6 : 0 };
  }
}

/** The models of a home's two. */
const AT_HOME = ['farmhand', 'farmwife'] as const;

/** The doorway: u wide and high, how high its sill is, and from where a body stands before it back to the wall; how far the door stands open (rad) and how fast it swings (per s). */
const DOOR = { w: 1.78, h: 2.66, sill: 0.22, back: 1.47, open: 1.5, swings: 7 };

let seen: THREE.CanvasTexture | undefined;
/** The room as it is seen from the yard: boards that run in to a back wall, a hearth's light from the side, and dark under the beams. */
function roomSeen(): THREE.CanvasTexture {
  if (seen) return seen;
  const W = 96, H = 128, c = document.createElement('canvas'), g = c.getContext('2d')!, back = { l: 16, r: 80, t: 10, b: 84 };
  c.width = W; c.height = H;
  const flat = (fill: string, ...pts: number[][]): void => { g.fillStyle = fill; g.beginPath(); pts.forEach(([x, y], n) => (n ? g.lineTo(x, y) : g.moveTo(x, y))); g.fill(); };
  flat('#150c09', [0, 0], [W, 0], [W, H], [0, H]);
  flat('#2b1a12', [back.l, back.t], [back.r, back.t], [back.r, back.b], [back.l, back.b]);
  flat('#1f120d', [0, 0], [back.l, back.t], [back.l, back.b], [0, H]);
  flat('#24150e', [W, 0], [back.r, back.t], [back.r, back.b], [W, H]);
  for (let n = 0; n < 6; n++) { // the floor's boards
    const a = n / 6, b = (n + 1) / 6, x = (k: number, far: boolean): number => (far ? back.l + (back.r - back.l) * k : W * k);
    flat(n % 2 ? '#6b4426' : '#5d3a20', [x(a, true), back.b], [x(b, true), back.b], [x(b, false), H], [x(a, false), H]);
  }
  flat('#3a2417', [26, 54], [62, 54], [62, 59], [26, 59]); flat('#2e1c12', [29, 59], [33, 59], [33, 90], [29, 90]); flat('#2e1c12', [55, 59], [59, 59], [59, 90], [55, 90]); // a table
  const glow = g.createRadialGradient(W - 6, 82, 2, W - 6, 82, 74);
  glow.addColorStop(0, 'rgba(255,170,80,0.75)'); glow.addColorStop(0.4, 'rgba(230,120,50,0.3)'); glow.addColorStop(1, 'rgba(120,50,20,0)');
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  const dark = g.createLinearGradient(0, 0, 0, 46); dark.addColorStop(0, 'rgba(8,4,3,0.95)'); dark.addColorStop(1, 'rgba(8,4,3,0)');
  g.fillStyle = dark; g.fillRect(0, 0, W, 46);
  seen = new THREE.CanvasTexture(c); seen.colorSpace = THREE.SRGBColorSpace;
  return seen;
}

/** The doors of their houses. The houses are built shut, so an open one is a doorway with the light of the room in it and a leaf swung out beside it. */
export class VillagerDoors {
  readonly group = new THREE.Group();
  private readonly doors: { all: THREE.Group; leaf: THREE.Group; k: number }[] = [];
  constructor(parent: THREE.Object3D) { tag(this.group, 'effects'); parent.add(this.group); }

  update(w: World, dt: number, ground: (x: number, y: number) => THREE.Vector3): void {
    const now = folkDoors(w);
    // (their bodies are fetched while the house is still beset, so that nobody comes out as a stand-in)
    if (now.some((d) => w.seats.active.some((on, s) => on && Math.hypot(w.bodies.x[s] - d.x, w.bodies.y[s] - d.y) < VILLAGERS.awake))) for (const slug of AT_HOME) model(slug);
    if (w.folk && w.bodies.arch.some((a, i) => a === ARCH.bystander && w.bodies.kind[i] === KIND.ally)) for (const look of crowdLooks(w)) model(TRIP_FOLK[look]);
    while (this.doors.length < now.length) this.doors.push(this.make());
    this.doors.forEach((d, n) => {
      const at = now[n];
      d.k += ((at?.open ? 1 : 0) - d.k) * Math.min(1, dt * DOOR.swings);
      d.all.visible = !!at && d.k > 0.02;
      if (!d.all.visible) return;
      const g = ground(at.x, at.y);
      d.all.position.set(g.x, g.y + DOOR.sill, g.z - DOOR.back);
      d.leaf.rotation.y = DOOR.open * d.k;
    });
  }

  hide(): void { for (const d of this.doors) { d.all.visible = false; d.k = 0; } }

  private make(): { all: THREE.Group; leaf: THREE.Group; k: number } {
    const all = new THREE.Group(), leaf = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: 0x4a2f22, roughness: 0.9 }), iron = new THREE.MeshStandardMaterial({ color: 0x25232c, roughness: 0.7 });
    const hole = new THREE.Mesh(new THREE.PlaneGeometry(DOOR.w, DOOR.h), new THREE.MeshBasicMaterial({ map: roomSeen() }));
    hole.position.set(0, DOOR.h / 2, 0);
    const box = (sx: number, sy: number, sz: number, x: number, y: number, z: number, m: THREE.Material): void => { const q = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); q.position.set(x, y, z); q.castShadow = true; leaf.add(q); };
    const planks = 5, each = DOOR.w / planks;
    for (let n = 0; n < planks; n++) box(each - 0.025, DOOR.h - 0.08 - (n % 2) * 0.03, 0.09, -each * (n + 0.5), DOOR.h / 2, 0, wood);
    for (const y of [0.4, 2]) for (const z of [-0.055, 0.055]) box(DOOR.w * 0.86, 0.12, 0.03, -DOOR.w * 0.43, y, z, iron);
    // the sill, which the boards end at
    const sill = new THREE.Mesh(new THREE.BoxGeometry(DOOR.w + 0.1, 0.1, 0.22), wood); sill.position.set(0, 0, 0.08); sill.receiveShadow = true; all.add(sill);
    leaf.position.set(DOOR.w / 2, 0, 0.06); // (hung on the side the house's own is)
    all.add(hole, leaf); this.group.add(all);
    return { all, leaf, k: 0 };
  }
}

/** What somebody holds out and gives away: s that it takes to go over, and how high it is held if the hands aren't known. And what it looks like, how wide (u): their purse, or if food comes first a loaf, or a basket of it. */
const BUNDLE = { goes: 0.4, high: 1.1 };
const GIFTS = { pouch: { url: pouchUrl, wide: 0.46 }, loaf: { url: loafUrl, wide: 0.52 }, basket: { url: basketUrl, wide: 0.62 } } as const;
type Gift = keyof typeof GIFTS;
/** What they give you, on its way from their hands to yours (sim VILLAGERS.hands says when it is there). */
export class VillagerGift {
  private readonly mesh = new THREE.Group();
  private readonly from = new THREE.Vector3();
  private fetched = false;
  constructor(parent: THREE.Object3D) { tag(this.mesh, 'effects'); this.mesh.visible = false; parent.add(this.mesh); }
  /** All three, the first time there are people to give any. */
  private fetch(): void {
    this.fetched = true;
    for (const what of Object.keys(GIFTS) as Gift[]) void modelLoader().loadAsync(GIFTS[what].url).then(({ scene }) => {
      const b = new THREE.Box3().setFromObject(scene), mid = b.getCenter(new THREE.Vector3()), k = GIFTS[what].wide / (b.max.x - b.min.x), held = new THREE.Group();
      scene.position.sub(mid); held.scale.setScalar(k); held.name = what; held.visible = false; held.add(scene);
      scene.traverse((q) => { if (q instanceof THREE.Mesh) { q.castShadow = true; q.raycast = () => {}; } });
      this.mesh.add(held);
    }).catch((e) => console.warn(`no ${what} to draw`, e));
  }
  hide(): void { this.mesh.visible = false; }
  /** `at`: where body i is drawn; `hands`: where its two hands are, if they are known. */
  update(w: World, alpha: number, at: (i: number) => readonly [number, number], ground: (x: number, y: number) => THREE.Vector3, hands: (i: number) => readonly THREE.Vector3[] | null | undefined): void {
    this.mesh.visible = false;
    if (!w.folk) return;
    if (!this.fetched && w.bodies.arch.some((a, i) => w.bodies.kind[i] === KIND.ally && (a === ARCH.bystander || !!folkDoes(w, i)))) this.fetch();
    for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) {
      const f = w.bodies.kind[i] === KIND.ally ? folkDoes(w, i) : undefined, s = f ? (f.t + alpha) / 60 : 0;
      if (f?.does !== D.gives || s > VILLAGERS.hands) continue;
      const h = hands(i), a = w.bodies.face[i] * Math.PI * 2;
      if (h && h.length > 1) this.from.addVectors(h[0], h[1]).multiplyScalar(0.5);
      else { const [x, y] = at(i); this.from.copy(ground(x + Math.cos(a) * 0.5, y + Math.sin(a) * 0.5)); this.from.y += BUNDLE.high; }
      let to = -1, d = Infinity;
      for (let q = 0; q < MAX_SEATS; q++) if (w.seats.active[q] && w.bodies.kind[q] === KIND.wizard) { const e = Math.hypot(w.bodies.x[q] - w.bodies.x[i], w.bodies.y[q] - w.bodies.y[i]); if (e < d) { d = e; to = q; } }
      const k = Math.max(0, Math.min(1, (s - VILLAGERS.hands + BUNDLE.goes) / BUNDLE.goes));
      if (to >= 0 && k > 0) { const [x, y] = at(to), g = ground(x, y); this.from.lerp(new THREE.Vector3(g.x, g.y + BUNDLE.high, g.z), k); this.from.y += Math.sin(k * Math.PI) * 0.5; }
      this.mesh.position.copy(this.from); this.mesh.scale.setScalar(Math.min(1, s / 0.2) * (1 - 0.5 * k)); this.mesh.visible = true;
      const [item, count] = f.gives?.[0] ?? ['coin', 1], what: Gift = item !== 'provisions' ? 'pouch' : count > 1 ? 'basket' : 'loaf';
      for (const q of this.mesh.children) q.visible = q.name === what;
      return;
    }
  }
}

/** What stands about where a crowd lives or is held: how high each is, and how wide of what its height would make it. A captive's post is behind them (u from where they sit). */
const THINGS = { basket: { url: bucketsUrl, high: 1.05, wide: 1.1 }, post: { url: postUrl, high: 1.7, wide: 0.42 } } as const, BEHIND_THEM = 0.72;
/** The rope round a captive and their post: its turns (how high over the lowest, how steep), how high the lowest is by who it is (sim FOLK.sits), the post's radius, u it lies off what it goes round, how thick it is, what of them it goes round, and the ticks they have sat still by when it is laid. */
const ROPE = { turns: [[0, 0.08], [0.08, -0.08], [0.15, 0.06], [0.21, -0.04]], from: { 0: 0.44, 1: 0.52, 8: 0.36 } as Record<number, number>, post: 0.17, off: -0.06, thick: 0.034, round: /^(Spine|Hips|(Left|Right)(Arm|Shoulder))/, sits: 90 } as const;
/** Things drawn at once of a kind, and u from the camera's middle within which they are. */
const MOST = 40, SEEN = 40;

/** The things at a crowd's spots (sim crowdThings), and the rope on whoever is tied. */
export class VillagerThings {
  readonly group = new THREE.Group();
  private def: RoomDef | undefined;
  private things: readonly CrowdThing[] = [];
  private readonly drawn = new Map<CrowdThing['what'], THREE.InstancedMesh>();
  /** By who is tied. */
  private readonly ropes = new Map<number, THREE.Mesh>();
  private readonly hemp = new THREE.MeshStandardMaterial({ color: 0xa98550, roughness: 1 });
  private readonly o = new THREE.Object3D();
  constructor(parent: THREE.Object3D) {
    tag(this.group, 'props'); parent.add(this.group);
  }
  private add(m: THREE.InstancedMesh): THREE.InstancedMesh { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.raycast = () => {}; this.group.add(m); return m; }
  /** Fetched the first time a land has any. */
  private fetch(what: CrowdThing['what']): void {
    const { url, high, wide } = THINGS[what];
    void modelLoader().loadAsync(url).then(({ scene }) => {
      scene.updateMatrixWorld(true);
      scene.traverse((q) => {
        if (this.drawn.has(what) || !(q instanceof THREE.Mesh)) return;
        const g = (q.geometry as THREE.BufferGeometry).clone().applyMatrix4(q.matrixWorld); g.computeBoundingBox();
        const b = g.boundingBox!, k = high / (b.max.y - b.min.y); // (stood on its foot, about its middle)
        g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2).scale(k * wide, k, k * wide);
        this.drawn.set(what, this.add(new THREE.InstancedMesh(g, q.material as THREE.Material, MOST)));
      });
    }).catch((e) => console.warn(`no ${what} to draw`, e));
  }
  hide(): void { this.group.visible = false; }
  /** `skin`: where the skin on the bones of a name is, of body i as posed this frame (bodies.ts). */
  update(w: World, middle: THREE.Vector3, ground: (x: number, y: number) => THREE.Vector3, skin: (i: number, bones: RegExp) => THREE.Vector3[] | null): void {
    if (this.def !== w.def) { this.def = w.def; this.things = crowdThings(w); for (const what of ['basket', 'post'] as const) if (!this.drawn.has(what) && this.things.some((q) => q.what === what)) this.fetch(what); }
    this.group.visible = this.things.length > 0;
    if (!this.group.visible) return;
    const o = this.o, near = (g: THREE.Vector3): boolean => Math.abs(g.x - middle.x) < SEEN && Math.abs(g.z - middle.z) < SEEN;
    for (const [what, mesh] of this.drawn) {
      let n = 0;
      for (const q of this.things) {
        if (q.what !== what || n >= MOST) continue;
        o.position.copy(ground(q.x, q.y - (what === 'post' ? BEHIND_THEM : 0)));
        if (!near(o.position)) continue;
        o.rotation.set(0, what === 'post' ? 0 : q.x * 2.4 + q.y, 0); o.scale.setScalar(1); o.updateMatrix();
        mesh.setMatrixAt(n++, o.matrix);
      }
      mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
    }
    for (const m of this.ropes.values()) m.visible = false;
    for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) {
      const f = isCrowded(w, i) ? folkDoes(w, i) : undefined;
      if (f?.does !== D.tied) continue;
      const g = ground(w.bodies.x[i], w.bodies.y[i]);
      if (!near(g)) continue;
      let m = this.ropes.get(f.who);
      if (!m && f.t > ROPE.sits) {
        const pts = skin(i, ROPE.round);
        if (!pts) continue;
        m = new THREE.Mesh(ropeRound(pts.map((p) => p.sub(g)), ROPE.from[f.who] ?? ROPE.from[1]), this.hemp); m.castShadow = m.receiveShadow = true; m.raycast = () => {};
        this.ropes.set(f.who, m); this.group.add(m);
      }
      if (m) { m.position.copy(g); m.visible = true; }
    }
  }
}

/** A rope drawn tight round these points and the post behind them, turn over turn. */
function ropeRound(pts: readonly THREE.Vector3[], from: number): THREE.BufferGeometry {
  const turns = ROPE.turns.map(([over, steep]) => {
    const high = from + over;
    const at = pts.filter((p) => Math.abs(p.y - high - steep * p.x) < 0.05).map((p) => [p.x, p.z]);
    for (let q = 0; q < 12; q++) at.push([Math.cos((q * Math.PI) / 6) * ROPE.post, Math.sin((q * Math.PI) / 6) * ROPE.post - BEHIND_THEM]);
    // the hull of them: what a tight line touches
    at.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = (all: number[][]): number[][] => { const h: number[][] = []; for (const p of all) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) <= (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0])) h.pop(); h.push(p); } return h.slice(0, -1); };
    const hull = [...half(at), ...half([...at].reverse())], mx = hull.reduce((s, p) => s + p[0], 0) / hull.length, mz = hull.reduce((s, p) => s + p[1], 0) / hull.length;
    // (a corner of it and points along the way to the next, so that the curve is drawn tight between them)
    const taut = hull.flatMap(([x, z], q) => { const [nx, nz] = hull[(q + 1) % hull.length], n = Math.max(1, Math.round(Math.hypot(nx - x, nz - z) / 0.06)); return Array.from({ length: n }, (_, e) => [x + ((nx - x) * e) / n, z + ((nz - z) * e) / n]); });
    const line = new THREE.CatmullRomCurve3(taut.map(([x, z]) => { const dx = x - mx, dz = z - mz, k = 1 + (ROPE.off + ROPE.thick) / (Math.hypot(dx, dz) || 1); return new THREE.Vector3(mx + dx * k, high + steep * x, mz + dz * k); }), true, 'centripetal');
    return new THREE.TubeGeometry(line, 72, ROPE.thick, 6, true);
  });
  return mergeGeometries(turns);
}

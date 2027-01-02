/**
 * The small wild animals of the generated lands, drawn: rabbits, songbirds, a squirrel, deer at dusk, a hedgehog, a fox and an owl at night, white hares
 * and finches on the pass, and fireflies (fireflies.ts). How they live is in wildlife-rules.ts. A square of land holds a group or nobody,
 * by dice on its place, so no land had to be laid again for them and friends see the same ones about. What they do is each
 * picture's own. Only squares near the camera have any. why: design/2027-01-02-wild-animals-you-cannot-hurt
 */
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { ARCHETYPES, EL, KIND, MAX_BODIES, MAX_SEATS, ZONE, canStand, drillBody, standsBy, workAdd, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { groundFields } from '../world/kit-ground';
import { kitPiece, type KitData } from '../world/kit-render';
import { landName } from '../world/land-look';
import { beastModel } from './animals';
import { BeastShade } from './beast-shade';
import { Fireflies } from './fireflies';
import { sprays } from './fx/from-sim';
import { healingSprays } from './fx/life';
import { Pelt } from './pelt';
import { SQUARE, WARY, WILD, critter, dice, lives, lives1, outAt, wild, type Around, type Critter, type Land, type Spot, type WildKind } from './wildlife-rules';

/** u from what the camera looks at within which a square's animals are there, and past which they are put away. */
const NEAR = 32, PUT_AWAY = 42;
/** u from one that takes fright to the others of its group that go with it. */
const BESIDE = 9;
/** u off that a thing is heard: a spell cast, a burst past its own edge, lightning, a blow that lands, a weapon swung. s it goes on frightening, and s a place of healing goes on drawing after the last of it. */
const HEARD = { cast: 11, burst: 10, zap: 16, hit: 11, swing: 6 } as const, RINGS = 0.5, DRAWS = 6;
/** What an owl sits on. */
const PERCH = /^dress\.(standing-stone|dry-boulder|headstone-round|mossy-log)$/;
/** s one move takes to go over into the next, and the moves that are played once and held. */
const BLEND = 0.16, HELD = new Set(['alert', 'curl']);
/** How far outside the picture still counts as in it, in halves of its width and height. */
const EDGE = 1.12;

interface Body { root: THREE.Object3D; mixer: THREE.AnimationMixer; clips: Record<string, THREE.AnimationClip>; step: Record<string, number>; scale: number; /** half its width and length, before its size */ half: [number, number]; pelt: Pelt | null; on: THREE.AnimationAction | null; playing: string }
interface Group { i: number; j: number; kind: WildKind; all: { c: Critter; body: Body | null }[]; perch: number; band?: Critter[]; /** its model hadn't come yet */ late?: boolean }

export class WildlifeView {
  private readonly group = tag(new THREE.Group(), 'props');
  private readonly flies: Fireflies;
  private readonly shade: BeastShade;
  private of: KitData | null = null;
  private groups = new Map<string, Group | null>();
  private perches = new Map<string, [number, number, number]>();
  private stones: Spot[] = []; private stonesAt = '';
  private song: { x: number; y: number; kind: WildKind } | null = null;
  private spare = new Map<WildKind, Body[]>();
  private scares: { x: number; y: number; r: number; t: number }[] = [];
  private lures: { x: number; y: number; t: number }[] = [];
  private stood: { x: number; y: number; still: number }[] = Array.from({ length: MAX_SEATS }, () => ({ x: 0, y: 0, still: 0 }));
  private shown = false;
  private looked = { x: NaN, z: NaN, hour: NaN };
  private v = new THREE.Vector3();

  constructor(private readonly parent: THREE.Object3D) { this.group.name = 'wildlife'; this.flies = new Fireflies(this.group); this.shade = new BeastShade(this.group); }
  hide(): void { if (!this.shown) return; this.shown = false; this.group.removeFromParent(); this.scares = []; this.lures = []; }

  /** After each sim step, shown or played again: what was heard, and where somebody healed. */
  afterStep(w: World): void {
    if (!this.shown) return;
    const t = w.clock[0], healer = (i: number): boolean => i >= 0 && i < MAX_SEATS;
    for (const e of w.events) {
      if (e.kind === 'heal') { if (healer(e.src ?? -1) && e.amount) this.lure(e.x, e.y, t); continue; }
      const r = e.kind === 'hit' ? (e.dot ? 0 : HEARD.hit) : e.kind === 'zap' ? HEARD.zap : e.kind === 'burst' || e.kind === 'shatter' ? HEARD.burst + (e.amount ?? 0) * (e.kind === 'burst' ? 1 : 0)
        : e.kind === 'cast' && e.who >= 0 ? HEARD.cast : e.kind === 'move' && e.met !== undefined ? HEARD.swing : 0;
      if (!r) continue;
      if (e.look === EL.life && e.kind !== 'hit') this.lure(e.x, e.y, t); else this.scares.push({ x: e.x2 !== undefined && e.kind === 'zap' ? e.x2 : e.x, y: e.y2 !== undefined && e.kind === 'zap' ? e.y2 : e.y, r, t });
    }
    if (t % 6) return;
    for (const p of sprays(w)) { this.scares.push({ x: p.x, y: p.z, r: HEARD.cast, t }, { x: p.x + Math.cos(p.ang) * p.reach, y: p.z + Math.sin(p.ang) * p.reach, r: HEARD.cast, t }); }
    for (const p of healingSprays(w)) this.lure(p.x + Math.cos(p.ang) * p.reach * 0.7, p.z + Math.sin(p.ang) * p.reach * 0.7, t);
    const q = w.zones;
    for (let k = 0; k < q.type.length; k++) if (q.type[k] === ZONE.spring && q.life[k] > 0) this.lure(q.x[k], q.y[k], t);
  }
  private lure(x: number, y: number, t: number): void {
    const l = this.lures.find((o) => Math.hypot(o.x - x, o.y - y) < 3);
    if (l) l.t = t; else this.lures.push({ x, y, t });
  }

  sync(w: World, data: KitData, dt: number, cam: THREE.PerspectiveCamera, eye: THREE.Vector3, hour: number, ground: (x: number, y: number) => THREE.Vector3): void {
    dt = Math.min(dt, 0.1); this.shown = true;
    const first = this.of !== data;
    if (first) { this.clear(); this.of = data; this.findPerches(w, data); for (const k of Object.keys(WILD) as WildKind[]) if (wild(k).lands.includes(landName() as Land) && outAt(wild(k), hour) > 0) beastModel(k, true); }
    if (!this.group.parent) this.parent.add(this.group);
    const t = w.clock[0], b = w.bodies, hw = w.dims.w / 2, hh = w.dims.h / 2;
    this.scares = this.scares.filter((s) => t >= s.t && t - s.t < RINGS * 60); this.lures = this.lures.filter((l) => t >= l.t && t - l.t < DRAWS * 60);
    const wizards: Around['wizards'][number][] = [];
    for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && b.hp[s] > 0) {
      const o = this.stood[s]; if (Math.hypot(b.x[s] - o.x, b.y[s] - o.y) > 0.25) { o.x = b.x[s]; o.y = b.y[s]; o.still = 0; } else o.still += dt;
      wizards.push(o);
    }
    const ex = eye.x - hw, ey = eye.z - hh; if (this.stonesAt !== `${Math.floor(ex / 8)},${Math.floor(ey / 8)}`) { this.stonesAt = `${Math.floor(ex / 8)},${Math.floor(ey / 8)}`; this.stones = [...this.perches.values()].filter((p) => Math.hypot(p[0] - ex, p[1] - ey) < NEAR); }
    const foes: [number, number][] = [];
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && !standsBy(b.arch[i]) && !drillBody(b.arch[i]) && ARCHETYPES[b.arch[i]] && Math.abs(b.x[i] - ex) < 55 && Math.abs(b.y[i] - ey) < 55) foes.push([b.x[i], b.y[i]]);
    const free = (x: number, y: number): boolean => { for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && canStand(w, x, y, s)) return true; return false; };
    const seen = (x: number, y: number, h = 0): boolean => { const g = ground(x, y), p = this.v.set(g.x, g.y + h, g.z).project(cam); return Math.abs(p.x) < EDGE && Math.abs(p.y) < EDGE && p.z < 1; };
    const around = { stones: this.stones, wizards, foes, scares: this.scares, lures: this.lures, free, wild: (x: number, y: number) => this.wildAt(x, y, hw, hh), seen, all: this.about() };
    if (!(Math.hypot(this.looked.x - eye.x, this.looked.z - eye.z) < 2 && Math.abs(this.looked.hour - hour) < 0.04)) { this.looked = { x: eye.x, z: eye.z, hour }; this.settle(ex, ey, hour, around, first, hw, hh); }
    let n = 0, made = false; this.shade.clear();
    for (const g of this.groups.values()) if (g) for (const a of g.all) {
      const m = beastModel(a.c.kind); if (!m) { g.late = true; continue; }
      if (g.late) { g.late = false; for (const o of g.all) if (seen(o.c.x, o.c.y)) { o.c.doing = 'gone'; o.c.away = 1 + 3 * Math.random(); } }
      // (made before it comes into the picture, so its shaders are ready by then; one a frame)
      if (!a.body && !made) { made = true; a.body = this.bodyOf(a.c.kind); if (a.body) a.body.root.visible = false; }
      n++;
      const was = a.c.doing, at = a.c.at, move = a.c.move;
      lives1(a.c, dt, { ...around, seen: g.perch ? (x, y, h = 0) => seen(x, y, h + g.perch) : seen, lengths: m.lengths, band: (g.band ??= g.all.map((o) => o.c)) });
      // (each time it opens its bill)
      if (a.c.move === 'sing' && a.c.doing === 'calm' && (move !== 'sing' || Math.floor(at / m.lengths.sing) !== Math.floor(a.c.at / m.lengths.sing)) && seen(a.c.x, a.c.y, a.c.h)) this.song = { x: a.c.x, y: a.c.y, kind: a.c.kind };
      // (one that takes fright takes those beside it with it)
      if (was !== 'flees' && a.c.doing === 'flees' && a.c.tame <= 0) for (const o of g.all) if (o !== a && o.c.doing !== 'flees' && o.c.doing !== 'gone' && Math.hypot(o.c.x - a.c.x, o.c.y - a.c.y) < BESIDE) this.scares.push({ x: a.c.from[0], y: a.c.from[1], r: Math.hypot(o.c.x - a.c.from[0], o.c.y - a.c.from[1]) + 0.1, t });
      this.draw(a, g, dt, a.c.doing !== 'gone' && (seen(a.c.x, a.c.y, a.c.h + g.perch) || (a.c.h > 0 && seen(a.c.x, a.c.y))), ground);
    }
    if (n) workAdd('wildlife', n);
    this.flies.sync(ex, ey, t / 60, hour, landName() !== 'pass', this.scares, free, ground);
  }

  /** Who lives round here now. A square's group comes and goes only out of the picture. */
  private settle(ex: number, ey: number, hour: number, w: Omit<Around, 'lengths'>, first: boolean, hw: number, hh: number): void {
    for (const [key, g] of this.groups) {
      const [i, j] = key.split(',').map(Number), far = Math.hypot((i + 0.5) * SQUARE - ex, (j + 0.5) * SQUARE - ey) > PUT_AWAY;
      if (!g) { if (far) this.groups.delete(key); continue; }
      // (healing may have drawn them far from their own square)
      if ((far || outAt(wild(g.kind), hour) <= 0) && g.all.every((a) => a.c.doing === 'gone' || !w.seen(a.c.x, a.c.y, a.c.h))) { this.drop(g); this.groups.delete(key); }
    }
    const r = Math.ceil(NEAR / SQUARE), ci = Math.floor(ex / SQUARE), cj = Math.floor(ey / SQUARE);
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
      const key = `${i},${j}`, had = this.groups.get(key);
      if (had || Math.hypot((i + 0.5) * SQUARE - ex, (j + 0.5) * SQUARE - ey) > NEAR) continue;
      const g = this.found(i, j, hour, hw, hh);
      this.groups.set(key, g);
      if (!g) continue;
      for (const a of g.all) {
        const [x, y] = a.c.home, busy = w.foes.some((f) => Math.hypot(f[0] - x, f[1] - y) < WARY.foes + 4) || w.wizards.some((z) => Math.hypot(z.x - x, z.y - y) < wild(g.kind).shy * 1.3);
        if (busy || (!first && w.seen(x, y))) { a.c.doing = 'gone'; a.c.away = busy ? WARY.back[0] : 2 + 6 * Math.random(); }
      }
    }
  }
  /** Wild ground: no road, yard, wall or water, and nobody's house near. */
  private wildAt(x: number, y: number, hw: number, hh: number): boolean {
    const F = groundFields(); if (!F) return true;
    const a = Math.floor((x + hw - F.x0) / 0.5), b = Math.floor((y + hh - F.y0) / 0.5), q = b * F.nx + a; if (a < 4 || b < 4 || a >= F.nx - 4 || b >= F.ny - 4) return false;
    return !!F.lawn[q] && !F.walled[q] && F.soft[q] !== 3 && F.soil[q] < 0.3 && F.dHard[q] > 1 && F.dWear[q] > 1 && !(F.dBuilt && F.dBuilt[q] < 9);
  }
  private found(i: number, j: number, hour: number, hw: number, hh: number): Group | null {
    const F = groundFields(); if (!F) return null;
    const at = (x: number, y: number): number => { const a = Math.floor((x + hw - F.x0) / 0.5), b = Math.floor((y + hh - F.y0) / 0.5); return a < 4 || b < 4 || a >= F.nx - 4 || b >= F.ny - 4 ? -1 : b * F.nx + a; };
    const good = (x: number, y: number): boolean => this.wildAt(x, y, hw, hh);
    const perch = this.perches.get(`${i},${j}`);
    for (let n = 0; n < 6; n++) {
      const x = (i + 0.15 + 0.7 * dice(i, j, 20 + n)) * SQUARE, y = (j + 0.15 + 0.7 * dice(i, j, 40 + n)) * SQUARE;
      if (!good(x, y)) continue;
      const kind = lives(i, j, hour, landName() as Land, F.canopy[at(x, y)], !!perch); if (!kind || !beastModel(kind, true)) return null;
      const K = wild(kind), many = K.many[0] + Math.floor(dice(i, j, 60) * (K.many[1] - K.many[0] + 1)), all: Group['all'] = [];
      if (K.perches && perch) return { i, j, kind, perch: perch[2], all: [{ c: critter(kind, perch[0], perch[1]), body: null }] };
      for (let k = 0; k < many; k++) {
        const t = k * 2.4 + dice(i, j, 70) * 6.3, d = k ? 0.9 + 0.55 * k : 0, hx = x + Math.cos(t) * d, hy = y + Math.sin(t) * d;
        if (k && !good(hx, hy)) continue;
        all.push({ c: critter(kind, hx, hy, K.young && k === 2 ? 0.62 : 0.93 + 0.14 * dice(i, j, 80 + k)), body: null });
      }
      return { i, j, kind, perch: 0, all };
    }
    return null;
  }
  private findPerches(w: World, data: KitData): void {
    this.perches.clear(); this.stonesAt = '';
    for (const it of data.instances) if (PERCH.test(it.p)) { const x = it.x - w.dims.w / 2, y = it.y - w.dims.h / 2; this.perches.set(`${Math.floor(x / SQUARE)},${Math.floor(y / SQUARE)}`, [x, y, ((kitPiece(it.p)?.height ?? 1) / 0.6) * (it.scale ?? 1) * 0.94]); }
  }

  private draw(a: Group['all'][number], g: Group, dt: number, seen: boolean, ground: (x: number, y: number) => THREE.Vector3): void {
    if (!seen) { if (a.body) a.body.root.visible = false; return; }
    const c = a.c, o = a.body ??= this.bodyOf(c.kind); if (!o) return;
    o.root.visible = true;
    const clip = o.clips[c.move] ?? o.clips.stand;
    if (o.playing !== c.move) {
      const next = o.mixer.clipAction(clip).reset(), held = HELD.has(c.move); next.setLoop(held ? THREE.LoopOnce : THREE.LoopRepeat, held ? 1 : Infinity); next.clampWhenFinished = held;
      if (o.on && o.on !== next) next.crossFadeFrom(o.on, BLEND, false);
      o.on = next.play(); o.playing = c.move;
    }
    // (feet keep to the ground they cover; a hopping walk goes by its own clock)
    const step = o.step[c.move]; o.on!.timeScale = step && c.pace > 0 && !(wild(c.kind).hops && (c.move === 'walk' || c.move === 'bound')) ? Math.max(0.5, Math.min(2.2, (c.pace * clip.duration) / (step * o.scale * c.size))) : 1;
    o.mixer.update(dt); o.pelt?.update(dt, c.doing === 'flees' ? 1 : c.to ? 0.15 : 0, 0);
    const p = ground(c.x, c.y); o.root.position.set(p.x, p.y + g.perch + c.h, p.z); o.root.rotation.y = Math.PI / 2 - c.face; o.root.scale.setScalar(o.scale * c.size);
    // (none under one that sits on a stone: the stone is in the way)
    if (g.perch ? c.h > 0.05 : !(c.floor && c.h <= c.floor)) this.shade.add(c.x, c.y, ground, g.perch + c.h, o.half[0] * c.size, o.half[1] * c.size, o.root.rotation.y);
  }
  private bodyOf(kind: WildKind): Body | null {
    const had = this.spare.get(kind)?.pop(); if (had) return had;
    const m = beastModel(kind); if (!m) return null;
    const root = SkeletonUtils.clone(m.scene); root.traverse((o) => { o.raycast = () => {}; }); this.group.add(root);
    const box = new THREE.Box3().setFromObject(m.scene), half: [number, number] = [((box.max.x - box.min.x) / 2) * m.scale, ((box.max.z - box.min.z) / 2) * m.scale];
    return { root, half, mixer: new THREE.AnimationMixer(root), clips: m.clips, step: m.step ?? {}, scale: m.scale, pelt: m.pelt ? new Pelt(root.getObjectByProperty('isSkinnedMesh', true) as THREE.SkinnedMesh, m.pelt) : null, on: null, playing: '' };
  }
  private drop(g: Group): void { for (const a of g.all) if (a.body) { a.body.root.visible = false; (this.spare.get(g.kind) ?? this.spare.set(g.kind, []).get(g.kind)!).push(a.body); a.body = null; } }
  private clear(): void {
    for (const g of this.groups.values()) if (g) this.drop(g);
    for (const all of this.spare.values()) for (const o of all) { o.pelt?.dispose(); o.root.traverse((m) => { (m as THREE.SkinnedMesh).skeleton?.dispose(); }); o.root.removeFromParent(); }
    this.groups.clear(); this.spare.clear(); this.scares = []; this.lures = []; this.looked = { x: NaN, z: NaN, hour: NaN };
  }
  /** The bird in the picture that has begun to sing since this was last asked. */
  sings(): { x: number; y: number; kind: WildKind } | null { const s = this.song; this.song = null; return s; }
  /** Where everybody is, for tests and pictures. */
  about(): Critter[] { return [...this.groups.values()].flatMap((g) => g?.all.map((a) => a.c) ?? []); }
}

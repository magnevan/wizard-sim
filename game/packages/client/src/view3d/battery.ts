/** Wall-mounted defences and opening lotuses share possession circles and well feeds. */
import { FALL, glassTry } from './glass-try';
import { shieldLine } from './shield-line';
import type { Limb } from './body-pick';
import { Lotus } from './lotus';
import * as THREE from 'three';
import { armsRoped, FLAME_PHASE, FS, TERRAIN, WALL, flameOn, flamePylons, flameSite, glassEnd, BSTEP, MAX_SEATS, WELL, crystalState, drained, faltering, glassFront, pedestalNear, possessed, shutDown, siteOf, wellDry, type BatterySite, type World } from '@wizard-sim/sim';
import { circleBeat } from '../key-caps';
import { circleFor } from '../battery-text';
import { GroundArrow } from './ground-arrow';
import { dipGlyph, dipGlyphs, drainGlyph, glyphIds, runGlyph, setGlyphState } from '../world/kit-glyph';
import { hasKitModel, kitModel, M } from '../world/kit-render';
import { gasps, heave, stutter, supply, type BatteryWell } from '../world/battery-well';

/** u: where a head sits without the tower's model (kit.json setpiece.defence-tower's height, 8 m); with it, on its top. */
const TOWER_H = 8 * M;
/** m: how high over the muzzle's ground a defence's fire leaves (about the head's barrel, seen from the field). */
const MUZZLE_H = 2.4;
/** Straight out from the wall, north, in turns (battery.ts STRAIGHT_OUT). */
const OUT = 0.75;
const BRASS = new THREE.MeshStandardMaterial({ color: 0xb08a4a, metalness: 0.6, roughness: 0.45 });
const IRON = new THREE.MeshStandardMaterial({ color: 0x3a3632, metalness: 0.5, roughness: 0.6 });
const WOOD = new THREE.MeshStandardMaterial({ color: 0x6b4f33, roughness: 0.9 });

type Ground = (x: number, y: number, out?: THREE.Vector3) => THREE.Vector3;
/** The kit scene that stands (kit-scene.ts): when it loaded, and its ground at a scene point, NaN where there is none. */
type KitGround = { loadedAt: number; heightAt(x: number, z: number): number; wells: readonly BatteryWell[] };

/** The battery's made models that have loaded, as bits: the tower, the flame head, the barricade. */
const madeModels = (): number =>
  (hasKitModel('defence-tower') ? 1 : 0) | (hasKitModel('battery-flame-head') ? 2 : 0) | (hasKitModel('spiked-barricade') ? 4 : 0);

/** s after Fire touches the crystal that its light sets out along the feed lines, s it takes to the furthest lotus, and how far (u) that is from the crystal. */
const RUN_FROM = 1, RUN = 3.2, RUN_FAR = 36;
/** What a feed line and a lotus still have of their light as the crystal gives out: a third of the way less with each group beaten. */
const FAILING = 0.7;
/** s of the last light swelling in the lines as the crystal bursts, and s it takes to leave them for the lotuses. */
const SWELL = 0.12, LEAVE = 0.5;
/** u along the lines from their start by the crystal to a lotus: up to where they part, and on from there to its circle and into it. */
const STEM = 3.6, BRANCH = 6.5;
/** s the crystal's gulps go east later than west: with the way out to the far lotuses, no four falter at once, and somebody is always firing. */
export const EAST_LATE = 0.31;
/** What reaches lotus k of a site at `t` (s) as the crystal falters, 0..1. */
export function suppliedAt(site: BatterySite, k: number, t: number): number {
  if (!site.well) return 1;
  const off = site.towers[k][0] - site.well[0];
  return supply(t - (off > 0 ? EAST_LATE : 0), STEM + Math.abs(off) + BRANCH);
}
/** A lotus's flower as the cursor meets it: from and to (u over its plinth), and how thick. */
const FLOWER = [2.1, 3.1, 0.95] as const, FLOWER_A = new THREE.Vector3(), FLOWER_B = new THREE.Vector3();
/** The colour a free lotus's circle beats in: its own fire. And how far (u) the wave it sends out goes. */
const CALL = 0xf02a04, WAVE = 1.1;
/** u: the medallion the feed line ends in lies this far south of the circle's middle; its ring of light goes round it. */
const PAD = 0.5;
/** The lines' brightness while the crystal is whole again (kit-glyph.ts: 1 is lit). */
const BRIM = 1.4;

export class BatteryView {
  readonly group = new THREE.Group();
  private site: BatterySite | null = null;
  private line?: ReturnType<typeof shieldLine>;
  /** Where the ward line's light ends, sim x, and the sim's clock when that was read, s. */
  private tried = Infinity;
  private seen = 0;
  /** The kit's loadedAt when this was built. */
  private builtOn = NaN;
  private heads: THREE.Object3D[] = [];
  private circles: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[] = [];
  /** A free lotus circle's light and the wave it sends out, one pair per circle (none at the wall's pedestals). */
  private calls: { glow: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>; wave: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial> }[] = [];
  private arrow: GroundArrow | null = null;
  /** The circle each seat was last shown the way to. */
  private readonly shown: number[] = new Array(MAX_SEATS).fill(-1);
  private stakes = new THREE.Group();
  private feeds: string[] = [];
  /** The feed lines have been set once, so from now on they ease. */
  private fed = false;
  /** Their light is on its way out along them, or back. */
  private moving = false;
  private world: World | null = null;
  /** Which of the battery's made models were loaded when it was built (madeModels()): built again once more load. */
  private made = -1;

  /** `effects`: the effects' scene (fx/stage.ts), for what burns. */
  constructor(private readonly parent: THREE.Object3D, private readonly effects: THREE.Object3D) {
    this.group.name = 'battery';
    this.group.matrixAutoUpdate = false;
    parent.add(this.group);
  }

  /** Where seat i is drawn while it drives a defence (false inside a lotus), or null. */
  standAt(w: World, i: number): readonly [number, number] | false | null {
    if (!w.battery || i >= MAX_SEATS || w.battery.drive[i] < 0) return null;
    return siteOf(w.def).lotus ? false : [w.battery.homeX[i], w.battery.homeY[i]];
  }

  /** Where seat i's spells leave while it drives a defence (sim x, height m, sim y), or null. */
  castAt(w: World, i: number, ground: Ground): [number, number, number] | null {
    if (!w.battery || i >= MAX_SEATS || w.battery.drive[i] < 0) return null;
    const x = w.bodies.x[i], y = w.bodies.y[i];
    if (!siteOf(w.def).lotus) return [x, ground(x, y).y + MUZZLE_H, y];
    const a = w.mode.possession!.face(w, i) * Math.PI * 2;
    return [x + 2.45 * Math.cos(a), ground(x, y).y + 3.2, y + 2.45 * Math.sin(a)];
  }

  /** The flower of the lotus seat i is in, as one thick limb for the cursor (body-pick.ts). */
  flower(w: World, i: number, limb: Limb): void {
    const head = this.heads[w.battery ? w.battery.drive[i] : -1];
    if (head instanceof Lotus) limb(FLOWER_A.copy(head.position).setY(head.position.y + FLOWER[0]), FLOWER_B.copy(head.position).setY(head.position.y + FLOWER[1]), FLOWER[2]);
  }

  /** How well the crystal feeds seat i's lotus now, 0..1: 1 but while it falters (its flame, lotus and line all choke by this). */
  fed01(w: World, i: number): number {
    const k = w.battery && i < MAX_SEATS ? w.battery.drive[i] : -1;
    return k >= 0 && faltering(w) ? this.supplied(w, k) : 1;
  }
  /** Whether a feed line runs east of the crystal. */
  private goesEast(id: string): boolean { return /-(e|2)$/.test(id); }
  private supplied(w: World, k: number): number {
    return suppliedAt(siteOf(w.def), k, w.clock[0] / 60);
  }

  /** The way to the nearest free lotus, on the ground before each of this screen's wizards who could take one and isn't by it yet. */
  way(w: World, now: number, local: (seat: number) => boolean, at: (seat: number) => readonly [number, number], ground: Ground): void {
    const to = (s: number): readonly [number, number] | undefined => {
      const c = local(s) ? circleFor(w, s, this.shown[s]) : undefined;
      this.shown[s] = c ? c.k : -1;
      if (!c || c.near) return undefined;
      // up the stairs first
      const south = siteOf(w.def).south;
      return south && w.bodies.y[s] > south[1] + 1 ? [south[0], south[1] - 5] : c.at;
    };
    if (w.battery) (this.arrow ??= new GroundArrow(this.parent)).sync(now, to, at, ground, false);
    else this.arrow?.hide();
  }

  /** Bring the battery's stand-ins up to the world (built once per room that has one). */
  sync(w: World, ground: Ground, kit: KitGround): void {
    if (!w.battery || !siteOf(w.def).towers.length || !siteOf(w.def).well) {
      if (this.world) for (const well of kit.wells) well.pose({ is: 'healthy', k: 0 }, 0);   // a well seen with no battery in play stands whole
      this.show(false); this.world = null; return;
    }
    // a room entered before its art loaded is built with stand-ins, and again once the models arrive
    // (and one entered from another scene's room, while that scene still stands, again on its own)
    if (siteOf(w.def) !== this.site || kit.loadedAt !== this.builtOn || (!this.site.lotus && madeModels() !== this.made)) this.build(w, ground, kit);
    if (this.world !== w) { this.world = w; this.tried = Infinity; this.fed = false; this.moving = false; }
    this.show(true);
    // the shield's channel and pylons wake with the glass: the battery's own till the breach, then all of them as it comes back past each
    const back = glassFront(w), whole = w.battery.wellT[2] === 0 && w.walls.type[0] === WALL.barrier && w.walls.owner[0] === TERRAIN;
    // (past the battery's own, the dark pylon's part of the line: flame.ts)
    const ward = flameOn(w) && w.flame!.state[FS.phase] !== FLAME_PHASE.well ? flameSite(w.def)!.x + glassEnd(w) : undefined;
    const roped = flameOn(w) && w.flame!.state[FS.phase] === FLAME_PHASE.well ? armsRoped(w) : undefined, at = roped && flameSite(w.def)!;
    // (a wizard reaching the cart ends a try halfway: its light falls back too)
    const now = w.clock[0] / 60, met = ward !== undefined ? glassTry(w)?.x : undefined;
    this.tried = ward === undefined ? Infinity : met ?? Math.min(ward, this.tried + FALL * Math.max(0, now - this.seen));
    this.seen = now;
    this.line?.update((ward !== undefined ? this.tried : undefined) ?? back ?? (whole ? this.site!.gate[0] : Infinity), w.clock[0] / 60, roped && at ? { x: at.x + at.pylon, arms: [!roped[0], !roped[1]] } : undefined);
    const b = w.battery, crystal = crystalState(w), gone = crystal.is === 'failing' ? drained(w) : 0, step = w.enc.state[1], on = w.enc.state[0] !== 0;
    const live = !wellDry(w) || b.wellT[2] >= Math.round(WELL.relit * 60);
    // each head points where its driver aims, else straight out
    for (let k = 0; k < this.heads.length; k++) {
      const s = b.drive.indexOf(k);
      const head = this.heads[k];
      if (head instanceof Lotus) {
        head.pose(w, s, live, b.wellT[2] > 0, gone, s >= 0 && faltering(w) ? this.supplied(w, k) : 1, shutDown(w));
        continue;
      }
      const f = s >= 0 && possessed(w, s) ? w.mode.possession!.face(w, s) : OUT;
      head.rotation.y = -f * Math.PI * 2;
    }
    // a circle glows while its defence can be taken (someone near it could step up), dim while it's taken or dead
    for (let k = 0; k < this.circles.length; k++) {
      let near = false;
      for (let s = 0; s < MAX_SEATS && !near; s++) if (w.seats.active[s] && pedestalNear(w, s) === k) near = true;
      const taken = b.drive.includes(k);
      const call = this.calls[k];
      if (!call) { this.circles[k].material.opacity = !live ? 0.08 : taken ? 0.25 : near ? 0.95 : 0.55; continue; }
      // a lotus's asks for you: it beats in the colour of its fire till somebody takes it
      const asks = live && !taken && on && step <= BSTEP.free, beat = circleBeat(w.clock[0] / 60);
      this.circles[k].material.opacity = !live || shutDown(w) ? 0.08 : asks ? 0.55 + 0.45 * beat : taken ? 0.25 : near ? 0.95 : 0.55;
      // (in the scene only while it asks, so a battery nobody is at costs the frame nothing)
      if (!asks) { call.glow.removeFromParent(); call.wave.removeFromParent(); continue; }
      if (!call.glow.parent) this.group.add(call.glow, call.wave);
      call.glow.material.opacity = (near ? 0.62 : 0.5) - 0.2 * beat;
      const u = (w.clock[0] / 60 / 1.3) % 1;
      call.wave.scale.setScalar(1 + WAVE * u); call.wave.material.opacity = 0.75 * (1 - u) ** 1.5;
      call.wave.updateMatrix();
    }
    // the stakes break as the lesson moves on from your arrival
    this.stakes.visible = !on || step === BSTEP.arrive;
    const t = w.clock[0] / 60;
    for (const well of kit.wells) well.pose(crystal, t);
    // The feed lines dim with what the crystal has left, and cut in and out with it, one of them always out. As it bursts
    // the last light swells and runs out along them to the lotuses; lit again, its light runs out along them once more.
    // In its last wave its power comes along them in gulps, the dark between them running out to whoever drives a lotus; and
    // then they swell with each of its last heaves.
    const dry = b.wellT[1] / 60, relit = b.wellT[2] / 60, fails = crystal.is === 'failing' ? crystal.k : 0;
    if (relit > 0 && relit < WELL.relit) { this.moving = true; for (const id of this.feeds) runGlyph(id, Math.max(0, relit - RUN_FROM) / RUN * RUN_FAR); }
    else if (!relit && dry > SWELL && dry < SWELL + LEAVE) { this.moving = true; for (const id of this.feeds) drainGlyph(id, (dry - SWELL) / LEAVE * RUN_FAR); }
    else if (faltering(w)) { this.moving = true; dipGlyphs(gasps(t)); dipGlyphs(gasps(t - EAST_LATE), 1); for (const id of this.feeds) dipGlyph(id, 1.15, this.goesEast(id) ? 1 : 0); }
    else if (crystal.strain) { this.moving = true; for (const id of this.feeds) setGlyphState(id, 0.05 + 1.1 * heave(crystal.strain), 0); }
    else {
      const swells = !relit && dry > 0 && dry <= SWELL, level = relit || swells ? BRIM : dry ? 0 : 1 - FAILING * gone;
      const dark = fails ? Math.floor(t / 1.5) % this.feeds.length : -1, fade = !this.fed || this.moving ? 0 : fails ? 0.12 : swells ? 0.08 : 0.6;
      this.moving = false;
      this.feeds.forEach((id, k) => setGlyphState(id, k === dark ? 0 : level * stutter(20 + k, t, fails), fade));
    }
    this.fed = true;
  }

  private show(on: boolean): void { this.group.visible = on; if (this.line) this.line.fires.visible = on; }

  private build(w: World, ground: Ground, kit: KitGround): void {
    this.group.clear();
    this.heads = []; this.circles = []; this.calls = []; this.stakes = new THREE.Group();
    const site = siteOf(w.def);
    this.site = site; this.made = madeModels(); this.builtOn = kit.loadedAt; this.fed = false;
    this.line?.dispose();
    this.line = site.lotus ? shieldLine(site, flamePylons(w.def), ground, (x, y) => { const p = ground(x, y); return kit.heightAt(p.x, p.z); }) : undefined;
    if (this.line) { this.group.add(this.line.group); this.effects.add(this.line.fires); }
    const p = new THREE.Vector3();
    const tower = site.lotus ? null : kitModel('defence-tower'), towerH = tower ? new THREE.Box3().setFromObject(tower).max.y : TOWER_H;
    for (const [x, y] of site.towers) {
      if (site.lotus) {
        const head = new Lotus();
        ground(x, y, head.position);
        head.updateMatrix();
        head.updateMatrixWorld(true);
        this.heads.push(head); this.group.add(head);
        continue;
      }
      const head = new THREE.Group();
      ground(x, y, p);
      head.position.set(p.x, p.y + towerH, p.z);
      // the made head's muzzle already points along +x, as the stand-in's barrel does
      const made = kitModel('battery-flame-head');
      if (made) { head.add(made); this.heads.push(head); this.group.add(head); continue; }
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 0.6, 16), IRON);
      collar.position.y = 0.3;
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.0, 1.3), BRASS);
      body.position.y = 1.1;
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 2.6, 12), IRON);
      barrel.rotation.z = -Math.PI / 2; barrel.position.set(1.6, 1.15, 0);
      head.add(collar, body, barrel);
      this.heads.push(head); this.group.add(head);
    }
    for (const [x, y] of site.circles) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(site.lotus ? 1.0 : 1.25, site.lotus ? 1.3 : 1.6, 48), new THREE.MeshBasicMaterial({ color: site.lotus ? CALL : 0xff8a3a, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
      ground(x, y, p);
      ring.rotation.x = -Math.PI / 2; ring.position.set(p.x, p.y + (site.lotus ? 0.105 : 0.04), p.z + (site.lotus ? PAD : 0));
      this.circles.push(ring); this.group.add(ring);
      if (!site.lotus) continue;
      // (a dark bed under it, or the fire's colour is lost on the terracotta)
      const lit = (color: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false });
      const glow = new THREE.Mesh(new THREE.CircleGeometry(1.42, 40), lit(0x4a0c04)), wave = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.32, 48), lit(CALL));
      ring.renderOrder = wave.renderOrder = 2;   // over the lines' own glow (world/kit-glyph.ts), which would wash it out
      for (const m of [glow, wave]) { m.rotation.x = -Math.PI / 2; m.position.copy(ring.position); m.position.y -= m === glow ? 0.01 : 0; }
      this.calls.push({ glow, wave });
    }
    const stake = new THREE.CylinderGeometry(0.09, 0.12, 1.3, 6);
    for (const [x, y] of site.lotus ? [] : site.stakes) {
      ground(x, y, p);
      // a spiked barricade per stake (kit.json dress.spiked-barricade), its line along the wall, its spikes toward the field
      const made = kitModel('spiked-barricade');
      if (made) { made.position.copy(p); made.rotation.y = Math.PI; this.stakes.add(made); continue; }
      for (const dx of [-0.45, 0, 0.45]) {
        const m = new THREE.Mesh(stake, WOOD);
        m.position.set(p.x + dx, p.y + 0.6, p.z + (dx ? 0.1 : -0.1));
        m.rotation.z = dx * 0.4; m.rotation.x = -0.25;
        this.stakes.add(m);
      }
    }
    this.group.add(this.stakes);
    // the scene's feed lines: its glyph paths named feed-* (tools/kit/scenes/battery.scene.json)
    this.feeds = glyphIds().filter((id) => /(^|\.)feed-/.test(id));
  }
}
